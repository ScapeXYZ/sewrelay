import type { Pool, PoolClient } from "pg";
import { requireOwner } from "./foundation.ts";
import { readOwnerOrder } from "./intake.ts";
import { raw, readOrderContext, uuid, whole } from "./intake-input.ts";
import { integer, ValidationError } from "../src/validation.ts";
import { compareQuote, financialReview, readPolicyTerms, type SavedPolicy } from "./sourcing-policy.ts";
import { lockRecipient, recipientHistory, type RecipientRevision } from "./recipients.ts";
import { buildSourcingReview } from "./sourcing-review.ts";
import { paymentAuthorizationBoundary, sourcingConfirmationType, validateSourcingDigest } from "./authorization-boundary.ts";

type Db = Pick<Pool, "query">;
type Proposal = { id: string; order_revision: number; policy_version: number; quote_id: string; quote_revision: number; state_version: number };
type Approval = { proposal_id: string; digest: string; canonical: string; nonce: string; recorded_at: Date; expires_at: Date; current: boolean };
type Scope = [string, string];

async function currentPolicy(db: Db, scope: Scope) {
  return (await db.query<SavedPolicy>(
    "SELECT version,order_revision,terms FROM sewrelay.sourcing_policies WHERE owner_id=$1 AND order_id=$2 ORDER BY version DESC LIMIT 1", scope,
  )).rows[0] ?? null;
}

async function planAtState(db: Db, scope: Scope, state: string, version: number) {
  if (state === "awaiting_approval") {
    return (await db.query<Proposal>(
      "SELECT p.* FROM sewrelay.sourcing_proposals p JOIN sewrelay.sourcing_confirmations c ON (c.owner_id,c.order_id,c.proposal_id)=(p.owner_id,p.order_id,p.id) WHERE c.owner_id=$1 AND c.order_id=$2 AND c.state_version=$3",
      [...scope,version],
    )).rows[0] ?? null;
  }
  if (state !== "proposed_plan") return null;
  return (await db.query<Proposal>(
    "SELECT id,order_revision,policy_version,quote_id,quote_revision,state_version FROM sewrelay.sourcing_proposals WHERE owner_id=$1 AND order_id=$2 AND state_version=$3",
    [...scope,version],
  )).rows[0] ?? null;
}

async function serverTime(db: Db) {
  const { rows: [row] } = await db.query<{ now: Date }>("SELECT clock_timestamp() AS now");
  return row!.now.getTime();
}

export async function readSourcingForSession(db: Db, token: unknown, id: string) {
  const owner = await requireOwner(db, token);
  const record = await readOwnerOrder(db, owner.id, id);
  if (!record?.order.reference) return null;
  const scope: Scope = [owner.id, id];
  const { order } = record;
  const policy = await currentPolicy(db, scope);
  const proposal = await planAtState(db, scope, order.state, order.state_version);
  const { rows: approvals } = await db.query<Approval>(
    "SELECT a.proposal_id,a.digest,a.canonical,a.nonce,a.recorded_at,a.expires_at,(c.proposal_id IS NOT NULL) AS current FROM sewrelay.sourcing_approvals a LEFT JOIN sewrelay.current_sourcing_approvals c USING(owner_id,order_id,proposal_id) WHERE a.owner_id=$1 AND a.order_id=$2 ORDER BY a.recorded_at DESC",
    scope,
  );
  const now = await serverTime(db);
  const recipients = await recipientHistory(db,owner.id,id);
  const currentRecipients = new Map<string,RecipientRevision>();
  for (const entry of recipients) if (!currentRecipients.has(entry.supplier_id)) currentRecipients.set(entry.supplier_id,entry);
  const comparison = [
    ...record.quotes.map(quote => ({ quote, historical: false, recipient: currentRecipients.get(quote.supplier_id),
      result: compareQuote(order,quote,policy,now,currentRecipients.get(quote.supplier_id)) })),
    ...record.quoteHistory.map(quote => ({ quote, historical: true, recipient: currentRecipients.get(quote.supplier_id),
      result: compareQuote(order,quote,policy,now,currentRecipients.get(quote.supplier_id),true) })),
  ];
  const selected = proposal && comparison.find(item => item.quote.id === proposal.quote_id && item.quote.revision === proposal.quote_revision);
  const review = order.state === "awaiting_approval" && proposal && proposal.policy_version === policy?.version && policy && selected?.recipient ?
    buildSourcingReview(owner.id,order,selected.quote,policy,selected.recipient,proposal.id,selected.result) : null;
  return {
    order, policy, proposal, approvals, financial: financialReview(null), paymentAuthorization: paymentAuthorizationBoundary(null),
    recipients, comparison, review,
  };
}

