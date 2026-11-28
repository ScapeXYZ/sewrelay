import { createHash } from "node:crypto";
import { currency, decimals } from "./schemas.ts";
import { integer, list, money, object, positiveMoney, reference, timestamp, ValidationError } from "./validation.ts";

function address(value: unknown, path: string): string {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(value)) {
    throw new ValidationError(path, "expected a 20-byte hexadecimal address");
  }
  return value.toLowerCase();
}

const asset = object({ reference, address, decimals, currency });
const approvalConfig = object({ chainId: integer(1), assets: list(asset, 1) });

const approvalFields = {
  orderId: reference,
  orderRevision: integer(1),
  supplierQuoteId: reference,
  recipient: address,
  chainId: integer(1),
  currency,
  assetReference: reference,
  approvedPaymentAmount: positiveMoney,
  maximumFee: money,
  feeAssetReference: reference,
  policyVersion: reference,
  approvalNonce: reference,
  expiresAt: timestamp,
  executionConstraints: object({
    networkReference: reference,
    targetReference: reference,
    quoteExpiresAt: timestamp,
  }),
};
const approvalInput = object(approvalFields);
const revisionApprovalInput = object({ ...approvalFields, supplierQuoteRevision: integer(1) });

export function buildApprovalDigest(input: unknown, configuration: unknown) {
  return digestApproval(approvalInput(input, "approval"), configuration);
}

export function buildRevisionApprovalDigest(input: unknown, configuration: unknown) {
  return digestApproval(revisionApprovalInput(input, "approval"), configuration);
}

function digestApproval(fields: ReturnType<typeof approvalInput> & { supplierQuoteRevision?: number }, configuration: unknown) {
  const config = approvalConfig(configuration, "approvalConfiguration");
  const constraints = fields.executionConstraints;
  if (fields.expiresAt > constraints.quoteExpiresAt) {
    throw new ValidationError("approval.expiresAt", "must not outlive the quote");
  }
  if (fields.chainId !== config.chainId) {
    throw new ValidationError("approval.chainId", "must match the configured chain");
  }
  const byReference = new Map(config.assets.map((entry) => [entry.reference, entry]));
  if (byReference.size !== config.assets.length ||
      new Set(config.assets.map(({ address }) => address)).size !== config.assets.length) {
    throw new ValidationError("approvalConfiguration.assets", "duplicate asset");
  }
  const paymentAsset = byReference.get(fields.assetReference);
  const feeAsset = byReference.get(fields.feeAssetReference);
  if (!paymentAsset || !feeAsset || paymentAsset.currency !== fields.currency) {
    throw new ValidationError("approval", "payment or fee asset does not match configuration");
  }

  const revision = fields.supplierQuoteRevision;
  const version = revision === undefined ? "sewrelay:supplier-payment-approval:v2" : "sewrelay:supplier-payment-approval:v3";
  const canonical = JSON.stringify([
    version,
    fields.orderId,
    fields.orderRevision,
    fields.supplierQuoteId,
    ...(revision === undefined ? [] : [revision]),
    fields.recipient,
    config.chainId,
    [paymentAsset.reference, paymentAsset.address, paymentAsset.decimals, paymentAsset.currency],
    fields.approvedPaymentAmount,
    [feeAsset.reference, feeAsset.address, feeAsset.decimals, feeAsset.currency],
    fields.maximumFee,
    fields.policyVersion,
    fields.approvalNonce,
    fields.expiresAt,
    [constraints.networkReference, constraints.targetReference, constraints.quoteExpiresAt],
  ]);
  const digest = createHash("sha256").update(canonical, "utf8").digest("hex");
  return { payload: { version, ...fields, paymentAsset, feeAsset }, canonical, digest };
}
