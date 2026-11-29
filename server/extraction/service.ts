import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { requireOwner } from "../foundation.ts";
import { readOwnerOrder } from "../intake.ts";
import { isOrderId } from "../intake-input.ts";
import { fixtureModel, fixturePromptHash, fixtureProvider, recordedFixture,
  runFixtureExtraction, type ValidationAttempt } from "./provider.ts";
import { maskExtractionInput, maskingVersion, type PrivateSpan } from "./masking.ts";

type Database = Pick<Pool, "query">;
const publicErrors = new Set(["unauthorized","Order unavailable","Order revision changed","Current quotation revision required",
  "Fixture evidence changed","Recorded suggestion changed","Review unavailable","Review revision changed",
  "Invalid owner decision","Owner decision conflict"]);

function safeExtractionError(error: unknown) {
  if (error instanceof Error && publicErrors.has(error.message)) return new Error(error.message);
  return Object.assign(new Error("Extraction unavailable"),{code:"extraction_unavailable"});
}

export async function listFixtureSuggestionsForSession(db: Database, token: unknown, orderId: string) {
  const owner = await requireOwner(db,token);
  if (!isOrderId(orderId)) return [];
  const { rows } = await db.query(
    `SELECT s.id,s.order_revision,s.quote_id,s.quote_revision,s.kind,s.fixture_id,s.source_hash,s.attempts,s.suggestion,s.recorded_at,a.evidence_id
       FROM sewrelay.extraction_suggestions s
       LEFT JOIN LATERAL (
         SELECT evidence_id FROM sewrelay.extraction_validation_runs
          WHERE (owner_id,suggestion_id)=(s.owner_id,s.id) ORDER BY recorded_at DESC,evidence_id LIMIT 1
       ) a ON true
      WHERE s.owner_id=$1 AND s.order_id=$2 ORDER BY s.recorded_at,s.id`,
    [owner.id,orderId],
  );
  return rows;
}

export async function listFixtureValidationForSession(db: Database, token: unknown, orderId: string) {
  const owner = await requireOwner(db,token);
  if (!isOrderId(orderId)) return [];
  const { rows } = await db.query(
    `SELECT e.fixture_id,e.order_revision,e.quote_id,e.quote_revision,e.masked_source,e.source_hash,e.masking_version,e.recorded_at AS captured_at,
            a.evidence_id,a.suggestion_id,a.provider,a.model,a.prompt_hash,a.outcome,a.reason,a.attempts,a.attempt_log,a.guidance,a.recorded_at
       FROM sewrelay.extraction_input_evidence e JOIN sewrelay.extraction_validation_runs a
         ON (a.owner_id,a.evidence_id)=(e.owner_id,e.id)
      WHERE e.owner_id=$1 AND e.order_id=$2 ORDER BY a.recorded_at,e.id`, [owner.id,orderId],
  );
  return rows;
}

type Choice = "keep_business" | "mask_private";
type ReviewedSpan = PrivateSpan & {choice:Choice | null; recordedAt:Date | null};

