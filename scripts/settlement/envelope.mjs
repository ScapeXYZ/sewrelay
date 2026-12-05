import { buildRevisionApprovalDigest } from "../../src/approval.ts";
import { convertAtomic, evaluateSpending } from "../../src/policy.ts";
import { currency, decimals, parseOrder, parseSupplierQuote } from "../../src/schemas.ts";
import { choice, integer, list, money, object, positiveMoney, reference, timestamp } from "../../src/validation.ts";
import { sha256 } from "../../server/authorization-boundary.ts";
import { assessRecordedFee } from "../textile-g1/read-only.mjs";

const chainId = 42220;
const attribution = "celo_a320d50f98ec";
// Celo mainnet corridor from the Textile address book. These are public contracts.
const cngn = "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f";
const usdt = "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e";
const payoutFeeCeilingWei = 50000000000000000n;
const uint256Max = (1n << 256n) - 1n;
const verifiedEnvelopes = new WeakSet();

function requireCheck(condition, reason) {
  if (!condition) throw new Error(reason);
}

function hex(bytes) {
  const pattern = bytes === undefined ? /^0x(?:[0-9a-f]{2})+$/i : new RegExp(`^0x[0-9a-f]{${bytes * 2}}$`, "i");
  return (value, path) => {
    requireCheck(typeof value === "string" && pattern.test(value), `${path}: invalid hex`);
    return value.toLowerCase();
  };
}

function quantity(value, path) {
  requireCheck(typeof value === "string" && /^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(value), `${path}: invalid quantity`);
  return value;
}

function literalFlag(expected) {
  return (value, path) => {
    requireCheck(value === expected, path + ": expected " + expected);
    return value;
  };
}
const address = hex(20);
const word = hex(32);
const celo = integer(chainId, chainId);
const recipientShape = object({ reference, revision: integer(1), address, chainId: celo, verified: literalFlag(true) });
const fundingShape = object({
  wallet: address, sessionId: reference, chainId: celo, token: address, recipient: address,
  expiresAt: timestamp, revoked: literalFlag(false), remainingAtomic: money,
});
const conversionShape = object({
  mode: choice(["synthetic"]), verified: literalFlag(true), transactionHash: word, blockHash: word, chainId: celo,
  wallet: address, inputToken: address, inputCurrency: currency, inputDecimals: decimals, inputAtomic: positiveMoney,
  outputToken: address, outputCurrency: currency, outputDecimals: decimals, outputAtomic: positiveMoney,
});
const transactionShape = object({
  chainId: celo, type: choice(["0x2"]), from: address, to: address, value: choice(["0x0"]),
  nonce: quantity, gas: quantity, maxFeePerGas: quantity, maxPriorityFeePerGas: quantity, input: hex(),
});
const walletObservationShape = object({
  mode: choice(["synthetic"]), chainId: celo, wallet: address,
  confirmedNonce: quantity, pendingNonce: quantity,
});
const gasPlanShape = object({ gas: quantity, maxFeePerGas: quantity, maxPriorityFeePerGas: quantity });
const policyShape = object({
  version: reference, currency, decimals, minimumMarginBps: integer(0, 10000), maximumExpenditure: money,
  approvedSpendingCap: money, maximumFee: money, approvedRecipient: reference,
});
const costsShape = object({ additionalProductionCosts: money, fees: money });
const historyShape = list(object({
  obligationKey: (value, path) => {
    requireCheck(typeof value === "string" && /^[a-f0-9]{64}$/.test(value), `${path}: invalid obligation key`);
    return value;
  },
  status: choice(["pending", "unknown", "settled", "failed"]),
}));

function transferCalldata(sdk, recipient, amount) {
  const abi = sdk.viem.parseAbi(["function transfer(address to, uint256 value) returns (bool)"]);
  return sdk.viem.encodeFunctionData({ abi, functionName: "transfer", args: [recipient, amount] });
}

function requireAttribution(input, base, { viem, tags }) {
  const parsed = tags.fromDataSuffix(input);
  requireCheck(parsed?.schemaId === 0 && parsed.codes.length === 1 && parsed.codes[0] === attribution &&
    input === viem.concatHex([base, tags.toDataSuffix(attribution)]), "settlement calldata or attribution mismatch");
}

