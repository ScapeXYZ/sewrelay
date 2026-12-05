import { getTextilePreview } from "../../server/textile-preview";

const display = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 6 });
const indicativeRate = new Intl.NumberFormat("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const retrievalTime = new Intl.DateTimeFormat("en-GB", { timeZone:"Africa/Lagos", dateStyle:"medium", timeStyle:"short" });

export function TextileDisclosure() {
  return <p className="rate-disclosure">Reads Textile's public indicative preview on Celo mainnet. No firm quote, no swap, no payment.</p>;
}

export async function TextilePreview({ landing = false }: { landing?: boolean } = {}) {
  const preview = await getTextilePreview();
  const available = preview.status === "available";
  if (landing) return <div className="textile-rate compact-rate">
    <p>Textile FX · Celo</p>
    {available ? <><strong>1 USD₮ <span aria-hidden="true">≈</span> {indicativeRate.format(Number(preview.buyAmount) / Number(preview.sellAmount))} cNGN</strong>
      <p>Last successful retrieval <time dateTime={preview.checkedAt}>{retrievalTime.format(new Date(preview.checkedAt))} WAT</time></p></> :
      <p role="status">Rate unavailable right now.</p>}
    <TextileDisclosure />
  </div>;
  return <section className="textile-rate" aria-label="Textile exchange rate preview">
    <div className="exchange-panel">
      <div><span>Digital dollars</span><strong>{available ? display.format(Number(preview.sellAmount)) : "—"}</strong><small>USDT</small></div>
      <span className="exchange-icon" aria-hidden="true">⇄</span>
      <div><span>Digital naira</span><strong>{available ? display.format(Number(preview.buyAmount)) : "—"}</strong><small>cNGN</small></div>
    </div>
    {available ? <p className="rate-caption">Indicative rate: 1 USDT = {indicativeRate.format(Number(preview.buyAmount) / Number(preview.sellAmount))} cNGN.</p> :
      <p className="rate-caption" role="status">Rate unavailable right now.</p>}
    <TextileDisclosure />
    <details className="rate-details"><summary>Preview details</summary>
      <p>This preview is separate from saved conversion estimates and spending rules.</p>
      {available && <dl className="details">

        <div><dt>Indicative fee (included)</dt><dd>{preview.feeAmount} USDT</dd></div>
        <div><dt>Indicative availability</dt><dd>{preview.availableSellAmount} USDT</dd></div>
        <div><dt>Checked at</dt><dd><time dateTime={preview.checkedAt}>{new Intl.DateTimeFormat("en-GB", { timeZone:"Africa/Lagos", dateStyle:"medium", timeStyle:"medium" }).format(new Date(preview.checkedAt))} WAT</time></dd></div>
      </dl>}
    </details>
  </section>;
}
