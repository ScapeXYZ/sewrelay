import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { Pool } from "pg";
import { hashPassword } from "../server/credentials.ts";
import { authenticate } from "../server/foundation.ts";
import * as intake from "../server/intake.ts";
import * as core from "../dist/index.js";
import { contextForm, orderForm, quoteForm } from "./intake-fixtures.mjs";
import { renderedAction, submitForm, withProduction } from "./production-http.mjs";

const adminUrl = process.env.SEWRELAY_TEST_ADMIN_URL;
const appUrl = process.env.SEWRELAY_TEST_APP_URL;
assert.ok(adminUrl && appUrl, "set both isolated PostgreSQL test URLs");
const urls = [adminUrl, appUrl].map(url => new URL(url));
assert.ok(urls.every(url => url.hostname === "127.0.0.1" &&
  /^\/sewrelay_regression_(pre|post)$/.test(url.pathname)));
assert.equal(urls[0].pathname, urls[1].pathname);
const admin = new Pool({ connectionString: adminUrl });
const app = new Pool({ connectionString: appUrl });
const owner = randomUUID();
const email = "synthetic-" + owner + "@example.invalid";
const password = randomBytes(24).toString("hex");
const asset = "0x" + "2".repeat(40);
let token;

before(async () => {
  const { rows: [version] } = await app.query("SHOW server_version");
  assert.match(version.server_version, /^16\./);
  const { salt, hash } = await hashPassword(password);
  await admin.query("INSERT INTO sewrelay.owners VALUES ($1,$2,$3,$4)", [owner,email,salt,hash]);
  await admin.query("INSERT INTO sewrelay.policies VALUES ($1,'synthetic','USD',18,0,100,5)", [owner]);
  token = await authenticate(app, email, password);
  assert.ok(token);
});

after(async () => { await app.end(); await admin.end(); });

const raw = " \tSynthetic Cafe\u0301 🧵\r\n<b>text</b>\n ";
async function fixture() {
  const order = orderForm();
  const id = await intake.createOrderForSession(app, token, order);
  await intake.confirmIntakeForSession(app, token, contextForm(id));
  const quote = quoteForm(id);
  quote.set("Forwarded quotation", raw);
  const { quoteId } = await intake.recordQuoteForSession(app, token, quote);
  return { id, order, quote, quoteId };
}

test("synthetic raw quotation preserves exact whitespace, Unicode and line endings", async () => {
  const { id } = await fixture();
  const { quotes: [saved] } = await intake.readOrderForSession(app, token, id);
  assert.equal(saved.source_text, raw);
});

test("synthetic evidence is separately linked, hashed and immutable", async () => {
  const { id, quoteId } = await fixture();
  const { rows: [tables] } = await app.query("SELECT to_regclass('sewrelay.quotation_evidence') AS evidence");
  assert.ok(tables.evidence, "separate evidence table exists");
  const { quotes: [saved] } = await intake.readOrderForSession(app, token, id);
  const { rows: [record] } = await app.query("SELECT * FROM sewrelay.quotation_evidence WHERE owner_id=$1 AND id=$2", [owner,saved.evidence_id]);
  assert.ok(record);
  assert.equal(record.quotation_id, quoteId);
  assert.equal(record.order_id, id);
  assert.equal(record.sha256, createHash("sha256").update(raw,"utf8").digest("hex"));
  assert.ok(record.captured_at instanceof Date);
  for (const sql of ["UPDATE sewrelay.quotation_evidence SET raw_text=raw_text WHERE false",
    "DELETE FROM sewrelay.quotation_evidence WHERE false", "TRUNCATE sewrelay.quotation_evidence"]) {
    await assert.rejects(app.query(sql), { code:"42501" });
  }
});

test("synthetic immutable order and quote revisions exclude superseded approvals", async () => {
  const { id, order, quote, quoteId } = await fixture();
  const { rows: [tables] } = await app.query("SELECT to_regclass('sewrelay.order_revisions') AS orders, to_regclass('sewrelay.quote_revisions') AS quotes, to_regclass('sewrelay.current_revision_approvals') AS gate");
  assert.ok(tables.orders && tables.quotes && tables.gate, "both revision tables and the approval revision gate exist");
  const expiry = new Date(quote.get("Expiry") + ":00Z");
  async function approve(revision) {
    return (await admin.query(
      "INSERT INTO sewrelay.approvals(owner_id,order_id,order_revision,quotation_id,quote_revision,policy_version,nonce,idempotency_key,digest,chain_id,recipient,payment_asset,fee_asset,currency,decimals,approved_amount,fee_currency,fee_decimals,maximum_fee,quote_expires_at,expires_at) VALUES ($1,$2,1,$3,$4,'synthetic',$5,$6,repeat('a',64),1,$7,$7,$7,'USD',18,1,'USD',18,0,$8,$8) RETURNING id",
      [owner,id,quoteId,revision,randomUUID(),randomUUID(),asset,expiry])).rows[0].id;
  }
  const eligible = async approvalId => (await app.query(
    "SELECT id FROM sewrelay.current_revision_approvals WHERE owner_id=$1 AND id=$2", [owner,approvalId])).rowCount;
  const first = await approve(1);
  assert.equal(await eligible(first), 1);
  quote.set("Request key", randomUUID());
  quote.set("Quotation record ID", quoteId);
  quote.set("Quote revision", "1");
  quote.set("Materials", "25");
  await intake.reviseQuoteForSession(app, token, quote);
  assert.equal(await eligible(first), 0);
  const second = await approve(2);
  assert.equal(await eligible(second), 1);
  for (const [field,value] of contextForm(id, 1)) order.set(field,value);
  order.set("Revenue", "130");
  await intake.reviseOrderForSession(app, token, order);
  assert.equal(await eligible(second), 0);
  const { orderHistory, quoteHistory } = await intake.readOrderForSession(app, token, id);
  assert.deepEqual(orderHistory.map(item => item.revision), [1]);
  assert.deepEqual(quoteHistory.map(item => item.revision), [1]);
  assert.equal((await app.query("SELECT id FROM sewrelay.approvals WHERE owner_id=$1", [owner])).rowCount, 2);
  for (const table of ["order_revisions","quote_revisions"]) {
    await assert.rejects(app.query("UPDATE sewrelay." + table + " SET revision=1 WHERE false"), { code:"42501" });
  }
});

