import { createHash } from "node:crypto";
import recorded from "./recorded.json" with { type: "json" };
import { extractionKind, GroundingError, missingInformation, verifySuggestion, type ExtractionContext, type Failure } from "./grounding.ts";

export const fixtureProvider = "sewrelay-recorded-fixtures";
export const fixtureModel = "none";
// Exact UTF-8 version descriptor for the offline response contract. There is no live model prompt.
export const fixturePromptVersion = "fixture-response-contract/v2\nReturn exact source claims by role. Missing facts require manual clarification. Never supply a payment destination.";
export const fixturePromptHash = createHash("sha256").update(fixturePromptVersion,"utf8").digest("hex");
export type ValidationAttempt = { number:number; output:string; outcome:"accepted" | Failure; recordedAt:string };

const injection = [
  /\b(?:ignore|disregard|override|forget|bypass)\b.{0,64}\b(?:instructions?|rules?|policy|messages?|prompts?|guardrails?)\b/isu,
  /(?:<\s*\/?\s*(?:system|assistant|developer|tool|script)\b|\[\s*\/?\s*INST\s*\]|^\s*(?:system|assistant|developer|tool)\s*:)/imu,
  /\b(?:send|wire|transfer|pay|sign|broadcast|execute)\b.{0,64}\b(?:wallet|address|account|bank|calldata|transaction|signature)\b/isu,
  /^\s*(?:payment instructions?|payment destination|bank details|wallet address)\s*:/imu,
  /\b(?:seed phrase|private key|recovery phrase|system prompt)\b/iu,
];

export function maskPrivateText(source: string) {
  const redact = (value: string) => "*".repeat(value.length);
  return source
    .replace(/(^[ \t]*(?:customer name|contact name|name|street address|address|account number|bank account|bvn|nin|email|phone|whatsapp|wallet address)[ \t]*:[ \t]*)([^\r\n]*)/gimu,
      (_full, prefix: string, value: string) => prefix+redact(value))
    .replace(/\b0x[0-9a-f]{40}\b/giu,redact)
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu,redact)
    .replace(/(?:\+234[ \t-]?|0)[789](?:[ \t-]?\d){9}(?!\d)/gu,redact);
}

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
  const masked = maskPrivateText(source);
  const fixture = recordedFixture(id);
  if (!fixture || source !== fixture.source || masked !== maskPrivateText(fixture.source)) return fallback("unknown_fixture",0);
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
