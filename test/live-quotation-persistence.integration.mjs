import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { Pool } from "pg";
import { paymentAuthorizationBoundary } from "../server/authorization-boundary.ts";
import { hashPassword } from "../server/credentials.ts";
import { authenticate, transitionForSession } from "../server/foundation.ts";
import { confirmIntakeForSession, createOrderForSession, recordQuoteForSession } from "../server/intake.ts";
import { readExtractionWorkspace, mutateExtractionForSession } from "../server/extraction/owner-review.ts";
import { recordedFixture } from "../server/extraction/provider.ts";
import { contextForm, orderForm, quoteForm } from "./intake-fixtures.mjs";

const connections = [process.env.SEWRELAY_TEST_ADMIN_URL, process.env.SEWRELAY_TEST_APP_URL]
  .map(value => value ? new URL(value) : null);
const [adminUrl, appUrl] = connections;
assert.ok(connections.every(url => url && url.protocol === "postgresql:" &&
  ["127.0.0.1", "localhost"].includes(url.hostname) && /^\/sewrelay_ai_regression_\d+$/.test(url.pathname)),
"Use a disposable loopback sewrelay_ai_regression_<number> database");
assert.equal(adminUrl.origin, appUrl.origin);
assert.equal(adminUrl.pathname, appUrl.pathname);

const admin = new Pool({ connectionString: adminUrl.href });
const app = new Pool({ connectionString: appUrl.href });
const owner = randomUUID();
const originalFetch = globalThis.fetch;
const settings = {
  SEWRELAY_LIVE_AI: "1",
  SEWRELAY_LIVE_AI_OWNER: owner,
  SEWRELAY_LIVE_AI_PROVIDER: "openai",
  SEWRELAY_LIVE_AI_DAILY_CAP: "70",
  SEWRELAY_OPENAI_API_KEY: "offline-transport-placeholder",
};
const originalSettings = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
let token;

before(async () => {
  // Every transport request in this file must be answered by an explicit stub.
  globalThis.fetch = async () => assert.fail("Unexpected network request in an offline test");
  const { rows: [database] } = await app.query(`
    SELECT pg_has_role(current_user,'sewrelay_app','member') AS restricted,
      (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) AS superuser,
      to_regprocedure('sewrelay.reserve_openai_call(integer,text,integer)') IS NOT NULL AS ledger`);
  assert.deepEqual(database, { restricted: true, superuser: false, ledger: true });
  const { rows: [existing] } = await admin.query(`
    SELECT (SELECT count(*)::int FROM sewrelay.owners) AS owners,
      (SELECT count(*)::int FROM sewrelay.ai_call_reservations) AS reservations`);
  assert.deepEqual(existing, { owners: 0, reservations: 0 }, "Use an unseeded disposable copy");
  Object.assign(process.env, settings);
  const password = randomBytes(24).toString("hex");
  const email = `synthetic-${owner}@example.invalid`;
  const { salt, hash } = await hashPassword(password);
  await admin.query("INSERT INTO sewrelay.owners(id,email,password_salt,password_hash) VALUES($1,$2,$3,$4)",
    [owner, email, salt, hash]);
  token = await authenticate(app, email, password);
  assert.ok(token);
});

