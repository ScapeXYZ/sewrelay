import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { requireOwner } from "../foundation.ts";
import { isOrderId } from "../intake-input.ts";
import { fixtureModel, fixturePromptHash, fixtureProvider, maskPrivateText, maskingVersion, recordedFixture,
  runFixtureExtraction, type ValidationAttempt } from "./provider.ts";
import { extractionTransaction } from "./transaction.ts";

// Standalone recorded order fixtures have no stored quotation source or quotation decision binding.
export async function runOrderExtractionFixtureForSession(pool:Pool, token:unknown, request:{
  orderId:string; expectedRevision:number; fixtureId:string;
}) {
  return extractionTransaction(pool,async db => {
    const owner = await requireOwner(db,token);
    if (!isOrderId(request.orderId)) throw new Error("Order unavailable");
    const scope = [owner.id,request.orderId];
    const {rows:[locked]} = await db.query("SELECT sewrelay.lock_sourcing_order($1,$2) AS locked",scope);
    if (!locked?.locked) throw new Error("Order unavailable");
    const {rows:[order]} = await db.query<{revision:number}>(
      "SELECT revision FROM sewrelay.orders WHERE (owner_id,id)=($1,$2)",scope,
    );
    if (!order || order.revision!==request.expectedRevision) throw new Error("Order revision changed");
    const fixture = recordedFixture(request.fixtureId);
    if (fixture?.kind!=="order") return {status:"manual_fallback",reason:"unknown_fixture",attempts:0} as const;
    const source = maskPrivateText(fixture.source);
    const sourceHash = createHash("sha256").update(source,"utf8").digest("hex");
    const key = [...scope,order.revision,fixture.id];
    const {rows:[existing]} = await db.query<{id:string;source_hash:string}>(
      `SELECT id,source_hash FROM sewrelay.extraction_input_evidence
        WHERE (owner_id,order_id,order_revision,fixture_id,masking_version)=($1,$2,$3,$4,$5) AND quote_id IS NULL`,
      [...key,maskingVersion],
    );
    if (existing && existing.source_hash!==sourceHash) throw new Error("Fixture evidence changed");
    const evidenceId = existing?.id ?? (await db.query<{id:string}>(
      `INSERT INTO sewrelay.extraction_input_evidence(owner_id,order_id,order_revision,fixture_id,masking_version,masked_source,source_hash)
       VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[...key,maskingVersion,source,sourceHash],
    )).rows[0]!.id;
    const {rows:[previous]} = await db.query(
      `SELECT a.outcome,a.attempts,a.reason,a.guidance,s.id,s.suggestion FROM sewrelay.extraction_validation_runs a
        LEFT JOIN sewrelay.extraction_suggestions s ON (s.owner_id,s.id)=(a.owner_id,a.suggestion_id)
        WHERE (a.owner_id,a.evidence_id,a.prompt_hash)=($1,$2,$3)`,[owner.id,evidenceId,fixturePromptHash],
    );
    if (previous) return previous.outcome==="suggested"
      ? {status:"suggested",evidenceId,id:previous.id,attempts:previous.attempts,suggestion:previous.suggestion,sourceHash}
      : {status:"manual_fallback",evidenceId,attempts:previous.attempts,reason:previous.reason,
        ...(previous.guidance ? {guidance:previous.guidance} : {})};

    const log:ValidationAttempt[] = [];
    const result = runFixtureExtraction(fixture.id,fixture.source,{
      orderId:request.orderId,orderRevision:order.revision,quoteId:null,recipientReference:null,sourceReference:evidenceId,
    },attempt => log.push(attempt));
    let id:string|null = null;
    if (result.status==="suggested") {
      const {rows:[saved]} = await db.query<{id:string}>(
        `INSERT INTO sewrelay.extraction_suggestions(owner_id,order_id,order_revision,fixture_id,kind,source_hash,attempts,suggestion)
         VALUES($1,$2,$3,$4,'order',$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`,
        [...key,sourceHash,result.attempts,result.suggestion],
      );
      id = saved?.id ?? (await db.query<{id:string}>(
        `SELECT id FROM sewrelay.extraction_suggestions WHERE (owner_id,order_id,order_revision,fixture_id,source_hash,suggestion)
         =($1,$2,$3,$4,$5,$6::jsonb) AND quote_id IS NULL`,[...key,sourceHash,result.suggestion],
      )).rows[0]?.id ?? null;
      if (!id) throw new Error("Recorded suggestion changed");
    }
    await db.query(
      `INSERT INTO sewrelay.extraction_validation_runs(owner_id,evidence_id,suggestion_id,provider,model,prompt_hash,
        outcome,reason,attempts,attempt_log,guidance) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [owner.id,evidenceId,id,fixtureProvider,fixtureModel,fixturePromptHash,result.status,
       result.status==="manual_fallback" ? result.reason : null,result.attempts,JSON.stringify(log),"guidance" in result ? result.guidance : null],
    );
    if (result.status==="suggested") return {...result,id,evidenceId};
    // Unresolved source offsets remain private to preflight and do not become an order fact.
    const {status,reason,attempts} = result;
    return {status,reason,attempts,evidenceId,...("guidance" in result && result.guidance ? {guidance:result.guidance} : {})};
  });
}
