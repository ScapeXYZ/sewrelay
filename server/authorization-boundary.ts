import { createHash } from "node:crypto";
import { buildRevisionApprovalDigest } from "../src/approval.ts";

export const sourcingConfirmationType = "sourcing_confirmation";
export const sourcingDigestDomain = "sewrelay:non-financial-sourcing-approval:v3";
const sourcingDomains = new Set([
  "sewrelay:non-financial-sourcing-approval:v1", "sewrelay:non-financial-sourcing-approval:v2", sourcingDigestDomain,
]);

export function sha256(value: string) {
  return createHash("sha256").update(value,"utf8").digest("hex");
}

export function validateSourcingDigest(canonical: string, digest: string) {
  try {
    const payload: unknown = JSON.parse(canonical);
    return Array.isArray(payload) && sourcingDomains.has(payload[0]) && sha256(canonical) === digest;
  } catch {
    return false;
  }
}

export function validatePaymentDigest(terms: unknown, chain: unknown, digest: string) {
  try {
    return buildRevisionApprovalDigest(terms,chain).digest === digest;
  } catch {
    return false;
  }
}

// This gate is independent of the financial execution switch. A future payment
// path must supply independently verified authorization before it can be enabled.
export function paymentAuthorizationBoundary(record: { approval_type?: unknown } | null) {
  if (record?.approval_type === sourcingConfirmationType) {
    return { authorized: false, reason: "sourcing_confirmation_cannot_authorize_payment" } as const;
  }
  return { authorized: false, reason: "verified_payment_authorization_unavailable" } as const;
}
