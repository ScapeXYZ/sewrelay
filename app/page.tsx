import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { brand } from "./brand";
import { BrandMark } from "./ui/brand-mark";
import { TextilePreview, TextileDisclosure } from "./orders/textile-preview";
import { PublicShell } from "./presentation/shell";
import { EarthGlobe } from "./earth-globe";
import { LandingIcon } from "./landing-icon";
import styles from "./landing.module.css";

const steps = [
  { icon: "shirt", title: "Create an order", description: "Capture what your customer wants, how many and when it’s due." },
  { icon: "shop", title: "Find your supplier", description: "Compare quotes against your budget and delivery date." },
  { icon: "shield", title: "Confirm your choice", description: "Review the terms and save your sourcing decision." },
  { icon: "wallet", title: "Pay your supplier", description: "Check what’s ready and what still needs your attention." },
] as const;

async function CurrentRate() {
  await connection();
  return <TextilePreview landing />;
}

export default function Home() {
  return <PublicShell page="/" startClassName={styles.cta} footer={
    <footer className={styles.footer}>
      <div className="frame">
        <div className={styles.footerBody}>
          <div>
            <Link className={styles.footerBrand} href="/"><BrandMark />sewrelay.</Link>
            <p>Manage customer orders, compare local suppliers and prepare payment details.</p>
          </div>
          <nav aria-label="Product">
            <strong>Product</strong><a href="#workflow-title">How it works</a>
          </nav>
          <nav aria-label="Integrations">
            <strong>Integrations</strong>
            <a href="https://celo.org/">Celo</a><a href="https://fx-docs.textilecredit.com/">Textile FX</a>
          </nav>
          <nav aria-label="Project links">
            <strong>Project</strong><Link href="/agent">Agent identity</Link><Link href="/evidence">Evidence</Link><a href={brand.repository}>GitHub</a>
          </nav>
        </div>
        <details className={styles.footerStatus}><summary>Project status</summary><p>{brand.pilotStatus}</p></details>
        <div className={styles.footerEnd}>
          <small>© 2026 SewRelay</small>
        </div>
      </div>
    </footer>
  }>
    <section className={styles.hero} aria-labelledby="landing-title">
      <div className={styles.heroContent}><h1 id="landing-title">From global orders to local payments.</h1>
      <p className={styles.lead}>Manage customer orders, compare local suppliers and see what’s ready for payment, all in one place.</p>
      <Link className={styles.cta} href="/login">Get started <span aria-hidden="true">→</span></Link>
      </div>
      <figure className={styles.globe}><EarthGlobe /><figcaption>Illustrative connections</figcaption></figure>
    </section>
    <section className={styles.rate} aria-labelledby="rate-title">
      <header className={styles.rateHeader}><h2 id="rate-title">From dollars to naira</h2><span>Rate preview</span></header>
      <Suspense fallback={<><p role="status">Checking the indicative rate…</p><TextileDisclosure /></>}><CurrentRate /></Suspense>
      <p className={styles.owner}><LandingIcon name="shield" /> You choose the supplier. Payments stay under your control.</p>
    </section>
    <section className={styles.workflow} aria-labelledby="workflow-title">
      <h2 id="workflow-title">Your next order, made easier.</h2>
      <p>Four simple steps. One workspace.</p>
      <ol className={styles.steps} role="list" tabIndex={0} aria-label="Four order steps">
        {steps.map(({ icon, title, description }, index) => <li key={icon}>
          <div className={styles.cardTop}><LandingIcon name={icon} /><span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span></div>
          <h3>{title}</h3>
          <p>{description}</p>
          {icon === "wallet" && <small>Not live yet</small>}
        </li>)}
      </ol>
    </section>
    <section className={styles.editorial} aria-labelledby="editorial-title">
      <Image src="/brand/tailoring-workshop.jpg" width={1200} height={800} sizes="(max-width: 680px) 94vw, 520px"
        alt="A tailor guiding ivory fabric through a sewing machine" />
      <div><h2 id="editorial-title">Made for the people who make things.</h2>
        <p>Keep orders, quotes and delivery dates together while you get on with making.</p></div>
    </section>
  </PublicShell>;
}