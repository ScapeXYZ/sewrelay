import Link from "next/link";
import { randomUUID } from "node:crypto";
import { OrderForm } from "../forms";
import { ownerSession, Workspace } from "../workspace";

export default async function NewOrder() {
  await ownerSession();
  return <Workspace>
    <Link href="/">← Orders</Link>
    <h1>New order</h1>
    <section className="panel form-panel" aria-label="Order intake">
      <OrderForm requestKey={randomUUID()} />
    </section>
  </Workspace>;
}