async function loadReview(db: Database, ownerId:string, orderId:string, evidenceId:string) {
  if (!isOrderId(orderId) || !isOrderId(evidenceId)) return null;
  const { rows:[evidence] } = await db.query<{
    fixture_id:string; source_hash:string; masking_version:string; masked_source:string; current:boolean;
  }>(
    `SELECT e.fixture_id,e.source_hash,e.masking_version,e.masked_source,
            (e.order_revision=o.revision AND (e.quote_id IS NULL OR
              (e.quote_revision=q.revision AND e.order_revision=q.order_revision))) AS current
       FROM sewrelay.extraction_input_evidence e JOIN sewrelay.orders o ON (o.owner_id,o.id)=(e.owner_id,e.order_id)
       LEFT JOIN LATERAL (
         SELECT revision,order_revision FROM sewrelay.quote_revisions
          WHERE (owner_id,id,order_id)=(e.owner_id,e.quote_id,e.order_id) ORDER BY revision DESC LIMIT 1
       ) q ON true
      WHERE e.owner_id=$1 AND e.order_id=$2 AND e.id=$3
        AND EXISTS (SELECT 1 FROM sewrelay.extraction_validation_runs a
          WHERE (a.owner_id,a.evidence_id)=(e.owner_id,e.id) AND a.prompt_hash=$4
            AND a.reason IS DISTINCT FROM 'injection_detected')`,[ownerId,orderId,evidenceId,fixturePromptHash],
  );
  if (!evidence) return null;
  const { rows:spans } = await db.query<ReviewedSpan>(
    `SELECT p.span_start AS start,p.span_end AS end,p.span_kind AS kind,p.span_value AS value,d.choice,d.recorded_at AS "recordedAt"
       FROM sewrelay.extraction_private_spans p LEFT JOIN sewrelay.extraction_owner_decisions d
         USING (owner_id,evidence_id,span_start,span_end,source_hash,masking_version)
      WHERE p.owner_id=$1 AND p.evidence_id=$2 ORDER BY p.span_start,p.span_end`,[ownerId,evidenceId],
  );
  let offset = 0;
  for (const {start,end,value} of spans) {
    if (start<offset || value.length!==end-start || evidence.masked_source.slice(start,end)!=="*".repeat(end-start)) {
      throw new Error("Fixture evidence changed");
    }
    offset = end;
  }
  if (createHash("sha256").update(evidence.masked_source,"utf8").digest("hex") !== evidence.source_hash) {
    throw new Error("Fixture evidence changed");
  }
  return {...evidence,spans};
}

function restoreSpans(masked:string, spans:readonly PrivateSpan[]) {
  let text = masked;
  for (const {start,end,value} of spans) text = text.slice(0,start)+value+text.slice(end);
  return text;
}

// Private owner read, never a public evidence, operational log or provider payload.
export async function readFixtureAmbiguityForSession(db: Database, token: unknown, orderId: string, evidenceId: string) {
  try {
    const owner = await requireOwner(db,token);
    const evidence = await loadReview(db,owner.id,orderId,evidenceId);
    if (!evidence) return null;
    if (evidence.masking_version === "sewrelay-mask/v2") {
      const fixture = recordedFixture(evidence.fixture_id);
      const legacy = fixture && maskExtractionInput(fixture.source,"sewrelay-mask/v2");
      return legacy?.warning && legacy.text === evidence.masked_source ? {text:legacy.reviewText,warning:legacy.warning} : null;
    }
    if (!evidence.spans.length) return null;
    const ambiguous = evidence.spans.filter(span => span.kind === "ambiguous");
    const unresolved = ambiguous.filter(span => span.choice === null).map(({start,end}) => ({start,end}));
    return {text:restoreSpans(evidence.masked_source,ambiguous.filter(span => span.choice !== "mask_private")),
      warning:unresolved.length ? {code:"ambiguous_sensitive_value" as const,spans:unresolved} : undefined,
      sourceHash:evidence.source_hash,maskingVersion:evidence.masking_version,spans:evidence.spans};
  } catch (error) {
    throw safeExtractionError(error);
  }
}

async function extractionTransaction<T>(pool:Pool, operation:(db:PoolClient) => Promise<T>) {
  const db = await pool.connect().catch(() => { throw safeExtractionError(undefined); });
  let discarded = false;
  try {
    await db.query("BEGIN");
    const result = await operation(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await db.query("ROLLBACK");
    } catch {
      discarded = true;
      db.release(true);
      throw safeExtractionError(undefined);
    }
    throw safeExtractionError(error);
  } finally {
    if (!discarded) db.release();
  }
}

