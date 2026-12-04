import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createReadOnlyAdapters, fixture, start, review } from './helper.mjs';
import { recordedPreview, reservationExpiry, validatePreview } from './read-only.mjs';
import { recover } from './lifecycle.mjs';
import { claimVault } from './claim-vault.mjs';

test('captured preview still validates its inverse indicative rate',()=>{
  const result=validatePreview(recordedPreview);
  assert.equal(result.buyAmount,'1440703952');
  assert.throws(()=>validatePreview({...recordedPreview,rateRay:'1440703952000000000000000000000'}),/preview-rate-inconsistent/);
});
test('read-only preview transport never sends taker or a proof',async()=>{
  const now=Date.parse('2026-12-03T09:00:00Z');
  const a=createReadOnlyAdapters({now:()=>now,transport:async(url,opts)=>{
    assert.match(url,/\/v2\/rfq\/preview$/);
    assert.deepEqual(Object.keys(JSON.parse(opts.body)).sort(),['buyToken','chainId','sellAmount','sellToken']);
    return Response.json({data:{...recordedPreview,status:'preview'}},{headers:{date:new Date(now).toUTCString()}});
  }});
  assert.equal((await a.preview()).buyAmount,recordedPreview.buyAmount);
});
test('recorded-hash recovery uses only chain identity and public transaction reads',async()=>{
  const methods=[];
  const a=createReadOnlyAdapters({transport:async(_,opts)=>{
    const {id,method}=JSON.parse(opts.body);methods.push(method);
    return Response.json({jsonrpc:'2.0',id,result:method==='eth_chainId'?'0xa4ec':null});
  }});
  assert.equal((await a.recordedTransaction('0x'+'11'.repeat(32))).status,'unresolved');
  assert.deepEqual(methods,['eth_chainId','eth_getTransactionByHash','eth_getTransactionReceipt']);
});
test('interrupted staged requests stay held and known hashes remain read-only',()=>{
  const hash='0x'+'ab'.repeat(32);
  for(const phase of ['approval-pending','firm-pending','swap-pending'])
    assert.equal(recover({phase,mode:'synthetic'}).phase,'unknown-outcome-hold');
  for(const phase of ['approval-recorded','swap-recorded'])
    assert.deepEqual(recover({phase,mode:'synthetic',hash}),{phase:'recorded-hash-read-only',mode:'synthetic',hash});
});
test('Windows claim vault verifies owner-only ACL and DPAPI with synthetic input',{skip:process.platform!=='win32'},()=>{
  const vault=claimVault();
  const token='rfqc_'+'synthetic'+'Fixture';
  vault.put('rfq_fixture',token);
  vault.verify('rfq_fixture');
  assert.equal(vault.get('rfq_fixture'),token);
  const [name]=readdirSync(vault.directory);
  assert.doesNotMatch(readFileSync(join(vault.directory,name),'utf8'),/rfqc_/);
  assert.throws(()=>vault.put('rfq_fixture',token),/claim-vault-rejected/);
});


