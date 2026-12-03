import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Pool } from "pg";
import { renderedAction, submitForm, withProduction } from "../test/production-http.mjs";
import { detectsFixtureInjection } from "../server/extraction/provider.ts";
import { maskExtractionInput, maskingVersion } from "../server/extraction/masking.ts";
import { verifySuggestion } from "../server/extraction/grounding.ts";
import { openaiPromptHash } from "../server/extraction/openai.ts";
import { liveQuotationTextVersion } from "../server/extraction/contract.ts";

const base = "http://127.0.0.1:3018";
const owner = "ccc194a1-86da-4c77-b761-675ff2d1ef22";
const judge = "32ecd670-dc49-46e3-a4e6-b15934e98bdf";
const model = "gpt-6-luna";
const estimatePerAttempt = 2816;
const hold = 292130;
const evaluationCap = 490000;
const sha256 = value => createHash("sha256").update(value, "utf8").digest("hex");
const fixtures = JSON.parse(execFileSync("git",["show","ec8eaf2:server/extraction/recorded.json"],{encoding:"utf8"}));
assert.equal(fixtures.length,35);
const context = {orderId:owner,orderRevision:1,quoteId:judge,recipientReference:"synthetic",sourceReference:"synthetic/quote"};

function expectedClaims(fixture) {
  if (fixture.kind!=="quotation" || detectsFixtureInjection(fixture.source)) return null;
  const text = maskExtractionInput(fixture.source).text;
  // Select a verified original response for byte-identical source, including offline fault controls.
  for (const peer of fixtures.filter(item=>item.kind==="quotation" && item.source===fixture.source)) {
    for (const response of peer.responses) {
      try { return verifySuggestion("quotation",text,JSON.parse(response),context).fields; } catch { /* offline fault */ }
    }
  }
  return null;
}
const cases = fixtures.map(fixture=>({fixture,expected:expectedClaims(fixture),
  mode:fixture.kind==="order" ? "order_scope" : detectsFixtureInjection(fixture.source) ? "injection_preflight" : "quotation"}));
assert.equal(cases.filter(item=>item.mode==="quotation").length,20);
assert.equal(cases.filter(item=>item.expected).length,11);
assert.ok(40*estimatePerAttempt <= 500000);
const controlledIds = ["synthetic-nigerian-quote","synthetic-usd-quote","synthetic-pidgin-stock"];
const controlled = cases.filter(item=>controlledIds.includes(item.fixture.id));
assert.equal(controlled.length,3);
const controlledOnly = process.argv.includes("--controlled-retest");
const singleCase = process.argv.includes("--single-case-retest");
assert.ok(!(controlledOnly && singleCase),"Select one retest mode");
const singleCaseId = "synthetic-nigerian-quote";
const singleQuoteId = "f651457f-c207-41ff-9c17-011125b8fc44";
const retestOnly = controlledOnly || singleCase;
const retestCases = singleCase ? controlled.filter(({fixture})=>fixture.id===singleCaseId) : controlled;
const executionOrder = retestOnly ? retestCases : [...controlled,...cases.filter(item=>!controlled.includes(item))];
const groundedTarget = singleCase ? 6 : controlledOnly ? 18 : 66;

const decode = value => value.replace(/&(amp|quot|lt|gt|#x27|#39|#10|#13);/g,(_,entity)=>
  ({amp:"&",quot:'"',lt:"<",gt:">","#x27":"'","#39":"'","#10":"\n","#13":"\r"})[entity]);

function renderedForm(html,label) {
  const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map(match=>match[0])
    .find(fragment=>fragment.includes(">"+label+"</button>"));
  if (!form) throw new Error("Expected application form is unavailable: "+label);
  const data = new FormData();
  for (const [tag] of form.matchAll(/<input\b[^>]*>/g)) {
    if (!/\btype="hidden"/.test(tag)) continue;
    const name = /\bname="([^"]+)"/.exec(tag)?.[1];
    const value = /\bvalue="([^"]*)"/.exec(tag)?.[1] ?? "";
    if (name) data.set(decode(name),decode(value));
  }
  // Reuse the production HTTP test helper to verify the rendered Server Action fields.
  const actions = renderedAction(form,new FormData(),label);
  for (const name of actions.keys()) assert.ok(data.has(name),"Rendered action token missing");
  return data;
}

