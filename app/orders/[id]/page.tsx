import Link from "next/link";
import { OrderJourney } from "../journey";
import { orderProgress } from "../journey-status";
import { OrderActivity, SettlementFixtureActivity } from "../activity";
import { Chip } from "../../ui/components";
import { readOrderActivityForSession, readOrderConfirmationStatuses } from "../../../server/order-activity";
import { readSyntheticSettlementForSession } from "../../../server/settlement";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { database } from "../../../server/db";
import { readOrderForSession, type OrderDetail, type QuoteDetail } from "../../../server/intake";
import { displayAmount, formatOrderDeadlineWat } from "../../../server/intake-input";
import { formatAtomic, formatTime } from "../../ui/format";
import { ConfirmIntakeForm, OrderForm } from "../forms";
import { ownerSession, stateLabel, Workspace } from "../workspace";


function OrderTerms({ order }: { order: Omit<OrderDetail, "state" | "state_version"> }) {
  return <>
    {order.specification ? <ul>{order.specification.map((item, i) =>
    <li key={i}><strong>{item.quantity} {item.unit}</strong> · {item.description}</li>)}</ul>
    : <p>No intake specification is stored for this order.</p>}
    <dl className="details">
    <div><dt>Customer payment</dt><dd>{formatAtomic(order.revenue, order.decimals)} {order.currency} ({order.decimals} decimals)</dd></div>
    <div><dt>Delivery deadline</dt><dd>{order.delivery_deadline ? formatTime(order.delivery_deadline) : "Unavailable"}</dd></div>
    <div><dt>Evidence reference</dt><dd>{order.source_evidence ?? "Unavailable"}</dd></div>
    <div><dt>Unresolved fields</dt><dd>{order.unresolved_fields ? order.unresolved_fields.join(", ") || "None" : "Unavailable"}</dd></div>
    </dl>
  </>;
}

function QuoteTerms({ quote }: { quote: QuoteDetail }) {
  return <>
    <dl className="details">
      <div><dt>Recipient reference</dt><dd>{quote.recipient_reference} · Wallet control not verified</dd></div>
      <div><dt>Order revision</dt><dd>{quote.order_revision}</dd></div>
      <div><dt>Materials</dt><dd>{formatAtomic(quote.materials, quote.decimals)} {quote.currency}</dd></div>
      <div><dt>Labor</dt><dd>{formatAtomic(quote.labor, quote.decimals)} {quote.currency}</dd></div>
      <div><dt>Precision</dt><dd>{quote.decimals} decimals</dd></div>
      <div><dt>Availability</dt><dd>{stateLabel(quote.availability)}</dd></div>
      <div><dt>Delivery deadline</dt><dd>{formatTime(quote.delivery_deadline)}</dd></div>
      <div><dt>Source date</dt><dd>{quote.source_date}</dd></div>
      <div><dt>Valid from</dt><dd>{formatTime(quote.valid_from)}</dd></div>
      <div><dt>Expiry</dt><dd>{formatTime(quote.expires_at)}</dd></div>
      <div><dt>Evidence reference</dt><dd>{quote.source_evidence}</dd></div>
      <div><dt>Unresolved fields</dt><dd>{quote.unresolved_fields.join(", ") || "None"}</dd></div>
    </dl>
    {quote.source_text !== null && <details><summary>View forwarded source text</summary>
      <p>SHA-256 <code>{quote.sha256}</code></p>
      <p>Captured {quote.captured_at ? formatTime(quote.captured_at) : "at an unknown time (historical record)"}</p>
      <pre>{quote.source_text}</pre>
    </details>}
  </>;
}