type Decision = {
  orderId:string; evidenceId:string; sourceHash:string; maskingVersion:string;
  start:number; end:number; value:string; choice:Choice;
};
export async function recordFixtureAmbiguityDecisionForSession(pool:Pool, token:unknown, request:Decision) {
  return extractionTransaction(pool,async db => {
    const owner = await requireOwner(db,token);
    if (!request || !isOrderId(request.orderId) || !isOrderId(request.evidenceId) ||
        (request.choice !== "keep_business" && request.choice !== "mask_private")) throw new Error("Invalid owner decision");
    const {rows:[locked]} = await db.query("SELECT sewrelay.lock_sourcing_order($1,$2) AS locked",[owner.id,request.orderId]);
    if (!locked?.locked) throw new Error("Review unavailable");
    const evidence = await loadReview(db,owner.id,request.orderId,request.evidenceId);
    if (!evidence) throw new Error("Review unavailable");
    if (!evidence.current) throw new Error("Review revision changed");
    const span = evidence.spans.find(item => item.start === request.start && item.end === request.end);
    if (!span || span.value !== request.value || evidence.source_hash !== request.sourceHash ||
        evidence.masking_version !== request.maskingVersion) throw new Error("Invalid owner decision");
    if (span.choice !== null && span.choice !== request.choice) throw new Error("Owner decision conflict");
    if (span.recordedAt) return {choice:span.choice,recordedAt:span.recordedAt};
    const {rows:[saved]} = await db.query<{choice:Choice; recordedAt:Date}>(
      `INSERT INTO sewrelay.extraction_owner_decisions(owner_id,evidence_id,source_hash,masking_version,span_start,span_end,choice)
       VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING choice,recorded_at AS "recordedAt"`,
      [owner.id,request.evidenceId,evidence.source_hash,evidence.masking_version,span.start,span.end,request.choice],
    );
    return saved!;
  });
}

export async function prepareFixtureInputForSession(pool:Pool, token:unknown, orderId:string, evidenceId:string) {
  return extractionTransaction(pool,async db => {
    const owner = await requireOwner(db,token);
    if (!isOrderId(orderId) || !isOrderId(evidenceId)) throw new Error("Review unavailable");
    const {rows:[locked]} = await db.query("SELECT sewrelay.lock_sourcing_order($1,$2) AS locked",[owner.id,orderId]);
    if (!locked?.locked) throw new Error("Review unavailable");
    const evidence = await loadReview(db,owner.id,orderId,evidenceId);
    if (!evidence?.spans.length) throw new Error("Review unavailable");
    if (!evidence.current) throw new Error("Review revision changed");
    const remaining = evidence.spans.filter(span => span.kind === "ambiguous" && span.choice === null).length;
    if (remaining) return {status:"held" as const,remaining};
    return {status:"ready" as const,text:restoreSpans(evidence.masked_source,evidence.spans.filter(span => span.choice === "keep_business"))};
  });
}

