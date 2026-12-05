import type { SyntheticSettlementStatus } from "../../server/settlement";
import type { Activity } from "../../server/order-activity";
import { Chip } from "../ui/components";
import { formatTime } from "../ui/format";
import styles from "./workspace.module.css";

function activityLabel({ source, detail }: Activity) {
  switch (source) {
    case "fixture":
    case "provider":
      return [source === "fixture" ? "Fixture-based extraction" : "Provider extraction",
        detail === "suggested" ? "Suggestions recorded for owner review" : "Manual entry needed"];
    case "owner":
      return ["Owner action", detail === "policy" ? "Spending rules saved" : "Quotation source recorded"];
    case "comparison":
      return ["Deterministic comparison", "Eligible offer selected for review"];
    case "decision":
      return ["Sourcing decision", detail === "confirmed" ? "Non-financial sourcing confirmation recorded" : "Proposal moved to final confirmation"];
    case "state":
      if (detail === "intake:sourcing") return ["Owner action", "Intake confirmed"];
      if (detail.endsWith(":sourcing")) return ["Owner action", "Returned to sourcing"];
      if (detail.endsWith(":failed")) return ["Order status", "Order marked failed"];
      if (detail.endsWith(":supplier_acceptance")) return ["Order status", "Order moved to supplier acceptance"];
      return ["Order status", detail.endsWith(":reconciliation") ? "Order moved to reconciliation" : "Settlement state changed"];
  }
}

export function OrderActivity({ activity }: { activity: Activity[] }) {
  return <section id="order-activity" className="panel form-panel" aria-labelledby="order-activity-heading">
    <h2 id="order-activity-heading">Recent activity</h2>
    {activity.length === 0 ? <p>No activity recorded yet.</p> :
      <ol className={styles.activity}>{activity.map((item, index) => {
        const [category, label] = activityLabel(item);
        return <li key={index}>
          <div><Chip>{category}</Chip><p>{label}</p></div>
          <time dateTime={item.at.toISOString()}>{formatTime(item.at)}</time>
        </li>;
      })}</ol>}
  </section>;
}

const settlementLabels = {
  fixture_reserved: "Payout preparation reserved",
  fixture_held: "Reconciliation on hold",
  fixture_verified: "Fixture receipt verified",
} satisfies Record<SyntheticSettlementStatus, string>;

export function SettlementFixtureActivity({ records }: {
  records: { attempt_id: string; mode: "synthetic"; status: SyntheticSettlementStatus; created_at: Date }[];
}) {
  if (!records.length) return null;
  return <section className="panel form-panel" aria-labelledby="settlement-fixture-heading">
    <h2 id="settlement-fixture-heading">Supplier payout review</h2>
    <p>Offline fixture for this order. This section shows cNGN payout preparation and receipt review. No money moved.</p>
    <ul className={styles.activity}>{records.map(record => <li key={record.attempt_id}>
      <div><Chip>Offline fixture</Chip><p>{settlementLabels[record.status]}</p>
        {record.status === "fixture_held" && <p>The outcome is unknown or awaiting verification.</p>}
      </div>
      <time dateTime={record.created_at.toISOString()}>{formatTime(record.created_at)}</time>
    </li>)}</ul>
  </section>;
}