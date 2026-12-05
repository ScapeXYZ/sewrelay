import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { buildSyntheticEnvelope, verifySyntheticAuthorization, verifySyntheticReceipt } from "./envelope.mjs";

async function installedSdk(name, version) {
  const root = join(tmpdir(), "sewrelay-r0-tools-34212af6a6b84c35bb3c00f8d2ea270f", "node_modules", name);
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(manifest.version, version);
  return import(pathToFileURL(join(root, manifest.module)).href);
}
const [viem, tags] = await Promise.all([installedSdk("viem", "2.48.11"), installedSdk("@celo/attribution-tags", "0.7.0")]);
const sdk = { viem, tags };
const address = n => "0x" + n.repeat(40);
const hash = n => "0x" + n.repeat(64);
const wallet = address("1"), supplier = address("2"), token = address("3"), inputToken = address("4");
const assigned = "celo_a320d50f98ec";
const now = 2000;
const transfer = viem.parseAbi(["function transfer(address to, uint256 value) returns (bool)"]);
const tagged = (recipient = supplier, amount = 100n) => viem.concatHex([
  viem.encodeFunctionData({ abi: transfer, functionName: "transfer", args: [recipient, amount] }),
  tags.toDataSuffix(assigned),
]);

function fixture() {
  const approval = {
    orderId: "synthetic-order", orderRevision: 1, supplierQuoteId: "synthetic-quote", supplierQuoteRevision: 1,
    recipient: supplier, chainId: 42220, currency: "NGN", assetReference: "synthetic-ngn",
    approvedPaymentAmount: "100", maximumFee: "5", feeAssetReference: "synthetic-funding",
    policyVersion: "synthetic-policy", approvalNonce: "synthetic-nonce", expiresAt: 4000,
    executionConstraints: { networkReference: "celo", targetReference: "synthetic-ngn", quoteExpiresAt: 5000 },
  };
  return {
    mode: "synthetic", ownerId: "synthetic-owner", now, obligationId: "synthetic-payable",
    order: {id: approval.orderId, revision: 1, specification: [{description: "Synthetic order", quantity: 1, unit: "roll"}],
      currency: "USD", decimals: 2, customerRevenue: "1000", deliveryDeadline: 9000, sourceEvidence: "synthetic-order", unresolvedFields: []},
    quoteRevision: 1, quote: {id: approval.supplierQuoteId, orderId: approval.orderId, orderRevision: 1, recipient: "synthetic-supplier",
      currency: "NGN", decimals: 2, materialsCost: "70", laborCost: "30", availability: "available",
      deliveryDeadline: 8000, validFrom: 1000, expiresAt: 5000, sourceEvidence: "synthetic-quote", unresolvedFields: []},
    recipient: {reference: "synthetic-supplier", revision: 1, address: supplier, chainId: 42220, verified: true},
    funding: {wallet, sessionId: "synthetic-session", chainId: 42220, token, recipient: supplier,
      expiresAt: 4500, revoked: false, remainingAtomic: "100"},
    conversion: {mode: "synthetic", verified: true, transactionHash: hash("a"), blockHash: hash("b"), chainId: 42220,
      wallet, inputToken, inputCurrency: "USD", inputDecimals: 2, inputAtomic: "60", outputToken: token,
      outputCurrency: "NGN", outputDecimals: 2, outputAtomic: "120"},
    approval, configuration: {chainId: 42220, assets: [
      {reference: "synthetic-ngn", address: token, currency: "NGN", decimals: 2},
      {reference: "synthetic-funding", address: inputToken, currency: "USD", decimals: 2},
    ]},
    policy: {version: approval.policyVersion, currency: "USD", decimals: 2, minimumMarginBps: 1000,
      maximumExpenditure: "80", approvedSpendingCap: "80", maximumFee: "5", approvedRecipient: "synthetic-supplier"},
    maximumNetworkFeeWei: "100000",
    orderCurrencyCosts: {additionalProductionCosts: "2", fees: "3"},
    transaction: {chainId: 42220, type: "0x2", from: wallet, to: token, value: "0x0", nonce: "0x2",
      gas: "0x64", maxFeePerGas: "0x3e8", maxPriorityFeePerGas: "0x1", input: tagged()},
  };
}

function authorize(input = fixture(), history = []) {
  const envelope = buildSyntheticEnvelope(input, sdk);
  return verifySyntheticAuthorization(input, {type: "payment_approval", ownerId: "synthetic-owner", digest: envelope.digest}, history, sdk);
}

test("synthetic settlement binds the actual conversion, exact supplier amount and owner review", () => {
  const envelope = authorize();
  assert.equal(envelope.payoutAtomic, "100");
  assert.equal(envelope.ownerSurplusAtomic, "20");
  assert.equal(envelope.policy.metrics.supplierCost, "50");
  assert.equal(envelope.policy.metrics.expenditure, "65");
  assert.equal(envelope.obligationKey, authorize().obligationKey);
  assert.notEqual(envelope.digest, envelope.approvalDigest);
});

