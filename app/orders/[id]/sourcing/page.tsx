import { TextilePreview } from "../../textile-preview";
import Link from "next/link";
import { Suspense } from "react";
import { OrderJourney } from "../../journey";
import { orderProgress } from "../../journey-status";
import { readOrderConfirmationStatuses } from "../../../../server/order-activity";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { database } from "../../../../server/db";
import { displayAmount } from "../../../../server/intake-input";
import { formatAtomic, formatTime } from "../../../ui/format";
import { readSourcingForSession } from "../../../../server/sourcing";
import type { SpendingDecision } from "../../../../src/policy";
import { SourcingForm } from "../../sourcing-form";
import { saveRecipientAction } from "../../sourcing-action";
import { ContextFields, MutationForm } from "../../forms";
import { recipientChain } from "../../../../server/recipients";
import { Banner, Chip, Receipt } from "../../../ui/components";
import { ownerSession, stateLabel, Workspace } from "../../workspace";

const reasons: Record<string,string> = {
  superseded_quote: "A newer quotation revision exists.",
  order_revision_mismatch: "The quotation is for an earlier order revision.",
  quote_not_current: "The quotation is expired or its validity has not started.",
  unresolved_fields: "Order or quotation fields are unresolved.",
  unavailable: "Availability is unconfirmed or unavailable.",
  evidence_integrity_unavailable: "Captured text evidence with an integrity hash is required.",
  current_policy_required: "Save a policy for the current order revision.",
  recipient_required: "Record the supplier's approved recipient before selecting this quote.",
  recipient_inactive: "The latest recipient revision is inactive.",
  recipient_registry_mismatch: "The recorded recipient does not match the supplier, chain or quotation.",
  current_conversion_estimate_required: "A current explicit conversion estimate is required.",
  invalid_input: "The policy inputs are invalid.",
  currency_mismatch: "Currencies or precision cannot be compared with the supplied conversion.",
  order_mismatch: "The quotation does not match the order revision.",
  delivery_deadline: "The supplier deadline is past or exceeds the order deadline.",
  recipient_mismatch: "The recipient differs from the approved reference.",
  excessive_fees: "Estimated fees exceed the fee ceiling.",
  insufficient_margin: "The margin is below the configured minimum.",
  maximum_expenditure_exceeded: "Expenditure exceeds the configured maximum.",
  approved_cap_exceeded: "Expenditure exceeds the spending cap.",
};


function PolicyResult({ decision }: { decision: SpendingDecision | null }) {
  if (!decision) return <p>Policy evaluation is blocked.</p>;
  const { metrics } = decision;
  function amount(value: string) {
    return metrics ? formatAtomic(value,metrics.decimals) + " " + metrics.currency : value;
  }
  return <>
    <p><strong>Policy {decision.approved ? "passed" : "rejected"}</strong></p>
    {decision.reasons.length > 0 && <ul>{decision.reasons.map(reason => <li key={reason.code}>
      {reasons[reason.code]} {reason.path && <small>{reason.path} {reason.detail}</small>}
      <small> ({reason.code})</small>
    </li>)}</ul>}
    {metrics && <dl className="details">
      <div><dt>Revenue</dt><dd>{amount(metrics.revenue)}</dd></div>
      <div><dt>Supplier cost</dt><dd>{amount(metrics.supplierCost)}</dd></div>
      <div><dt>Additional production costs</dt><dd>{amount(metrics.additionalProductionCosts)}</dd></div>
      <div><dt>Estimated fees</dt><dd>{amount(metrics.fees)}</dd></div>
      <div><dt>Total expenditure</dt><dd>{amount(metrics.expenditure)}</dd></div>
      <div><dt>Estimated profit</dt><dd>{amount(metrics.profit)}</dd></div>
      <div><dt>Margin</dt><dd>{formatAtomic(metrics.marginBps,2)}%</dd></div>
    </dl>}
  </>;
}

