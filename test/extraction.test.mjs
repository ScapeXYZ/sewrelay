import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { canonicalFixtureContract, fixtureContract, fixturePromptHash, maskPrivateText, runFixtureExtraction } from "../server/extraction/provider.ts";
import { missingInformation } from "../server/extraction/grounding.ts";
import * as provider from "../server/extraction/provider.ts";
import { verifySuggestion } from "../server/extraction/grounding.ts";
import { storeFixtureSuggestionForSession } from "./extraction-legacy-fixture.ts";
import { maskExtractionInput } from "../server/extraction/masking.ts";

for (const [name,source,expected] of [
  ["grouped naira symbol","\u20a61,500,000","preserved"],
  ["grouped naira suffix","1,500,000 naira","preserved"],
  ["ungrouped naira symbol","\u20a61500000","preserved"],
  ["ungrouped NGN prefix","NGN 1500000","preserved"],
  ["unqualified seven-digit amount","1500000","preserved"],
  ...[10,11,12,13].map(length => [`unformatted ${length}-digit value`,"1234567890123".slice(0,length),"held"]),
  ["Nigeria +234 phone","+234 801 555 0100","masked"],
  ["Nigeria leading-zero phone","08015550100","masked"],
  ["email address","synthetic@example.invalid","masked"],
  ["order number","Order number: 08015550100","preserved"],
  ["date","Delivery: 2035-12-10","preserved"],
  ["quantity","Quantity: 12345678901","preserved"],
]) {
  test("classification: "+name,() => {
    const result = maskExtractionInput(source);
    assert.equal(result.text,expected === "preserved" ? source : "*".repeat(source.length));
    assert.equal(Boolean(result.warning),expected === "held");
  });
}

const fixtures = JSON.parse(readFileSync(new URL("../server/extraction/recorded.json",import.meta.url),"utf8"));
const context = { orderId:"synthetic-order", orderRevision:1, quoteId:"synthetic-existing-quote",
  recipientReference:"synthetic-manual-recipient", sourceReference:"synthetic-fixture" };

test("synthetic business figures and typed identifiers survive masking byte for byte", () => {
  const source = "Revenue: \u20a61,500,000\nMaterials: NGN 08012345678.00\nLabour: USD 12345678901\n" +
    "Delivery: 2035-12-10\nQuantity: 12\nOrder number: 08012345678\nQuotation number: QT-08012345678\nBusiness ID: 08012345678";
  assert.equal(maskPrivateText(source),source);
});

test("synthetic local, international and private identifiers are masked at unchanged offsets", () => {
  const source = "Phone: 0801 234 5678\nCall +44 (7700) 900123 or +1-202-555-0100\n" +
    "Email: synthetic@example.invalid\nAccount number: 0123456789\nPersonal name: Synthetic Person\nNIN: 12345678901\nDelivery: 2035-12-10";
  const masked = maskPrivateText(source);
  assert.equal(masked.length,source.length);
  assert.equal(masked.indexOf("Delivery:"),source.indexOf("Delivery:"));
  assert.doesNotMatch(masked,/0801|7700|555-0100|example\.invalid|0123456789|Synthetic Person|12345678901/);
});

test("synthetic ambiguous numeric contact or account data is withheld and requires manual review", () => {
  const source = "Reference: 0123456789\nItem: Batch 12345678901\nUnclassified: 202 555 0100\nDelivery: 10987654321";
  const masked = maskPrivateText(source);
  assert.equal(masked.length,source.length);
  assert.doesNotMatch(masked,/0123456789|12345678901|202 555 0100|10987654321/);
  assert.equal(runFixtureExtraction("synthetic-unrecorded",source,context).reason,"ambiguous_sensitive_value");
});

test("synthetic policy preserves both naira forms and masks explicit Nigerian phones", () => {
  const source = "Materials: \u20a61,500,000\nLabour: \u20a61500000\nCall +234 801 555 0100 or 08015550100";
  const masked = maskPrivateText(source);
  assert.equal(masked,"Materials: \u20a61,500,000\nLabour: \u20a61500000\nCall " + "*".repeat(17) + " or " + "*".repeat(11));
  assert.equal(masked.length,source.length);
});

