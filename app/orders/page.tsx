import Link from "next/link";
import { database } from "../../server/db";
import { listOrders } from "../../server/foundation";
import { readOrderForSession } from "../../server/intake";
import { formatAtomic, formatTime } from "../ui/format";
import { ButtonLink } from "../ui/components";
import { ownerSession, Workspace } from "./workspace";
import { orderProgress } from "./journey-status";
import { readOrderConfirmationStatuses } from "../../server/order-activity";

export default async function OrdersPage() {
  const token = await ownerSession();
  const db = database();
  const [rows, confirmations] = await Promise.all([listOrders(db, token), readOrderConfirmationStatuses(db, token)]);
  const orders = await Promise.all(rows.map(async row => (await readOrderForSession(db, token, row.id))?.order));
  return <Workspace>
    <div className="page-heading work-intro"><div><h1>Your orders</h1><p>What are you making today?</p></div>
      <Link className="button-link primary" href="/orders/new">New order <span aria-hidden="true">＋</span></Link>
    </div>
    <section aria-labelledby="continue-working" className="continue-orders"><h2 id="continue-working">Continue working</h2>
      {orders.length === 0 ? <p>No orders yet. Start a new order to get going.</p> :
        <div className="order-stack" aria-label="Saved orders">{orders.map(order => {
          if (!order) return null;
          const confirmation = confirmations.get(order.id);
          const { label, stage, progress, action, target } = orderProgress(order, confirmation?.status, confirmation?.appliesToStep);
          return <article key={order.id} className="order-card compact-order" aria-label={order.reference ?? order.id}>
            <div className="order-overview"><div>
              <h3>{order.specification?.[0]?.description ?? order.reference ?? order.id}</h3>
              <p>{order.specification?.map(item => `${item.quantity} ${item.unit}`).join(" · ") || "Quantity unavailable"}</p>
            </div><p className="order-value">{formatAtomic(order.revenue, order.decimals)} {order.currency}<small>Customer payment</small></p></div>
            <p className="hint">Due {order.delivery_deadline ? formatTime(order.delivery_deadline) : "date unavailable"}</p>
            <div className="order-footer">
              <div className="order-progress"><strong>{order.state === "intake" && order.reference && order.specification && order.unresolved_fields?.length === 0 ? "Ready for review" : label}</strong>
                {progress !== null && <><div><label htmlFor={`progress-${order.id}`}>{stage === "Approve" ? "Confirm" : stage} · Step {progress} of 4</label></div>
                <progress id={`progress-${order.id}`} value={progress} max={4} /></>}</div>
              <ButtonLink href={target}>{order.state === "intake" && order.reference && order.specification && order.unresolved_fields?.length === 0 ? "Review order" : action}</ButtonLink>
            </div>
            <details><summary>Order details</summary><dl className="details">
              <div><dt>Reference</dt><dd>{order.reference ?? order.id}</dd></div>
              <div><dt>Revision</dt><dd>{order.revision}</dd></div>
              <div><dt>Currency precision</dt><dd>{order.decimals} decimals</dd></div>
            </dl></details>
          </article>;
        })}</div>}
    </section>
  </Workspace>;
}
