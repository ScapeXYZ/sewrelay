import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { requireOwner } from "./foundation.ts";
import { isOrderId, readOrderContext, readOrderForm, readQuoteForm, readQuoteRevisionContext } from "./intake-input.ts";
import type { parseOrder } from "../src/schemas.ts";

type Database = Pick<Pool, "query">;
export type OrderDetail = {
  id: string; reference: string | null; revision: number; state: string; state_version: number;
  specification: ReturnType<typeof parseOrder>["specification"] | null;
  currency: string; decimals: number; revenue: string; delivery_deadline: Date | null;
  source_evidence: string | null; unresolved_fields: string[] | null;
};
export type QuoteDetail = {
  id: string; reference: string; supplier_id: string; supplier_reference: string; recipient_reference: string;
  revision: number; order_revision: number; currency: string; decimals: number; materials: string; labor: string;
  availability: string; delivery_deadline: Date; source_date: string; valid_from: Date; expires_at: Date;
  source_evidence: string; source_text: string | null; unresolved_fields: string[];
  evidence_id: string | null; sha256: string | null; captured_at: Date | null;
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

  const { rows: [previous] } = await db.query<{ id: string; fingerprint: string }>(
    "SELECT id, fingerprint FROM sewrelay.order_revisions WHERE owner_id=$1 AND revision=1 AND request_key=$2", [owner.id, key],
  );
  if (previous?.fingerprint === hash) return previous.id;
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

export async function reviseOrderForSession(db: Database, token: unknown, form: FormData) {
  const owner = await requireOwner(db, token);
  const { orderId, revision, version, key } = readOrderContext(form);
  const { order } = readOrderForm(form, revision + 1);
  const payload = {
    reference: order.id, specification: order.specification, currency: order.currency, decimals: order.decimals,
    revenue: order.customerRevenue, delivery_deadline: new Date(order.deliveryDeadline),
    source_evidence: order.sourceEvidence, unresolved_fields: order.unresolvedFields,
  };
  await db.query("SELECT sewrelay.revise_order($1,$2,$3,$4,$5,$6,$7)",
    [owner.id, orderId, revision, version, payload, key, fingerprint({ payload, version })]);
  return orderId;
}

export async function reviseQuoteForSession(db: Database, token: unknown, form: FormData) {
  const owner = await requireOwner(db, token);
  const { quoteId, quoteRevision } = readQuoteRevisionContext(form);
  const { orderId, revision, version, key, supplier, quote, sourceDate, sourceText } = readQuoteForm(form);
  const payload = {
    reference: quote.id, supplier_reference: supplier, recipient_reference: quote.recipient,
    currency: quote.currency, decimals: quote.decimals, materials: quote.materialsCost, labor: quote.laborCost,
    availability: quote.availability, delivery_deadline: new Date(quote.deliveryDeadline), source_date: sourceDate,
    valid_from: new Date(quote.validFrom), expires_at: new Date(quote.expiresAt),
    source_evidence: quote.sourceEvidence, unresolved_fields: quote.unresolvedFields,
  };
  await db.query("SELECT sewrelay.revise_quote($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
    [owner.id, orderId, revision, version, quoteId, quoteRevision, payload, sourceText, key,
      fingerprint({ payload, revision, version, sourceText })]);
  return { orderId, quoteId };
}

export async function readOrderForSession(db: Database, token: unknown, id: string) {
  const owner = await requireOwner(db, token);
  return readOwnerOrder(db, owner.id, id);
}

export async function readOwnerOrder(db: Database, ownerId: string, id: string) {
  if (!isOrderId(id)) return null;
  const { rows: [order] } = await db.query<OrderDetail>(
    `SELECT id, reference, revision, state, state_version, specification, currency, decimals::integer, revenue,
      delivery_deadline, source_evidence, unresolved_fields FROM sewrelay.orders WHERE owner_id=$1 AND id=$2`,
    [ownerId, id],
  );
  if (!order) return null;
  const { rows: quoteHistory } = await db.query<QuoteDetail>(
    `SELECT q.id, root.reference, q.supplier_id, s.reference AS supplier_reference, q.recipient_reference, q.revision, q.order_revision,
       q.currency, q.decimals::integer, q.materials, q.labor, q.availability, q.delivery_deadline,
       q.source_date::text, q.valid_from, q.expires_at, q.source_evidence, e.raw_text AS source_text, q.unresolved_fields,
       q.evidence_id, e.sha256, e.captured_at
     FROM sewrelay.quote_revisions q
     JOIN sewrelay.quotations root ON (root.owner_id,root.id)=(q.owner_id,q.id)
     JOIN sewrelay.suppliers s ON (s.owner_id,s.id)=(q.owner_id,q.supplier_id)
     LEFT JOIN sewrelay.quotation_evidence e ON (e.owner_id,e.order_id,e.quotation_id,e.id)=(q.owner_id,q.order_id,q.id,q.evidence_id)
     WHERE q.owner_id=$1 AND q.order_id=$2 AND root.reference IS NOT NULL ORDER BY root.reference,q.revision DESC`, [ownerId, id],
  );
  const { rows: orderHistory } = await db.query<Omit<OrderDetail, "state" | "state_version">>(
    `SELECT id,reference,revision,specification,currency,decimals::integer,revenue,delivery_deadline,source_evidence,
       unresolved_fields FROM sewrelay.order_revisions WHERE owner_id=$1 AND id=$2 AND revision<$3 ORDER BY revision DESC`,
    [ownerId, id, order.revision],
  );
  const latest = new Map<string, QuoteDetail>();
  for (const quote of quoteHistory) if (!latest.has(quote.id)) latest.set(quote.id, quote);
  return { order, quotes: [...latest.values()], orderHistory,
    quoteHistory: quoteHistory.filter(quote => latest.get(quote.id) !== quote) };
}
