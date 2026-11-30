import { brand } from "../brand";
import { PublicShell } from "../presentation/shell";
import styles from "../presentation/presentation.module.css";
import { ButtonLink, Card } from "../ui/components";

export const metadata = { title: "Evidence | SewRelay" };

export default function EvidencePage() {
  return <PublicShell page="/evidence">
    <div className={styles.shellHeading}>
      <h1>Evidence</h1>
      <p className={styles.lead}>No independent pilot was secured.</p>
    </div>
    <Card aria-labelledby="independent-activity">
      <h2 id="independent-activity">Independent activity</h2>
      <p>No independent transactions exist.</p>
      <p>The available records are local engineering tests and screenshots using synthetic orders and quotations.</p>
      <ButtonLink native tone="quiet" href={brand.repository + "/blob/main/docs/PRESENTATION-VERIFICATION.md"}>Read the verification report</ButtonLink>
    </Card>
  </PublicShell>;
}
