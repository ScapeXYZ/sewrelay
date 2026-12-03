import { strict as assert } from 'node:assert';
import test from 'node:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start, fixture, review } from './helper.mjs';
import { openHandoff, quoteWindow, retryDeadline, unsignedRetryAllowed } from './handoff.mjs';

const hash='0x'+'11'.repeat(32);
const root=()=>mkdtempSync(join(tmpdir(),'sewrelay-g1-'));
const confirmation=(gate,run)=>'REVIEW '+gate+' '+run;
const issue=(journal,gate)=>journal.activate(gate,confirmation(gate,journal.state.runId),journal.state.revision);
const now=Date.parse('2026-12-03T09:00:00Z');
const clock={machine:now,block:now,textile:now};

test('loopback handoff requires startup flag, session, origin, revision, gate and run',async t=>{
  let dispatches=0;
  const adapters={snapshot:async()=>{dispatches++;throw Error('unexpected');},preview:async()=>{dispatches++;throw Error('unexpected');}};
  for(const handoffReview of [false,true]){
    const helper=await start({mode:'live-read-only',handoffReview,adapters});
    t.after(()=>helper.close());
    const state=await fetch(helper.url+'state',{headers:{'x-sewrelay-session':helper.token}}).then(r=>r.json());
    const call=(gate,typed,origin=new URL(helper.url).origin,token=helper.token)=>
      fetch(helper.url+'handoff',{method:'POST',headers:{origin,'content-type':'application/json','x-sewrelay-session':token},
        body:JSON.stringify({gate,confirmation:typed,revision:state.handoff?.revision??0})});
    if(!handoffReview){assert.equal((await call('G2','wrong')).status,423);continue;}
    const run=state.handoff.runId;
    assert.equal((await call('G2',confirmation('G2',run),'https://invalid.example')).status,403);
    assert.equal((await call('G2',confirmation('G2',run),new URL(helper.url).origin,'wrong')).status,403);
    assert.equal((await call('G2',confirmation('G3',run))).status,409);
    assert.equal((await call('G2',confirmation('G2','wrong-run'))).status,409);
    assert.equal((await call('G3',confirmation('G3',run))).status,409);
    assert.equal((await call('G2',confirmation('G2',run))).status,200);
    assert.equal((await call('G2',confirmation('G2',run))).status,409);
    const html=await fetch(helper.url);
    assert.match(html.headers.get('content-security-policy'),/connect-src 'self'/);
    assert.match(await html.text(),/Handoff review/);
    assert.doesNotMatch(await fetch(helper.url+'ui.js').then(r=>r.text()),/api\.textilecredit\.com|eth_sendTransaction|eth_sign/);
  }
  assert.equal(dispatches,0);
});

test('record intent before handoff, then recover unknown or recorded hashes without replay',()=>{
  const dir=root();
  const initial=openHandoff(dir);
  issue(initial,'G2');
  assert.match(readFileSync(join(dir,'handoff','000001.json'),'utf8'),/"type":"intent"/);
  assert.equal(openHandoff(dir).state.phase,'unknown-outcome-hold');
  initial.recordHash('G2',hash);
  const restored=openHandoff(dir);
  assert.equal(restored.state.phase,'recorded-hash-read-only');
  assert.equal(restored.state.txHash,hash);
  assert.throws(()=>issue(restored,'G2'));
  assert.throws(()=>restored.recordHash('G2',hash));
});

test('verify preceding evidence, skip optional payment and permit cleanup after failure',()=>{
  const j=openHandoff(root());
  issue(j,'G2');
  j.recordHash('G2',hash);
  assert.throws(()=>j.reconcile('G2',{hash,verified:true,outcome:'confirmed',allowance:'999999'}));
  j.reconcile('G2',{hash,verified:true,outcome:'confirmed',allowance:'1000000'});
  issue(j,'G3');
  assert.throws(()=>j.recordQuote({latestOrderDeadline:now,expiresAt:now,calldataHash:hash}));
  const verified=review(fixture());
  j.recordQuote(verified);
  assert.throws(()=>issue(j,'G5'));
  j.skipPayment();
  issue(j,'G6');
  assert.equal(j.state.pending,'G6');
  const failed=openHandoff(root());
  issue(failed,'G2');
  failed.recordHash('G2',hash);
  failed.reconcile('G2',{hash,verified:true,outcome:'failed',allowance:'1000000'});
  issue(failed,'G6');
  assert.equal(failed.state.pending,'G6');
});

test('chain offset guards the swap prompt at the exact 20 second boundary',()=>{
  const observation={machine:now,block:now+1000,textile:now};
  assert.equal(quoteWindow(now+21000,observation,now),20000);
  assert.throws(()=>quoteWindow(now+20999,observation,now),/quote-expiry/);
  assert.throws(()=>quoteWindow(now+60000,observation,now+21000),/clock/);
});

test('recovery only accepts a bound quote deadline, applies waits and caps requests',()=>{
  const quote=review(fixture());
  assert.throws(()=>retryDeadline({...quote},1,now),/deadline/);
  assert.equal(retryDeadline(quote,1,now),now+60000+120000);
  assert.equal(retryDeadline(quote,2,now+180000),now+480000);
  assert.throws(()=>retryDeadline(quote,3,now),/limit/);
});

test('local identifiers alone cannot authorize unsigned retries',()=>{
  for(const elapsed of [0,11*60*60*1000]){
    assert.equal(unsignedRetryAllowed({verifiedAt:now,caller:'same-local-id'},'same-local-id',
      {...clock,machine:now+elapsed,block:now+elapsed,textile:now+elapsed}),false);
  }
});

test('persist a bound expiry wait and require fresh owner proof before counting the resend',()=>{
  const dir=root();
  let j=openHandoff(dir);
  issue(j,'G2');
  j.recordHash('G2',hash);
  j.reconcile('G2',{hash,verified:true,outcome:'confirmed',allowance:'1000000'});
  issue(j,'G3');
  const plan=review(fixture());
  j.recordQuote(plan);
  assert.throws(()=>j.scheduleRetry({...plan},{reason:'quote-expired',observedAt:now+60000}),/deadline/);
  j.scheduleRetry(plan,{reason:'quote-expired',observedAt:now+60000});
  j=openHandoff(dir);
  assert.equal(j.state.retryAt,now+180000);
  assert.throws(()=>issue(j,'G3'),/fresh-proof/);
  const fresh=j.state.retryAt;
  const freshClock={machine:fresh,block:fresh,textile:fresh};
  j.activate('G3',confirmation('G3',j.state.runId),j.state.revision,{
    proofAuthorized:true,challenge:{issuedAt:fresh},clock:freshClock,
  });
  assert.equal(j.state.firmRequests,2);
  assert.throws(()=>j.recordProofRejection({http:401,code:'unauthorized',reason:'unrelated',observedAt:fresh}),/retry/);
  j.recordProofRejection({http:401,code:'unauthorized',reason:'proof_of_control_stale',observedAt:fresh+1});
  const again=fresh+1;
  j.activate('G3',confirmation('G3',j.state.runId),j.state.revision,{
    proofAuthorized:true,challenge:{issuedAt:again},clock:{machine:again,block:again,textile:again},
  });
  assert.equal(j.state.firmRequests,3);
  assert.throws(()=>j.recordProofRejection({http:401,code:'unauthorized',reason:'proof_of_control_stale',observedAt:again}),/retry/);
});
