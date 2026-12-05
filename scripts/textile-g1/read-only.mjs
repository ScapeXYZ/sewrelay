import { clockDriftMs } from './lifecycle.mjs';
import { quoteWindow } from './handoff.mjs';

export const publicNodeRpc='https://celo-rpc.publicnode.com';
export const textilePreviewUrl='https://api.textilecredit.com/v2/rfq/preview';
export const recordedPreview=Object.freeze({
  sellAmount:'1000000',buyAmount:'1440703952',feeAmount:'199',takerPays:'1000000',rateRay:'693967000376493726727835'
});
const ray=10n**27n;
const amount=(value)=> {
  if(typeof value!=='string'||!/^(0|[1-9]\d{0,77})$/.test(value)) throw Error('invalid-amount');
  return BigInt(value);
};
const near=(left,right)=>left*100n>=right*99n&&left*100n<=right*101n;
export function validatePreview(data) {
  const sell=amount(data.sellAmount), buy=amount(data.buyAmount), fee=amount(data.feeAmount), rate=amount(data.rateRay);
  if(sell!==1000000n||amount(data.takerPays)!==sell||buy===0n||fee*100n>sell-fee||
     !near(rate*buy,sell*ray)||buy*100n<sell*1440n*75n||buy*100n>sell*1440n*125n) throw Error('preview-rate-inconsistent');
  return {sellAmount:data.sellAmount,buyAmount:data.buyAmount};
}
const chain=42220n;
const wallet='0xfb156464412d4FB0b87802c9cfDb5833dd7C648d';
const sellToken='0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e';
const buyToken='0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f';
const reactor='0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3';
const controller='0x356f4FBe18893997D2F893AE8860eD6060b4521d';
const lc=(s)=>typeof s==='string'?s.toLowerCase():'';
const quantity=(s)=> {
  if(typeof s!=='string'||!/^0x(?:0|[1-9a-f][0-9a-f]*)$/i.test(s)) throw Error('rpc-quantity');
  return BigInt(s);
};
const hexData=(s,bytes)=>typeof s==='string'&&/^0x(?:[a-f0-9]{2})*$/i.test(s)&&(bytes===undefined||s.length===2+bytes*2);
const operatorFields=['operatorFeeScalar','operatorFeeConstant'];
const operatorFieldsOmitted=receipt=>operatorFields.every(field=>!Object.hasOwn(receipt,field));

function zeroJovianOperatorInput(block,canonical) {
  const attributes=block?.transactions?.[0];
  const input=lc(attributes?.input);
  if(!canonical||lc(block?.hash)!==lc(canonical.hash)||block.number!==canonical.number||
    attributes?.type!=='0x7e'||attributes.transactionIndex!=='0x0'||
    lc(attributes.blockHash)!==lc(canonical.hash)||attributes.blockNumber!==canonical.number||
    lc(attributes.from)!=='0xdeaddeaddeaddeaddeaddeaddeaddeaddead0001'||
    lc(attributes.to)!=='0x4200000000000000000000000000000000000015'||
    !hexData(input,178)||!input.startsWith('0x3db6be2b'))return null;
  // Jovian L1 attributes encode the scalar at bytes 164–167 and constant at 168–175.
  return /^0{24}$/.test(input.slice(330,354))?input:null;
}

export function assessRecordedFee(transaction,receipt,{canonicalZeroOperatorFee=false}={}) {
  if(transaction.type!=='0x2'||receipt.type!=='0x2'||(transaction.feeCurrency!==null&&transaction.feeCurrency!==undefined)||
    typeof receipt.l1Fee!=='string')return {status:'unverified'};
  const used=quantity(receipt.gasUsed),price=quantity(receipt.effectiveGasPrice),l1=quantity(receipt.l1Fee);
  if(used===0n||used>quantity(transaction.gas)||price>quantity(transaction.maxFeePerGas)) throw Error('receipt-fee-binding');
  if(operatorFieldsOmitted(receipt)){
    if(transaction.chainId!=='0xa4ec'||!canonicalZeroOperatorFee||l1!==0n)return {status:'unverified'};
    return {status:'observed',wei:used*price};
  }
  // A nonzero scalar needs the active fork formula. Refuse to infer it from a receipt.
  if(operatorFields.some(field=>typeof receipt[field]!=='string')||quantity(receipt.operatorFeeScalar)!==0n)
    return {status:'unverified'};
  return {status:'observed',wei:used*price+l1+quantity(receipt.operatorFeeConstant)};
}

