import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "../../server/db";
import { judgeCookie, readJudgeWorkspace } from "../../server/judge";
import { Banner, Card, Chip } from "../ui/components";
import { JudgeHeader } from "./header";
import styles from "./judge.module.css";

export default async function JudgeWorkspace() {
  const token=(await cookies()).get(judgeCookie)?.value;
  if (!token) redirect("/judge/login");
  const result=await readJudgeWorkspace(database(),token);
  if (result.status==="unauthorized") redirect("/judge/login");

  return <>
    <JudgeHeader signedIn />
    <main id="judge-content" className={`frame ${styles.workspace}`} tabIndex={-1}>
      <header className={styles.intro}>
        <Chip>Read only</Chip>
        <h1>Judge workspace</h1>
        <p>Explore synthetic orders, compare supplier quotes and see why each buyer made their decision.</p>
      </header>
      <p className={styles.disclosure}><strong>Synthetic data.</strong> All buyers, suppliers, prices and decisions are examples. This workspace cannot place orders, send payments or use live AI.</p>
      {result.status==="limited" ? <Banner>Too many workspace requests. Try again in one minute.</Banner> :
        result.examples.length===0 ? <Banner>Synthetic examples are currently unavailable.</Banner> :
          <>
            <nav aria-label="Synthetic orders" className={styles.orderNav}>
              {result.examples.map(example=><a key={example.slug} href={`#${example.slug}`}>{example.title}</a>)}
            </nav>
            <div className={styles.examples}>
              {result.examples.map(example=><Card key={example.slug} id={example.slug} className={styles.example} aria-labelledby={`${example.slug}-title`}>
                <div className={styles.orderHeading}>
                  <h2 id={`${example.slug}-title`}>{example.title}</h2>
                  <dl className={styles.budget}><dt>Buyer budget</dt><dd>{example.budget}</dd></dl>
                </div>
                <details className={styles.details}>
                  <summary>Order details</summary>
                  <p>{example.request}</p>
                </details>
                <h3 className={styles.comparisonTitle}>Supplier comparison</h3>
                <div className={styles.quotes}>
                  {example.quotes.map(quote=><article className={styles.quote} key={quote.supplier}>
                    <h4>{quote.supplier}</h4>
                    <dl className={styles.quoteTerms}>
                      <div><dt>Quoted price</dt><dd className={styles.amount}>{quote.price}</dd></div>
                      <div><dt>Delivery</dt><dd><Chip>{quote.delivery}</Chip></dd></div>
                    </dl>
                    <details className={styles.details}>
                      <summary>Supplier notes</summary>
                      <p>{quote.note}</p>
                    </details>
                  </article>)}
                </div>
                <div className={styles.decision}>
                  <h3>Buyer decision</h3>
                  <p>{example.decision}</p>
                </div>
              </Card>)}
            </div>
          </>}
    </main>
  </>;
}
