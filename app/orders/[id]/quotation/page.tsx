import Link from "next/link";
import { OrderJourney } from "../../journey";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { database } from "../../../../server/db";
import { readOrderForSession } from "../../../../server/intake";
import { displayAmount } from "../../../../server/intake-input";
import { QuoteForm } from "../../forms";
import { ownerSession, Workspace } from "../../workspace";

export default async function NewQuote({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }>;
}) {
  const token = await ownerSession();
  const record = await readOrderForSession(database(), token, (await params).id);
  if (!record) notFound();
  const { order } = record;
  const requested = (await searchParams).edit;
  const quote = requested ? record.quotes.find(item => item.id === requested) : undefined;
  if (requested && !quote) notFound();
  const values = quote ? {
    "Supplier reference": quote.supplier_reference, "Quotation identifier": quote.reference, "Recipient reference": quote.recipient_reference,
    Currency: quote.currency, Decimals: String(quote.decimals), Materials: displayAmount(quote.materials, quote.decimals),
    Labor: displayAmount(quote.labor, quote.decimals), Availability: quote.availability,
    "Delivery deadline": quote.delivery_deadline.toISOString().slice(0, 16), "Source date": quote.source_date,
    "Valid from": quote.valid_from.toISOString().slice(0, 16), Expiry: quote.expires_at.toISOString().slice(0, 16),
    "Evidence reference": quote.source_evidence, "Unresolved fields": quote.unresolved_fields.join("\n"),
  } : {};
  return <Workspace>
    <Link href={"/orders/" + order.id}>← Order detail</Link>
    <h1>{quote ? "Revise quotation" : "Add supplier quotation"}</h1>
    <p className="status">{order.reference ?? order.id} · Revision {order.revision}</p>
    <OrderJourney stage="Compare" />
    <section className="panel form-panel" aria-label="Manual supplier quotation">
      {order.state === "sourcing" && order.reference
        ? <QuoteForm key={quote?.id ?? "new"} orderId={order.id} revision={order.revision} version={order.state_version}
          requestKey={randomUUID()} values={values} {...(quote ? { edit: quote } : {})} />
        : <p role="status">Manual quotations are available for orders in Sourcing with a saved intake specification.</p>}
    </section>
  </Workspace>;
}
