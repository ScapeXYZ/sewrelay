import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";
import { authenticate, currentOwner, logout } from "../server/foundation.ts";
import { readOrderForSession, recordQuoteForSession } from "../server/intake.ts";
import { displayAmount } from "../server/intake-input.ts";
import { openaiModel } from "../server/extraction/openai.ts";

const database = "sewrelay_groq_evaluation";
const owner = "ccc194a1-86da-4c77-b761-675ff2d1ef22";
const mode = process.argv[2] ?? "Prepare";
const freshNigerian = mode === "FreshNigerian";
const cases = freshNigerian ? ["synthetic-nigerian-quote"] :
  ["synthetic-nigerian-quote", "synthetic-usd-quote", "synthetic-pidgin-stock"];
const manifestPath = join(process.env.LOCALAPPDATA, "SewRelay",
  freshNigerian ? "controlled-nigerian-after-401.json" : "controlled-quote-ids.json");
const digest = text => createHash("sha256").update(text, "utf8").digest("hex");
const dollars = micro => (micro / 1000000).toFixed(6);
const hold = 292130;
const plannedPriorCharges = 5 * 2816;
const pool = (user, password, options) => new Pool({
  host: "127.0.0.1", port: 55496, database, user, password, options,
  max: 1, connectionTimeoutMillis: 5000,
});
const ledger = pool("sewrelay_eval_owner", process.env.SEWRELAY_PREP_DB_OWNER,
  "-c default_transaction_read_only=on");