// Fixture observations model the outputs of independently verified recipient, session and
// conversion adapters. This module does not implement those adapters or authorize a live call.
export function buildSyntheticEnvelope(input, sdk) {
  requireCheck(input?.mode === "synthetic", "synthetic evidence only");
  const now = timestamp(input.now, "now");
  const order = parseOrder(input.order, "order");
  const quote = parseSupplierQuote(input.quote);
  const quoteRevision = integer(1)(input.quoteRevision, "quoteRevision");
  const ownerId = reference(input.ownerId, "ownerId");
  const obligationId = reference(input.obligationId, "obligationId");
  const policyConfig = policyShape(input.policy, "policy");
  const costs = costsShape(input.orderCurrencyCosts, "orderCurrencyCosts");
  const recipient = recipientShape(input.recipient, "recipient");
  const funding = fundingShape(input.funding, "session");
  const conversion = conversionShape(input.conversion, "conversion");
  const transaction = transactionShape(input.transaction, "transaction");
  const maximumNetworkFeeWei = positiveMoney(input.maximumNetworkFeeWei, "maximumNetworkFeeWei");
  const approval = buildRevisionApprovalDigest(input.approval, input.configuration);
  const terms = approval.payload;
  const amount = BigInt(quote.materialsCost) + BigInt(quote.laborCost);
  requireCheck(amount > 0n && amount <= uint256Max && String(amount) === terms.approvedPaymentAmount,
    "supplier amount differs from approval");
  requireCheck(terms.chainId === chainId && terms.executionConstraints.networkReference === "celo" &&
    terms.executionConstraints.targetReference === terms.paymentAsset.reference, "invalid Celo payment target");
  requireCheck(terms.orderId === order.id && terms.orderRevision === order.revision &&
    terms.supplierQuoteId === quote.id && terms.supplierQuoteRevision === quoteRevision &&
    terms.executionConstraints.quoteExpiresAt === quote.expiresAt && terms.policyVersion === policyConfig.version,
  "stale approved terms");
  requireCheck(now < terms.expiresAt, "payment approval expired");
  const settlementToken = terms.paymentAsset.address;
  requireCheck(recipient.reference === quote.recipient && recipient.address === terms.recipient &&
    terms.paymentAsset.currency === quote.currency && terms.paymentAsset.decimals === quote.decimals,
  "recipient or settlement asset differs from approval");
  requireCheck(terms.feeAsset.currency === order.currency && terms.feeAsset.decimals === order.decimals &&
    BigInt(costs.fees) <= BigInt(terms.maximumFee), "order-currency fee budget exceeded");
  requireCheck(funding.expiresAt >= terms.expiresAt && funding.wallet === transaction.from &&
    funding.token === settlementToken && funding.recipient === recipient.address && BigInt(funding.remainingAtomic) >= amount,
  "session cannot cover approved terms");
  requireCheck(transaction.to === settlementToken, "incorrect token contract");
  const limit = BigInt(transaction.gas), maxFee = BigInt(transaction.maxFeePerGas);
  requireCheck(limit > 0n && maxFee > 0n && BigInt(transaction.maxPriorityFeePerGas) <= maxFee &&
    limit * maxFee <= BigInt(maximumNetworkFeeWei), "native fee cap exceeded");

  const inputAsset = input.configuration.assets.find(asset => asset.address.toLowerCase() === conversion.inputToken);
  requireCheck(conversion.wallet === funding.wallet && conversion.outputToken === settlementToken &&
    conversion.outputCurrency === quote.currency && conversion.outputDecimals === quote.decimals &&
    conversion.inputCurrency === order.currency && conversion.inputDecimals === order.decimals &&
    conversion.inputCurrency !== conversion.outputCurrency &&
    inputAsset?.currency === order.currency && inputAsset?.decimals === order.decimals,
  "conversion does not fund this settlement");
  requireCheck(BigInt(conversion.outputAtomic) >= amount, "insufficient conversion output");

  const inputAtomic = BigInt(conversion.inputAtomic);
  const outputAtomic = BigInt(conversion.outputAtomic);
  const decimalDelta = conversion.outputDecimals - conversion.inputDecimals;
  const rate = {
    from: conversion.outputCurrency, to: conversion.inputCurrency,
    fromDecimals: conversion.outputDecimals, toDecimals: conversion.inputDecimals,
    numerator: String(inputAtomic * 10n ** BigInt(Math.max(decimalDelta, 0))),
    denominator: String(outputAtomic * 10n ** BigInt(Math.max(-decimalDelta, 0))),
  };
  const payoutFunding = BigInt(convertAtomic({ amount: String(amount), rate, direction: "outgoing" }));
  // The owner keeps excess output. The policy still charges the full actual conversion debit
  // against this obligation so unused output cannot make an over-budget conversion look affordable.
  const surplusFunding = inputAtomic - payoutFunding;
  const policy = evaluateSpending({
    order, quote, now, configuration: policyConfig, fees: costs.fees, conversion: rate,
    additionalProductionCosts: String(BigInt(costs.additionalProductionCosts) + surplusFunding),
  });
  requireCheck(policy.approved, "policy rejects settlement");
  const base = transferCalldata(sdk, recipient.address, amount);
  requireAttribution(transaction.input, base, sdk);

  // The obligation reference comes from the original payable record and does not change on revision.
  const obligationKey = sha256(JSON.stringify(["sewrelay:synthetic-payable:v1", ownerId, order.id, obligationId]));
  const canonical = JSON.stringify(["sewrelay:synthetic-settlement-envelope:v1", obligationKey, approval.digest,
    order, quote, policyConfig, costs, recipient, funding, conversion, transaction, maximumNetworkFeeWei]);
  return Object.freeze({
    mode: "synthetic", ownerId, obligationKey, canonical, digest: sha256(canonical), approvalDigest: approval.digest,
    transaction: Object.freeze(transaction), recipient: recipient.address, payoutAtomic: String(amount),
    ownerSurplusAtomic: String(BigInt(conversion.outputAtomic) - amount), expiresAt: terms.expiresAt,
    maximumNetworkFeeWei, policy,
  });
}

