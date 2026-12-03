import Link from "next/link";
import { OrderJourney } from "../journey";
import { randomUUID } from "node:crypto";
import { OrderForm } from "../forms";
import { ownerSession, Workspace } from "../workspace";

export default async function NewOrder() {
  await ownerSession();
  return <Workspace>
    <Link href="/orders">← Orders</Link>
    <h1>New order</h1>
    <OrderJourney stage="Order" />
    <section className="panel form-panel" aria-label="Order intake">
      <OrderForm requestKey={randomUUID()} />
    </section>
  </Workspace>;
}
