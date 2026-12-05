import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, prepareApproval, review, prepareSwap, proofs } from './helper.mjs';
import { transition, proofIsFresh, reviewPromptFee } from './lifecycle.mjs';

const hash='0x'+'ab'.repeat(32);
const signedAt=Date.parse('2026-12-03T09:00:00Z');
const prompt={feeWei:'50000000000000000',screenshotSha256:hash,ownerDecision:true};
const step=(state,type,extra={})=>transition(state,{type,mode:'synthetic',...extra});
function approved() {
  let state=step({phase:'new',mode:'synthetic'},'approvalReady',{calldataHash:hash});
  state=step(state,'approvalIntent',{...prompt,calldataHash:hash,confirmedNonce:1,pendingNonce:1});
  state=step(state,'approvalHash',{hash});
  state=step(state,'approvalReceipt',{hash,verified:true,allowance:'1000000'});
  return step(state,'proofReady',{challenge:proofs(signedAt).message,clock:{machine:signedAt,textile:signedAt,block:signedAt}});
}
function request(state, observedAt=signedAt) {
  return step(state,'firmRequest',{ownerDecision:true,observedAt,clock:{machine:observedAt,block:observedAt,textile:observedAt}});
}
test('exact approval, opaque firm rate and valid tagged swap use simulated final calldata',()=>{
  const sample=fixture();
  const approval=prepareApproval(sample.account);
  assert.match(approval.data,/^0x095ea7b3(?:00){12}a9aa0a64769cbed4d3b1ceb4df01cde915c235b3[0-9a-f]{58}0f4240/i);
  sample.response.body.data.quote.rateRay='7';
  const plan=review(sample);
  assert.equal(plan.rateRay,'7');
  assert.equal(prepareSwap(sample,plan).calldataHash,plan.calldataHash);
  sample.gas.swap.request.data=sample.response.body.data.transactions.swap.data;
  assert.throws(()=>prepareSwap(sample,plan),/attribution|simulation/);
  assert.throws(()=>review(fixture('tag')),/existing-attribution/);
});
test('documented quote spender must match the verified reactor and approval calldata',()=>{
  const sample=fixture();
  const {quote,transactions}=sample.response.body.data;
  quote.spender=sample.account.reactor.toLowerCase();
  const plan=review(sample);
  assert.equal(prepareSwap(sample,plan).calldataHash,plan.calldataHash);
  for(const invalid of [sample.account.sellToken,'unknown','',null]){
    quote.spender=invalid;
    assert.throws(()=>review(sample),/^Error: spender-mismatch$/);
  }
  quote.spender=sample.account.reactor;
  transactions.approval.data='0x095ea7b3'+sample.account.sellToken.slice(2).toLowerCase().padStart(64,'0')+'f4240'.padStart(64,'0');
  assert.throws(()=>review(sample),/transaction-binding/);
});
test('wrong reactor and multiple orders stop review',()=>{
  const sample=fixture();
  sample.response.body.data.quote.reactor=sample.account.sellToken;
  assert.throws(()=>review(sample),/reactor-mismatch/);
  const multiple=fixture();
  multiple.response.body.data.quote.orders.push(multiple.response.body.data.quote.orders[0]);
  assert.throws(()=>review(multiple),/single-order-required/);
  assert.match(prepareApproval({...sample.account,allowance:'1000000'},true).data,
    /^0x095ea7b3(?:00){12}a9aa0a64769cbed4d3b1ceb4df01cde915c235b3(?:00){32}/i);
});
test('validated single quote advances to settlement without cancellation or an all-in flag',()=>{
  let state=request(approved());
  const expiresAt=signedAt+50000, latestDeadline=signedAt+60000;
  state=step(state,'firmAccepted',{validated:true,expiresAt,latestDeadline,calldataHash:hash});
  assert.throws(()=>step(state,'quoteExpired',{observedAt:expiresAt-1}),/quote-expiry/);
  assert.equal(step(state,'quoteExpired',{observedAt:expiresAt}).retryAt,latestDeadline+120000);
  assert.throws(()=>step(state,'simulation',{allowanceVerified:true,calldataHash:'wrong'}),/simulation/);
  state=step(state,'simulation',{allowanceVerified:true,calldataHash:hash});
  state=step(state,'swapIntent',{...prompt,calldataHash:hash,confirmedNonce:2,pendingNonce:2});
  state=step(state,'swapHash',{hash});
  assert.equal(step(state,'settlement',{verified:true,hash}).phase,'settled');
  assert.throws(()=>transition({phase:'new',mode:'live'},{type:'approvalReady',mode:'live'}),/live-locked/);
});
test('proof timing and exactly one stale-proof recovery consume the run request budget',()=>{
  const proof=proofs(signedAt);
  const clock={machine:signedAt+30000,textile:signedAt+10000,block:signedAt+10000};
  assert.equal(proofIsFresh(proof.message,clock),true);
  assert.equal(proofIsFresh(proof.message,{...clock,machine:clock.machine+1}),false);
  assert.equal(proofIsFresh(proof.message,{...clock,machine:clock.machine+1,textile:clock.textile+1,block:clock.block+1}),false);
  const pending=request(approved());
  const retry=step(pending,'firmRejected',{http:401,reason:'proof_of_control_stale'});
  assert.equal(retry.phase,'fresh-proof-required');
  assert.throws(()=>request(retry),/out-of-order/);
  const issuedAt=signedAt+1;
  assert.throws(()=>step(retry,'proofReady',{challenge:proofs(signedAt).message,
    clock:{machine:signedAt,textile:signedAt,block:signedAt}}),/fresh-proof/);
  const fresh=step(retry,'proofReady',{challenge:proofs(issuedAt).message,clock:{machine:issuedAt,textile:issuedAt,block:issuedAt}});
  assert.equal(step(request(fresh,issuedAt),'firmRejected',{http:401,reason:'proof_of_control_stale'}).phase,'blocked');
});
test('committed funds and RFQ cap require the ordered waits and three-request maximum',()=>{
  const deadline=signedAt+60000;
  const first=step(request(approved()),'firmRejected',{http:400,reason:'insufficient_funds',committed:'1000000',latestDeadline:deadline});
  assert.equal(first.retryAt,deadline+120000);
  assert.throws(()=>request(first,first.retryAt-1),/wait/);
  const second=step(request(first,first.retryAt),'firmRejected',{http:429,reason:'outstanding_rfq_limit',latestDeadline:deadline});
  assert.equal(second.retryAt,first.retryAt+300000);
  assert.throws(()=>request(second,second.retryAt-1),/wait/);
  const third=step(request(second,second.retryAt),'firmRejected',{http:429,reason:'outstanding_rfq_limit',latestDeadline:deadline});
  assert.equal(third.firmRequests,3);
  assert.equal(third.phase,'blocked');
  assert.throws(()=>request(third,second.retryAt+300000),/out-of-order|limit/);
});
test('final Rabby fee review rejects missing evidence and stage or aggregate excess',()=>{
  assert.equal(reviewPromptFee('approval',prompt),50000000000000000n);
  assert.throws(()=>reviewPromptFee('approval',{...prompt,feeWei:'50000000000000001'}),/fee-ceiling/);
  assert.throws(()=>reviewPromptFee('swap',prompt,360000000000000000n),/fee-ceiling/);
  assert.throws(()=>reviewPromptFee('swap',{...prompt,screenshotSha256:undefined}),/prompt-review/);
});