function cngnPayoutInput(input, sdk) {
  requireCheck(input?.mode === "synthetic", "synthetic evidence only");
  requireCheck(!Object.hasOwn(input, "transaction"), "payout transaction must be derived");
  const quote = parseSupplierQuote(input.quote);
  const recipient = recipientShape(input.recipient, "recipient");
  const conversion = conversionShape(input.conversion, "conversion");
  const observed = walletObservationShape(input.walletObservation, "walletObservation");
  const gasPlan = gasPlanShape(input.gasPlan, "gasPlan");
  const feeCap = positiveMoney(input.maximumNetworkFeeWei, "maximumNetworkFeeWei");

  requireCheck(quote.currency === "CNGN" && quote.decimals === 6 &&
    conversion.outputToken === cngn && conversion.outputCurrency === "CNGN" && conversion.outputDecimals === 6 &&
    conversion.inputToken === usdt && conversion.inputCurrency === "USDT" && conversion.inputDecimals === 6,
  "payout requires the pinned USDT to cNGN corridor");
  requireCheck(observed.confirmedNonce === observed.pendingNonce && BigInt(observed.confirmedNonce) < (1n << 64n) - 1n,
    "payout nonce disagrees or is out of range");
  requireCheck(BigInt(feeCap) <= payoutFeeCeilingWei, "native payout fee cap exceeded");
  requireCheck(observed.wallet !== recipient.address && recipient.address !== "0x" + "0".repeat(40),
    "invalid payout recipient");

  const amount = BigInt(quote.materialsCost) + BigInt(quote.laborCost);
  requireCheck(amount > 0n && amount <= uint256Max, "invalid payout amount");
  const base = transferCalldata(sdk, recipient.address, amount);
  return {...input, transaction: {
    chainId, type: "0x2", from: observed.wallet, to: cngn, value: "0x0",
    nonce: observed.confirmedNonce, ...gasPlan,
    input: sdk.viem.concatHex([base, sdk.tags.toDataSuffix(attribution)]),
  }};
}

