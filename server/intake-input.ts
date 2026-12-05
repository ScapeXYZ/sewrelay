import { parseOrder, parseSupplierQuote, decimals as parseDecimals } from "../src/schemas.ts";
import { ValidationError, integer, money, reference } from "../src/validation.ts";

export function raw(form: FormData, field: string) {
  const values = form.getAll(field);
  if (values.length !== 1 || typeof values[0] !== "string") {
    throw new ValidationError(field, "enter one text value");
  }
  return values[0];
}

export function whole(value: string, field: string) {
  if (!/^(?:0|[1-9][0-9]{0,15})$/.test(value)) throw new ValidationError(field, "enter a whole number");
  return integer(0)(Number(value), field);
}

export function atomicAmount(value: string, decimals: number, field = "Amount") {
  const precision = parseDecimals(decimals, field);
  const parts = /^([0-9]{1,78})(?:\.([0-9]{1,255}))?$/.exec(value);
  if (!parts || parts[0] !== value || (parts[2]?.length ?? 0) > precision) {
    throw new ValidationError(field, "enter an unsigned decimal amount within the selected precision");
  }
  const digits = parts[1]! + (parts[2] ?? "").padEnd(precision, "0");
  return money(digits.replace(/^0+(?=[0-9])/, ""), field);
}

export function displayAmount(value: string, decimals: number): string {
  if (!decimals) return value;
  if (value.startsWith("-")) return "-" + displayAmount(value.slice(1), decimals);
  const digits = value.padStart(decimals + 1, "0");
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  return digits.slice(0, -decimals) + (fraction ? "." + fraction : "");
}

export function utcDate(value: string, field: string, dateOnly = false) {
  const format = dateOnly ? /^\d{4}-\d{2}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  if (!format.test(value) || value.startsWith("0000")) {
    throw new ValidationError(field, "enter a valid UTC date" + (dateOnly ? "" : " and time"));
  }
  const date = new Date(value + (dateOnly ? "T00:00:00Z" : ":00Z"));
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, value.length) !== value) {
    throw new ValidationError(field, "enter a valid calendar date and time");
  }
  return date.getTime();
}

const watOffsetMs = 60 * 60 * 1000;

export function formatOrderDeadlineWat(deadline: Date) {
  return new Date(deadline.getTime() + watOffsetMs).toISOString().slice(0, 16);
}

function orderDeadline(form: FormData) {
  const wat = "Delivery deadline (WAT)";
  if (!form.has(wat)) return utcDate(raw(form, "Delivery deadline"), "Delivery deadline");
  if (form.has("Delivery deadline")) throw new ValidationError(wat, "enter one deadline");
  const value = raw(form, wat);
  try {
    return utcDate(value, wat) - watOffsetMs;
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    throw new ValidationError(wat, "enter a valid calendar date and time in WAT");
  }
}

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function isOrderId(value: string) {
  return uuidPattern.test(value);
}

export function uuid(form: FormData, field: string) {
  const value = raw(form, field);
  if (!isOrderId(value)) throw new ValidationError(field, "reload the form and try again");
  return value;
}

function unresolved(form: FormData) {
  const value = raw(form, "Unresolved fields").trim();
  return value ? value.split(/\r?\n/).map(line => line.trim()).filter(Boolean) : [];
}

export function readOrderForm(form: FormData, revision = 1) {
  const decimals = whole(raw(form, "Decimals"), "Decimals");
  const specs = form.getAll("Specification");
  const quantities = form.getAll("Quantity");
  const units = form.getAll("Unit");
  if (specs.length !== quantities.length || specs.length !== units.length) {
    throw new ValidationError("Specification", "enter a description, quantity and unit for each item");
  }
  return {
    key: uuid(form, "Request key"),
    order: parseOrder({
      id: raw(form, "Order identifier").trim(),
      revision,
      specification: specs.map((item, index) => ({
        description: typeof item === "string" ? item.trim() : item,
        quantity: whole(typeof quantities[index] === "string" ? quantities[index] : "", "Quantity"),
        unit: typeof units[index] === "string" ? units[index].trim() : units[index],
      })),
      currency: raw(form, "Currency"),
      decimals,
      customerRevenue: atomicAmount(raw(form, "Revenue"), decimals, "Revenue"),
      deliveryDeadline: orderDeadline(form),
      sourceEvidence: raw(form, "Evidence reference").trim(),
      unresolvedFields: unresolved(form),
    }),
  };
}

export function readOrderContext(form: FormData) {
  return {
    orderId: uuid(form, "Record ID"),
    revision: integer(1, 2147483647)(whole(raw(form, "Revision"), "Revision"), "Revision"),
    version: integer(0, 2147483646)(whole(raw(form, "State version"), "State version"), "State version"),
    key: uuid(form, "Request key"),
  };
}

export function readQuoteRevisionContext(form: FormData) {
  return {
    quoteId: uuid(form, "Quotation record ID"),
    quoteRevision: integer(1, 2147483646)(whole(raw(form, "Quote revision"), "Quote revision"), "Quote revision"),
  };
}

function readPaste(form: FormData) {
  if (!form.has("Exact pasted quotation")) return raw(form, "Forwarded quotation");
  const encoded = raw(form, "Exact pasted quotation");
  let value: unknown;
  try {
    value = JSON.parse(encoded);
  } catch {
    throw new ValidationError("Forwarded quotation", "invalid pasted text");
  }
  if (typeof value !== "string") throw new ValidationError("Forwarded quotation", "invalid pasted text");
  return value;
}

export function readQuoteForm(form: FormData) {
  const context = readOrderContext(form);
  const decimals = whole(raw(form, "Decimals"), "Decimals");
  const sourceText = readPaste(form);
  if (sourceText.length > 8000 || sourceText.includes("\0") || /[\uD800-\uDFFF]/u.test(sourceText)) {
    throw new ValidationError("Forwarded quotation", "enter up to 8000 plain text characters");
  }
  if (raw(form, "Manual confirmation") !== "confirmed") {
    throw new ValidationError("Manual confirmation", "confirm you reviewed the structured fields");
  }
  const sourceDate = raw(form, "Source date");
  const quote = parseSupplierQuote({
    id: raw(form, "Quotation identifier").trim(),
    orderId: context.orderId,
    orderRevision: context.revision,
    recipient: raw(form, "Recipient reference").trim(),
    currency: raw(form, "Currency"),
    decimals,
    materialsCost: atomicAmount(raw(form, "Materials"), decimals, "Materials"),
    laborCost: atomicAmount(raw(form, "Labor"), decimals, "Labor"),
    availability: raw(form, "Availability"),
    deliveryDeadline: utcDate(raw(form, "Delivery deadline"), "Delivery deadline"),
    validFrom: utcDate(raw(form, "Valid from"), "Valid from"),
    expiresAt: utcDate(raw(form, "Expiry"), "Expiry"),
    sourceEvidence: raw(form, "Evidence reference").trim(),
    unresolvedFields: unresolved(form),
  });
  if (utcDate(sourceDate, "Source date", true) > quote.validFrom) {
    throw new ValidationError("Source date", "must be on or before the validity start date");
  }
  if (quote.deliveryDeadline < quote.validFrom) {
    throw new ValidationError("Delivery deadline", "must be at or after the validity start");
  }
  return { ...context, quote, sourceDate, sourceText: sourceText || null,
    supplier: reference(raw(form, "Supplier reference").trim(), "Supplier reference") };
}
