import { createHash, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { requireOwner } from "../foundation.ts";
import { readOwnerOrder, reviseQuoteForSession, type QuoteDetail } from "../intake.ts";
import { atomicAmount, displayAmount, isOrderId } from "../intake-input.ts";
import { configuredProvider } from "./live-providers.ts";
import { detectsFixtureInjection, quotationFixtureOptions, recordedFixture, type ValidationAttempt } from "./provider.ts";
import { prepareRawQuotationInputForSession, processRawQuotationFixtureForSession, readExtractionRunForSession,
  readRawQuotationReviewForSession, recordRawQuotationDecisionForSession, startRawQuotationExtractionForSession } from "./service.ts";
import { ExtractionReviewError, extractionTransaction } from "./transaction.ts";
export { ExtractionReviewError } from "./transaction.ts";

type Database = Pick<Pool,"query">;
export const extractionCommands = ["consent-local","consent-manual","start","span","run","field","save","draft-sent"] as const;
export const phoneDisclosure = "I confirm this value will be sent to an external AI model.";
const consentVersion = "extraction-consent/v1";
export const reviewFields = {materials:"Materials",labor:"Labor",availability:"Availability",delivery:"Delivery deadline",
  validFrom:"Valid from",expires:"Expiry"} as const;
type Field = keyof typeof reviewFields;
type Claim = {start:number;end:number;text:string;value:string};
type Attempt = {number:number;sanitizedOutput:string;grounding:{
  field:string;outcome:string;claimIndex:number;claimOutcome:string|null;reasonCode:string|null;claimText:string|null;
}[]};
type Run = {id:string; evidenceId:string; rawEvidenceId:string; rawHash:string; quoteId:string; quoteRevision:number;
  status:string; statusReason:string; reason:string|null; outcome:string; details:null|{
    provider:string; preparedInput:string; suggestion:null|{fields:Partial<Record<Field,Claim>>; values:{currency:string;decimals:number}};
    guidance:null|{missing:{field:Field;basis:string}[];draftSupplierMessage:string|null};
    attemptLog?:ValidationAttempt[]; attemptRecords?:Attempt[];
  }};
type Decision = {field:Field;choice:"accept"|"edit"|"reject";manual_value:string|null;recorded_at:Date};

function stop(message:string):never { throw new ExtractionReviewError(message); }
const short = (form:FormData,key:string) => {
  const value = form.get(key);
  return typeof value==="string" && value.length<=128 ? value : "";
};

async function consent(db:Database,owner:string) {
  const {rows:[entry]} = await db.query<{choice:string;version:string;provider:string|null;recorded_at:Date}>(
    "SELECT choice,version,to_jsonb(consent)->>'provider' AS provider,recorded_at FROM sewrelay.extraction_consents consent WHERE owner_id=$1 ORDER BY id DESC LIMIT 1",[owner]);
  return entry ?? null;
}

async function scope(db:Database,owner:string,orderId:string,quoteId:string) {
  if (!isOrderId(orderId) || !isOrderId(quoteId)) stop("Quotation unavailable.");
  const record = await readOwnerOrder(db,owner,orderId);
  const quote = record?.quotes.find(row=>row.id===quoteId);
  if (!record || !quote) stop("Quotation unavailable.");
  return {record,quote};
}

async function reviewDecisions(db:Database,owner:string,runId:string) {
  return (await db.query<Decision>(
    `SELECT DISTINCT ON (field) field,choice,manual_value,recorded_at
       FROM sewrelay.extraction_field_reviews WHERE (owner_id,run_id)=($1,$2) ORDER BY field,id DESC`,[owner,runId],
  )).rows;
}

function groundedClaim(run:Run,source:string,field:Field) {
  const claim = run.details?.suggestion?.fields[field];
  return claim && claim.start>=0 && claim.end>claim.start &&
    source.slice(claim.start,claim.end)===claim.text && !claim.text.includes("*") ? claim : null;
}

async function boundEvidence(db:Database,owner:string,orderId:string,quoteId:string,evidenceId:string) {
  if (!isOrderId(evidenceId)) stop("Review evidence unavailable.");
  const {rowCount} = await db.query(
    "SELECT 1 FROM sewrelay.extraction_raw_inputs WHERE (owner_id,order_id,quote_id,evidence_id)=($1,$2,$3,$4)",
    [owner,orderId,quoteId,evidenceId]);
  if (!rowCount) stop("Review evidence unavailable.");
}

export async function readExtractionWorkspace(db:Pool,token:unknown,orderId:string,quoteId:string,evidenceId:string,runId:string) {
  const owner = await requireOwner(db,token);
  const {record,quote} = await scope(db,owner.id,orderId,quoteId);
  const consentRecord = await consent(db,owner.id);
  const runs = (await db.query<{id:string;recorded_at:Date}>(
    `SELECT r.id,r.recorded_at FROM sewrelay.extraction_raw_runs r JOIN sewrelay.extraction_raw_inputs b
       ON (r.owner_id,r.evidence_id)=(b.owner_id,b.evidence_id)
      WHERE (b.owner_id,b.order_id,b.quote_id)=($1,$2,$3) ORDER BY r.recorded_at DESC,r.id`,[owner.id,orderId,quoteId])).rows;
  let run:Run|null = null;
  let reviewIssue:"run"|"privacy"|null = null;
  if (runId) {
    run = await readExtractionRunForSession(db,token,orderId,runId) as Run|null;
    if (run?.quoteId!==quoteId) {
      run = null;
      reviewIssue = "run";
    }
  }
  const saved = run ? [quote,...record.quoteHistory].find(item=>item.id===quoteId && item.revision===run?.quoteRevision) : quote;
  let source = saved?.source_text ?? "";
  if (run && (run.rawEvidenceId!==saved?.evidence_id || createHash("sha256").update(source,"utf8").digest("hex")!==run.rawHash)) {
    run = null;
    source = quote.source_text ?? "";
    reviewIssue = "run";
  }
  let ambiguity = null;
  let prepared = null;
  if (evidenceId && !run && !reviewIssue) {
    try {
      await boundEvidence(db,owner.id,orderId,quoteId,evidenceId);
      ambiguity = await readRawQuotationReviewForSession(db,token,orderId,evidenceId);
      prepared = await prepareRawQuotationInputForSession(db,token,orderId,evidenceId);
    } catch {
      ambiguity = null;
      reviewIssue = "privacy";
    }
  }
  const decisions = run ? await reviewDecisions(db,owner.id,run.id) : [];
  const claims = Object.fromEntries((Object.keys(reviewFields) as Field[]).map(field=>[field,run ? groundedClaim(run,source,field) : null]));
  const sent = run ? (await db.query<{recorded_at:Date}>(
    "SELECT recorded_at FROM sewrelay.extraction_draft_acknowledgments WHERE (owner_id,run_id)=($1,$2)",[owner.id,run.id],
  )).rows[0]?.recorded_at : undefined;
  return {record,quote,source,consent:consentRecord,run,runs,ambiguity,prepared,decisions,claims,sent,reviewIssue,
    blockedSupplierInput:!run && detectsFixtureInjection(source),
    preparedProvider:ambiguity?.provider ?? null, liveAvailable:configuredProvider(owner.id)?.provider.id ?? null, fixtureOptions:quotationFixtureOptions(quote.source_text ?? "")};
}

function dateInput(value:Date) { return value.toISOString().slice(0,16); }
function checkField(field:Field,value:string,quote:QuoteDetail) {
  if (field==="materials" || field==="labor") atomicAmount(value,quote.decimals);
  else if (field==="availability") {
    if (!["available","unavailable","unknown"].includes(value)) stop("Enter a valid availability.");
  } else if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) stop("Enter a date and time in UTC.");
}

