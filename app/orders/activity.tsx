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
