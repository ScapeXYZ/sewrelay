import { brand } from "./brand";
import { PublicShell } from "./presentation/shell";
import styles from "./presentation/presentation.module.css";
import { Banner, ButtonLink, Card } from "./ui/components";

const steps = [
  ["Capture the job", "Record what the customer needs, when it is due, and the quotes you receive from suppliers."],
  ["Compare the quotes", "Review the cost, availability and deadline side by side. Check estimated margin against the limits you set."],
  ["Confirm a sourcing plan", "Choose a quote and record your decision against its current revision. This does not move money."],
];

export default function Home() {
  return <PublicShell page="/">
    <section className={styles.hero} aria-labelledby="landing-title">
      <div>
        <p className={styles.eyebrow}>For small makers and procurement teams</p>
        <h1 id="landing-title">Choose a supplier before you commit to the cost.</h1>
        <p className={styles.tagline}>{brand.tagline}</p>
        <p className={styles.lead}>Bring order requirements, competing quotes and spending checks into one owner-controlled workspace.</p>
        <div className={styles.actions}>
          <ButtonLink native href="#workflow">See how it works</ButtonLink>
          <ButtonLink native tone="quiet" href={brand.repository}>View repository</ButtonLink>
        </div>
        <Banner>Pilot stage. No independent pilot was secured.</Banner>
      </div>
      <aside className={styles.workflowPreview} aria-labelledby="workflow-preview-title">
        <h2 id="workflow-preview-title">One decision trail per order</h2>
        <ol>
          <li>Order requirements</li>
          <li>Supplier quotations</li>
          <li>Margin and spending checks</li>
          <li>Owner sourcing confirmation</li>
        </ol>
      </aside>
    </section>
    <section className={styles.section} id="workflow" aria-labelledby="workflow-title">
      <h2 id="workflow-title">How it works</h2>
      <ol className={styles.steps}>
        {steps.map(([title, detail]) => <li key={title}>
          <Card>
            <h3>{title}</h3>
            <p>{detail}</p>
          </Card>
        </li>)}
      </ol>
    </section>

    <section className={styles.section} aria-labelledby="agent-role">
      <h2 id="agent-role">The agent’s role</h2>
      <div className={styles.pair}>
        <Card aria-labelledby="does">
          <h3 id="does">What it does today</h3>
          <p>With consent, local recorded fixtures can suggest quotation fields and draft a clarification message. The owner reviews every suggestion and chooses what to save.</p>
        </Card>
        <Card aria-labelledby="never">
          <h3 id="never">What it never does</h3>
          <p>The agent never holds private keys, sends supplier messages, or spends on its own. External model processing and financial execution are disabled.</p>
        </Card>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="safeguards">
      <h2 id="safeguards">Custody and spending limits</h2>
      <div className={styles.pair}>
        <Card aria-labelledby="implemented">
          <h3 id="implemented">Implemented in the workspace</h3>
          <p>Deterministic checks apply owner-set margin and spending limits to a proposed plan. The owner confirms a specific version of the order, quote, recipient and policy. That confirmation records a sourcing decision only.</p>
        </Card>
        <Card aria-labelledby="planned">
          <h3 id="planned">Planned for payments</h3>
          <p>The proposed setup keeps wallet custody with the owner. Restricted execution, verified payment terms, and explicit human approval for every real payment are required before a future payment flow can be enabled.</p>
        </Card>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="faq">
      <h2 id="faq">Frequently asked questions</h2>
      <div className={styles.faq}>
        <details><summary>Who is SewRelay for?</summary><p>Small production and procurement businesses comparing suppliers for a real job. The workspace currently runs locally with synthetic demonstration data.</p></details>
        <details><summary>Can I pay a supplier through SewRelay today?</summary><p>Financial execution is disabled. The current workflow ends with an owner’s sourcing confirmation.</p></details>
        <details><summary>Where can I check the project’s progress?</summary><p><a href="/evidence">See the evidence page</a> for the status of independent activity, or <a href={brand.repository}>read the repository</a> for reproducible local checks.</p></details>
      </div>
    </section>
  </PublicShell>;
}