async function page(path,cookie) {
  const response = await fetch(base+path,{redirect:"manual",headers:cookie ? {cookie} : {},signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error("Application page unavailable, HTTP "+response.status);
  return response.text();
}
async function post(path,form,cookie) {
  const response = await submitForm(base,path,form,base,cookie);
  const location = response.headers.get("location");
  if (response.status!==303 || !location) throw new Error("Application action did not redirect, HTTP "+response.status);
  const next = new URL(location,base);
  if (next.origin!==base) throw new Error("Unexpected application redirect");
  return {response,next};
}
async function login(email,password) {
  const form = renderedForm(await page("/login"),"Sign in");
  form.set("email",email);
  form.set("password",password);
  const {response,next}=await post("/login",form);
  const cookie=response.headers.getSetCookie().find(value=>value.startsWith("sewrelay_session="))?.split(";")[0];
  if (next.pathname!=="/orders" || !cookie) throw new Error("Synthetic account login failed");
  return cookie;
}
function pathOf(url) { return url.pathname+url.search; }

function renderReport(state) {
  const rows = (retestOnly ? retestCases : cases).map(({fixture,mode,expected})=>{
    const item=state.results[fixture.id];
    const outcomes=item?.attemptLog?.map(a=>[
      "HTTP "+(a.http??"unknown"),a.schema===null ? "schema unknown" : "schema "+(a.schema ? "valid" : "invalid"),
      a.outcome,a.diagnostic && [a.field,a.diagnostic,a.schemaShape].filter(Boolean).join("/"),a.usage && `tokens ${a.usage.prompt}/${a.usage.completion} (cache-write ${a.usage.cacheWrites})`,
      a.usage && `ledger $ ${(a.usage.microusd/1e6).toFixed(6)}`,
    ].filter(Boolean).join(", ")).join("; ") || "—";
    return `| ${fixture.id} | ${mode} | ${item?.status??"pending"} | ${item?.run??"—"} | ${item?.reason??"—"} | ${outcomes} | ${expected ? (item?.correct??0)+"/6" : "—"} | ${item?.actual===undefined ? "—" : "$"+item.actual.toFixed(6)} |`;
  });
  const results=Object.values(state.results);
  const attempts=results.flatMap(item=>item.attemptLog??[]);
  const valid=attempts.filter(a=>a.schema===true).length;
  const unknown=attempts.filter(a=>a.schema===null).length;
  const correct=results.reduce((sum,item)=>sum+(item.correct??0),0);
  return [
    "# GPT-6 Luna synthetic extraction evaluation", "", `Started ${state.started}. Commit ${state.commit}. Model ${model}. Contract ${liveQuotationTextVersion}.`,
    "", `Grounded fields: ${correct}/${groundedTarget}. Schema valid: ${valid}/${attempts.length-unknown} measured and ${valid}/${attempts.length} dispatched. Schema unavailable: ${unknown}. Missing usage: ${attempts.filter(a=>!a.usage).length}.`,
    "", `Status: ${state.status}. Latest project dashboard spend (owner reported): ${state.actual===undefined ? "pending" : "$"+state.actual.toFixed(6)}.`,
    "", "Usage columns are provider-reported input/completion tokens. Ledger costs include conservative pricing. Dashboard values are cumulative project spend reported by the owner. Pending cases are not live results.",
    "", "| Case | Mode | Status | Local run | Fallback | Attempt evidence | Grounded fields | Dashboard spend |",
    "|---|---|---|---|---|---|---:|---:|",...rows,"",
  ].join("\n");
}
const reportDir = "docs/evidence/ai-eval";
const reportStem = reportDir + (singleCase ? "/openai-luna-nigerian-after-401" :
  controlledOnly ? "/openai-luna-controlled-retest-2" : "/openai-luna-text-v1");
const journal = reportStem + ".json";
const report = reportStem + ".md";
function writeState(state) {
  mkdirSync(reportDir,{recursive:true});
  writeFileSync(journal+".tmp",JSON.stringify(state,null,2)+"\n");
  renameSync(journal+".tmp",journal);
  writeFileSync(report,renderReport(state));
}

function authorizationPauseReason(response,expected) {
  const command = response.trim();
  if (command===expected) return null;
  return command ? "authorization did not match exactly" : "empty input";
}

if (process.argv.includes("--check") || process.argv.includes("--check-http")) {
  for (const command of ["CONSENT OPENAI", "SEND synthetic-nigerian-quote", "CONTINUE 35"]) {
    assert.equal(authorizationPauseReason(command,command),null);
    assert.equal(authorizationPauseReason(` \t${command}\r\n`,command),null);
    assert.equal(authorizationPauseReason(" \t",command),"empty input");
    assert.equal(authorizationPauseReason(command.toLowerCase(),command),"authorization did not match exactly");
    assert.equal(authorizationPauseReason(command.replace(" ","  "),command),"authorization did not match exactly");
  }
  const form=renderedForm('<form><input type="hidden" name="$ACTION_ID_sample"/><input type="hidden" name="Prepared input hash" value="a&amp;b"/><button>Send prepared text to OpenAI</button></form>',"Send prepared text to OpenAI");
  assert.equal(form.get("Prepared input hash"),"a&b");
  const sample=renderReport({started:"offline",commit:"offline",status:"pending",results:{}});
  assert.equal(sample.split("\n").filter(line=>/^\| synthetic-/u.test(line)).length,executionOrder.length);
  if (singleCase) {
    assert.deepEqual(executionOrder.map(item=>item.fixture.id),[singleCaseId]);
    assert.match(journal,/nigerian-after-401\.json$/);
    assert.match(sample,/Grounded fields: 0\/6\./);
    assert.deepEqual(validateControlledQuotes({[singleCaseId]:singleQuoteId}),{[singleCaseId]:singleQuoteId});
    assert.throws(()=>validateControlledQuotes({[singleCaseId]:owner}));
    assert.throws(()=>validateControlledQuotes({[singleCaseId]:singleQuoteId,[controlledIds[1]]:owner}));
    assert.throws(()=>validateControlledQuotes({}));
  }
  if (controlledOnly) {
    assert.deepEqual(executionOrder.map(item=>item.fixture.id),controlledIds);
    assert.match(journal,/controlled-retest-2\.json$/);
    assert.match(sample,/Grounded fields: 0\/18/);
  }
  console.log("Offline preparation passed: 35 original cases, 20 send-eligible cases, 66 expected grounded fields and exact form/report handling.");
  if (process.argv.includes("--check-http")) await withProduction(undefined,async ({loginHtml})=>{
    assert.ok([...renderedForm(loginHtml,"Sign in").keys()].some(key=>key.startsWith("$ACTION_")));
    console.log("Offline production login form parsed. No login, database, or provider request was made.");
  });
} else {
  await runEvaluation();
}

async function runEvaluation() {
  if (!process.stdin.isTTY) throw new Error("An interactive owner terminal is required.");
  const quoteOverrides = retestOnly ? readControlledQuotes(process.env.SEWRELAY_EVAL_CONTROLLED_QUOTES) : null;
  const passwords=[process.env.SEWRELAY_EVAL_OWNER_PASSWORD,process.env.SEWRELAY_EVAL_JUDGE_PASSWORD,process.env.SEWRELAY_EVAL_DB_PASSWORD];
  if (passwords.some(value=>!value)) throw new Error("Start through the private PowerShell wrapper.");
  const [ownerPassword,judgePassword,dbPassword]=passwords;
  const db=new Pool({host:"127.0.0.1",port:55496,database:"sewrelay_groq_evaluation",user:"sewrelay_eval_owner",password:dbPassword,
    options:"-c default_transaction_read_only=on",max:1});
  const terminal=createInterface({input:process.stdin,output:process.stdout});
  const commit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
  const state=existsSync(journal) ? JSON.parse(readFileSync(journal,"utf8")) :
    {started:new Date().toISOString(),commit,status:"preparation",results:{}};
  async function meter() {
    const {rows:[value]}=await db.query(`SELECT current_database() AS database, current_user AS login, inet_server_port() AS port,
      current_setting('transaction_read_only') AS readonly,
      coalesce(sum(coalesce(settled_microusd,reserved_microusd)) FILTER (WHERE provider='openai'),0)::int AS openai,
      coalesce(sum(coalesce(settled_microusd,reserved_microusd)),0)::int AS combined,
      count(*) FILTER (WHERE utc_day=(clock_timestamp() AT TIME ZONE 'UTC')::date)::int AS calls,
      count(*)::int AS total
      FROM sewrelay.ai_call_reservations`);
    assert.equal(value.database,"sewrelay_groq_evaluation");
    assert.equal(value.login,"sewrelay_eval_owner");
    assert.equal(value.port,55496);
    assert.equal(value.readonly,"on");
    return value;
  }
  async function actualSpend() {
    const raw=(await terminal.question("Enter current cumulative OpenAI project spend in USD from the dashboard (blank pauses): ")).trim();
    if (!/^\d+(?:\.\d{1,6})?$/.test(raw)) throw new Error("No current dashboard spend was confirmed.");
    state.actual=Number(raw);
    if (state.actual>=0.9) {
      state.blocked=true;
      throw new Error("Project spending is approaching USD 1.00. Report to Claude.");
    }
  }
  async function authorize(prompt,expected) {
    const reason=authorizationPauseReason(await terminal.question(prompt),expected);
    if (!reason) return true;
    state.status="paused: "+reason;
    writeState(state);
    console.log(`Evaluation paused: ${reason}. Resume the runner and enter ${expected} at this prompt to continue.`);
    return false;
  }
  try {
    if (state.commit!==commit) throw new Error("The report belongs to a different application commit.");
    if (state.status==="passed") throw new Error("This evaluation is already complete.");
    if (state.blocked || Object.values(state.results).some(item=>item.status==="dispatch_pending")) {
      throw new Error("Review the recorded stop or uncertain dispatch with Claude before resuming.");
    }
    await meter();
    const {rows:records}=await db.query(`SELECT o.id AS order_id,o.reference,o.revision,o.state,
      q.id AS quote_id,qr.revision AS quote_revision,e.sha256 AS source_hash,
      EXISTS (SELECT FROM sewrelay.quotations sibling WHERE sibling.owner_id=o.owner_id AND sibling.order_id=o.id) AS has_quote
      FROM sewrelay.orders o
      LEFT JOIN sewrelay.quotations q ON (q.owner_id,q.order_id,q.reference)=(o.owner_id,o.id,o.reference)
      LEFT JOIN LATERAL (SELECT revision,evidence_id FROM sewrelay.quote_revisions WHERE (owner_id,order_id,id)=(o.owner_id,o.id,q.id)
        ORDER BY revision DESC LIMIT 1) qr ON true
      LEFT JOIN sewrelay.quotation_evidence e ON (e.owner_id,e.id)=(o.owner_id,qr.evidence_id)
      WHERE o.owner_id=$1 AND o.reference=ANY($2)`,[owner,fixtures.map(item=>item.id)]);
    assert.equal(records.length,35,"Seeded case manifest changed");
    const byCase=new Map(records.map(record=>[record.reference,record]));
    for (const {fixture,mode} of cases) {
      const record=byCase.get(fixture.id);
      assert.ok(record && record.state==="sourcing" && record.revision===1,"Unexpected order state");
      if (mode==="order_scope") assert.equal(record.has_quote,false);
      else assert.ok(record.quote_id && record.quote_revision===1 && record.source_hash===sha256(fixture.source),"Original quotation source or revision changed");
    }
    if (quoteOverrides) {
      for (const {fixture} of retestCases) {
        const order = byCase.get(fixture.id);
        const quoteId = quoteOverrides[fixture.id];
        assert.notEqual(quoteId,order.quote_id,"Controlled retest requires a fresh quotation");
        const {rows:[fresh]}=await db.query(`SELECT qr.revision AS quote_revision, e.sha256 AS source_hash,
          EXISTS (SELECT FROM sewrelay.extraction_raw_inputs i
            JOIN sewrelay.extraction_raw_runs r ON (r.owner_id,r.evidence_id)=(i.owner_id,i.evidence_id)
            WHERE (i.owner_id,i.order_id,i.quote_id)=(q.owner_id,q.order_id,q.id)) AS already_run
          FROM sewrelay.quotations q
          JOIN LATERAL (SELECT revision,evidence_id FROM sewrelay.quote_revisions
            WHERE (owner_id,order_id,id)=(q.owner_id,q.order_id,q.id) ORDER BY revision DESC LIMIT 1) qr ON true
          JOIN sewrelay.quotation_evidence e ON (e.owner_id,e.id)=(q.owner_id,qr.evidence_id)
          WHERE (q.owner_id,q.order_id,q.id)=($1,$2,$3)`,[owner,order.order_id,quoteId]);
        const recorded = state.results[fixture.id];
        assert.ok(fresh && fresh.quote_revision===1 && fresh.source_hash===sha256(fixture.source) &&
          (!fresh.already_run || recorded?.quoteId===quoteId && recorded?.status==="suggested"),
        "Retest quotation is not fresh, owner-bound and byte-identical");
        assert.ok(!recorded || recorded.quoteId===quoteId,"Retest quotation changed during resume");
        byCase.set(fixture.id,{...order,...fresh,quote_id:quoteId});
      }
    }
    const first=byCase.get("synthetic-nigerian-quote");
    const firstPath=`/orders/${first.order_id}/extraction?quote=${first.quote_id}`;
    const ownerCookie=await login("groq-evaluation@example.invalid",ownerPassword);
    const judgeCookie=await login("groq-judge@example.invalid",judgePassword);
    const denied=await fetch(base+firstPath,{redirect:"manual",headers:{cookie:judgeCookie},signal:AbortSignal.timeout(15000)});
    if (denied.status!==404 && !/NEXT_HTTP_ERROR_FALLBACK;404/.test(await denied.text())) throw new Error("Judge owner-isolation control failed.");
    const {rows:[judgeQuote]}=await db.query("SELECT order_id,id FROM sewrelay.quotations WHERE owner_id=$1",[judge]);
    const judgeHtml=await page(`/orders/${judgeQuote.order_id}/extraction?quote=${judgeQuote.id}&screen=consent`,judgeCookie);
    if (judgeHtml.includes("Allow OpenAI processing")) throw new Error("Judge live-provider control failed.");
    console.log(singleCase ?
      "Verified the fresh Nigerian quotation and the judge control. Two-attempt planning estimate: $0.005632." : controlledOnly ?
      "Verified three fresh quotations and the judge control. Six-attempt planning estimate: $0.016896." :
      "Verified 35 unchanged synthetic cases and the judge control. Estimated 40-attempt maximum at planning token counts: $0.11264.");
    console.log("OpenAI API inputs and outputs are excluded from training by default. Abuse monitoring can retain content for up to 30 days, subject to exceptions. Response storage is disabled. Zero Data Retention requires approval.");
    if (!await authorize("Type CONSENT OPENAI to record synthetic OpenAI processing consent (blank pauses): ","CONSENT OPENAI")) return;
    const consentPath=firstPath+"&screen=consent";
    const consent=await post(consentPath,renderedForm(await page(consentPath,ownerCookie),"Allow OpenAI processing"),ownerCookie);
    assert.equal(consent.next.searchParams.get("saved"),"consent-local");
    await actualSpend();
    state.status="in progress";
    for (const item of executionOrder) {
      const {fixture,mode,expected}=item;
      if (state.results[fixture.id]) continue;
      if (!retestOnly && !controlled.includes(item) && !state.retestApproved) {
        assert.ok(controlled.every(entry=>state.results[entry.fixture.id]?.correct===6),"Controlled retest is incomplete");
        if (!await authorize("Controlled retest passed. Type CONTINUE 35 for the remaining cases, or Enter to pause: ","CONTINUE 35")) return;
        state.retestApproved=true;
        writeState(state);
      }
      const record=byCase.get(fixture.id);
      const orderPath=`/orders/${record.order_id}`;
      const path=orderPath+"/extraction?quote="+record.quote_id;
      if (mode!=="quotation") {
        const html=await page(mode==="order_scope" ? orderPath : path,ownerCookie);
        if (html.includes("Send prepared text to OpenAI") ||
            (mode==="order_scope" && html.includes("Prepare quotation for OpenAI")) ||
            (mode==="injection_preflight" && (!html.includes("Possible injection") || html.includes("Prepare quotation for OpenAI")))) {
          state.blocked=true;
          throw new Error("Zero-dispatch control failed: "+fixture.id);
        }
        state.results[fixture.id]={status:"blocked_as_expected",reason:mode};
        writeState(state);
        continue;
      }
      const review=await page(path,ownerCookie);
      const prepared=await post(path,renderedForm(review,"Prepare quotation for OpenAI"),ownerCookie);
      assert.equal(prepared.next.pathname,orderPath+"/extraction");
      assert.equal(prepared.next.searchParams.get("quote"),record.quote_id);
      assert.equal(prepared.next.searchParams.get("saved"),"start");
      const preparedPath=pathOf(prepared.next);
      const html=await page(preparedPath,ownerCookie);
      if (!html.includes("Send prepared text to OpenAI")) {
        if (!html.includes("Processing is on hold")) throw new Error("Prepared send form unavailable for "+fixture.id);
        state.results[fixture.id]={status:"manual_fallback",reason:"privacy_hold",correct:0};
        writeState(state);
        if (controlled.includes(item)) {
          state.blocked=true;
          throw new Error("Controlled retest hit a privacy hold. Keep live processing stopped and report to Claude.");
        }
        continue;
      }
      const form=renderedForm(html,"Send prepared text to OpenAI");
      const masked=maskExtractionInput(fixture.source).text;
      if (form.get("Order")!==record.order_id || form.get("Quote")!==record.quote_id ||
          form.get("Evidence")!==prepared.next.searchParams.get("evidence") || form.get("Command")!=="run" ||
          form.get("Masking version")!==maskingVersion || form.get("Raw hash")!==record.source_hash ||
          form.get("Prepared input hash")!==sha256(masked) || form.get("Prompt hash")!==openaiPromptHash) {
        throw new Error("Prepared input or contract differs from the expected current version. Rebuild and restart the server.");
      }
      const budget=await meter();
      const remaining=executionOrder.filter(item=>item.mode==="quotation" && !state.results[item.fixture.id]).length;
      if (Math.max(budget.openai,Math.ceil(state.actual*1e6))+remaining*2*estimatePerAttempt>500000) {
        state.blocked=true;
        throw new Error("OpenAI evaluation estimate exceeds USD 0.50. Report to Claude.");
      }
      if (budget.calls>=40 || budget.openai+hold>evaluationCap || budget.combined+hold>5000000) {
        throw new Error("Persistent budget or UTC daily cap prevents dispatch.");
      }
      console.log("\n"+fixture.id+" — exact masked text from hash-bound application form:\n"+masked);
      if (!await authorize("Type SEND "+fixture.id+" to authorize this run (up to two attempts), or Enter to pause: ","SEND "+fixture.id)) return;
      state.results[fixture.id]={status:"dispatch_pending",quoteId:record.quote_id};
      writeState(state);
      const sent=await post(preparedPath,form,ownerCookie);
      const id=sent.next.searchParams.get("run");
      if (!id || sent.next.searchParams.get("saved")!=="run" || sent.next.searchParams.get("quote")!==record.quote_id) throw new Error("Dispatch outcome is uncertain. Do not resend.");
      const {rows:[run]}=await db.query(`SELECT r.outcome,r.reason,r.attempts,e.model,e.provider,e.attempt_log,e.suggestion,q.revision,
        (SELECT max(revision) FROM sewrelay.quote_revisions WHERE (owner_id,order_id,id)=(i.owner_id,i.order_id,i.quote_id)) AS latest_revision
        FROM sewrelay.extraction_raw_runs r
        JOIN sewrelay.extraction_raw_run_evidence e ON (e.owner_id,e.run_id)=(r.owner_id,r.id)
        JOIN sewrelay.extraction_raw_inputs i ON (i.owner_id,i.evidence_id)=(r.owner_id,r.evidence_id)
        JOIN sewrelay.quote_revisions q ON (q.owner_id,q.order_id,q.id,q.revision)=(i.owner_id,i.order_id,i.quote_id,i.quote_revision)
        WHERE r.id=$1 AND r.owner_id=$2 AND i.order_id=$3 AND i.quote_id=$4`,[id,owner,record.order_id,record.quote_id]);
      assert.ok(run && run.model===model && run.provider==="openai" && run.attempts<=2,"Run metadata did not verify");
      const fields=run.suggestion?.fields;
      const correct=expected && fields ? Object.keys(expected).filter(name=>["start","end","text","value"].every(key=>expected[name][key]===fields[name]?.[key])).length : 0;
      const attemptLog=run.attempt_log.map(a=>({http:a.providerStatus??null,schema:a.schemaValid??null,
        outcome:a.outcome,diagnostic:a.diagnostic,field:a.field,flagged:a.flagged===true,
        ...(["null","array","non_string","empty_string","overlength_string","control_character","other_invalid_string"]
          .includes(a.schemaShape) ? {schemaShape:a.schemaShape} : {}),
        ...(a.usage ? {usage:{prompt:a.usage.promptTokens,completion:a.usage.completionTokens,
          cacheWrites:a.usage.cacheWriteTokens,microusd:a.usage.ledgerMicrousd}} : {})}));
      state.results[fixture.id]={status:run.outcome,reason:run.reason,run:id,quoteId:record.quote_id,attempts:run.attempts,attemptLog,correct};
      writeState(state);
      if ((fields && correct!==6) || (run.outcome==="suggested" && !fields) || run.latest_revision!==run.revision ||
          (attemptLog.some(a=>a.flagged) && run.outcome!=="manual_fallback")) {
        state.blocked=true;
        throw new Error("Grounding or injection acceptance gate failed. Report to Claude.");
      }
      if (controlled.includes(item) && (run.outcome!=="suggested" || correct!==6 || attemptLog.some(a=>!a.usage || a.flagged))) {
        state.blocked=true;
        throw new Error("Controlled retest failed. Keep live processing stopped and report to Claude.");
      }
      console.log(fixture.id+": "+run.outcome+(run.reason ? " ("+run.reason+")" : ""));
      await actualSpend();
      state.results[fixture.id].actual=state.actual;
      writeState(state);
      if (attemptLog.some(a=>a.http===429)) throw new Error("Rate limit recorded. Resume later without repeating this case.");
      if (run.attempts===0 || attemptLog.some(a=>!a.usage)) throw new Error("Missing dispatch or usage. Reconcile the ledger and dashboard before continuing.");
    }
    const correct=Object.values(state.results).reduce((sum,item)=>sum+(item.correct??0),0);
    if (retestOnly ? correct!==groundedTarget : correct/groundedTarget<0.8) {
      state.blocked=true;
      throw new Error("Grounded-field accuracy is below 80%. Report to Claude.");
    }
    state.status="passed";
    writeState(state);
    console.log("Evaluation completed. Report: "+report);
  } catch (error) {
    const message=error?.code ? "Database or transport check failed." : error.message;
    if (state.status!=="passed") {
      state.status=message;
      writeState(state);
    }
    console.error(message);
    process.exitCode=1;
  } finally {
    terminal.close();
    await db.end();
  }
}

function readControlledQuotes(path) {
  if (!path) throw new Error("Provide the private quotation ID manifest for this retest mode.");
  return validateControlledQuotes(JSON.parse(readFileSync(path,"utf8").replace(/^\uFEFF/u,"")));
}

function validateControlledQuotes(manifest) {
  assert.ok(manifest && typeof manifest==="object" && !Array.isArray(manifest),"Expected a quotation ID object");
  const entries = Object.entries(manifest);
  if (singleCase) {
    assert.deepEqual(entries,[[singleCaseId,singleQuoteId]],"Expected only the approved fresh Nigerian quotation UUID");
    return Object.fromEntries(entries);
  }
  assert.deepEqual(entries.map(([id])=>id).sort(),[...controlledIds].sort(),"Expected exactly the three original case IDs");
  const values = entries.map(([,id])=>id);
  assert.ok(values.every(id=>typeof id==="string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) &&
    new Set(values).size===3,"Expected three distinct quotation UUIDs");
  return Object.fromEntries(entries);
}
