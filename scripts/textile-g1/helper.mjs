import { createServer } from 'node:http';
import { approvedTransport, terminalInterlock } from './terminal-authorization.mjs';
import { alchemyRpc, alchemyTransport } from './alchemy-rpc.mjs';
import { claimVault } from './claim-vault.mjs';
import { recordedPreview, validatePreview, readOnlyAdapters } from './read-only.mjs';
import { clocksSafe, reviewPromptFee } from './lifecycle.mjs';
import { bindQuoteEvidence, openHandoff } from './handoff.mjs';
import { offlineKeylessG3, createKeylessRfqTransport } from './keyless-g3.mjs';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const tools = join(tmpdir(), 'sewrelay-r0-tools-34212af6a6b84c35bb3c00f8d2ea270f');
async function sdk(folder, pinned) {
  const root=join(tools,'node_modules',folder);
  const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
  if(pkg.version!==pinned) throw Error('SDK version mismatch');
  return import(pathToFileURL(join(root,pkg.module)).href);
}
const v=await sdk('viem','2.48.11');
export const createReadOnlyAdapters=(options={})=>readOnlyAdapters({...options,viem:v,tags});
const tags=await sdk('@celo/attribution-tags','0.7.0');
const chain=42220;
const wallet='0xfb156464412d4FB0b87802c9cfDb5833dd7C648d';
const sell='0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e';
const buy='0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f';
const reactor='0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3';
const assigned='celo_a320d50f98ec';
const limits={approval:v.parseEther('0.05'),swap:v.parseEther('0.25'),payment:v.parseEther('0.05'),cleanup:v.parseEther('0.05'),total:v.parseEther('0.40'),reserve:v.parseEther('0.50')};
const cap=1000000n;
const feeRate=2n;
const batch=v.parseAbi(['function executeBatch((bytes order, bytes sig)[] orders) payable']);
const orderType=v.parseAbiParameters('((address reactor,address swapper,uint256 nonce,uint256 deadline,address additionalValidationContract,bytes additionalValidationData) info,(address token,uint256 amount,uint256 maxAmount) input,(address token,uint256 amount,address recipient)[] outputs)');
const approveAbi=v.parseAbi(['function approve(address spender,uint256 amount) returns (bool)']);
const transferEvent=v.parseAbiItem('event Transfer(address indexed from,address indexed to,uint256 value)');
const same=(a,b)=>typeof a==='string'&&a.toLowerCase()===b.toLowerCase();
const hex=(x)=>typeof x==='string' && /^0x(?:[a-f0-9]{2})+$/i.test(x) && x.length<=65538;
const word=(x)=>hex(x)&&x.length===66;
class Stop extends Error {}
const check=(condition,reason)=>{if(!condition)throw new Stop(reason);};
function atomic(x,reason) {
  check(typeof x==='string' && /^(0|[1-9]\d{0,77})$/.test(x),reason);
  return BigInt(x);
}
export function proofs(now=Date.now(),nonce=v.toHex(randomBytes(32))) {
  check(Number.isSafeInteger(now)&&word(nonce),'proof-input');
  return {domain:{name:'Textile Proof of Funds',version:'2',chainId:chain},primaryType:'ProofOfFunds',
    types:{ProofOfFunds:[{name:'purpose',type:'string'},{name:'wallet',type:'address'},{name:'chainId',type:'uint256'},{name:'nonce',type:'bytes32'},{name:'issuedAt',type:'uint256'}]},
    message:{purpose:'Proves you control this wallet and its funds. Moves no funds and approves no transfer, trade or allowance.',wallet,chainId:chain,nonce,issuedAt:now}};
}
function clocks(sample) {
  const {machine,textile,block}=sample.clock;
  check(clocksSafe(sample.clock),'clock-skew');
  return Math.max(machine,textile,block);
}
function expiry(value) {
  const ms=typeof value==='string'?Date.parse(value):NaN;
  check(Number.isSafeInteger(ms)&&new Date(ms).toISOString()===value,'quote-expiry');
  return ms;
}
function decodeSwap(data,q,now) {
  check(hex(data),'unsupported-calldata');
  check(!data.toLowerCase().includes(tags.ERC_8021_MARKER.slice(2).toLowerCase()),'existing-attribution');
  let orders;
  try {
    const call=v.decodeFunctionData({abi:batch,data});
    [orders]=call.args;
    check(same(v.encodeFunctionData({abi:batch,functionName:'executeBatch',args:[orders]}),data),'unsupported-calldata');
  } catch {throw new Stop('unsupported-calldata');}
  check(orders.length===1&&Array.isArray(q.orders)&&q.orders.length===1,'single-order-required');
  check(same(orders[0].order,q.encodedOrder)&&same(orders[0].sig,q.signature),'order-binding');
  let gross=0n,received=0n,fee=0n;
  let minDeadline=Number.MAX_SAFE_INTEGER,maxDeadline=0;
  const makerNonces=new Set();
  for(const [index,signed] of orders.entries()) {
    const slice=q.orders[index];
    check(slice&&hex(signed.sig)&&same(signed.order,slice.encodedOrder)&&same(signed.sig,slice.signature),'order-binding');
    let order;
    try {
      [order]=v.decodeAbiParameters(orderType,signed.order);
      check(same(v.encodeAbiParameters(orderType,[order]),signed.order),'unsupported-calldata');
    } catch {throw new Stop('unsupported-calldata');}
    const {info,input,outputs}=order;
    check(same(info.reactor,reactor)&&same(info.swapper,slice.maker)&&!same(info.swapper,wallet)&&!same(info.swapper,v.zeroAddress)&&
      same(info.additionalValidationContract,v.zeroAddress)&&info.additionalValidationData==='0x'&&
      same(input.token,buy)&&input.amount>0n&&input.maxAmount===input.amount&&outputs.length===1,'order-binding');
    const [output]=outputs;
    check(same(output.token,sell)&&same(output.recipient,info.swapper)&&output.amount>0n,'order-binding');
    const key=info.swapper.toLowerCase()+':'+info.nonce;
    check(!makerNonces.has(key),'order-binding'); makerNonces.add(key);
    const deadline=Number(info.deadline)*1000;
    check(Number.isSafeInteger(deadline)&&deadline>=now+20000,'quote-expiry');
    minDeadline=Math.min(minDeadline,deadline); maxDeadline=Math.max(maxDeadline,deadline);
    const sliceFee=output.amount*feeRate/10000n;
    check(sliceFee>0n&&atomic(slice.feeAmount,'order-binding')===sliceFee&&atomic(slice.buyAmount,'order-binding')===input.amount&&
      atomic(slice.sellAmount,'order-binding')===output.amount+sliceFee,'order-binding');
    received+=input.amount; fee+=sliceFee; gross+=output.amount+sliceFee;
  }
  check(minDeadline===expiry(q.orderDeadline)&&maxDeadline===expiry(q.latestOrderDeadline)&&expiry(q.expiresAt)<=minDeadline,'quote-expiry');
  return {gross,received,fee};
}
function cost(gas,stage,call,expectedNonce) {
  const requested=gas?.request;
  check(gas?.simulated===true&&requested?.chainId===chain&&same(requested.from,wallet)&&same(requested.to,call.to)&&
    requested.value==='0x0'&&same(requested.data,call.data)&&requested.nonce===expectedNonce,'simulation-failed');
  const units=atomic(gas.units,'gas-ceiling');
  const price=atomic(gas.maxFeePerGas,'gas-ceiling');
  const additional=atomic(gas.extraWei,'gas-ceiling');
  const priority=atomic(gas.maxPriorityFeePerGas,'gas-ceiling');
  check(units>0n&&price>0n&&priority<=price&&units*price+additional<=limits[stage],'gas-ceiling');
  return {units,price,priority,total:units*price+additional};
}
function tagTransaction(data) {
  check(hex(data)&&!data.toLowerCase().includes(tags.ERC_8021_MARKER.slice(2).toLowerCase()),'existing-attribution');
  const tagged=v.concatHex([data,tags.toDataSuffix(assigned)]);
  const decoded=tags.fromDataSuffix(tagged);
  check(decoded?.schemaId===0&&decoded.codes.length===1&&decoded.codes[0]===assigned&&
    Buffer.from(tagged.slice(2),'hex').toString('latin1').split(assigned).length===2,'attribution-mismatch');
  return tagged;
}
function approvalData(amount) {
  return v.encodeFunctionData({abi:approveAbi,functionName:'approve',args:[reactor,amount]});
}
export function prepareApproval(account,cleanup=false) {
  check(account.chainId===chain&&same(account.wallet,wallet)&&same(account.sellToken,sell)&&
    same(account.reactor,reactor),'transaction-binding');
  const nonce=account.confirmedNonce;
  check(Number.isSafeInteger(nonce)&&nonce>=0&&nonce===account.pendingNonce,'nonce-mismatch');
  const allowance=atomic(account.allowance,'unsafe-allowance');
  check(cleanup?allowance>0n&&allowance<=cap:allowance===0n,'unsafe-allowance');
  if(!cleanup) check(atomic(account.sellBalance,'insufficient-funds')>=cap&&
    atomic(account.celoBalance,'insufficient-funds')>=limits.reserve+limits.total,'insufficient-funds');
  const data=tagTransaction(approvalData(cleanup?0n:cap));
  return {type:'eip1559',chainId:chain,from:wallet,to:sell,value:'0x0',data,nonce};
}
const quoteFailureCodes=new Set([
  'rate-limited','authentication-failed','insufficient-funds','venue-unavailable','no-quote','quote-shape',
  'reactor-mismatch','spender-mismatch','single-order-required','transaction-binding','quote-amount',
  'quote-price','quote-expiry','unsupported-calldata','order-binding','existing-attribution','attribution-mismatch',
  'clock-skew','deadline-unverified','quote-plan-failed'
]);
function validateFirmQuote(response,preview,now) {
  if(response.http===429) throw new Stop('rate-limited');
  if(response.http===401||response.http===403) throw new Stop('authentication-failed');
  if(response.http===400&&response.body?.error?.details?.reason==='insufficient_funds') throw new Stop('insufficient-funds');
  check(response.http===200,'venue-unavailable');
  const d=response.body?.data;
  if(d?.status==='no_quote') throw new Stop('no-quote');
  check(d?.status==='quoted'&&typeof d.claimToken==='string'&&d.claimToken.startsWith('rfqc_')&&
    typeof d.rfqId==='string'&&d.rfqId.startsWith('rfq_')&&d.quote&&d.transactions,'quote-shape');
  const q=d.quote;
  const tx=d.transactions.swap;
  const approval=d.transactions.approval;
  check(same(q.reactor,reactor),'reactor-mismatch');
  check(Array.isArray(q.orders)&&q.orders.length===1,'single-order-required');
  check((!Object.hasOwn(q,'spender')||same(q.spender,reactor))&&!Object.hasOwn(d,'spender'),'spender-mismatch');
  check(same(q.taker,wallet)&&d.attributionSuffix===undefined&&
    tx?.chainId===chain&&same(tx.to,reactor)&&tx.value==='0'&&Object.keys(tx).length===4&&
    approval?.chainId===chain&&same(approval.to,sell)&&approval.value==='0'&&Object.keys(approval).length===4,'transaction-binding');
  const gross=atomic(q.takerPays,'quote-amount'),buyAmount=atomic(q.buyAmount,'quote-amount'),fee=atomic(q.feeAmount,'quote-amount');
  check(gross>0n&&gross<=cap&&atomic(q.sellAmount,'quote-amount')===cap&&buyAmount>0n&&fee>0n&&fee*100n<=gross-fee,'quote-amount');
  let validatedPreview;
  try {validatedPreview=validatePreview(preview);} catch {throw new Stop('quote-price');}
  check(validatedPreview.sellAmount===String(cap),'quote-price');
  const ref=atomic(preview.buyAmount,'quote-price');
  atomic(q.rateRay,'quote-price');
  check(Number.isSafeInteger(preview.at)&&preview.at<=now&&now-preview.at<=60000&&preview.sellAmount===String(cap)&&ref>0n&&
    buyAmount*100n>=ref*98n&&buyAmount*100n<=ref*102n&&buyAmount*100n>=gross*1440n*75n&&buyAmount*100n<=gross*1440n*125n,'quote-price');
  check(expiry(q.expiresAt)>=now+20000,'quote-expiry');
  const digest=decodeSwap(tx.data,q,now);
  check(digest.gross===gross&&digest.received===buyAmount&&digest.fee===fee,'quote-amount');
  check(same(approval.data,approvalData(gross)),'transaction-binding');
  return {d,q,tagged:tagTransaction(tx.data),gross,buyAmount,fee};
}
function makeQuotePlan(response,preview,now,nonce) {
  const {d,q,tagged,gross,buyAmount,fee}=validateFirmQuote(response,preview,now);
  const unsigned={type:'eip1559',chainId:chain,from:wallet,to:reactor,value:'0x0',data:tagged,nonce};
  const expiresAt=expiry(q.expiresAt),latestOrderDeadline=expiry(q.latestOrderDeadline);
  const plan={unsigned,gross,buyAmount,fee,rateRay:q.rateRay,calldataHash:v.keccak256(tagged)};
  try {return bindQuoteEvidence(plan,d.rfqId,expiresAt,latestOrderDeadline);}
  catch {throw new Stop('deadline-unverified');}
}
export function review(s) {
  const now=clocks(s);
  const account=s.account;
  check(same(account.buyToken,buy),'transaction-binding');
  const approval=prepareApproval(account);
  verifyApproval(s,{approval});
  const plan=makeQuotePlan(s.response,s.preview,now,account.confirmedNonce+1);
  return Object.assign(plan,{approval,approvalCost:cost(s.gas.approval,'approval',approval,account.confirmedNonce).total,
    proofHash:v.hashTypedData(proofs(s.clock.machine,s.proofNonce))});
}
export function createOfflineKeylessG3(options) {
  const route=Object.freeze({chainId:chain,sellToken:sell,buyToken:buy,sellAmount:String(cap),taker:wallet});
  return offlineKeylessG3({...options,route,
    transport:options.transport??(options.fetchResponse&&createKeylessRfqTransport(options.fetchResponse,route)),
    storeClaim:options.storeClaim??(options.vault&&((id,claim,run,attempt)=>options.vault.putForRun(run,attempt,id,claim))),
    loadClaim:options.loadClaim??(options.vault&&((run,attempt)=>{
      if(!attempt)return undefined;
      try{const entry=options.vault.getForRun(run,attempt);return entry?{...entry,run,attempt}:undefined;}catch{return undefined;}
    })),
    reconcileStatus:options.reconcileStatus??(options.vault&&options.statusAdapter&&((entry,{retain=false}={})=>{
      const scope={get:()=>entry.claim,expire:(_id,status,now)=>options.vault.expireForRun(entry.run,entry.attempt,status,now)};
      return retain?options.statusAdapter.textileStatus(entry.id,scope):options.statusAdapter.reconcileClaimRetention(entry.id,scope);
    })),
    transactionDigest:tx=>v.keccak256(v.stringToHex(JSON.stringify(tx))),
    digestCalldata:v.keccak256,digestProof:v.hashTypedData,
    recoverSigner:options.recoverSigner??v.recoverTypedDataAddress,
    proofs,
    approvalData:nonce=>({from:wallet,to:sell,reactor,value:'0x0',data:tagTransaction(approvalData(cap)),nonce}),
    quotePlan:(response,preview,clock,nonce)=>{
      try {return makeQuotePlan(response,preview,clocks({clock}),nonce);}
      catch(error){throw error instanceof Stop?error:new Stop('quote-plan-failed');}
    }
  });
}

