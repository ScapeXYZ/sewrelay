import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { database } from "../../../server/db";
import { readOrderForSession } from "../../../server/intake";
import { displayAmount } from "../../../server/intake-input";
import { ConfirmIntakeForm } from "../forms";
import { ownerSession, stateLabel, Workspace } from "../workspace";

function utc(date: Date) {
  return date.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export default async function OrderDetail({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const token = await ownerSession();
  const record = await readOrderForSession(database(), token, (await params).id);
  if (!record) notFound();
  const { order, quotes } = record;
  const context = { orderId: order.id, revision: order.revision, version: order.state_version };
  const saved = (await searchParams).saved;
  const success = saved === "order" ? "Order saved." : saved === "intake" && order.state === "sourcing"
    ? "Intake confirmed. The order is in Sourcing." : saved === "quote" && quotes.length ? "Manual quotation saved." : null;
  return <Workspace>
    <Link href="/">← Orders</Link>
    <div className="page-heading">
      <div><h1>{order.reference ?? order.id}</h1><p className="status">Revision {order.revision}</p></div>
      <span className="badge">{stateLabel(order.state)}</span>
    </div>
    {success && <p className="notice" role="status">{success}</p>}
    <section className="panel form-panel" aria-label="Order detail">
      <h2>Order specification</h2>
      {order.specification ? <ul>{order.specification.map((item, i) =>
        <li key={i}><strong>{item.quantity} {item.unit}</strong> · {item.description}</li>)}</ul>
        : <p>No intake specification is stored for this order.</p>}
      <dl className="details">
        <div><dt>Revenue</dt><dd>{displayAmount(order.revenue, order.decimals)} {order.currency} ({order.decimals} decimals)</dd></div>
        <div><dt>Delivery deadline</dt><dd>{order.delivery_deadline ? utc(order.delivery_deadline) : "Unavailable"}</dd></div>
        <div><dt>Evidence reference</dt><dd>{order.source_evidence ?? "Unavailable"}</dd></div>
        <div><dt>Unresolved fields</dt><dd>{order.unresolved_fields ? order.unresolved_fields.join(", ") || "None" : "Unavailable"}</dd></div>
      </dl>
      {order.state === "intake" && order.reference && (order.unresolved_fields?.length
        ? <p>Resolve the listed fields before confirming intake. Draft editing is unavailable in this increment.</p>
        : <ConfirmIntakeForm {...context} requestKey={randomUUID()} />)}
    </section>
    <section className="panel form-panel" aria-label="Supplier quotations">
      <h2>Supplier quotations</h2>
      {quotes.length ? <ul className="quote-list">{quotes.map(quote => <li key={quote.id}>
        <h3>{quote.reference} · {quote.supplier_reference}</h3>
        <dl className="details">
          <div><dt>Recipient reference</dt><dd>{quote.recipient_reference}</dd></div>
          <div><dt>Order revision</dt><dd>{quote.order_revision}</dd></div>
          <div><dt>Materials</dt><dd>{displayAmount(quote.materials, quote.decimals)} {quote.currency}</dd></div>
          <div><dt>Labor</dt><dd>{displayAmount(quote.labor, quote.decimals)} {quote.currency}</dd></div>
          <div><dt>Precision</dt><dd>{quote.decimals} decimals</dd></div>
          <div><dt>Availability</dt><dd>{stateLabel(quote.availability)}</dd></div>
          <div><dt>Delivery deadline</dt><dd>{utc(quote.delivery_deadline)}</dd></div>
          <div><dt>Source date</dt><dd>{quote.source_date}</dd></div>
          <div><dt>Valid from</dt><dd>{utc(quote.valid_from)}</dd></div>
          <div><dt>Expiry</dt><dd>{utc(quote.expires_at)}</dd></div>
          <div><dt>Evidence reference</dt><dd>{quote.source_evidence}</dd></div>
          <div><dt>Unresolved fields</dt><dd>{quote.unresolved_fields.join(", ") || "None"}</dd></div>
        </dl>
        {quote.source_text && <details><summary>View forwarded source text</summary><pre>{quote.source_text}</pre></details>}
      </li>)}</ul> : <p>No supplier quotations yet.</p>}
      {order.state === "intake" && <p>Confirm intake to record supplier quotations.</p>}
      {order.state === "sourcing" && order.reference && <Link className="primary button-link"
        href={"/orders/" + order.id + "/quotation"}>Add manual quotation</Link>}
    </section>
  </Workspace>;
}
