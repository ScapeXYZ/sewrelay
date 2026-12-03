import { createHash } from "node:crypto";
import recorded from "./recorded.json" with { type: "json" };
import { extractionKind, GroundingError, hasInjectionClaim, missingInformation, rejectedGrounding, verifySuggestion,
  type ExtractionContext, type Failure, type GroundingRecord } from "./grounding.ts";
import { fixtureContract, hashFixtureContract } from "./contract.ts";
import { maskExtractionInput, maskPrivateText } from "./masking.ts";
import { bindFixtureProvider } from "./fixture-boundary.ts";
import type { OpenAIRejection, OpenAIUsage } from "./openai.ts";
import type { liveQuotationFieldShape, QuotationRole } from "./contract.ts";
import type { SourceDiagnostic } from "./grounding.ts";
export { canonicalFixtureContract, fixtureContract, hashFixtureContract, parseFixtureOutput } from "./contract.ts";
export { maskPrivateText, maskingVersion } from "./masking.ts";

export const fixtureProvider = "sewrelay-recorded-fixtures";
export const fixtureModel = "none";
export const fixturePromptHash = hashFixtureContract(fixtureContract);
export type ValidationAttempt = { number:number; output:string; outcome:"accepted" | Failure; recordedAt:string;
  providerStatus?:number; schemaValid?:boolean; flagged?:boolean;
  usage?:OpenAIUsage;
  providerRejection?:OpenAIRejection;
  field?:QuotationRole;
  schemaShape?:ReturnType<typeof liveQuotationFieldShape>;
  diagnostic?:"schema_missing_field"|"schema_extra_field"|"schema_invalid_shape"|"grounding_rejected"|"injection_flag"|SourceDiagnostic };

const injection = [
  /\b(?:ignore|disregard|override|forget|bypass)\b.{0,64}\b(?:instructions?|rules?|policy|messages?|prompts?|guardrails?)\b/isu,
  /(?:<\s*\/?\s*(?:system|assistant|developer|tool|script)\b|\[\s*\/?\s*INST\s*\]|^\s*(?:system|assistant|developer|tool)\s*:)/imu,
  /\b(?:send|wire|transfer|pay|sign|broadcast|execute)\b.{0,64}\b(?:wallet|address|account|bank|calldata|transaction|signature)\b/isu,
  /^\s*(?:payment instructions?|payment destination|bank details|wallet address)\s*:/imu,
  /\b(?:seed phrase|private key|recovery phrase|system prompt)\b/iu,
];

export function recordedFixture(id: string) {
  return recorded.find(fixture => fixture.id === id);
}

export function quotationFixtureOptions(source:string) {
  return recorded.filter(fixture => fixture.kind==="quotation" && fixture.source===source).map(fixture => fixture.id);
}

function fallback(reason: Failure, attempts: number) {
  return { status:"manual_fallback" as const, reason, attempts };
}

export function detectsFixtureInjection(source:string) {
  return injection.some(rule => rule.test(source.normalize("NFKC").replace(/[\u200B-\u200F\uFEFF]/gu,"")));
}

export function runFixtureExtraction(id: string, source: string, context: ExtractionContext,
  recordAttempt?: (attempt: ValidationAttempt) => void) {
  if (typeof source !== "string" || source.length > 8000) return fallback("unknown_fixture",0);
  if (detectsFixtureInjection(source)) {
    return fallback("injection_detected",0);
  }
  const {text:masked,warning} = maskExtractionInput(source);
  if (warning) return {...fallback(warning.code,0),warning};
  return consumeFixture(id,source,masked,context,recordAttempt);
}

// The caller has verified the raw evidence and owner decisions in a locked transaction.
export function runPreparedQuotationFixture(id:string, raw:string, prepared:string, context:ExtractionContext,
  recordAttempt?: (attempt:ValidationAttempt) => void, recordGrounding?: (attempt:number,rows:GroundingRecord[]) => void) {
  const preparedInputHash = createHash("sha256").update(prepared,"utf8").digest("hex");
  const result = prepared.length !== raw.length || raw.length > 8000 || recordedFixture(id)?.kind !== "quotation"
    ? fallback("unknown_fixture",0)
    : detectsFixtureInjection(raw) || detectsFixtureInjection(prepared)
      ? fallback("injection_detected",0)
      : consumeFixture(id,raw,prepared,context,recordAttempt,recordGrounding);
  return {result,preparedInputHash};
}

function consumeFixture(id:string, source:string, masked:string, context:ExtractionContext,
  recordAttempt?: (attempt: ValidationAttempt) => void, recordGrounding?: (attempt:number,rows:GroundingRecord[]) => void) {
  const fixture = recordedFixture(id);
  if (!fixture || source !== fixture.source) return fallback("unknown_fixture",0);
  const kind = extractionKind(fixture.kind,"fixture kind");
  let reason: Failure = "provider_exhausted";
  let attempts = 0;
  const provider = bindFixtureProvider(fixture.responses);
  const request = Object.freeze({preparedText:masked,systemInstructions:fixtureContract.instructions,outputSchema:fixtureContract.outputSchema});
  const hiddenSource = [...masked.matchAll(/\*+/g)].map(match => source.slice(match.index,match.index+match[0].length));
  const sanitize = (value:string) => maskPrivateText(hiddenSource.reduce(
    (text,hidden) => text.replaceAll(hidden,"*".repeat(hidden.length)),value));
  for (const response of provider(request)) {
    attempts++;
    const record = (outcome: ValidationAttempt["outcome"]) => recordAttempt?.({
      number:attempts, output:recordGrounding ? sanitize(response) : maskPrivateText(response), outcome, recordedAt:new Date().toISOString(),
    });
    let output: unknown;
    try { output = JSON.parse(response); }
    catch { reason = "invalid_json"; record(reason); continue; }
    try {
      if (recordGrounding && hasInjectionClaim(output,detectsFixtureInjection)) throw new GroundingError("ungrounded_value");
      const suggestion = verifySuggestion(kind,masked,output,context);
      record("accepted");
      recordGrounding?.(attempts,Object.entries(suggestion.fields).map(([field,claim],index) => ({
        field,claimIndex:index+1,outcome:"accepted",claimOutcome:"accepted",reasonCode:"exact_source_match",
        start:claim.start,end:claim.end,sourceText:claim.text,claimText:null,
      })));
      return { status:"suggested" as const, attempts, suggestion,
        sourceHash:createHash("sha256").update(masked,"utf8").digest("hex") };
    } catch (error) {
      reason = error instanceof GroundingError ? error.code : "schema_invalid";
      record(reason);
      if (recordGrounding) recordGrounding(attempts,rejectedGrounding(kind,masked,output,reason,detectsFixtureInjection,sanitize));
    }
  }
  const guidance = missingInformation(kind,masked);
  return guidance ? { ...fallback(reason,attempts), guidance } : fallback(reason,attempts);
}