// Only a repository fixture can be selected. This service has no route or write access to order and quote records.
export async function storeFixtureSuggestionForSession(pool: Pool, token: unknown, request: {
  orderId:string; expectedRevision:number; fixtureId:string; quoteId?:string; expectedQuoteRevision?:number;
}) {
  return extractionTransaction(pool,async db => {
    const owner = await requireOwner(db,token);
    if (!isOrderId(request.orderId)) throw new Error("Order unavailable");
    const scope = [owner.id,request.orderId];
    const { rows: [locked] } = await db.query("SELECT sewrelay.lock_sourcing_order($1,$2) AS locked",scope);
    if (!locked?.locked) throw new Error("Order unavailable");
    const record = await readOwnerOrder(db,owner.id,request.orderId);
    if (!record || record.order.revision !== request.expectedRevision) throw new Error("Order revision changed");
    const fixture = recordedFixture(request.fixtureId);
    if (!fixture) {
      return { status:"manual_fallback" as const,reason:"unknown_fixture" as const,attempts:0 };
    }
    let quote;
    if (fixture.kind === "quotation") {
      quote = record.quotes.find(item => item.id === request.quoteId && item.revision === request.expectedQuoteRevision &&
        item.order_revision === record.order.revision);
      if (!quote) throw new Error("Current quotation revision required");
    }
    const key = [...scope,record.order.revision,quote?.id ?? null,quote?.revision ?? null,request.fixtureId];
    const {text:masked,warning,privateSpans} = maskExtractionInput(fixture.source);
    const sourceHash = createHash("sha256").update(masked,"utf8").digest("hex");
    const { rows: [insertedEvidence] } = await db.query<{ id:string }>(
      `INSERT INTO sewrelay.extraction_input_evidence(owner_id,order_id,order_revision,quote_id,quote_revision,fixture_id,masked_source,source_hash,masking_version)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING id`, [...key,masked,sourceHash,maskingVersion],
    );
    const evidenceId = insertedEvidence?.id ?? (await db.query<{ id:string }>(
      `SELECT id FROM sewrelay.extraction_input_evidence WHERE owner_id=$1 AND order_id=$2 AND order_revision=$3
       AND quote_id IS NOT DISTINCT FROM $4 AND quote_revision IS NOT DISTINCT FROM $5 AND fixture_id=$6 AND source_hash=$7 AND masking_version=$8`,
      [...key,sourceHash,maskingVersion],
    )).rows[0]?.id;
    if (!evidenceId) throw new Error("Fixture evidence changed");
    const { rows:[previous] } = await db.query(
      `SELECT a.outcome,a.reason,a.attempts,a.guidance,a.suggestion_id,s.suggestion FROM sewrelay.extraction_validation_runs a
       LEFT JOIN sewrelay.extraction_suggestions s ON (s.owner_id,s.id)=(a.owner_id,a.suggestion_id)
       WHERE a.owner_id=$1 AND a.evidence_id=$2 AND a.prompt_hash=$3`,[owner.id,evidenceId,fixturePromptHash],
    );
    if (previous) {
      return previous.outcome === "suggested"
        ? { status:"suggested",attempts:previous.attempts,suggestion:previous.suggestion,sourceHash,id:previous.suggestion_id,evidenceId }
        : { status:"manual_fallback",reason:previous.reason,attempts:previous.attempts,evidenceId,
          ...(previous.reason === warning?.code && warning ? { warning } : {}),
          ...(previous.guidance ? { guidance:previous.guidance } : {}) };
    }
    const log: ValidationAttempt[] = [];
    const result = runFixtureExtraction(request.fixtureId,fixture.source,{
      orderId:request.orderId, orderRevision:record.order.revision, sourceReference:request.fixtureId,
      quoteId:quote?.id ?? null, recipientReference:quote?.recipient_reference ?? null,
    },attempt => log.push(attempt));
    if (result.status !== "manual_fallback" || result.reason !== "injection_detected") {
      for (const span of privateSpans) {
        await db.query(
          `INSERT INTO sewrelay.extraction_private_spans(owner_id,evidence_id,source_hash,masking_version,span_start,span_end,span_kind,span_value)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
          [owner.id,evidenceId,sourceHash,maskingVersion,span.start,span.end,span.kind,span.value],
        );
      }
    }
    const saveRun = (id: string | null, reason: string | null, guidance: unknown = null) => db.query(
      `INSERT INTO sewrelay.extraction_validation_runs(owner_id,evidence_id,suggestion_id,provider,model,prompt_hash,outcome,reason,attempts,attempt_log,guidance)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [owner.id,evidenceId,id,fixtureProvider,fixtureModel,fixturePromptHash,result.status,reason,result.attempts,JSON.stringify(log),guidance],
    );
    if (result.status === "manual_fallback") {
      await saveRun(null,result.reason,"guidance" in result ? result.guidance : null);
      return { ...result,evidenceId };
    }
    const { rows: [inserted] } = await db.query<{ id:string }>(
      "INSERT INTO sewrelay.extraction_suggestions(owner_id,order_id,order_revision,quote_id,quote_revision,fixture_id,kind,source_hash,attempts,suggestion) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id",
      [...key,result.suggestion.kind,result.sourceHash,result.attempts,result.suggestion],
    );
    const id = inserted?.id ?? (await db.query<{ id:string }>(
      `SELECT id FROM sewrelay.extraction_suggestions WHERE owner_id=$1 AND order_id=$2 AND order_revision=$3
        AND quote_id IS NOT DISTINCT FROM $4 AND quote_revision IS NOT DISTINCT FROM $5 AND fixture_id=$6
        AND source_hash=$7 AND suggestion=$8::jsonb`,[...key,sourceHash,result.suggestion],
    )).rows[0]?.id;
    if (!id) throw new Error("Recorded suggestion changed");
    await saveRun(id,null);
    return { ...result,id,evidenceId };
  });
}
