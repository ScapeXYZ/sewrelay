export const maskingVersion = "sewrelay-mask/v2";
export type AmbiguityWarning = {code:"ambiguous_sensitive_value"; spans:{start:number;end:number}[]};

const privateLabel = /^(?:customer name|contact name|personal name|full name|name|street address|address|account number|bank account|bvn|nin|email|phone|telephone|mobile|whatsapp|wallet address|passport number|taxpayer id)$/i;
const businessIdLabel = /^(?:order|quotation|quote|business|company|supplier|registration|invoice) (?:id|identifier|number|reference)$/i;
const moneyLabel = /^(?:revenue|customer price|materials|material cost|labour|labor|workmanship)$/i;
const moneyValue = /^(?:NGN|USD|\u20a6)[ \t]*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?[ \t]*$/i;
const dateLabel = /^(?:delivery|ready by|valid from|start|expires|valid till|date|source date)$/i;
const quantityLabel = /^(?:quantity|how many)$/i;
const phonePatterns = /(?<![\p{L}\d])(?:\+\d(?:[ .()-]{0,4}\d){7,14}|0[789](?:[ .-]?\d){9})(?!\d)/gu;
const unqualifiedAmount = /^\d+(?:[ \t.-]{1,4}\d+)*[ \t]*$/;

export function maskExtractionInput(source: string) {
  const spans: AmbiguityWarning["spans"] = [];
  const redact = (value: string) => "*".repeat(value.length);
  const reviewText = source.replace(/[^\r\n]+/gu,(line,lineStart:number) => {
    const match = /^([ \t]*([^:]+?):[ \t]*)(.*)$/u.exec(line);
    const label = match?.[2]?.trim() ?? "";
    const value = match?.[3] ?? "";
    if (match && privateLabel.test(label)) return match[1]+redact(value);
    // Explicit, syntactically bounded business fields disambiguate otherwise phone-like digits.
    if (match && ((businessIdLabel.test(label) && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}[ \t]*$/.test(value) &&
        !/^0x[0-9a-f]{40}\s*$/i.test(value)) ||
        (moneyLabel.test(label) && moneyValue.test(value)) ||
        (dateLabel.test(label) && /^\d{4}-\d{2}-\d{2}[ \t]*$/.test(value)) ||
        (quantityLabel.test(label) && /^\d+[ \t]*$/.test(value)))) return line;
    const hasAmountContext = (moneyLabel.test(label) || /^(?:amount|price)$/i.test(label)) && unqualifiedAmount.test(value);
    const privateMasked = line
      .replace(/\b0x[0-9a-f]{40}\b/giu,redact)
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu,redact);
    const reviewLine = hasAmountContext ? privateMasked
      : privateMasked.replace(phonePatterns,phone => phone.replace(/\D/g,"").length >= 8 ? redact(phone) : phone);
    for (const number of reviewLine.matchAll(/\d+(?:[ \t().-]{1,4}\d+)*/g)) {
      if (number[0].replace(/\D/g,"").length < 10) continue;
      const start = lineStart+number.index;
      spans.push({start,end:start+number[0].length});
    }
    return reviewLine;
  });
  let cursor = 0;
  const redacted = spans.map(({start,end}) => {
    const segment = reviewText.slice(cursor,start)+"*".repeat(end-start);
    cursor = end;
    return segment;
  });
  const warning: AmbiguityWarning | undefined = spans.length ? {code:"ambiguous_sensitive_value",spans} : undefined;
  // Only authenticated owner review may consume reviewText. All evidence and provider paths use text.
  return {text:redacted.join("")+reviewText.slice(cursor),reviewText,warning};
}

export function maskPrivateText(source: string) {
  return maskExtractionInput(source).text;
}
