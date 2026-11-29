import { sha256, sourcingDigestDomain } from "./authorization-boundary.ts";
import type { OrderDetail, QuoteDetail } from "./intake.ts";
import type { RecipientRevision } from "./recipients.ts";
import type { compareQuote, SavedPolicy } from "./sourcing-policy.ts";

export function buildSourcingReview(owner: string, order: OrderDetail, quote: QuoteDetail, policy: SavedPolicy,
  recipient: RecipientRevision, proposalId: string, result: ReturnType<typeof compareQuote>) {
  const metrics = result.decision?.metrics;
  if (!result.eligible || !metrics) return null;
  const evaluation = JSON.stringify(result.decision, (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([left],[right]) => left < right ? -1 : left > right ? 1 : 0))
      : value);
  const conversion = result.estimatedConversion ? policy.terms.conversion : null;
  const expiresAt = Math.min(quote.expires_at.getTime(),quote.delivery_deadline.getTime(),conversion?.expiresAt ?? Infinity);
  const fields = {
    "Approver ID": owner, "Order ID": order.id, "Order reference": order.reference, "Order revision": order.revision,
    "Proposal ID": proposalId, "Quote ID": quote.id, "Quote reference": quote.reference, "Quote revision": quote.revision,
    "Supplier reference": quote.supplier_reference, "Recipient ID": recipient.supplier_id, "Recipient revision": recipient.revision,
    "Recipient reference": quote.recipient_reference, "Wallet address": recipient.address, "Chain ID": recipient.chain_id,
    "Owner-recorded control confirmation": recipient.control_note, "Evidence reference": quote.source_evidence, "Evidence hash": quote.sha256,
    "Availability": quote.availability, "Delivery deadline": quote.delivery_deadline.toISOString(),
    "Quote valid from": quote.valid_from.toISOString(), "Quote expires": quote.expires_at.toISOString(),
    "Quote currency": quote.currency, "Quote decimals": quote.decimals, "Materials (atomic)": quote.materials, "Labor (atomic)": quote.labor,
    "Policy version": policy.version, "Policy currency": metrics.currency, "Policy decimals": metrics.decimals,
    "Minimum margin (basis points)": policy.terms.minimumMarginBps, "Revenue (atomic)": metrics.revenue,
    "Supplier cost (atomic)": metrics.supplierCost, "Additional production costs (atomic)": metrics.additionalProductionCosts,
    "Estimated fees (atomic)": metrics.fees, "Maximum fee (atomic)": metrics.maximumFee,
    "Maximum expenditure (atomic)": metrics.maximumExpenditure, "Spending cap (atomic)": metrics.approvedSpendingCap,
    "Expenditure (atomic)": metrics.expenditure, "Profit (atomic)": metrics.profit, "Margin (basis points)": metrics.marginBps,
    "Conversion estimate": conversion ? JSON.stringify(conversion) : null,
    "Policy evaluation": evaluation, "Policy evaluation hash": sha256(evaluation),
    "Confirmation expires": new Date(expiresAt).toISOString(), "Nonce": proposalId,
    "Execution constraint": "financial_execution_disabled",
  };
  const canonical = JSON.stringify([sourcingDigestDomain,fields]);
  return { fields, canonical, expiresAt, digest: sha256(canonical) };
}
