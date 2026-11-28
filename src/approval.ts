import { createHash } from "node:crypto";
import { currency } from "./schemas.js";
import { integer, money, object, positiveMoney, reference, timestamp, ValidationError } from "./validation.js";

const approvalInput = object({
  orderId: reference,
  orderRevision: integer(1),
  supplierQuoteId: reference,
  recipient: reference,
  currency,
  assetReference: reference,
  approvedPaymentAmount: positiveMoney,
  maximumFee: money,
  policyVersion: reference,
  expiresAt: timestamp,
  executionConstraints: object({
    networkReference: reference,
    targetReference: reference,
    quoteExpiresAt: timestamp,
  }),
});

export function buildApprovalDigest(input: unknown) {
  const fields = approvalInput(input, "approval");
  const constraints = fields.executionConstraints;
  if (fields.expiresAt > constraints.quoteExpiresAt) {
    throw new ValidationError("approval.expiresAt", "must not outlive the quote");
  }

  const version = "sewrelay:supplier-payment-approval:v1";
  const canonical = JSON.stringify([
    version,
    fields.orderId,
    fields.orderRevision,
    fields.supplierQuoteId,
    fields.recipient,
    fields.currency,
    fields.assetReference,
    fields.approvedPaymentAmount,
    fields.maximumFee,
    fields.policyVersion,
    fields.expiresAt,
    [constraints.networkReference, constraints.targetReference, constraints.quoteExpiresAt],
  ]);
  const digest = createHash("sha256").update(canonical, "utf8").digest("hex");
  return { payload: { version, ...fields }, canonical, digest };
}
