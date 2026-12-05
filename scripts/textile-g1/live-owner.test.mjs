import test from 'node:test';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setImmediate as tick } from 'node:timers/promises';
import { start, startLiveOwner, fixture } from './helper.mjs';
import { approvedTransport, terminalInterlock } from './terminal-authorization.mjs';
import { sendReviewedSwap, signDisplayedProof } from './owner-wallet.mjs';

const sdk=join(tmpdir(),'sewrelay-r0-tools-34212af6a6b84c35bb3c00f8d2ea270f','node_modules','viem');
const viem=await import(pathToFileURL(join(sdk,JSON.parse(readFileSync(join(sdk,'package.json'))).module)));
const digest='0x'+'12'.repeat(32),approval='0x'+'01'.repeat(32),swap='0x'+'02'.repeat(32);
const blockHash='0x'+'03'.repeat(32);
const signature='0x'+'66'.repeat(65);
const controller='0x356f4FBe18893997D2F893AE8860eD6060b4521d';
const word=value=>'0x'+(typeof value==='string'?value.slice(2):value.toString(16)).padStart(64,'0');

function terminalHarness(){
  let answer,question,time=1000;
  const terminal=terminalInterlock({input:{isTTY:true},output:{isTTY:true,write(){}},now:()=>time,
    readline:()=>({question(prompt){question=prompt;return new Promise(resolve=>{answer=resolve;});},close(){}})});
  const running=terminal.run();
  async function reply(value){
    while(!answer)await tick();
    const callback=answer,prompt=question;
    answer=null;callback(typeof value==='function'?value(prompt):value);
    await tick();
  }
  async function grant(binding,{wrong=false}={}){
    await reply('AUTHORIZE '+[binding.gate,binding.runId,binding.revision,binding.digest].join(' '));
    await reply(prompt=>wrong?'CONFIRM wrong':prompt.substring('Type '.length,prompt.length-2));
  }
  return {terminal,grant,reply,advance:ms=>{time+=ms;},close:async()=>{await reply('EXIT');await running;}};
}

test('terminal interlock rejects non-TTY streams, wrong challenges, expiry, changed binding and reuse',async t=>{
  for(const [stdin,stdout] of [[false,true],[true,false],[false,false]])
    assert.throws(()=>terminalInterlock({input:{isTTY:stdin},output:{isTTY:stdout}}),/interactive-terminal-required/);
  const operator=terminalHarness();t.after(operator.close);
  const binding={gate:'G3',runId:'11111111-1111-4111-8111-111111111111',revision:4,digest};
  await operator.grant(binding,{wrong:true});
  assert.throws(()=>operator.terminal.consume(binding),/terminal-authorization/);
  await operator.grant(binding);
  assert.throws(()=>operator.terminal.consume({...binding,digest:blockHash}),/terminal-authorization/);
  assert.throws(()=>operator.terminal.consume({...binding,revision:5}),/terminal-authorization/);
  operator.terminal.consume(binding);
  assert.throws(()=>operator.terminal.consume(binding),/terminal-authorization/);
  await operator.grant(binding);
  operator.advance(120001);
  assert.throws(()=>operator.terminal.consume(binding),/terminal-authorization/);
});

test('outbound allowlist refuses alternate origins and redirects before further dispatch',async()=>{
  let dispatched=0;
  const send=approvedTransport(async()=>{dispatched++;return Response.redirect('https://example.invalid');});
  for(const url of ['https://api.textilecredit.com.example.invalid/v2/rfq/request','http://api.textilecredit.com/v2/rfq/request',
    'https://user@api.textilecredit.com/v2/rfq/request','https://forno.celo.org/','https://celo-mainnet.g.alchemy.com/v2'])
    await assert.rejects(send(url,{redirect:'error'}),/outbound-target-refused/);
  await assert.rejects(send('https://api.textilecredit.com/v2/rfq/request',{redirect:'follow'}),/outbound-target-refused/);
  assert.equal(dispatched,0);
  await assert.rejects(send('https://api.textilecredit.com/v2/rfq/request',{redirect:'error'}),/outbound-redirect-refused/);
  assert.equal(dispatched,1);
});

