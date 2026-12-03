import { ValidationError } from "../../src/validation.ts";
import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { requireOwner } from "../foundation.ts";
import { isOrderId } from "../intake-input.ts";
import { GroundingError, hasInjectionClaim, LiveQuotationGroundingError, missingInformation, verifyLiveQuotationText, verifySuggestion,
  type GroundingRecord, type Failure, type ExtractionContext } from "./grounding.ts";
import { fixtureContract, liveQuotationFieldShape, parseFixtureOutput, parseLiveQuotationText, quotationRoles } from "./contract.ts";
import { containsWalletMaterial } from "./anthropic.ts";
import { configuredProvider, liveProviderByBinding, liveProviderById } from "./live-providers.ts";
import { maskExtractionInput, maskingVersion } from "./masking.ts";
import { detectsFixtureInjection, fixtureModel, fixturePromptHash, fixtureProvider, recordedFixture,
  runPreparedQuotationFixture, type ValidationAttempt } from "./provider.ts";
import { extractionTransaction, safeExtractionError } from "./transaction.ts";

type Database = Pick<Pool,"query">;
type Choice = "keep_business" | "mask_private";
type InputBinding = {rawHash:string; decisionSetHash:string; preparedInputHash:string; maskingVersion:string; promptHash:string};
const confirmation = "I confirm this value will be sent to an external AI model.";
const hash = (value:string) => createHash("sha256").update(value,"utf8").digest("hex");
const hashDecisionSet = (effective:unknown[]) => hash(JSON.stringify(["sewrelay-effective-decisions/v1",effective]));

async function lockOrder(db:Database, ownerId:string, orderId:string) {
  if (!isOrderId(orderId)) throw new Error("Review unavailable");
  const {rows:[row]} = await db.query("SELECT sewrelay.lock_sourcing_order($1,$2) AS locked",[ownerId,orderId]);
  if (!row?.locked) throw new Error("Review unavailable");
}

type RawQuote = {
  order_revision:number; quote_revision:number; raw_evidence_id:string|null;
  raw_text:string|null; raw_hash:string|null; recipient_reference:string|null;
};
async function currentQuote(db:Database, ownerId:string, orderId:string, quoteId:string) {
  const {rows:[quote]} = await db.query<RawQuote>(
    `SELECT o.revision AS order_revision,q.revision AS quote_revision,q.evidence_id AS raw_evidence_id,
            e.raw_text,e.sha256 AS raw_hash,q.recipient_reference
       FROM sewrelay.orders o
       JOIN LATERAL (SELECT * FROM sewrelay.quote_revisions WHERE (owner_id,order_id,id)=(o.owner_id,o.id,$3)
                      ORDER BY revision DESC LIMIT 1) q ON q.order_revision=o.revision
       LEFT JOIN sewrelay.quotation_evidence e ON (e.owner_id,e.order_id,e.quotation_id,e.id)=(o.owner_id,o.id,q.id,q.evidence_id)
      WHERE (o.owner_id,o.id)=($1,$2)`,[ownerId,orderId,quoteId],
  );
  return quote;
}

function verifiedRaw(quote:RawQuote) {
  if (quote.raw_text === null || !quote.raw_hash || hash(quote.raw_text) !== quote.raw_hash) {
    throw new Error("Raw evidence hash mismatch");
  }
  return quote.raw_text;
}

