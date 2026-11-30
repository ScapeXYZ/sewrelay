import Link from "next/link";
import { database } from "../../server/db";
import { financialExecutionEnabled, listOrders } from "../../server/foundation";
import { ownerSession, stateLabel, Workspace } from "./workspace";
import { Banner, ButtonLink, Card, Chip, Table } from "../ui/components";

export default async function OrdersPage() {
  const token = await ownerSession();
  const orders = await listOrders(database(), token);
  return <Workspace>
      <div className="page-heading">
        <div>
          <p className="kicker">Local development · Owner workspace</p>
          <h1>Orders</h1>
        </div>
        <ButtonLink href="/orders/new">New order</ButtonLink>
      </div>
      <Banner>Financial execution {financialExecutionEnabled ? "enabled" : "disabled"}</Banner>
      <Card aria-label="Orders">
        {orders.length === 0 ? <>
          <h2>No orders yet</h2>
          <p>Create an order to record its requirements and start intake.</p>
        </> : <Table label="Saved orders">
          <thead><tr><th scope="col">Order</th><th scope="col">Revision</th><th scope="col">Status</th></tr></thead>
          <tbody>{orders.map(order => <tr key={order.id}>
            <td><Link href={"/orders/" + order.id}>{order.reference ?? order.id}</Link></td>
            <td>{order.revision}</td><td><Chip>{stateLabel(order.state)}</Chip></td>
          </tr>)}</tbody>
        </Table>}
      </Card>
  </Workspace>;
}