test("modified terms and incorrect recipient, token, chain, amount or calldata fail closed", () => {
  const approved = buildSyntheticEnvelope(fixture(), sdk);
  for (const change of [
    input => {input.ownerId = "synthetic-other-owner";},
    input => {input.order.deliveryDeadline++;},
    input => {input.quoteRevision++;},
    input => {input.transaction.from = address("9");},
    input => {input.transaction.to = address("9");},
    input => {input.transaction.chainId = 1;},
    input => {input.transaction.input = tagged(address("9"));},
    input => {input.transaction.input = tagged(supplier, 101n);},
    input => {input.transaction.value = "0x1";},
    input => {input.transaction.gas = "0x65";},
    input => {input.recipient.verified = false;},
    input => {input.funding.sessionId = "synthetic-other-session";},
  ]) {
    const input = fixture();
    change(input);
    assert.throws(() => verifySyntheticAuthorization(input, {type: "payment_approval", ownerId: "synthetic-owner", digest: approved.digest}, [], sdk));
  }
  assert.throws(() => verifySyntheticAuthorization(fixture(), {type: "sourcing_confirmation", digest: approved.digest}, [], sdk), /payment approval/);
});

test("conversion sufficiency, re-priced policy, session revocation and expiry are enforced", () => {
  for (const [change, error] of [
    [input => {input.conversion.outputAtomic = "99";}, /insufficient conversion/],
    [input => {input.conversion.inputAtomic = "160";}, /policy/],
    [input => {input.policy.approvedSpendingCap = "60";}, /policy/],
    [input => {input.conversion.verified = false;}, /conversion/],
    [input => {input.funding.revoked = true;}, /session/],
    [input => {input.funding.remainingAtomic = "99";}, /session/],
    [input => {input.now = 4000;}, /expired/],
    [input => {input.funding.expiresAt = 3000;}, /session/],
  ]) {
    const input = fixture();
    change(input);
    assert.throws(() => authorize(input), error);
  }
});

test("the same payable obligation stays reserved across revisions and unknown outcomes", () => {
  const previous = authorize();
  const current = fixture();
  current.order.revision = 2;
  current.quote.orderRevision = 2;
  current.approval.orderRevision = 2;
  current.quoteRevision = 2;
  current.approval.supplierQuoteRevision = 2;
  assert.equal(authorize(current).obligationKey, previous.obligationKey);
  for (const status of ["pending", "unknown", "settled"]) {
    assert.throws(() => authorize(current, [{obligationKey: previous.obligationKey, status}]), /obligation already recorded/);
  }
});

test("a missing or duplicated attribution tag fails closed", () => {
  for (const inputData of [
    viem.encodeFunctionData({abi: transfer, functionName: "transfer", args: [supplier, 100n]}),
    viem.concatHex([tagged(), tags.toDataSuffix(assigned)]),
  ]) {
    const input = fixture();
    input.transaction.input = inputData;
    assert.throws(() => authorize(input), /attribution/);
  }
});

function observation() {
  const hashValue = hash("c"), blockHash = hash("d"), blockNumber = "0x12";
  const event = {transactionHash: hashValue, blockHash, blockNumber, removed: false, logIndex: "0x0",
    address: token, topics: viem.encodeEventTopics({
      abi: [viem.parseAbiItem("event Transfer(address indexed from,address indexed to,uint256 value)")],
      eventName: "Transfer", args: {from: wallet, to: supplier},
    }), data: viem.encodeAbiParameters([{type: "uint256"}], [100n])};
  return {
    mode: "synthetic", expectedHash: hashValue,
    transaction: {...fixture().transaction, chainId: "0xa4ec", hash: hashValue, blockHash, blockNumber},
    receipt: {type: "0x2", transactionHash: hashValue, blockHash, blockNumber, status: "0x1", from: wallet, to: token,
      gasUsed: "0x32", effectiveGasPrice: "0x3e8", l1Fee: "0x0", operatorFeeScalar: "0x0", operatorFeeConstant: "0x0",
      logs: [event]},
    canonicalBlock: { hash: blockHash, number: blockNumber, finalized: true },
  };
}

