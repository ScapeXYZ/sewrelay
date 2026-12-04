import { createServer } from 'node:http';
import { signDisplayedProof, sendReviewedSwap } from './owner-wallet.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createOfflineKeylessG3, fixture, start } from './helper.mjs';

const hash='0x'+'44'.repeat(32);
const signature='0x'+'66'.repeat(65);
function setup() {
  const sample=fixture();
  const account=sample.account;
  const root=mkdtempSync(join(tmpdir(),'sewrelay-d6-'));
  const dir=join(root,'keyless-offline');
  const blockHash='0x'+'aa'.repeat(32);
  const receipt={mode:'synthetic',status:'observed',transaction:{
    hash,chainId:'0xa4ec',from:account.wallet,to:account.sellToken,nonce:'0x2',value:'0x0',
    input:sample.approvalReceipt.transaction.data,type:'0x2',blockHash,blockNumber:'0x10',
    gas:'0x10000',maxFeePerGas:'0x100000'
  },receipt:{
    transactionHash:hash,status:'0x1',type:'0x2',blockHash,blockNumber:'0x10',
    gasUsed:'0x100',effectiveGasPrice:'0x100',l1Fee:'0x0',operatorFeeScalar:'0x0',operatorFeeConstant:'0x0'
  }};
  receipt.canonicalBlock={number:'0x10',hash:blockHash};
  receipt.receipt={status:'0x1',transactionHash:hash,blockHash,blockNumber:'0x10'};
  const snap={mode:'synthetic',chainId:42220,wallet:account.wallet,sellToken:account.sellToken,reactor:account.reactor,
    nonce:3,allowance:1000000n,token:1000000n,at:'0x10',blockHash};
  let time=sample.clock.machine;
  let signer=account.wallet;

  let failure;
  const sends=[], claims=[];
  const options={root,simulateSwap:async request=>({calldataHash:request.calldataHash,nonce:request.transaction.nonce}),chainObservation:async()=>({receipt,snapshot:snap,clock:{
    machine:time,block:time,textile:time},preview:{...sample.preview,at:time}}),
    recoverSigner:async()=>signer,storeClaim:(...args)=>claims.push(args),
    transport:async request=>{
      const events=readdirSync(dir).filter(x=>/^\d/.test(x)).map(x=>JSON.parse(readFileSync(join(dir,x),'utf8')));
      assert.equal(events.at(-1).gate,'G3');
      assert.equal(events.at(-1).type,'intent');
      sends.push(request);
      if(failure instanceof Error) throw failure;
      return failure??sample.response;
    }};
  const open=()=>createOfflineKeylessG3(options);
  const service=open();
  const authorization=(gate,active=service)=>({revision:active.state.revision,confirmation:'REVIEW '+gate+' '+active.state.runId});
  async function g2(){await service.recordApproval({...authorization('G2'),hash,expectedNonce:2});}
  const challenge=(active=service)=>active.prepareProof(authorization('G3',active));
  const send=(proof,active=service)=>active.request({...authorization('G3',active),nonce:proof.message.nonce,signature});
  return {options,service,open,g2,challenge,send,authorization,sends,claims,receipt,snap,sample,dir,account,
    setSigner:value=>{signer=value;},advance:ms=>{time+=ms;},fail:value=>{failure=value;}};
}

test('canonical G2, exact typed proof and one persistent keyless request',async()=>{
  const f=setup();
  await assert.rejects(f.challenge(),/approval/);
  await f.g2();
  const proof=await f.challenge();
  assert.deepEqual(proof.domain,{name:'Textile Proof of Funds',version:'2',chainId:42220});
  assert.equal(proof.primaryType,'ProofOfFunds');
  assert.equal(proof.message.wallet,f.account.wallet);
  assert.deepEqual(proof.types.ProofOfFunds.map(x=>x.name),['purpose','wallet','chainId','nonce','issuedAt']);
  assert.match(proof.message.nonce,/^0x[0-9a-f]{64}$/);
  const result=await f.send(proof);
  assert.equal(result.status,'quoted');
  assert.deepEqual(f.sends[0],{method:'POST',url:'https://api.textilecredit.com/v2/rfq/request',redirect:'error',
    body:{chainId:42220,sellToken:f.account.sellToken,buyToken:f.account.buyToken,sellAmount:'1000000',
      taker:f.account.wallet,takerProof:{nonce:proof.message.nonce,issuedAt:proof.message.issuedAt,signature}}});
  assert.equal(f.claims.length,1);
  const persisted=readdirSync(f.dir).map(x=>readFileSync(join(f.dir,x),'utf8')).join('');
  assert.doesNotMatch(persisted,/rfqc_|rfq_fixture_only|66666666|"encodedOrder"/);
  await assert.rejects(f.send(proof),/gate-order/);
  assert.equal(f.sends.length,1);
});