test('two RPCs bind observations and the swap simulation requires exact allowance',async()=>{
  const now=Date.parse('2026-12-03T09:00:00Z');
  const blockHash='0x'+'34'.repeat(32);
  const methods=[];
  const reactor='0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3';
  const feeController='0x356f4FBe18893997D2F893AE8860eD6060b4521d';
  const wallet='0xfb156464412d4FB0b87802c9cfDb5833dd7C648d';
  const word=x=>'0x'+(typeof x==='string'?x.slice(2):x.toString(16)).padStart(64,'0');
  let allowance=0n,otherAllowance,otherHeight='0x10',otherHash=blockHash;
  const providers=new Set();
  const a=createReadOnlyAdapters({now:()=>now,transport:async(url,opts)=>{
    providers.add(url);
    const secondary=url==='https://forno.celo.org';
    const {id,method,params}=JSON.parse(opts.body);
    methods.push(method);
    let result;
    switch(method){
      case 'eth_getBlockByNumber': result={hash:secondary?otherHash:blockHash,number:params[0]==='latest'?(secondary?otherHeight:'0x10'):params[0],timestamp:'0x'+(now/1000).toString(16)};break;
      case 'eth_chainId':result='0xa4ec';break;
      case 'eth_getTransactionCount':result='0x3';break;
      case 'eth_getBalance':result='0xde0b6b3a7640000';break;
      case 'eth_getCode':result='0x';break;
      case 'eth_gasPrice':result='0x2e90edd000';break;
      case 'eth_estimateGas':result='0x3d090';break;
      case 'eth_call': {
        const data=params[0].data;
        if(data===tagged) {result='0x';break;}
        if(data.startsWith('0x70a08231')) {result=word(1000000n);break;}
        if(data.startsWith('0xdd62ed3e')) {result=word(secondary?(otherAllowance??allowance):allowance);break;}
        if(data==='0x313ce567') {result=word(6n);break;}
        if(params[0].to.toLowerCase()===reactor.toLowerCase()) {result=word(feeController);break;}
        if(params[0].to.toLowerCase()===feeController.toLowerCase()) {
          // Return the immutable constants using the selectors observed in the production ABI.
          const selector=await selectors();
          if(data===selector.fee) {result=word(2n);break;}
          if(data===selector.recipient) {result=word(wallet);break;}
        }
        throw Error('unexpected selector');
      }
      default:throw Error('unexpected method');
    }
    return Response.json({jsonrpc:'2.0',id,result});
  }});
  const tagged=fixture().receipt.transaction.data;
  const tx={chainId:42220,from:wallet,to:reactor,nonce:3,value:'0x0',data:tagged};
  const request={transaction:tx,calldataHash:review(fixture()).calldataHash,gross:1000000n,expiresAt:now+40000,previewClock:now};
  await assert.rejects(a.simulateSwap(request),/simulation-precondition/);
  assert.ok(!methods.includes('eth_estimateGas'));
  allowance=1000000n;
  const unchanged=await a.simulateSwap(request);
  assert.equal(unchanged.allInVerified,false);
  assert.equal(unchanged.calldataHash,request.calldataHash);
  await assert.rejects(a.simulateSwap({...request,transaction:{...tx,data:'0x00'+tagged.slice(4)}}),/simulation-calldata-mismatch/);
  assert.ok(methods.includes('eth_estimateGas'));
  assert.equal(providers.size,2);
  otherHeight='0x11';
  assert.equal((await a.snapshot()).at,'0x10');
  otherHeight='0x12';
  await assert.rejects(a.snapshot(),/rpc-head-disagreement/);
  otherHeight='0x10';
  otherAllowance=999999n;
  await assert.rejects(a.snapshot(),/rpc-state-disagreement/);
  otherAllowance=allowance;
  otherHash='0x'+'ab'.repeat(32);
  await assert.rejects(a.snapshot(),/rpc-state-disagreement/);
});

async function selectors() {
  const { pathToFileURL }=await import('node:url');
  const { tmpdir }=await import('node:os');
  const sdk=join(tmpdir(),'sewrelay-r0-tools-34212af6a6b84c35bb3c00f8d2ea270f','node_modules','viem');
  const pkg=JSON.parse(readFileSync(join(sdk,'package.json'),'utf8'));
  const {toFunctionSelector}=await import(pathToFileURL(join(sdk,pkg.module)));
  return {fee:toFunctionSelector('FEE_BPS()'),recipient:toFunctionSelector('feeRecipient()')};
}

test('read-only endpoint requires the session and cannot run fixture or wallet steps',async t=>{
  const calls=[];
  const server=await start({mode:'live-read-only',adapters:{
    snapshot:async()=>{calls.push('chain');return {machine:5000,blockMs:4999,nonce:3};},
    preview:async()=>{calls.push('preview');return {machine:5001,textile:5000,buyAmount:'1440703952'};}
  }});
  t.after(()=>server.close());
  const send=async(action,authenticated=true)=>fetch(server.url+'step',{method:'POST',headers:{
    origin:server.url.slice(0,-1),'content-type':'application/json',...(authenticated?{'x-sewrelay-session':server.token}:{})
  },body:JSON.stringify({action,revision:0})});
  assert.equal((await send('inspect',false)).status,403);
  assert.equal((await send('firm')).status,423);
  assert.equal((await send('review')).status,409);
  assert.deepEqual(calls,[]);
  const inspected=await send('inspect');
  assert.equal(inspected.status,200);
  assert.deepEqual(await inspected.json(),{mode:'live-read-only',nonce:3,clockSpreadMs:2,previewBuyAmount:'1440703952',live:'locked'});
  assert.deepEqual(calls,['chain','preview']);
});