function verifyApproval(s,plan) {
    const a=s.approvalReceipt;
    check(a?.confirmed===true&&a.transaction?.chainId===chain&&same(a.transaction.from,wallet)&&same(a.transaction.to,sell)&&
      a.transaction.nonce===plan.approval.nonce&&a.transaction.value==='0x0'&&same(a.transaction.data,plan.approval.data)&&
      atomic(a.feeWei,'receipt-mismatch')<=limits.approval&&atomic(a.allowance,'receipt-mismatch')===cap,'receipt-mismatch');
}
export function prepareSwap(s,plan) {
  verifyApproval(s,plan);
  const after=s.afterApproval;
  check(after.confirmedNonce===plan.unsigned.nonce&&after.pendingNonce===plan.unsigned.nonce,'nonce-mismatch');
  check(atomic(after.allowance,'unsafe-allowance')===cap&&plan.gross<=cap,'unsafe-allowance');
  check(v.keccak256(plan.unsigned.data)===plan.calldataHash,'simulation-failed');
  const swapGas=cost(s.gas.swap,'swap',plan.unsigned,plan.unsigned.nonce);
  check(swapGas.total+plan.approvalCost+limits.payment+limits.cleanup<=limits.total,'gas-ceiling');
  return {unsigned:plan.unsigned,calldataHash:plan.calldataHash};
}
function reconcile(s,plan) {
  prepareSwap(s,plan);
  reviewPromptFee('approval',s.prompts.approval);
  reviewPromptFee('swap',s.prompts.swap,BigInt(s.prompts.approval.feeWei));
  const r=s.receipt;
  check(r!==null,'unknown-broadcast');
  const tx=r.transaction;
  check(word(r.hash)&&r.success===true&&r.confirmations>=1&&tx.chainId===chain&&same(tx.from,wallet)&&same(tx.to,reactor)&&
    tx.nonce===plan.unsigned.nonce&&tx.value==='0x0'&&same(tx.data,plan.unsigned.data)&&
    atomic(r.feeWei,'receipt-mismatch')<=limits.swap,'receipt-mismatch');
  let debit=0n,credit=0n;
  for(const log of r.logs) {
    if(!same(log.address,sell)&&!same(log.address,buy)) continue;
    if(!same(log.topics?.[0],v.toEventSelector(transferEvent))) continue;
    let args;
    try {({args}=v.decodeEventLog({abi:[transferEvent],data:log.data,topics:log.topics}));}
    catch {throw new Stop('receipt-mismatch');}
    if(same(log.address,sell)&&same(args.from,wallet)) debit+=args.value;
    if(same(log.address,buy)&&same(args.to,wallet)) credit+=args.value;
    check(!(same(log.address,sell)&&same(args.to,wallet))&&!(same(log.address,buy)&&same(args.from,wallet)),'receipt-mismatch');
  }
  check(debit===plan.gross&&credit===plan.buyAmount,'receipt-mismatch');
  const status=s.status?.data;
  check(status?.status==='filled'&&status.rfqId===s.response.body.data.rfqId&&status.chainId===chain&&same(status.taker,wallet)&&
    same(status.sellToken,sell)&&same(status.buyToken,buy)&&same(status.txHash,r.hash)&&atomic(status.sellAmount,'status-mismatch')===debit&&
    atomic(status.buyAmount,'status-mismatch')===credit&&atomic(status.feeAmount,'status-mismatch')===plan.fee,'status-mismatch');
  return {calldataHash:plan.calldataHash,txHash:r.hash};
}