test('wrong signer, wrong run, stale challenge and changed allowance cannot dispatch',async()=>{
  const f=setup();
  await f.g2();
  const proof=await f.challenge();
  await assert.rejects(f.service.request({revision:f.service.state.revision,confirmation:'REVIEW G3 wrong',
    nonce:proof.message.nonce,signature}),/activation/);
  f.setSigner(f.account.sellToken);
  await assert.rejects(f.send(proof),/signer/);
  f.setSigner(f.account.wallet);
  const stale=await f.challenge();
  f.advance(40001);
  await assert.rejects(f.send(stale),/stale/);
  const fresh=await f.challenge();
  f.snap.allowance=999999n;
  await assert.rejects(f.send(fresh),/approval/);
  assert.equal(f.sends.length,0);
});

test('unobserved or mismatched approval cannot authorize G3',async()=>{
  const f=setup();
  f.receipt.status='unresolved';
  await assert.rejects(f.g2(),/approval/);
  f.receipt.status='observed';
  f.receipt.canonicalBlock.hash='0x'+'bb'.repeat(32);
  await assert.rejects(f.g2(),/approval/);
  f.receipt.canonicalBlock.hash=f.receipt.receipt.blockHash;
  f.receipt.transaction.input+='00';
  await assert.rejects(f.g2(),/approval/);
  assert.equal(f.sends.length,0);
});

test('malformed deadlines stop and uncertain dispatch cannot be replayed across restart',async()=>{
  const f=setup();
  await f.g2();
  const proof=await f.challenge();
  f.sample.response.body.data.quote.latestOrderDeadline=f.sample.response.body.data.quote.expiresAt;
  await assert.rejects(f.send(proof),/quote/);
  assert.equal(f.claims.length,1);
  const recovered=f.open();
  assert.equal(recovered.state.phase,'unknown-outcome-hold');
  await assert.rejects(f.challenge(recovered));
  assert.equal(f.sends.length,1);
});

test('one documented stale-proof recovery and a strict three-request cap',async()=>{
  const f=setup();
  await f.g2();
  const stale={http:401,body:{error:{code:'unauthorized',details:{reason:'proof_of_control_stale'}}}};
  f.fail(stale);
  assert.equal((await f.send(await f.challenge())).status,'fresh-proof-required');
  f.fail(undefined);
  await f.send(await f.challenge());
  f.advance(60001);
  const retryAt=await f.service.scheduleExpiry();
  f.advance(retryAt-f.sample.clock.machine-60001-1);
  await assert.rejects(f.challenge(),/deadline/);
  f.advance(1);
  // A third unsuccessful response consumes the last persisted request.
  f.fail(stale);
  await assert.rejects(f.send(await f.challenge()),/unverified/);
  assert.equal(f.service.state.firmRequests,3);
  await assert.rejects(f.challenge(),/limit/);
  assert.equal(f.sends.length,3);
});

test('real EIP-712 recovery rejects the fake signature without reaching transport',async()=>{
  const f=setup();
  await f.g2();
  const service=createOfflineKeylessG3({...f.options,recoverSigner:undefined});
  const proof=await f.challenge(service);
  await assert.rejects(f.send(proof,service),/proof-signer-invalid/);
  assert.equal(f.sends.length,0);
});

test('unknown transport outcome is held after restart and errors are redacted',async()=>{
  const f=setup();
  await f.g2();
  f.fail(Error('raw transport secret'));
  await assert.rejects(f.send(await f.challenge()),{message:'rfq-outcome-unknown'});
  const recovered=f.open();
  assert.equal(recovered.state.phase,'unknown-outcome-hold');
  await assert.rejects(f.challenge(recovered),/gate-order/);
  assert.equal(f.sends.length,1);
});

