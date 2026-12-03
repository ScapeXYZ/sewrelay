import Link from "next/link";
import { database } from "../../server/db";
import { listOrders } from "../../server/foundation";
import { readOrderForSession } from "../../server/intake";
import { formatAtomic, formatTime } from "../ui/format";
import { ButtonLink } from "../ui/components";
import { ownerSession, Workspace } from "./workspace";
import { orderStage } from "./journey";

export default async function OrdersPage() {
  const token = await ownerSession();
  const db = database();
  const rows = await listOrders(db, token);
  const orders = await Promise.all(rows.map(async row => (await readOrderForSession(db, token, row.id))?.order));
  return <Workspace>
    <div className="work-intro"><h1>Let's get to work.</h1><p>What are you making today?</p></div>
    <Link className="start-order" href="/orders/new">
      <span><strong>Start a new order</strong><span>Tell us what your customer needs.</span></span>
      <span aria-hidden="true">→</span>
    </Link>
    <section aria-labelledby="continue-working" className="continue-orders"><h2 id="continue-working">Continue working</h2>
      {orders.length === 0 ? <p>No orders yet. Start a new order to get going.</p> :
        <div className="order-stack" aria-label="Saved orders">{orders.map(order => {
          if (!order) return null;
          const stage = orderStage(order.state);
          const href = `/orders/${order.id}`;
          const nextAction = stage === "Order" || !order.reference ? "Finish order details" : stage === "Compare" ? "Compare suppliers" : "Review your choice";
          const target = stage === "Order" || !order.reference ? href : href + (stage === "Compare" ? "/sourcing#compare" : "/sourcing#approve");
          const progress = stage === "Order" ? 1 : stage === "Compare" ? 2 : 3;
          return <article key={order.id} className="order-card compact-order" aria-label={order.reference ?? order.id}>
            <div className="order-overview"><div>
              <h3>{order.specification?.[0]?.description ?? order.reference ?? order.id}</h3>
              <p>{order.specification?.map(item => `${item.quantity} ${item.unit}`).join(" · ") || "Quantity unavailable"}</p>
            </div><p className="order-value">{formatAtomic(order.revenue, order.decimals)} {order.currency}<small>Customer order value</small></p></div>
            <div className="order-footer">
              <div className="order-progress"><label htmlFor={`progress-${order.id}`}>{stage} · Step {progress} of 4</label>
                <progress id={`progress-${order.id}`} value={progress} max={4} /></div>
              <ButtonLink href={target}>{nextAction}</ButtonLink>
            </div>
            <details><summary>Order details</summary><dl className="details">
              <div><dt>Reference</dt><dd>{order.reference ?? order.id}</dd></div>
              <div><dt>Revision</dt><dd>{order.revision}</dd></div>
              <div><dt>Currency precision</dt><dd>{order.decimals} decimals</dd></div>
              <div><dt>Deadline</dt><dd>{order.delivery_deadline ? formatTime(order.delivery_deadline) : "Unavailable"}</dd></div>
            </dl></details>
          </article>;
        })}</div>}
    </section>
  </Workspace>;
}