test('Textile status claim stays in the request header and output is allowlisted',async()=>{
  const claim='rfqc_'+'syntheticStatus';
  const a=createReadOnlyAdapters({transport:async(url,opts)=>{
    assert.match(url,/\/v2\/rfq\/rfq_fixture$/);
    assert.equal(opts.method,'GET');
    assert.equal(opts.headers['X-Rfq-Claim'],claim);
    return Response.json({data:{rfqId:'rfq_fixture',status:'submitted',claimToken:claim,signature:'fixture-secret'}});
  }});
  assert.deepEqual(await a.textileStatus('rfq_fixture',{get:()=>claim}),{status:'submitted'});
});
test('recorded receipt must match the canonical block at its claimed height',async()=>{
  const hash='0x'+'11'.repeat(32);
  const blockHash='0x'+'22'.repeat(32);
  const mined={blockNumber:'0x10',blockHash};
  let canonical={number:mined.blockNumber,hash:blockHash};
  const a=createReadOnlyAdapters({transport:async(_,opts)=>{
    const {id,method,params}=JSON.parse(opts.body);
    const results={
      eth_chainId:'0xa4ec',
      eth_getTransactionByHash:{hash,...mined},
      eth_getTransactionReceipt:{transactionHash:hash,...mined},
      eth_getBlockByNumber:canonical,
    };
    assert.ok(Object.hasOwn(results,method));
    if(method==='eth_getBlockByNumber') assert.deepEqual(params,[mined.blockNumber,false]);
    return Response.json({jsonrpc:'2.0',id,result:results[method]});
  }});
  assert.equal((await a.recordedTransaction(hash)).status,'observed');
  canonical={...canonical,hash:'0x'+'33'.repeat(32)};
  assert.equal((await a.recordedTransaction(hash)).status,'unresolved');
  canonical=null;
  assert.equal((await a.recordedTransaction(hash)).status,'unresolved');
});
test('read-only swap evidence re-decodes actual-format transfer logs and the single R0 attribution suffix',()=>{
  const s=fixture();
  // Reuse fixture logs and approved calldata, represented in JSON-RPC format.
  const base=s.response.body.data.transactions.swap.data;
  const hash=s.receipt.hash, blockHash='0x'+'66'.repeat(32), blockNumber='0x10';
  const expected={hash,nonce:'0x3',untaggedData:base,sellAmount:'1000000',buyAmount:'1440000000',feeAmount:'199'};
  const observation={kind:'live-read-only',status:'observed',transaction:{
    ...s.receipt.transaction,hash,chainId:'0xa4ec',nonce:'0x3',type:'0x2',input:s.receipt.transaction.data,
    gas:'0x10',maxFeePerGas:'0x5'
  },receipt:{transactionHash:hash,status:'0x1',blockHash,blockNumber,type:'0x2',
    gasUsed:'0xf',effectiveGasPrice:'0x4',l1Fee:'0x2',operatorFeeScalar:'0x0',operatorFeeConstant:'0x1',
    logs:s.receipt.logs.map((log,index)=>({...log,removed:false,transactionHash:hash,blockHash,blockNumber,logIndex:'0x'+index.toString(16)}))
  }};
  const venue={status:'filled',txHash:hash,sellAmount:1000000n,buyAmount:1440000000n,feeAmount:199n};
  const adapter=createReadOnlyAdapters();
  const verify=(observed,plan=expected,status=venue)=>adapter.reconcileRecordedSwap(observed,plan,status);
  assert.deepEqual(verify(observation),{status:'observed',debit:1000000n,credit:1440000000n,fee:{status:'observed',wei:63n}});
  assert.throws(()=>verify({...observation,transaction:{...observation.transaction,input:base}}),/attribution/);
  assert.throws(()=>verify(observation,expected,{...venue,feeAmount:198n}),/status/);
  assert.throws(()=>verify({...observation,receipt:{...observation.receipt,logs:observation.receipt.logs.slice(1)}}),/receipt-transfer/);
  assert.throws(()=>verify({...observation,receipt:{...observation.receipt,logs:[...observation.receipt.logs,observation.receipt.logs[0]]}}),/receipt-log/);
  assert.deepEqual(verify({...observation,receipt:{...observation.receipt,l1Fee:undefined}}).fee,{status:'unverified'});
  assert.deepEqual(verify({...observation,receipt:{...observation.receipt,operatorFeeScalar:'0x1'}}).fee,{status:'unverified'});
});

test('passing the latest reservation deadline never attests release',()=>{
  const deadline='2026-12-03T09:00:00.000Z', ms=Date.parse(deadline);
  assert.deepEqual(reservationExpiry(deadline,ms),{pastDeadline:false,clearanceVerified:false});
  assert.deepEqual(reservationExpiry(deadline,ms+1),{pastDeadline:true,clearanceVerified:false});
  assert.throws(()=>reservationExpiry('invalid',ms),/deadline/);
});
test('filled Textile status rejects malformed amounts and wrong chain',async()=>{
  const rfqId='rfq_fixture',txHash='0x'+'12'.repeat(32);
  const valid={rfqId,txHash,status:'filled',chainId:42220,taker:'0xfb156464412d4FB0b87802c9cfDb5833dd7C648d',
    sellToken:'0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e',buyToken:'0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f',
    sellAmount:'1000000',buyAmount:'1440000000',feeAmount:'199'};
  let data=valid;
  const a=createReadOnlyAdapters({transport:async()=>Response.json({data})});
  const read=()=>a.textileStatus(rfqId,{get:()=> 'rfqc_syntheticStatus'});
  assert.equal((await read()).feeAmount,199n);
  for(const bad of [{sellAmount:1000000},{buyAmount:'0'},{feeAmount:'10001'},{chainId:1},{rfqId:'rfq_other'}]){
    data={...valid,...bad};
    await assert.rejects(read(),/textile-status-unverified/);
  }
});