const notices: Record<string,string> = {
  recipient: "Recipient revision saved.",
  "save-policy": "Policy saved. Review the quotation results before proposing a plan.",
  propose: "Sourcing proposal saved. Review the selected terms before confirming.",
  confirm: "Sourcing plan reviewed. You can now record the sourcing confirmation.",
  approve: "Sourcing confirmation recorded. This does not move money.",
  reopen: "The order is back in Sourcing. Earlier sourcing confirmations remain in history.",
};

export default async function SourcingPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }>;
}) {
  const token = await ownerSession();
  const data = await readSourcingForSession(database(),token,(await params).id);
  if (!data) notFound();
  const { order, policy, proposal, comparison, approvals, financial, paymentAuthorization, recipients, review } = data;
  const confirmation = (await readOrderConfirmationStatuses(database(), token, order.id)).get(order.id);
  const progress = orderProgress(order, confirmation?.status, confirmation?.appliesToStep);
  const suppliers = [...new Map(comparison.filter(item => !item.historical).map(item => [item.quote.supplier_id,item])).values()];
  const selected = proposal && comparison.find(item => item.quote.id === proposal.quote_id && item.quote.revision === proposal.quote_revision);
  const eligible = comparison.filter(({historical,result}) => !historical && result.eligible && result.decision?.metrics);
  const best = eligible.find(candidate => eligible.every(other => candidate === other ||
    BigInt(candidate.result.decision!.metrics!.expenditure) < BigInt(other.result.decision!.metrics!.expenditure)));
    const nextCost = best ? eligible.filter(item => item !== best).map(item => BigInt(item.result.decision!.metrics!.expenditure))
    .reduce<bigint | undefined>((lowest, amount) => lowest === undefined || amount < lowest ? amount : lowest, undefined) : undefined;
  const difference = nextCost === undefined || !best ? undefined : nextCost - BigInt(best.result.decision!.metrics!.expenditure);
  const active = policy?.order_revision === order.revision ? policy : null;
  const estimate = active?.terms.conversion;
  const formContext = () => ({ orderId: order.id, revision: order.revision, version: order.state_version, requestKey: randomUUID() });
  const status = (await searchParams).saved;
  const mayEdit = ["sourcing","proposed_plan","awaiting_approval"].includes(order.state);
  const monetary = (value: string | undefined) => value === undefined ? "" : displayAmount(value,order.decimals);
  return <Workspace>
    <Link href={"/orders/" + order.id}>← Order detail</Link>
    <div className="page-heading"><div><h1>{order.state === "sourcing" ? "Choose your supplier." : "Review your sourcing plan."}</h1><details><summary>Order reference</summary><p>{order.reference} · Revision {order.revision}</p></details></div>
      <Chip>{progress.label}</Chip>
    </div>
    <OrderJourney stage={progress.stage} />
    <nav className="sourcing-jump" aria-label="Order workflow">
      <a href="#compare">Compare</a><a href="#spending-rules">Spending rules</a><a href="#approve">Confirm</a><a href="#pay">Payment readiness</a>
    </nav>
    <Banner><strong>Financial execution disabled.</strong> This workspace records sourcing decisions.</Banner>
    {status && notices[status] && <p className="notice" role="status">{notices[status]}</p>}
    <section className="panel form-panel" id="compare" aria-label="Quotation comparison">
      <div className="page-heading"><h2>{comparison.length ? "Compare supplier offers" : "Add your supplier offers."}</h2>{order.state === "sourcing" && order.reference && <Link className="button-link primary" href={`/orders/${order.id}/quotation`}>{comparison.length ? "Add another quote" : "Add supplier quotation"}</Link>}</div>
      {comparison.length > 0 && order.specification?.length && <p>Requested quantity: {order.specification.map(item => `${item.quantity} ${item.unit}`).join(", ")}.</p>}
      {estimate && <p>Manual conversion estimate {estimate.rate.numerator}/{estimate.rate.denominator} {estimate.rate.to} per {estimate.rate.from}, source {estimate.source}, valid {formatTime(new Date(estimate.validFrom))} to {formatTime(new Date(estimate.expiresAt))}.</p>}
      {comparison.length === 0 ? <p>Have a price from a supplier? Add it here and SewRelay will help you compare your options.</p> : <ul className="comparison-grid">{comparison.map(({quote,historical,result}) =>
        <li key={quote.id + ":" + quote.revision}>
          <div className="page-heading"><h3>{quote.supplier_reference}</h3>
            <Chip warning={!result.eligible}>{result.eligible ? "Eligible" : "Ineligible"}</Chip></div>
          <p className="quote-total"><strong>{formatAtomic((BigInt(quote.materials) + BigInt(quote.labor)).toString(),quote.decimals)} {quote.currency}</strong></p>
          {best?.quote.id === quote.id && best.quote.revision === quote.revision && <p className="best-offer">{eligible.length === 1 ? "Only eligible offer" : difference === undefined ? "Lowest eligible total cost" : `${formatAtomic(difference.toString(), order.decimals)} ${order.currency} less than the next eligible offer`}</p>}
          <dl className="details">
            <div><dt>Materials</dt><dd>{formatAtomic(quote.materials,quote.decimals)} {quote.currency}</dd></div>
            <div><dt>Labor</dt><dd>{formatAtomic(quote.labor,quote.decimals)} {quote.currency}</dd></div>
            <div><dt>Availability</dt><dd>{stateLabel(quote.availability)}</dd></div>
            <div><dt>Delivery deadline</dt><dd>{formatTime(quote.delivery_deadline)}</dd></div>
          </dl>
          <details><summary>Quote validity and evidence</summary><dl className="details">
            <div><dt>Quote reference</dt><dd>{quote.reference} · Revision {quote.revision}</dd></div>
            <div><dt>Currency precision</dt><dd>{quote.currency} · {quote.decimals} decimals</dd></div>
            <div><dt>Validity</dt><dd>{formatTime(quote.valid_from)} to {formatTime(quote.expires_at)}</dd></div>
            <div><dt>Evidence</dt><dd>{quote.source_evidence}<br /><code>{quote.sha256 ?? "Hash unavailable"}</code></dd></div>
            <div><dt>Revision match</dt><dd>{quote.order_revision === order.revision ? "Current order revision" : "Earlier order revision"}{historical && " · Superseded quote"}</dd></div>
          </dl></details>
          {result.eligibility.length > 0 && <ul>{result.eligibility.map(code => <li key={code}>{reasons[code]}</li>)}</ul>}
          {result.estimatedConversion && <p>Policy amounts use the manual conversion estimate.</p>}
          <PolicyResult decision={result.decision} />
          {order.state === "sourcing" && result.eligible && active && <SourcingForm context={formContext()} command="propose" button="Review this supplier">
            <input type="hidden" name="Quotation record ID" value={quote.id} />
            <input type="hidden" name="Quote revision" value={quote.revision} />
            <input type="hidden" name="Policy version" value={active.version} />
          </SourcingForm>}
        </li>)}</ul>}
    </section>
    <Suspense fallback={null}><TextilePreview /></Suspense>
    <section className="panel form-panel" aria-label="Approved recipient registry">
      <h2>Approved recipient registry</h2>
      <p>Enter addresses yourself. Format validation and your confirmation note do not establish wallet ownership.</p>
      {suppliers.length === 0 && <p>Record a supplier quotation before adding a recipient.</p>}
      {suppliers.map(({quote,recipient}) => <details key={quote.supplier_id}>
        <summary>{quote.supplier_reference} · {recipient ? `Revision ${recipient.revision} · ${recipient.active ? "Active" : "Inactive"}` : "Recipient required"}</summary>
        {recipient && <p><code>{recipient.address}</code> · {recipientChain.name} ({recipient.chain_id}) · Wallet control not verified</p>}
        <MutationForm action={saveRecipientAction} button="Save recipient revision">
          <ContextFields {...formContext()} />
          <input type="hidden" name="Supplier ID" value={quote.supplier_id} />
          <input type="hidden" name="Recipient revision" value={recipient?.revision ?? 0} />
          <div className="form-grid">
            <label>Chain<select name="Chain ID" defaultValue={recipientChain.id}><option value={recipientChain.id}>{recipientChain.name} ({recipientChain.id})</option></select></label>
            <label>Status<select name="Recipient status" defaultValue={recipient?.active === false ? "inactive" : "active"}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
            <label>Wallet address<input name="Wallet address" required maxLength={42} spellCheck={false} autoComplete="off" /></label>
            <label>Repeat wallet address<input name="Repeat wallet address" required maxLength={42} spellCheck={false} autoComplete="off" /></label>
          </div>
          <label>How you confirmed wallet control<input name="Control confirmation" required maxLength={2000} /></label>
        </MutationForm>
        {recipient && <details><summary>Recipient revision history</summary><ul>{recipients.filter(item => item.supplier_id === quote.supplier_id).map(item =>
          <li key={item.revision}>Revision {item.revision} · {item.active ? "Active" : "Inactive"} · {formatTime(item.recorded_at)}<br />
            <code>{item.address}</code> · Wallet control not verified<br />{item.control_note}</li>)}</ul></details>}
      </details>)}
    </section>
    <section className="panel form-panel" id="spending-rules" aria-label="Policy configuration">
      <h2>Spending rules</h2>
      <p>Amounts use {order.currency} with {order.decimals} decimals. {active ? "Active policy version " + active.version + "." : "A current policy is required."}</p>
      {mayEdit && <SourcingForm context={formContext()} command="save-policy" button="Save policy"
        save="I reviewed these policy terms and any conversion estimate.">
        <input type="hidden" name="Policy version" value={policy?.version ?? 0} />
        <div className="form-grid">
          <label>Minimum margin (basis points)<input required name="Minimum margin" inputMode="numeric" defaultValue={active?.terms.minimumMarginBps} /></label>
          <label>Approved recipient reference <small>Wallet control not verified</small><input required name="Approved recipient" defaultValue={active?.terms.approvedRecipient} /></label>
          {[
            ["Maximum expenditure",active?.terms.maximumExpenditure],["Spending cap",active?.terms.approvedSpendingCap],
            ["Maximum fee",active?.terms.maximumFee],["Estimated fees",active?.terms.fees],
            ["Additional production costs",active?.terms.additionalProductionCosts],
          ].map(([name,value]) => <label key={name}>{name}<input required name={name} inputMode="decimal" defaultValue={monetary(value)} /></label>)}
        </div>
        <details><summary>Manual conversion estimate (optional)</summary>
          <p>Enter destination major units per source major unit as numerator ÷ denominator. Times are UTC. This owner-supplied estimate has no Textile firm quote.</p>
          <div className="form-grid">
            <label>Source currency<select name="Conversion from" defaultValue={estimate?.rate.from ?? ""}>
              <option value="">No conversion</option>{["USD","NGN","USDT","CNGN"].filter(code => code !== order.currency).map(code =>
                <option key={code}>{code}</option>)}
            </select></label>
            <label>Source decimals<input name="Source decimals" inputMode="numeric" defaultValue={estimate?.rate.fromDecimals} /></label>
            <label>Rate numerator<input name="Rate numerator" inputMode="numeric" defaultValue={estimate?.rate.numerator} /></label>
            <label>Rate denominator<input name="Rate denominator" inputMode="numeric" defaultValue={estimate?.rate.denominator} /></label>
            <label>Conversion source<input name="Conversion source" defaultValue={estimate?.source} /></label>
            <label>Valid from (UTC)<input name="Conversion valid from" type="datetime-local" defaultValue={estimate ? new Date(estimate.validFrom).toISOString().slice(0,16) : ""} /></label>
            <label>Expires (UTC)<input name="Conversion expires" type="datetime-local" defaultValue={estimate ? new Date(estimate.expiresAt).toISOString().slice(0,16) : ""} /></label>
          </div>
        </details>
        {proposal && <p>Saving a new policy returns this order to Sourcing and supersedes the current plan.</p>}
      </SourcingForm>}
    </section>
    <section className="panel form-panel" id="approve" aria-label="Sourcing confirmation">
      <h2>Confirm your choice.</h2>
      <p>This does not move money.</p>
      {proposal && selected ? <>
        <p><strong>{selected.quote.supplier_reference}</strong> · Delivery by {formatTime(selected.quote.delivery_deadline)}</p>
        <details><summary>Selected quote details</summary><p>Quote {selected.quote.reference} · quotation revision {proposal.quote_revision} · order revision {proposal.order_revision} · policy version {proposal.policy_version}.</p></details>
        <PolicyResult decision={selected.result.decision} />
        {order.state === "proposed_plan" && selected.result.eligible && <SourcingForm context={formContext()} command="confirm" button="Confirm sourcing plan"
          save="I confirm this supplier and these sourcing terms."><input type="hidden" name="Proposal ID" value={proposal.id} /></SourcingForm>}
        {order.state === "awaiting_approval" && review && !approvals.some(item => item.proposal_id === proposal.id) &&
          <section aria-label="Exact sourcing confirmation review">
            <h3>Review the exact sourcing confirmation terms</h3>
            <p>Wallet control not verified</p>
            <p>Recipient: {review.fields["Recipient reference"]} · <code>{review.fields["Wallet address"]}</code></p>
            <details><summary>View all exact terms and review digest</summary>
              <p>Review digest <code>{review.digest}</code></p>
              <dl className="details">{Object.entries(review.fields).map(([label,value]) =>
                <div key={label}><dt>{label}</dt><dd>{value ?? "None"}</dd></div>)}</dl>
            </details>
            <SourcingForm context={formContext()} command="approve" button="Record sourcing confirmation"
              save="I confirm these exact terms for internal sourcing review.">
              <input type="hidden" name="Proposal ID" value={proposal.id} />
              <input type="hidden" name="Reviewed digest" value={review.digest} />
            </SourcingForm>
          </section>}
      </> : <p>Select an eligible quotation to start a sourcing proposal.</p>}
      {proposal && <SourcingForm context={formContext()} command="reopen" button="Return to Sourcing"
        save="I understand this supersedes the current proposal and any sourcing confirmation." />}
      <h3>Sourcing confirmation history</h3>
      {approvals.length === 0 ? <p>No sourcing confirmations recorded.</p> : <ul className="quote-list">{approvals.map(item => <li key={item.proposal_id}><Receipt label="Sourcing confirmation record">
        <strong>{item.current ? "Current sourcing confirmation" : "Superseded or expired sourcing confirmation"}</strong>
        <p>Recorded {formatTime(item.recorded_at)} · Valid until {formatTime(item.expires_at)}</p>
        <dl className="details"><div><dt>Digest</dt><dd><code>{item.digest}</code></dd></div><div><dt>Nonce</dt><dd>{item.nonce}</dd></div></dl>
        <details><summary>Canonical sourcing confirmation details</summary><p>Wallet control not verified</p><pre>{item.canonical}</pre></details>
      </Receipt></li>)}</ul>}
    </section>
    <section className="panel form-panel" id="pay" aria-label="Payment readiness">
      <h2>Pay your supplier.</h2>
      <p>Payments are disabled. A sourcing confirmation records your decision and does not authorize a transaction.</p>
      <p><Link href="/evidence#textile-evidence">View public transaction evidence</Link></p>
      {!paymentAuthorization.authorized && <h3>Settlement authorization blocked</h3>}
      {financial.status === "blocked" && <ul>{financial.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
    </section>
  </Workspace>;
}
