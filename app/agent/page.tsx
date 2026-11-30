import { PublicShell } from "../presentation/shell";
import styles from "../presentation/presentation.module.css";
import { Card } from "../ui/components";

export const metadata = { title: "Agent | SewRelay" };

export default function AgentPage() {
  return <PublicShell page="/agent">
    <div className={styles.shellHeading}>
      <h1>Agent</h1>
      <p className={styles.lead}>Identity and execution status</p>
    </div>
    <Card aria-labelledby="identity-status">
      <h2 id="identity-status">ERC-8004 identity not registered yet</h2>
      <p>The current workspace supports quotation review and owner sourcing decisions.</p>
      <p>Financial execution is disabled.</p>
    </Card>
  </PublicShell>;
}
