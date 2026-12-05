import manifest from "../../docs/evidence/tier-one-execution.json";
import { brand } from "../brand";
import { PublicShell } from "../presentation/shell";
import styles from "../presentation/presentation.module.css";
import { ButtonLink, Card, Chip, Receipt } from "../ui/components";
import { formatAtomic } from "../ui/format";
import { readTierOneEvidence } from "./tier-one";

export const metadata = { title: "Evidence | SewRelay" };

export default function EvidencePage() {
  const conversion = readTierOneEvidence(manifest);
  return <PublicShell page="/evidence">
    <div className={styles.shellHeading}>
      <h1>Evidence</h1>
      <p className={styles.lead}>{brand.pilotStatus}</p>
    </div>
    <div className={styles.evidenceStack}>
      <Card aria-labelledby="execution-evidence" id="textile-evidence">
        <h2 id="execution-evidence">Team execution evidence</h2>
        {conversion ? <Receipt label="Verified Textile conversion">
          <Chip>Transaction succeeded</Chip>
          <dl className="details">
            <div><dt>Network</dt><dd>Celo mainnet ({conversion.chainId})</dd></div>
            <div><dt>Receipt block</dt><dd>{conversion.blockNumber}</dd></div>
            <div><dt>USD₮ debited</dt><dd>{formatAtomic(conversion.usdTDebitAtomic, 6)} USD₮</dd></div>
            <div><dt>cNGN received</dt><dd>{formatAtomic(conversion.cngnCreditAtomic, 6)} cNGN</dd></div>
            <div><dt>Transaction hash</dt><dd><a href={"https://celoscan.io/tx/" + conversion.transactionHash}><code>{conversion.transactionHash}</code></a></dd></div>
            <div><dt>Verified transaction attribution</dt><dd><code>{conversion.attributionCode}</code></dd></div>
          </dl>
          <p>Supplier payments remain unavailable.</p>
        </Receipt> : <p>No Textile conversion or payment has been executed through this flow.</p>}
        <p>Test activity by the project team. No independent user. Not a Textile-track qualification. Loops crediting of the tag is unconfirmed.</p>
        <p>Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.</p>
      </Card>
      <Card aria-labelledby="mainnet-activity">
        <h2 id="mainnet-activity">Verified team mainnet activity</h2>
        <Receipt label="Tagged token approval">
          <Chip>Transaction succeeded</Chip>
          <dl className="details">
            <div><dt>Network</dt><dd>Celo mainnet (42220)</dd></div>
            <div><dt>Approved amount</dt><dd>1 USDT</dd></div>
            <div><dt>Receipt block</dt><dd>84513354</dd></div>
            <div><dt>Transaction fee</dt><dd>0.010790653953 CELO</dd></div>
            <div><dt>Attribution</dt><dd><code>celo_a320d50f98ec</code></dd></div>
          </dl>
          <p><a href="https://celoscan.io/tx/0x30b6bef5b6feb5f19d474147c7fd4eb4d2617be723548e6020288d1a1b74c25c">View approval transaction</a></p>
          <p>Token approval only. Not a stablecoin conversion or supplier payment.</p>
        </Receipt>
        <Receipt label="Allowance cleanup">
          <Chip>Revocation succeeded</Chip>
          <dl className="details">
            <div><dt>Receipt block</dt><dd>84529809</dd></div>
            <div><dt>Final USDT allowance</dt><dd>0 USDT</dd></div>
            <div><dt>Attribution</dt><dd>None - cleanup only</dd></div>
          </dl>
          <p><a href="https://celoscan.io/tx/0xe30d516eddf546dd912353ad20c4a6cfe9f5f00b710ceafea2ca27d6437f065c">View revocation transaction</a></p>
        </Receipt>
        <p>No swap or supplier payment was executed. Direct execution is closed for this release.</p>
        <ButtonLink native tone="quiet" href={brand.repository + "/blob/main/docs/textile-release-outcome.md"}>Read the Textile execution report</ButtonLink>
      </Card>
      <Card aria-labelledby="ai-evaluation">
        <h2 id="ai-evaluation">Controlled AI evaluation</h2>
        <Receipt label="Synthetic quotation extraction">
          <Chip>6 of 6 values matched</Chip>
          <p>One controlled OpenAI evaluation passed. The owner reviewed the persisted values against the precommitted answer key through read-only SQL.</p>
          <p>The suggestion remains unaccepted in the application. This was not an independent commercial job or broader live acceptance.</p>
        </Receipt>
        <p>The hosted application remains fixture-only with manual fallback.</p>
        <ButtonLink native tone="quiet" href={brand.repository + "/blob/main/docs/evidence/ai-eval/openai-b4-acceptance.md"}>Read the evaluation evidence</ButtonLink>
        <ButtonLink native tone="quiet" href={brand.repository + "/blob/main/docs/evidence/ai-eval/openai-b4-owner-review.md"}>Read the owner review</ButtonLink>
      </Card>
      <Card aria-labelledby="independent-activity">
        <h2 id="independent-activity">Independent activity and registration</h2>
        <p>No independent transactions exist.</p>
        <p>Demonstration orders and quotations are synthetic. Celo ERC-8004 identity #10209 has a public registration receipt.</p>
        <p><a href="https://celoscan.io/tx/0x59557cc499b4439b3a68767c54f034dbd0daf68aa4a5da219a19d466842bbbce">View the registration transaction</a></p>
        <p>Live AI, Altana provisioning and supplier payments are unavailable.</p>
        <ButtonLink native tone="quiet" href={brand.repository + "/blob/main/docs/PRESENTATION-VERIFICATION.md"}>Read the verification report</ButtonLink>
      </Card>
    </div>
  </PublicShell>;
}
