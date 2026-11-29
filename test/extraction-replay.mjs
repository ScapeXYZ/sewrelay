// Use the identical file on both revisions. Only fresh loopback replay databases are accepted.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { Pool } from "pg";
import { hashPassword } from "../server/credentials.ts";
import { authenticate } from "../server/foundation.ts";
import { confirmIntakeForSession, createOrderForSession, recordQuoteForSession } from "../server/intake.ts";
import { storeFixtureSuggestionForSession } from "../server/extraction/service.ts";
import * as provider from "../server/extraction/provider.ts";
import { contextForm, orderForm, quoteForm } from "./intake-fixtures.mjs";

const urls = [process.env.REPLAY_ADMIN_URL, process.env.REPLAY_APP_URL].map(value => new URL(value));
assert.ok(urls.every(url => url.hostname === "127.0.0.1" && url.port === "55483" &&
  /^\/sewrelay_replay_6724_(red|green)$/.test(url.pathname) && url.pathname === urls[0].pathname));
const [admin, app] = urls.map(url => new Pool({ connectionString: url.toString() }));
let owner, token, order, accepted, rejected;

before(async () => {
  const { rows: [role] } = await app.query("SELECT current_setting('server_version') AS version, pg_has_role(current_user,'sewrelay_app','member') AS restricted");
  assert.match(role.version,/^16\./);
  assert.equal(role.restricted,true);
  const email = "synthetic-replay-" + randomUUID() + "@example.invalid";
  const password = randomBytes(24).toString("hex");
  const { salt, hash } = await hashPassword(password);
  owner = randomUUID();
  await admin.query("INSERT INTO sewrelay.owners VALUES ($1,$2,$3,$4)",[owner,email,salt,hash]);
  token = await authenticate(app,email,password);
  assert.ok(token);
  order = await createOrderForSession(app,token,orderForm());
  await confirmIntakeForSession(app,token,contextForm(order));
  const { quoteId } = await recordQuoteForSession(app,token,quoteForm(order));
  const base = { orderId:order,expectedRevision:1,quoteId,expectedQuoteRevision:1 };
  accepted = await storeFixtureSuggestionForSession(app,token,{...base,fixtureId:"synthetic-one-retry"});
  rejected = await storeFixtureSuggestionForSession(app,token,{...base,fixtureId:"synthetic-missing-availability"});
  assert.equal(accepted.status,"suggested");
  assert.equal(rejected.status,"manual_fallback");
});

after(async () => { await Promise.all([admin.end(),app.end()]); });

async function audit() {
  const { rows:[table] } = await app.query("SELECT to_regclass('sewrelay.extraction_validation_runs') AS name");
  if (!table.name) return [];
  return (await app.query("SELECT * FROM sewrelay.extraction_validation_runs WHERE owner_id=$1",[owner])).rows;
}

test("immutable extraction input evidence", async () => {
  assert.ok(accepted.evidenceId,"accepted suggestion has no input evidence ID");
  const { rows:[input] } = await app.query("SELECT masked_source,source_hash FROM sewrelay.extraction_input_evidence WHERE owner_id=$1 AND id=$2",[owner,accepted.evidenceId]);
  assert.equal(input.masked_source,provider.maskPrivateText(provider.recordedFixture("synthetic-one-retry").source));
  assert.equal(input.source_hash,createHash("sha256").update(input.masked_source,"utf8").digest("hex"));
  await assert.rejects(app.query("UPDATE sewrelay.extraction_input_evidence SET masked_source=masked_source WHERE owner_id=$1",[owner]),{code:"42501"});
  await assert.rejects(admin.query("DELETE FROM sewrelay.extraction_input_evidence WHERE owner_id=$1",[owner]),{code:"55000"});
});

test("provider and prompt-version metadata", async () => {
  const row = (await audit()).find(item => item.suggestion_id === accepted.id);
  assert.ok(row,"no validation record links to the suggestion");
  assert.equal(row.provider,"sewrelay-recorded-fixtures");
  assert.equal(row.model,"none");
  assert.equal(row.prompt_hash,createHash("sha256").update(provider.fixturePromptVersion,"utf8").digest("hex"));
});

test("validation outcome persistence", async () => {
  const row = (await audit()).find(item => item.outcome === "manual_fallback");
  assert.ok(row,"manual fallback left no persisted outcome");
  assert.equal(row.evidence_id,rejected.evidenceId);
  assert.equal(row.reason,"missing_field");
  assert.equal(row.suggestion_id,null);
  assert.equal(row.attempts,row.attempt_log.length);
  assert.equal(row.attempt_log[0].outcome,"missing_field");
  assert.ok(row.attempt_log[0].output);
  assert.ok(row.attempt_log[0].recordedAt);
});

test("grounded missing-information guidance", () => {
  assert.deepEqual(rejected.guidance?.missing,[{field:"availability",basis:"absent",spans:[]}],"absent availability was not reported");
});

test("unsent supplier message draft", async () => {
  const draft = "Hello, could you please confirm availability?";
  assert.equal(rejected.guidance?.draftSupplierMessage,draft,"no clarification draft was returned");
  const row = (await audit()).find(item => item.evidence_id === rejected.evidenceId);
  assert.equal(row.guidance.draftSupplierMessage,draft);
  const { rows:[result] } = await app.query("SELECT count(*)::int AS count FROM sewrelay.quote_revisions WHERE owner_id=$1 AND order_id=$2",[owner,order]);
  assert.equal(result.count,1);
});