export function reservationExpiry(latestOrderDeadline,observedAt) {
  const deadline=typeof latestOrderDeadline==='string'?Date.parse(latestOrderDeadline):NaN;
  if(!Number.isSafeInteger(observedAt)||!Number.isSafeInteger(deadline)||
    new Date(deadline).toISOString()!==latestOrderDeadline) throw Error('invalid-reservation-deadline');
  return {pastDeadline:observedAt>deadline,clearanceVerified:false};
}

export function decodeRecordedSwap(observation,expected,{viem,tags}) {
  const {transaction:tx,receipt:r}=observation;
  if(observation.kind!=='live-read-only'||observation.status!=='observed'||r.status!=='0x1'||
    !hexData(expected.hash,32)||lc(tx.hash)!==lc(expected.hash)||lc(r.transactionHash)!==lc(expected.hash)||
    quantity(tx.chainId)!==chain||lc(tx.from)!==lc(wallet)||lc(tx.to)!==lc(reactor)||
    quantity(tx.nonce)!==quantity(expected.nonce)||quantity(tx.value)!==0n||
    (!expected.calldataHash&&!hexData(expected.untaggedData))||!Array.isArray(r.logs)) throw Error('receipt-binding');
  const suffix=tags.toDataSuffix('celo_a320d50f98ec');
  const parsed=tags.fromDataSuffix(tx.input);
  const bytesBound=expected.calldataHash?hexData(tx.input)&&viem.keccak256(tx.input)===expected.calldataHash&&
    lc(tx.input).endsWith(lc(suffix).slice(2))&&!lc(tx.input).slice(0,-(suffix.length-2)).includes(lc(tags.ERC_8021_MARKER).slice(2)):
    !lc(expected.untaggedData).includes(lc(tags.ERC_8021_MARKER).slice(2))&&lc(tx.input)===lc(expected.untaggedData+suffix.slice(2));
  if(!bytesBound||
    parsed?.schemaId!==0||parsed.codes.length!==1||parsed.codes[0]!=='celo_a320d50f98ec') throw Error('attribution-mismatch');
  const event=viem.parseAbiItem('event Transfer(address indexed from,address indexed to,uint256 value)');
  const selector=viem.toEventSelector(event);
  const indices=new Set();
  let debit=0n,credit=0n;
  for(const log of r.logs) {
    const token=lc(log.address);
    if(![lc(sellToken),lc(buyToken)].includes(token)||lc(log.topics?.[0])!==lc(selector)) continue;
    if(log.removed!==false||lc(log.transactionHash)!==lc(expected.hash)||lc(log.blockHash)!==lc(r.blockHash)||
      quantity(log.blockNumber)!==quantity(r.blockNumber)||indices.has(quantity(log.logIndex))||
      log.topics.length!==3||!hexData(log.data,32)) throw Error('receipt-log-binding');
    indices.add(quantity(log.logIndex));
    const {args}=viem.decodeEventLog({abi:[event],data:log.data,topics:log.topics,strict:true});
    if(token===lc(sellToken)&&lc(args.to)===lc(wallet)||token===lc(buyToken)&&lc(args.from)===lc(wallet)) throw Error('receipt-transfer-direction');
    if(token===lc(sellToken)&&lc(args.from)===lc(wallet)) debit+=args.value;
    if(token===lc(buyToken)&&lc(args.to)===lc(wallet)) credit+=args.value;
  }
  if(debit===0n||credit===0n||debit!==amount(expected.sellAmount)||credit!==amount(expected.buyAmount)) throw Error('receipt-transfer-amount');
  return {status:'observed',debit,credit,fee:assessRecordedFee(tx,r)};
}

