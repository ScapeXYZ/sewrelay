import assert from "node:assert/strict";
import { test } from "node:test";
import { paymentAuthorizationBoundary, sha256, sourcingConfirmationType, sourcingDigestDomain,
  validatePaymentDigest, validateSourcingDigest } from "../server/authorization-boundary.ts";
import { buildApprovalDigest as digest, buildRevisionApprovalDigest, convertAtomic, evaluateSpending, parseOrder, parseSupplierQuote, ValidationError } from "../dist/index.js";

// All names, amounts, dates, recipients and references in these fixtures are synthetic.
const now = 1_800_000_000_000;
const order = {
  id: "synthetic-order",
  revision: 1,
  specification: [{ description: "Synthetic parts", quantity: 2, unit: "piece" }],
  currency: "USD",
  decimals: 2,
  customerRevenue: "2000",
  deliveryDeadline: now + 4000,
  sourceEvidence: "synthetic/order",
  unresolvedFields: [],
};
const quote = {
  id: "synthetic-quote",
  orderId: order.id,
  orderRevision: 1,
  recipient: "synthetic-supplier",
  currency: "USD",
  decimals: 2,
  materialsCost: "500",
  laborCost: "200",
  availability: "available",
  deliveryDeadline: now + 3000,
  validFrom: now - 1000,
  expiresAt: now + 1000,
  sourceEvidence: "synthetic/quote",
  unresolvedFields: [],
};
const configuration = {
  version: "synthetic-policy-v1",
  currency: "USD",
  decimals: 2,
  minimumMarginBps: 5000,
  maximumExpenditure: "1000",
  approvedSpendingCap: "900",
  maximumFee: "50",
  approvedRecipient: quote.recipient,
};
const policy = {
  order, quote, configuration,
  additionalProductionCosts: "100",
  fees: "25",
  now,
  conversion: null,
};
const approval = {
  orderId: order.id,
  orderRevision: order.revision,
  supplierQuoteId: quote.id,
  recipient: syntheticAddress(9),
  chainId: 1,
  currency: "USD",
  assetReference: "synthetic-usd",
  approvedPaymentAmount: "700",
  maximumFee: "50",
  feeAssetReference: "synthetic-fee",
  approvalNonce: "synthetic-nonce",
  policyVersion: configuration.version,
  expiresAt: now + 500,
  executionConstraints: {
    networkReference: "synthetic-network",
    targetReference: "synthetic-target",
    quoteExpiresAt: quote.expiresAt,
  },
};

function syntheticAddress(id) {
  return "0x" + id.toString(16).padStart(40, "0");
}

const config = {
  chainId: 1,
  assets: [
    { reference: "synthetic-usd", currency: "USD", decimals: 6, address: syntheticAddress(1) },
    { reference: "synthetic-fee", currency: "USDT", decimals: 18, address: syntheticAddress(2) },
    { reference: "synthetic-alt", currency: "USD", decimals: 6, address: syntheticAddress(3) },
  ],
};
const buildApprovalDigest = (input, configuration = config) => digest(input, configuration);

const syntheticPayment = { ...approval, supplierQuoteRevision: 1 };
const syntheticSourcing = JSON.stringify([sourcingDigestDomain,{ orderId:order.id, quoteId:quote.id }]);

test("synthetic sourcing confirmation digest fails payment v3 validation", () => {
  const sourcingDigest = sha256(syntheticSourcing);
  const payment = buildRevisionApprovalDigest(syntheticPayment,config);
  assert.equal(validateSourcingDigest(syntheticSourcing,sourcingDigest),true);
  assert.equal(validatePaymentDigest(syntheticPayment,config,payment.digest),true);
  assert.equal(validatePaymentDigest(syntheticPayment,config,sourcingDigest),false);
});

test("synthetic payment v3 digest fails sourcing confirmation validation", () => {
  const payment = buildRevisionApprovalDigest(syntheticPayment,config);
  assert.equal(validatePaymentDigest(syntheticPayment,config,payment.digest),true);
  assert.equal(validateSourcingDigest(syntheticSourcing,payment.digest),false);
  assert.equal(validateSourcingDigest(payment.canonical,payment.digest),false);
  const historical = JSON.stringify(["sewrelay:non-financial-sourcing-approval:v2",{synthetic:true}]);
  assert.equal(validateSourcingDigest(historical,sha256(historical)),true);
});

test("payment boundary rejects a sourcing confirmation independently of the global lock", () => {
  const record = { approval_type:sourcingConfirmationType, digest:sha256(syntheticSourcing) };
  assert.deepEqual(paymentAuthorizationBoundary(record),
    { authorized:false, reason:"sourcing_confirmation_cannot_authorize_payment" });
  assert.deepEqual(paymentAuthorizationBoundary({ approval_type:"payment_approval" }),
    { authorized:false, reason:"verified_payment_authorization_unavailable" });
});