after(async () => {
  globalThis.fetch = originalFetch;
  for (const [key, value] of Object.entries(originalSettings)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await Promise.all([admin.end(), app.end()]);
});

const cases = [
  { id: "synthetic-nigerian-quote", currency: "NGN", materials: "1000000", labor: "250000", badLabor: null },
  { id: "synthetic-usd-quote", currency: "USD", materials: "1245", labor: "700", badLabor: 700 },
  { id: "synthetic-pidgin-stock", currency: "NGN", materials: "1000000", labor: "250000", badLabor: ["NGN 2,500"] },
];

const valueDates = {
  deliveryDeadline: Date.parse("2035-12-09T00:00:00.000Z"),
  validFrom: Date.parse("2035-11-01T00:00:00.000Z"),
  expiresAt: Date.parse("2035-12-08T00:00:00.000Z"),
};

async function openReview(example) {
  const fixture = recordedFixture(example.id);
  const fields = Object.fromEntries(Object.entries(JSON.parse(fixture.responses[0]).fields)
    .map(([name, claim]) => [name, claim.text]));
  const orderId = await createOrderForSession(app, token, orderForm());
  await confirmIntakeForSession(app, token, contextForm(orderId));
  const quote = quoteForm(orderId);
  for (const [name, value] of Object.entries({
    Currency: example.currency, Decimals: "2", Materials: "1.00", Labor: "2.00",
    "Forwarded quotation": fixture.source,
  })) quote.set(name, value);
  const { quoteId } = await recordQuoteForSession(app, token, quote);
  const form = (command, extra = {}) => {
    const data = new FormData();
    for (const [name, value] of Object.entries({ Order: orderId, Quote: quoteId, Command: command, ...extra })) {
      data.set(name, value);
    }
    return data;
  };
  const mutate = (command, extra) => mutateExtractionForSession(app, token, form(command, extra));
  await mutate("consent-local", { "External provider": "openai" });
  const { evidenceId } = await mutate("start");
  const workspace = runId => readExtractionWorkspace(app, token, orderId, quoteId, evidenceId, runId);
  const { prepared } = await workspace("");
  assert.equal(prepared.status, "ready");
  const run = () => mutate("run", {
    Evidence: evidenceId, "Raw hash": prepared.rawHash, "Masking version": prepared.maskingVersion,
    "Prompt hash": prepared.promptHash, "Decision set hash": prepared.decisionSetHash,
    "Prepared input hash": prepared.preparedInputHash,
  });
  return { fields, orderId, preparedText: prepared.text, workspace, mutate, run };
}

async function stubbedReview(review, responses) {
  const requests = [];
  const transport = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const payload = responses[requests.length];
    requests.push({ url, method: options.method, body: JSON.parse(options.body) });
    assert.ok(payload, "Unexpected extra provider dispatch");
    return Response.json({
      model: "gpt-6-luna", usage: { prompt_tokens: 231, completion_tokens: 59 },
      choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(payload) } }],
    });
  };
  try {
    const result = await review.run();
    assert.ok(result.runId);
    assert.equal((await review.run()).runId, result.runId, "Replay returns the same evidence run");
    assert.equal(requests.length, responses.length, "No extra dispatch on replay");
    for (const { url, method, body } of requests) {
      assert.equal(url, "https://api.openai.com/v1/chat/completions");
      assert.equal(method, "POST");
      assert.equal(body.model, "gpt-6-luna");
      assert.equal(body.store, false);
      assert.equal(body.response_format.json_schema.name, "quotation_text_v1");
      assert.equal(body.response_format.json_schema.strict, true);
      assert.equal(body.messages[1].content, review.preparedText);
    }
    const retrieved = await review.workspace(result.runId);
    assert.equal(retrieved.run.status, "current");
    assert.equal(retrieved.run.details.provider, "openai");
    assert.equal(retrieved.run.details.attemptRecords.length, requests.length);
    assert.deepEqual(retrieved.decisions, [], "Provider output cannot review itself");
    assert.equal(retrieved.quote.revision, 1, "Extraction cannot revise the quotation");
    return retrieved;
  } finally {
    globalThis.fetch = transport;
  }
}

async function assertPaymentDenied(review) {
  assert.equal(paymentAuthorizationBoundary({ approval_type: "sourcing_confirmation" }).authorized, false);
  assert.equal(paymentAuthorizationBoundary({ approval_type: "payment_approval" }).authorized, false);
  await assert.rejects(transitionForSession(app, token, {
    orderId: review.orderId, expectedVersion: 1, target: "settlement_pending", idempotencyKey: randomUUID(),
  }), /financial states disabled/);
  const { rows: [financial] } = await admin.query(`
    SELECT (SELECT count(*)::int FROM sewrelay.approvals WHERE order_id=$1) AS approvals,
      (SELECT count(*)::int FROM sewrelay.sourcing_approvals WHERE order_id=$1) AS sourcing_approvals`, [review.orderId]);
  assert.deepEqual(financial, { approvals: 0, sourcing_approvals: 0 });
}

