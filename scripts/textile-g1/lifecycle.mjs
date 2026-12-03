const stages=Object.freeze({
  new:['approvalReady'],
  'approval-ready':['approvalIntent'],
  'approval-pending':['approvalHash'],
  'approval-recorded':['approvalReceipt'],
  'approval-confirmed':['proofReady'],
  'fresh-proof-required':['proofReady'],
  'firm-ready':['firmRequest','proofReady'],
  'reservation-wait':['firmRequest','proofReady'],
  'firm-pending':['firmAccepted','firmRejected'],
  'firm-validated':['simulation','quoteExpired'],
  'swap-review':['swapIntent','quoteExpired'],
  'swap-pending':['swapHash'],
  'swap-recorded':['settlement'],
});
const hash=s=>typeof s==='string'&&/^0x[a-f0-9]{64}$/i.test(s);
const atomic=s=>typeof s==='string'&&/^(0|[1-9]\d{0,77})$/.test(s);
const caps={approval:50000000000000000n,swap:250000000000000000n,payment:50000000000000000n,cleanup:50000000000000000n};
const totalCap=400000000000000000n;
export const clockDriftMs=20000;
const proofAgeMs=30000;
export function clocksSafe({machine,textile,block}) {
  return [machine,textile,block].every(Number.isSafeInteger)&&
    Math.abs(machine-textile)<=clockDriftMs&&Math.abs(machine-block)<=clockDriftMs;
}
export function proofIsFresh(challenge,clock) {
  return clocksSafe(clock)&&Number.isSafeInteger(challenge?.issuedAt)&&
    clock.machine>=challenge.issuedAt&&clock.machine-challenge.issuedAt<=proofAgeMs;
}
export function reviewPromptFee(stage,event,previous=0n) {
  if(event.ownerDecision!==true||!hash(event.screenshotSha256)||!atomic(event.feeWei)||
     typeof previous!=='bigint'||previous<0n||!Object.hasOwn(caps,stage))throw Error('prompt-review');
  const fee=BigInt(event.feeWei);
  if(fee<=0n||fee>caps[stage]||previous+fee>totalCap)throw Error('fee-ceiling');
  return fee;
}
function wait(state,event) {
  if(state.firmRequests>=3||!Number.isSafeInteger(event.latestDeadline))return {...state,phase:'blocked'};
  const waits=state.waits??0;
  if(waits>=2)return {...state,phase:'blocked'};
  const retryAt=Math.max(event.latestDeadline,state.requestedAt)+(waits===0?120000:300000);
  if(!Number.isSafeInteger(retryAt))return {...state,phase:'blocked'};
  return {...state,phase:'reservation-wait',retryAt,waits:waits+1};
}
export function transition(state,event) {
  if(state.mode==='live')throw Error('live-locked');
  if(state.mode!=='synthetic'||event.mode!==state.mode||!stages[state.phase]?.includes(event.type))throw Error('out-of-order');
  switch(event.type) {
    case 'approvalReady':
      if(!hash(event.calldataHash))throw Error('approval-unverified');
      return {...state,phase:'approval-ready',calldataHash:event.calldataHash};
    case 'approvalIntent':
    case 'swapIntent': {
      if(event.calldataHash!==state.calldataHash||!Number.isSafeInteger(event.confirmedNonce)||event.confirmedNonce<0||
         event.confirmedNonce!==event.pendingNonce)throw Error('approval-or-nonce');
      const stage=event.type==='approvalIntent'?'approval':'swap';
      const previous=BigInt(state.reviewedFeeWei??'0');
      const fee=reviewPromptFee(stage,event,previous);
      return {...state,phase:stage+'-pending',intentNonce:event.confirmedNonce,
        reviewedFeeWei:String(previous+fee),promptEvidenceHash:event.screenshotSha256};
    }
    case 'approvalHash':
    case 'swapHash':
      if(!hash(event.hash))throw Error('invalid-transaction-hash');
      return {...state,phase:event.type==='approvalHash'?'approval-recorded':'swap-recorded',hash:event.hash};
    case 'approvalReceipt':
      if(event.verified!==true||event.hash!==state.hash||event.allowance!=='1000000')throw Error('receipt-unverified');
      return {...state,phase:'approval-confirmed'};
    case 'proofReady': {
      const {challenge,clock}=event;
      if(!clock||!proofIsFresh(challenge,clock)||challenge.issuedAt!==clock.machine||
         !hash(challenge.nonce)||(state.retryAt!==undefined&&clock.machine<state.retryAt)||
         (state.proofIssuedAt!==undefined&&challenge.issuedAt<=state.proofIssuedAt))throw Error('fresh-proof');
      return {...state,phase:'firm-ready',proofIssuedAt:challenge.issuedAt,proofRequired:true};
    }
    case 'firmRequest': {
      if(event.ownerDecision!==true||!Number.isSafeInteger(event.observedAt))throw Error('request-authorization');
      if((state.firmRequests??0)>=3)throw Error('firm-request-limit');
      if(state.retryAt!==undefined&&event.observedAt<state.retryAt)throw Error('reservation-wait');
      if(state.proofRequired&&(!event.clock||event.clock.machine!==event.observedAt||
         !proofIsFresh({issuedAt:state.proofIssuedAt},event.clock)))throw Error('fresh-proof-required');
      return {...state,phase:'firm-pending',firmRequests:(state.firmRequests??0)+1,requestedAt:event.observedAt};
    }
    case 'firmRejected':
      if(event.http===401&&event.reason==='proof_of_control_stale'&&!state.staleRecovered&&state.firmRequests<3)
        return {...state,phase:'fresh-proof-required',staleRecovered:true};
      if(event.http===400&&event.reason==='insufficient_funds'&&atomic(event.committed)&&BigInt(event.committed)>0n)
        return wait({...state,proofRequired:false},event);
      if(event.http===429&&event.reason==='outstanding_rfq_limit')return wait(state,event);
      return {...state,phase:'blocked'};
    case 'firmAccepted':
      if(event.validated!==true||!hash(event.calldataHash)||!Number.isSafeInteger(event.latestDeadline)||
         !Number.isSafeInteger(event.expiresAt)||event.expiresAt<=state.requestedAt||
         event.expiresAt>event.latestDeadline)throw Error('quote-unverified');
      return {...state,phase:'firm-validated',proofRequired:false,latestDeadline:event.latestDeadline,
        expiresAt:event.expiresAt,calldataHash:event.calldataHash};
    case 'quoteExpired':
      if(!Number.isSafeInteger(event.observedAt)||event.observedAt<state.expiresAt)throw Error('quote-expiry');
      return wait(state,{latestDeadline:state.latestDeadline});
    case 'simulation':
      if(event.allowanceVerified!==true||event.calldataHash!==state.calldataHash)throw Error('simulation-unverified');
      return {...state,phase:'swap-review'};
    case 'settlement':
      if(event.verified!==true||event.hash!==state.hash)throw Error('receipt-unverified');
      return {...state,phase:'settled'};
  }
}
export function recover(state) {
  if(['approval-pending','firm-pending','swap-pending'].includes(state.phase))return {phase:'unknown-outcome-hold',mode:state.mode};
  if(['approval-recorded','swap-recorded'].includes(state.phase))return {phase:'recorded-hash-read-only',mode:state.mode,hash:state.hash};
  return state;
}