test('claim storage errors cannot publish a quote or leak the claim',async()=>{
  const f=setup();
  await f.g2();
  const active=createOfflineKeylessG3({...f.options,storeClaim:(_id,claim)=>{throw Error(claim);}});
  await assert.rejects(f.send(await f.challenge(active),active),{message:'claim-storage-failed'});
  assert.equal(f.open().state.phase,'unknown-outcome-hold');
  assert.equal(f.sends.length,1);
});

test('keyless HTTP adapter emits only documented fields and rejects redirect, malformed JSON and oversized bodies',async()=>{
  const {createKeylessRfqTransport}=await import('./keyless-g3.mjs');
  const f=setup();
  const route={chainId:42220,sellToken:f.account.sellToken,buyToken:f.account.buyToken,sellAmount:'1000000',taker:f.account.wallet};
  const body={...route,takerProof:{issuedAt:1000,nonce:hash,signature}};
  let response=Response.json({data:{status:'no_quote'}});
  let sent=0;
  const send=createKeylessRfqTransport(async(url,options)=>{
    sent++;
    assert.equal(url,'https://api.textilecredit.com/v2/rfq/request');
    assert.equal(options.redirect,'error');
    assert.deepEqual(options.headers,{'content-type':'application/json'});
    assert.deepEqual(JSON.parse(options.body),body);
    return response;
  },route);
  const request={url:'https://api.textilecredit.com/v2/rfq/request',method:'POST',redirect:'error',body};
  assert.equal((await send(request)).http,200);
  await assert.rejects(send({...request,body:{...body,includeAttribution:true}}),/rfq-request-invalid/);
  await assert.rejects(send({...request,body:route}),/rfq-request-invalid/);
  assert.equal(sent,1);
  for (const invalid of [Response.redirect('https://invalid.example'),new Response('{',{headers:{'content-type':'application/json'}}),
    Response.json({padding:'x'.repeat(65536)})]) {
    response=invalid;
    await assert.rejects(send(request),/rfq-outcome-unknown/);
  }
  assert.equal(sent,4);
});

test('G4 fixture guard requires independent authorization, bound simulation and manual fee review',async()=>{
  const f=setup();
  await f.g2();
  await f.send(await f.challenge());
  const auth=f.authorization('G4');
  const prompt={ownerDecision:true,feeWei:'250000000000000000',screenshotSha256:hash};
  await assert.rejects(f.service.reviewSwap({...auth,confirmation:f.authorization('G3').confirmation,prompt}),/activation/);
  await assert.rejects(f.service.reviewSwap({...auth,prompt:{...prompt,feeWei:'250000000000000001'}}),/fee-ceiling/);
  const evidence=await f.service.reviewSwap({...auth,prompt});
  assert.equal(evidence.status,'offline-intent-recorded');
  assert.equal(f.open().state.phase,'unknown-outcome-hold');
  await assert.rejects(f.service.reviewSwap({...f.authorization('G4'),prompt}),/swap-review-unavailable/);
});

test('G4 refuses stale expiry after simulation returns',async()=>{
  const f=setup();
  await f.g2();
  const service=createOfflineKeylessG3({...f.options,simulateSwap:async input=>{
    f.advance(40001);
    return {calldataHash:input.calldataHash,nonce:input.transaction.nonce};
  }});
  await f.send(await f.challenge(service),service);
  await assert.rejects(service.reviewSwap({...f.authorization('G4',service),
    prompt:{ownerDecision:true,feeWei:'1',screenshotSha256:hash}}),/quote-expiry/);
  assert.equal(service.state.pending,null);
});