async function boundedJson(response) {
  if(!response.ok||!response.body) throw Error('upstream-unavailable');
  let size=0; const parts=[];
  for await(const chunk of response.body){
    size+=chunk.length;
    if(size>262144) throw Error('upstream-oversize');
    parts.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw Error('upstream-format');}
}
export function readOnlyAdapters({viem,tags,transport=fetch,now=Date.now,secondaryRpc='https://forno.celo.org'}) {
  const rpcUrls=[publicNodeRpc,secondaryRpc];
  let id=0;
  const {encodeFunctionData,decodeFunctionResult,parseAbi}=viem;
  const abi=parseAbi(['function balanceOf(address owner) view returns (uint256)',
    'function allowance(address owner,address spender) view returns (uint256)',
    'function decimals() view returns (uint8)','function feeController() view returns (address)',
    'function FEE_BPS() view returns (uint256)','function feeRecipient() view returns (address)']);
  async function callRpc(method,params=[],rpcUrl=rpcUrls[0]) {
    const requestId=++id;
    const response=await transport(rpcUrl,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:requestId,method,params}),signal:AbortSignal.timeout(8000)});
    const json=await boundedJson(response);
    if(json.jsonrpc!=='2.0'||json.id!==requestId||json.error||!Object.hasOwn(json,'result')) throw Error('rpc-rejected');
    return json.result;
  }
  async function read(to,functionName,args,at,rpcUrl) {
    const data=encodeFunctionData({abi,functionName,args});
    const result=await callRpc('eth_call',[{to,data},at],rpcUrl);
    if(!hexData(result,32))throw Error('rpc-contract-result');
    return decodeFunctionResult({abi,functionName,data:result});
  }
  async function snapshot({onHeads}={}) {
    const measurements=await Promise.all(rpcUrls.map(async url=>{
      const start=performance.now();
      const head=await callRpc('eth_getBlockByNumber',['latest',false],url);
      return {head,durationMs:Math.round(performance.now()-start)};
    }));
    const heads=measurements.map(({head})=>head);
    const heights=heads.map(head=>quantity(head?.number));
    onHeads?.(heads.map((head,index)=>({
      host:new URL(rpcUrls[index]).hostname,
      height:String(heights[index]),
      hash:hexData(head.hash,32)?head.hash:null,
      timestampMs:typeof head.timestamp==='string'&&/^0x[0-9a-f]{1,10}$/i.test(head.timestamp)?Number(BigInt(head.timestamp))*1000:null,
      durationMs:measurements[index].durationMs,
    })));
    const low=heights[0]<heights[1]?heights[0]:heights[1];
    if(heights.some(height=>height-low>1n))throw Error('rpc-head-disagreement');
    const at='0x'+low.toString(16);
    const views=await Promise.all(rpcUrls.map(async(url,index)=>{
      const rpc=(method,params)=>callRpc(method,params,url);
      const contract=(to,name,args=[])=>read(to,name,args,at,url);
      const head=heads[index];
      const block=await rpc('eth_getBlockByNumber',[at,false]);
      if(!hexData(head.hash,32)||!hexData(block?.hash,32)||block.number!==at||
        (head.number===at&&head.hash!==block.hash))throw Error('rpc-block');
      const [cid,confirmed,pending,celo,token,allowance,code,sellDecimals,buyDecimals,feeController,feeBps,feeRecipient]=await Promise.all([
        rpc('eth_chainId'),rpc('eth_getTransactionCount',[wallet,'latest']),rpc('eth_getTransactionCount',[wallet,'pending']),
        rpc('eth_getBalance',[wallet,at]),contract(sellToken,'balanceOf',[wallet]),contract(sellToken,'allowance',[wallet,reactor]),
        rpc('eth_getCode',[wallet,at]),contract(sellToken,'decimals'),contract(buyToken,'decimals'),contract(reactor,'feeController'),
        contract(controller,'FEE_BPS'),contract(controller,'feeRecipient')
      ]);
      const reread=await rpc('eth_getBlockByNumber',[at,false]);
      const nonce=quantity(confirmed),pendingNonce=quantity(pending);
      if(quantity(cid)!==chain||nonce!==pendingNonce||nonce>BigInt(Number.MAX_SAFE_INTEGER)||code!=='0x'||
        sellDecimals!==6||buyDecimals!==6||lc(feeController)!==lc(controller)||feeBps!==2n||
        lc(feeRecipient)===lc(viem.zeroAddress)||reread?.hash!==block.hash||reread.timestamp!==block.timestamp)throw Error('chain-binding');
      return {blockHash:block.hash,blockMs:Number(quantity(block.timestamp)*1000n),
        nonce:Number(nonce),pendingNonce:Number(pendingNonce),celo:quantity(celo),token,allowance,feeRecipient:lc(feeRecipient)};
    }));
    const [view,crossCheck]=views;
    if(Object.keys(view).some(key=>view[key]!==crossCheck[key]))throw Error('rpc-state-disagreement');
    const machine=now();
    if(![machine,view.blockMs].every(Number.isSafeInteger)||Math.abs(machine-view.blockMs)>clockDriftMs)throw Error('clock-skew');
    return {kind:'live-read-only',chainId:Number(chain),wallet,sellToken,reactor,at,machine,...view};
  }
  async function preview() {
    const begin=now();
    const response=await transport(textilePreviewUrl,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},
      body:JSON.stringify({chainId:Number(chain),sellToken,buyToken,sellAmount:'1000000'}),signal:AbortSignal.timeout(5000)});
    const {data}=await boundedJson(response);
    if(data?.status!=='preview')throw Error('preview-unavailable');
    const machine=now(), textile=Date.parse(response.headers.get('date')??'');
    if(!Number.isSafeInteger(textile)||!Number.isSafeInteger(machine)||machine<begin||
      Math.max(machine,textile)-Math.min(begin,textile)>clockDriftMs)throw Error('clock-skew');
    return {kind:'live-read-only',...validatePreview(data),feeAmount:data.feeAmount,takerPays:data.takerPays,rateRay:data.rateRay,machine,textile,source:'http-date'};
  }
  async function estimateApproval(transaction,state) {
    const call={from:transaction.from,to:transaction.to,value:transaction.value,data:transaction.data};
    const estimates=await Promise.all(rpcUrls.map(async url=>{
      const [gas,price]=await Promise.all([
        callRpc('eth_estimateGas',[call,state.at],url),callRpc('eth_gasPrice',[],url)
      ]);
      const units=quantity(gas),perUnit=quantity(price);
      if(units<=0n||perUnit<=0n)throw Error('approval-estimate-invalid');
      return units*perUnit;
    }));
    return estimates.reduce((highest,estimate)=>estimate>highest?estimate:highest);
  }
  async function simulateSwap({transaction,calldataHash,gross,expiresAt,previewClock,prepareFee=false}) {
    const state=await snapshot();
    quoteWindow(expiresAt,{machine:state.machine,block:state.blockMs,textile:previewClock},now());
    if(typeof gross!=='bigint'||gross<=0n||gross>1000000n||state.allowance!==1000000n||state.token<gross||state.celo<900000000000000000n||
      transaction.chainId!==Number(chain)||lc(transaction.from)!==lc(wallet)||lc(transaction.to)!==lc(reactor)||
      transaction.nonce!==state.nonce||transaction.value!=='0x0'||!hexData(transaction.data))throw Error('simulation-precondition');
    const computedHash=viem.keccak256(transaction.data);
    if(computedHash!==calldataHash)throw Error('simulation-calldata-mismatch');
    const suffix=tags.toDataSuffix('celo_a320d50f98ec').slice(2).toLowerCase();
    const data=lc(transaction.data);
    if(!data.endsWith(suffix)||data.slice(0,-suffix.length).includes(lc(tags.ERC_8021_MARKER).slice(2)))
      throw Error('attribution-mismatch');
    const call={from:wallet,to:reactor,value:'0x0',data:transaction.data};
    const simulated=await callRpc('eth_call',[call,state.at]);
    if(simulated!=='0x')throw Error('swap-return');
    const gas=quantity(await callRpc('eth_estimateGas',[call,state.at]));
    const price=quantity(await callRpc('eth_gasPrice'));
    if(gas<=0n||price<=0n||gas*price>250000000000000000n)throw Error('gas-ceiling');
    const priority=prepareFee?quantity(await callRpc('eth_maxPriorityFeePerGas')):null;
    if(prepareFee&&!(priority>0n&&priority<price))throw Error('gas-ceiling');
    // Execution estimate only. Future prompts remain subject to the owner's final Rabby review.
    return {kind:'live-read-only',gas,price,nonce:state.nonce,blockHash:state.blockHash,
      executionEstimateWei:gas*price,priority,allInVerified:false,calldataHash:computedHash};
  }
  async function recordedTransaction(hash,rpcUrl=rpcUrls[0]) {
    const rpc=(method,params)=>callRpc(method,params,rpcUrl);
    if(!hexData(hash,32))throw Error('invalid-transaction-hash');
    if(quantity(await rpc('eth_chainId'))!==chain)throw Error('chain-binding');
    const [transaction,receipt]=await Promise.all([
      rpc('eth_getTransactionByHash',[hash]),rpc('eth_getTransactionReceipt',[hash])
    ]);
    if(!transaction||!receipt)return {kind:'live-read-only',status:'unresolved'};
    if(lc(transaction.hash)!==lc(hash)||lc(receipt.transactionHash)!==lc(hash)||
      !hexData(receipt.blockHash,32)||lc(transaction.blockHash)!==lc(receipt.blockHash)||
      quantity(transaction.blockNumber)!==quantity(receipt.blockNumber)) throw Error('receipt-binding');
    const block=await rpc('eth_getBlockByNumber',[receipt.blockNumber,false]);
    if(!block||!hexData(block.hash,32)||lc(block.hash)!==lc(receipt.blockHash)||
      quantity(block.number)!==quantity(receipt.blockNumber)) return {kind:'live-read-only',status:'unresolved'};
    return {kind:'live-read-only',status:'observed',transaction,receipt,canonicalBlock:{hash:block.hash,number:block.number}};
  }
  async function crossRecordedTransaction(hash,{corroborateOperatorFees=false}={}) {
    const [primary,secondary]=await Promise.all(rpcUrls.map(url=>recordedTransaction(hash,url)));
    if(primary.status!=='observed'||secondary.status!=='observed')return {kind:'live-read-only',status:'unresolved'};
    const fields=['hash','chainId','from','to','nonce','value','input','gas','maxFeePerGas','type','feeCurrency','blockHash','blockNumber'];
    const receiptFields=['status','blockHash','blockNumber','transactionHash','gasUsed','effectiveGasPrice','type','l1Fee','operatorFeeScalar','operatorFeeConstant'];
    const logFields=['address','topics','data','removed','transactionHash','blockHash','blockNumber','logIndex'];
    const same=(a,b,keys)=>keys.every(key=>JSON.stringify(a?.[key]??null)===JSON.stringify(b?.[key]??null));
    if(!same(primary.transaction,secondary.transaction,fields)||!same(primary.receipt,secondary.receipt,receiptFields)||
      !Array.isArray(primary.receipt.logs)||primary.receipt.logs.length!==secondary.receipt.logs?.length||
      primary.receipt.logs.some((log,index)=>!same(log,secondary.receipt.logs[index],logFields)))throw Error('rpc-receipt-disagreement');
    if(!corroborateOperatorFees||primary.transaction.chainId!=='0xa4ec'||primary.transaction.type!=='0x2'||
      ![primary,secondary].every(observation=>operatorFieldsOmitted(observation.receipt)))return primary;
    try{
      const canonical=primary.canonicalBlock;
      const blocks=await Promise.all(rpcUrls.map(url=>callRpc('eth_getBlockByNumber',[canonical.number,true],url)));
      const inputs=blocks.map(block=>zeroJovianOperatorInput(block,canonical));
      return {...primary,canonicalZeroOperatorFee:inputs[0]!==null&&inputs[0]===inputs[1]};
    }catch{return primary;}
  }
  function verifyRecordedSwap(observation,expected) {
    return decodeRecordedSwap(observation,expected,{viem,tags});
  }
  async function textileStatus(rfqId,claimVault) {
    if(typeof rfqId!=='string'||!/^rfq_[A-Za-z0-9_-]{1,256}$/.test(rfqId))throw Error('invalid-rfq-id');
    const claim=claimVault.get(rfqId);
    if(typeof claim!=='string'||!/^rfqc_[A-Za-z0-9_-]{1,512}$/.test(claim))throw Error('invalid-claim-token');
    try {
      const response=await transport('https://api.textilecredit.com/v2/rfq/'+encodeURIComponent(rfqId),{
        method:'GET',redirect:'error',headers:{'X-Rfq-Claim':claim},signal:AbortSignal.timeout(5000)
      });
      const {data}=await boundedJson(response);
      if(data?.rfqId!==rfqId||!['soliciting','quoted','no_quote','submitted','filled','failed','expired'].includes(data.status))throw Error();
      if(data.status!=='filled')return {status:data.status};
      if(data.chainId!==Number(chain)||lc(data.taker)!==lc(wallet)||lc(data.sellToken)!==lc(sellToken)||
        lc(data.buyToken)!==lc(buyToken)||!hexData(data.txHash,32))throw Error();
      const sellAmount=amount(data.sellAmount),buyAmount=amount(data.buyAmount),feeAmount=amount(data.feeAmount);
      if(sellAmount===0n||sellAmount>1000000n||buyAmount===0n||feeAmount*100n>sellAmount) throw Error();
      return {status:'filled',txHash:data.txHash,sellAmount,buyAmount,feeAmount};
    } catch {throw Error('textile-status-unverified');}
  }
  async function reconcileClaimRetention(rfqId,vault) {
    const result=await textileStatus(rfqId,vault);
    if(['filled','failed','expired','no_quote'].includes(result.status))vault.expire(rfqId,result.status,now());
    return result;
  }
  function reconcileRecordedSwap(observation,expected,venue) {
    const decoded=decodeRecordedSwap(observation,expected,{viem,tags});
    if(venue?.status!=='filled'||lc(venue.txHash)!==lc(expected.hash)||venue.sellAmount!==decoded.debit||
      venue.buyAmount!==decoded.credit||venue.feeAmount!==amount(expected.feeAmount)) throw Error('textile-status-mismatch');
    return decoded;
  }
  return Object.freeze({preview,snapshot,estimateApproval,simulateSwap,recordedTransaction,crossRecordedTransaction,verifyRecordedSwap,textileStatus,reconcileClaimRetention,reconcileRecordedSwap});
}

