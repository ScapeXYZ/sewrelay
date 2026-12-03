import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyOriginCoverage } from "../scripts/origin-coverage.mjs";
import { atomicAmount, displayAmount, readOrderForm, readQuoteForm } from "../server/intake-input.ts";
import { orderForm, quoteForm } from "./intake-fixtures.mjs";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "../server/credentials.ts";
import { financialExecutionEnabled } from "../server/foundation.ts";
import { verifyDependencies } from "../scripts/dependency-guard.mjs";

test("sourcing screens use confirmation terminology and disclose unverified wallet control", () => {
  const source = readFileSync("app/orders/[id]/sourcing/page.tsx","utf8");
  assert.doesNotMatch(source,/Record non-financial approval|Current sourcing approval|Approve payment|Pay now/i);
  assert.match(source,/>Confirm your choice\.</);
  assert.match(source,/button="Record sourcing confirmation"/);
  assert.match(source,/This does not move money\./);
  assert.match(source,/Wallet control not verified/);
});

test("synthetic owner password salts vary and scrypt verifies only the exact password", async () => {
  const fixture = "synthetic-password-fixture";
  const first = await hashPassword(fixture);
  const second = await hashPassword(fixture);
  assert.notDeepEqual(first.salt, second.salt);
  assert.notDeepEqual(first.hash, second.hash);
  assert.equal(await verifyPassword(fixture, first.salt, first.hash), true);
  assert.equal(await verifyPassword("synthetic-wrong-password", first.salt, first.hash), false);
});

test("the phase configuration keeps financial execution disabled", () => {
  assert.equal(financialExecutionEnabled, false);
});

test("dependency guard denies prohibited direct, lockfile and installed transitive dependencies", () => {
  assert.throws(() => verifyDependencies({ dependencies: { viem: "1.0.0" } }, {}, {}));
  for (const name of ["ethers", "viem", "@altananetwork/sdk", "web3", "@celo/contractkit"]) {
    assert.throws(() => verifyDependencies({}, { packages: { [`node_modules/pg/node_modules/${name}`]: {} } }, {}));
    assert.throws(() => verifyDependencies({}, { packages: {} }, {
      dependencies: { pg: { dependencies: { [name]: {} } } },
    }));
  }
  assert.throws(() => verifyDependencies({}, { packages: { "node_modules/bad": {
    version: "1.0.0", resolved: "https://example.invalid/package.tgz", integrity: "fixture",
  } } }, {}));
});

test("synthetic intake amounts convert exactly at zero, six and eighteen decimals", () => {
  assert.equal(atomicAmount("120", 0), "120");
  assert.equal(atomicAmount("9007199254740993.000001", 6), "9007199254740993000001");
  assert.equal(atomicAmount("0.000000000000000001", 18), "1");
  assert.equal(displayAmount("9007199254740993000001", 6), "9007199254740993.000001");
  assert.equal(displayAmount("1", 18), "0.000000000000000001");
  assert.equal(displayAmount("0", 18), "0");
});

test("origin guard detects an uncovered synthetic action and a new multiplexed command", () => {
  const source = { name:"app/synthetic.ts", text:'"use server"; export async function syntheticAction() {}' };
  const covered = 'await checkMutation("syntheticAction")';
  assert.equal(verifyOriginCoverage([source],covered),1);
  assert.throws(() => verifyOriginCoverage([{...source,text:source.text + " export async function uncoveredAction() {}"}],covered),
    /Missing \[uncoveredAction\]/);
  assert.throws(() => verifyOriginCoverage([source,{name:"server/synthetic.ts",
    text:'export const syntheticCommands = ["covered","uncovered"] as const;'}],'await checkMutation("syntheticAction:covered")'),
    /Missing \[syntheticAction:uncovered\]/);
  assert.throws(() => verifyOriginCoverage([source,{name:"app/synthetic/route.ts",
    text:'export async function POST() {}'}],covered),/Missing \[app\/synthetic\/route.ts:POST\]/);
});

test("synthetic amount parsing rejects overprecision, scientific notation and overflow", () => {
  for (const value of ["1.0000001", "1e4", "-5", "1,000", "1\n", "9".repeat(78)]) {
    assert.throws(() => atomicAmount(value, 6));
  }
});

test("synthetic intake uses the core order schema and accepts multiple specification items", () => {
  const form = orderForm();
  form.append("Specification", "Synthetic packaging");
  form.append("Quantity", "5");
  form.append("Unit", "boxes");
  const { order } = readOrderForm(form);
  assert.equal(order.customerRevenue, "120000001");
  assert.equal(order.revision, 1);
  assert.deepEqual(order.specification[1], { description: "Synthetic packaging", quantity: 5, unit: "boxes" });
});

test("synthetic malformed intake fields are rejected by form and core validation", () => {
  for (const [field, value] of [["Specification", ""], ["Quantity", "0"], ["Quantity", "9007199254740992"],
    ["Revenue", "0"], ["Currency", "EUR"], ["Decimals", "256"], ["Delivery deadline", "2090-02-30T13:00"]]) {
    const form = orderForm();
    form.set(field, value);
    assert.throws(() => readOrderForm(form));
  }
  const form = orderForm();
  form.delete("Evidence reference");
  assert.throws(() => readOrderForm(form), /Evidence reference/);
  form.append("Order identifier", "duplicate");
  assert.throws(() => readOrderForm(form), /Order identifier/);
});

test("synthetic quotes reject malformed dates, costs and absent manual confirmation", () => {
  for (const [field, value] of [["Source date", "2026-02-30"], ["Source date", "2090-01-01"],
    ["Expiry", "2026-11-28T12:00"], ["Delivery deadline", "2026-11-27T13:00"],
    ["Materials", "0"], ["Labor", "-1"], ["Manual confirmation", ""], ["Recipient reference", "<script>"]]) {
    const form = quoteForm();
    form.set(field, value);
    assert.throws(() => readQuoteForm(form));
  }
});