export class SourcingRejection extends Error {
  constructor(message: string) { super(message); }
}

function reject(message: string): never {
  throw new SourcingRejection(message);
}

export const sourcingCommands = ["save-policy", "propose", "confirm", "approve", "reopen"] as const;
type Command = typeof sourcingCommands[number];
type Replay = { order_id: string; version?: number; order_revision?: number; terms?: SavedPolicy["terms"];
  quote_id?: string; quote_revision?: number; policy_version?: number; state_version?: number; proposal_id?: string; digest?: string };

async function move(db: Db, scope: Scope, version: number, target: string, key: string) {
  await db.query("SELECT id FROM sewrelay.transition_order($1,$2,$3,$4,$5)", [...scope,version,target,key]);
}

async function reopen(db: Db, scope: Scope, state: string, version: number, key: string) {
  if (state === "awaiting_approval") {
    await move(db,scope,version,"proposed_plan",key + ":review");
    version++;
  }
  if (state !== "sourcing") await move(db,scope,version,"sourcing",key + ":sourcing");
}

export async function mutateSourcingForSession(pool: Pool, token: unknown, form: FormData) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const owner = await requireOwner(db, token);
    const request = readOrderContext(form);
    const command = raw(form, "Sourcing action") as Command;
    if (!sourcingCommands.includes(command)) reject("Unknown sourcing action.");
    if (raw(form, "Owner confirmation") !== "confirmed") reject("Confirm the action before continuing.");
    const scope: Scope = [owner.id,request.orderId];
    const { rows: [row] } = await db.query<{ locked: boolean }>(
      "SELECT sewrelay.lock_sourcing_order($1,$2) AS locked",scope,
    );
    if (!row?.locked) reject("Order unavailable.");
    const record = await readOwnerOrder(db,owner.id,request.orderId);
    if (!record?.order.reference) reject("Order unavailable.");
    await apply(db, scope, record, request, command, form);
    await db.query("COMMIT");
    return { orderId: request.orderId, command };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