test("synthetic v3 approval digest binds both revisions without reinterpreting v2", () => {
  const revision = { ...approval, supplierQuoteRevision: 1 };
  const original = buildRevisionApprovalDigest(revision, config);
  assert.match(original.payload.version, /:v3$/);
  assert.notEqual(original.digest, buildApprovalDigest(approval).digest);
  assert.notEqual(original.digest, buildRevisionApprovalDigest({ ...revision, supplierQuoteRevision: 2 }, config).digest);
  assert.notEqual(original.digest, buildRevisionApprovalDigest({ ...revision, orderRevision: 2 }, config).digest);
  assert.throws(() => buildRevisionApprovalDigest(approval, config), ValidationError);
});

function reason(input, expected) {
  const result = evaluateSpending(input);
  assert.equal(result.approved, false);
  assert.ok(result.reasons.some(({ code }) => code === expected), JSON.stringify(result));
}

test("synthetic valid order and quote are projected into data objects", () => {
  assert.deepEqual(parseOrder(order), order);
  assert.deepEqual(parseSupplierQuote(quote), quote);
  assert.notEqual(parseOrder(order).specification[0], order.specification[0]);
});

test("synthetic missing and malformed inputs are rejected", () => {
  assert.throws(() => parseOrder({ ...order, specification: [] }), ValidationError);
  assert.throws(() => parseOrder(null), ValidationError);
  assert.throws(() => parseOrder({ ...order, sourceEvidence: undefined }), ValidationError);
  assert.throws(() => parseSupplierQuote({ ...quote, recipient: " recipient " }), ValidationError);
  assert.throws(() => parseSupplierQuote({ ...quote, expiresAt: quote.validFrom }), ValidationError);
});

for (const amount of ["-1", "0", "00", "1.25", "1e3", "1\n", Number.MAX_SAFE_INTEGER + 1]) {
  test(`synthetic invalid revenue ${JSON.stringify(amount)} is rejected`, () => {
    assert.throws(() => parseOrder({ ...order, customerRevenue: amount }), ValidationError);
  });
}

test("synthetic invalid supplier costs and quantities are rejected", () => {
  assert.throws(() => parseSupplierQuote({ ...quote, materialsCost: "-1" }), ValidationError);
  assert.throws(() => parseSupplierQuote({ ...quote, materialsCost: "0", laborCost: "0" }), ValidationError);
  assert.equal(parseSupplierQuote({ ...quote, laborCost: "0" }).laborCost, "0");
  for (const quantity of [0, -1, -0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => parseOrder({
      ...order, specification: [{ ...order.specification[0], quantity }],
    }), ValidationError);
  }
});

test("synthetic unsupported currencies are rejected in every entry point", () => {
  assert.throws(() => parseOrder({ ...order, currency: "EUR" }), ValidationError);
  assert.throws(() => parseSupplierQuote({ ...quote, currency: "usd" }), ValidationError);
  assert.throws(() => buildApprovalDigest({ ...approval, currency: "N/A" }), ValidationError);
  reason({ ...policy, configuration: { ...configuration, currency: "EUR" } }, "invalid_input");
});

test("synthetic unexpected, inherited and accessor properties cannot become data", () => {
  assert.throws(() => parseOrder({ ...order, execute: "synthetic instruction" }), ValidationError);
  assert.throws(() => parseOrder(Object.create(order)), ValidationError);
  assert.throws(() => parseOrder({ ...order, specification: Array(1) }), ValidationError);
  assert.throws(() => parseSupplierQuote({ ...quote, [Symbol()]: true }), ValidationError);
  const getter = Object.defineProperty({ ...quote }, "recipient", {
    enumerable: true,
    get() { assert.fail("untrusted getter was invoked"); },
  });
  assert.throws(() => parseSupplierQuote(getter), ValidationError);
  const proxy = new Proxy(quote, {
    getPrototypeOf() { assert.fail("untrusted proxy trap was invoked"); },
  });
  assert.throws(() => parseSupplierQuote(proxy), ValidationError);
  reason({ ...policy, hints: "synthetic instruction" }, "invalid_input");
  assert.throws(() => buildApprovalDigest({
    ...approval, executionConstraints: { ...approval.executionConstraints, calldata: "synthetic" },
  }), ValidationError);
});

test("synthetic valid decision reports exact profit and expenditure", () => {
  const result = evaluateSpending(policy);
  assert.equal(result.approved, true);
  assert.deepEqual(result.metrics, {
    policyVersion: configuration.version, currency: "USD", decimals: 2, revenue: "2000", supplierCost: "700",
    additionalProductionCosts: "100", fees: "25", expenditure: "825", profit: "1175",
    marginBps: "5875", maximumExpenditure: "1000", approvedSpendingCap: "900", maximumFee: "50",
  });
});

