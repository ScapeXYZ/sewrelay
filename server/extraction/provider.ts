import { createHash } from "node:crypto";
import recorded from "./recorded.json" with { type: "json" };
import { extractionKind, GroundingError, missingInformation, verifySuggestion, type ExtractionContext, type Failure } from "./grounding.ts";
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

export function runFixtureExtraction(id: string, source: string, context: ExtractionContext,
  recordAttempt?: (attempt: ValidationAttempt) => void) {
  if (typeof source !== "string" || source.length > 8000) return fallback("unknown_fixture",0);
  if (injection.some(rule => rule.test(source.normalize("NFKC").replace(/[\u200B-\u200F\uFEFF]/gu,"")))) {
    return fallback("injection_detected",0);
  }
  const {text:masked,ambiguous} = maskExtractionInput(source);
  if (ambiguous) return fallback("ambiguous_sensitive_value",0);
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
      return { status:"suggested" as const, attempts, suggestion,
        sourceHash:createHash("sha256").update(masked,"utf8").digest("hex") };
    } catch (error) {
      reason = error instanceof GroundingError ? error.code : "schema_invalid";
      record(reason);
    }
  }
  const guidance = missingInformation(kind,masked);
  return guidance ? { ...fallback(reason,attempts), guidance } : fallback(reason,attempts);
}
