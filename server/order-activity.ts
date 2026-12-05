import type { Pool } from "pg";
import { requireOwner } from "./foundation.ts";
import { isOrderId } from "./intake-input.ts";

type Database = Pick<Pool, "query">;
type ConfirmationRow = {
  order_id: string;
  current: boolean;
  expires_at: Date;
  applies_to_step: boolean;
  observed_at: Date;
};

export async function readOrderConfirmationStatuses(db: Database, token: unknown, id?: string) {
  const owner = await requireOwner(db, token);
  if (id !== undefined && !isOrderId(id)) throw new Error("invalid order ID");
  const { rows } = await db.query<ConfirmationRow>(
    `SELECT DISTINCT ON (a.order_id) a.order_id, a.expires_at,
       (current.proposal_id IS NOT NULL) AS current,
       (o.state='awaiting_approval' AND o.state_version=c.state_version) AS applies_to_step,
       statement_timestamp() AS observed_at
     FROM sewrelay.sourcing_approvals a
     JOIN sewrelay.orders o ON (o.owner_id,o.id)=(a.owner_id,a.order_id)
     JOIN sewrelay.sourcing_confirmations c ON (c.owner_id,c.order_id,c.proposal_id)=(a.owner_id,a.order_id,a.proposal_id)
     LEFT JOIN sewrelay.current_sourcing_approvals current ON (current.owner_id,current.order_id,current.proposal_id)=(a.owner_id,a.order_id,a.proposal_id)
     WHERE a.owner_id=$1 AND ($2::uuid IS NULL OR a.order_id=$2)
     ORDER BY a.order_id, (current.proposal_id IS NOT NULL) DESC, a.recorded_at DESC, a.proposal_id`,
    [owner.id, id ?? null],
  );
  return new Map(rows.map(row => [
    row.order_id,
    {
      status: row.current ? "current" : row.expires_at <= row.observed_at ? "expired" : "superseded",
      appliesToStep: row.applies_to_step,
    } as const,
  ]));
}

export type Activity = {
  source: "owner" | "fixture" | "provider" | "comparison" | "decision" | "state";
  detail: string;
  at: Date;
};

export async function readOrderActivityForSession(db: Database, token: unknown, id: string): Promise<Activity[]> {
  const owner = await requireOwner(db, token);
  if (!isOrderId(id)) return [];
  const { rows } = await db.query<Activity>(
    `WITH activity AS (
       SELECT 'state' AS source, (previous_state::text || ':' || next_state::text) AS detail, recorded_at AS at
       FROM sewrelay.events WHERE owner_id=$1 AND order_id=$2
         AND next_state NOT IN ('proposed_plan','awaiting_approval')
       UNION ALL
       SELECT 'owner','quotation_source',captured_at FROM sewrelay.quotation_evidence
       WHERE owner_id=$1 AND order_id=$2 AND captured_at IS NOT NULL
       UNION ALL
       SELECT 'owner','policy',recorded_at FROM sewrelay.sourcing_policies WHERE owner_id=$1 AND order_id=$2
       UNION ALL
       SELECT 'comparison','proposal',recorded_at FROM sewrelay.sourcing_proposals WHERE owner_id=$1 AND order_id=$2
       UNION ALL
       SELECT 'decision','reviewed',recorded_at FROM sewrelay.sourcing_confirmations
       WHERE owner_id=$1 AND order_id=$2
       UNION ALL
       SELECT 'decision','confirmed',recorded_at FROM sewrelay.sourcing_approvals WHERE owner_id=$1 AND order_id=$2
       UNION ALL
       SELECT 'fixture',r.outcome,r.recorded_at
       FROM sewrelay.extraction_validation_runs r
       JOIN sewrelay.extraction_input_evidence i ON (i.owner_id,i.id)=(r.owner_id,r.evidence_id)
       WHERE i.owner_id=$1 AND i.order_id=$2
       UNION ALL
       SELECT CASE WHEN e.provider='sewrelay-recorded-fixtures' THEN 'fixture' ELSE 'provider' END,
         r.outcome,r.recorded_at
       FROM sewrelay.extraction_raw_runs r
       JOIN sewrelay.extraction_raw_inputs i USING (owner_id,evidence_id)
       JOIN sewrelay.extraction_raw_run_evidence e ON (e.owner_id,e.run_id)=(r.owner_id,r.id)
       WHERE i.owner_id=$1 AND i.order_id=$2
     )
     SELECT source,detail,at FROM (
       SELECT source,detail,at FROM activity ORDER BY at DESC,source DESC,detail DESC LIMIT 12
     ) recent ORDER BY at,source,detail`,
    [owner.id, id],
  );
  return rows;
}
