import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { requireOwner } from "../foundation.ts";
import { readOwnerOrder } from "../intake.ts";
import { isOrderId } from "../intake-input.ts";
import { fixtureModel, fixturePromptHash, fixtureProvider, recordedFixture,
  runFixtureExtraction, type ValidationAttempt } from "./provider.ts";
import { maskExtractionInput, maskingVersion } from "./masking.ts";

type Database = Pick<Pool, "query">;
const publicErrors = new Set(["unauthorized","Order unavailable","Order revision changed","Current quotation revision required",
  "Fixture evidence changed","Recorded suggestion changed"]);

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

// Private server-only read. Future review UI must use the authenticated owner path and a separate manual edit.
export async function readFixtureAmbiguityForSession(db: Database, token: unknown, orderId: string, evidenceId: string) {
  try {
    const owner = await requireOwner(db,token);
    if (!isOrderId(orderId) || !isOrderId(evidenceId)) return null;
    const { rows:[evidence] } = await db.query<{fixture_id:string; source_hash:string}>(
      `SELECT e.fixture_id,e.source_hash FROM sewrelay.extraction_input_evidence e
       JOIN sewrelay.extraction_validation_runs a ON (a.owner_id,a.evidence_id)=(e.owner_id,e.id)
       WHERE e.owner_id=$1 AND e.order_id=$2 AND e.id=$3 AND e.masking_version=$4
        AND a.outcome='manual_fallback' AND a.reason='ambiguous_sensitive_value' AND a.attempts=0
        AND a.prompt_hash=$5`,[owner.id,orderId,evidenceId,maskingVersion,fixturePromptHash],
    );
    const fixture = evidence && recordedFixture(evidence.fixture_id);
    if (!fixture) return null;
    const review = maskExtractionInput(fixture.source);
    if (!review.warning || createHash("sha256").update(review.text,"utf8").digest("hex") !== evidence.source_hash) return null;
    return {text:review.reviewText,warning:review.warning};
  } catch (error) {
    throw safeExtractionError(error);
  }
}

// Only a repository fixture can be selected. This service has no route or write access to order and quote records.
export async function storeFixtureSuggestionForSession(pool: Pool, token: unknown, request: {
  orderId:string; expectedRevision:number; fixtureId:string; quoteId?:string; expectedQuoteRevision?:number;
}) {
  const db = await pool.connect().catch(() => { throw safeExtractionError(undefined); });
  let discarded = false;
  try {
    await db.query("BEGIN");
    const owner = await requireOwner(db,token);
    if (!isOrderId(request.orderId)) throw new Error("Order unavailable");
    const scope = [owner.id,request.orderId];
    const { rows: [locked] } = await db.query("SELECT sewrelay.lock_sourcing_order($1,$2) AS locked",scope);
    if (!locked?.locked) throw new Error("Order unavailable");
    const record = await readOwnerOrder(db,owner.id,request.orderId);
    if (!record || record.order.revision !== request.expectedRevision) throw new Error("Order revision changed");
    const fixture = recordedFixture(request.fixtureId);
    if (!fixture) {
      await db.query("COMMIT");
      return { status:"manual_fallback" as const,reason:"unknown_fixture" as const,attempts:0 };
    }
    let quote;
    if (fixture.kind === "quotation") {
      quote = record.quotes.find(item => item.id === request.quoteId && item.revision === request.expectedQuoteRevision &&
        item.order_revision === record.order.revision);
      if (!quote) throw new Error("Current quotation revision required");
    }
    const key = [...scope,record.order.revision,quote?.id ?? null,quote?.revision ?? null,request.fixtureId];
    const {text:masked,warning} = maskExtractionInput(fixture.source);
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
      await db.query("COMMIT");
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
    const saveRun = (id: string | null, reason: string | null, guidance: unknown = null) => db.query(
      `INSERT INTO sewrelay.extraction_validation_runs(owner_id,evidence_id,suggestion_id,provider,model,prompt_hash,outcome,reason,attempts,attempt_log,guidance)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [owner.id,evidenceId,id,fixtureProvider,fixtureModel,fixturePromptHash,result.status,reason,result.attempts,JSON.stringify(log),guidance],
    );
    if (result.status === "manual_fallback") {
      await saveRun(null,result.reason,"guidance" in result ? result.guidance : null);
      await db.query("COMMIT");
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
    await db.query("COMMIT");
    return { ...result,id,evidenceId };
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
    // A failed rollback already discarded the connection.
    if (!discarded) db.release();
  }
}
