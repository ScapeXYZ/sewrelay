import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "../server/db";
import { currentOwner, financialExecutionEnabled, listOrders } from "../server/foundation";
import { logoutAction } from "./actions";

export default async function Home() {
  const token = (await cookies()).get("sewrelay_session")?.value;
  if (!token || !await currentOwner(database(), token)) redirect("/login");
  const orders = await listOrders(database(), token);
  return <>
    <header className="topbar"><div className="frame topbar-inner">
      <span className="brand">SewRelay<span>.</span></span>
      <form action={logoutAction}><button className="quiet" type="submit">Sign out</button></form>
    </div></header>
    <main className="frame workspace">
      <p className="kicker">Local development · Owner workspace</p>
      <h1>Orders</h1>
      <p className="status">Financial execution {financialExecutionEnabled ? "enabled" : "disabled"}</p>
      <section className="panel" aria-label="Orders">
        {orders.length === 0 ? <>
          <div className="empty-mark" aria-hidden="true">≡</div>
          <h2>No orders yet</h2>
          <p>Order intake is outside this foundation release.</p>
        </> : <ul>{orders.map((order) => <li key={order.id}>
          <span>{order.id}</span> <span>{order.state.replaceAll("_", " ")}</span>
        </li>)}</ul>}
      </section>
    </main>
  </>;
}
