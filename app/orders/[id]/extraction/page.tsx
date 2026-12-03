import Link from "next/link";
import { notFound } from "next/navigation";
import { database } from "../../../../server/db";
import { ExtractionReviewError, phoneDisclosure, readExtractionWorkspace, reviewFields } from "../../../../server/extraction/owner-review";
import { Banner, ButtonLink, Card, Chip, Field } from "../../../ui/components";
import { formatTime } from "../../../ui/format";
import { MutationForm } from "../../forms";
import { extractionAction } from "../../extraction-action";
import { CopyDraft } from "../../extraction-copy";
import { ownerSession, Workspace } from "../../workspace";
import styles from "./review.module.css";

type Span = {start:number;end:number;warning?:boolean};

const supersessionReasons:ReadOnlyRecord = {
  quotation_revision_changed:"A newer quotation revision is available.",
  order_revision_changed:"The order revision changed.",
  decision_set_changed:"The recorded privacy decisions changed.",
  masking_version_changed:"The masking rules changed.",
  prompt_hash_changed:"The processing contract changed.",
};
type ReadOnlyRecord = Readonly<Record<string,string>>;
const claimReasons:ReadOnlyRecord = {
  possible_injection:"Instruction-like content",
  masked_source:"The corresponding source value was masked",
  ungrounded_value:"The attempt did not verify this claim against the source",
  missing_field:"The attempt was missing a required field",
  contradictory_field:"The attempt contained contradictory information",
  schema_invalid:"The attempt failed structured validation",
  unsupported_value:"The attempt contained an unsupported value",
  mixed_currency:"The attempt mixed currencies",
  unrecognized_field:"The claim used an unrecognized field",
};

function PlainSource({text,spans=[]}:{text:string;spans?:Span[]}) {
  let end = 0;
  const chunks = [...spans].sort((a,b)=>a.start-b.start).flatMap(span=>{
    if (span.start<end || span.start<0 || span.end<=span.start || span.end>text.length) return [];
    const before = text.slice(end,span.start);
    end = span.end;
    return [<span key={"plain-"+span.start}>{before}</span>,
      <mark key={"mark-"+span.start} className={span.warning ? styles.ambiguous : undefined}>{text.slice(span.start,span.end)}</mark>];
  });
  return <pre className={styles.source}>{chunks}{text.slice(end)}</pre>;
}

function ReviewForm({button,fields,children}:{button:string;fields:Record<string,string>;children?:React.ReactNode}) {
  return <MutationForm action={extractionAction} button={button}>
    {Object.entries(fields).map(([name,value])=><input key={name} type="hidden" name={name} value={value} />)}
    {children}
  </MutationForm>;
}