export default async function OrderDetail({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; edit?: string }>;
}) {
  const token = await ownerSession();
  const record = await readOrderForSession(database(), token, (await params).id);
  if (!record) notFound();
  const { order, quotes } = record;
  const [confirmations, activity, settlement] = await Promise.all([
    readOrderConfirmationStatuses(database(), token, order.id),
    readOrderActivityForSession(database(), token, order.id),
    readSyntheticSettlementForSession(database(), token, order.id),
  ]);
  const confirmation = confirmations.get(order.id);
  const progress = orderProgress(order, confirmation?.status, confirmation?.appliesToStep);
  const context = { orderId: order.id, revision: order.revision, version: order.state_version };
  const { saved, edit } = await searchParams;
  const canEdit = !!order.reference && !!order.specification && ["intake", "sourcing"].includes(order.state);
  const editing = canEdit && edit === "order";
  const requestKey = randomUUID();
  const success = saved === "order" ? "Order saved." : saved === "intake" && order.state === "sourcing"
    ? "Intake confirmed. The order is in Sourcing." : saved === "quote" && quotes.length ? "Manual quotation saved."
    : saved === "order-revision" ? "Order revision saved." : saved === "quote-revision" ? "Quotation revision saved." : null;
  return <Workspace>
    <Link href="/orders">← Orders</Link>
    <div className="page-heading">
      <div><h1>{order.specification?.[0]?.description ?? order.reference ?? "Order details"}</h1></div>
      <Chip>{order.state === "intake" && order.reference && order.specification && order.unresolved_fields?.length === 0 ? "Ready for review" : progress.label}</Chip>
    </div>
    <OrderJourney stage={progress.stage} />
    {success && <p className="notice" role="status">{success}</p>}
    <p>Payments are unavailable. A sourcing confirmation records your decision without authorizing a payment.</p>
    {confirmation && !confirmation.appliesToStep && confirmation.status !== "current" &&
      <p>Previous sourcing confirmation {confirmation.status}.</p>}
    {order.state !== "intake" && order.reference && !editing && <Link className="button-link" href={progress.target}>{progress.action}</Link>}
    {editing && <section className="panel form-panel" aria-label="Order revision">
      <h2>Revise order</h2>
      <OrderForm requestKey={requestKey} context={{ ...context, requestKey }} specification={order.specification ?? []}
        values={{ "Order identifier": order.reference!, Currency: order.currency, Decimals: String(order.decimals),
          Revenue: displayAmount(order.revenue, order.decimals), "Delivery deadline (WAT)": formatOrderDeadlineWat(order.delivery_deadline!),
          "Evidence reference": order.source_evidence!, "Unresolved fields": order.unresolved_fields!.join("\n") }} />
    </section>}
    <section id="order-specification" className="panel form-panel" aria-label="Order detail">
      <h2>Order details</h2>
      <OrderTerms order={order} />
      <details><summary>Order reference and revision</summary><p>{order.reference ?? order.id} · Revision {order.revision}</p></details>
      {order.state === "intake" && order.reference && (order.unresolved_fields?.length
        ? <p>Update the order with the missing details before confirming.</p>
        : <ConfirmIntakeForm {...context} requestKey={randomUUID()} />)}
      {canEdit && !editing && <Link className="primary button-link" href={`/orders/${order.id}?edit=order`}>Revise order</Link>}
      {record.orderHistory.length > 0 && <details><summary>Previous order revisions</summary>
        {record.orderHistory.map(item => <section key={item.revision}>
          <h3>Revision {item.revision}</h3><OrderTerms order={item} />
        </section>)}
      </details>}
    </section>
    <section className="panel form-panel" aria-label="Supplier quotations">
      <h2>Supplier quotations</h2>
      {quotes.length ? <ul className="quote-list">{quotes.map(quote => <li key={quote.id}>
        <h3>{quote.reference} · {quote.supplier_reference} · Revision {quote.revision}</h3>
        {quote.order_revision !== order.revision && <p>This quotation applies to an earlier order revision.</p>}
        <QuoteTerms quote={quote} />
        {record.quoteHistory.some(item => item.id === quote.id) && <details><summary>Previous quotation revisions</summary>
          {record.quoteHistory.filter(item => item.id === quote.id).map(item => <section key={item.revision}>
            <h4>Revision {item.revision} · {item.supplier_reference}</h4><QuoteTerms quote={item} />
          </section>)}
        </details>}
        {order.state === "sourcing" && <Link className="button-link"
          href={`/orders/${order.id}/quotation?edit=${quote.id}`}>Revise quotation</Link>}
        {" "}<Link className="button-link" href={`/orders/${order.id}/extraction?quote=${quote.id}`}>Extraction review</Link>
      </li>)}</ul> : <p>No supplier quotations yet.</p>}
      {order.state === "intake" && <p>Confirm intake to record supplier quotations.</p>}
      {order.state === "sourcing" && order.reference && <Link className="primary button-link"
        href={"/orders/" + order.id + "/quotation"}>Add manual quotation</Link>}
    </section>
    {activity.length > 0 && <OrderActivity activity={activity} />}
    <SettlementFixtureActivity records={settlement} />
  </Workspace>;
}