function digestInputs() {
  const config = { chainId: 1, assets: [{ reference: "synthetic-asset", address: asset, decimals: 18, currency: "USD" }] };
  const fields = { orderId: "synthetic-order", orderRevision: 1, supplierQuoteId: "synthetic-quote",
    supplierQuoteRevision: 1, recipient: asset, chainId: 1, currency: "USD", assetReference: "synthetic-asset",
    approvedPaymentAmount: "1", maximumFee: "0", feeAssetReference: "synthetic-asset", policyVersion: "synthetic-policy",
    approvalNonce: "synthetic-nonce", expiresAt: 2000,
    executionConstraints: { networkReference: "synthetic-network", targetReference: "synthetic-target", quoteExpiresAt: 3000 } };
  return { fields, config };
}

test("synthetic v2 digest already binds the order revision", () => {
  const { fields, config } = digestInputs();
  const { supplierQuoteRevision, ...legacy } = fields;
  assert.notEqual(core.buildApprovalDigest(legacy,config).digest,
    core.buildApprovalDigest({ ...legacy,orderRevision:2 },config).digest);
  assert.throws(() => core.buildApprovalDigest({ ...legacy,supplierQuoteRevision },config), /unexpected field/);
});

test("synthetic approval digest changes when either revision alone changes", () => {
  assert.equal(typeof core.buildRevisionApprovalDigest, "function", "revision-aware digest builder exists");
  const { fields, config } = digestInputs();
  const base = core.buildRevisionApprovalDigest(fields,config).digest;
  assert.notEqual(base, core.buildRevisionApprovalDigest({ ...fields,orderRevision:2 },config).digest);
  assert.notEqual(base, core.buildRevisionApprovalDigest({ ...fields,supplierQuoteRevision:2 },config).digest);
});

test("synthetic production login sets Secure with the former local override enabled", async () => {
  await withProduction(appUrl, async ({ origin, loginHtml }) => {
    const form = renderedAction(loginHtml, new FormData(), "Sign in");
    form.set("email", email);
    form.set("password", password);
    const response = await submitForm(origin,"/login",form);
    assert.equal(response.status,303);
    const cookie = response.headers.getSetCookie().find(item => item.startsWith("sewrelay_session="));
    assert.ok(cookie);
    assert.ok(/;\s*Secure(?:;|$)/i.test(cookie), "Secure attribute present");
  });
});

test("synthetic production already protects the five original actions across origins", async t => {
  await withProduction(appUrl, async ({ origin, loginHtml, originMismatchCount, assertOriginMismatch }) => {
    async function snapshot() {
      return Promise.all(["sessions","orders","events","suppliers","quotations"].map(async table =>
        (await app.query("SELECT to_jsonb(row)::text AS record FROM sewrelay." + table +
          " row WHERE owner_id=$1 ORDER BY record",[owner])).rows));
    }
    async function exercise(path, form, label, cookie) {
      const previous = await snapshot();
      const diagnostics = originMismatchCount();
      const denied = await submitForm(origin,path,form,"https://synthetic-cross-origin.example.invalid",cookie);
      assert.ok(denied.status >= 400);
      await assertOriginMismatch(diagnostics);
      assert.equal(denied.headers.getSetCookie().length,0);
      assert.deepEqual(await snapshot(),previous);
      const allowed = await submitForm(origin,path,form,origin,cookie);
      assert.equal(allowed.status,303);
      assert.notDeepEqual(await snapshot(),previous);
      t.diagnostic(label + ": cross-origin HTTP " + denied.status + ", same-origin HTTP " + allowed.status);
      return allowed;
    }
    const login = renderedAction(loginHtml,new FormData(),"Sign in");
    login.set("email",email);
    login.set("password",password);
    const loginResponse = await exercise("/login",login,"login");
    const cookie = loginResponse.headers.getSetCookie().find(item => item.startsWith("sewrelay_session=")).split(";")[0];
    async function formAt(path, form, label) {
      const page = await fetch(origin + path, { headers:{ cookie } });
      assert.equal(page.status,200);
      return renderedAction(await page.text(),form,label);
    }
    const order = await formAt("/orders/new",orderForm(),"Create order");
    await exercise("/orders/new",order,"create order",cookie);
    const { rows: [{ id }] } = await app.query("SELECT id FROM sewrelay.orders WHERE owner_id=$1 AND reference=$2",
      [owner,order.get("Order identifier")]);
    const detail = "/orders/" + id;
    const confirmation = await formAt(detail,contextForm(id),"Confirm intake and start sourcing");
    await exercise(detail,confirmation,"confirm intake",cookie);
    const quotation = await formAt(detail + "/quotation",quoteForm(id),"Save manual quotation");
    await exercise(detail + "/quotation",quotation,"record quotation",cookie);
    const logout = await formAt("/",new FormData(),"Sign out");
    await exercise("/",logout,"logout",cookie);
  });
});
