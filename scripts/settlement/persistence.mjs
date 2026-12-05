import { requireOwner } from "../../server/foundation.ts";
import { sha256 } from "../../server/authorization-boundary.ts";
import { authorizeSyntheticCngnPayout, verifySyntheticReceipt } from "./envelope.mjs";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const txHash = /^0x[0-9a-f]{64}$/;
const cngn = "0xf6829d7393dae24509eb1e52ee8e572e2e271a4f";
const usdt = "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e";

function check(condition, message) {
  if (!condition) throw new Error(message);
}

async function isolatedTransaction(pool, action) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
    const {rows: [scope]} = await client.query(`SELECT current_database()='sewrelay_foundation'
      AND inet_server_addr()='127.0.0.1'::inet
      AND pg_has_role(current_user,'sewrelay_settlement_fixture','member') AS allowed`);
    check(scope.allowed, "disposable settlement database required");
    await client.query("SELECT pg_advisory_xact_lock(220922)");
    const value = await action(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function authority(db, owner, order, authorization) {
  check([order, authorization].every(value => typeof value === "string" && uuid.test(value)), "invalid settlement identity");
  const {rows: [row]} = await db.query(`
    SELECT a.*,o.specification,o.currency AS order_currency,o.decimals::integer AS order_decimals,
      o.revenue::text AS revenue,o.delivery_deadline AS order_deadline,o.source_evidence AS order_evidence,
      o.unresolved_fields AS order_unresolved,
      q.currency AS quote_currency,q.decimals::integer AS quote_decimals,q.materials::text,q.labor::text,
      q.recipient_reference,q.availability,q.delivery_deadline,q.valid_from,q.expires_at AS quote_expires,
      q.source_evidence AS quote_evidence,q.unresolved_fields AS quote_unresolved,
      r.address AS recipient,r.active, s.recipient_reference AS registered_reference,p.terms,
      old.digest AS payment_digest,old.nonce AS approval_nonce,old.maximum_fee::text,old.recipient AS approved_recipient,
      old.payment_asset,old.fee_asset,old.fee_currency,old.fee_decimals::integer AS fee_decimals,
      v.wallet AS conversion_wallet,v.transaction_hash AS conversion_hash,v.block_hash AS conversion_block,
      v.conversion_input_atomic::text,v.amount_atomic::text AS conversion_output,v.session_reference,
      v.session_limit::text,v.session_expires_at,statement_timestamp() AS db_now
    FROM sewrelay.settlement_authorizations a
    JOIN sewrelay.order_revisions o ON (o.owner_id,o.id,o.revision)=(a.owner_id,a.order_id,a.order_revision)
    JOIN sewrelay.quote_revisions q ON (q.owner_id,q.order_id,q.id,q.revision)=(a.owner_id,a.order_id,a.quote_id,a.quote_revision)
    JOIN sewrelay.suppliers s ON (s.owner_id,s.id)=(a.owner_id,q.supplier_id)
    JOIN sewrelay.recipient_revisions r ON (r.owner_id,r.supplier_id,r.revision)=(a.owner_id,q.supplier_id,a.recipient_revision)
    JOIN sewrelay.sourcing_policies p ON (p.owner_id,p.order_id,p.version)=(a.owner_id,a.order_id,a.policy_version)
    JOIN sewrelay.approvals old ON (old.owner_id,old.id,old.order_id,old.quotation_id,old.quote_revision,old.order_revision)=
      (a.owner_id,a.payment_approval_id,a.order_id,a.quote_id,a.quote_revision,a.order_revision)
    JOIN sewrelay.settlement_evidence v ON (v.owner_id,v.order_id,v.obligation_id,v.id)=
      (a.owner_id,a.order_id,a.obligation_id,a.conversion_id)
    WHERE a.owner_id=$1 AND a.order_id=$2 AND a.id=$3`, [owner,order,authorization]);
  check(row?.active && row.recipient_reference === row.registered_reference &&
    row.approved_recipient === row.recipient && row.payment_asset === cngn && row.fee_asset === usdt &&
    row.fee_currency === "USDT" && row.fee_decimals === 6, "settlement authority unavailable");
  return row;
}

// Reconstruct inputs from immutable, owner-scoped rows. Gas fields are supplied
// again by the offline operator and must reproduce the reviewed envelope hash.
function boundEnvelope(a, gasPlan, ownerReview, now, sdk) {
  const {minimumMarginBps, maximumExpenditure, approvedSpendingCap, maximumFee, approvedRecipient,
    additionalProductionCosts, fees} = a.terms;
  const nonce = "0x" + BigInt(a.nonce).toString(16);
  const expiry = a.expires_at.getTime();
  const quoteExpiry = a.quote_expires.getTime();
  const assets = [
    {reference:"cngn",address:cngn,currency:"CNGN",decimals:6},
    {reference:"usdt",address:usdt,currency:"USDT",decimals:6}
  ];
  check(ownerReview?.digest === a.digest, "settlement authorization digest mismatch");
  const envelope = authorizeSyntheticCngnPayout({
    mode:"synthetic", now, ownerId:a.owner_id, obligationId:a.obligation_id, quoteRevision:a.quote_revision,
    order:{id:a.order_id,revision:a.order_revision,specification:a.specification,currency:a.order_currency,
      decimals:a.order_decimals,customerRevenue:a.revenue,deliveryDeadline:a.order_deadline.getTime(),
      sourceEvidence:a.order_evidence,unresolvedFields:a.order_unresolved},
    quote:{id:a.quote_id,orderId:a.order_id,orderRevision:a.order_revision,recipient:a.recipient_reference,
      currency:a.quote_currency,decimals:a.quote_decimals,materialsCost:a.materials,laborCost:a.labor,
      availability:a.availability,deliveryDeadline:a.delivery_deadline.getTime(),validFrom:a.valid_from.getTime(),
      expiresAt:quoteExpiry,sourceEvidence:a.quote_evidence,unresolvedFields:a.quote_unresolved},
    configuration:{chainId:42220,assets},
    approval:{orderId:a.order_id,orderRevision:a.order_revision,supplierQuoteId:a.quote_id,
      supplierQuoteRevision:a.quote_revision,recipient:a.recipient,chainId:42220,currency:"CNGN",
      assetReference:"cngn",approvedPaymentAmount:a.amount_atomic,maximumFee:a.maximum_fee,feeAssetReference:"usdt",
      policyVersion:String(a.policy_version),approvalNonce:a.approval_nonce,expiresAt:expiry,
      executionConstraints:{networkReference:"celo",targetReference:"cngn",quoteExpiresAt:quoteExpiry}},
    policy:{currency:a.order_currency,decimals:a.order_decimals,version:String(a.policy_version),
      minimumMarginBps,maximumExpenditure,approvedSpendingCap,maximumFee,approvedRecipient},
    orderCurrencyCosts:{additionalProductionCosts,fees},
    recipient:{reference:a.recipient_reference,revision:a.recipient_revision,address:a.recipient,chainId:42220,verified:true},
    funding:{wallet:a.wallet,sessionId:a.session_reference,chainId:42220,token:cngn,recipient:a.recipient,
      expiresAt:a.session_expires_at.getTime(),revoked:false,remainingAtomic:a.session_limit},
    conversion:{mode:"synthetic",verified:true,transactionHash:a.conversion_hash,blockHash:a.conversion_block,
      chainId:42220,wallet:a.conversion_wallet,inputToken:usdt,inputCurrency:"USDT",inputDecimals:6,
      inputAtomic:a.conversion_input_atomic,outputToken:cngn,outputCurrency:"CNGN",outputDecimals:6,outputAtomic:a.conversion_output},
    walletObservation:{mode:"synthetic",chainId:42220,wallet:a.wallet,confirmedNonce:nonce,pendingNonce:nonce},
    maximumNetworkFeeWei:a.maximum_fee_wei,gasPlan
  }, ownerReview, [], sdk);
  check(envelope.approvalDigest === a.payment_digest && sha256(JSON.stringify(envelope.transaction)) === a.tx_digest,
    "stored payment approval or transaction digest mismatch");
  return envelope;
}

export async function reserveSyntheticSettlement(db, offline, session, {orderId, authorizationId, requestKey, gasPlan, ownerReview}, sdk) {
  const {id:owner} = await requireOwner(db,session);
  check(typeof requestKey === "string" && uuid.test(requestKey), "invalid settlement request key");
  return isolatedTransaction(offline, async client => {
    const a = await authority(client,owner,orderId,authorizationId);
    // Identical replays can read the saved attempt even after expiration. The
    // original validation time is used only when that exact attempt exists.
    const {rows:[prior]} = await client.query(`SELECT created_at FROM sewrelay.settlement_attempts
      WHERE owner_id=$1 AND order_id=$2 AND request_key=$3 AND authorization_id=$4`,
    [owner,orderId,requestKey,authorizationId]);
    const envelope = boundEnvelope(a,gasPlan,ownerReview,(prior?.created_at ?? a.db_now).getTime(),sdk);
    const {rows:[result]} = await client.query("SELECT sewrelay.reserve_synthetic_settlement($1,$2,$3,$4,$5) AS id",
      [owner,orderId,authorizationId,envelope.digest,requestKey]);
    return {mode:"synthetic",attemptId:result.id};
  });
}

async function attempt(client, owner, order, id) {
  check([order,id].every(value => typeof value === "string" && uuid.test(value)), "invalid settlement attempt");
  const {rows:[row]} = await client.query(`SELECT t.*,
    (SELECT transaction_hash FROM sewrelay.settlement_attempt_events e WHERE
      (e.owner_id,e.order_id,e.obligation_id,e.attempt_id)=(t.owner_id,t.order_id,t.obligation_id,t.id)
      AND e.kind='recorded_hash') AS recorded_hash,
    EXISTS (SELECT FROM sewrelay.settlement_attempt_events e WHERE
      (e.owner_id,e.order_id,e.obligation_id,e.attempt_id)=(t.owner_id,t.order_id,t.obligation_id,t.id)
      AND e.kind='verified_synthetic') AS complete
    FROM sewrelay.settlement_attempts t WHERE owner_id=$1 AND order_id=$2 AND id=$3`,[owner,order,id]);
  check(row,"settlement attempt unavailable");
  return row;
}

async function event(db, t, kind, hash) {
  await db.query("SELECT sewrelay.append_synthetic_settlement_event($1,$2,$3,$4,$5,$6)",
    [t.owner_id,t.order_id,t.obligation_id,t.id,kind,hash]);
}

export async function recordSyntheticSettlementHash(db, offline, session, {orderId, attemptId, hash}) {
  const {id:owner} = await requireOwner(db,session);
  check(typeof hash === "string" && txHash.test(hash), "invalid synthetic transaction hash");
  return isolatedTransaction(offline, async client => {
    const t = await attempt(client,owner,orderId,attemptId);
    check(!t.recorded_hash || t.recorded_hash === hash, "settlement hash conflict");
    if (!t.recorded_hash) await event(client,t,"recorded_hash",hash);
    return {mode:"synthetic",status:t.complete ? "fixture_verified" : "fixture_held"};
  });
}

export async function reconcileSyntheticSettlement(db, offline, session, {orderId, attemptId, gasPlan, observation}, sdk) {
  const {id:owner} = await requireOwner(db,session);
  return isolatedTransaction(offline, async client => {
    const t = await attempt(client,owner,orderId,attemptId);
    if (observation !== null) check(observation?.mode === "synthetic" && t.recorded_hash &&
      observation.expectedHash === t.recorded_hash, "synthetic observation must match its stored attempt hash");
    if (observation === null) {
      if (t.complete) return {mode:"synthetic",status:"fixture_verified"};
      await event(client,t,"unknown",t.recorded_hash);
      return {mode:"synthetic",status:"fixture_held"};
    }
    const a = await authority(client,owner,orderId,t.authorization_id);
    const envelope = boundEnvelope(a,gasPlan,{type:"payment_approval",ownerId:owner,digest:a.digest},t.created_at.getTime(),sdk);
    const proof = verifySyntheticReceipt(envelope,observation,sdk);
    if (t.complete) {
      check(proof.status==="verified-synthetic", "incomplete synthetic receipt");
      return {mode:"synthetic",status:"fixture_verified"};
    }
    if (proof.status === "unknown") {
      await event(client,t,"unknown",t.recorded_hash);
      return {mode:"synthetic",status:"fixture_held"};
    }
    const digest = sha256(JSON.stringify(["sewrelay:synthetic-transfer:v1",a.digest,t.recorded_hash,
      observation.canonicalBlock.hash,observation.canonicalBlock.number,proof.logIndex,proof.feeWei]));
    await client.query("SELECT sewrelay.append_synthetic_settlement_transfer($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [owner,orderId,t.obligation_id,t.id,t.recorded_hash,observation.canonicalBlock.hash,
        String(BigInt(observation.canonicalBlock.number)),String(BigInt(proof.logIndex)),proof.feeWei,digest]);
    return {mode:"synthetic",status:"fixture_verified"};
  });
}
