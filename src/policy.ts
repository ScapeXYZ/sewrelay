import { currency, decimals, parseOrder, parseSupplierQuote } from "./schemas.js";
import {
  integer, money, object, positiveMoney, reference, timestamp, ValidationError,
} from "./validation.js";

const basisPoints = 10_000n;
const policyConfig = object({
  version: reference,
  currency,
  decimals,
  minimumMarginBps: integer(0, 10_000),
  maximumExpenditure: money,
  approvedSpendingCap: money,
  maximumFee: money,
  approvedRecipient: reference,
});

const conversion = object({
  from: currency,
  to: currency,
  fromDecimals: decimals,
  toDecimals: decimals,
  numerator: positiveMoney,
  denominator: positiveMoney,
});

const policyInput = object({
  order: parseOrder,
  quote: parseSupplierQuote,
  configuration: policyConfig,
  additionalProductionCosts: money,
  fees: money,
  now: timestamp,
  conversion: (value, path) => value === null ? null : conversion(value, path),
});

type ReasonCode =
  | "invalid_input"
  | "currency_mismatch"
  | "order_mismatch"
  | "unresolved_fields"
  | "unavailable"
  | "delivery_deadline"
  | "quote_not_current"
  | "recipient_mismatch"
  | "excessive_fees"
  | "insufficient_margin"
  | "maximum_expenditure_exceeded"
  | "approved_cap_exceeded";

type Reason = { code: ReasonCode; path?: string; detail?: string };
type Metrics = {
  policyVersion: string;
  currency: ReturnType<typeof currency>;
  decimals: number;
  revenue: string;
  supplierCost: string;
  additionalProductionCosts: string;
  fees: string;
  expenditure: string;
  profit: string;
  marginBps: string;
  maximumExpenditure: string;
  approvedSpendingCap: string;
  maximumFee: string;
};

export type SpendingDecision =
  | { approved: true; reasons: []; metrics: Metrics }
  | { approved: false; reasons: Reason[]; metrics?: Metrics };

export function evaluateSpending(input: unknown): SpendingDecision {
  try {
    return evaluate(policyInput(input, "policy"));
  } catch (error) {
    return {
      approved: false,
      reasons: [error instanceof ValidationError
        ? { code: "invalid_input", path: error.path, detail: error.problem }
        : { code: "invalid_input" }],
    };
  }
}

function evaluate({
  order, quote, configuration, additionalProductionCosts, fees, now, conversion: rate,
}: ReturnType<typeof policyInput>): SpendingDecision {
  const sameCurrency = quote.currency === order.currency;
  const validConversion = sameCurrency
    ? rate === null
    : rate !== null && rate.from === quote.currency && rate.to === order.currency;
  if (configuration.currency !== order.currency || configuration.decimals !== order.decimals ||
      (sameCurrency && quote.decimals !== order.decimals) || !validConversion ||
      (rate !== null && (rate.fromDecimals !== quote.decimals || rate.toDecimals !== order.decimals))) {
    return { approved: false, reasons: [{ code: "currency_mismatch" }] };
  }

  const reasons: Reason[] = [];
  if (quote.orderId !== order.id || quote.orderRevision !== order.revision) {
    reasons.push({ code: "order_mismatch" });
  }
  if (order.unresolvedFields.length || quote.unresolvedFields.length) {
    reasons.push({ code: "unresolved_fields" });
  }
  if (quote.availability !== "available") reasons.push({ code: "unavailable" });
  if (quote.deliveryDeadline > order.deliveryDeadline || quote.deliveryDeadline <= now) {
    reasons.push({ code: "delivery_deadline" });
  }
  if (now < quote.validFrom || now >= quote.expiresAt) reasons.push({ code: "quote_not_current" });
  if (quote.recipient !== configuration.approvedRecipient) reasons.push({ code: "recipient_mismatch" });

  const revenue = BigInt(order.customerRevenue);
  const quotedCost = BigInt(quote.materialsCost) + BigInt(quote.laborCost);
  let supplierCost = quotedCost;
  if (rate !== null) {
    supplierCost = convert(quotedCost, rate, "outgoing");
  }
  const fee = BigInt(fees);
  const expenditure = supplierCost + BigInt(additionalProductionCosts) + fee;
  const profit = revenue - expenditure;
  const scaledProfit = profit * basisPoints;
  const marginBps = scaledProfit < 0n
    ? (scaledProfit - revenue + 1n) / revenue
    : scaledProfit / revenue;

  if (fee > BigInt(configuration.maximumFee)) reasons.push({ code: "excessive_fees" });
  if (scaledProfit < BigInt(configuration.minimumMarginBps) * revenue) {
    reasons.push({ code: "insufficient_margin" });
  }
  if (expenditure > BigInt(configuration.maximumExpenditure)) {
    reasons.push({ code: "maximum_expenditure_exceeded" });
  }
  if (expenditure > BigInt(configuration.approvedSpendingCap)) {
    reasons.push({ code: "approved_cap_exceeded" });
  }

  const metrics = {
    policyVersion: configuration.version,
    currency: order.currency,
    decimals: order.decimals,
    revenue: order.customerRevenue,
    supplierCost: supplierCost.toString(),
    additionalProductionCosts,
    fees,
    expenditure: expenditure.toString(),
    profit: profit.toString(),
    marginBps: marginBps.toString(),
    maximumExpenditure: configuration.maximumExpenditure,
    approvedSpendingCap: configuration.approvedSpendingCap,
    maximumFee: configuration.maximumFee,
  };
  return reasons.length ? { approved: false, reasons, metrics } : { approved: true, reasons: [], metrics };
}

function convert(amount: bigint, rate: ReturnType<typeof conversion>, direction: "outgoing" | "incoming") {
  const numerator = amount * BigInt(rate.numerator) * 10n ** BigInt(rate.toDecimals);
  const denominator = BigInt(rate.denominator) * 10n ** BigInt(rate.fromDecimals);
  return (numerator + (direction === "outgoing" ? denominator - 1n : 0n)) / denominator;
}

const conversionInput = object({
  amount: money,
  rate: conversion,
  direction(value, path) {
    if (value !== "outgoing" && value !== "incoming") {
      throw new ValidationError(path, "expected outgoing or incoming");
    }
    return value;
  },
});

export function convertAtomic(input: unknown): string {
  const { amount, rate, direction } = conversionInput(input, "conversion");
  return convert(BigInt(amount), rate, direction).toString();
}