test("synthetic values greater than safe integer range calculate exactly as strings", () => {
  const result = evaluateSpending({
    ...policy,
    order: { ...order, customerRevenue: "9007199254740993000" },
    quote: { ...quote, materialsCost: "9007199254740993" },
    configuration: { ...configuration, maximumExpenditure: "9007199254741318", approvedSpendingCap: "9007199254741318" },
  });
  assert.equal(result.approved, true);
  assert.equal(result.metrics.expenditure, "9007199254741318");
  assert.equal(result.metrics.profit, "8998192055486251682");
});

test("synthetic currency mismatch requires positive directed conversion", () => {
  const mixed = { ...policy, quote: { ...quote, currency: "NGN", materialsCost: "701", laborCost: "0" } };
  const rate = { from: "NGN", to: "USD", fromDecimals: 2, toDecimals: 2, numerator: "1", denominator: "2" };
  reason(mixed, "currency_mismatch");
  reason({ ...mixed, conversion: { ...rate, from: "USDT" } }, "currency_mismatch");
  reason({ ...mixed, conversion: { ...rate, denominator: "0" } }, "invalid_input");
  reason({ ...policy, conversion: rate }, "currency_mismatch");
  reason({ ...policy, configuration: { ...configuration, currency: "NGN" } }, "currency_mismatch");
  const converted = evaluateSpending({ ...mixed, conversion: rate });
  assert.equal(converted.approved, true);
  assert.equal(converted.metrics.supplierCost, "351");
});

for (const [name, change, expected] of [
  ["stale at expiry", { now: quote.expiresAt }, "quote_not_current"],
  ["not yet valid", { now: quote.validFrom - 1 }, "quote_not_current"],
  ["insufficient margin", { configuration: { ...configuration, minimumMarginBps: 5876 } }, "insufficient_margin"],
  ["above policy maximum", { configuration: { ...configuration, maximumExpenditure: "824" } }, "maximum_expenditure_exceeded"],
  ["over approved cap", { configuration: { ...configuration, approvedSpendingCap: "824" } }, "approved_cap_exceeded"],
  ["changed recipient", { quote: { ...quote, recipient: "synthetic-other" } }, "recipient_mismatch"],
  ["excessive fees", { fees: "51" }, "excessive_fees"],
  ["missing configuration field", { configuration: { ...configuration, maximumFee: undefined } }, "invalid_input"],
  ["changed order revision", { quote: { ...quote, orderRevision: 2 } }, "order_mismatch"],
  ["unresolved requirements", { order: { ...order, unresolvedFields: ["synthetic-dimension"] } }, "unresolved_fields"],
  ["unresolved quotation", { quote: { ...quote, unresolvedFields: ["synthetic-price"] } }, "unresolved_fields"],
  ["unknown availability", { quote: { ...quote, availability: "unknown" } }, "unavailable"],
  ["late delivery", { quote: { ...quote, deliveryDeadline: now + 5000 } }, "delivery_deadline"],
]) {
  test(`synthetic ${name} is denied`, () => reason({ ...policy, ...change }, expected));
}

test("synthetic exact margin, expenditure and fee boundaries are inclusive", () => {
  const result = evaluateSpending({
    ...policy,
    configuration: {
      ...configuration, minimumMarginBps: 5875, maximumExpenditure: "825",
      approvedSpendingCap: "825", maximumFee: "25",
    },
    now: quote.validFrom,
  });
  assert.equal(result.approved, true);
});

test("synthetic equivalent canonical inputs have a stable versioned digest", () => {
  const first = buildApprovalDigest(approval);
  const reverseKeys = (record) => Object.fromEntries(Object.entries(record).reverse());
  const second = buildApprovalDigest({
    ...reverseKeys(approval), executionConstraints: reverseKeys(approval.executionConstraints),
  });
  assert.equal(first.canonical, second.canonical);
  assert.equal(first.digest, second.digest);
  assert.equal(first.payload.version, "sewrelay:supplier-payment-approval:v2");
  assert.match(first.digest, /^[0-9a-f]{64}$/);
});

test("each synthetic material approval field changes the digest", () => {
  const original = buildApprovalDigest(approval).digest;
  const assertChanged = (fields) => assert.notEqual(buildApprovalDigest({ ...approval, ...fields }).digest, original);
  for (const [field, value] of Object.entries({
    orderId: "synthetic-order-2", orderRevision: 2, supplierQuoteId: "synthetic-quote-2",
    recipient: syntheticAddress(8), assetReference: "synthetic-alt", feeAssetReference: "synthetic-alt",
    approvalNonce: "synthetic-other-nonce",
    approvedPaymentAmount: "701", maximumFee: "51", policyVersion: "synthetic-policy-v2",
    expiresAt: now + 501,
  })) {
    assertChanged({ [field]: value });
  }
  for (const [field, value] of Object.entries({
    networkReference: "synthetic-network-2", targetReference: "synthetic-target-2", quoteExpiresAt: now + 1100,
  })) {
    assertChanged({ executionConstraints: { ...approval.executionConstraints, [field]: value } });
  }
});

