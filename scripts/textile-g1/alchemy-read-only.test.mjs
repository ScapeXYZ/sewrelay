import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { createAlchemyReaders, diagnosticLine, readPipedCredential, runAlchemyDiagnostic } from './alchemy-read-only.mjs';
import { alchemyTransport } from './alchemy-rpc.mjs';

const alchemy='https://celo-mainnet.g.alchemy.com/v2';
const publicNode='https://celo-rpc.publicnode.com';
const textile='https://api.textilecredit.com/v2/rfq/preview';
const key='synthetic-value-for-tests';
const options={method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_chainId',params:[]})};

test('the Alchemy credential goes only to the exact approved URL',async()=>{
  const sent=[];
  const send=alchemyTransport(key,async(url,init)=>{
    sent.push([url,new Headers(init.headers).get('authorization')]);
    return Response.json({});
  });
  for(const url of [alchemy,publicNode,textile])await send(url,options);
  assert.deepEqual(sent,[[alchemy,'Bearer '+key],[publicNode,null],[textile,null]]);
  for(const url of [alchemy+'/',alchemy+'?foo=1',alchemy+'#fragment',alchemy+'/other',
    'https://other.example/v2','http://celo-mainnet.g.alchemy.com/v2','https://celo-mainnet.g.alchemy.com:8443/v2',
    'https://user@celo-mainnet.g.alchemy.com/v2','https://forno.celo.org']) {
    await assert.rejects(send(url,options),/rpc-destination-refused/);
  }
  await assert.rejects(send(alchemy,{...options,redirect:'follow'}),/rpc-destination-refused/);
  await assert.rejects(send(publicNode,{...options,headers:{authorization:'unapproved'}}),/rpc-destination-refused/);
  await assert.rejects(send(alchemy,{...options,body:JSON.stringify({method:'eth_sendRawTransaction',params:[]})}),/rpc-destination-refused/);
  assert.equal(sent.length,3);
});

test('missing key and redirected or piped input never start the diagnostic',()=>{
  for(const value of ['',undefined,' ', 'bad key','line\nbreak']) {
    assert.throws(()=>alchemyTransport(value,()=>assert.fail('dispatched without a key')),/alchemy-credential-required/);
  }
  const file=fileURLToPath(new URL('./alchemy-read-only.mjs',import.meta.url));
  const child=spawnSync(process.execPath,[file],{input:key,encoding:'utf8',timeout:20000});
  assert.equal(child.status,1);
  assert.match(child.stderr,/interactive-terminal-required/);
  assert.doesNotMatch(child.stdout+child.stderr,/synthetic-value-for-tests/);
  const live=spawnSync(process.execPath,[file,'--credential-stdin','--live-owner','unused'],{
    input:key,encoding:'utf8',timeout:20000,
  });
  assert.equal(live.status,1);
  assert.match(live.stderr,/interactive-terminal-required/);
  assert.doesNotMatch(live.stdout+live.stderr,/synthetic-value-for-tests/);
});

test('private stdin keeps pasted bytes exact and rejects invalid or oversized input',async()=>{
  const input=Readable.from([Buffer.from(key.slice(0,8)),Buffer.from(key.slice(8))]);
  assert.equal(await readPipedCredential(input),key);
  for(const value of ['',key+'\r\n',key+'\u001b',key+' ', 'x'.repeat(257)]) {
    await assert.rejects(readPipedCredential(Readable.from([Buffer.from(value)])),/alchemy-credential-required/);
  }
  const interactive=Readable.from([Buffer.from(key)]);
  interactive.isTTY=true;
  await assert.rejects(readPipedCredential(interactive),/interactive-terminal-required/);
  assert.throws(()=>diagnosticLine({kind:'sample',hash:key},key),/diagnostic-held/);
  assert.deepEqual(JSON.parse(diagnosticLine({kind:'sample'},key)),{kind:'sample'});
});

test('redirects and upstream failures throw only sanitized categories without retrying',async()=>{
  for(const [upstream,code] of [
    [()=>Response.redirect('https://other.example/'+key),'rpc-redirect-refused'],
    [()=>new Response(key,{status:401}),'alchemy-auth-rejected'],
    [()=>new Response(key,{status:429}),'rpc-rate-limited'],
    [()=>{throw Error(key);},'rpc-transport-failed'],
  ]) {
    let count=0;
    const send=alchemyTransport(key,()=>{count++;return upstream();});
    await assert.rejects(send(alchemy,options),error=>error.message===code&&error.cause===undefined);
    assert.equal(count,1);
  }
});

test('the real reader pairs PublicNode with Alchemy and rejects a two-block gap',async()=>{
  const seen=[];
  const read=createAlchemyReaders(key,{transport:async(url,init)=>{
    seen.push([url,new Headers(init.headers).get('authorization')]);
    const {id}=JSON.parse(init.body);
    return Response.json({jsonrpc:'2.0',id,result:{number:url===alchemy?'0x102':'0x100',
      hash:'0x'+'12'.repeat(32),timestamp:'0x100'}});
  }});
  await assert.rejects(read.snapshot(),/rpc-head-disagreement/);
  assert.deepEqual(seen,[[publicNode,null],[alchemy,'Bearer '+key]]);
});

test('three successful snapshots permit one fresh snapshot and one indicative preview',async()=>{
  const events=[];
  const snapshot={chainId:42220,at:'0x100',blockHash:'0x'+'12'.repeat(32),blockMs:1000,machine:1000,
    nonce:0,pendingNonce:0,celo:1n,token:2n,allowance:0n};
  const result=await runAlchemyDiagnostic({
    snapshot:async()=>{events.push('snapshot');return snapshot;},
    preview:async()=>{events.push('preview');return {machine:1000,textile:1000,buyAmount:'42'};},
  },{wait:async()=>{events.push('wait');},report:event=>events.push(event.kind)});
  assert.equal(result,true);
  assert.deepEqual(events,['snapshot','sample','wait','snapshot','sample','wait','snapshot','sample','snapshot','preview','preflight']);
});

test('first failed sample or preflight snapshot prevents the preview',async()=>{
  for(const failingSlot of [1,2,3,4]) {
    let slots=0;
    const events=[];
    const result=await runAlchemyDiagnostic({
      snapshot:async()=>{
        if(++slots===failingSlot)throw Error(failingSlot===1?key:'rpc-head-disagreement');
        return {chainId:42220,at:'0x100',blockMs:1000,machine:1000};
      },
      preview:()=>assert.fail('preview reached after failed guard'),
    },{wait:async()=>{}, report:event=>events.push(event)});
    assert.equal(result,false);
    assert.equal(slots,failingSlot);
    assert.equal(events.at(-1).error,failingSlot===1?'diagnostic-held':'rpc-head-disagreement');
    assert.doesNotMatch(JSON.stringify(events),/synthetic-value-for-tests/);
  }
});

test('S1 rejects Alchemy credential paths and never exposes an upstream bearer or URL',async()=>{
  const privatePath='https://celo-mainnet.g.alchemy.com/v2/synthetic-url-credential';
  assert.throws(()=>diagnosticLine({kind:'sample',endpoint:privatePath},key),/^Error: diagnostic-held$/);
  const opts={method:'POST',redirect:'error',headers:{'content-type':'application/json'},
    body:JSON.stringify({method:'eth_chainId'})};
  let dispatches=0;
  const send=alchemyTransport(key,async(url,options)=>{
    dispatches++;
    assert.equal(url,alchemy);
    assert.equal(options.headers.get('authorization'),'Bearer '+key);
    throw Error(options.headers.get('authorization')+' '+privatePath);
  });
  await assert.rejects(send(privatePath,opts),/^Error: rpc-destination-refused$/);
  await assert.rejects(send(alchemy,opts),/^Error: rpc-transport-failed$/);
  assert.equal(dispatches,1);
});
