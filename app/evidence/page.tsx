import { brand } from "../brand";
import { PublicShell } from "../presentation/shell";
import styles from "../presentation/presentation.module.css";
import { ButtonLink, Card } from "../ui/components";

export const metadata = { title: "Evidence | SewRelay" };

export default function EvidencePage() {
  return <PublicShell page="/evidence">
    <div className={styles.shellHeading}>
      <h1>Evidence</h1>
      <p className={styles.lead}>{brand.pilotStatus}</p>
    </div>
    <Card aria-labelledby="independent-activity">
      <h2 id="independent-activity">Independent activity</h2>
      <p>No independent transactions exist.</p>
      <p>Demonstration orders and quotations are synthetic. Celo ERC-8004 identity #10209 has a public registration receipt.</p>
      <p><a href="https://celoscan.io/tx/0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce">View the registration transaction</a></p>
      <p>Live AI, Textile conversion, Altana provisioning and supplier payments are unavailable.</p>
      <ButtonLink native tone="quiet" href={brand.repository + "/blob/main/docs/PRESENTATION-VERIFICATION.md"}>Read the verification report</ButtonLink>
      <p>Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.</p>
    </Card>
  </PublicShell>;
}