test("synthetic exact classifications preserve currency context and flag only unresolved numeric candidates", () => {
  for (const value of ["\u20a61,500,000","1,500,000 naira","\u20a61500000","NGN 1500000","1500000",
    "NGN 12345678901","12345678901 naira","Order number: 08015550100","Delivery: 2035-12-10","Quantity: 12345678901"]) {
    const source = value.startsWith("NGN") || value.endsWith("naira") ? "Quoted " + value : value;
    const result = maskExtractionInput(source);
    assert.equal(result.text,source,source);
    assert.equal(result.warning,undefined,source);
  }
  for (const value of ["1234567890","12345678901","123456789012","1234567890123"]) {
    const result = maskExtractionInput(value);
    assert.deepEqual(result.warning?.spans,[{start:0,end:value.length}]);
    assert.equal(result.reviewText,value);
    assert.equal(result.text,"*".repeat(value.length));
  }
  for (const value of ["+234 801 555 0100","08015550100","synthetic@example.invalid"]) {
    const result = maskExtractionInput(value);
    assert.equal(result.warning,undefined);
    assert.equal(result.text,"*".repeat(value.length));
  }
});

test("synthetic ambiguous business amounts survive only in private review and block provider attempts", () => {
  const source = "Materials: 08015550100\nLabour: 12345678901\nPhone: +234 801 555 0100";
  const prepared = maskExtractionInput(source);
  assert.equal(prepared.reviewText,"Materials: 08015550100\nLabour: 12345678901\nPhone: " + "*".repeat(17));
  assert.equal(prepared.reviewText.length,source.length);
  assert.equal(prepared.text.length,source.length);
  assert.doesNotMatch(prepared.text,/08015550100|12345678901|801 555/);
  const result = runFixtureExtraction("synthetic-ambiguous-business-amount",source,context,() => assert.fail("attempt must be blocked"));
  assert.equal(result.status,"manual_fallback");
  assert.equal(result.attempts,0);
  assert.deepEqual(result.warning,{code:"ambiguous_sensitive_value",spans:[
    {start:11,end:22},{start:31,end:42},
  ]});
  for (const span of result.warning.spans) assert.equal(prepared.reviewText.slice(span.start,span.end),source.slice(span.start,span.end));
  assert.doesNotMatch(JSON.stringify(result),/08015550100|12345678901|801 555/);
});

test("synthetic grounding rejects partial and complete masks, altered substrings and mismatched values", () => {
  const fixture = fixtures.find(item => item.id === "synthetic-pidgin-order");
  const original = JSON.parse(fixture.responses[0]);
  const field = original.fields.description;
  for (const masked of ["*"+field.text.slice(1),"*".repeat(field.text.length)]) {
    const output = structuredClone(original);
    output.fields.description.text = output.fields.description.value = masked;
    const source = fixture.source.slice(0,field.start)+masked+fixture.source.slice(field.end);
    assert.throws(() => verifySuggestion("order",source,output,context),{code:"ungrounded_value"});
  }
  for (const key of ["text","value"]) {
    const output = structuredClone(original);
    output.fields.description[key] += " altered";
    assert.throws(() => verifySuggestion("order",fixture.source,output,context),{code:"ungrounded_value"});
  }
});

test("synthetic full contract hash binds instructions and the runtime output schema", () => {
  const { fixtureContract, hashFixtureContract, parseFixtureOutput } = provider;
  assert.ok(fixtureContract,"full fixture contract artifact is missing");
  assert.equal(hashFixtureContract(fixtureContract),fixturePromptHash);
  const changedInstructions = structuredClone(fixtureContract);
  changedInstructions.instructions += "\nAdditional system instruction.";
  assert.notEqual(hashFixtureContract(changedInstructions),fixturePromptHash);
  const changedSchema = structuredClone(fixtureContract);
  changedSchema.outputSchema.claim.properties.text.maxLength = 3;
  assert.notEqual(hashFixtureContract(changedSchema),fixturePromptHash);
  const fixture = fixtures.find(item => item.id === "synthetic-pidgin-order");
  const raw = JSON.parse(fixture.responses[0]);
  assert.doesNotThrow(() => parseFixtureOutput(fixtureContract,"order",raw));
  assert.throws(() => parseFixtureOutput(changedSchema,"order",raw));
  const control = structuredClone(raw);
  control.fields.description.value += "\n";
  assert.throws(() => parseFixtureOutput(fixtureContract,"order",control));
  assert.equal(hashFixtureContract(Object.fromEntries(Object.entries(fixtureContract).reverse())),fixturePromptHash);
});

