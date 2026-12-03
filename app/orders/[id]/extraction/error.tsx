"use client";

import { Banner, Button, ButtonLink, Card } from "../../../ui/components";
import styles from "./review.module.css";

export default function ExtractionError({reset}:{reset:()=>void}) {
  return <main id="workspace-content" className="frame">
    <h1>Extraction review unavailable</h1>
    <Card aria-label="Review recovery">
      <div role="alert"><Banner>The review could not be loaded. Retry, or return to Orders to open the quotation for manual entry.</Banner></div>
      <div className={styles.choices}><Button type="button" onClick={reset}>Retry review</Button>
        <ButtonLink href="/orders" tone="quiet">Back to Orders</ButtonLink></div>
    </Card>
  </main>;
}
