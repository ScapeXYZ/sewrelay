import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { requireOwner } from "./foundation.ts";
import { isOrderId, readOrderContext, readOrderForm, readQuoteForm } from "./intake-input.ts";
import type { parseOrder } from "../src/schemas.ts";

type Database = Pick<Pool, "query">;
type OrderDetail = {
  id: string; reference: string | null; revision: number; state: string; state_version: number;
  specification: ReturnType<typeof parseOrder>["specification"] | null;
  currency: string; decimals: number; revenue: string; delivery_deadline: Date | null;
  source_evidence: string | null; unresolved_fields: string[] | null;
};
type QuoteDetail = {
  id: string; reference: string; supplier_reference: string; recipient_reference: string;
  order_revision: number; currency: string; decimals: number; materials: string; labor: string;
  availability: string; delivery_deadline: Date; source_date: string; valid_from: Date; expires_at: Date;
  source_evidence: string; source_text: string | null; unresolved_fields: string[];
};

function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export async function createOrderForSession(db: Database, token: unknown, form: FormData) {
  const owner = await requireOwner(db, token);
  const { order, key } = readOrderForm(form);
  const hash = fingerprint(order);
  const { rows: [created] } = await db.query<{ id: string }>(
    `INSERT INTO sewrelay.orders(owner_id, reference, currency, decimals, revenue, specification,
      delivery_deadline, source_evidence, unresolved_fields, intake_key, intake_fingerprint)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT DO NOTHING RETURNING id`,
    [owner.id, order.id, order.currency, order.decimals, order.customerRevenue, JSON.stringify(order.specification),
      new Date(order.deliveryDeadline), order.sourceEvidence, order.unresolvedFields, key, hash],
  );
  if (created) return created.id;

  const { rows: [previous] } = await db.query<{ id: string; intake_fingerprint: string }>(
    "SELECT id, intake_fingerprint FROM sewrelay.orders WHERE owner_id=$1 AND intake_key=$2", [owner.id, key],
  );
  if (previous?.intake_fingerprint === hash) return previous.id;
  throw new Error("order identifier or request already in use");
}

export async function confirmIntakeForSession(db: Database, token: unknown, form: FormData) {
  const owner = await requireOwner(db, token);
  const { orderId, revision, version, key } = readOrderContext(form);
  await db.query("SELECT id FROM sewrelay.confirm_intake($1,$2,$3,$4,$5)", [owner.id, orderId, revision, version, key]);
  return orderId;
}

export async function recordQuoteForSession(db: Database, token: unknown, form: FormData) {
  const owner = await requireOwner(db, token);
  const { orderId, revision, version, key, supplier, quote, sourceDate, sourceText } = readQuoteForm(form);
  const { rows: [saved] } = await db.query<{ id: string }>(
    "SELECT sewrelay.record_manual_quote($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) AS id",
    [owner.id, orderId, revision, version, supplier, quote.id, quote.recipient, quote.currency, quote.decimals,
      quote.materialsCost, quote.laborCost, quote.availability, new Date(quote.deliveryDeadline), sourceDate,
      new Date(quote.validFrom), new Date(quote.expiresAt), quote.sourceEvidence, sourceText, quote.unresolvedFields, key,
      fingerprint({ supplier, quote, sourceDate, sourceText, version })],
  );
  return { orderId, quoteId: saved!.id };
}

export async function readOrderForSession(db: Database, token: unknown, id: string) {
  const owner = await requireOwner(db, token);
  if (!isOrderId(id)) return null;
  const { rows: [order] } = await db.query<OrderDetail>(
    `SELECT id, reference, revision, state, state_version, specification, currency, decimals::integer, revenue,
      delivery_deadline, source_evidence, unresolved_fields FROM sewrelay.orders WHERE owner_id=$1 AND id=$2`,
    [owner.id, id],
  );
  if (!order) return null;
  const { rows: quotes } = await db.query<QuoteDetail>(
    `SELECT q.id, q.reference, s.reference AS supplier_reference, q.recipient_reference, q.order_revision,
       q.currency, q.decimals::integer, q.materials, q.labor, q.availability, q.delivery_deadline,
       q.source_date::text, q.valid_from, q.expires_at, q.source_evidence, q.source_text, q.unresolved_fields
     FROM sewrelay.quotations q JOIN sewrelay.suppliers s ON (s.owner_id,s.id)=(q.owner_id,q.supplier_id)
     WHERE q.owner_id=$1 AND q.order_id=$2 AND q.reference IS NOT NULL ORDER BY q.reference`, [owner.id, id],
  );
  return { order, quotes };
}