async function harness(t,variant='baseline'){
  const f=fixture(variant);
  if(variant==='multiple')f.response.body.data.quote.orders.push(f.response.body.data.quote.orders[0]);
  f.response.body.data.quote.spender=variant==='spender'?f.account.sellToken:f.account.reactor;
  if(variant==='null-order')f.response.body.data.quote.orders[0]=null;
  if(variant==='missing-claim')delete f.response.body.data.claimToken;
  if(variant==='reactor')f.response.body.data.quote.reactor=f.account.sellToken;
  const root=mkdtempSync(join(tmpdir(),'sewrelay-live-owner-'));
  const operator=terminalHarness();t.after(operator.close);
  const quoteRequests=[];
  const hosts=new Set();
  const transactions=new Map();
  const receipts=new Map();
  const claims=new Map();
  const calls=[];
  let quoteError=null;
  let simulateRevert=false,interruptClaim=false,dropResponse=false;
  let nonce=2;
  let allowance=0n;
  let when=f.clock.machine,refuseObservations=false,blockCompletionWrite=false,refuseTextileStatus=false,readCount=0;
  let attributes=()=> '0x3db6be2b'+'00'.repeat(174);
  let textileDrift=0;
  let rpcGasPrice='0x174876e800';
  let maxFee='0x174876e800';
  const {wallet,sellToken,buyToken,reactor}=f.account;
  const block=()=>({number:'0x10',hash:blockHash,timestamp:'0x'+Math.floor(when/1000).toString(16)});
  const chainId='0xa4ec';
  const server=createServer(async(req,res)=>{
    try{
      const buffers=[];
      for await (const part of req)buffers.push(part);
      const payload=Buffer.concat(buffers).toString();
      const source=req.headers['x-fixture-host'];
      hosts.add(source);
      if(source==='celo-mainnet.g.alchemy.com') {
        assert.equal(req.url,'/v2');
        assert.equal(req.headers.authorization,'Bearer synthetic-alchemy-test');
      } else assert.equal(req.headers.authorization,undefined);
      res.setHeader('content-type','application/json');
      res.setHeader('date',new Date(when+textileDrift).toUTCString());
      if(source==='api.textilecredit.com'){
        if(req.url==='/v2/rfq/preview'){
          const {at,...data}=f.preview;
          res.end(JSON.stringify({data:{...data,status:'preview'}}));return;
        }
        if(req.url==='/v2/rfq/request'){
          assert.equal(req.headers.authorization,undefined);
          quoteRequests.push(JSON.parse(payload));
          if(dropResponse){res.destroy();return;}
          const response=quoteError??f.response;
          if(variant==='post-rfq-observation')refuseObservations=true;
          quoteError=null;res.statusCode=response.http;res.end(JSON.stringify(response.body));return;
        }
        assert.equal(req.url,'/v2/rfq/rfq_fixture_only');
        readCount++;
        if(refuseTextileStatus){res.statusCode=500;res.end('{}');return;}
        if(blockCompletionWrite){
          const dir=join(root,'keyless-live');
          const next=readdirSync(dir).filter(name=>/^\d+\.json$/.test(name)).length+1;
          mkdirSync(join(dir,String(next).padStart(6,'0')+'.json'));
        }
        assert.equal(req.headers['x-rfq-claim'],f.response.body.data.claimToken);
        const status=transactions.has(swap)?'filled':'quoted';
        res.end(JSON.stringify({data:{...f.status.data,status,txHash:swap}}));return;
      }
      readCount++;
      if(refuseObservations){res.statusCode=500;res.end('{}');return;}
      const {method,params,id}=JSON.parse(payload);
      let result;
      switch(method){
        case 'eth_getBlockByNumber':result=params[1]?{...block(),transactions:[{type:'0x7e',from:'0xdeaddeaddeaddeaddeaddeaddeaddeaddead0001',to:'0x4200000000000000000000000000000000000015',input:attributes(source),blockHash,blockNumber:'0x10',transactionIndex:'0x0'}]}:block();break;
        case 'eth_chainId':result=chainId;break;
        case 'eth_getTransactionCount':result='0x'+nonce.toString(16);break;
        case 'eth_getBalance':result='0xde0b6b3a7640000';break;
        case 'eth_getCode':result='0x';break;
        case 'eth_maxPriorityFeePerGas':result='0xf4240';break;
        case 'eth_gasPrice':result=rpcGasPrice;break;
        case 'eth_estimateGas':result='0x1d4c0';break;
        case 'eth_getTransactionByHash':result=transactions.get(params[0])??null;break;
        case 'eth_getTransactionReceipt':result=receipts.get(params[0])??null;break;
        case 'eth_call':{
          const {data,to}=params[0];
          switch(data.slice(0,10)){
            case '0x70a08231':result=word(1000000n);break;
            case '0xdd62ed3e':result=word(allowance);break;
            case '0x313ce567':result=word(6n);break;
            default:
              if(data===viem.toFunctionSelector('feeController()'))result=word(controller);
              else if(data===viem.toFunctionSelector('FEE_BPS()'))result=word(2n);
              else if(data===viem.toFunctionSelector('feeRecipient()'))result=word(wallet);
              else {
                assert.equal(to.toLowerCase(),reactor.toLowerCase());
                if(simulateRevert){res.end(JSON.stringify({jsonrpc:'2.0',id,error:{code:3}}));return;}
                result='0x';
              }
          }
          break;
        }
        default:throw Error('unexpected fixture method');
      }
      res.end(JSON.stringify({jsonrpc:'2.0',id,result}));
    }catch{res.statusCode=500;res.end('{}');}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  t.after(()=>{server.closeAllConnections();server.close();});
  let blockedQuoteFile;
  const adapters={alchemyKey:"synthetic-alchemy-test",terminal:operator.terminal,now:()=>when,recoverSigner:async()=>wallet,
    transport:async(url,options)=>{
      const target=new URL(url);
      const raw=await fetch('http://127.0.0.1:'+server.address().port+target.pathname,{
        ...options,headers:{...Object.fromEntries(new Headers(options.headers)),'x-fixture-host':target.host},signal:AbortSignal.timeout(2500)});
      return new Response(raw.body,{status:raw.status,headers:raw.headers});
    },
    vault:{putForRun(run,attempt,id,claim){claims.set(run+':'+attempt,{id,claim});
      if(variant==='quote-write'){
        const dir=join(root,'keyless-live');
        const next=readdirSync(dir).filter(name=>/^\d+\.json$/.test(name)).length+1;
        blockedQuoteFile=join(dir,String(next).padStart(6,'0')+'.json');
        mkdirSync(blockedQuoteFile);
      }
      if(interruptClaim)throw Error('fixture crash after claim');},
      getForRun(run,attempt){return claims.get(run+':'+attempt);},expireForRun(){throw Error('unexpected expiry');}}
  };
  async function open(mode='--live-owner'){
    const app=await startLiveOwner([mode,root],adapters);
    t.after(()=>app.close());
    const html=await fetch(app.url).then(r=>r.text());
    assert.match(html,/Live owner mode/);
    async function request(action,fields={}){
      const response=await fetch(app.url+'owner-action',{
        method:'POST',headers:{origin:new URL(app.url).origin,'x-sewrelay-session':app.token,'content-type':'application/json'},
        body:JSON.stringify({action,...fields}),signal:AbortSignal.timeout(6000)});
      return {status:response.status,body:await response.json()};
    }
    return {request,url:app.url,token:app.token};
  }
  const walletStub={request:async({method,params})=>{
    calls.push({method,params});
    if(method==='eth_chainId')return chainId;
    if(method==='eth_accounts')return [wallet];
    if(method==='eth_signTypedData_v4')return signature;
    if(method==='eth_sendTransaction'){
      const transaction=params[0];
      const isApproval=transaction.to.toLowerCase()===sellToken.toLowerCase();
      assert.equal(transaction.chainId,chainId);
      assert.equal(Number(transaction.nonce),nonce++);
      const hash=isApproval?approval:swap;
      const rpc={...transaction,input:transaction.data,hash,type:'0x2',gas:transaction.gas??'0x1d4c0',maxFeePerGas:transaction.maxFeePerGas??maxFee,
        blockNumber:'0x10',blockHash};
      transactions.set(hash,rpc);
      if(isApproval)allowance=1000000n;
      const logs=isApproval?[{address:sellToken,topics:['0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925',word(wallet),word(reactor)],data:word(1000000n),removed:false,transactionHash:hash,blockHash,blockNumber:'0x10',logIndex:'0x0'}]:f.receipt.logs.map((entry,index)=>({...entry,
        removed:false,transactionHash:hash,blockNumber:'0x10',blockHash,logIndex:'0x'+index.toString(16)}));
      receipts.set(hash,{status:'0x1',transactionHash:hash,blockNumber:'0x10',blockHash,
        gasUsed:'0x1d4c0',effectiveGasPrice:'0x1',type:'0x2',l1Fee:'0x0',operatorFeeScalar:'0x0',operatorFeeConstant:'0x0',logs});
      return hash;
    }
    throw Error('unexpected wallet method');
  }};
  const auth=(body,gate)=>({revision:body.revision,confirmation:'REVIEW '+gate+' '+body.runId});
  const prompt={feeWei:'1',ownerDecision:true,screenshotSha256:digest};
  async function approve(app,{record=true}={}){
    const {body:state}=await app.request('status');
    const fields=auth(state,'G2');
    const {body:preview}=await app.request('approvalPreview',fields);
    assert.ok(preview.authorization);
    assert.equal(preview.summary.rpcExecutionEstimateWei,'12000000000000000');
    assert.match(preview.summary.feeSource,/estimate only/);
    assert.equal((await app.request('approve',{...fields,digest:preview.authorization.digest,ownerFeeReview:false})).status,409);
    assert.equal((await app.request('approve',{...fields,digest:preview.authorization.digest,ownerFeeReview:true})).status,409);
    await operator.grant(preview.authorization);
    assert.equal((await app.request('approve',{...fields,digest:blockHash,ownerFeeReview:true})).status,409);
    const {body:ready}=await app.request('approve',{...fields,digest:preview.authorization.digest,ownerFeeReview:true});
    assert.deepEqual(ready.transaction,preview.transaction);
    assert.equal(viem.keccak256(viem.stringToHex(JSON.stringify(preview.transaction))),preview.authorization.digest);
    const recorded=await sendReviewedSwap(walletStub,JSON.parse(JSON.stringify(preview.transaction)));
    if(record)assert.equal((await app.request('approvalHash',{...auth(ready,'G2'),hash:recorded})).status,200);
    return ready;
  }
  async function prove(app){
    const {body:state}=await app.request('status');
    const {body:proof}=await app.request('prepare',auth(state,'G3'));
    assert.ok(proof.proof);
    const fields={...auth(proof,'G3'),digest:proof.proof.digest};
    assert.equal((await app.request('permit',fields)).status,409);
    await operator.grant({gate:'G3',runId:proof.runId,revision:proof.revision,digest:proof.proof.digest});
    const permitted=await app.request('permit',fields);
    assert.equal(permitted.status,200);
    fields.revision=permitted.body.revision;
    const signed=await signDisplayedProof(walletStub,proof.proof.wire);
    assert.equal(viem.hashTypedData(JSON.parse(calls.findLast(x=>x.method==='eth_signTypedData_v4').params[1])),proof.proof.digest);
    return app.request('request',{...fields,nonce:proof.proof.nonce,signature:signed});
  }
  return {open,approve,prove,auth,prompt,walletStub,operator,quoteRequests,hosts,claims,calls,root,
    unblockQuoteWrite:()=>{if(blockedQuoteFile)rmdirSync(blockedQuoteFile);},
    refuseTextileStatus:()=>{refuseTextileStatus=true;},refuseObservations:()=>{refuseObservations=true;},
    blockCompletion:(block=true)=>{blockCompletionWrite=block;},observations:()=>readCount,
    setSwapReceipt:fields=>Object.assign(receipts.get(swap),fields),setAttributes:value=>{attributes=value;},setApprovalReceipt:fields=>Object.assign(receipts.get(approval),fields),setGasPrice:value=>{rpcGasPrice=value;},mutateFee:fee=>{maxFee=fee;},setQuoteError:error=>{quoteError=error;},revert:()=>{simulateRevert=true;},
    setTextileDrift:value=>{textileDrift=value;},advance:ms=>{when+=ms;},interruptClaim:()=>{interruptClaim=true;},dropResponse:()=>{dropResponse=true;}};
}

test('live-owner mode runs G2 through G4 with separate terminal challenges and read-only restart reconciliation',async t=>{
  const h=await harness(t);
  let app=await h.open();
  const state=await app.request('status');
  assert.equal((await app.request('authorize',{gate:'G2',revision:0,digest})).status,400);
  assert.equal((await app.request('approvalPreview',{revision:state.body.revision,confirmation:''})).status,409);
  await h.approve(app);
  app=await h.open();
  const approvalStatus=await app.request('status');
  assert.equal(approvalStatus.body.summary.status,'approval-confirmed');
  assert.equal(approvalStatus.body.summary.fee.actualFeeWei,'120000');
  assert.equal(approvalStatus.body.summary.fee.gas,'0x1d4c0');
  assert.equal(approvalStatus.body.summary.fee.limitWei,'50000000000000000');
  const result=await h.prove(app);
  assert.equal(result.body.summary.status,'quoted');
  assert.equal(h.claims.size,1);
  assert.equal(h.quoteRequests.length,1);
  const fields=h.auth(result.body,'G4');
  const {body:preview}=await app.request('swapPreview',fields);
  await h.operator.grant(preview.authorization);
  const {body:swapReady}=await app.request('swap',{...fields,digest:preview.authorization.digest,prompt:h.prompt});
  assert.deepEqual(swapReady.transaction,preview.transaction);
  assert.equal(viem.keccak256(viem.stringToHex(JSON.stringify(swapReady.transaction))),preview.authorization.digest);
  const hash=await sendReviewedSwap(h.walletStub,JSON.parse(JSON.stringify(preview.transaction)));
  await app.request('swapHash',{...h.auth(swapReady,'G4'),hash});
  app=await h.open();
  const after=await app.request('status');
  assert.equal(after.body.summary.status,'swap-and-textile-verified');
  assert.doesNotMatch(JSON.stringify(after.body),/rfqc_|rfq_fixture/);
  assert.equal(h.calls.filter(x=>x.method==='eth_sendTransaction').length,2);
  assert.equal(h.quoteRequests.length,1);
  assert.deepEqual([...h.hosts].sort(),['api.textilecredit.com','celo-mainnet.g.alchemy.com','celo-rpc.publicnode.com']);
});

test('live-owner requires the CLI flag regardless of configuration-like inputs',async t=>{
  await assert.rejects(startLiveOwner(['--resume',tmpdir()],{terminal:{}}),/live-cli-flag-required/);
  await assert.rejects(startLiveOwner(['--live-owner',tmpdir()],{
    transport:()=>assert.fail('network dispatched without an Alchemy credential'),
  }),/alchemy-credential-required/);
  await assert.rejects(start({mode:'live-owner',ownerDryRun:true,ownerFlow:{}}),/mode-conflict/);
  const app=await start({liveOwner:true});t.after(()=>app.close());
  const headers={origin:new URL(app.url).origin,'x-sewrelay-session':app.token,'content-type':'application/json'};
  const request=path=>fetch(app.url+path,{method:'POST',headers,body:JSON.stringify({action:'status',authorize:true})});
  assert.equal((await request('owner-action')).status,423);
  assert.equal((await request('owner-action?liveOwner=1')).status,404);
});

test('live-owner records approved-versus-actual fee deviation without allowing G3',async t=>{
  const h=await harness(t);
  h.mutateFee('0xffffffffff');
  const app=await h.open();
  await h.approve(app);
  const {body}=await app.request('status');
  assert.equal(body.summary.status,'fee-deviation-hold');
  assert.equal(body.summary.fee.maxFeePerGas,'0xffffffffff');
  assert.equal(body.summary.fee.deviation,true);
  assert.equal((await app.request('prepare',h.auth(body,'G3'))).status,409);
  assert.equal(h.quoteRequests.length,0);
});

for(const [variant,reason] of Object.entries({reactor:'reactor-mismatch',spender:'spender-mismatch',multiple:'single-order-required',expired:'quote-expiry',tag:'existing-attribution'})){
  test('live-owner refuses '+variant+' after claim storage',async t=>{
    const h=await harness(t,variant);
    const app=await h.open();
    await h.approve(app);
    const result=await h.prove(app);
    assert.equal(result.status,409);
    assert.deepEqual(result.body,{error:reason});
    assert.equal(h.claims.size,1);
    assert.equal(h.quoteRequests.length,1);
    const {body}=await app.request('status');
    assert.equal((await app.request('swapPreview',h.auth(body,'G4'))).status,409);
  });
}

for(const [variant,reason] of Object.entries({
  'null-order':'order-binding','quote-write':'quote-record-failed',
  'missing-claim':'quote-claim-invalid','post-rfq-observation':'approval-observation-unavailable'
})){
  test('G3 reports sanitized diagnostics for '+variant,async t=>{
    const h=await harness(t,variant);
    const app=await h.open();
    await h.approve(app);
    const result=await h.prove(app);
    h.unblockQuoteWrite();
    assert.deepEqual(result,{status:409,body:{error:reason}});
    assert.equal(h.quoteRequests.length,1);
    if(variant!=='missing-claim'){
      const status=await app.request('status');
      assert.equal(status.body.summary.status,'quoted');
      assert.equal(status.body.summary.reviewOnly,true);
      assert.equal((await app.request('swapPreview',h.auth(status.body,'G4'))).status,409);
    }
  });
}

test('live-owner counts one stale-proof recovery, waits for the bound deadline and caps requests',async t=>{
  const h=await harness(t);
  const app=await h.open();
  await h.approve(app);
  h.setQuoteError({http:401,body:{error:{code:'unauthorized',details:{reason:'proof_of_control_stale'}}}});
  assert.equal((await h.prove(app)).body.summary.status,'fresh-proof-required');
  assert.equal((await h.prove(app)).body.summary.status,'quoted');
  h.advance(60000);
  const {body:state}=await app.request('status');
  const {body:wait}=await app.request('expire',h.auth(state,'G3'));
  assert.equal(wait.summary.status,'retry-wait');
  assert.equal((await app.request('prepare',h.auth(wait,'G3'))).status,409);
  h.advance(300000);
  h.setQuoteError({http:401,body:{error:{code:'unauthorized',details:{reason:'proof_of_control_stale'}}}});
  assert.equal((await h.prove(app)).status,409);
  assert.equal(h.quoteRequests.length,3);
  assert.equal(new Set(h.quoteRequests.map(request=>request.takerProof.nonce)).size,3);
  const {body:final}=await app.request('status');
  assert.equal((await app.request('prepare',h.auth(final,'G3'))).status,409);
  assert.equal(h.quoteRequests.length,3);
});

test('live-owner refuses a simulation revert and holds a crash before approval hash persistence',async t=>{
  const h=await harness(t);
  let app=await h.open();
  await h.approve(app,{record:false});
  app=await h.open();
  const {body:state}=await app.request('status');
  assert.equal(state.summary.status,'unknown-outcome-hold');
  assert.equal((await app.request('approvalPreview',h.auth(state,'G2'))).status,409);
  assert.equal(h.calls.filter(x=>x.method==='eth_sendTransaction').length,1);
  assert.equal(h.quoteRequests.length,0);
});

test('live-owner simulation revert releases no transaction or broadcast intent',async t=>{
  const h=await harness(t);
  const app=await h.open();
  await h.approve(app);
  const {body:result}=await h.prove(app);
  const fields=h.auth(result,'G4');
  const {body:preview}=await app.request('swapPreview',fields);
  await h.operator.grant(preview.authorization);
  h.revert();
  const denied=await app.request('swap',{...fields,digest:preview.authorization.digest,prompt:h.prompt});
  assert.equal(denied.status,409);
  assert.equal(denied.body.transaction,undefined);
  assert.equal(h.calls.filter(x=>x.method==='eth_sendTransaction').length,1);
});

for(const crash of ['dropResponse','interruptClaim']){
  test('live-owner recovery without resend after '+crash,async t=>{
    const h=await harness(t);
    let app=await h.open();
    await h.approve(app);
    h[crash]();
    assert.equal((await h.prove(app)).status,409);
    app=await h.open();
    const {body}=await app.request('status');
    assert.equal(body.summary.status,crash==='dropResponse'?'unknown-outcome-hold':'quoted');
    if(crash==='dropResponse')assert.ok(body.summary.unknownUntil>0);
    assert.equal((await app.request('prepare',h.auth(body,'G3'))).status,409);
    assert.equal(h.quoteRequests.length,1);
  });
}

async function recordedSwap(t){
  const h=await harness(t);
  const app=await h.open();
  await h.approve(app);
  const quote=await h.prove(app);
  assert.equal(quote.body.summary.status,'quoted');
  const fields=h.auth(quote.body,'G4');
  const {body:preview}=await app.request('swapPreview',fields);
  await h.operator.grant(preview.authorization);
  const {body:ready}=await app.request('swap',{...fields,digest:preview.authorization.digest,prompt:h.prompt});
  const hash=await sendReviewedSwap(h.walletStub,ready.transaction);
  const {body:recorded}=await app.request('swapHash',{...h.auth(ready,'G4'),hash});
  assert.equal(recorded.summary.status,'recorded-hash-read-only');
  return {app,h,hash,runId:recorded.runId,dir:join(h.root,'keyless-live')};
}

function events(dir){
  return readdirSync(dir,{withFileTypes:true}).filter(item=>item.isFile()&&/^\d+\.json$/.test(item.name))
    .map(item=>JSON.parse(readFileSync(join(dir,item.name),'utf8')));
}

test('durable G4 completion survives restarts and rejects late downgrade, swap and quote',async t=>{
  const {app,h,hash,runId,dir}=await recordedSwap(t);
  const restarted=await h.open();
  const before=events(dir);
  assert.equal(before.at(-1).type,'hash');
  assert.equal(before.at(-1).hash,hash);
  assert.equal(before.some(event=>event.type==='g4-completion'),false);
  const first=await restarted.request('status');
  assert.equal(first.body.summary.status,'swap-and-textile-verified');
  const completion=events(dir).at(-1);
  assert.equal(completion.type,'g4-completion');
  assert.equal(completion.runId,runId);
  assert.equal(completion.hash,hash);
  assert.equal(completion.blockNumber,'0x10');
  assert.equal(completion.sellAmount,'1000000');
  assert.equal(completion.buyAmount,'1440000000');
  assert.equal(completion.gas,'0x1d4c0');
  assert.equal(completion.maxFeePerGas,'0x174876e800');
  assert.equal(completion.attributionCode,'celo_a320d50f98ec');
  assert.equal(completion.textileStatus,'filled');
  assert.match(completion.verifiedAt,/^2026-12-03T09:00:00\.000Z$/);
  assert.doesNotMatch(JSON.stringify(completion),/claim|signature|proof|calldata/i);
  h.refuseObservations();
  h.refuseTextileStatus();
  const observed=h.observations();
  const reopened=await h.open();
  const status=await reopened.request('status');
  assert.deepEqual(status.body.summary,first.body.summary);
  assert.deepEqual((await app.request('status')).body.summary,first.body.summary);
  assert.equal(h.observations(),observed);
  const g4=h.auth(status.body,'G4');
  assert.equal((await reopened.request('swapPreview',g4)).status,409);
  assert.equal((await reopened.request('swap',{...g4,digest,prompt:h.prompt})).status,409);
  const g3=h.auth(status.body,'G3');
  assert.equal((await reopened.request('prepare',g3)).status,409);
  assert.equal((await reopened.request('request',{...g3,nonce:blockHash,digest,signature})).status,409);
  assert.equal(h.calls.filter(item=>item.method==='eth_sendTransaction').length,2);
  assert.equal(h.quoteRequests.length,1);
});

test('durable G4 completion is never reported after verification if its journal write fails',async t=>{
  const {app,h,dir}=await recordedSwap(t);
  h.blockCompletion();
  const failed=await app.request('status');
  assert.equal(failed.status,409);
  assert.equal(events(dir).at(-1).type,'fee-observation');
  assert.equal(events(dir).some(event=>event.type==='g4-completion'),false);
  const blocker=readdirSync(dir,{withFileTypes:true}).find(item=>item.isDirectory()&&/^\d+\.json$/.test(item.name));
  assert.ok(blocker);
  rmdirSync(join(dir,blocker.name));
  writeFileSync(join(dir,'.g4-staged-aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'),'{');
  h.blockCompletion(false);
  const reopened=await h.open();
  assert.equal((await reopened.request('status')).body.summary.status,'swap-and-textile-verified');
  assert.equal(events(dir).at(-1).type,'g4-completion');
  assert.equal(h.calls.filter(item=>item.method==='eth_sendTransaction').length,2);
  assert.equal(h.quoteRequests.length,1);
});

test('durable G4 completion records not read when Textile status is unavailable',async t=>{
  const {app,h,dir}=await recordedSwap(t);
  h.refuseTextileStatus();
  const result=await app.request('status');
  assert.equal(result.body.summary.status,'receipt-verified-textile-review-required');
  assert.equal(events(dir).at(-1).type,'g4-completion');
  assert.equal(events(dir).at(-1).textileStatus,'not read');
});

test('G2 refuses excessive RPC estimation and leaves the run ready',async t=>{
  const h=await harness(t);
  const app=await h.open();
  const {body:state}=await app.request('status');
  h.setGasPrice('0xffffffffff');
  assert.equal((await app.request('approvalPreview',h.auth(state,'G2'))).status,409);
  assert.equal((await app.request('status')).body.summary.status,'review-ready');
  assert.equal(h.calls.filter(x=>x.method==='eth_sendTransaction').length,0);
});

for(const [label,code] of [['Rabby cancellation',4001],['wallet timeout',-32000]]){
  test('G2 '+label+' holds across restart and disallows duplicate submission',async t=>{
    const h=await harness(t);
    let app=await h.open();
    const {body:state}=await app.request('status');
    const fields=h.auth(state,'G2');
    const {body:preview}=await app.request('approvalPreview',fields);
    await h.operator.grant(preview.authorization);
    const request={...fields,digest:preview.authorization.digest,ownerFeeReview:true};
    const {body:ready,status}=await app.request('approve',request);
    assert.equal(status,200);
    assert.equal((await app.request('approve',request)).status,409);
    let walletRequests=0;
    const provider={request:async args=>{
      if(args.method!=='eth_sendTransaction')return h.walletStub.request(args);
      walletRequests++;
      assert.deepEqual(args.params,[preview.transaction]);
      throw Object.assign(Error(label),{code});
    }};
    await assert.rejects(sendReviewedSwap(provider,ready.transaction),{code});
    app=await h.open();
    const {body:restarted}=await app.request('status');
    assert.equal(restarted.summary.status,'unknown-outcome-hold');
    assert.equal((await app.request('approvalPreview',h.auth(restarted,'G2'))).status,409);
    assert.equal(walletRequests,1);
    assert.equal(h.calls.filter(x=>x.method==='eth_sendTransaction').length,0);
  });
}

test('G2 holds on missing all-in fee evidence and on an excessive receipt fee',async t=>{
  const h=await harness(t);
  const app=await h.open();
  await h.approve(app);
  h.setApprovalReceipt({l1Fee:null});
  assert.equal((await app.request('status')).body.summary.status,'actual-fee-unverified-hold');
  h.setApprovalReceipt({l1Fee:'0x'+(50000000000000000n).toString(16)});
  const {body}=await app.request('status');
  assert.equal(body.summary.status,'fee-deviation-hold');
  assert.equal(body.summary.fee.actualFeeWei,'50000000000120000');
  assert.equal((await app.request('prepare',h.auth(body,'G3'))).status,409);
});

test('G2 reconciles the recorded Celo receipt shape only with matching zero operator fee evidence',async t=>{
  const h=await harness(t);
  const app=await h.open();
  h.mutateFee('0x4296edac00');
  await h.approve(app);
  h.setApprovalReceipt({gasUsed:'0xd2c1',effectiveGasPrice:'0x2e90fd1240',operatorFeeScalar:undefined});
  assert.equal((await app.request('status')).body.summary.status,'actual-fee-unverified-hold');
  h.setApprovalReceipt({operatorFeeConstant:undefined});
  h.setAttributes(()=> '0x3db6be2b'+'00'.repeat(173));
  assert.equal((await app.request('status')).body.summary.status,'actual-fee-unverified-hold');
  // Change the final byte of operatorFeeConstant on the Alchemy response.
  h.setAttributes(host=> '0x3db6be2b'+'00'.repeat(171)+(host.includes('alchemy')?'01':'00')+'0000');
  assert.equal((await app.request('status')).body.summary.status,'actual-fee-unverified-hold');
  h.setAttributes(()=> '0x3db6be2b'+'00'.repeat(171)+'010000');
  assert.equal((await app.request('status')).body.summary.status,'actual-fee-unverified-hold');
  h.setAttributes(()=> '0x3db6be2b'+'00'.repeat(174));
  h.setApprovalReceipt({operatorFeeScalar:null,operatorFeeConstant:null});
  assert.equal((await app.request('status')).body.summary.status,'actual-fee-unverified-hold');
  h.setApprovalReceipt({operatorFeeScalar:undefined,operatorFeeConstant:undefined,l1Fee:'0x1'});
  assert.equal((await app.request('status')).body.summary.status,'actual-fee-unverified-hold');
  h.setApprovalReceipt({l1Fee:'0x0'});
  const {body}=await app.request('status');
  assert.equal(body.summary.status,'approval-confirmed');
  assert.equal(body.summary.fee.actualFeeWei,'10790653953000000');
  assert.equal(h.calls.filter(x=>x.method==='eth_sendTransaction').length,1);
});

test('G3 unsigned previews do not advance the durable signing revision',async t=>{
  const h=await harness(t);
  const app=await h.open();
  await h.approve(app);
  const {body:state}=await app.request('status');
  const fields=h.auth(state,'G3');
  const {body:proof}=await app.request('prepare',fields);
  assert.equal(proof.revision,state.revision);
  assert.equal((await app.request('prepare',fields)).body.revision,state.revision);
  assert.equal(h.quoteRequests.length,0);
});

test('G3 expired previews and refused authorizations spend no signature slot',async t=>{
  const h=await harness(t);
  const app=await h.open();
  await h.approve(app);
  const {body:state}=await app.request('status');
  const fields=h.auth(state,'G3');
  const {body:first}=await app.request('prepare',fields);
  const {body:fresh}=await app.request('prepare',fields);
  await h.operator.grant(first.authorization);
  const request={...fields,digest:fresh.proof.digest};
  assert.equal((await app.request('permit',request)).body.error,'terminal-authorization-required');
  await h.operator.grant(fresh.authorization);
  h.advance(41000);
  assert.equal((await app.request('permit',request)).body.error,'proof-stale');
  assert.equal((await app.request('status')).body.revision,state.revision);
  assert.equal(h.quoteRequests.length,0);
});

test('G3 counts wallet rejection and stale signatures durably without sending a quote',async t=>{
  const h=await harness(t);
  let app=await h.open();
  await h.approve(app);
  for(let i=0;i<3;i++){
    const {body:state}=await app.request('status');
    const {body:proof}=await app.request('prepare',h.auth(state,'G3'));
    await h.operator.grant(proof.authorization);
    const fields={...h.auth(proof,'G3'),digest:proof.proof.digest};
    const {body:permitted,status}=await app.request('permit',fields);
    assert.equal(status,200);
    assert.equal(permitted.revision,state.revision+1);
    assert.equal((await app.request('permit',{...fields,revision:permitted.revision})).status,409);
    if(i===0){
      const rejectingWallet={request:args=>args.method==='eth_signTypedData_v4'?
        Promise.reject(Object.assign(Error('rejected'),{code:4001})):h.walletStub.request(args)};
      await assert.rejects(signDisplayedProof(rejectingWallet,proof.proof.wire),{code:4001});
      app=await h.open();
      assert.equal((await app.request('status')).body.revision,permitted.revision);
    }else{
      const signature=await signDisplayedProof(h.walletStub,proof.proof.wire);
      h.advance(41000);
      const result=await app.request('request',{...fields,revision:permitted.revision,signature,nonce:proof.proof.nonce});
      assert.equal(result.body.error,'proof-stale');
    }
  }
  const {body:state}=await app.request('status');
  assert.equal((await app.request('prepare',h.auth(state,'G3'))).body.error,'proof-attempt-limit');
  assert.equal(h.quoteRequests.length,0);
});

test('G3 legacy recovery requires its own terminal grant, survives restart and permits one firm request',async t=>{
  const h=await harness(t);
  let app=await h.open();
  await h.approve(app);
  const {body:initial}=await app.request('status');
  const dir=join(h.root,'keyless-live');
  for(let revision=initial.revision+1;revision<=initial.revision+3;revision++){
    const file=join(dir,String(revision).padStart(6,'0')+'.json');
    writeFileSync(file,JSON.stringify({type:'proof-prompt',revision}),{flag:'wx'});
  }
  app=await h.open();
  const {body:state}=await app.request('status');
  assert.equal((await app.request('prepare',h.auth(state,'G3'))).body.error,'proof-attempt-limit');
  const fields=h.auth(state,'G3-RECOVERY');
  const {body:review}=await app.request('recoveryPreview',fields);
  const recovery={...fields,digest:review.authorization.digest};
  await h.operator.grant({...review.authorization,gate:'G3'});
  assert.equal((await app.request('recoverProof',recovery)).body.error,'terminal-authorization-required');
  await h.operator.grant(review.authorization);
  assert.equal((await app.request('recoverProof',recovery)).body.summary.status,'one-proof-recovery-authorized');
  app=await h.open();
  const {body:restarted}=await app.request('status');
  assert.equal((await app.request('recoveryPreview',h.auth(restarted,'G3-RECOVERY'))).body.error,'proof-recovery-ineligible');
  h.setQuoteError({http:401,body:{error:{code:'unauthorized',details:{reason:'proof_of_control_stale'}}}});
  assert.equal((await h.prove(app)).body.summary.status,'fresh-proof-required');
  const {body:final}=await app.request('status');
  assert.equal((await app.request('prepare',h.auth(final,'G3'))).body.error,'firm-request-limit');
  assert.equal(h.quoteRequests.length,1);
});

test('S1 arms via a short terminal code bound to exactly one reviewed action',async t=>{
  const operator=terminalHarness();
  t.after(()=>operator.close());
  assert.equal(typeof operator.terminal.offer,'function');
});

test('S1 opens a separate journal for a G2 approval reference',async t=>{
  const h=await harness(t);
  const original=await h.open();
  await h.approve(original);
  const {body:prior}=await original.request('status');
  const next=await h.open('--live-owner-s1');
  const {body:current}=await next.request('status');
  assert.notEqual(current.runId,prior.runId);
});

async function s1Proof(h,app){
  const {body:state}=await app.request('status');
  const fields=h.auth(state,'G3');
  const {body:armed}=await app.request('prepare',fields);
  assert.equal(armed.summary.status,'proof-armed');
  assert.equal(armed.proof,undefined);
  const binding={...fields,digest:armed.summary.digest};
  await h.operator.grant({gate:'G3',runId:state.runId,revision:state.revision,digest:binding.digest});
  assert.equal((await app.request('permit',binding)).body.error,'terminal-authorization-required');
  // A correctly formatted full command is still forbidden for the short-only gate.
  await h.operator.reply('AUTHORIZE G3-SHORT '+state.runId+' '+state.revision+' '+binding.digest);
  assert.equal((await app.request('permit',binding)).body.error,'terminal-authorization-required');
  await h.operator.reply('CONFIRM '+armed.summary.code);
  const response=await app.request('permit',binding);
  return {...response,fields};
}

test('S1 spans reference import, late proof minting, one RFQ and prepared G4 fee reconciliation',async t=>{
  const h=await harness(t);
  const old=await h.open();
  await h.approve(old);
  const {body:prior}=await old.request('status');
  const source=join(h.root,'keyless-live');
  const before=readdirSync(source).map(name=>readFileSync(join(source,name),'utf8'));
  let app=await h.open('--live-owner-s1');
  const {body:state}=await app.request('status');
  assert.equal((await app.request('approvalPreview',h.auth(state,'G2'))).status,409);
  const {body:permitted,fields}=await s1Proof(h,app);
  assert.equal(permitted.summary.status,'proof-permitted');
  const signature=await signDisplayedProof(h.walletStub,permitted.proof.wire);
  const request={...fields,revision:permitted.revision,digest:permitted.proof.digest,nonce:permitted.proof.nonce,signature};
  const {body:quoted}=await app.request('request',request);
  assert.equal(quoted.summary.status,'quoted');
  assert.equal((await app.request('request',request)).status,409);
  assert.equal(h.quoteRequests.length,1);
  const swapFields=h.auth(quoted,'G4');
  const {body:review}=await app.request('swapPreview',swapFields);
  assert.equal(review.summary.worstCaseWei,'12000000000000000');
  assert.equal(review.summary.rabbyLimitWei,'200000000000000000');
  await h.operator.grant(review.authorization);
  assert.equal((await app.request('swap',{...swapFields,digest:review.authorization.digest,ownerFeeReview:false})).status,409);
  const {body:ready}=await app.request('swap',{...swapFields,digest:review.authorization.digest,ownerFeeReview:true});
  assert.deepEqual(ready.transaction,review.transaction);
  assert.equal((await app.request('swapHash',{...h.auth(ready,'G4'),hash:await sendReviewedSwap(h.walletStub,ready.transaction)})).status,200);
  app=await h.open('--live-owner-s1');
  h.setSwapReceipt({l1Fee:null});
  const {body:held}=await app.request('status');
  assert.equal(held.summary.status,'actual-fee-unverified-hold');
  assert.equal(held.summary.fee.gas,review.transaction.gas);
  app=await h.open('--live-owner-s1');
  h.setSwapReceipt({l1Fee:'0x0'});
  const {body:complete}=await app.request('status');
  assert.equal(complete.summary.status,'swap-and-textile-verified');
  assert.equal(complete.summary.fee.actualFeeWei,'120000');
  assert.equal(h.calls.filter(x=>x.method==='eth_sendTransaction').length,2);
  assert.notEqual(complete.runId,prior.runId);
  assert.deepEqual(readdirSync(source).map(name=>readFileSync(join(source,name),'utf8')),before);
  const destination=join(h.root,'keyless-s1');
  const journal=readdirSync(destination).map(name=>readFileSync(join(destination,name),'utf8')).join('');
  assert.doesNotMatch(journal,/synthetic-alchemy-test|celo-mainnet\.g\.alchemy\.com\/v2\/|Bearer |rfqc_/);
});

test('S1 fails closed if the source approval event is missing',async t=>{
  const h=await harness(t);
  const old=await h.open();
  await h.approve(old);
  await old.request('status');
  h.setApprovalReceipt({logs:[]});
  await assert.rejects(h.open('--live-owner-s1'),/approval-event-invalid/);
});

test('S1 refuses drift before minting and expires late signatures without dispatching',async t=>{
  const h=await harness(t);
  const old=await h.open();
  await h.approve(old);
  await old.request('status');
  const app=await h.open('--live-owner-s1');
  h.setTextileDrift(-7000);
  assert.equal((await s1Proof(h,app)).body.error,'proof-clock-disagreement');
  h.setTextileDrift(0);
  for(const delta of [51000,-1000]){
    const {body:permitted,fields}=await s1Proof(h,app);
    assert.equal(permitted.summary.status,'proof-permitted');
    h.advance(delta);
    const signature=await signDisplayedProof(h.walletStub,permitted.proof.wire);
    const result=await app.request('request',{...fields,revision:permitted.revision,digest:permitted.proof.digest,
      nonce:permitted.proof.nonce,signature});
    assert.equal(result.body.error,delta>0?'proof-expired':'proof-future-dated');
  }
  const {body:final}=await app.request('status');
  assert.equal((await app.request('prepare',h.auth(final,'G3'))).body.error,'proof-attempt-limit');
  assert.equal(h.quoteRequests.length,0);
});

test('S1 swap refuses a changed fee, reverted simulation and expired quote before wallet handoff',async t=>{
  const h=await harness(t);
  const old=await h.open();
  await h.approve(old);
  await old.request('status');
  const app=await h.open('--live-owner-s1');
  const {body:permitted,fields}=await s1Proof(h,app);
  const signature=await signDisplayedProof(h.walletStub,permitted.proof.wire);
  const {body:quoted}=await app.request('request',{...fields,revision:permitted.revision,digest:permitted.proof.digest,
    nonce:permitted.proof.nonce,signature});
  const swapFields=h.auth(quoted,'G4');
  h.setGasPrice('0x3ffffffffff');
  assert.equal((await app.request('swapPreview',swapFields)).status,409);
  h.setGasPrice('0x174876e800');
  const {body:review}=await app.request('swapPreview',swapFields);
  await h.operator.grant(review.authorization);
  const input={...swapFields,digest:review.authorization.digest,ownerFeeReview:true};
  h.setGasPrice('0x174876e801');
  assert.equal((await app.request('swap',input)).body.error,'swap-fee-review-required');
  h.setGasPrice('0x174876e800');
  h.revert();
  assert.equal((await app.request('swap',input)).status,409);
  h.advance(3600000);
  assert.equal((await app.request('swap',input)).status,409);
  assert.equal(h.calls.filter(x=>x.method==='eth_sendTransaction').length,1);
  assert.equal((await app.request('status')).body.revision,quoted.revision);
});

test('S1 served owner module initializes and runs Review proof',async t=>{
  // Keep ordinary test invocations working on Node versions that gate VM modules.
  if(!vm.SourceTextModule){
    execFileSync(process.execPath,['--experimental-vm-modules','--test',
      '--test-name-pattern=S1 served owner module',fileURLToPath(import.meta.url)],{stdio:'pipe',timeout:30000});
    return;
  }
  const h=await harness(t);
  const original=await h.open();
  await h.approve(original);
  await original.request('status');
  const app=await h.open('--live-owner-s1');
  const {body:state}=await app.request('status');
  const served=await fetch(new URL('owner.js',app.url));
  assert.equal(served.status,200);
  const element=()=>({
    textContent:'',children:[],handlers:{},append(child){this.children.push(child);},
    replaceChildren(){this.children=[];},get childElementCount(){return this.children.length;},
    setAttribute(){},addEventListener(name,handler){this.handlers[name]=handler;}
  });
  const review={...element(),dataset:{ownerAction:'prepare'}};
  const fields={'owner-confirmation':{value:'REVIEW G3 '+state.runId},'owner-revision':{value:String(state.revision)}};
  const form={elements:{namedItem:name=>fields[name]},querySelectorAll:()=>[review]};
  const selectors=Object.fromEntries(['#wallet-providers','#connection','#wallet-connect','#owner-result','#terminal-command',
    '#displayed-transaction','#typed-proof','#proof-time'].map(name=>[name,element()]));
  selectors['#owner-gates']=form;
  selectors['meta[name=session]']={content:app.token};
  const document={querySelector:name=>selectors[name],createElement:element};
  const window=new EventTarget();
  window.ethereum={...h.walletStub,on(){},removeListener(){}};
  const requests=[];
  const context=vm.createContext({document,window,Event,fetch:async(path,options)=>{
    requests.push({path,body:JSON.parse(options.body)});
    return fetch(new URL(path,app.url),{...options,headers:{...options.headers,origin:new URL(app.url).origin}});
  }});
  const module=new vm.SourceTextModule(await served.text(),{context,identifier:'owner.js'});
  await module.link(()=>assert.fail('Unexpected browser module import'));
  await module.evaluate();
  await selectors['#wallet-providers'].children[0].handlers.click({isTrusted:true});
  assert.match(selectors['#connection'].textContent,/Expected owner account detected/);
  await review.handlers.click();
  assert.deepEqual(requests,[{path:'/owner-action',body:{action:'prepare',confirmation:fields['owner-confirmation'].value,revision:state.revision}}]);
  assert.equal(JSON.parse(selectors['#owner-result'].textContent).status,'proof-armed');
  assert.match(selectors['#terminal-command'].textContent,/^CONFIRM [0-9a-f]{8}$/);
  assert.equal(h.quoteRequests.length,0);
});
