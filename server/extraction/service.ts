import type { Pool } from "pg";
import { requireOwner } from "../foundation.ts";
import { readOwnerOrder } from "../intake.ts";
import { isOrderId } from "../intake-input.ts";
import { recordedFixture, runFixtureExtraction } from "./provider.ts";

type Database = Pick<Pool, "query">;

export async function listFixtureSuggestionsForSession(db: Database, token: unknown, orderId: string) {
  const owner = await requireOwner(db,token);
  if (!isOrderId(orderId)) return [];
  const { rows } = await db.query(
    "SELECT id,order_revision,quote_id,quote_revision,kind,fixture_id,source_hash,attempts,suggestion,recorded_at FROM sewrelay.extraction_suggestions WHERE owner_id=$1 AND order_id=$2 ORDER BY recorded_at,id",
    [owner.id,orderId],
  );
  return rows;
}

// Only a repository fixture can be selected. This service has no route or write access to order and quote records.
export async function storeFixtureSuggestionForSession(pool: Pool, token: unknown, request: {
  orderId:string; expectedRevision:number; fixtureId:string; quoteId?:string; expectedQuoteRevision?:number;
}) {
  const db = await pool.connect();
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
    let quote;
    if (fixture?.kind === "quotation") {
      quote = record.quotes.find(item => item.id === request.quoteId && item.revision === request.expectedQuoteRevision &&
        item.order_revision === record.order.revision);
      if (!quote) throw new Error("Current quotation revision required");
    }
    const result = runFixtureExtraction(request.fixtureId,fixture?.source ?? "",{
      orderId:request.orderId, orderRevision:record.order.revision, sourceReference:request.fixtureId,
      quoteId:quote?.id ?? null, recipientReference:quote?.recipient_reference ?? null,
    });
    if (result.status === "manual_fallback") {
      await db.query("COMMIT");
      return result;
    }
    const key = [...scope,record.order.revision,quote?.id ?? null,quote?.revision ?? null,request.fixtureId];
    const { rows: [inserted] } = await db.query<{ id:string }>(
      "INSERT INTO sewrelay.extraction_suggestions(owner_id,order_id,order_revision,quote_id,quote_revision,fixture_id,kind,source_hash,attempts,suggestion) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id",
      [...key,result.suggestion.kind,result.sourceHash,result.attempts,result.suggestion],
    );
    const id = inserted?.id ?? (await db.query<{ id:string }>(
      "SELECT id FROM sewrelay.extraction_suggestions WHERE owner_id=$1 AND order_id=$2 AND order_revision=$3 AND quote_id IS NOT DISTINCT FROM $4 AND quote_revision IS NOT DISTINCT FROM $5 AND fixture_id=$6",key,
    )).rows[0]!.id;
    await db.query("COMMIT");
    return { ...result,id };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
