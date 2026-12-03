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
      <h2 id="identity-status">ERC-8004 identity #10209</h2>
      <p>Registered on Celo mainnet. <a href="https://celoscan.io/token/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432?a=10209">View registry record</a> · <a href="https://celoscan.io/tx/0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce">Registration transaction</a></p>
      <p>The workspace supports manual order and quotation entry, recorded fixture extraction and owner sourcing decisions.</p>
      <p>Financial execution is disabled. Live AI, Textile conversion, Altana provisioning and supplier payments are unavailable.</p>
      <p>Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.</p>
    </Card>
  </PublicShell>;
}