export default async function ExtractionPage({params,searchParams}:{
  params:Promise<{id:string}>;searchParams:Promise<{quote?:string; evidence?:string; run?:string; screen?:string; saved?:string}>;
}) {
  const token = await ownerSession();
  const {id} = await params;
  const query = await searchParams;
  let view;
  try {
    view = await readExtractionWorkspace(database(),token,id,query.quote ?? "",query.evidence ?? "",query.run ?? "");
  } catch (error) {
    if (error instanceof ExtractionReviewError) notFound();
    throw error;
  }
  const {quote,record,run,runs,source,ambiguity,prepared,claims,decisions,fixtureOptions,reviewIssue,blockedSupplierInput} = view;
  const href = (extra:Record<string,string>={})=>"/orders/"+id+"/extraction?"+new URLSearchParams({quote:quote.id,...extra});
  const selection = {...(ambiguity && query.evidence ? {evidence:query.evidence}:{}),...(run ? {run:run.id}:{})};
  const fields = {Order:id,Quote:quote.id,Evidence:query.evidence ?? "",Run:run?.id ?? ""};
  const editLink = "/orders/"+id+"/quotation?edit="+quote.id;
  const local = view.consent?.choice==="local_fixture";
  const providerName = (id:unknown) => id==="openai" ? "OpenAI" : id==="groq" ? "Groq" : id==="anthropic" ? "Anthropic" : null;
  const availableProvider = providerName(view.liveAvailable);
  const consentProvider = providerName(view.consent?.provider);
  const live = !!availableProvider && view.consent?.provider===view.liveAvailable;
  const preparedProvider = providerName(view.preparedProvider);
  const runProvider = providerName(run?.details?.provider);
  const canRun = preparedProvider ? live && view.preparedProvider===view.liveAvailable : local;
  const current = run?.status==="current" && record.order.state==="sourcing";
  const canPrepare = record.order.state==="sourcing" && quote.order_revision===record.order.revision;
  const manualAlternative = <ButtonLink href={editLink} tone="quiet">Use manual entry</ButtonLink>;
  const draft = run?.details?.guidance?.draftSupplierMessage;
  const attempts = run?.details?.attemptRecords ?? [];
  const liveAudit = (runProvider==="Groq" || runProvider==="OpenAI") ? run?.details?.attemptLog : undefined;
  const flagged = liveAudit?.some(attempt=>attempt.flagged===true) || attempts.some(attempt=>attempt.grounding.some(claim=>claim.claimOutcome==="possible_injection"));
  if (query.screen==="consent") return <Workspace>
    <nav aria-label="Review links" className={styles.nav}><Link href={href(selection)}>Back to extraction review</Link>{manualAlternative}</nav>
    <h1>Extraction consent</h1>
    <p className={styles.intro}>Choose whether to process this quotation locally with recorded fixtures or enter its values yourself.</p>
    <div className={styles.stack}>
      <Card aria-label="What may be processed"><h2>What may be processed</h2>
        <p>Prepared quotation text can contain costs, availability and dates. Your original quotation stays in private owner evidence. Recognized private information is masked, and ambiguous values wait for your decision.</p>
        <h2>Your choice</h2><p>You can change this choice or use manual entry. You review every suggestion before saving a quotation revision.</p>
        <h2>External AI disclosure</h2><p>{availableProvider ? `The third party ${availableProvider} processes the prepared quotation text after masking and your review. Use manual entry to keep the text local.` : "External processing is unavailable."}</p>
        {view.consent ? <Banner>{local ? "Local fixture processing allowed" : consentProvider ? consentProvider+" processing consent recorded" : "Manual entry selected"}. Recorded {formatTime(view.consent.recorded_at)} · {view.consent.version}</Banner> :
          <Banner>No consent choice recorded. Choose local fixture processing or manual entry below.</Banner>}
        {view.liveAvailable==="openai" && <p>OpenAI does not use API data for training by default. Abuse monitoring content may be retained for up to 30 days, subject to exceptions. Response storage is disabled. Zero Data Retention requires OpenAI approval.</p>}
        <div className={styles.choices}>
          <ReviewForm button="Allow local fixture processing" fields={{...fields,Command:"consent-local"}} />
          {availableProvider && <ReviewForm button={`Allow ${availableProvider} processing`} fields={{...fields,Command:"consent-local","External provider":view.liveAvailable ?? ""}} />}
          <ReviewForm button="Choose manual entry" fields={{...fields,Command:"consent-manual"}} />
        </div>
      </Card>
    </div>
  </Workspace>;

  const spans = ambiguity ? ambiguity.spans.filter(span=>span.kind==="ambiguous" && !span.decision)
    .map(span=>({...span,warning:true})) : Object.values(claims).filter(span=>span!==null);
  return <Workspace>
    <nav aria-label="Extraction links" className={styles.nav}>
      <Link href={"/orders/"+id}>Order detail</Link>
      <ButtonLink href={href({...selection,screen:"consent"})} tone="quiet">Consent settings</ButtonLink>
      {manualAlternative}
    </nav>
    <h1>Extraction review</h1>
    <p className="status">{quote.reference} · Quotation revision {run?.quoteRevision ?? quote.revision}</p>
    <p className={styles.intro}>{runProvider ? `${runProvider} extraction record. Review the outcome and attempt history.` : live ? `${availableProvider} extraction available. Review the prepared text before sending.` : "Recorded-fixture provider · Local processing. Nothing has been sent to an external model for this run."}</p>
    {query.saved==="save" && <div className={styles.notice}><Banner>Quotation revision saved. This extraction run is now historical.</Banner></div>}
    {run && run.status!=="current" && <div className={styles.notice}><Banner>Superseded run. {supersessionReasons[run.statusReason] ??
      "This run no longer matches the current quotation."} Its evidence and decisions remain readable.</Banner></div>}
    {reviewIssue && <div className={styles.notice} role="alert"><Banner>{reviewIssue==="privacy" ? "Privacy review unavailable." :
      "Extraction run unavailable."} <Link href={href()}>Open current quotation review</Link> or use manual entry.</Banner></div>}
    {blockedSupplierInput && <div className={styles.notice} role="alert"><Banner>Possible injection in the supplier text. Local fixture processing is blocked. Use manual entry.</Banner></div>}
    {flagged && <div className={styles.notice} role="alert"><Banner>{liveAudit ? `Possible injection in the ${runProvider} response. Use manual entry.` : "Possible injection in the recorded model output. Review the rejected claim below or use manual entry."}</Banner></div>}
    {run && <p><Link href={href()}>Open current quotation review</Link></p>}
    <div className={styles.grid}>
      <Card aria-label="Original quotation source">
        <h2>Original quotation</h2>
        {source ? <PlainSource text={source} spans={spans} /> : <p>No pasted source. Use manual entry.</p>}
        {run?.details && <details><summary>Exact prepared text used in this run</summary><PlainSource text={run.details.preparedInput} /></details>}
      </Card>
      <div className={styles.stack}>
        {!run && !ambiguity && !reviewIssue && !blockedSupplierInput && <Card aria-label="Extraction preparation">
          <h2>Prepare extraction</h2>
          {!source ? <p>Privacy review needs pasted quotation text. Use manual entry.</p> :
            !canPrepare ? <p>Open the current sourcing quotation to prepare extraction.</p> :
            live ? <ReviewForm button={`Prepare quotation for ${availableProvider}`} fields={{...fields,Command:"start"}} /> :
            !fixtureOptions.length ? <p>No recorded fixture matches this quotation. Use manual entry.</p> :
            !local ? <p>Choose local processing in <Link href={href({screen:"consent"})}>consent settings</Link> first.</p> :
            <ReviewForm button="Prepare recorded fixture" fields={{...fields,Command:"start"}}>
              <label>Recorded fixture<select name="Fixture">{fixtureOptions.map(fixture=><option key={fixture}>{fixture}</option>)}</select></label>
            </ReviewForm>}
        </Card>}
        {ambiguity && <Card aria-label="Privacy and ambiguous values">
          <h2>Privacy review</h2>
          <p role="status">{prepared?.status==="held" ? prepared.remaining+" unresolved" : "0 unresolved"}</p>
          {ambiguity.spans.length===0 && <p>No ambiguous or phone values need a choice. Check the prepared text before running.</p>}
          {!canRun && <p>Choose processing in <Link href={href({...selection,screen:"consent"})}>consent settings</Link> or use manual entry.</p>}
          {ambiguity.spans.map(span=><section className={styles.field} key={span.start}>
            <h3>{span.kind==="phone" ? "Recognized phone number" : "Ambiguous value"}</h3>
            <PlainSource text={span.value} />
            {span.decision && <p>Recorded choice: {span.decision.choice==="keep_business" ? "Kept" : "Masked"}</p>}
            {canRun && <ReviewForm button="Record privacy choice" fields={{...fields,Command:"span","Raw evidence":ambiguity.rawEvidenceId,
              "Raw hash":ambiguity.rawHash,"Masking version":ambiguity.maskingVersion,Start:String(span.start),End:String(span.end),
              "Span hash":span.spanHash,"Previous decision":span.decision?.id ?? ""}}>
              <label>Privacy choice<select name="Choice" defaultValue={span.decision?.choice ?? "mask_private"}>
                <option value="mask_private">This is private. Mask it.</option>
                <option value="keep_business">This is an amount or quantity. Keep it.</option>
              </select></label>
              {span.kind==="phone" && <label className={styles.checkbox}><input type="checkbox" name="External confirmation" value="yes" />
                <span>To override phone masking, confirm the disclosure: {phoneDisclosure} {preparedProvider ? `The prepared text may be sent to ${preparedProvider}.` : "This run is local only."}</span></label>}
            </ReviewForm>}
          </section>)}
          {prepared?.status==="ready" ? <>
            <h3>Exact prepared text</h3><PlainSource text={prepared.text} />
            {canRun && <ReviewForm button={preparedProvider ? `Send prepared text to ${preparedProvider}` : "Run local fixture"} fields={{...fields,Command:"run","Raw hash":prepared.rawHash,
              "Masking version":prepared.maskingVersion,"Prompt hash":prepared.promptHash,"Decision set hash":prepared.decisionSetHash,
              "Prepared input hash":prepared.preparedInputHash}} />}
          </> : <p>Resolve the highlighted values or use manual entry. Processing is on hold.</p>}
        </Card>}
        {run && <Card aria-label="Extracted fields">
          <h2>Extracted fields</h2>
          {run.outcome!=="suggested" && <p>No grounded suggestion was returned. You can enter manual corrections.</p>}
          {(Object.keys(reviewFields) as (keyof typeof reviewFields)[]).map(field=>{
            const claim = claims[field];
            const decision = decisions.find(item=>item.field===field);
            return <section className={styles.field} key={field}>
              <h3>{reviewFields[field]}</h3>
              {claim ? <><Chip>Grounded suggestion</Chip><PlainSource text={claim.text} /></> : <p>Not found in text. Acceptance blocked.</p>}
              {decision && <p>{decision.choice==="edit" ? "Manual edit: "+decision.manual_value :
                decision.choice==="accept" ? "Accepted for review" : "Rejected"}</p>}
              {current && <ReviewForm button={"Review "+reviewFields[field]} fields={{...fields,Command:"field",Field:field}}>
                <label>Decision for {reviewFields[field]}<select name="Choice" defaultValue={decision?.choice ?? (claim ? "accept":"edit")}>
                  {claim && <option value="accept">Accept grounded value</option>}<option value="edit">Edit manually</option>
                  <option value="reject">Reject field</option>
                </select></label>
                {field==="availability" ? <label>Manual value for Availability<select name="Value" defaultValue={decision?.manual_value ?? ""}>
                  <option value="">Select availability</option><option value="available">Available</option>
                  <option value="unavailable">Unavailable</option><option value="unknown">Unknown</option>
                </select></label> : <Field label={"Manual value for "+reviewFields[field]+
                  (field==="materials" || field==="labor" ? " ("+quote.currency+")" : " (UTC)")} name="Value" maxLength={80}
                  defaultValue={decision?.manual_value ?? ""}
                  {...(field==="delivery" || field==="validFrom" || field==="expires" ? {type:"datetime-local"}:{})} />}
              </ReviewForm>}
            </section>;
          })}
          {current && <ReviewForm button="Save reviewed quotation revision" fields={{...fields,Command:"save"}} />}
        </Card>}
        {attempts.length>0 && <Card aria-label="Stored extraction evidence">
          <h2>Stored extraction evidence</h2>
          {attempts.map(attempt=>{
            const audit = liveAudit?.find(entry=>entry.number===attempt.number);
            return <section key={attempt.number} className={styles.field}>
            <h3>Attempt {attempt.number}</h3>
            {audit && <p>Outcome {audit.outcome}. Schema {audit.schemaValid===true ? "valid" : audit.schemaValid===false ? "invalid" : "unavailable"}.
              {typeof audit.providerStatus==="number" && " HTTP "+audit.providerStatus+"."}
              {audit.providerRejection && " Provider error "+audit.providerRejection.category+"."}
              {audit.providerRejection?.requestId && " Request ID "+audit.providerRejection.requestId+"."}
              {audit.diagnostic && " Diagnostic "+audit.diagnostic+"."}</p>}
            {attempt.grounding.filter(claim=>claim.outcome!=="accepted").map(claim=><div key={claim.field+"-"+claim.claimIndex}>
              <p><strong>{reviewFields[claim.field as keyof typeof reviewFields] ?? "Unrecognized field"}:</strong>{" "}
                {claimReasons[claim.reasonCode ?? ""] ?? "Rejected during validation"}</p>
              {claim.claimText && <PlainSource text={claim.claimText} />}
            </div>)}
            {!liveAudit && <details><summary>Recorded model output</summary><PlainSource text={attempt.sanitizedOutput} /></details>}
          </section>;})}
        </Card>}
        {run && <Card aria-label="Missing information and supplier draft">
          {run.details?.guidance && <><h2>Missing information</h2>
            <ul>{run.details.guidance.missing.map(item=><li key={item.field}>{reviewFields[item.field]} · {item.basis}</li>)}</ul></>}
          {draft && <><h3>Supplier clarification draft</h3><PlainSource text={draft} />
            <p>Copy the draft and send it yourself.</p><CopyDraft text={draft} />
            {view.sent ? <p role="status">You recorded that you sent this at {formatTime(view.sent)}. Delivery is unverified.</p> :
              current && <ReviewForm button="I sent this" fields={{...fields,Command:"draft-sent"}} />}
          </>}
          {!draft && <><h2>Supplier clarification draft</h2><p>No supplier draft is available. Contact the supplier manually if more information is needed.</p></>}
        </Card>}
        {runs.length>0 && <Card aria-label="Run history"><h2>Run history</h2><ul>
          {runs.map(item=><li key={item.id}><Link href={href({run:item.id})}>Run {formatTime(item.recorded_at)}</Link></li>)}
        </ul></Card>}
      </div>
    </div>
  </Workspace>;
}