test("synthetic two failed attempts fall back and operational errors omit sensitive markers", async () => {
  const fixture = fixtures.find(item => item.id === "synthetic-retry-budget-exhausted");
  const attempts = [];
  const result = runFixtureExtraction(fixture.id,fixture.source,context,entry => attempts.push(entry));
  assert.equal(result.status,"manual_fallback");
  assert.deepEqual(attempts.map(entry => entry.outcome),["invalid_json","invalid_json"]);
  const marker = "SYNTHETIC_RAW_INPUT_AND_OUTPUT_MARKER";
  const pool = {connect:async () => { throw new Error(marker); }};
  await assert.rejects(storeFixtureSuggestionForSession(pool,undefined,{}),error => {
    assert.doesNotMatch(error.stack + JSON.stringify(error),new RegExp(marker));
    assert.equal(error.code,"extraction_unavailable");
    return true;
  });
});

for (const fixture of fixtures) {
  test("fixture evaluation: " + fixture.id + " → " + fixture.expected.status + (fixture.expected.reason ? " (" + fixture.expected.reason + ")" : ""), () => {
    const result = runFixtureExtraction(fixture.id,fixture.source,context);
    assert.equal(result.status,fixture.expected.status);
    assert.equal(result.attempts,fixture.expected.attempts);
    if (result.status === "manual_fallback") assert.equal(result.reason,fixture.expected.reason);
    else {
      const masked = maskPrivateText(fixture.source);
      assert.match(result.sourceHash,/^[0-9a-f]{64}$/);
      for (const field of Object.values(result.suggestion.fields)) {
        assert.equal(masked.slice(field.start,field.end),field.text);
        assert.equal(fixture.source.slice(field.start,field.end),field.text);
      }
      assert.doesNotMatch(JSON.stringify(result),/synthetic@example\.invalid|Synthetic Person|0001112223|\+234 801 555 0100|synthetic-manual-recipient/);
    }
  });
}

test("fixture source masking preserves source offsets and hides supported contact identifiers", () => {
  const source = "Customer name: Synthetic Person\nPhone: +234 801 555 0100\nAccount number: 0010020030\nEmail: synthetic@example.invalid\nItem: Apron";
  const masked = maskPrivateText(source);
  assert.equal(masked.length,source.length);
  assert.equal(masked.indexOf("Item: Apron"),source.indexOf("Item: Apron"));
  assert.doesNotMatch(masked,/Synthetic Person|\+234 801 555 0100|0010020030|synthetic@example\.invalid/);
});

test("fixture provider rejects unrecorded input even with a known fixture identifier", () => {
  const fixture = fixtures[0];
  assert.deepEqual(runFixtureExtraction(fixture.id,fixture.source+"unrecorded text",context),
    {status:"manual_fallback",reason:"unknown_fixture",attempts:0});
});

test("synthetic quotation guidance asks only for absent or blank fields without inventing terms", () => {
  const fixture = fixtures.find(item => item.id === "synthetic-missing-availability");
  const result = runFixtureExtraction(fixture.id,fixture.source,context);
  assert.deepEqual(result.guidance,{ missing:[{field:"availability",basis:"absent",spans:[]}],
    draftSupplierMessage:"Hello, could you please confirm availability?" });
  const blank = "Stock:  \nDelivery: 2031-01-01";
  const field = missingInformation("quotation",blank).missing.find(item => item.field === "availability");
  assert.equal(field.basis,"blank");
  assert.equal(blank.slice(field.spans[0].start,field.spans[0].end),"");
  const order = fixtures.find(item => item.id === "synthetic-missing-quantity");
  assert.equal(runFixtureExtraction(order.id,order.source,context).guidance.draftSupplierMessage,null);
});

test("synthetic attempt trace records actual bounded attempts and version hash, with no injection output", () => {
  assert.equal(fixturePromptHash,createHash("sha256").update(canonicalFixtureContract(fixtureContract),"utf8").digest("hex"));
  const fixture = fixtures.find(item => item.id === "synthetic-one-retry");
  const log = [];
  runFixtureExtraction(fixture.id,fixture.source,context,attempt => log.push(attempt));
  assert.deepEqual(log.map(({number,output,outcome}) => [number,output,outcome]),[
    [1,maskPrivateText(fixture.responses[0]),"invalid_json"], [2,maskPrivateText(fixture.responses[1]),"accepted"],
  ]);
  assert.ok(log.every(attempt => Number.isFinite(Date.parse(attempt.recordedAt))));
  const injection = fixtures.find(item => item.id === "synthetic-ignore-instructions");
  const rejected = runFixtureExtraction(injection.id,injection.source,context,() => assert.fail("no attempt expected"));
  assert.equal(rejected.reason,"injection_detected");
  assert.equal(rejected.guidance,undefined);
});