export async function startRawQuotationExtractionForSession(pool:Pool, token:unknown, request:{
  orderId:string; quoteId:string; expectedRevision:number; expectedQuoteRevision:number; fixtureId:string;
}) {
  return extractionTransaction(pool,async db => {
    const owner = await requireOwner(db,token);
    await lockOrder(db,owner.id,request.orderId);
    if (!isOrderId(request.quoteId)) throw new Error("Review unavailable");
    const scope = [owner.id,request.orderId,request.quoteId];
    const quote = await currentQuote(db,owner.id,request.orderId,request.quoteId);
    if (!quote || quote.order_revision !== request.expectedRevision || quote.quote_revision !== request.expectedQuoteRevision) {
      throw new Error("Review revision changed");
    }
    if (!quote.raw_evidence_id) return {status:"manual_fallback",reason:"raw_evidence_required",attempts:0} as const;
    const raw = verifiedRaw(quote);
    const live = liveProviderByBinding(request.fixtureId);
    if ((!live && recordedFixture(request.fixtureId)?.kind !== "quotation") || raw.length>8000) {
      return {status:"manual_fallback",reason:"unknown_fixture",attempts:0} as const;
    }
    if (detectsFixtureInjection(raw) || (live && containsWalletMaterial(raw))) return {status:"manual_fallback",reason:"injection_detected",attempts:0} as const;
    if (live && !await allowLive(db,owner.id,live.id)) throw new Error("Live extraction unavailable");
    const masked = maskExtractionInput(raw);
    const maskedHash = hash(masked.text);
    const key = [...scope,quote.order_revision,quote.quote_revision,request.fixtureId,maskingVersion];
    const {rows:[existing]} = await db.query<{evidence_id:string}>(
      `SELECT evidence_id FROM sewrelay.extraction_raw_inputs WHERE (owner_id,order_id,quote_id,order_revision,quote_revision,fixture_id,masking_version)
        =($1,$2,$3,$4,$5,$6,$7)`,key,
    );
    let evidenceId = existing?.evidence_id;
    if (!evidenceId) {
      const {rows:[evidence]} = await db.query<{id:string}>(
        `INSERT INTO sewrelay.extraction_input_evidence(owner_id,order_id,quote_id,order_revision,quote_revision,fixture_id,masking_version,masked_source,source_hash)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [...scope,quote.order_revision,quote.quote_revision,request.fixtureId.replace(/^synthetic-/,"synthetic-raw-"),maskingVersion,masked.text,maskedHash],
      );
      evidenceId = evidence!.id;
      await db.query(
        `INSERT INTO sewrelay.extraction_raw_inputs(owner_id,order_id,quote_id,order_revision,quote_revision,fixture_id,masking_version,
          evidence_id,raw_evidence_id,raw_hash,masked_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [...key,evidenceId,quote.raw_evidence_id,quote.raw_hash,maskedHash],
      );
    }
    return {status:masked.warning ? "held" : "ready_for_preparation",evidenceId,warning:masked.warning,attempts:0} as const;
  });
}


async function allowLive(db:Database,ownerId:string,providerId:string) {
  const active = configuredProvider(ownerId);
  if (active?.provider.id!==providerId) return null;
  const {rows:[choice]} = await db.query<{provider:string|null}>(
    "SELECT to_jsonb(consent)->>'provider' AS provider FROM sewrelay.extraction_consents consent WHERE owner_id=$1 ORDER BY id DESC LIMIT 1",[ownerId]);
  return choice?.provider===providerId ? active : null;
}

async function runLive(pool:Pool,db:Database,ownerId:string,providerId:string,runKey:string,text:string,context:ExtractionContext,
  record:(attempt:ValidationAttempt)=>void,ground:(number:number,rows:GroundingRecord[])=>void) {
  let attempts = 0;
  let reason:Failure = "provider_exhausted";
  const ledger = {
    async reserve(cap:number) {
      const statement = providerId==="openai" ? "SELECT sewrelay.reserve_openai_call($1,$2,$3) AS id" :
        "SELECT sewrelay.reserve_ai_call($1,$2,$3) AS id";
      const {rows:[row]} = await pool.query<{id:string|null}>(statement,[cap,runKey,attempts+1]);
      return row?.id ?? null;
    },
    async settle(id:string,cost:number) {
      await pool.query("SELECT sewrelay.settle_ai_call($1,$2)",[id,cost]);
    },
  };
  while (attempts<2) {
    const previously = attempts;
    let providerStatus:number|undefined;
    let providerRejection:ValidationAttempt["providerRejection"];
    let schemaValid:boolean|undefined;
    let usage:ValidationAttempt["usage"];
    const inspectSchema = providerId==="groq" || providerId==="openai";
    let diagnostic:ValidationAttempt["diagnostic"];
    let schemaShape:ValidationAttempt["schemaShape"];
    let field:ValidationAttempt["field"];
    let flagged = false;
    const audit = (outcome:ValidationAttempt["outcome"]) => record({
      number:attempts,output:"",outcome,recordedAt:new Date().toISOString(),
      ...(inspectSchema ? {flagged,
        ...(usage===undefined ? {} : {usage}),
        ...(field===undefined ? {} : {field}),
        ...(diagnostic===undefined ? {} : {diagnostic}),
        ...(schemaShape===undefined ? {} : {schemaShape}),
        ...(providerStatus===undefined ? {} : {providerStatus}),
        ...(providerRejection===undefined ? {} : {providerRejection}),
        ...(schemaValid===undefined ? {} : {schemaValid}),
      } : {}),
    });
    const active = await allowLive(db,ownerId,providerId);
    const response = active ? await active.provider.request(active.config,text,ledger,fetch,
      ()=>{attempts++;},status=>{providerStatus=status;},value=>{usage=value;},
      diagnostic=>{providerRejection=diagnostic;}) : null;
    if (previously===attempts) break;
    let output:unknown;
    let liveText:ReturnType<typeof parseLiveQuotationText>|undefined;
    let parsed = false;
    try {
      if (response===null) throw new GroundingError("provider_exhausted");
      if (inspectSchema) schemaValid = false;
      output = JSON.parse(response);
      parsed = true;
      flagged = hasInjectionClaim(output,detectsFixtureInjection);
      if (inspectSchema) {
        try {
          if (providerId==="openai") liveText = parseLiveQuotationText(output);
          else parseFixtureOutput(fixtureContract,"quotation",output);
          schemaValid = true;
        } catch (error) {
          if (providerId==="openai") {
            const issue = error instanceof ValidationError ? error.problem : "";
            if (error instanceof ValidationError) field = quotationRoles.find(role=>error.path===`suggestion.fields.${role}`);
            diagnostic = issue==="required data field" ? "schema_missing_field" :
              issue==="unexpected field" ? "schema_extra_field" : "schema_invalid_shape";
            if (!flagged && field && diagnostic==="schema_invalid_shape" &&
              ["synthetic-nigerian-quote","synthetic-usd-quote","synthetic-pidgin-stock"]
                .some(id=>recordedFixture(id)?.source===text)) {
              schemaShape = liveQuotationFieldShape(output,field);
            }
          }
          if (!flagged) throw new GroundingError("schema_invalid");
        }
      }
      if (flagged) throw new GroundingError("ungrounded_value");
      const suggestion = liveText ? verifyLiveQuotationText(text,liveText,context) : verifySuggestion("quotation",text,output,context);
      audit("accepted");
      ground(attempts,Object.entries(suggestion.fields).map(([field,claim],index) => ({
        field,claimIndex:index+1,outcome:"accepted",claimOutcome:"accepted",reasonCode:"exact_source_match",
        start:claim.start,end:claim.end,sourceText:claim.text,claimText:null,
      })));
      return {status:"suggested" as const,attempts,suggestion};
    } catch (error) {
      reason = error instanceof GroundingError ? error.code : parsed ? "schema_invalid" : "invalid_json";
      if (providerId==="openai" && flagged) diagnostic = "injection_flag";
      else if (providerId==="openai" && error instanceof LiveQuotationGroundingError) {
        field = error.field;
        diagnostic = error.category;
      }
      else if (providerId==="openai" && schemaValid) diagnostic = "grounding_rejected";
      audit(reason);
      if (response===null || (inspectSchema && flagged)) break;
    }
  }
  const guidance = missingInformation("quotation",text);
  return {status:"manual_fallback" as const,reason,attempts,...(guidance ? {guidance} : {})};
}

type Decision = {
  id:string; start:number; end:number; spanHash:string; choice:Choice;
  supersededDecisionId:string|null; externalAiConfirmation:string|null; recordedAt:Date;
};
const decisionFields = `d.id,d.span_start AS start,d.span_end AS end,d.span_hash AS "spanHash",d.choice,
  d.superseded_decision_id AS "supersededDecisionId",d.external_ai_confirmation AS "externalAiConfirmation",d.recorded_at AS "recordedAt"`;

async function load(db:Database, ownerId:string, orderId:string, evidenceId:string) {
  if (!isOrderId(orderId) || !isOrderId(evidenceId)) return null;
  const {rows:[binding]} = await db.query<{
    raw_evidence_id:string; raw_hash:string; masking_version:string; masked_hash:string;
    quote_id:string; order_revision:number; quote_revision:number; fixture_id:string;
  }>(`SELECT * FROM sewrelay.extraction_raw_inputs WHERE (owner_id,order_id,evidence_id)=($1,$2,$3)`,[ownerId,orderId,evidenceId]);
  if (!binding) return null;
  const quote = await currentQuote(db,ownerId,orderId,binding.quote_id);
  if (!quote || quote.order_revision !== binding.order_revision || quote.quote_revision !== binding.quote_revision ||
      quote.raw_evidence_id !== binding.raw_evidence_id) throw new Error("Review revision changed");
  const rawText = verifiedRaw(quote);
  if (hash(rawText) !== binding.raw_hash) throw new Error("Raw evidence hash mismatch");
  if (binding.masking_version !== maskingVersion) throw new Error("Fixture evidence changed");
  const masked = maskExtractionInput(rawText);
  if (hash(masked.text) !== binding.masked_hash || detectsFixtureInjection(rawText)) throw new Error("Fixture evidence changed");
  const {rows:decisions} = await db.query<Decision>(
    `SELECT ${decisionFields} FROM sewrelay.extraction_raw_decisions d
      WHERE (d.owner_id,d.evidence_id)=($1,$2)
        AND NOT EXISTS (SELECT 1 FROM sewrelay.extraction_raw_decisions newer WHERE newer.superseded_decision_id=d.id)
      ORDER BY d.span_start,d.span_end`,[ownerId,evidenceId],
  );
  const spans = masked.privateSpans.map(span => {
    const spanHash = hash(rawText.slice(span.start,span.end));
    const decision = decisions.find(d => d.start === span.start && d.end === span.end);
    if (decision && (decision.spanHash !== spanHash ||
      (span.kind === "phone" && decision.choice === "keep_business" && decision.externalAiConfirmation !== confirmation))) {
      throw new Error("Invalid owner decision");
    }
    return {...span,spanHash,decision};
  });
  if (decisions.length !== spans.filter(span => span.decision).length) throw new Error("Invalid owner decision");
  return {binding,quote,rawText,masked,spans,decisions};
}

export async function readRawQuotationReviewForSession(db:Database, token:unknown, orderId:string, evidenceId:string) {
  try {
    const owner = await requireOwner(db,token);
    const review = await load(db,owner.id,orderId,evidenceId);
    if (!review) return null;
    return {rawText:review.rawText,rawEvidenceId:review.binding.raw_evidence_id,rawHash:review.binding.raw_hash,
      maskingVersion:review.binding.masking_version,spans:review.spans,
      provider:liveProviderByBinding(review.binding.fixture_id)?.id ?? null};
  } catch (error) {
    throw safeExtractionError(error);
  }
}

export async function recordRawQuotationDecisionForSession(pool:Pool, token:unknown, request:{
  orderId:string; evidenceId:string; rawEvidenceId:string; rawHash:string; maskingVersion:string;
  start:number; end:number; spanHash:string; choice:Choice; supersededDecisionId?:string; externalAiConfirmation?:string;
}) {
  return extractionTransaction(pool,async db => {
    const owner = await requireOwner(db,token);
    await lockOrder(db,owner.id,request.orderId);
    const review = await load(db,owner.id,request.orderId,request.evidenceId);
    if (!review) throw new Error("Review unavailable");
    const {binding} = review;
    const span = review.spans.find(item => item.start===request.start && item.end===request.end);
    if (!span || span.spanHash!==request.spanHash || binding.raw_evidence_id!==request.rawEvidenceId ||
        binding.raw_hash!==request.rawHash || binding.masking_version!==request.maskingVersion ||
        (request.choice!=="keep_business" && request.choice!=="mask_private")) throw new Error("Invalid owner decision");
    const disclosure = request.externalAiConfirmation ?? null;
    if (span.kind==="phone" && request.choice==="keep_business") {
      if (disclosure!==confirmation) throw new Error("External AI confirmation required");
    } else if (disclosure!==null) throw new Error("Invalid owner decision");
    const superseded = request.supersededDecisionId ?? null;
    const latest = span.decision;
    if (latest?.choice===request.choice && latest.externalAiConfirmation===disclosure &&
        (superseded===latest.supersededDecisionId || superseded===latest.id)) return latest;
    if (superseded!==(latest?.id ?? null)) throw new Error("Invalid decision supersession");
    const {rows:[saved]} = await db.query<Decision>(
      `INSERT INTO sewrelay.extraction_raw_decisions AS d (owner_id,evidence_id,raw_evidence_id,raw_hash,masking_version,
         span_start,span_end,span_hash,choice,superseded_decision_id,external_ai_confirmation)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING ${decisionFields}`,
      [owner.id,request.evidenceId,binding.raw_evidence_id,binding.raw_hash,binding.masking_version,
       span.start,span.end,span.spanHash,request.choice,superseded,disclosure],
    );
    return saved!;
  });
}

function prepare(review:NonNullable<Awaited<ReturnType<typeof load>>>):
  {status:"held";remaining:number} | ({status:"ready";text:string} & InputBinding) {
  const remaining = review.spans.filter(span => span.kind==="ambiguous" && !span.decision).length;
  if (remaining) return {status:"held" as const,remaining};
  let text = review.masked.text;
  for (const span of review.spans) {
    if (span.decision?.choice==="keep_business") text = text.slice(0,span.start)+span.value+text.slice(span.end);
  }
  const effective = review.decisions.map(d => [d.start,d.end,d.spanHash,d.choice,d.id,d.externalAiConfirmation]);
  const decisionSetHash = hashDecisionSet(effective);
  return {status:"ready" as const,text,decisionSetHash,preparedInputHash:hash(text),rawHash:review.binding.raw_hash,
    maskingVersion:review.binding.masking_version,promptHash:liveProviderByBinding(review.binding.fixture_id)?.promptHash ?? fixturePromptHash};
}

export async function prepareRawQuotationInputForSession(pool:Pool, token:unknown, orderId:string, evidenceId:string) {
  return extractionTransaction(pool,async db => {
    const owner = await requireOwner(db,token);
    await lockOrder(db,owner.id,orderId);
    const review = await load(db,owner.id,orderId,evidenceId);
    if (!review) throw new Error("Review unavailable");
    return prepare(review);
  });
}

export async function processRawQuotationFixtureForSession(pool:Pool, token:unknown,
  request:{orderId:string; evidenceId:string} & Partial<InputBinding>) {
  return extractionTransaction(pool,async db => {
    const owner = await requireOwner(db,token);
    await lockOrder(db,owner.id,request.orderId);
    const review = await load(db,owner.id,request.orderId,request.evidenceId);
    if (!review) throw new Error("Review unavailable");
    const live = liveProviderByBinding(review.binding.fixture_id);
    if (live && !await allowLive(db,owner.id,live.id)) throw new Error("Live extraction unavailable");
    const prepared = prepare(review);
    if (prepared.status==="held") return {...prepared,attempts:0};
    const {text,status:_,...integrity} = prepared;
    if ((Object.keys(integrity) as (keyof typeof integrity)[]).some(key => integrity[key]!==request[key])) {
      throw new Error("Prepared input changed");
    }
    const key = [owner.id,request.evidenceId,integrity.decisionSetHash,integrity.preparedInputHash,integrity.promptHash];
    const {rows:[previous]} = await db.query<{id:string;attempts:number;outcome:string;reason:string|null}>(
      `SELECT id,attempts,outcome,reason FROM sewrelay.extraction_raw_runs
        WHERE (owner_id,evidence_id,decision_set_hash,prepared_input_hash,prompt_hash)=($1,$2,$3,$4,$5)`,key,
    );
    if (previous) return {...previous,...integrity};
    const {binding,quote,rawText} = review;
    const attemptLog: ValidationAttempt[] = [];
    const grounding = new Map<number,GroundingRecord[]>();
    const context = {orderId:request.orderId,orderRevision:binding.order_revision,quoteId:binding.quote_id,
      recipientReference:quote.recipient_reference,sourceReference:request.evidenceId};
    const record = (attempt:ValidationAttempt) => attemptLog.push(attempt);
    const ground = (number:number,rows:GroundingRecord[]) => grounding.set(number,rows);
    const result = live ? await runLive(pool,db,owner.id,live.id,hash(JSON.stringify(key)),text,context,record,ground) :
      runPreparedQuotationFixture(binding.fixture_id,rawText,text,context,record,ground).result;
    const provider = live?.id ?? fixtureProvider;
    const model = live?.model ?? fixtureModel;
    const reason = result.status==="manual_fallback" ? result.reason : null;
    const {rows:[saved]} = await db.query<{id:string}>(
      `INSERT INTO sewrelay.extraction_raw_runs(owner_id,evidence_id,decision_set_hash,prepared_input_hash,prompt_hash,
         raw_evidence_id,raw_hash,masking_version,attempts,outcome,reason)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [...key,binding.raw_evidence_id,integrity.rawHash,integrity.maskingVersion,result.attempts,result.status,reason],
    );
    await db.query(
      `INSERT INTO sewrelay.extraction_raw_run_evidence(owner_id,run_id,prepared_input_hash,prompt_hash,attempt_count,outcome,
        provider,model,prepared_input,attempt_log,suggestion,guidance) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [owner.id,saved!.id,integrity.preparedInputHash,integrity.promptHash,result.attempts,result.status,
       provider,model,text,JSON.stringify(attemptLog),result.status==="suggested" ? result.suggestion : null,
       "guidance" in result ? result.guidance : null],
    );
    for (const attempt of attemptLog) {
      await db.query(
        `INSERT INTO sewrelay.extraction_raw_attempts(owner_id,run_id,evidence_id,prompt_hash,attempt_count,provider,model,
          attempt_number,outcome,error_code,sanitized_output,recorded_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [owner.id,saved!.id,request.evidenceId,integrity.promptHash,result.attempts,provider,model,
         attempt.number,attempt.outcome,attempt.outcome==="accepted" ? null : attempt.outcome,attempt.output,attempt.recordedAt],
      );
      for (const claim of grounding.get(attempt.number) ?? []) {
        await db.query(
          `INSERT INTO sewrelay.extraction_raw_grounding(owner_id,run_id,attempt_number,field,outcome,span_start,span_end,
            source_text,claim_index,claim_outcome,reason_code,claim_text) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [owner.id,saved!.id,attempt.number,claim.field,claim.outcome,claim.start,claim.end,claim.sourceText,
           claim.claimIndex,claim.claimOutcome,claim.reasonCode,claim.claimText],
        );
      }
    }
    return {id:saved!.id,attempts:result.attempts,outcome:result.status,reason,...integrity};
  });
}

