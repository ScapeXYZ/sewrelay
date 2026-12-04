import { realpathSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { createReadOnlyAdapters } from './helper.mjs';
import { clocksSafe } from './lifecycle.mjs';
import { publicNodeRpc, textilePreviewUrl } from './read-only.mjs';

const alchemyRpc='https://celo-mainnet.g.alchemy.com/v2';
const allowedTargets=new Set([publicNodeRpc,alchemyRpc,textilePreviewUrl]);
const rpcReadMethods=new Set(['eth_getBlockByNumber','eth_chainId','eth_getTransactionCount','eth_getBalance','eth_getCode','eth_call']);
const safeErrors=new Set([
  'alchemy-credential-required','interactive-terminal-required','credential-prompt-cancelled',
  'rpc-destination-refused','alchemy-auth-rejected','rpc-redirect-refused','rpc-rate-limited',
  'rpc-timeout','rpc-transport-failed','upstream-unavailable','upstream-format','upstream-oversize',
  'rpc-rejected','rpc-quantity','rpc-head-disagreement','rpc-block','rpc-state-disagreement',
  'rpc-contract-result','chain-binding','clock-skew','preview-unavailable','preview-rate-inconsistent','invalid-amount',
]);

function category(error) {
  return safeErrors.has(error?.message)?error.message:'diagnostic-held';
}

export function alchemyTransport(key,send=fetch) {
  if(typeof key!=='string'||!/^[A-Za-z0-9_-]{1,256}$/.test(key)) throw Error('alchemy-credential-required');
  return async (url,options) => {
    if(!allowedTargets.has(url)||options?.method!=='POST'||options.redirect!=='error')
      throw Error('rpc-destination-refused');
    let headers;
    try{headers=new Headers(options.headers);}catch{throw Error('rpc-destination-refused');}
    if([...headers.keys()].some(name=>name!=='content-type')) throw Error('rpc-destination-refused');
    if(url!==textilePreviewUrl){
      let method;
      try{method=JSON.parse(options.body).method;}catch{throw Error('rpc-destination-refused');}
      if(!rpcReadMethods.has(method)) throw Error('rpc-destination-refused');
    }
    if(url===alchemyRpc) headers.set('Authorization','Bearer '+key);
    let response;
    try{response=await send(url,{...options,headers});}
    catch(error){throw Error(error?.name==='TimeoutError'||options.signal?.aborted?'rpc-timeout':'rpc-transport-failed');}
    if(response.redirected||(response.status>=300&&response.status<400)||
      (response.url&&response.url!==new URL(url).href)) throw Error('rpc-redirect-refused');
    if(url===alchemyRpc&&(response.status===401||response.status===403)) throw Error('alchemy-auth-rejected');
    if(response.status===429) throw Error('rpc-rate-limited');
    return response;
  };
}

export function createAlchemyReaders(key,{transport,now}={}) {
  return createReadOnlyAdapters({secondaryRpc:alchemyRpc,transport:alchemyTransport(key,transport),now});
}

export async function runAlchemyDiagnostic(readers,{wait=delay,report}={}) {
  let stage='sample',sample,heads;
  try {
    for(sample=1;sample<=3;sample++){
      const started=performance.now();
      heads=undefined;
      const account=await readers.snapshot({onHeads:value=>{heads=value;}});
      report({kind:'sample',sample,heads,chainId:account.chainId,commonHeight:account.at,
        commonHash:account.blockHash,blockTimestampMs:account.blockMs,
        clockDriftMs:Math.abs(account.machine-account.blockMs)});
      if(sample<3) await wait(Math.max(0,10000-(performance.now()-started)));
    }
    stage='preflight';
    heads=undefined;
    const account=await readers.snapshot({onHeads:value=>{heads=value;}});
    const preview=await readers.preview();
    const machine=Math.max(account.machine,preview.machine);
    if(!clocksSafe({machine,block:account.blockMs,textile:preview.textile})) throw Error('clock-skew');
    report({kind:'preflight',result:'pass',heads,chainId:account.chainId,commonHeight:account.at,
      commonHash:account.blockHash,confirmedNonce:account.nonce,pendingNonce:account.pendingNonce,
      celoWei:String(account.celo),usdtAtomic:String(account.token),allowanceAtomic:String(account.allowance),
      clockSpreadMs:Math.max(machine,account.blockMs,preview.textile)-Math.min(machine,account.blockMs,preview.textile),
      indicativePreview:{sellAtomic:preview.sellAmount,buyAtomic:preview.buyAmount},execution:'locked'});
    return true;
  }catch(error){
    report({kind:stage,result:'held',...(stage==='sample'?{sample}:{}),heads,error:category(error)});
    return false;
  }
}

export function diagnosticLine(event,key) {
  const line=JSON.stringify(event);
  if(line.includes(key)) throw Error('diagnostic-held');
  return line;
}

export function hiddenKey(input=process.stdin,output=process.stderr) {
  if(!input.isTTY||!output.isTTY||typeof input.setRawMode!=='function') throw Error('interactive-terminal-required');
  return new Promise((resolve,reject)=>{
    const wasRaw=input.isRaw;
    let value='';
    let invalid=false;
    function finish(cancelled=false) {
      input.removeListener('data',read);
      input.removeListener('end',cancel);
      input.removeListener('error',cancel);
      input.setRawMode(!!wasRaw);
      input.pause();
      output.write('\n');
      if(cancelled) reject(Error('credential-prompt-cancelled'));
      else if(invalid) reject(Error('alchemy-credential-required'));
      else resolve(value);
      value='';
    }
    function cancel(){finish(true);}
    function read(chunk) {
      for(const char of String(chunk)){
        if(char==='\r'||char==='\n'){finish();return;}
        if(char==='\u0003'||char==='\u0004'){cancel();return;}
        if(char==='\u0008'||char==='\u007f') value=value.slice(0,-1);
        else if(/^[A-Za-z0-9_-]$/.test(char)&&value.length<256) value+=char;
        else invalid=true;
      }
    }
    output.write('Alchemy Celo API key (hidden): ');
    input.setRawMode(true);
    input.on('data',read);
    input.once('end',cancel);
    input.once('error',cancel);
    input.resume();
  });
}

if(process.argv[1]&&pathToFileURL(realpathSync(process.argv[1])).href===import.meta.url){
  try{
    if(process.argv.length!==2) throw Error('rpc-destination-refused');
    const key=await hiddenKey();
    const readers=createAlchemyReaders(key);
    const pass=await runAlchemyDiagnostic(readers,{report:event=>console.log(diagnosticLine(event,key))});
    if(!pass) process.exitCode=1;
  }catch(error){
    console.error(JSON.stringify({kind:'startup',result:'held',error:category(error)}));
    process.exitCode=1;
  }
}