const app = pool("sewrelay_eval_app", process.env.SEWRELAY_PREP_DB_APP);
let stage = "evaluation database authentication";
let client;
try {
  const { rows: [meter] } = await ledger.query(`SELECT
    current_database() AS db, current_user AS role, inet_server_port() AS port,
    current_setting('transaction_read_only') AS readonly,
    coalesce(sum(settled_microusd) FILTER (WHERE provider='openai'),0)::int AS settled,
    coalesce(sum(reserved_microusd) FILTER (WHERE provider='openai' AND settled_microusd IS NULL),0)::int AS reserved,
    coalesce(sum(coalesce(settled_microusd,reserved_microusd)),0)::int AS combined,
    count(*) FILTER (WHERE utc_day=(clock_timestamp() AT TIME ZONE 'UTC')::date)::int AS calls
    FROM sewrelay.ai_call_reservations`);
  if (meter.db !== database || meter.role !== "sewrelay_eval_owner" || meter.port !== 55496 ||
      meter.readonly !== "on") throw new Error();
  const exposure = meter.settled + meter.reserved;
  const daily = 40 - meter.calls;
  const headroom = Math.min(490000 - exposure, 2000000 - exposure, 5000000 - meter.combined);
  console.log(JSON.stringify({
    model: openaiModel, openaiSettledUsd: dollars(meter.settled),
    openaiReservedUsd: dollars(meter.reserved), evaluationRemainingUsd: dollars(490000 - exposure),
    providerRemainingUsd: dollars(2000000 - exposure), combinedExposureUsd: dollars(meter.combined),
    combinedRemainingUsd: dollars(5000000 - meter.combined), utcCallsUsed: meter.calls,
    utcCallsRemaining: daily, nextReservationFits: daily >= 1 && headroom >= hold,
    threeCasesFitAtPlanningRate: daily >= 6 && headroom >= hold + plannedPriorCharges,
  }, null, 2));

  if (mode !== "Prepare") {
    stage = "binding the HTTP 401 evidence to its ledger reservation";
    const { rows: [run] } = await ledger.query(`SELECT r.evidence_id, r.decision_set_hash,
      r.prepared_input_hash, r.prompt_hash, e.attempt_log
      FROM sewrelay.extraction_raw_runs r
      JOIN sewrelay.extraction_raw_run_evidence e ON (e.owner_id,e.run_id)=(r.owner_id,r.id)
      JOIN sewrelay.extraction_raw_inputs i ON (i.owner_id,i.evidence_id)=(r.owner_id,r.evidence_id)
      WHERE r.owner_id=$1 AND r.id=$2 AND i.quote_id=$3 AND r.attempts=1
        AND r.outcome='manual_fallback' AND r.reason='provider_exhausted' AND e.provider='openai' AND e.model=$4`,
    [owner, "b0156267-aa71-414d-8e63-b1f4ac0a4872", "34f5794f-592c-48bb-9f54-c48c481ed0eb", openaiModel]);
    if (run?.attempt_log?.length !== 1 || run.attempt_log[0].providerStatus !== 401 ||
        run.attempt_log[0].usage) throw new Error();
    const key = digest(JSON.stringify([owner, run.evidence_id, run.decision_set_hash,
      run.prepared_input_hash, run.prompt_hash]));
    const readReservation = async () => {
      const { rows: [reservation] } = await ledger.query(`SELECT id, utc_day::text, attempt,
        reserved_microusd, settled_microusd FROM sewrelay.ai_call_reservations
        WHERE run_key=$1 AND attempt=1 AND provider='openai' AND openai_luna`, [key]);
      if (reservation?.reserved_microusd !== hold) throw new Error();
      return reservation;
    };
    const reservation = await readReservation();
    console.log(JSON.stringify({ reservation }, null, 2));
    if (mode === "Settle401") {
      stage = "settling only the verified 401 reservation";
      const charge = Number(process.argv[3]);
      if (!Number.isInteger(charge) || charge < 0 || charge > hold ||
          (reservation.settled_microusd !== null && reservation.settled_microusd !== charge)) throw new Error();
      const { rows: [identity] } = await app.query(
        "SELECT current_database() AS db, current_user AS role, inet_server_port() AS port");
      if (identity.db !== database || identity.role !== "sewrelay_eval_app" || identity.port !== 55496) throw new Error();
      if (reservation.settled_microusd === null) {
        await app.query("SELECT sewrelay.settle_ai_call($1,$2)", [reservation.id, charge]);
      }
      const settled = await readReservation();
      if (settled.settled_microusd !== charge) throw new Error();
      console.log(JSON.stringify({ reconciledReservation: settled }, null, 2));
    }
    if (freshNigerian && reservation.settled_microusd === null) throw new Error();
  }

  if (mode === "Prepare" || freshNigerian) {

  stage = "original fixture and manifest verification";
  const fixtures = JSON.parse(execFileSync("git", ["show", "ec8eaf2:server/extraction/recorded.json"],
    { encoding: "utf8" }));
  const existing = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : null;
  if (existing && (Object.keys(existing).length !== cases.length ||
      cases.some(id => typeof existing[id] !== "string"))) throw new Error();

  stage = "restricted application authentication";
  client = await app.connect();
  const { rows: [identity] } = await client.query(
    "SELECT current_database() AS db, current_user AS role, inet_server_port() AS port");
  if (identity.db !== database || identity.role !== "sewrelay_eval_app" || identity.port !== 55496) throw new Error();
  await client.query("BEGIN");
  const token = await authenticate(client, "groq-evaluation@example.invalid", process.env.SEWRELAY_PREP_SYNTHETIC_OWNER);
  if ((await currentOwner(client, token))?.id !== owner) throw new Error();
  const output = {};
  for (const id of cases) {
    stage = "original synthetic quotation verification for " + id;
    const source = fixtures.find(item => item.id === id && item.kind === "quotation")?.source;
    const { rows: [row] } = await ledger.query(
      "SELECT id FROM sewrelay.orders WHERE owner_id=$1 AND reference=$2", [owner, id]);
    if (!source || !row) throw new Error();
    const detail = await readOrderForSession(client, token, row.id);
    const original = detail?.quotes.find(quote => quote.reference === id);
    if (!original || detail.order.revision !== 1 || detail.order.state !== "sourcing" ||
        original.revision !== 1 || original.source_text !== source || original.sha256 !== digest(source)) throw new Error();

    stage = "fresh synthetic quotation preparation for " + id;
    const reference = id + (freshNigerian ? "-after-401" : "-controlled-retest-2");
    const prior = detail.quotes.find(quote => quote.reference === reference);
    if (existing && prior?.id !== existing[id]) throw new Error();
    let quoteId = prior?.id;
    if (!quoteId) {
      const form = new FormData();
      const utc = date => date.toISOString().slice(0, 16);
      const fields = {
        "Request key": randomUUID(), "Record ID": row.id, Revision: "1",
        "State version": String(detail.order.state_version), "Supplier reference": original.supplier_reference,
        "Quotation identifier": reference, "Recipient reference": original.recipient_reference,
        Currency: original.currency, Decimals: String(original.decimals),
        Materials: displayAmount(original.materials, original.decimals),
        Labor: displayAmount(original.labor, original.decimals), Availability: original.availability,
        "Delivery deadline": utc(original.delivery_deadline), "Source date": original.source_date,
        "Valid from": utc(original.valid_from), Expiry: utc(original.expires_at),
        "Evidence reference": original.source_evidence, "Exact pasted quotation": JSON.stringify(source),
        "Unresolved fields": original.unresolved_fields.join("\n"), "Manual confirmation": "confirmed",
      };
      for (const [field, value] of Object.entries(fields)) form.set(field, value);
      ({ quoteId } = await recordQuoteForSession(client, token, form));
    }
    const after = await readOrderForSession(client, token, row.id);
    const fresh = after?.quotes.find(quote => quote.id === quoteId);
    // An uncommitted new quotation cannot have a run. Check prior records separately.
    const { rows: [usage] } = await ledger.query(`SELECT EXISTS (
      SELECT FROM sewrelay.extraction_raw_inputs i
      JOIN sewrelay.extraction_raw_runs r ON (r.owner_id,r.evidence_id)=(i.owner_id,i.evidence_id)
      WHERE (i.owner_id,i.order_id,i.quote_id)=($1,$2,$3)
    ) AS used`, [owner, row.id, quoteId]);
    if (!fresh || quoteId === original.id || fresh.revision !== 1 || fresh.order_revision !== 1 ||
        fresh.source_text !== source || fresh.sha256 !== digest(source) || usage.used) throw new Error();
    output[id] = quoteId;
  }
  stage = "private manifest publication";
  await logout(client, token);
  await client.query("COMMIT");
  if (!existing) writeFileSync(manifestPath, JSON.stringify(output, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify({ manifestPath, quotations: output }, null, 2));
  if (daily < 6 || headroom < hold + plannedPriorCharges) {
    console.log("BLOCKED: the ledger snapshot does not support all six planned attempts.");
    process.exitCode = 1;
  } else {
    console.log("Local preparation complete. Live readiness still requires private project access and spending confirmation plus explicit dispatch approval.");
  }
  }
} catch (error) {
  if (client) await client.query("ROLLBACK").catch(() => {});
  const code = typeof error?.code === "string" && /^[A-Z0-9_]{2,20}$/.test(error.code) ? " (" + error.code + ")" : "";
  console.error("BLOCKED: " + stage + code + ".");
  process.exitCode = 1;
} finally {
  client?.release();
  await Promise.all([ledger.end(), app.end()]);
}
