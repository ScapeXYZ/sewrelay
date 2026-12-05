import type { Pool } from "pg";
import { requireOwner } from "./foundation.ts";
import { isOrderId } from "./intake-input.ts";

export type SyntheticSettlementStatus = "fixture_reserved" | "fixture_held" | "fixture_verified";

export async function readSyntheticSettlementForSession(db: Pick<Pool, "query">, token: unknown, orderId: string) {
  const owner = await requireOwner(db, token);
  if (!isOrderId(orderId)) throw new Error("invalid order ID");
  const {rows: [schema]} = await db.query<{ available: boolean }>(
    "SELECT to_regclass('sewrelay.synthetic_settlement_activity') IS NOT NULL AS available",
  );
  if (!schema?.available) return [];
  const {rows} = await db.query<{
    attempt_id: string; mode: "synthetic"; status: SyntheticSettlementStatus; created_at: Date;
  }>(`SELECT attempt_id,mode,status,created_at FROM sewrelay.synthetic_settlement_activity
      WHERE owner_id=$1 AND order_id=$2 ORDER BY created_at,attempt_id`, [owner.id, orderId]);
  return rows;
}
