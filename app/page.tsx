import { brand } from "./brand";
import { PublicShell } from "./presentation/shell";
import { ButtonLink, Card } from "./ui/components";
import styles from "./landing.module.css";

const steps = [
  ["Capture requirements", "Record an order and supplier quotes."],
  ["Check cost and policy", "Review lead time, margin and spending limits."],
  ["Confirm the sourcing plan", "The owner reviews and confirms the selected plan. No money moves."],
];

export default function Home() {
  return <PublicShell page="/">
    <section className={styles.hero} aria-labelledby="landing-title">
      <div className={styles.intro}>
        <p className={styles.eyebrow}>Procurement / human approval</p>
        <h1 id="landing-title">Choose a supplier with confidence.</h1>
        <p className={styles.tagline}>{brand.tagline}</p>
        <p className={styles.lead}>Turn supplier quotes into a clear sourcing decision. Compare costs, check your rules, and confirm the plan before money moves.</p>
        <div className={styles.action}>
          <ButtonLink native href="/orders">Open owner workspace</ButtonLink>
        </div>
        <p className={styles.pilot}>{brand.pilotStatus}</p>
      </div>
      <Card className={styles.preview} aria-labelledby="workflow-title">
        <p className={styles.eyebrow}>How it works</p>
        <h2 id="workflow-title">Compare supplier quotations</h2>
        <p className={styles.caption}>Illustrative example of the workflow</p>
        <ol className={styles.steps} role="list">
          {steps.map(([title, description], index) => <li key={title}>
            <span className={styles.stepNumber} aria-hidden="true">0{index + 1}</span>
            <div>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          </li>)}
        </ol>
        <p className={styles.execution}>Financial execution is disabled.</p>
      </Card>
    </section>

    <section className={styles.controls} aria-labelledby="controls-title">
      <h2 id="controls-title">Built for careful sourcing decisions</h2>
      <div className={styles.cards}>
        <Card>
          <h3>Owner stays in control</h3>
          <p>Review and explicitly confirm each sourcing decision.</p>
        </Card>
        <Card>
          <h3>Clear spending rules</h3>
          <p>Check deterministic limits and margin before committing.</p>
        </Card>
        <Card>
          <h3>Traceable records</h3>
          <p>Inspect the sourcing record and current integration status.</p>
          <a href="/evidence">View evidence</a>
        </Card>
      </div>
      <details className={styles.faq}>
        <summary>Frequently asked questions</summary>
        <dl>
          <dt>Who is SewRelay for?</dt>
          <dd>Small production and procurement teams that need to compare suppliers for a job.</dd>
          <dt>What does the agent do today?</dt>
          <dd>With consent, local recorded fixtures can suggest quotation fields and draft a clarification. The owner reviews the suggestions before saving. External model processing is disabled.</dd>
          <dt>Can I send a supplier payment today?</dt>
          <dd>The current workflow ends with the owner's sourcing confirmation against the current order, quote, recipient and policy.</dd>
        </dl>
      </details>
    </section>
  </PublicShell>;
}