test('terminal claim retention keeps failed and expired tokens 24 hours across reopening',{skip:process.platform!=='win32'},()=>{
  const vault=claimVault();
  const token='rfqc_'+'syntheticRetention';
  const now=Date.parse('2026-12-04T09:00:00Z');
  for(const status of ['failed','expired']){
    const id='rfq_'+status;
    vault.put(id,token);
    assert.equal(vault.expire(id,status,now),false);
    const reopened=claimVault(vault.directory);
    assert.equal(reopened.expire(id,status,now+86399999),false);
    assert.equal(reopened.get(id),token);
    assert.equal(reopened.expire(id,status,now+86400000),true);
    assert.throws(()=>reopened.get(id),/claim-vault-rejected/);
  }
  vault.put('rfq_filled',token);
  assert.throws(()=>vault.expire('rfq_filled','submitted',now),/claim-retention-invalid/);
  assert.equal(vault.get('rfq_filled'),token);
  assert.equal(vault.expire('rfq_filled','filled',now),true);
  assert.throws(()=>vault.get('rfq_filled'),/claim-vault-rejected/);
});

test('claim retention is applied only after validated Textile terminal status',async()=>{
  const calls=[];
  const vault={get:()=> 'rfqc_syntheticRetention',expire:(...args)=>calls.push(args)};
  let data={rfqId:'rfq_fixture',status:'submitted'};
  const adapters=createReadOnlyAdapters({now:()=>42,transport:async()=>Response.json({data})});
  await adapters.reconcileClaimRetention('rfq_fixture',vault);
  assert.deepEqual(calls,[]);
  data={rfqId:'rfq_wrong',status:'expired'};
  await assert.rejects(adapters.reconcileClaimRetention('rfq_fixture',vault),/textile-status-unverified/);
  assert.deepEqual(calls,[]);
  data={rfqId:'rfq_fixture',status:'expired'};
  await adapters.reconcileClaimRetention('rfq_fixture',vault);
  assert.deepEqual(calls,[['rfq_fixture','expired',42]]);
});

test('tagged swap preserves the full original byte prefix and uses one SDK suffix',async()=>{
  const {pathToFileURL}=await import('node:url');
  const {tmpdir}=await import('node:os');
  const sdkRoot=join(tmpdir(),'sewrelay-r0-tools-34212af6a6b84c35bb3c00f8d2ea270f','node_modules');
  async function pinned(name,version){
    const root=join(sdkRoot,name);
    const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
    assert.equal(pkg.version,version);
    return import(pathToFileURL(join(root,pkg.module)));
  }
  const tags=await pinned('@celo/attribution-tags','0.7.0');
  const viem=await pinned('viem','2.48.11');
  const sample=fixture();
  const original=sample.response.body.data.transactions.swap.data;
  const plan=review(sample);
  const suffix=tags.toDataSuffix('celo_a320d50f98ec');
  assert.equal(plan.unsigned.data,original+suffix.slice(2));
  assert.deepEqual(tags.fromDataSuffix(plan.unsigned.data),{schemaId:0,codes:['celo_a320d50f98ec']});
  assert.equal(plan.calldataHash,viem.keccak256(plan.unsigned.data));
  assert.notEqual(plan.calldataHash,viem.keccak256(original));
  sample.response.body.data.transactions.swap.data=plan.unsigned.data;
  assert.throws(()=>review(sample),/existing-attribution/);
});

test('run and attempt recover an RFQ ID and claim only through owner DPAPI',{skip:process.platform!=='win32'},()=>{
  const run='11111111-1111-4111-8111-111111111111';
  const id='rfq_syntheticRun';
  const claim='rfqc_syntheticRun';
  const vault=claimVault();
  vault.putForRun(run,1,id,claim);
  for(const file of readdirSync(vault.directory))
    assert.doesNotMatch(readFileSync(join(vault.directory,file),'utf8'),/rfq(c)?_/);
  const reopened=claimVault(vault.directory);
  assert.deepEqual(reopened.getForRun(run,1),{id,claim});
  assert.throws(()=>reopened.getForRun(run,2),/claim-vault-rejected/);
  assert.equal(reopened.expireForRun(run,1,'filled',42),true);
  assert.throws(()=>reopened.getForRun(run,1),/claim-vault-rejected/);
});