// Preparation exposes unsigned fixture data for review. Only the separate
// authorization path returns an envelope eligible for synthetic reconciliation.
export function prepareSyntheticCngnPayout(input, sdk) {
  return buildSyntheticEnvelope(cngnPayoutInput(input, sdk), sdk);
}

export function authorizeSyntheticCngnPayout(input, ownerReview, history, sdk) {
  return verifySyntheticAuthorization(cngnPayoutInput(input, sdk), ownerReview, history, sdk);
}

export function verifySyntheticAuthorization(input, ownerReview, history, sdk) {
  requireCheck(ownerReview?.type === "payment_approval", "separate owner payment approval required");
  const envelope = buildSyntheticEnvelope(input, sdk);
  requireCheck(ownerReview.ownerId === envelope.ownerId && ownerReview.digest === envelope.digest, "owner payment digest mismatch");
  const prior = historyShape(history, "settlementHistory");
  requireCheck(!prior.some(record => record.obligationKey === envelope.obligationKey), "obligation already recorded");
  verifiedEnvelopes.add(envelope);
  return envelope;
}

export function verifySyntheticReceipt(envelope, observation, { viem }) {
  requireCheck(verifiedEnvelopes.has(envelope), "synthetic authorization has not been verified");
  if (observation === null) return { status: "unknown", obligationKey: envelope.obligationKey };
  requireCheck(observation.mode === "synthetic", "synthetic receipt evidence only");
  const { transaction: actual, receipt, canonicalBlock, expectedHash } = observation;
  if (!actual || !receipt) return { status: "unknown", obligationKey: envelope.obligationKey };
  const txHash = word(expectedHash, "broadcast hash");
  const blockHash = word(canonicalBlock?.hash, "canonical block");
  const blockNumber = quantity(canonicalBlock?.number, "canonical height");
  const expected = envelope.transaction;
  requireCheck(canonicalBlock.finalized === true &&
    actual?.hash === txHash && receipt?.transactionHash === txHash &&
    actual.blockHash === blockHash && receipt.blockHash === blockHash &&
    actual.blockNumber === blockNumber && receipt.blockNumber === blockNumber &&
    receipt.status === "0x1" && receipt.from === expected.from && receipt.to === expected.to &&
    actual.chainId === "0xa4ec" && (actual.feeCurrency === null || actual.feeCurrency === undefined) &&
    (actual.accessList === undefined || Array.isArray(actual.accessList) && actual.accessList.length === 0) &&
    actual.authorizationList === undefined &&
    Object.keys(expected).filter(key => key !== "chainId").every(key => actual[key] === expected[key]),
  "receipt or transaction binding mismatch");

  const selector = viem.toEventSelector("Transfer(address,address,uint256)");
  requireCheck(Array.isArray(receipt.logs), "receipt logs unavailable");
  const transfers = receipt.logs.filter(log => log.address === expected.to && log.topics?.[0] === selector);
  requireCheck(transfers.length === 1, "expected exactly one settlement token transfer");
  const [log] = transfers;
  const [recipientTopic, walletTopic] = [envelope.recipient, expected.from].map(value => viem.pad(value, { size: 32 }));
  requireCheck(log.removed === false && log.transactionHash === txHash && log.blockHash === blockHash &&
    log.blockNumber === blockNumber && Array.isArray(log.topics) && log.topics.length === 3 &&
    log.topics[1] === walletTopic && log.topics[2] === recipientTopic &&
    log.data === viem.encodeAbiParameters([{ type: "uint256" }], [BigInt(envelope.payoutAtomic)]),
  "receipt transfer mismatch");
  const fee = assessRecordedFee(actual, receipt);
  requireCheck(fee.status === "observed" && fee.wei <= BigInt(envelope.maximumNetworkFeeWei), "receipt fee exceeds verified cap");
  return { status: "verified-synthetic", obligationKey: envelope.obligationKey, transactionHash: txHash,
    logIndex: quantity(log.logIndex, "transfer log index"), feeWei: String(fee.wei) };
}