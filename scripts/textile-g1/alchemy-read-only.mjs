import { closeSync, openSync, realpathSync } from 'node:fs';
import { ReadStream } from 'node:tty';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { createReadOnlyAdapters, startLiveOwner } from './helper.mjs';
import { clocksSafe } from './lifecycle.mjs';
import { alchemyRpc, alchemyTransport } from './alchemy-rpc.mjs';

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
  if(line.includes(key)||/https?:\/\/[^"\s]*alchemy\.com/i.test(line)) throw Error('diagnostic-held');
  return line;
}

export async function readPipedCredential(input=process.stdin) {
  if(input.isTTY) throw Error('interactive-terminal-required');
  const bytes=Buffer.alloc(256);
  let length=0;
  try {
    for await(const chunk of input){
      if(length+chunk.length>bytes.length) throw Error('alchemy-credential-required');
      bytes.set(chunk,length);
      length+=chunk.length;
    }
    const key=bytes.toString('utf8',0,length);
    if(!/^[A-Za-z0-9_-]{1,256}$/.test(key)) throw Error('alchemy-credential-required');
    return key;
  } finally {
    bytes.fill(0);
  }
}

export function openOwnerConsole() {
  if(process.platform!=='win32'||process.stdout.isTTY!==true) throw Error('interactive-terminal-required');
  let fd;
  try {
    fd=openSync('\\\\.\\CONIN$','r+');
    return new ReadStream(fd);
  }catch{
    if(fd!==undefined) closeSync(fd);
    throw Error('interactive-terminal-required');
  }
}

if(process.argv[1]&&pathToFileURL(realpathSync(process.argv[1])).href===import.meta.url){
  try{
    const [credentialFlag,mode,stateDirectory,...extra]=process.argv.slice(2);
    const live=['--live-owner','--live-owner-s1'].includes(mode)&&!!stateDirectory&&extra.length===0;
    if(credentialFlag!=='--credential-stdin'||(!live&&mode!==undefined)) throw Error('interactive-terminal-required');
    const input=live?openOwnerConsole():null;
    try{
      const key=await readPipedCredential();
      if(input){
        const server=await startLiveOwner([mode,stateDirectory],{alchemyKey:key,terminalStreams:{input,output:process.stdout}});
        try{
          console.log(diagnosticLine({kind:'live-owner',url:server.url},key));
          await server.terminal.run();
        } finally {await server.close();}
      }else{
        const readers=createAlchemyReaders(key);
        const pass=await runAlchemyDiagnostic(readers,{report:event=>console.log(diagnosticLine(event,key))});
        if(!pass) process.exitCode=1;
      }
    } finally { input?.destroy(); }
  }catch(error){
    console.error(JSON.stringify({kind:'startup',result:'held',error:category(error)}));
    process.exitCode=1;
  }
}
