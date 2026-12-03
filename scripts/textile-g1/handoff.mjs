import { randomUUID, createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync,
  readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clocksSafe, clockDriftMs, proofIsFresh } from './lifecycle.mjs';

const hash=value=>typeof value==='string'&&/^0x[a-f0-9]{64}$/.test(value);
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const approvalCap=1000000n;
const allowance=value=>typeof value==='string'&&/^(0|[1-9]\d{0,6})$/.test(value)&&BigInt(value)<=approvalCap;
const verifiedQuotes=new WeakMap();
const gates=new Set(['G2','G3','G4','G5','G6']);
const fail=(condition,reason)=>{if(!condition)throw Error(reason);};
const exact=(value,fields)=>value&&Object.keys(value).sort().join(',')===fields.sort().join(',');

// Called only after the server's quote validator binds deadlines to decoded orders.
export function bindQuoteEvidence(plan,rfqId,expiresAt,latestOrderDeadline) {
  fail(hash(plan.calldataHash)&&Number.isSafeInteger(expiresAt)&&Number.isSafeInteger(latestOrderDeadline)&&
    expiresAt<=latestOrderDeadline,'deadline-unverified');
  const digest='0x'+createHash('sha256').update(JSON.stringify(
    [rfqId,plan.calldataHash,expiresAt,latestOrderDeadline])).digest('hex');
  verifiedQuotes.set(plan,Object.freeze({digest,expiresAt,latestOrderDeadline,calldataHash:plan.calldataHash}));
  return plan;
}

export function quoteWindow(expiresAt,observation,now) {
  fail(observation&&clocksSafe(observation)&&Number.isSafeInteger(now)&&now>=observation.machine&&
    now-observation.machine<=clockDriftMs,'clock-observation-stale');
  const chainNow=now+observation.block-observation.machine;
  const remaining=expiresAt-Math.max(now,chainNow,now+observation.textile-observation.machine);
  fail(Number.isSafeInteger(expiresAt)&&Number.isSafeInteger(remaining)&&remaining>=20000,'quote-expiry');
  return remaining;
}

export function retryDeadline(plan,requestCount,requestedAt) {
  const evidence=verifiedQuotes.get(plan);
  fail(evidence&&Number.isSafeInteger(requestedAt),'deadline-unverified');
  fail(requestCount===1||requestCount===2,'firm-request-limit');
  const next=Math.max(evidence.latestOrderDeadline,requestedAt)+(requestCount===1?120000:300000);
  fail(Number.isSafeInteger(next),'deadline-unverified');
  return next;
}

// The keyless HTTP adapter receives no venue-authenticated caller continuity
// observation. Local run IDs and caller-supplied identifiers never qualify.
export function unsignedRetryAllowed() {
  return false;
}

function allowed(s,gate) {
  if(s.pending||s.done.includes(gate))return false;
  switch(gate){
    case 'G2': return s.done.length===0;
    case 'G3': return s.done.includes('G2')&&!s.failed&&!s.paymentSkipped&&s.firmRequests<3;
    case 'G4': return s.done.includes('G3')&&!s.failed&&!s.paymentSkipped;
    case 'G5': return s.done.includes('G4')&&!s.failed&&!s.paymentSkipped;
    case 'G6': return s.allowance!=='0'&&(s.failed||s.paymentSkipped||s.done.includes('G5'));
    default: return false;
  }
}

function reduce(s,e) {
  fail(e?.revision===s.revision+1,'journal-revision');
  const next={...s,revision:e.revision};
  switch(e.type){
    case 'intent':
      fail(exact(e,['revision','type','gate'])&&allowed(s,e.gate),'gate-order');
      return {...next,pending:e.gate,txHash:null,firmRequests:s.firmRequests+(e.gate==='G3'?1:0),retryAt:null};
    case 'hash':
      fail(exact(e,['revision','type','gate','hash'])&&s.pending===e.gate&&e.gate!=='G3'&&!s.txHash&&hash(e.hash),'hash-binding');
      return {...next,txHash:e.hash};
    case 'receipt':
      fail(exact(e,['revision','type','gate','hash','outcome','allowance'])&&s.pending===e.gate&&
        hash(e.hash)&&e.hash===s.txHash&&allowance(e.allowance)&&['confirmed','failed'].includes(e.outcome),'receipt-binding');
      fail(e.outcome==='failed'||(e.gate!=='G2'||e.allowance==='1000000')&&
        (e.gate!=='G6'||e.allowance==='0'),'allowance-binding');
      return {...next,pending:null,txHash:null,allowance:e.allowance,failed:s.failed||e.outcome==='failed',done:[...s.done,e.gate]};
    case 'quote':
      fail(exact(e,['revision','type','digest','calldataHash','expiresAt','latestOrderDeadline'])&&s.pending==='G3'&&
        hash(e.digest)&&hash(e.calldataHash)&&Number.isSafeInteger(e.expiresAt)&&Number.isSafeInteger(e.latestOrderDeadline)&&
        e.expiresAt<=e.latestOrderDeadline,'deadline-unverified');
      return {...next,pending:null,done:[...s.done,'G3'],quote:{digest:e.digest,calldataHash:e.calldataHash,
        expiresAt:e.expiresAt,latestOrderDeadline:e.latestOrderDeadline}};
    case 'skip':
      fail(exact(e,['revision','type'])&&!s.pending&&!s.paymentSkipped&&!s.done.includes('G5')&&s.done.includes('G3'),'gate-order');
      return {...next,paymentSkipped:true};
    case 'retry':
      fail(exact(e,['revision','type','reason','retryAt'])&&s.firmRequests<3&&
        ['proof-rejected','quote-expired','outstanding-cap','committed-funds'].includes(e.reason)&&
        Number.isSafeInteger(e.retryAt),'retry-unverified');
      if(e.reason==='proof-rejected'){
        fail(s.pending==='G3'&&!s.proofRetryUsed,'retry-unverified');
        return {...next,pending:null,retryAt:e.retryAt,proofRetryUsed:true};
      }
      fail(s.quote&&!s.txHash&&(s.pending===null||s.pending==='G3'),'retry-unverified');
      return {...next,pending:null,retryAt:e.retryAt,done:s.done.filter(gate=>gate!=='G3')};
    default: throw Error('journal-record');
  }
}

