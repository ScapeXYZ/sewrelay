import {
  choice, description, integer, list, money, object, positiveMoney, reference,
  timestamp, ValidationError,
} from "./validation.js";

export const currency = choice(["USD", "NGN", "USDT", "CNGN"]);
export const decimals = integer(0, 255);
const availability = choice(["available", "unavailable", "unknown"]);

const specificationItem = object({
  description,
  quantity: integer(1),
  unit: reference,
});

const order = object({
  id: reference,
  revision: integer(1),
  specification: list(specificationItem, 1),
  currency,
  decimals,
  customerRevenue: positiveMoney,
  deliveryDeadline: timestamp,
  sourceEvidence: reference,
  unresolvedFields: list(reference),
});

const supplierQuote = object({
  id: reference,
  orderId: reference,
  orderRevision: integer(1),
  recipient: reference,
  currency,
  decimals,
  materialsCost: money,
  laborCost: money,
  availability,
  deliveryDeadline: timestamp,
  validFrom: timestamp,
  expiresAt: timestamp,
  sourceEvidence: reference,
  unresolvedFields: list(reference),
});

export function parseOrder(input: unknown) {
  return order(input, "order");
}

export function parseSupplierQuote(input: unknown) {
  const quote = supplierQuote(input, "quote");
  if (quote.expiresAt <= quote.validFrom) {
    throw new ValidationError("quote.expiresAt", "must be later than quote.validFrom");
  }
  if (quote.materialsCost === "0" && quote.laborCost === "0") {
    throw new ValidationError("quote", "total supplier cost must be positive");
  }
  return quote;
}