export function fixture(variant='baseline') {
  const now=Date.parse('2026-12-03T09:00:00.000Z');
  const iso=(ms)=>new Date(now+ms).toISOString();
  const maker='0x1111111111111111111111111111111111111111';
  const fakeSignature='0x'+('66'.repeat(65));
  const order=v.encodeAbiParameters(orderType,[{
    info:{reactor,swapper:maker,nonce:1n,deadline:BigInt(now/1000+60),additionalValidationContract:v.zeroAddress,additionalValidationData:'0x'},
    input:{token:buy,amount:1440000000n,maxAmount:1440000000n},
    outputs:[{token:sell,recipient:variant==='wrongRecipient'?wallet:maker,amount:999801n}]
  }]);
  const data=v.encodeFunctionData({abi:batch,functionName:'executeBatch',args:[[{order,sig:fakeSignature}]]});
  const q={taker:wallet,reactor,sellAmount:'1000000',takerPays:'1000000',buyAmount:'1440000000',feeAmount:'199',
    rateRay:String(1440n*10n**27n),expiresAt:iso(50000),orderDeadline:iso(60000),latestOrderDeadline:iso(60000),
    encodedOrder:order,signature:fakeSignature,
    orders:[{encodedOrder:order,signature:fakeSignature,maker,sellAmount:'1000000',buyAmount:'1440000000',feeAmount:'199'}]};
  const sample={variant,clock:{machine:now,textile:now,block:now},proofNonce:'0x'+('aa'.repeat(32)),
    preview:{...recordedPreview,at:now-1000},
    account:{chainId:chain,wallet,sellToken:sell,buyToken:buy,reactor,allowance:'0',sellBalance:'1000000',celoBalance:v.parseEther('1').toString(),confirmedNonce:2,pendingNonce:2},
    gas:{approval:{units:'55000',maxFeePerGas:'200000000000',maxPriorityFeePerGas:'1000000',extraWei:'0',simulated:true},
      swap:{units:'250000',maxFeePerGas:'200000000000',maxPriorityFeePerGas:'1000000',extraWei:'0',simulated:true}},
    response:{http:200,body:{data:{status:'quoted',rfqId:'rfq_fixture_only',claimToken:'rfqc_fixture-secret',quote:q,transactions:{
      approval:{to:sell,value:'0',chainId:chain,data:approvalData(cap)},swap:{to:reactor,value:'0',chainId:chain,data}
    }}}}};
  const hash='0x'+('44'.repeat(32));
  function transfer(address,from,to,value) {
    return {address,topics:v.encodeEventTopics({abi:[transferEvent],eventName:'Transfer',args:{from,to}}),data:v.encodeAbiParameters([{type:'uint256'}],[value])};
  }
  sample.receipt={hash,success:true,confirmations:2,feeWei:'45000000000000000',
    transaction:{from:wallet,to:reactor,value:'0x0',nonce:3,chainId:chain,data:v.concatHex([data,tags.toDataSuffix(assigned)])},
    logs:[transfer(sell,wallet,maker,999801n),transfer(sell,wallet,'0x2222222222222222222222222222222222222222',199n),transfer(buy,maker,wallet,1440000000n)]};
  sample.approvalReceipt={confirmed:true,feeWei:'10000000000000000',allowance:'1000000',
    transaction:{from:wallet,to:sell,value:'0x0',nonce:2,chainId:chain,data:tagTransaction(approvalData(cap))}};
  sample.afterApproval={confirmedNonce:3,pendingNonce:3,allowance:'1000000'};
  sample.gas.approval.request={...sample.approvalReceipt.transaction};
  sample.gas.swap.request={...sample.receipt.transaction};
  sample.prompts={approval:{ownerDecision:true,feeWei:sample.approvalReceipt.feeWei,screenshotSha256:hash},
    swap:{ownerDecision:true,feeWei:sample.receipt.feeWei,screenshotSha256:hash}};
  sample.status={data:{status:'filled',rfqId:'rfq_fixture_only',chainId:chain,taker:wallet,sellToken:sell,buyToken:buy,
    txHash:hash,sellAmount:q.takerPays,buyAmount:q.buyAmount,feeAmount:q.feeAmount}};
  const tx=sample.response.body.data.transactions.swap;
  switch(variant) {
    case 'noQuote': sample.response.body.data={status:'no_quote',reason:'no_valid_quote'}; break;
    case 'funds': sample.response={http:400,body:{error:{details:{reason:'insufficient_funds'},message:'fixture-secret'}}}; break;
    case 'rate': sample.response.http=429; break;
    case 'auth': sample.response.http=401; break;
    case 'expired': q.expiresAt=iso(19000); break;
    case 'clock': sample.clock.textile=now+61000; break;
    case 'clock20000': sample.clock.textile=now+20000; break;
    case 'clock20001': sample.clock.textile=now+20001; break;
    case 'wrongContract': tx.to=sell; break;
    case 'wrongAmount': q.takerPays='1000001'; break;
    case 'badPrice': sample.preview.buyAmount='1200000000'; sample.preview.rateRay=String((10n**27n)*1000000n/1200000000n); break;
    case 'tag': tx.data=v.concatHex([tx.data,tags.toDataSuffix(assigned),tags.toDataSuffix(assigned)]); break;
    case 'trailing': tx.data+='00'; break;
    case 'gas': sample.gas.swap.units='2000000'; break;
    case 'nonce': sample.account.pendingNonce=3; break;
    case 'allowance': sample.account.allowance='1000001'; break;
    case 'simulation': sample.gas.swap.simulated=false; break;
    case 'missingConfirmedApproval': sample.approvalReceipt.confirmed=false; break;
    case 'changedSwapNonce': sample.afterApproval.pendingNonce=4; break;
    case 'wrongSimulation': sample.gas.swap.request.data=approvalData(cap); break;
    case 'unknown': sample.receipt=null; break;
    case 'badReceipt': sample.receipt.logs.pop(); break;
    case 'badStatus': sample.status.data.buyAmount='1'; break;
  }
  return sample;
}
const browser=`const token=document.querySelector('meta[name=session]').content;
const output=document.querySelector('pre');
let revision=0;
let handoffRevision=0;
async function show(){
  const state=await fetch('/state',{headers:{'x-sewrelay-session':token}}).then(r=>r.json());
  revision=state.revision;handoffRevision=state.handoff?.revision??0;output.textContent=JSON.stringify(state,null,2);
}
document.querySelector('#handoff-review')?.addEventListener('click',async()=>{
  const confirmation=document.querySelector('#confirmation');
  const gate=document.querySelector('#gate').value;
  const typed=confirmation.value;
  confirmation.value='';
  const response=await fetch('/handoff',{method:'POST',headers:{'content-type':'application/json','x-sewrelay-session':token},
    body:JSON.stringify({gate,confirmation:typed,revision:handoffRevision})});
  if(response.ok) await show();
  else output.textContent=JSON.stringify(await response.json(),null,2);
});
for(const button of document.querySelectorAll('button[data-step]')){
  button.addEventListener('click',async()=>{
    const response=await fetch('/step',{method:'POST',headers:{'content-type':'application/json','x-sewrelay-session':token},
      body:JSON.stringify({action:button.dataset.step,revision})});
    if(button.dataset.step==='inspect') output.textContent=JSON.stringify(await response.json(),null,2);
    else await show();
  });
}
show();`;
const ownerBrowser=readFileSync(new URL('./owner-wallet.mjs',import.meta.url),'utf8');
const walletPage='<section aria-label="Wallet discovery"><h2>Choose a wallet</h2><p>Announced metadata is not proof of identity.</p><div id="wallet-providers"></div><button type="button" id="wallet-connect" disabled>Connect</button><p>Connect gives this helper permission to see your address.</p><p id="connection" aria-live="polite"></p></section>';
const ownerPage=s1=>`<form id="owner-gates"><h2>Keyless owner controls</h2>
<label>Type REVIEW, gate and run ID <input name="owner-confirmation" autocomplete="off"></label>
<input name="owner-revision" type="hidden" value="0">
<button type="button" data-owner-action="status">Read status</button>
<button type="button" data-owner-action="prepare">Review proof</button>
<button type="button" data-owner-action="recoveryPreview">Review one-time G3 recovery</button>
<button type="button" data-owner-action="recoverProof">Record authorized G3 recovery</button>
<time id="proof-time"></time><pre id="terminal-command"></pre><pre id="displayed-transaction"></pre><pre id="typed-proof"></pre>
<button type="button" data-owner-action="sign">Sign the displayed proof</button>
<button type="button" data-owner-action="expire">Check expired quote</button>
${s1?'<label><input type="checkbox" name="s1-swap-fee-review"> I will reject the Rabby swap if its maximum total fee is unclear or exceeds 0.20 CELO.</label>':''}
<label>Swap fee in wei <input name="fee-wei" inputmode="numeric"></label>
<label>Redacted swap fee evidence SHA-256 <input name="fee-proof"></label>
<label><input type="checkbox" name="fee-confirmed"> I reviewed the swap fee ceiling</label>
<label><input type="checkbox" name="approval-fee-review"> I will reject Rabby's approval if its maximum total fee is unclear or exceeds 0.05 CELO.</label>
<button type="button" data-owner-action="approvalPreview">Review approval</button><button type="button" data-owner-action="approve">Open approval</button><button type="button" data-owner-action="swapPreview">Review swap transaction</button><button type="button" data-owner-action="swap">Open swap</button>
<output id="owner-result" aria-live="polite"></output></form>`;
const evidenceReasons=new Set('clock-skew expiry proof-input quote-expiry unsupported-calldata existing-attribution order-binding simulation-failed gas-ceiling attribution-mismatch rate-limited authentication-failed insufficient-funds venue-unavailable no-quote quote-shape transaction-binding quote-amount quote-price unsafe-allowance nonce-mismatch unknown-broadcast receipt-mismatch status-mismatch invalid-fixture reactor-mismatch single-order-required'.split(' '));
export function validateEvidence(record) {
  const extras={ 'review-intent':[], 'reconcile-intent':[], reviewed:['calldataHash','proofHash',...(record.rateRay===undefined?[]:['rateRay'])],
    'verified-fixture':['calldataHash','txHash'], blocked:['reason'] };
  const fields=Object.hasOwn(extras,record?.phase)?extras[record.phase]:null;
  check(fields&&Number.isSafeInteger(record.revision)&&record.revision>0&&
    Object.keys(record).sort().join(',')===['phase','revision',...fields].sort().join(',')&&
    fields.every(key=>key==='reason'?evidenceReasons.has(record[key]):
      key==='rateRay'?typeof record[key]==='string'&&/^(0|[1-9]\d{0,77})$/.test(record[key]):word(record[key])),'invalid-evidence');
  return record;
}
const phases=new Set(['review-intent','reconcile-intent','reviewed','verified-fixture','blocked']);
function openJournal(root) {
  const actual=realpathSync(root), loc=relative(realpathSync(tmpdir()),actual);
  check(loc&&!isAbsolute(loc)&&!loc.startsWith('..')&&basename(actual).startsWith('sewrelay-g1-'),'unsafe-state-path');
  const entries=readdirSync(actual).filter(name=>/^\d{6}\.json$/.test(name)).sort();
  let state={phase:'new',revision:0};
  for(const [i,file] of entries.entries()) {
    const next=validateEvidence(JSON.parse(readFileSync(join(actual,file),'utf8')));
    check(file===String(i+1).padStart(6,'0')+'.json'&&next.revision===i+1&&phases.has(next.phase),'invalid-journal');
    check((i===0&&next.phase==='review-intent')||
      (i===1&&['reviewed','blocked'].includes(next.phase))||
      (i===2&&state.phase==='reviewed'&&next.phase==='reconcile-intent')||
      (i===3&&['verified-fixture','blocked'].includes(next.phase)),'invalid-journal');
    state=next;
  }
  return {
    get state(){return state;},
    add(record){
      const next=validateEvidence({...record,revision:state.revision+1});
      const target=join(actual,String(next.revision).padStart(6,'0')+'.json');
      const fd=openSync(target,'wx',0o600);
      try {writeFileSync(fd,JSON.stringify(next)+'\n');fsyncSync(fd);}
      finally {closeSync(fd);}
      state=next;
    }
  };
}
const liveActions=new Set(['proof','firm','approve','broadcast','payment','cleanup','sign']);
const liveStartup=Symbol('live-owner-cli');
export async function startLiveOwner(args,{alchemyKey,terminal,terminalStreams,transport,vault,recoverSigner,now}={}) {
  check(Array.isArray(args)&&args.length===2&&['--live-owner','--live-owner-s1'].includes(args[0])&&isAbsolute(args[1]),'live-cli-flag-required');
  const s1=args[0]==='--live-owner-s1';
  const rpcSend=alchemyTransport(alchemyKey,transport);
  const ownerTerminal=terminal??terminalInterlock(terminalStreams);
  const root=realpathSync(args[1]);
  const checkout=realpathSync(new URL('../..',import.meta.url));
  const relation=relative(checkout,root);
  check(!existsSync(join(checkout,'.git'))||relation==='..'||relation.startsWith('..'+sep)||isAbsolute(relation),'private-state-directory-required');
  const slot=createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0,32);
  const privateVault=vault??claimVault(join(tmpdir(),'sewrelay-g1-vault-'+slot),{initialize:true});
  const send=approvedTransport(transport);
  const readers=createReadOnlyAdapters({secondaryRpc:alchemyRpc,
    transport:(url,options)=>new URL(url).origin==='https://api.textilecredit.com'?send(url,options):rpcSend(url,options),
    ...(now?{now}:{})});
  const flow=createOfflineKeylessG3({root,s1,offerTerminal:binding=>ownerTerminal.offer(binding),vault:privateVault,statusAdapter:readers,fetchResponse:send,exposeSwap:true,
    authorizeTerminal:binding=>ownerTerminal.consume(binding),readSnapshot:readers.snapshot,
    readRecorded:readers.crossRecordedTransaction,verifySwapReceipt:readers.verifyRecordedSwap,simulateSwap:readers.simulateSwap,estimateApproval:readers.estimateApproval,
    recoverSigner,verificationNow:now,
    chainObservation:async hash=>{
      const [receipt,snapshot,preview]=await Promise.all([readers.crossRecordedTransaction(hash),readers.snapshot(),readers.preview()]);
      const machine=Math.max(preview.machine,snapshot.machine);
      return {receipt,snapshot,preview:{...preview,at:preview.machine},
        clock:{machine,block:snapshot.blockMs,textile:preview.textile}};
    }});
  if(s1){
    check(existsSync(join(root,'keyless-live','run.json')),'approval-reference-required');
    const source=openHandoff(root,{offline:true,liveOwner:true}).state;
    await flow.importApproval(source);
  }
  const app=await start({root,mode:'live-owner',ownerFlow:flow,startup:liveStartup});
  return {...app,terminal:ownerTerminal};
}
export async function start({root=mkdtempSync(join(tmpdir(),'sewrelay-g1-')),sample,mode='synthetic-fixture',adapters,handoffReview=false,ownerDryRun=false,ownerFlow,startup}={}) {
  check(['synthetic-fixture','live-read-only','live-owner'].includes(mode),'invalid-mode');
  check(handoffReview===false||handoffReview===true&&mode==='live-read-only','mode-conflict');
  if(mode==='synthetic-fixture') sample??=fixture();
  else {
    check(!sample,'mode-conflict');
    adapters??=createReadOnlyAdapters();
  }
  const journal=mode==='live-owner'?null:openJournal(root);
  const handoff=handoffReview?openHandoff(root):null;
  check(mode==='live-owner'?startup===liveStartup&&ownerFlow:!ownerFlow||ownerDryRun===true&&mode==='synthetic-fixture','mode-conflict');
  const token=randomBytes(32).toString('hex');
  let origin,plan;
  // Review and reconciliation advance one logical revision each. Intent files are internal.
  const state=()=>{
    if(mode==='live-owner')return {mode,phase:ownerFlow.state.phase,revision:ownerFlow.state.revision,runId:ownerFlow.state.runId};
    if(mode==='live-read-only') return {phase:'read-only',revision:0,mode,live:'locked',
      ...(handoff?{handoff:handoff.state}:{})};
    const {phase,revision,...evidence}=journal.state;
    if(phase==='reviewed'&&!plan) return {phase:'recovery-hold',revision:1,mode:'synthetic-fixture',live:'locked'};
    if(phase.endsWith('-intent')) return {phase:'recovery-hold',revision:Math.ceil(revision/2),mode:'synthetic-fixture',live:'locked'};
    return {phase,revision:Math.ceil(revision/2),...evidence,mode:'synthetic-fixture',live:'locked'};
  };
  const server=createServer(async(req,res)=>{
    const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
      'content-security-policy':"default-src 'none'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
    function json(status,body){const payload=JSON.stringify(body);res.writeHead(status,{...headers,'content-type':'application/json'});res.end(payload);}
    const supplied=req.headers['x-sewrelay-session'];
    const authenticated=typeof supplied==='string'&&/^[0-9a-f]{64}$/.test(supplied)&&
      timingSafeEqual(Buffer.from(token),Buffer.from(supplied));
    try {
      if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!==new URL(origin).host||
        (req.headers.origin!==undefined&&req.headers.origin!==origin)) return json(403,{error:'local-request-required'});
      if(req.method==='GET'&&req.url==='/state') return authenticated?json(200,state()):json(403,{error:'local-request-required'});
      if(req.method==='GET'&&req.url==='/owner.js') {
        res.writeHead(200,{...headers,'content-type':'text/javascript'});
        return res.end(ownerBrowser+`
const session=document.querySelector('meta[name=session]').content;
const live= ${JSON.stringify(mode==='live-owner')};
const s1= ${JSON.stringify(ownerFlow?.s1===true)};
const discovery=bindWalletDiscovery(document,window);
if(document.querySelector('#owner-gates'))bindOwnerPage(document,discovery.wallet,async(action,input)=>{
  const response=await fetch('/owner-action',{method:'POST',headers:{'content-type':'application/json','x-sewrelay-session':session},
    body:JSON.stringify({action,...input})});
  if(!response.ok){
    const result=await response.json().catch(()=>null);
    throw Error(result?.error??'owner-action-stopped');
  }
  return response.json();
},{live,s1});
`);
      }
      if(req.method==='GET'&&req.url==='/ui.js') {
        res.writeHead(200,{...headers,'content-type':'text/javascript'});return res.end(browser);
      }
      if(req.method==='GET'&&req.url==='/') {
        res.writeHead(200,{...headers,'content-type':'text/html; charset=utf-8'});
        const reviewControls=handoff?'<section><h2>Handoff review</h2><p>Type REVIEW followed by the gate and run ID shown below. This records review intent only.</p><label for="gate">Gate</label> <select id="gate"><option>G2</option><option>G3</option><option>G4</option><option>G5</option><option>G6</option></select> <label for="confirmation">Confirmation</label> <input id="confirmation" autocomplete="off"> <button id="handoff-review">Record review</button></section>':'';
        return res.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="session" content="'+token+'"><title>SewRelay Textile G1</title><main><h1>SewRelay Textile G1</h1><p>'+ (mode==='live-owner'?'Live owner mode. Each wallet stage requires terminal authorization.':mode==='live-read-only'?'Read-only chain and indicative preview. Live wallet actions are locked.':'Synthetic fixture only. Live wallet actions are locked.') +'</p>'+walletPage+(mode==='live-owner'?'':mode==='live-read-only'?'<button data-step="inspect">Check chain and preview</button>':'<button data-step="review">Review fixture</button> <button data-step="reconcile">Reconcile fixture</button>')+reviewControls+(ownerFlow?ownerPage(ownerFlow.s1):'')+'<pre aria-live="polite"></pre></main><script src="/ui.js"></script>'+'<script type="module" src="/owner.js"></script></html>');
      }
      if(req.method!=='POST'||!['/step','/handoff','/owner-action'].includes(req.url)) return json(404,{error:'not-found'});
      if(req.headers.origin!==origin||!authenticated) return json(403,{error:'local-request-required'});
      if(req.url==='/owner-action'&&!ownerFlow)return json(423,{error:'live-locked'});
      if(req.url==='/handoff'&&!handoff) return json(423,{error:'live-locked'});
      if(req.headers['content-type']!=='application/json') return json(400,{error:'invalid-request'});
      const chunks=[];let size=0;
      for await (const chunk of req) {size+=chunk.length;if(size>1024)return json(413,{error:'invalid-request'});chunks.push(chunk);}
      let input;
      try {input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return json(400,{error:'invalid-request'});}
      if(req.url==='/owner-action'){
        const live=mode==='live-owner';
        const keys={status:'action',prepare:'action,confirmation,revision',request:'action,confirmation,digest,nonce,revision,signature',
          swap:ownerFlow?.s1?'action,confirmation,digest,ownerFeeReview,revision':live?'action,confirmation,digest,prompt,revision':'action,confirmation,prompt,revision',swapHash:'action,confirmation,hash,revision',
          ...(live?{approvalPreview:'action,confirmation,revision',approve:'action,confirmation,digest,ownerFeeReview,revision',
            approvalHash:'action,confirmation,hash,revision',expire:'action,confirmation,revision',swapPreview:'action,confirmation,revision',permit:'action,confirmation,digest,revision',recoveryPreview:'action,confirmation,revision',recoverProof:'action,confirmation,digest,revision'}:{})};
        const {action,...fields}=input??{};
        if(!Object.hasOwn(keys,action)||Object.keys(input).sort().join(',')!==keys[action])
          return json(400,{error:'invalid-request'});
        function wireProof(typed){
          const wire=JSON.stringify({...typed,types:{EIP712Domain:[
            {name:'name',type:'string'},{name:'version',type:'string'},{name:'chainId',type:'uint256'}],...typed.types}});
          return {wire,digest:ownerFlow.proofDigest(JSON.parse(wire)),nonce:typed.message.nonce};
        }
        try {
          let summary,proof,transaction,authorization;
          if(action==='approvalPreview'||action==='swapPreview'){
            const preview=await (action==='approvalPreview'?ownerFlow.prepareApproval(fields):ownerFlow.previewSwap(fields));
            ({transaction,authorization}=preview);summary={status:'transaction-preview',...(action==='approvalPreview'?{rpcExecutionEstimateWei:preview.estimateWei,limitWei:preview.limitWei,feeSource:'RPC estimate only. Review the final maximum total fee in Rabby.'}:preview.fee??{})};
          }
          if(action==='approve')({transaction,...summary}=await ownerFlow.approve(fields));
          if(action==='approvalHash')summary=await ownerFlow.recordApprovalHash(fields);
          if(action==='recoveryPreview'){
            authorization=await ownerFlow.previewProofRecovery(fields);
            summary={status:'recovery-review',limit:'One additional signature opportunity and at most one firm RFQ'};
          }
          if(action==='recoverProof')summary=await ownerFlow.grantProofRecovery(fields);
          if(action==='permit'){
            const {typed,...result}=await ownerFlow.permitProof(fields);
            summary=result;
            if(typed)proof=wireProof(typed);
          }
          if(action==='expire')summary={status:'retry-wait',retryAt:await ownerFlow.scheduleExpiry(fields)};
          if(action==='status')summary=await ownerFlow.status();
          if(action==='prepare'){
            const typed=await ownerFlow.prepareProof(fields);
            if(typed.arming)summary={status:'proof-armed',code:typed.code,digest:typed.digest};
            else{
              proof=wireProof(typed);
              summary={status:'proof-ready',issuedAtUtc:new Date(typed.message.issuedAt).toISOString()};
              if(live)authorization={gate:'G3',runId:ownerFlow.state.runId,revision:ownerFlow.state.revision,digest:proof.digest};
            }
          }
          if(action==='request')summary=await ownerFlow.request(fields);
          if(action==='swap'){
            const result=await ownerFlow.reviewSwap(fields);
            ({transaction,...summary}=result);
          }
          if(action==='swapHash')summary=await ownerFlow.recordSwapHash(fields);
          return json(200,{runId:ownerFlow.state.runId,revision:ownerFlow.state.revision,
            summary:{runId:ownerFlow.state.runId,...summary},...(proof?{proof}:{}),...(transaction?{transaction}:{}),...(authorization?{authorization}:{})});
        }catch(error){
          const allowed=['approval-event-invalid','swap-fee-review-required','proof-expired','proof-future-dated','proof-clock-disagreement','proof-stale','proof-attempt-limit','firm-request-limit','proof-recovery-ineligible',
            'terminal-authorization-required','activation-denied','proof-display-mismatch','proof-not-authorized',
            'proof-signer-invalid','proof-signature-invalid','approval-observation-unavailable','approval-observation-invalid'];
          const quoteReason=action==='request'&&((error instanceof Stop&&quoteFailureCodes.has(error.message))||
            ['rfq-outcome-unknown','rfq-outcome-unverified','quote-claim-invalid','claim-storage-failed',
              'quote-observation-failed','quote-record-failed'].includes(error?.message));
          return json(409,{error:live&&(quoteReason||allowed.includes(error?.message))?error.message:'owner-action-stopped'});
        }
      }
      if(req.url==='/handoff'){
        if(!input||Object.keys(input).sort().join(',')!=='confirmation,gate,revision'||
          typeof input.confirmation!=='string'||typeof input.gate!=='string'||!Number.isSafeInteger(input.revision))
          return json(400,{error:'invalid-request'});
        try {handoff.activate(input.gate,input.confirmation,input.revision);}
        catch {return json(409,{error:'handoff-held'});}
        return json(200,state());
      }
      if(!input||Object.keys(input).sort().join(',')!=='action,revision'||typeof input.action!=='string'||!Number.isSafeInteger(input.revision)) return json(400,{error:'invalid-request'});
      if(mode==='live-owner'||liveActions.has(input.action)) return json(423,{error:'live-locked'});
      if(mode==='live-read-only') {
        if(input.action!=='inspect'||input.revision!==0) return json(409,{error:'mode-conflict'});
        const [account,preview]=await Promise.all([adapters.snapshot(),adapters.preview()]);
        const spread=Math.max(account.machine,account.blockMs,preview.machine,preview.textile)-
          Math.min(account.machine,account.blockMs,preview.machine,preview.textile);
        if(!clocksSafe({machine:Math.max(account.machine,preview.machine),block:account.blockMs,textile:preview.textile}))
          return json(409,{error:'clock-skew'});
        return json(200,{mode,nonce:account.nonce,clockSpreadMs:spread,previewBuyAmount:preview.buyAmount,live:'locked'});
      }
      const current=state();
      if(input.revision!==current.revision||!((input.action==='review'&&current.phase==='new')||
        (input.action==='reconcile'&&current.phase==='reviewed'&&plan))) return json(409,{error:'out-of-order'});
      journal.add({phase:input.action+'-intent'});
      if(sample.variant==='crash') return json(503,{phase:'recovery-hold'});
      try {
        if(input.action==='review') {
          plan=review(sample);
          journal.add({phase:'reviewed',calldataHash:plan.calldataHash,proofHash:plan.proofHash,rateRay:plan.rateRay});
        } else journal.add({phase:'verified-fixture',...reconcile(sample,plan)});
      } catch(error) {
        journal.add({phase:'blocked',reason:error instanceof Stop?error.message:'invalid-fixture'});
      }
      return json(200,state());
    } catch {
      return json(503,{error:'operation-held'});
    }
  });
  server.requestTimeout=5000;
  server.headersTimeout=5000;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  origin='http://127.0.0.1:'+server.address().port;
  return {url:origin+'/',token,root, close:()=>new Promise(resolve=>server.close(()=>resolve()))};
}
if(process.argv[1]&&pathToFileURL(realpathSync(process.argv[1])).href===import.meta.url){
  const args=process.argv.slice(2);
  if(args[0]==='--live-owner'){
    throw Error('Use the Windows secure Alchemy launcher for live-owner mode.');
  }else{
  const handoffReview=args[0]==='--handoff-review'&&args.length<=2;
  const mode=handoffReview||args.length===1&&args[0]==='--read-only'?'live-read-only':'synthetic-fixture';
  if(mode==='synthetic-fixture'&&args.length!==0&&!(args.length===2&&args[0]==='--resume')) throw Error('Use --read-only, --handoff-review, or --resume with a state directory.');
  const server=await start({root:args[1],mode,handoffReview});
  process.stdout.write(mode+': '+server.url+'\nRedacted state: '+server.root+'\n');
  }
}

