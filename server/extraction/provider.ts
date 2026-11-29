import { createHash } from "node:crypto";
import recorded from "./recorded.json" with { type: "json" };
import { extractionKind, GroundingError, missingInformation, rejectedGrounding, verifySuggestion,
  type ExtractionContext, type Failure, type GroundingRecord } from "./grounding.ts";
import { fixtureContract, hashFixtureContract } from "./contract.ts";
import { maskExtractionInput, maskPrivateText } from "./masking.ts";
export { canonicalFixtureContract, fixtureContract, hashFixtureContract, parseFixtureOutput } from "./contract.ts";
export { maskPrivateText, maskingVersion } from "./masking.ts";

export const fixtureProvider = "sewrelay-recorded-fixtures";
export const fixtureModel = "none";
export const fixturePromptHash = hashFixtureContract(fixtureContract);
export type ValidationAttempt = { number:number; output:string; outcome:"accepted" | Failure; recordedAt:string };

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
  for (const response of fixture.responses.slice(0,2)) {
    attempts++;
    const record = (outcome: ValidationAttempt["outcome"]) => recordAttempt?.({
      number:attempts, output:maskPrivateText(response), outcome, recordedAt:new Date().toISOString(),
    });
    let output: unknown;
    try { output = JSON.parse(response); }
    catch { reason = "invalid_json"; record(reason); continue; }
    try {
      const suggestion = verifySuggestion(kind,masked,output,context);
      record("accepted");
      recordGrounding?.(attempts,Object.entries(suggestion.fields).map(([field,claim]) => ({
        field,outcome:"accepted",start:claim.start,end:claim.end,sourceText:claim.text,
      })));
      return { status:"suggested" as const, attempts, suggestion,
        sourceHash:createHash("sha256").update(masked,"utf8").digest("hex") };
    } catch (error) {
      reason = error instanceof GroundingError ? error.code : "schema_invalid";
      record(reason);
      if (recordGrounding) recordGrounding(attempts,rejectedGrounding(kind,masked,output));
    }
  }
  const guidance = missingInformation(kind,masked);
  return guidance ? { ...fallback(reason,attempts), guidance } : fallback(reason,attempts);
}