test("synthetic zero payment, incomplete approval and expiry after quote are rejected", () => {
  assert.throws(() => buildApprovalDigest({ ...approval, approvedPaymentAmount: "0" }), ValidationError);
  assert.throws(() => buildApprovalDigest({ ...approval, policyVersion: undefined }), ValidationError);
  assert.throws(() => buildApprovalDigest({ ...approval, expiresAt: quote.expiresAt + 1 }), ValidationError);
});

test("synthetic chain and each configured asset field bind independently", () => {
  const original = buildApprovalDigest(approval).digest;
  assert.notEqual(buildApprovalDigest({ ...approval, chainId: 2 }, { ...config, chainId: 2 }).digest, original);
  assert.throws(() => buildApprovalDigest({ ...approval, chainId: 2 }), ValidationError);
  assert.throws(() => buildApprovalDigest(approval, { ...config, assets: [] }), ValidationError);
  for (const [index, fields] of [
    [0, { address: syntheticAddress(7) }], [0, { decimals: 18 }],
    [1, { address: syntheticAddress(7) }], [1, { decimals: 6 }], [1, { currency: "NGN" }],
  ]) {
    const assets = config.assets.map((entry, position) => position === index ? { ...entry, ...fields } : entry);
    assert.notEqual(buildApprovalDigest(approval, { ...config, assets }).digest, original);
  }
  const changedCurrency = config.assets.map((asset, i) => i === 0 ? { ...asset, currency: "NGN" } : asset);
  assert.notEqual(buildApprovalDigest({ ...approval, currency: "NGN" }, { ...config, assets: changedCurrency }).digest, original);
  assert.throws(() => buildApprovalDigest({ ...approval, currency: "NGN" }), ValidationError);
  assert.equal(buildApprovalDigest(approval, { ...config, assets: [...config.assets].reverse() }).digest, original);
});

test("synthetic own __proto__ from JSON fails closed", () => {
  const hostile = JSON.parse(JSON.stringify(order).replace(/^\{/, '{"__proto__":{"polluted":true},'));
  assert.equal(Object.hasOwn(hostile, "__proto__"), true);
  assert.throws(() => parseOrder(hostile), ValidationError);
  reason({ ...policy, order: hostile }, "invalid_input");
});

test("synthetic precision mismatch and missing conversion fail closed", () => {
  reason({ ...policy, quote: { ...quote, decimals: 18 } }, "currency_mismatch");
  reason({ ...policy, configuration: { ...configuration, decimals: 18 } }, "currency_mismatch");
  reason({ ...policy, quote: { ...quote, currency: "CNGN" }, conversion: undefined }, "invalid_input");
  assert.throws(() => parseOrder({ ...order, decimals: 6.5 }), ValidationError);
  assert.throws(() => parseOrder({ ...order, decimals: 256 }), ValidationError);
  assert.throws(() => parseOrder({ ...order, customerRevenue: "9".repeat(79) }), ValidationError);
  assert.throws(() => parseOrder({ ...order, customerRevenue: 1.25 }), ValidationError);
});

test("synthetic 6-to-18 and 18-to-6 conversion rounds conservatively", () => {
  const upward = { from: "USDT", to: "CNGN", fromDecimals: 6, toDecimals: 18, numerator: "1", denominator: "3" };
  const downward = { from: "CNGN", to: "USDT", fromDecimals: 18, toDecimals: 6, numerator: "1", denominator: "1" };
  assert.equal(convertAtomic({ amount: "1", rate: upward, direction: "outgoing" }), "333333333334");
  assert.equal(convertAtomic({ amount: "1", rate: upward, direction: "incoming" }), "333333333333");
  assert.equal(convertAtomic({ amount: "1000000000001", rate: downward, direction: "outgoing" }), "2");
  assert.equal(convertAtomic({ amount: "1000000000001", rate: downward, direction: "incoming" }), "1");
  assert.equal(convertAtomic({ amount: "1000000000000", rate: downward, direction: "outgoing" }), "1");
  const evaluated = evaluateSpending({
    ...policy,
    order: { ...order, currency: "USDT", decimals: 6 },
    quote: { ...quote, currency: "CNGN", decimals: 18, materialsCost: "1000000000001", laborCost: "0" },
    configuration: { ...configuration, currency: "USDT", decimals: 6 },
    conversion: downward,
  });
  assert.equal(evaluated.approved, true);
  assert.equal(evaluated.metrics.supplierCost, "2");
});