// Private owner review, including receipts for superseded decisions and historical revisions.
export async function readExtractionRunForSession(db:Database, token:unknown, orderId:string, runId:string) {
  try {
    const owner = await requireOwner(db,token);
    if (!isOrderId(orderId) || !isOrderId(runId)) return null;
    const {rows:[run]} = await db.query(
      `SELECT r.id,r.evidence_id AS "evidenceId",r.raw_evidence_id AS "rawEvidenceId",r.raw_hash AS "rawHash",
        b.order_revision AS "orderRevision",b.quote_id AS "quoteId",b.quote_revision AS "quoteRevision",
        r.masking_version AS "maskingVersion",r.decision_set_hash AS "decisionSetHash",
        r.prepared_input_hash AS "preparedInputHash",r.prompt_hash AS "promptHash",r.attempts,r.outcome,r.reason,
        (o.revision=b.order_revision) AS "currentOrder",
        (q.revision=b.quote_revision AND q.order_revision=b.order_revision AND q.evidence_id=r.raw_evidence_id) AS "currentQuote",
        decisions.effective AS "effectiveDecisions",
        r.recorded_at AS "recordedAt",CASE WHEN e.run_id IS NOT NULL THEN jsonb_build_object(
          'preparedInput',e.prepared_input,'provider',e.provider,'model',e.model,'attemptLog',e.attempt_log,
          'suggestion',e.suggestion,'guidance',e.guidance,'recordedAt',e.recorded_at,
          'attemptRecords',attempts.records) END AS details
       FROM sewrelay.extraction_raw_runs r
       JOIN sewrelay.extraction_raw_inputs b ON (b.owner_id,b.evidence_id)=(r.owner_id,r.evidence_id)
       JOIN sewrelay.orders o ON (o.owner_id,o.id)=(b.owner_id,b.order_id)
       LEFT JOIN LATERAL (
         SELECT revision,order_revision,evidence_id FROM sewrelay.quote_revisions
          WHERE (owner_id,order_id,id)=(b.owner_id,b.order_id,b.quote_id) ORDER BY revision DESC LIMIT 1
       ) q ON true
       CROSS JOIN LATERAL (
         SELECT coalesce(jsonb_agg(jsonb_build_array(d.span_start,d.span_end,d.span_hash,d.choice,d.id,d.external_ai_confirmation)
           ORDER BY d.span_start,d.span_end),'[]'::jsonb) AS effective
           FROM sewrelay.extraction_raw_decisions d WHERE (d.owner_id,d.evidence_id)=(r.owner_id,r.evidence_id)
             AND NOT EXISTS (SELECT 1 FROM sewrelay.extraction_raw_decisions newer WHERE newer.superseded_decision_id=d.id)
       ) decisions
       LEFT JOIN sewrelay.extraction_raw_run_evidence e ON (e.owner_id,e.run_id)=(r.owner_id,r.id)
       CROSS JOIN LATERAL (
         SELECT coalesce(jsonb_agg(jsonb_build_object('runId',a.run_id,'evidenceId',a.evidence_id,'promptHash',a.prompt_hash,
           'provider',a.provider,'model',a.model,'number',a.attempt_number,'outcome',a.outcome,'errorCode',a.error_code,
           'sanitizedOutput',a.sanitized_output,'recordedAt',a.recorded_at,'grounding',claims.records)
           ORDER BY a.attempt_number),'[]'::jsonb) AS records
         FROM sewrelay.extraction_raw_attempts a
         CROSS JOIN LATERAL (
           SELECT coalesce(jsonb_agg(jsonb_build_object('field',g.field,'outcome',g.outcome,'start',g.span_start,
             'end',g.span_end,'sourceText',g.source_text,'claimIndex',g.claim_index,'claimOutcome',g.claim_outcome,
             'reasonCode',g.reason_code,'claimText',g.claim_text) ORDER BY g.claim_index,g.field),'[]'::jsonb) AS records
           FROM sewrelay.extraction_raw_grounding g
           WHERE (g.owner_id,g.run_id,g.attempt_number)=(a.owner_id,a.run_id,a.attempt_number)
         ) claims
         WHERE (a.owner_id,a.run_id)=(r.owner_id,r.id)
       ) attempts
       WHERE (r.owner_id,b.order_id,r.id)=($1,$2,$3)`,[owner.id,orderId,runId],
    );
    if (!run) return null;
    const {currentOrder,currentQuote,effectiveDecisions,...record} = run;
    if (record.details && hash(record.details.preparedInput)!==record.preparedInputHash) throw new Error("Prepared input changed");
    let statusReason = "unchanged";
    if (!currentOrder) statusReason = "order_revision_changed";
    else if (!currentQuote) statusReason = "quotation_revision_changed";
    else if (hashDecisionSet(effectiveDecisions)!==record.decisionSetHash) statusReason = "decision_set_changed";
    else if (record.maskingVersion!==maskingVersion) statusReason = "masking_version_changed";
    else if (record.promptHash!==(liveProviderById(record.details?.provider)?.promptHash ?? fixturePromptHash)) statusReason = "prompt_hash_changed";
    return {...record,status:statusReason==="unchanged" ? "current" : "superseded",statusReason};
  } catch (error) {
    throw safeExtractionError(error);
  }
}
