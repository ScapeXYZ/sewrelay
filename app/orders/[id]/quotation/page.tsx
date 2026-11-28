import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { database } from "../../../../server/db";
import { readOrderForSession } from "../../../../server/intake";
import { QuoteForm } from "../../forms";
import { ownerSession, Workspace } from "../../workspace";

export default async function NewQuote({ params }: { params: Promise<{ id: string }> }) {
  const token = await ownerSession();
  const record = await readOrderForSession(database(), token, (await params).id);
  if (!record) notFound();
  const { order } = record;
  return <Workspace>
    <Link href={"/orders/" + order.id}>← Order detail</Link>
    <h1>Manual quotation</h1>
    <p className="status">{order.reference ?? order.id} · Revision {order.revision}</p>
    <section className="panel form-panel" aria-label="Manual supplier quotation">
      {order.state === "sourcing" && order.reference
        ? <QuoteForm orderId={order.id} revision={order.revision} version={order.state_version} requestKey={randomUUID()} />
        : <p role="status">Manual quotations are available for orders in Sourcing with a saved intake specification.</p>}
    </section>
  </Workspace>;
}