const revision = (value: string, field: string) => integer(1,2147483647)(whole(value, field),field);
async function apply(db: PoolClient, scope: Scope, record: NonNullable<Awaited<ReturnType<typeof readOwnerOrder>>>,
  request: ReturnType<typeof readOrderContext>, command: Command, form: FormData) {
  const { order, quotes } = record;
  const policy = await currentPolicy(db,scope);
  async function checkQuote(quote: typeof quotes[number]) {
    await lockRecipient(db,scope[0],quote.supplier_id);
    const recipient = (await recipientHistory(db,...scope)).find(entry => entry.supplier_id === quote.supplier_id);
    const result = compareQuote(order,quote,policy,await serverTime(db),recipient);
    if (!recipient || !result.eligible) reject("The quotation is ineligible under the current policy or recipient registry.");
    return { recipient,result };
  }
  const targets = {
    "save-policy": "sourcing_policies", propose: "sourcing_proposals", confirm: "sourcing_confirmations", approve: "sourcing_approvals",
  } as const;
  const repeated = command === "reopen" ? undefined : (await db.query<Replay>(
    "SELECT * FROM sewrelay." + targets[command] + " WHERE owner_id=$1 AND request_key=$2", [scope[0],request.key],
  )).rows[0];
  if (repeated && repeated.order_id !== request.orderId) reject("Request already belongs to another order.");

  if (command === "reopen") {
    const existing = await db.query("SELECT id FROM sewrelay.events WHERE owner_id=$1 AND order_id=$2 AND idempotency_key=$3 AND next_state='sourcing' AND state_version IN ($4+1,$4+2)",
      [...scope,request.key + ":sourcing",request.version]);
    if (existing.rowCount && order.revision === request.revision) return;
  }
  if (!repeated && (order.revision !== request.revision || order.state_version !== request.version)) {
    reject("The order or workflow changed. Reload before retrying.");
  }
  if (!["sourcing","proposed_plan","awaiting_approval"].includes(order.state)) reject("Order is outside sourcing.");

  if (command === "save-policy") {
    const terms = readPolicyTerms(form,order);
    const version = whole(raw(form,"Policy version"),"Policy version");
    if (repeated) {
      const same = await db.query<{ same: boolean }>("SELECT $1::jsonb=$2::jsonb AS same",[repeated.terms,terms]);
      if (!same.rows[0]?.same || repeated.order_revision !== request.revision || repeated.version !== version+1) reject("Conflicting policy replay.");
      return;
    }
    if (version !== (policy?.version ?? 0)) reject("Policy changed. Reload the current configuration.");
    await db.query("INSERT INTO sewrelay.sourcing_policies(owner_id,order_id,version,order_revision,request_key,terms) VALUES($1,$2,$3,$4,$5,$6)",
      [...scope,version+1,order.revision,request.key,terms]);
    await reopen(db,scope,order.state,request.version,request.key);
    return;
  }

  if (command === "reopen") {
    if (order.state === "sourcing") reject("Order is already in Sourcing.");
    await reopen(db,scope,order.state,request.version,request.key);
    return;
  }

  if (command === "propose") {
    const quoteId = uuid(form,"Quotation record ID");
    const quoteRevision = revision(raw(form,"Quote revision"),"Quote revision");
    const policyVersion = revision(raw(form,"Policy version"),"Policy version");
    if (repeated) {
      if (repeated.quote_id !== quoteId || repeated.quote_revision !== quoteRevision || repeated.policy_version !== policyVersion ||
        repeated.order_revision !== request.revision || repeated.state_version !== request.version+1) reject("Conflicting proposal replay.");
      return;
    }
    if (order.state !== "sourcing" || policy?.version !== policyVersion) reject("A current policy in Sourcing is required.");
    const quote = quotes.find(quote => quote.id === quoteId && quote.revision === quoteRevision);
    if (!quote) reject("The quotation is missing or superseded.");
    const { result } = await checkQuote(quote);
    await db.query("INSERT INTO sewrelay.sourcing_proposals(owner_id,order_id,order_revision,quote_id,quote_revision,policy_version,state_version,request_key,decision) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [...scope,order.revision,quoteId,quoteRevision,policyVersion,request.version+1,request.key,result.decision]);
    await move(db,scope,request.version,"proposed_plan",request.key);
    return;
  }

  const proposalId = uuid(form,"Proposal ID");
  if (repeated && (repeated.proposal_id !== proposalId ||
     (command === "confirm" && repeated.state_version !== request.version+1))) reject("Conflicting proposal replay.");
  if (repeated && command === "confirm") return;
  const state = command === "confirm" ? "proposed_plan" : "awaiting_approval";
  if (order.state !== state || (!repeated && order.state_version !== request.version)) reject("The proposal is superseded or unavailable.");
  const proposal = await planAtState(db,scope,order.state,order.state_version);
  if (!proposal || proposal.id !== proposalId || proposal.order_revision !== order.revision ||
      proposal.policy_version !== policy?.version) reject("The proposal is superseded by a revised order or policy.");
  const quote = quotes.find(item => item.id === proposal.quote_id && item.revision === proposal.quote_revision);
  if (!quote) reject("The quotation is superseded.");
  const {recipient,result} = await checkQuote(quote);
  if (command === "confirm") {
    await db.query("INSERT INTO sewrelay.sourcing_confirmations(owner_id,order_id,proposal_id,state_version,request_key) VALUES($1,$2,$3,$4,$5)",
      [...scope,proposalId,request.version+1,request.key]);
    await move(db,scope,request.version,"awaiting_approval",request.key);
    return;
  }

  if (!policy) throw new ValidationError("Policy","current version required");
  const review = buildSourcingReview(scope[0],order,quote,policy,recipient,proposalId,result);
  if (!review || !validateSourcingDigest(review.canonical,raw(form,"Reviewed digest"))) {
    reject("Review changed. Reload and review the current sourcing confirmation terms.");
  }
  if (repeated) {
    const replay = await db.query("SELECT proposal_id FROM sewrelay.current_sourcing_approvals WHERE owner_id=$1 AND order_id=$2 AND proposal_id=$3",
      [...scope,proposalId]);
    if (repeated.digest !== review.digest || !replay.rowCount) reject("The previous sourcing confirmation is no longer current.");
    return;
  }
  await db.query("INSERT INTO sewrelay.sourcing_approvals(owner_id,order_id,proposal_id,nonce,request_key,canonical,digest,expires_at,recipient_id,recipient_revision,approval_type) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
    [...scope,proposalId,proposalId,request.key,review.canonical,review.digest,new Date(review.expiresAt),recipient.supplier_id,recipient.revision,sourcingConfirmationType]);
}
