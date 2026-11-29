import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { fixturePromptHash, fixturePromptVersion, maskPrivateText, runFixtureExtraction } from "../server/extraction/provider.ts";
import { missingInformation } from "../server/extraction/grounding.ts";

const fixtures = JSON.parse(readFileSync(new URL("../server/extraction/recorded.json",import.meta.url),"utf8"));
const context = { orderId:"synthetic-order", orderRevision:1, quoteId:"synthetic-existing-quote",
  recipientReference:"synthetic-manual-recipient", sourceReference:"synthetic-fixture" };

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
  assert.equal(fixturePromptHash,createHash("sha256").update(fixturePromptVersion,"utf8").digest("hex"));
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