function writeExclusive(file,value) {
  const fd=openSync(file,'wx',0o600);
  try {writeFileSync(fd,JSON.stringify(value)+'\n');fsyncSync(fd);}
  finally {closeSync(fd);}
}

export function openHandoff(root) {
  const parent=realpathSync(root);
  const dir=join(parent,'handoff');
  if(!existsSync(dir))mkdirSync(dir,{mode:0o700});
  fail(!lstatSync(dir).isSymbolicLink()&&realpathSync(dir)===dir,'journal-path');
  const identity=join(dir,'run.json');
  if(!existsSync(identity))writeExclusive(identity,{runId:randomUUID()});
  const read=file=>{
    const path=join(dir,file);
    const stat=lstatSync(path);
    fail(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=4096,'journal-file');
    return JSON.parse(readFileSync(path,'utf8'));
  };
  const id=read('run.json');
  fail(exact(id,['runId'])&&uuid(id.runId),'journal-identity');
  let state={runId:id.runId,revision:0,pending:null,txHash:null,done:[],allowance:'0',failed:false,paymentSkipped:false,
    firmRequests:0,retryAt:null,proofRetryUsed:false};
  for(const name of readdirSync(dir).filter(name=>name!=='run.json').sort()){
    fail(name===String(state.revision+1).padStart(6,'0')+'.json','journal-file');
    state=reduce(state,read(name));
  }
  let resumedPending=Boolean(state.pending);
  function append(event){
    const record={...event,revision:state.revision+1};
    const next=reduce(state,record);
    writeExclusive(join(dir,String(record.revision).padStart(6,'0')+'.json'),record);
    state=next;
  }
  return {
    get state(){return {...state,done:[...state.done],quote:state.quote&&{...state.quote},
      phase:state.txHash?'recorded-hash-read-only':state.pending?
        (resumedPending?'unknown-outcome-hold':'review-held'):'review-ready'};},
    activate(gate,confirmation,revision,review) {
      fail(gates.has(gate)&&revision===state.revision&&confirmation==='REVIEW '+gate+' '+state.runId&&
        allowed(state,gate),'activation-denied');
      if(gate==='G3'&&state.retryAt!==null){
        fail(review?.clock&&review.clock.machine>=state.retryAt&&review.proofAuthorized===true&&
          proofIsFresh(review.challenge,review.clock)&&review.challenge.issuedAt>=state.retryAt,'fresh-proof-required');
      }
      if(gate==='G4'){
        fail(review?.simulationHash===state.quote.calldataHash&&review.allowanceVerified===true,'simulation-unverified');
        quoteWindow(state.quote.expiresAt,review.clock,review.now);
      }
      if(gate==='G5')fail(review?.paymentAuthorized===true,'payment-authorization-required');
      append({type:'intent',gate});
      resumedPending=false;
    },
    recordHash(gate,txHash){append({type:'hash',gate,hash:txHash});},
    reconcile(gate,evidence){
      fail(evidence?.verified===true,'receipt-unverified');
      append({type:'receipt',gate,hash:evidence.hash,outcome:evidence.outcome,allowance:evidence.allowance});
    },
    recordQuote(plan){
      const evidence=verifiedQuotes.get(plan);
      fail(evidence,'deadline-unverified');
      append({type:'quote',...evidence});
    },
    recordProofRejection({http,code,reason,observedAt}){
      fail(http===401&&code==='unauthorized'&&['proof_of_control_required','proof_of_control_stale',
        'proof_of_control_invalid','proof_of_control_replayed'].includes(reason),'retry-unverified');
      append({type:'retry',reason:'proof-rejected',retryAt:observedAt});
    },
    scheduleRetry(plan,{reason,observedAt}){
      const evidence=verifiedQuotes.get(plan);
      fail(evidence?.digest===state.quote?.digest&&evidence&&Number.isSafeInteger(observedAt)&&
        (reason!=='quote-expired'||observedAt>=evidence.expiresAt),'deadline-unverified');
      fail(['quote-expired','outstanding-cap','committed-funds'].includes(reason),'retry-unverified');
      append({type:'retry',reason,retryAt:retryDeadline(plan,state.firmRequests,observedAt)});
    },
    skipPayment(){append({type:'skip'});},
  };
}
