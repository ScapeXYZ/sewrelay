import { randomUUID, createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync,
  readdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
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
export function ownerProofFresh(challenge,clock,maxAgeMs=40000) {
  return clocksSafe(clock)&&Number.isSafeInteger(challenge?.issuedAt)&&clock.machine>=challenge.issuedAt&&
    clock.machine-challenge.issuedAt<=maxAgeMs;
}

export function unsignedRetryAllowed() {
  return false;
}

function allowed(s,gate) {
  if(s.g4Completion&&['G3','G4'].includes(gate))return false;
  if(s.pending||s.done.includes(gate))return false;
  switch(gate){
    case 'G2': return !s.s1&&s.done.length===0;
    case 'G3': return s.done.includes('G2')&&!s.failed&&!s.paymentSkipped&&s.firmRequests<(s.proofRecovery?1:3);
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
    case 'g2-reference':
      fail(s.s1&&s.revision===0&&exact(e,['revision','type','sourceRunId','hash','approvalNonce'])&&
        uuid(e.sourceRunId)&&e.sourceRunId!==s.runId&&hash(e.hash)&&Number.isSafeInteger(e.approvalNonce)&&e.approvalNonce>=0,
        'approval-reference-invalid');
      return {...next,done:['G2'],approvalHash:e.hash,approvalNonce:e.approvalNonce,allowance:'1000000',sourceRunId:e.sourceRunId};
    case 'proof-prompt':
      fail(exact(e,['revision','type'])&&allowed(s,'G3')&&s.proofPrompts<3,'proof-prompt-limit');
      return {...next,proofPrompts:s.proofPrompts+1};
    case 'proof-recovery':
      fail(exact(e,['revision','type','digest'])&&hash(e.digest)&&allowed(s,'G3')&&
        s.proofPrompts===3&&s.signatureAttempts===0&&s.firmRequests===0&&!s.proofRecovery,'proof-recovery-ineligible');
      return {...next,proofRecovery:true};
    case 'signature-attempt':
      fail(exact(e,['revision','type','digest'])&&hash(e.digest)&&allowed(s,'G3')&&
        s.proofPrompts+s.signatureAttempts<(s.s1?2:s.proofRecovery?4:3),'proof-attempt-limit');
      return {...next,signatureAttempts:s.signatureAttempts+1};
    case 'intent':
      fail(exact(e,['revision','type','gate',...(Object.hasOwn(e,'dispatchedAt')?['dispatchedAt']:[]),...(Object.hasOwn(e,'binding')?['binding']:[])])&&allowed(s,e.gate),'gate-order');
      if(Object.hasOwn(e,'binding')) {
        fail((e.gate==='G2'||e.gate==='G4')&&exact(e.binding,['nonce','calldataHash','limitWei',...(s.s1&&e.gate==='G4'?['gas','maxFeePerGas']:[])])&&
          (!s.s1||e.gate!=='G4'||[e.binding.gas,e.binding.maxFeePerGas].every(value=>/^0x[1-9a-f][0-9a-f]{0,63}$/.test(value)))&&
          Number.isSafeInteger(e.binding.nonce)&&e.binding.nonce>=0&&hash(e.binding.calldataHash)&&/^[1-9][0-9]{0,17}$/.test(e.binding.limitWei),'transaction-binding');
      }
      if(Object.hasOwn(e,'dispatchedAt'))fail(e.gate==='G3'&&Number.isSafeInteger(e.dispatchedAt)&&e.dispatchedAt>=0,'dispatch-time');
      return {...next,pending:e.gate,txHash:null,intentBinding:e.binding??null,firmRequests:s.firmRequests+(e.gate==='G3'?1:0),retryAt:null,unknownUntil:e.dispatchedAt===undefined?null:e.dispatchedAt+300000};
    case 'hash':
      fail(exact(e,['revision','type','gate','hash'])&&s.pending===e.gate&&e.gate!=='G3'&&!s.txHash&&hash(e.hash),'hash-binding');
      return {...next,txHash:e.hash};
    case 'fee-observation':
      fail(exact(e,['revision','type','gate','hash','gas','maxFeePerGas','deviation',...(Object.hasOwn(e,'actualFeeWei')?['actualFeeWei']:[])])&&
        (!Object.hasOwn(e,'actualFeeWei')||/^(0|[1-9][0-9]{0,23})$/.test(e.actualFeeWei))&&s.txHash===e.hash&&
        s.pending===e.gate&&s.intentBinding&&!s.feeObservation?.[e.gate]&&
        /^0x[0-9a-f]{1,64}$/.test(e.gas)&&/^0x[0-9a-f]{1,64}$/.test(e.maxFeePerGas)&&
        typeof e.deviation==='boolean','fee-observation-invalid');
      return {...next,feeObservation:{...s.feeObservation,[e.gate]:{hash:e.hash,gas:e.gas,maxFeePerGas:e.maxFeePerGas,
        limitWei:s.intentBinding.limitWei,deviation:e.deviation,...(Object.hasOwn(e,'actualFeeWei')?{actualFeeWei:e.actualFeeWei}:{})}}};
    case 'g4-fee-reconciled': {
      const observed=s.feeObservation.G4;
      fail(s.s1&&s.pending==='G4'&&observed&&observed.hash===s.txHash&&observed.actualFeeWei===undefined&&
        exact(e,['revision','type','hash','actualFeeWei','deviation'])&&e.hash===s.txHash&&
        /^(0|[1-9][0-9]{0,23})$/.test(e.actualFeeWei)&&typeof e.deviation==='boolean'&&(!observed.deviation||e.deviation),
        'fee-observation-invalid');
      return {...next,feeObservation:{...s.feeObservation,G4:{...observed,actualFeeWei:e.actualFeeWei,deviation:e.deviation}}};
    }
    case 'g4-completion': {
      const fee=s.feeObservation?.G4;
      fail(exact(e,['revision','type','runId','hash','blockNumber','sellAmount','buyAmount','gas','maxFeePerGas',
        'attributionCode','textileStatus','verifiedAt'])&&!s.g4Completion&&s.pending==='G4'&&
        e.runId===s.runId&&hash(e.hash)&&e.hash===s.txHash&&fee?.hash===e.hash&&fee.deviation===false&&
        e.gas===fee.gas&&e.maxFeePerGas===fee.maxFeePerGas&&typeof e.blockNumber==='string'&&
        /^0x(?:0|[1-9a-f][0-9a-f]{0,15})$/.test(e.blockNumber)&&s.quote?.amounts&&
        e.sellAmount===s.quote.amounts.sell&&e.buyAmount===s.quote.amounts.buy&&e.attributionCode==='celo_a320d50f98ec'&&
        ['not read','soliciting','quoted','no_quote','submitted','filled','failed','expired'].includes(e.textileStatus)&&
        typeof e.verifiedAt==='string'&&Number.isFinite(Date.parse(e.verifiedAt))&&
        new Date(e.verifiedAt).toISOString()===e.verifiedAt,'g4-completion-invalid');
      return {...next,pending:null,txHash:null,done:[...s.done,'G4'],g4Completion:e};
    }
    case 'receipt':
      fail(exact(e,['revision','type','gate','hash','outcome','allowance',...(Object.hasOwn(e,'approvalNonce')?['approvalNonce']:[])])&&s.pending===e.gate&&
        hash(e.hash)&&e.hash===s.txHash&&allowance(e.allowance)&&['confirmed','failed'].includes(e.outcome),'receipt-binding');
      fail(e.outcome==='failed'||(e.gate!=='G2'||e.allowance==='1000000')&&
        (e.gate!=='G6'||e.allowance==='0'),'allowance-binding');
      if(Object.hasOwn(e,'approvalNonce'))fail(e.gate==='G2'&&e.outcome==='confirmed'&&Number.isSafeInteger(e.approvalNonce)&&e.approvalNonce>=0,'approval-observation-invalid');
      const approval=Object.hasOwn(e,'approvalNonce')?{approvalHash:e.hash,approvalNonce:e.approvalNonce}:{};
      return {...next,...approval,pending:null,txHash:null,allowance:e.allowance,failed:s.failed||e.outcome==='failed',done:[...s.done,e.gate]};
    case 'quote':
      fail(exact(e,['revision','type','digest','calldataHash','expiresAt','latestOrderDeadline',...(Object.hasOwn(e,'amounts')?['amounts']:[])])&&s.pending==='G3'&&
        hash(e.digest)&&hash(e.calldataHash)&&Number.isSafeInteger(e.expiresAt)&&Number.isSafeInteger(e.latestOrderDeadline)&&
        e.expiresAt<=e.latestOrderDeadline,'deadline-unverified');
      if(Object.hasOwn(e,'amounts'))fail(exact(e.amounts,['sell','buy','fee'])&&Object.values(e.amounts).every(x=>typeof x==='string'&&/^[1-9][0-9]{0,77}$/.test(x)),'quote-amount');
      return {...next,pending:null,done:[...s.done,'G3'],quote:{digest:e.digest,calldataHash:e.calldataHash,
        expiresAt:e.expiresAt,latestOrderDeadline:e.latestOrderDeadline,...(e.amounts?{amounts:e.amounts}:{})}};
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
      fail(!s.g4Completion&&s.quote&&!s.txHash&&(s.pending===null||s.pending==='G3'),'retry-unverified');
      return {...next,pending:null,retryAt:e.retryAt,done:s.done.filter(gate=>gate!=='G3')};
    default: throw Error('journal-record');
  }
}

function writeExclusive(file,value) {
  const fd=openSync(file,'wx',0o600);
  try {writeFileSync(fd,JSON.stringify(value)+'\n');fsyncSync(fd);}
  finally {closeSync(fd);}
}

export function openHandoff(root,{offline=false,liveOwner=false,s1=false}={}) {
  const parent=realpathSync(root);
  const dir=join(parent,s1?'keyless-s1':liveOwner?'keyless-live':offline?'keyless-offline':'handoff');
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
  let state={s1,runId:id.runId,revision:0,pending:null,txHash:null,done:[],allowance:'0',failed:false,paymentSkipped:false,
    firmRequests:0,proofPrompts:0,signatureAttempts:0,proofRecovery:false,feeObservation:{},intentBinding:null,unknownUntil:null,retryAt:null,proofRetryUsed:false};
  function refresh(){
    const files=readdirSync(dir).filter(name=>name!=='run.json'&&!/^\.g4-staged-[a-f0-9-]{36}$/.test(name)).sort();
    fail(files.length>=state.revision,'journal-file');
    for(let index=state.revision;index<files.length;index++){
      const name=files[index];
      fail(name===String(index+1).padStart(6,'0')+'.json','journal-file');
      state=reduce(state,read(name));
    }
  }
  refresh();
  let resumedPending=Boolean(state.pending);
  function append(event){
    const record={...event,revision:state.revision+1};
    const next=reduce(state,record);
    const target=join(dir,String(record.revision).padStart(6,'0')+'.json');
    if(record.type==='g4-completion'){
      // Publish a complete fsynced record without replacing an existing revision.
      const staged=join(dir,'.g4-staged-'+randomUUID());
      try{writeExclusive(staged,record);linkSync(staged,target);}
      finally{try{unlinkSync(staged);}catch{/* A staged file is ignored during replay. */}}
    }else writeExclusive(target,record);
    state=next;
  }
  return {
    refresh,
    get state(){return {...structuredClone(state),
      phase:state.g4Completion?'g4-completed':state.txHash?'recorded-hash-read-only':state.pending?
        (resumedPending?'unknown-outcome-hold':'review-held'):'review-ready'};},
    recordProofPrompt(){fail(offline,'activation-denied');append({type:'proof-prompt'});},
    recordApprovalReference(sourceRunId,hash,approvalNonce){append({type:'g2-reference',sourceRunId,hash,approvalNonce});},
    recordSignatureAttempt(digest){fail(liveOwner,'activation-denied');append({type:'signature-attempt',digest});},
    recordProofRecovery(digest){fail(liveOwner,'activation-denied');append({type:'proof-recovery',digest});},
    activate(gate,confirmation,revision,review) {
      fail(gates.has(gate)&&revision===state.revision&&confirmation==='REVIEW '+gate+' '+state.runId&&
        allowed(state,gate),'activation-denied');
      if(gate==='G3'&&state.retryAt!==null){
        fail(review?.clock&&review.clock.machine>=state.retryAt&&review.proofAuthorized===true&&
          (offline?ownerProofFresh(review.challenge,review.clock,s1?50000:40000):proofIsFresh(review.challenge,review.clock))&&review.challenge.issuedAt>=state.retryAt,'fresh-proof-required');
      }
      if(gate==='G4'){
        fail(review?.simulationHash===state.quote.calldataHash&&review.allowanceVerified===true,'simulation-unverified');
        quoteWindow(state.quote.expiresAt,review.clock,review.now);
      }
      if(gate==='G5')fail(review?.paymentAuthorized===true,'payment-authorization-required');
      append({type:'intent',gate,...(offline&&gate==='G3'?{dispatchedAt:review.clock.machine}:{}),...(liveOwner&&review?.binding?{binding:review.binding}:{})});
      resumedPending=false;
    },
    recordHash(gate,txHash){append({type:'hash',gate,hash:txHash});},
    reconcile(gate,evidence){
      fail(evidence?.verified===true,'receipt-unverified');
      append({type:'receipt',gate,hash:evidence.hash,outcome:evidence.outcome,allowance:evidence.allowance,
        ...(offline&&Object.hasOwn(evidence,'approvalNonce')?{approvalNonce:evidence.approvalNonce}:{})});
    },
    completeG4(evidence){fail(liveOwner,'activation-denied');append({type:'g4-completion',...evidence});},
    reconcileSwapFee(event){fail(liveOwner&&s1,'activation-denied');append({type:'g4-fee-reconciled',...event});},
    recordFee(event){fail(liveOwner,'activation-denied');append({type:'fee-observation',...event});},
    recordQuote(plan){
      const evidence=verifiedQuotes.get(plan);
      fail(evidence,'deadline-unverified');
      append({type:'quote',...evidence,...(liveOwner?{amounts:{sell:String(plan.gross),buy:String(plan.buyAmount),fee:String(plan.fee)}}:{})});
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