function acceptedValue(run:Run,source:string,field:Field,quote:QuoteDetail) {
  const claim = groundedClaim(run,source,field);
  if (!claim) stop("Not found in text. Enter a manual correction.");
  if (field==="materials" || field==="labor") {
    const values = run.details!.suggestion!.values;
    if (values.currency!==quote.currency) stop("The suggested currency differs. Enter the cost manually in the saved currency.");
    return displayAmount(claim.value,values.decimals);
  }
  if (field==="availability") return claim.value;
  return dateInput(new Date(Number(claim.value)));
}

const publicFailures = new Set(["Invalid owner decision","External AI confirmation required","Invalid decision supersession",
  "Review revision changed","Prepared input changed","Live extraction unavailable"]);

export async function mutateExtractionForSession(pool:Pool,token:unknown,form:FormData) {
  const owner = await requireOwner(pool,token);
  const orderId = short(form,"Order"), quoteId = short(form,"Quote"), command = short(form,"Command");
  const {record,quote} = await scope(pool,owner.id,orderId,quoteId);
  let evidenceId = short(form,"Evidence"), runId = short(form,"Run");
  const result = () => ({orderId,quoteId,evidenceId,runId,command});
  if (command==="consent-local" || command==="consent-manual") {
    const requested = command==="consent-local" ? short(form,"External provider") : "";
    const active = requested ? configuredProvider(owner.id) : null;
    if (requested && active?.provider.id!==requested) stop("Live extraction unavailable. Use manual entry.");
    const live = active?.provider.id;
    await pool.query("INSERT INTO sewrelay.extraction_consents(owner_id,version,choice) VALUES($1,$2,$3)",
      [owner.id,live ? live+"-consent/v1" : consentVersion,live ? live+"_live" : command==="consent-local" ? "local_fixture" : "manual_entry"]);
    return result();
  }
  if (command==="start" || command==="span" || command==="run") {
    const saved = await consent(pool,owner.id);
    const active = configuredProvider(owner.id)?.provider;
    const live = active && saved?.provider===active.id ? active : null;
    if (!live && saved?.choice!=="local_fixture") stop("Record local fixture consent first, or use manual entry.");
    if (record.order.state!=="sourcing" || quote.order_revision!==record.order.revision) stop("Use the current sourcing quotation.");
    if (command==="start") {
      const fixtureId = live ? live.binding : short(form,"Fixture");
      if (quote.source_text && detectsFixtureInjection(quote.source_text)) stop("Possible injection in the supplier text. Use manual entry.");
      if (!live && recordedFixture(fixtureId)?.source!==quote.source_text) stop("No matching recorded fixture. Use manual entry.");
      const opened = await startRawQuotationExtractionForSession(pool,token,{orderId,quoteId,expectedRevision:record.order.revision,
        expectedQuoteRevision:quote.revision,fixtureId});
      if (!("evidenceId" in opened)) stop("This quotation could not be prepared. Use manual entry.");
      evidenceId = opened.evidenceId;
      runId = "";
      return result();
    }
    await boundEvidence(pool,owner.id,orderId,quoteId,evidenceId);
    try {
      if (command==="span") {
        const choice = short(form,"Choice");
        if (choice!=="keep_business" && choice!=="mask_private") stop("Choose how to handle this value.");
        await recordRawQuotationDecisionForSession(pool,token,{orderId,evidenceId,rawEvidenceId:short(form,"Raw evidence"),
          rawHash:short(form,"Raw hash"),maskingVersion:short(form,"Masking version"),start:Number(short(form,"Start")),
          end:Number(short(form,"End")),spanHash:short(form,"Span hash"),choice,
          ...(short(form,"Previous decision") ? {supersededDecisionId:short(form,"Previous decision")} : {}),
          ...(short(form,"External confirmation")==="yes" ? {externalAiConfirmation:phoneDisclosure} : {})});
      } else {
        const processed = await processRawQuotationFixtureForSession(pool,token,{orderId,evidenceId,
          rawHash:short(form,"Raw hash"),maskingVersion:short(form,"Masking version"),promptHash:short(form,"Prompt hash"),
          decisionSetHash:short(form,"Decision set hash"),preparedInputHash:short(form,"Prepared input hash")});
        if ("status" in processed && processed.status==="held") stop("Resolve all ambiguous values or use manual entry.");
        if (!("id" in processed)) stop("The prepared input changed. Review it again.");
        runId = processed.id;
      }
    } catch (error) {
      if (error instanceof ExtractionReviewError) throw error;
      if (error instanceof Error && publicFailures.has(error.message)) stop(error.message);
      stop("Review evidence changed. Open the current quotation.");
    }
    return result();
  }

  if (command!=="field" && command!=="save" && command!=="draft-sent") stop("Unknown review action.");
  // Keep the run check, review write and validated quotation revision under the same order lock.
  return extractionTransaction(pool,async db=>{
    try {
      const {rows:[locked]} = await db.query("SELECT sewrelay.lock_sourcing_order($1,$2) AS locked",[owner.id,orderId]);
      if (!locked?.locked) stop("Order unavailable.");
      const current = await scope(db,owner.id,orderId,quoteId);
      const run = await readExtractionRunForSession(db,token,orderId,runId) as Run|null;
      if (!run || run.quoteId!==quoteId) stop("Review run unavailable.");
      if (run.status!=="current" || run.quoteRevision!==current.quote.revision) stop("This run is superseded. Review the current quotation.");
      const q = current.quote;
      const source = q.source_text ?? "";
      if (command==="draft-sent") {
        if (!run.details?.guidance?.draftSupplierMessage) stop("No supplier draft is available.");
        await db.query("INSERT INTO sewrelay.extraction_draft_acknowledgments(owner_id,run_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [owner.id,run.id]);
        return result();
      }
      if (current.record.order.state!=="sourcing") stop("Quotation revisions are available in Sourcing.");
      if (command==="field") {
        const field = short(form,"Field") as Field;
        const choice = short(form,"Choice");
        if (!Object.hasOwn(reviewFields,field)) stop("Unknown review field.");
        if (choice!=="accept" && choice!=="edit" && choice!=="reject") stop("Choose accept, edit or reject.");
        const manual = choice==="edit" ? short(form,"Value").trim() : null;
        if (choice==="accept") checkField(field,acceptedValue(run,source,field,q),q);
        if (choice==="edit") {
          if (!manual || manual.length>80) stop("Enter a manual value.");
          checkField(field,manual,q);
        }
        await db.query("INSERT INTO sewrelay.extraction_field_reviews(owner_id,run_id,field,choice,manual_value) VALUES($1,$2,$3,$4,$5)",
          [owner.id,run.id,field,choice,manual]);
        return result();
      }
      const selected = (await reviewDecisions(db,owner.id,run.id)).filter(entry=>entry.choice!=="reject");
      if (!selected.length) stop("Accept a grounded field or add a manual correction first.");
      const revision = new FormData();
      const values = {"Request key":randomUUID(),"Record ID":orderId,"Revision":String(current.record.order.revision),
        "State version":String(current.record.order.state_version),"Quotation record ID":q.id,"Quote revision":String(q.revision),
        "Supplier reference":q.supplier_reference,"Quotation identifier":q.reference,"Recipient reference":q.recipient_reference,
        Currency:q.currency,Decimals:String(q.decimals),Materials:displayAmount(q.materials,q.decimals),Labor:displayAmount(q.labor,q.decimals),
        Availability:q.availability,"Delivery deadline":dateInput(q.delivery_deadline),"Source date":q.source_date,
        "Valid from":dateInput(q.valid_from),Expiry:dateInput(q.expires_at),"Evidence reference":q.source_evidence,
        "Unresolved fields":q.unresolved_fields.join("\n"),"Forwarded quotation":"","Manual confirmation":"confirmed"};
      for (const [key,value] of Object.entries(values)) revision.set(key,value);
      for (const entry of selected) revision.set(reviewFields[entry.field],entry.manual_value ?? acceptedValue(run,source,entry.field,q));
      await reviseQuoteForSession(db,token,revision);
      return result();
    } catch (error) {
      if (error instanceof ExtractionReviewError) throw error;
      stop("The quotation values were not saved. Check the entries and current revision.");
    }
  });
}