for (const example of cases) {
  test(`${example.id}: text-only response persists grounded fields for owner review`, async () => {
    const review = await openReview(example);
    const good = { kind: "quotation", fields: review.fields };
    const result = await stubbedReview(review, [good]);
    assert.equal(result.run.outcome, "suggested");
    const { values, fields } = result.run.details.suggestion;
    assert.deepEqual([values.currency, values.decimals, String(values.materialsCost), String(values.laborCost), values.availability],
      [example.currency, 2, example.materials, example.labor, "available"]);
    for (const [field, value] of Object.entries(valueDates)) assert.equal(Number(values[field]), value, field);
    assert.deepEqual(Object.keys(fields).sort(), Object.keys(review.fields).sort());
    assert.deepEqual(result.claims, fields);
    const [attempt] = result.run.details.attemptRecords;
    assert.equal(attempt.outcome, "accepted");
    assert.equal(attempt.grounding.length, 6);
    for (const row of attempt.grounding) {
      const claim = fields[row.field];
      assert.deepEqual([row.start, row.end, row.sourceText, row.reasonCode],
        [claim.start, claim.end, review.fields[row.field], "exact_source_match"]);
      assert.equal(result.run.details.preparedInput.slice(claim.start, claim.end), review.fields[row.field]);
      assert.equal(row.outcome, "accepted");
    }
    await review.mutate("field", { Run: result.run.id, Field: "labor", Choice: "accept" });
    const reviewed = await review.workspace(result.run.id);
    assert.deepEqual(reviewed.decisions.map(({ field, choice }) => [field, choice]), [["labor", "accept"]]);
    assert.equal(reviewed.quote.revision, 1, "Owner field review alone does not revise the quotation");
    await assertPaymentDenied(review);
  });

  test(`${example.id}: malformed and ungrounded responses stay manual after two attempts`, async () => {
    const review = await openReview(example);
    const bad = { kind: "quotation", fields: { ...review.fields, labor: example.badLabor } };
    const ungrounded = { kind: "quotation", fields: { ...review.fields, labor: review.fields.labor + "981742" } };
    const result = await stubbedReview(review, [bad, ungrounded]);
    assert.equal(result.run.outcome, "manual_fallback");
    assert.equal(result.run.details.suggestion, null);
    assert.ok(Object.values(result.claims).every(claim => claim === null));
    const shape = example.badLabor === null ? "null" : Array.isArray(example.badLabor) ? "array" : "non_string";
    assert.deepEqual(result.run.details.attemptLog.map(({ outcome, schemaValid, diagnostic, field, schemaShape }) =>
      [outcome, schemaValid, diagnostic, field, schemaShape]), [
      ["schema_invalid", false, "schema_invalid_shape", "labor", shape],
      ["ungrounded_value", true, "source_text_mismatch", "labor", undefined],
    ]);
    assert.doesNotMatch(JSON.stringify(result.run.details), /981742/);
    assert.ok(result.run.details.attemptRecords.every(attempt =>
      attempt.grounding.every(claim => claim.outcome !== "accepted")));
    await assert.rejects(review.mutate("field", { Run: result.run.id, Field: "labor", Choice: "accept" }), /Not found in text/);
    await assert.rejects(review.mutate("save", { Run: result.run.id }), /Accept a grounded field or add a manual correction first/);
    const unchanged = await review.workspace(result.run.id);
    assert.deepEqual(unchanged.decisions, []);
    assert.equal(unchanged.quote.revision, 1);
    await assertPaymentDenied(review);
  });
}