test("receipt proof requires the exact finalized transfer and never resolves missing observations", () => {
  const envelope = authorize();
  assert.throws(() => verifySyntheticReceipt(buildSyntheticEnvelope(fixture(), sdk), observation(), sdk), /not been verified/);
  assert.equal(verifySyntheticReceipt(envelope, null, sdk).status, "unknown");
  assert.equal(verifySyntheticReceipt(envelope, {...observation(), receipt: null}, sdk).status, "unknown");
  assert.equal(verifySyntheticReceipt(envelope, observation(), sdk).status, "verified-synthetic");
  for (const change of [
    item => {item.transaction.nonce = "0x3";},
    item => {item.transaction.type = "0x7b";},
    item => {item.receipt.transactionHash = hash("e");},
    item => {item.receipt.status = "0x0";},
    item => {item.canonicalBlock.finalized = false;},
    item => {item.canonicalBlock.hash = hash("e");},
    item => {item.receipt.logs[0].data = viem.encodeAbiParameters([{type:"uint256"}], [99n]);},
    item => {item.receipt.logs[0].removed = true;},
    item => {item.receipt.logs.push({...item.receipt.logs[0]});},
    item => {item.receipt.l1Fee = "0xfffff";},
  ]) {
    const item = observation();
    change(item);
    assert.throws(() => verifySyntheticReceipt(envelope, item, sdk));
  }
});
function cngnFixture() {
  const input = fixture();
  const cngn = "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f";
  const usdt = "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e";
  const { nonce, gas, maxFeePerGas, maxPriorityFeePerGas } = input.transaction;
  delete input.transaction;
  Object.assign(input.order, {currency: "USDT", decimals: 6});
  Object.assign(input.policy, {currency: "USDT", decimals: 6});
  Object.assign(input.quote, {currency: "CNGN", decimals: 6});
  Object.assign(input.approval, {currency: "CNGN"});
  Object.assign(input.configuration.assets[0], {address: cngn, currency: "CNGN", decimals: 6});
  Object.assign(input.configuration.assets[1], {address: usdt, currency: "USDT", decimals: 6});
  input.funding.token = cngn;
  Object.assign(input.conversion, {inputToken: usdt, inputCurrency: "USDT", inputDecimals: 6,
    outputToken: cngn, outputCurrency: "CNGN", outputDecimals: 6});
  input.walletObservation = {mode: "synthetic", chainId: 42220, wallet, confirmedNonce: nonce, pendingNonce: nonce};
  input.gasPlan = {gas, maxFeePerGas, maxPriorityFeePerGas};
  return input;
}

test("P09-B prepares the exact cNGN transfer before independent synthetic payment approval", async () => {
  const {prepareSyntheticCngnPayout, authorizeSyntheticCngnPayout} = await import("./envelope.mjs");
  const input = cngnFixture();
  const prepared = prepareSyntheticCngnPayout(input, sdk);
  assert.equal(prepared.transaction.to, input.conversion.outputToken);
  assert.equal(prepared.transaction.input, tagged(supplier, 100n));
  assert.equal(prepared.transaction.nonce, "0x2");
  assert.equal(prepared.ownerSurplusAtomic, "20");
  const review = {type: "payment_approval", ownerId: input.ownerId, digest: prepared.digest};
  const approved = authorizeSyntheticCngnPayout(input, review, [], sdk);
  const item = observation();
  Object.assign(item.transaction, approved.transaction, {chainId: "0xa4ec"});
  item.receipt.to = approved.transaction.to;
  item.receipt.logs[0].address = approved.transaction.to;
  assert.equal(verifySyntheticReceipt(approved, item, sdk).status, "verified-synthetic");
  assert.equal(verifySyntheticReceipt(approved, null, sdk).status, "unknown");
  assert.throws(() => authorizeSyntheticCngnPayout(input, review, [
    {obligationKey: approved.obligationKey, status: "unknown"},
  ], sdk), /obligation already recorded/);
  assert.throws(() => authorizeSyntheticCngnPayout(input, {...review, type: "sourcing_confirmation"}, [], sdk), /payment approval/);
  item.transaction.input = viem.concatHex([approved.transaction.input, tags.toDataSuffix(assigned)]);
  assert.throws(() => verifySyntheticReceipt(approved, item, sdk), /binding mismatch/);
});

test("P09-B refuses changed payout terms and invalid offline funding observations", async () => {
  const {prepareSyntheticCngnPayout, authorizeSyntheticCngnPayout} = await import("./envelope.mjs");
  const prepared = prepareSyntheticCngnPayout(cngnFixture(), sdk);
  const review = {type: "payment_approval", ownerId: "synthetic-owner", digest: prepared.digest};
  const cases = [
    [input => { input.conversion.outputAtomic = "99"; }, /insufficient conversion/],
    [input => { input.conversion.mode = "live"; }, /conversion/],
    [input => { input.conversion.outputToken = token; }, /cNGN/],
    [input => { input.walletObservation.chainId = 1; }, /chain/],
    [input => { input.walletObservation.pendingNonce = "0x3"; }, /nonce/],
    [input => { input.now = 4000; }, /expired/],
    [input => { input.maximumNetworkFeeWei = "50000000000000001"; }, /fee cap/],
    [input => { input.recipient.address = address("9"); }, /recipient/],
    [input => { input.quote.laborCost = "31"; }, /amount/],
    [input => { input.recipient.revision++; }, /owner payment digest/],
    [input => { input.transaction = fixture().transaction; }, /derived/],
  ];
  for (const [change, error] of cases) {
    const input = cngnFixture();
    change(input);
    assert.throws(() => authorizeSyntheticCngnPayout(input, review, [], sdk), error);
  }
});