async function dryRun(t,variant='baseline',overrides={}) {
  const f=setup();
  const sample=fixture(variant);
  if(variant==='multiOrder')sample.response.body.data.quote.orders.push(sample.response.body.data.quote.orders[0]);
  if(variant==='wrongReactor')sample.response.body.data.quote.reactor=f.account.sellToken;
  const privateClaims=new Map();
  const statusReads=[];
  const sent=[];
  const server=createServer(async(req,res)=>{
    const chunks=[];
    for await (const chunk of req)chunks.push(chunk);
    sent.push({method:req.method,body:JSON.parse(Buffer.concat(chunks))});
    res.writeHead(sample.response.http,{'content-type':'application/json'});
    res.end(JSON.stringify(sample.response.body));
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  t.after(()=>server.close());
  const options={...f.options,transport:undefined,exposeSwap:true,
    fetchResponse:(uri,opts)=>{
      assert.equal(uri,'https://api.textilecredit.com/v2/rfq/request');
      return fetch('http://127.0.0.1:'+server.address().port+'/rfq/request',{...opts,signal:AbortSignal.timeout(3000)});
    },
    storeClaim:(id,claim,run,attempt)=>privateClaims.set(run+':'+attempt,{id,claim}),
    loadClaim:(run,attempt)=>privateClaims.get(run+':'+attempt),
    reconcileStatus:async({claim})=>{assert.match(claim,/^rfqc_/);return {status:'quoted'};},
    reconcileSwap:async hash=>{statusReads.push(hash);return {status:'observed'};},...overrides};
  const flow=createOfflineKeylessG3(options);
  await flow.recordApproval({...f.authorization('G2',flow),hash,expectedNonce:2});
  const open=async (ownerFlow,flag=true)=>{
    const app=await start({ownerDryRun:flag,ownerFlow});
    t.after(()=>app.close());
    return {app,call:async(action,input={})=>{
      const response=await fetch(app.url+'owner-action',{method:'POST',headers:{
        origin:new URL(app.url).origin,'x-sewrelay-session':app.token,'content-type':'application/json'},
        body:JSON.stringify({action,...input}),signal:AbortSignal.timeout(5000)});
      return {status:response.status,body:await response.json()};
    }};
  };
  const {app,call}=await open(flow);
  const walletRequests=[];
  const wallet={request:async request=>{
    walletRequests.push(request);
    if(request.method==='eth_chainId')return '0xa4ec';
    if(request.method==='eth_accounts')return [f.account.wallet];
    if(request.method==='eth_signTypedData_v4')return signature;
    if(request.method==='eth_sendTransaction')return hash;
    throw Error('unexpected wallet method');
  }};
  const gates=(gate,active=flow)=>f.authorization(gate,active);
  const prove=async()=>{
    const start=await call('prepare',gates('G3'));
    assert.equal(start.status,200);
    const displayed=start.body.proof.wire;
    const result=await signDisplayedProof(wallet,displayed);
    const signed=walletRequests.findLast(request=>request.method==='eth_signTypedData_v4');
    assert.equal(signed.params[1],displayed);
    assert.equal(flow.proofDigest(JSON.parse(signed.params[1])),start.body.proof.digest);
    return call('request',{...gates('G3'),nonce:start.body.proof.nonce,digest:start.body.proof.digest,signature:result});
  };
  return {...f,app,flow,open,call,prove,wallet,gates,options,sent,statusReads,privateClaims};
}

test('loopback RFQ and stub wallet complete separately authorized G3 and G4, restart reconciles hash only',async t=>{
  const h=await dryRun(t);
  assert.match(await fetch(h.app.url).then(r=>r.text()),/Sign the displayed proof/);
  assert.equal((await h.call('prepare',{...h.gates('G3'),confirmation:'wrong'})).status,409);
  assert.equal((await h.prove()).body.summary.status,'quoted');
  assert.equal(h.sent.length,1);
  const prompt={ownerDecision:true,screenshotSha256:hash,feeWei:'250000000000000000'};
  assert.equal((await h.call('swap',{...h.gates('G4'),prompt:{...prompt,feeWei:'250000000000000001'}})).status,409);
  const swap=await h.call('swap',{...h.gates('G4'),prompt});
  assert.equal(swap.status,200);
  const recorded=await sendReviewedSwap(h.wallet,swap.body.transaction);
  assert.equal((await h.call('swapHash',{...h.gates('G4'),hash:recorded})).body.summary.status,'recorded-hash-read-only');
  const restarted=createOfflineKeylessG3(h.options);
  const after=await h.open(restarted);
  assert.equal((await after.call('status')).body.summary.status,'receipt-observed');
  assert.deepEqual(h.statusReads,[recorded]);
  assert.equal((await after.call('swap',{...h.gates('G4',restarted),prompt})).status,409);
  assert.equal(h.sent.length,1);
});

for(const variant of ['wrongContract','tag','expired','multiOrder','wrongReactor']){
  test('owner dry run refuses '+variant,async t=>{
    const h=await dryRun(t,variant);
    assert.equal((await h.prove()).status,409);
    assert.equal(h.privateClaims.size,1);
    assert.equal(h.flow.state.pending,'G3');
    assert.equal(h.sent.length,1);
  });
}

test('wrong chain or active account never opens a wallet prompt',async()=>{
  for(const [chain,account] of [['0x1','0xfb156464412d4FB0b87802c9cfDb5833dd7C648d'],
    ['0xa4ec','0x1111111111111111111111111111111111111111']]){
    let prompts=0;
    const provider={request:async ({method})=>{
      if(method==='eth_chainId')return chain;
      if(method==='eth_accounts')return [account];
      prompts++;
    }};
    await assert.rejects(signDisplayedProof(provider,'{}'),/wallet-or-chain-mismatch/);
    await assert.rejects(sendReviewedSwap(provider,{}),/wallet-or-chain-mismatch/);
    assert.equal(prompts,0);
  }
});

test('default routes refuse owner actions and simulation revert issues no transaction',async t=>{
  const h=await dryRun(t,'baseline',{simulateSwap:async()=>{throw Error('stub simulation revert');}});
  await assert.rejects(start({ownerFlow:h.flow}),/mode-conflict/);
  const baseline=await h.open(undefined,false);
  assert.equal((await baseline.call('status')).status,423);
  await h.prove();
  const result=await h.call('swap',{...h.gates('G4'),prompt:{ownerDecision:true,screenshotSha256:hash,feeWei:'1'}});
  assert.equal(result.status,409);
  assert.equal(result.body.transaction,undefined);
  assert.equal(h.flow.state.pending,null);
});

test('crash after claim persistence recovers private RFQ status without replay or returning its token',async t=>{
  const storage=new Map();
  const h=await dryRun(t,'baseline',{
    storeClaim:(id,claim,run,attempt)=>{storage.set(run+':'+attempt,{id,claim});throw Error('interrupted after persistence');},
    loadClaim:(run,attempt)=>storage.get(run+':'+attempt)
  });
  assert.equal((await h.prove()).status,409);
  const restored=createOfflineKeylessG3(h.options);
  assert.equal(restored.state.phase,'unknown-outcome-hold');
  assert.equal(restored.state.unknownUntil,h.sample.clock.machine+300000);
  const after=await h.open(restored);
  const result=await after.call('status');
  assert.equal(result.body.summary.status,'quoted');
  assert.doesNotMatch(JSON.stringify(result.body),/rfqc_|rfq_fixture/);
  assert.equal((await after.call('prepare',h.gates('G3',restored))).status,409);
  assert.equal(h.sent.length,1);
});

test('forty-second proof boundary and restart-persistent three-prompt limit',async()=>{
  const f=setup();
  await f.g2();
  const proof=await f.challenge();
  f.advance(40000);
  f.fail({http:401,body:{error:{code:'unauthorized',details:{reason:'proof_of_control_stale'}}}});
  assert.equal((await f.send(proof)).status,'fresh-proof-required');
  assert.equal(f.sends.length,1);
  const other=setup();
  await other.g2();
  await other.challenge();
  await other.challenge();
  await other.challenge();
  assert.equal(other.open().state.proofPrompts,3);
  await assert.rejects(other.challenge(other.open()),/proof-prompt-limit/);
  assert.equal(other.sends.length,0);
});

for(const reason of ['proof_of_control_required','proof_of_control_invalid','proof_of_control_replayed']){
  test('firm 401 '+reason+' follows the authorized recovery policy',async()=>{
    const f=setup();
    await f.g2();
    f.fail({http:401,body:{error:{code:'unauthorized',details:{reason}}}});
    const proof=await f.challenge();
    if(reason==='proof_of_control_required'){
      assert.equal((await f.send(proof)).status,'fresh-proof-required');
      const retry=await f.challenge();
      assert.notEqual(retry.message.nonce,proof.message.nonce);
      await assert.rejects(f.send(retry),/retry-unverified/);
    }else{
      await assert.rejects(f.send(proof),/rfq-outcome-unverified/);
      await assert.rejects(f.challenge(f.open()),/gate-order/);
      assert.equal(f.sends.length,1);
    }
  });
}
