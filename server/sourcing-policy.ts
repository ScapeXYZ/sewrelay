import { buildRevisionApprovalDigest } from "../src/approval.ts";
import { evaluateSpending } from "../src/policy.ts";
import { currency } from "../src/schemas.ts";
import { integer, positiveMoney, reference, ValidationError } from "../src/validation.ts";
import { atomicAmount, raw, utcDate, whole } from "./intake-input.ts";
import type { OrderDetail, QuoteDetail } from "./intake.ts";
import { recipientChain, type RecipientRevision } from "./recipients.ts";

function manualConversion(form: FormData, order: OrderDetail) {
  const sourceCurrency = raw(form, "Conversion from");
  const fields = ["Source decimals", "Rate numerator", "Rate denominator", "Conversion source", "Conversion valid from", "Conversion expires"];
  if (!sourceCurrency) {
    if (fields.some(field => raw(form, field) !== "")) throw new ValidationError("Conversion", "supply the full estimate or leave all conversion fields blank");
    return null;
  }
  const from = currency(sourceCurrency, "Conversion from");
  if (from === order.currency) throw new ValidationError("Conversion from", "choose a different currency from the order currency");
  const validFrom = utcDate(raw(form, "Conversion valid from"), "Conversion valid from");
  const expiresAt = utcDate(raw(form, "Conversion expires"), "Conversion expires");
  if (expiresAt <= validFrom) throw new ValidationError("Conversion expires", "must be after the validity start");
  return {
    rate: {
      from, to: currency(order.currency, "Order currency"),
      fromDecimals: integer(0,255)(whole(raw(form, "Source decimals"), "Source decimals"), "Source decimals"), toDecimals: order.decimals,
      numerator: positiveMoney(raw(form, "Rate numerator"), "Rate numerator"),
      denominator: positiveMoney(raw(form, "Rate denominator"), "Rate denominator"),
    },
    source: reference(raw(form, "Conversion source"), "Conversion source"), validFrom, expiresAt,
  };
}

export function readPolicyTerms(form: FormData, order: OrderDetail) {
  return {
    minimumMarginBps: integer(0,10000)(whole(raw(form, "Minimum margin"), "Minimum margin"), "Minimum margin"),
    maximumExpenditure: atomicAmount(raw(form, "Maximum expenditure"), order.decimals, "Maximum expenditure"),
    approvedSpendingCap: atomicAmount(raw(form, "Spending cap"), order.decimals, "Spending cap"),
    maximumFee: atomicAmount(raw(form, "Maximum fee"), order.decimals, "Maximum fee"),
    approvedRecipient: reference(raw(form, "Approved recipient"), "Approved recipient"),
    additionalProductionCosts: atomicAmount(raw(form, "Additional production costs"), order.decimals, "Additional production costs"),
    fees: atomicAmount(raw(form, "Estimated fees"), order.decimals, "Estimated fees"),
    conversion: manualConversion(form, order),
  };
}

export type SavedPolicy = {
  version: number;
  order_revision: number;
  terms: ReturnType<typeof readPolicyTerms>;
};

export function compareQuote(order: OrderDetail, quote: QuoteDetail, policy: SavedPolicy | null, now: number,
  recipient: RecipientRevision | undefined, historical = false) {
  const eligibility: string[] = [];
  if (historical) eligibility.push("superseded_quote");
  if (quote.order_revision !== order.revision) eligibility.push("order_revision_mismatch");
  if (now < quote.valid_from.getTime() || now >= quote.expires_at.getTime()) eligibility.push("quote_not_current");
  if (quote.unresolved_fields.length || order.unresolved_fields?.length) eligibility.push("unresolved_fields");
  if (quote.availability !== "available") eligibility.push("unavailable");
  if (!quote.sha256 || !quote.captured_at) eligibility.push("evidence_integrity_unavailable");
  if (!recipient) eligibility.push("recipient_required");
  else if (!recipient.active) eligibility.push("recipient_inactive");
  else if (recipient.chain_id !== recipientChain.id || recipient.supplier_id !== quote.supplier_id ||
    recipient.recipient_reference !== quote.recipient_reference) eligibility.push("recipient_registry_mismatch");
  if (!policy || policy.order_revision !== order.revision) {
    eligibility.push("current_policy_required");
    return { eligible: false, eligibility, decision: null, estimatedConversion: false };
  }
  const { terms } = policy;
  const estimate = quote.currency === order.currency ? null : terms.conversion;
  const currentEstimate = estimate && now >= estimate.validFrom && now < estimate.expiresAt;
  if (quote.currency !== order.currency && !currentEstimate) eligibility.push("current_conversion_estimate_required");
  const decision = evaluateSpending({
    order: {
      id: order.id, revision: order.revision, specification: order.specification, currency: order.currency,
      decimals: order.decimals, customerRevenue: order.revenue, deliveryDeadline: order.delivery_deadline?.getTime(),
      sourceEvidence: order.source_evidence, unresolvedFields: order.unresolved_fields,
    },
    quote: {
      id: quote.id, orderId: order.id, orderRevision: quote.order_revision, recipient: quote.recipient_reference,
      currency: quote.currency, decimals: quote.decimals, materialsCost: quote.materials, laborCost: quote.labor,
      availability: quote.availability, deliveryDeadline: quote.delivery_deadline.getTime(),
      validFrom: quote.valid_from.getTime(), expiresAt: quote.expires_at.getTime(),
      sourceEvidence: quote.source_evidence, unresolvedFields: quote.unresolved_fields,
    },
    configuration: {
      version: String(policy.version), currency: order.currency, decimals: order.decimals,
      minimumMarginBps: terms.minimumMarginBps, maximumExpenditure: terms.maximumExpenditure,
      approvedSpendingCap: terms.approvedSpendingCap, maximumFee: terms.maximumFee, approvedRecipient: terms.approvedRecipient,
    },
    additionalProductionCosts: terms.additionalProductionCosts, fees: terms.fees, now,
    conversion: currentEstimate ? estimate.rate : null,
  });
  return { eligible: eligibility.length === 0 && decision.approved, eligibility, decision, estimatedConversion: !!currentEstimate && !!decision.metrics };
}

type FinancialAuthority = { terms: unknown; chain: unknown };

// Only a verified server-side source may supply these inputs. There is no such source in 8A.1c.
export function financialReview(authority: FinancialAuthority | null) {
  if (authority === null) return { status: "blocked" as const, reasons: [
    "Verified settlement recipient and payment and fee assets are unavailable.",
    "A firm provider quote and validated execution constraints are unavailable.",
  ] };
  return { status: "review_only" as const, ...buildRevisionApprovalDigest(authority.terms, authority.chain) };
}
