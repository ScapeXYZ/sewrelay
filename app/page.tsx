import Link from "next/link";
import { database } from "../server/db";
import { financialExecutionEnabled, listOrders } from "../server/foundation";
import { ownerSession, stateLabel, Workspace } from "./orders/workspace";

export default async function Home() {
  const token = await ownerSession();
  const orders = await listOrders(database(), token);
  return <Workspace>
      <div className="page-heading">
        <div>
          <p className="kicker">Local development · Owner workspace</p>
          <h1>Orders</h1>
          <p className="status">Financial execution {financialExecutionEnabled ? "enabled" : "disabled"}</p>
        </div>
        <Link className="primary button-link" href="/orders/new">New order</Link>
      </div>
      <section className="panel" aria-label="Orders">
        {orders.length === 0 ? <>
          <div className="empty-mark" aria-hidden="true">≡</div>
          <h2>No orders yet</h2>
          <p>Create an order to record its requirements and start intake.</p>
        </> : <ul className="records">{orders.map((order) => <li key={order.id}>
          <Link href={"/orders/" + order.id}>{order.reference ?? order.id}</Link>
          <span>Revision {order.revision} · {stateLabel(order.state)}</span>
        </li>)}</ul>}
      </section>
  </Workspace>;
}
