import test from 'node:test';
import { request } from 'node:http';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start, fixture, proofs, validateEvidence } from './helper.mjs';

async function setup(t, variant, root = mkdtempSync(join(tmpdir(), 'sewrelay-g1-test-'))) {
  const s = await start({ root, sample: fixture(variant) });
  t.after(() => s.close());
  async function step(action, revision, headers = {}, extra = {}) {
    return fetch(s.url + 'step', { method: 'POST', headers: {
      origin: s.url.slice(0,-1), 'content-type':'application/json', 'x-sewrelay-session':s.token, ...headers
    }, body: JSON.stringify({action,revision,...extra}) }).then(async r=>[r.status,await r.json()]);
  }
  return { ...s, step, root };
}
test('loopback host, CSP, origin, token and exact request schema', async t=>{
  const s=await setup(t);
  const home=await fetch(s.url);
  assert.equal((await fetch(s.url+'state')).status,403);
  assert.match(home.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal((await s.step('review',0,{origin:'https://invalid.example'}))[0],403);
  assert.equal((await s.step('review',0,{'x-sewrelay-session':'bad'}))[0],403);
  const invalidHost=await new Promise((resolve,reject)=>{
    const req=request(s.url,{headers:{host:'invalid.example'}},res=>{res.resume();resolve(res.statusCode);});
    req.on('error',reject);req.end();
  });
  assert.equal(invalidHost,403);
  assert.equal((await s.step('review',0,{}, {wallet:'untrusted'}))[0],400);
  assert.equal((await s.step('broadcast',0))[0],423);
});
test('fixture review, receipt and status require explicit independent steps',async t=>{
  const s=await setup(t);
  const [a,b]=await Promise.all([s.step('review',0),s.step('review',0)]);
  assert.deepEqual([a[0],b[0]].sort(),[200,409]);
  assert.equal((a[0]===200?a:b)[1].phase,'reviewed');
  assert.equal((await s.step('reconcile',1))[1].phase,'verified-fixture');
  assert.equal((await s.step('reconcile',1))[0],409);
  const files=readdirSync(s.root);
  const evidence=files.map(f=>readFileSync(join(s.root,f),'utf8')).join('');
  assert.doesNotMatch(evidence,/rfqc_|fixture-secret|signature|encodedOrder/);
});
test('interrupted intent is held on restart without replay',async t=>{
  const s=await setup(t,'crash');
  assert.equal((await s.step('review',0))[0],503);
  await s.close();
  const next=await setup(t,undefined,s.root);
  assert.equal((await fetch(next.url+'state',{headers:{'x-sewrelay-session':next.token}}).then(r=>r.json())).phase,'recovery-hold');
  assert.equal((await next.step('review',1))[0],409);
});
for(const [variant,reason] of Object.entries({
  noQuote:'no-quote',funds:'insufficient-funds',rate:'rate-limited',auth:'authentication-failed',
  expired:'quote-expiry',clock:'clock-skew',wrongContract:'transaction-binding',wrongAmount:'quote-amount',
  badPrice:'quote-price',tag:'existing-attribution',trailing:'unsupported-calldata',wrongRecipient:'order-binding',
  gas:'gas-ceiling',nonce:'nonce-mismatch',allowance:'unsafe-allowance',simulation:'simulation-failed',missingConfirmedApproval:'receipt-mismatch',changedSwapNonce:'nonce-mismatch',wrongSimulation:'simulation-failed',
  unknown:'unknown-broadcast',badReceipt:'receipt-mismatch',badStatus:'status-mismatch'
})) test('HTTP fixture rejects '+variant,async t=>{
  const s=await setup(t,variant);
  let [,result]=await s.step('review',0);
  if(result.phase==='reviewed') [,result]=await s.step('reconcile',1);
  assert.equal(result.phase,'blocked');
  assert.equal(result.reason,reason);
  assert.doesNotMatch(JSON.stringify(result),/fixture-secret|rfqc_|encodedOrder/);
});


test('20,000 ms reaches review and 20,001 ms fails closed',async t=>{
  const allowed=await setup(t,'clock20000');
  const refused=await setup(t,'clock20001');
  assert.equal((await allowed.step('review',0))[1].phase,'reviewed');
  assert.equal((await refused.step('review',0))[1].reason,'clock-skew');
});
test('evidence rejects injected claim, signature, proof and encoded order',()=>{
  for(const key of ['claimToken','signature','proof','encodedOrder']) {
    assert.throws(()=>validateEvidence({phase:'blocked',revision:1,reason:'no-quote',[key]:'fixture-secret'}),/invalid-evidence/);
  }
  assert.throws(()=>validateEvidence({phase:'blocked',revision:1,reason:'rfqc_fixture-secret'}),/invalid-evidence/);
});
test('fresh typed data matches the documented domain, field order and purpose',()=>{
  const now=Date.now();
  const first=proofs(), second=proofs();
  assert.deepEqual(first.domain,{name:'Textile Proof of Funds',version:'2',chainId:42220});
  assert.equal(first.primaryType,'ProofOfFunds');
  assert.deepEqual(first.types.ProofOfFunds.map(({name,type})=>[name,type]),[['purpose','string'],['wallet','address'],['chainId','uint256'],['nonce','bytes32'],['issuedAt','uint256']]);
  assert.equal(first.message.purpose,'Proves you control this wallet and its funds. Moves no funds and approves no transfer, trade or allowance.');
  assert.equal(first.message.chainId,42220);
  assert.equal(first.message.wallet,'0xfb156464412d4FB0b87802c9cfDb5833dd7C648d');
  assert.ok(first.message.issuedAt>=now&&first.message.issuedAt<=Date.now());
  assert.match(first.message.nonce,/^0x[0-9a-f]{64}$/);
  assert.notEqual(first.message.nonce,second.message.nonce);
});
test('verified hash survives restart and does not repeat reconciliation',async t=>{
  const s=await setup(t);
  await s.step('review',0);
  const [,verified]=await s.step('reconcile',1);
  await s.close();
  const next=await setup(t,undefined,s.root);
  const state=await fetch(next.url+'state',{headers:{'x-sewrelay-session':next.token}}).then(r=>r.json());
  assert.equal(state.txHash,verified.txHash);
  assert.equal((await next.step('reconcile',2))[0],409);
});
