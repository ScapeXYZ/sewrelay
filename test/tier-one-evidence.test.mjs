import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { readTierOneEvidence } from "../app/evidence/tier-one.ts";
import { paymentAuthorizationBoundary } from "../server/authorization-boundary.ts";

const hash = "0x" + "ab".repeat(32);
const manifest = {
  version: 1,
  textileConversion: {
    kind: "textile_conversion", chainId: 42220, transactionHash: hash,
    verification: {
      receiptTransactionHash: hash, receiptStatus: "success", blockNumber: "12345",
      usdTDebitAtomic: "1000000", cngnCreditAtomic: "1440000000",
      attributionCodes: ["celo_a320d50f98ec"],
    },
  },
};

test("the publication manifest starts empty with no simulated transaction", async () => {
  const file = await readFile(new URL("../docs/evidence/tier-one-execution.json", import.meta.url), "utf8");
  assert.deepEqual(JSON.parse(file), { version: 1, textileConversion: null });
  assert.equal(readTierOneEvidence(JSON.parse(file)), null);
});

test("Tier 1 fails closed on incomplete, mismatched or non-conversion evidence", () => {
  const { textileConversion: entry } = manifest;
  for (const invalid of [
    { ...entry, transactionHash: "0x1234" },
    { ...entry, transactionHash: "0x" + "00".repeat(32) },
    { ...entry, verification: undefined },
    { ...entry, kind: "supplier_payment" },
    { ...entry, chainId: 1 },
    { ...entry, claimToken: "synthetic-private-field" },
    { ...entry, verification: { ...entry.verification, receiptStatus: "reverted" } },
    { ...entry, verification: { ...entry.verification, receiptTransactionHash: "0x" + "cd".repeat(32) } },
    { ...entry, verification: { ...entry.verification, cngnCreditAtomic: "0" } },
    { ...entry, verification: { ...entry.verification, attributionCodes: ["celo_a320d50f98ec", "celo_a320d50f98ec"] } },
  ]) assert.equal(readTierOneEvidence({ version: 1, textileConversion: invalid }), null);
  assert.equal(readTierOneEvidence({ ...manifest, supplierPayment: entry }), null);
});

test("a complete synthetic conversion projection stays distinct from payment authorization", () => {
  const verified = readTierOneEvidence(manifest);
  assert.equal(verified.kind, "textile_conversion");
  assert.equal(verified.transactionHash, hash);
  assert.equal(verified.usdTDebitAtomic, "1000000");
  assert.equal(verified.cngnCreditAtomic, "1440000000");
  assert.deepEqual(paymentAuthorizationBoundary(verified), {
    authorized: false, reason: "verified_payment_authorization_unavailable",
  });
  assert.equal(paymentAuthorizationBoundary({ ...verified, approval_type: "payment_approval" }).authorized, false);
});
