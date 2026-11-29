export const maskingVersion = "sewrelay-mask/v3";
export type AmbiguityWarning = {code:"ambiguous_sensitive_value"; spans:{start:number;end:number}[]};
export type PrivateSpan = {start:number;end:number;kind:"ambiguous"|"phone";value:string};

const privateLabel = /^(?:customer name|contact name|personal name|full name|name|street address|address|account number|bank account|bvn|nin|email|phone|telephone|mobile|whatsapp|wallet address|passport number|taxpayer id)$/i;
const businessIdLabel = /^(?:order|quotation|quote|business|company|supplier|registration|invoice) (?:id|identifier|number|reference)$/i;
const moneyLabel = /^(?:revenue|customer price|materials|material cost|labour|labor|workmanship)$/i;
const moneyValue = /^(?:NGN|USD|\u20a6)[ \t]*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?[ \t]*$/i;
const dateLabel = /^(?:delivery|ready by|valid from|start|expires|valid till|date|source date)$/i;
const quantityLabel = /^(?:quantity|how many)$/i;
const phonePatterns = /(?<![\p{L}\d])(?:\+\d(?:[ .()-]{0,4}\d){7,14}|0[789](?:[ .-]?\d){9})(?!\d)/gu;
const unqualifiedAmount = /^\d+(?:[ \t.-]{1,4}\d+)*[ \t]*$/;
const currencyNumber = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?";
const currencyToken = new RegExp(
  `(?<![\\p{L}\\d])(?:(?:(?:NGN|USD)[ \\t]+|\u20a6[ \\t]*)${currencyNumber}|${currencyNumber}[ \\t]+naira)(?![\\p{L}\\d]|[.,]\\d)`,"giu",
);

export function maskExtractionInput(source: string, version:typeof maskingVersion | "sewrelay-mask/v2" = maskingVersion) {
  const spans: AmbiguityWarning["spans"] = [];
  const privateSpans: PrivateSpan[] = [];
  const redact = (value: string) => "*".repeat(value.length);
  const reviewText = source.replace(/[^\r\n]+/gu,(line,lineStart:number) => {
    const match = /^([ \t]*([^:]+?):[ \t]*)(.*)$/u.exec(line);
    const label = match?.[2]?.trim() ?? "";
    const value = match?.[3] ?? "";
    const capturePhone = (phone:string,index:number) => {
      if (version === maskingVersion) {
        const start = lineStart+index;
        privateSpans.push({kind:"phone",start,end:start+phone.length,value:phone});
      }
      return redact(phone);
    };
    if (match && privateLabel.test(label)) {
      if (/^(?:phone|telephone|mobile|whatsapp)$/i.test(label)) {
        for (const phone of value.matchAll(phonePatterns)) capturePhone(phone[0],match[1]!.length+phone.index);
      }
      return match[1]+redact(value);
    }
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
    const money = version === maskingVersion ? [...privateMasked.matchAll(currencyToken)] : [];
    const isCurrency = (start:number,length:number) => money.some(amount => start>=amount.index && start+length<=amount.index+amount[0].length);
    const reviewLine = hasAmountContext ? privateMasked
      : privateMasked.replace(phonePatterns,(phone,index:number) =>
        phone.replace(/\D/g,"").length >= 8 && !isCurrency(index,phone.length) ? capturePhone(phone,index) : phone);
    for (const number of reviewLine.matchAll(/\d+(?:[ \t().-]{1,4}\d+)*/g)) {
      if (number[0].replace(/\D/g,"").length < 10 || isCurrency(number.index,number[0].length)) continue;
      const start = lineStart+number.index;
      const end = start+number[0].length;
      spans.push({start,end});
      privateSpans.push({kind:"ambiguous",start,end,value:number[0]});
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
  return {text:redacted.join("")+reviewText.slice(cursor),reviewText,warning,privateSpans:privateSpans.sort((a,b) => a.start-b.start)};
}

export function maskPrivateText(source: string) {
  return maskExtractionInput(source).text;
}
