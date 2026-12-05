import { randomBytes } from 'node:crypto';
import { openHandoff, ownerProofFresh, quoteWindow } from './handoff.mjs';
import { assessRecordedFee } from './read-only.mjs';
import { clocksSafe, reviewPromptFee } from './lifecycle.mjs';

const endpoint='https://api.textilecredit.com/v2/rfq/request';
const hash=value=>typeof value==='string'&&/^0x[0-9a-f]{64}$/i.test(value);
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
const check=(ok,reason)=>{if(!ok)throw Error(reason);};

export function offlineKeylessG3({root,chainObservation,recoverSigner,transport,storeClaim,
  s1=false,offerTerminal,route,proofs,approvalData,quotePlan,digestCalldata,digestProof,simulateSwap,exposeSwap=false,loadClaim,reconcileStatus,reconcileSwap,readSnapshot,readRecorded,estimateApproval,verifySwapReceipt,authorizeTerminal,transactionDigest,verificationNow=Date.now}) {
  check([chainObservation,recoverSigner,transport,storeClaim].every(adapter=>typeof adapter==='function'),'offline-adapter-required');
  const liveOwner=typeof authorizeTerminal==='function';
  const journal=openHandoff(root,{offline:true,liveOwner,s1});
  let challenge=null;
  let armed=null;
  let preparedSwap=null;
  let plan=null;
  let busy=false;

  async function exclusive(operation) {
    check(!busy,'operation-in-progress');
    busy=true;
    try{return await operation();}
    finally{busy=false;}
  }
  function authorized(gate,{confirmation,revision}) {
    check(confirmation==='REVIEW '+gate+' '+journal.state.runId&&revision===journal.state.revision,'activation-denied');
  }
  async function observe(hash,nonce) {
    let observation;
    try{observation=await chainObservation(hash);}
    catch(error){throw Error(s1&&error?.message==='clock-skew'?'proof-clock-disagreement':'approval-observation-unavailable');}
    const {receipt:observed,snapshot,clock,preview}=observation??{};
    const {transaction:tx,receipt,canonicalBlock}=observed??{};
    if(s1)check(clock&&clocksSafe(clock),'proof-clock-disagreement');
    const expected=Number.isSafeInteger(nonce)&&nonce>=0&&nonce<Number.MAX_SAFE_INTEGER?approvalData(nonce):null;
    check(expected&&(liveOwner?observed?.kind==='live-read-only':observed?.mode==='synthetic')&&observed.status==='observed'&&receipt?.status==='0x1'&&
      same(tx?.hash,hash)&&same(receipt.transactionHash,hash)&&
      /^0x[0-9a-f]+$/i.test(tx.blockNumber)&&tx.blockNumber===receipt.blockNumber&&
      same(tx.blockHash,receipt.blockHash)&&/^0x[0-9a-f]{64}$/i.test(receipt.blockHash)&&
      canonicalBlock?.number===receipt.blockNumber&&same(canonicalBlock.hash,receipt.blockHash)&&
      same(tx.from,expected.from)&&same(tx.to,expected.to)&&tx.chainId==='0xa4ec'&&tx.type==='0x2'&&
      tx.nonce==='0x'+nonce.toString(16)&&tx.value===expected.value&&same(tx.input,expected.data)&&
      snapshot?.chainId===route.chainId&&same(snapshot.wallet,route.taker)&&
      same(snapshot.sellToken,route.sellToken)&&same(snapshot.reactor,expected.reactor)&&
      snapshot.nonce===nonce+1&&snapshot.allowance===1000000n&&snapshot.token>=1000000n&&
      /^0x[0-9a-f]+$/i.test(snapshot.at)&&BigInt(snapshot.at)>=BigInt(receipt.blockNumber)&&
      /^0x[0-9a-f]{64}$/i.test(snapshot.blockHash)&&
      (snapshot.at!==receipt.blockNumber||same(snapshot.blockHash,receipt.blockHash))&&clock&&clocksSafe(clock),
      'approval-observation-invalid');
    if(s1){
      const topic=address=>'0x'+address.toLowerCase().slice(2).padStart(64,'0');
      const approvalEvent='0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925';
      check(Array.isArray(receipt.logs)&&receipt.logs.filter(log=>same(log.address,expected.to)&&log.removed===false&&
        same(log.transactionHash,hash)&&same(log.blockHash,receipt.blockHash)&&log.blockNumber===receipt.blockNumber&&
        Array.isArray(log.topics)&&log.topics.length===3&&same(log.topics[0],approvalEvent)&&same(log.topics[1],topic(expected.from))&&
        same(log.topics[2],topic(expected.reactor))&&log.data==='0x'+'f4240'.padStart(64,'0')).length===1,'approval-event-invalid');
    }
    return {clock,preview,nonce:snapshot.nonce,celo:snapshot.celo};
  }
  function g3Eligible() {
    const state=journal.state;
    check(!state.g4Completion,'g4-terminal');
    check(state.firmRequests<(state.proofRecovery?1:3),'firm-request-limit');
    check(state.approvalHash&&state.done.includes('G2'),'approval-required');
    check(!state.pending&&!state.done.includes('G3')&&!state.failed&&!state.paymentSkipped,'gate-order');
    return state;
  }
  function signingSlot(state) {
    check(state.proofPrompts+state.signatureAttempts<(s1?2:state.proofRecovery?4:3),'proof-attempt-limit');
  }
  function recoveryBinding(input) {
    authorized('G3-RECOVERY',input);
    const state=g3Eligible();
    check(liveOwner&&state.proofPrompts===3&&state.signatureAttempts===0&&state.firmRequests===0&&!state.proofRecovery,
      'proof-recovery-ineligible');
    const digest=transactionDigest({purpose:'One additional signature opportunity and one firm RFQ',
      runId:state.runId,revision:state.revision,approvalHash:state.approvalHash,wallet:route.taker,chainId:route.chainId});
    return terminal('G3-RECOVERY',digest);
  }
  const caps={G2:50000000000000000n,G4:250000000000000000n};
  const wireTx=tx=>({from:tx.from,to:tx.to,data:tx.data,value:tx.value,nonce:'0x'+tx.nonce.toString(16),chainId:'0xa4ec'});
  function terminal(gate,digest) {
    return {gate,runId:journal.state.runId,revision:journal.state.revision,digest};
  }
  function consume(gate,digest) {
    authorizeTerminal(terminal(gate,digest));
  }
  function approvalCandidate(snapshot) {
    check(snapshot?.kind==='live-read-only'&&snapshot.chainId===42220&&same(snapshot.wallet,route.taker)&&
      same(snapshot.sellToken,route.sellToken)&&snapshot.allowance===0n&&snapshot.token>=1000000n&&
      snapshot.celo>=900000000000000000n&&snapshot.nonce===snapshot.pendingNonce,'approval-precondition');
    const raw=approvalData(snapshot.nonce);
    check(same(snapshot.reactor,raw.reactor),'approval-precondition');
    return wireTx(raw);
  }
  async function screenedApproval() {
    const snapshot=await readSnapshot();
    const transaction=approvalCandidate(snapshot);
    const estimate=await estimateApproval(transaction,snapshot);
    check(typeof estimate==='bigint'&&estimate>0n&&estimate<=caps.G2,'approval-estimate-ceiling');
    return {transaction,estimateWei:String(estimate),limitWei:String(caps.G2)};
  }
  function feeObservation(state,observation) {
    const tx=observation.transaction;
    check(tx?.hash===state.txHash&&tx.type==='0x2'&&(tx.feeCurrency===null||tx.feeCurrency===undefined)&&
      /^0x[0-9a-f]{1,64}$/.test(tx.gas)&&/^0x[0-9a-f]{1,64}$/.test(tx.maxFeePerGas)&&
      BigInt(tx.gas)>0n&&BigInt(tx.maxFeePerGas)>0n,'fee-observation-invalid');
    const limit=BigInt(state.intentBinding.limitWei);
    const reconcileFee=s1&&state.pending==='G4';
    const actual=reconcileFee?assessRecordedFee(tx,observation.receipt,observation):null;
    const actualFeeWei=actual?.status==='observed'?String(actual.wei):undefined;
    const deviation=BigInt(tx.gas)*BigInt(tx.maxFeePerGas)>limit||
      (reconcileFee&&(tx.gas!==state.intentBinding.gas||tx.maxFeePerGas!==state.intentBinding.maxFeePerGas||
        (actualFeeWei!==undefined&&actual.wei>200000000000000000n)));
    const event={gate:state.pending,hash:state.txHash,gas:tx.gas,maxFeePerGas:tx.maxFeePerGas,deviation,
      ...(actualFeeWei!==undefined?{actualFeeWei}:{})};
    const earlier=state.feeObservation[state.pending];
    if(!earlier)journal.recordFee(event);
    else {
      check(earlier.gas===tx.gas&&earlier.maxFeePerGas===tx.maxFeePerGas&&
        (earlier.actualFeeWei===undefined||earlier.actualFeeWei===actualFeeWei),'fee-observation-invalid');
      if(reconcileFee&&earlier.actualFeeWei===undefined&&actualFeeWei!==undefined)
        journal.reconcileSwapFee({hash:state.txHash,actualFeeWei,deviation});
    }
    return {...event,limitWei:String(limit)};
  }
  function completedStatus(state) {
    const completion=state.g4Completion;
    const status=completion.textileStatus==='filled'?'swap-and-textile-verified':
      completion.textileStatus==='not read'?'receipt-verified-textile-review-required':'receipt-verified-textile-pending';
    return {status,completion,fee:state.feeObservation.G4};
  }
  async function liveStatus(state) {
    const observation=await readRecorded(state.txHash,{corroborateOperatorFees:state.pending==='G2'||s1});
    if(observation?.status!=='observed')return {status:'receipt-unresolved'};
    const fee=feeObservation(state,observation);
    if(s1&&state.pending==='G4'&&fee.actualFeeWei===undefined&&!fee.deviation)return {status:'actual-fee-unverified-hold',fee};
    const {receipt,transaction:tx}=observation;
    const binding=state.intentBinding;
    if(fee.deviation)return {status:'fee-deviation-hold',fee};
    if(!same(tx.from,route.taker)||tx.chainId!=='0xa4ec'||tx.nonce!=='0x'+binding.nonce.toString(16)||
      tx.value!=='0x0'||digestCalldata(tx.input)!==binding.calldataHash)return {status:'transaction-mismatch-hold',fee};
    if(receipt.status!=='0x1')return {status:'receipt-failed-hold',fee};
    if(state.pending==='G2'){
      const actual=assessRecordedFee(tx,receipt,observation);
      if(actual.status!=='observed')return {status:'actual-fee-unverified-hold',fee};
      fee.actualFeeWei=String(actual.wei);
      if(actual.wei>caps.G2)return {status:'fee-deviation-hold',fee};
      const {nonce}=binding;
      await observe(state.txHash,nonce);
      journal.reconcile('G2',{verified:true,hash:state.txHash,outcome:'confirmed',allowance:'1000000',approvalNonce:nonce});
      return {status:'approval-confirmed',fee};
    }
    const {sell,buy,fee:venueFee}=state.quote.amounts;
    const expected={hash:state.txHash,nonce:tx.nonce,calldataHash:binding.calldataHash,sellAmount:sell,buyAmount:buy,feeAmount:venueFee};
    let verified;
    try{verified=await verifySwapReceipt(observation,expected);}
    catch{return {status:'receipt-transfer-mismatch-hold',fee};}
    let venue;
    try{
      const claim=await loadClaim?.(state.runId,state.firmRequests);
      if(claim)venue=await reconcileStatus(claim,{retain:true});
    }catch{/* The verified receipt can complete with Textile status not read. */}
    if(venue?.status==='filled')check(same(venue.txHash,state.txHash)&&venue.sellAmount===BigInt(sell)&&
      venue.buyAmount===BigInt(buy)&&venue.feeAmount===BigInt(venueFee),'textile-settlement-mismatch');
    journal.completeG4({runId:state.runId,hash:state.txHash,blockNumber:receipt.blockNumber,
      sellAmount:String(verified.debit),buyAmount:String(verified.credit),gas:fee.gas,maxFeePerGas:fee.maxFeePerGas,
      attributionCode:'celo_a320d50f98ec',textileStatus:venue?.status??'not read',verifiedAt:new Date(verificationNow()).toISOString()});
    return completedStatus(journal.state);
  }
  function proofTime(challenge,clock) {
    const machine=verificationNow();
    check(clocksSafe({...clock,machine}),'proof-clock-disagreement');
    const age=machine-challenge.issuedAt;
    check(Number.isSafeInteger(age)&&age>=0,'proof-future-dated');
    check(age<=50000,'proof-expired');
    return machine;
  }
  return Object.freeze({
    s1,
    importApproval(source){
      return exclusive(async()=>{
        check(s1&&source?.done.includes('G2')&&!source.pending&&!source.failed&&source.firmRequests===0&&hash(source.approvalHash),'approval-reference-invalid');
        const state=journal.state;
        if(state.revision!==0){
          check(state.sourceRunId===source.runId&&state.approvalHash===source.approvalHash&&
            state.approvalNonce===source.approvalNonce,'approval-reference-invalid');
          return;
        }
        await observe(source.approvalHash,source.approvalNonce);
        journal.recordApprovalReference(source.runId,source.approvalHash,source.approvalNonce);
      });
    },
    prepareApproval(input){
      return exclusive(async()=>{
        authorized('G2',input);
        check(liveOwner&&!journal.state.pending&&!journal.state.done.length,'approval-unavailable');
        const estimate=await screenedApproval();
        return {...estimate,authorization:terminal('G2',transactionDigest(estimate.transaction))};
      });
    },
    approve(input){
      return exclusive(async()=>{
        authorized('G2',input);
        check(liveOwner&&!journal.state.pending&&!journal.state.done.length,'approval-unavailable');
        check(input.ownerFeeReview===true,'approval-fee-review-required');
        const {transaction}=await screenedApproval();
        const digest=transactionDigest(transaction);
        check(input.digest===digest,'transaction-binding');
        consume('G2',digest);
        journal.activate('G2',input.confirmation,input.revision,{binding:{nonce:Number(transaction.nonce),
          calldataHash:digestCalldata(transaction.data),limitWei:String(caps.G2)}});
        return {status:'approval-intent-recorded',transaction};
      });
    },
    previewProofRecovery(input){
      return exclusive(()=>recoveryBinding(input));
    },
    grantProofRecovery(input){
      return exclusive(()=>{
        const authorization=recoveryBinding(input);
        check(input.digest===authorization.digest,'proof-display-mismatch');
        consume('G3-RECOVERY',authorization.digest);
        journal.recordProofRecovery(authorization.digest);
        challenge=null;
        return {status:'one-proof-recovery-authorized'};
      });
    },
    permitProof(input){
      return exclusive(async()=>{
        authorized('G3',input);
        if(s1){
          const state=g3Eligible();
          signingSlot(state);
          check(armed?.digest===input.digest&&armed?.revision===state.revision,'proof-display-mismatch');
          consume('G3-SHORT',input.digest);
          armed=null;
          const {clock,celo}=await observe(state.approvalHash,state.approvalNonce);
          check(celo>=900000000000000000n,'approval-precondition');
          const mintTime=verificationNow();
          check(Math.max(mintTime,clock.block,clock.textile)-Math.min(mintTime,clock.block,clock.textile)<=5000,
            'proof-clock-disagreement');
          const typed=proofs(mintTime);
          journal.recordSignatureAttempt(digestProof(typed));
          challenge={typed,runId:state.runId,revision:journal.state.revision,permitted:true};
          return {status:'proof-permitted',typed};
        }
        check(liveOwner&&challenge&&challenge.revision===journal.state.revision&&!challenge.permitted&&
          digestProof(challenge.typed)===input.digest,'proof-display-mismatch');
        const state=g3Eligible();
        signingSlot(state);
        const {clock}=await observe(state.approvalHash,state.approvalNonce);
        check(ownerProofFresh(challenge.typed.message,clock),'proof-stale');
        consume('G3',input.digest);
        journal.recordSignatureAttempt(input.digest);
        challenge.revision=journal.state.revision;
        challenge.permitted=true;
        return {status:'proof-permitted'};
      });
    },
    previewSwap(input) {
      return exclusive(async()=>{
        authorized('G4',input);
        check(liveOwner&&plan&&journal.state.done.includes('G3')&&!journal.state.pending&&!journal.state.g4Completion,'swap-review-unavailable');
        let transaction=wireTx(plan.unsigned);
        let fee;
        if(s1){
          const state=journal.state;
          const {clock}=await observe(state.approvalHash,state.approvalNonce);
          const estimate=await simulateSwap({transaction:plan.unsigned,calldataHash:plan.calldataHash,gross:plan.gross,
            expiresAt:state.quote.expiresAt,previewClock:clock.textile,prepareFee:true});
          check(estimate.calldataHash===plan.calldataHash&&estimate.nonce===plan.unsigned.nonce&&
            estimate.gas*estimate.price<=caps.G4,'gas-ceiling');
          const hex=value=>'0x'+value.toString(16);
          transaction={...transaction,type:'0x2',gas:hex(estimate.gas),maxFeePerGas:hex(estimate.price),maxPriorityFeePerGas:hex(estimate.priority)};
          fee={gasLimit:String(estimate.gas),maxFeePerGas:String(estimate.price),
            worstCaseWei:String(estimate.gas*estimate.price),preparedLimitWei:String(caps.G4),rabbyLimitWei:'200000000000000000'};
          preparedSwap=transaction;
        }
        return {transaction,fee,authorization:terminal('G4',transactionDigest(transaction))};
      });
    },
    get state(){return journal.state;},
    recordApproval(input) {
      return exclusive(async()=>{
        authorized('G2',input);
        check(!liveOwner,'fixture-approval-only');
        check(hash(input.hash),'approval-hash-invalid');
        await observe(input.hash,input.expectedNonce);
        journal.activate('G2',input.confirmation,input.revision);
        journal.recordHash('G2',input.hash);
        journal.reconcile('G2',{verified:true,hash:input.hash,outcome:'confirmed',
          allowance:'1000000',approvalNonce:input.expectedNonce});
      });
    },
    prepareProof(input) {
      return exclusive(async()=>{
        authorized('G3',input);
        const state=g3Eligible();
        const {clock,celo}=await observe(state.approvalHash,state.approvalNonce);
        check(state.retryAt===null||clock.machine>=state.retryAt,'retry-deadline');
        if(liveOwner)signingSlot(state);
        if(s1){
          check(celo>=900000000000000000n,'approval-precondition');
          const digest=transactionDigest({purpose:'G3 fresh proof',run:state.runId,revision:state.revision,
            wallet:route.taker,chain:route.chainId,nonce:randomBytes(32).toString('hex')});
          armed={digest,revision:state.revision};
          return {arming:true,digest,code:offerTerminal(terminal('G3-SHORT',digest))};
        }
        const typed=proofs(clock.machine);
        if(!liveOwner)journal.recordProofPrompt();
        challenge={typed,runId:state.runId,revision:journal.state.revision};
        return structuredClone(typed);
      });
    },
    request(input) {
      return exclusive(async()=>{
        authorized('G3',input);
        const state=g3Eligible();
        const bound=challenge;
        check(bound&&bound.runId===state.runId&&bound.revision===input.revision&&
          bound.typed.message.nonce===input.nonce,'proof-not-authorized');
        challenge=null;
        if(exposeSwap)check(input.digest===digestProof(bound.typed),'proof-display-mismatch');
        if(liveOwner)check(bound.permitted===true,'terminal-authorization-required');
        check(typeof input.signature==='string'&&/^0x[0-9a-f]{130}$/i.test(input.signature),'proof-signature-invalid');
        let signer;
        try{signer=await recoverSigner({...structuredClone(bound.typed),signature:input.signature});}
        catch{throw Error('proof-signer-invalid');}
        check(same(signer,route.taker),'proof-signer-invalid');
        const {clock}=await observe(state.approvalHash,state.approvalNonce);
        const machine=s1?proofTime(bound.typed.message,clock):clock.machine;
        if(!s1)check(ownerProofFresh(bound.typed.message,clock),'proof-stale');
        journal.activate('G3',input.confirmation,input.revision,{clock:{...clock,machine},challenge:bound.typed.message,proofAuthorized:true});
        let response;
        try{
          response=await transport({method:'POST',url:endpoint,redirect:'error',body:{...route,
            takerProof:{nonce:bound.typed.message.nonce,issuedAt:bound.typed.message.issuedAt,signature:input.signature}}});
        }catch{throw Error('rfq-outcome-unknown');}
        if(response?.http===401&&response.body?.error?.code==='unauthorized'&&
          ['proof_of_control_stale','proof_of_control_required'].includes(response.body.error.details?.reason)) {
          journal.recordProofRejection({http:401,code:'unauthorized',reason:response.body.error.details.reason,observedAt:clock.machine});
          return {status:'fresh-proof-required'};
        }
        check(response?.http===200,'rfq-outcome-unverified');
        const data=response.body?.data;
        check(typeof data?.claimToken==='string'&&/^rfqc_[A-Za-z0-9_-]{1,512}$/.test(data.claimToken)&&
          typeof data.rfqId==='string'&&/^rfq_[A-Za-z0-9_-]{1,256}$/.test(data.rfqId),'quote-claim-invalid');
        try{await storeClaim(data.rfqId,data.claimToken,state.runId,journal.state.firmRequests);}
        catch{throw Error('claim-storage-failed');}
        let fresh;
        try {fresh=await observe(state.approvalHash,state.approvalNonce);}
        catch(error){
          if(['approval-observation-unavailable','approval-observation-invalid','approval-event-invalid',
            'proof-clock-disagreement'].includes(error?.message))throw error;
          throw Error('quote-observation-failed');
        }
        const verified=quotePlan(response,fresh.preview,fresh.clock,fresh.nonce);
        try {journal.recordQuote(verified);}
        catch {throw Error('quote-record-failed');}
        plan=verified;
        return {status:'quoted',calldataHash:verified.calldataHash};
      });
    },
    reviewSwap(input) {
      return exclusive(async()=>{
        authorized('G4',input);
        const state=journal.state;
        check(plan&&state.done.includes('G3')&&!state.pending&&!state.done.includes('G4')&&
          typeof simulateSwap==='function'&&plan.calldataHash===state.quote.calldataHash,'swap-review-unavailable');
        const before=await observe(state.approvalHash,state.approvalNonce);
        const tx=plan.unsigned;
        check(tx.nonce===before.nonce&&digestCalldata(tx.data)===plan.calldataHash,'simulation-calldata-mismatch');
        quoteWindow(state.quote.expiresAt,before.clock,before.clock.machine);
        const estimate=await simulateSwap({transaction:{...tx},calldataHash:plan.calldataHash,
          gross:plan.gross,expiresAt:state.quote.expiresAt,previewClock:before.clock.textile});
        check(estimate?.calldataHash===plan.calldataHash&&estimate.nonce===tx.nonce,'simulation-unverified');
        const after=await observe(state.approvalHash,state.approvalNonce);
        check(after.nonce===tx.nonce,'simulation-nonce-mismatch');
        if(s1)check(input.ownerFeeReview===true&&preparedSwap&&BigInt(preparedSwap.gas)>=estimate.gas&&
          BigInt(preparedSwap.maxFeePerGas)>=estimate.price,'swap-fee-review-required');
        const fee=s1?BigInt(preparedSwap.gas)*BigInt(preparedSwap.maxFeePerGas):reviewPromptFee('swap',input.prompt,150000000000000000n);
        const transaction=s1?preparedSwap:wireTx(tx);
        const digest=transactionDigest(transaction);
        if(liveOwner){check(input.digest===digest,'transaction-binding');consume('G4',digest);}
        journal.activate('G4',input.confirmation,input.revision,{...(liveOwner?{binding:{nonce:tx.nonce,
          calldataHash:plan.calldataHash,limitWei:String(caps.G4),...(s1?{gas:transaction.gas,maxFeePerGas:transaction.maxFeePerGas}:{})}}:{}),simulationHash:estimate.calldataHash,
          allowanceVerified:true,clock:after.clock,now:after.clock.machine});
        return {status:'offline-intent-recorded',calldataHash:plan.calldataHash,feeWei:fee.toString(),
          ...(exposeSwap?{transaction}:{}),...(liveOwner?{promptBefore:after.clock.machine+
            quoteWindow(state.quote.expiresAt,after.clock,after.clock.machine)-20000}:{})};
      });
    },
    proofDigest(typed){return digestProof(typed);},
    recordApprovalHash(input){
      return exclusive(async()=>{
        authorized('G2',input);
        check(liveOwner&&journal.state.pending==='G2'&&!journal.state.txHash&&hash(input.hash),'hash-binding');
        journal.recordHash('G2',input.hash);
        return {status:'recorded-hash-read-only'};
      });
    },
    recordSwapHash(input){
      return exclusive(async()=>{
        authorized('G4',input);
        check(exposeSwap&&journal.state.pending==='G4'&&!journal.state.txHash&&hash(input.hash),'hash-binding');
        journal.recordHash('G4',input.hash);
        return {status:'recorded-hash-read-only'};
      });
    },
    status() {
      return exclusive(async()=>{
        if(liveOwner)journal.refresh();
        const state=journal.state;
        if(liveOwner&&state.g4Completion)return completedStatus(state);
        if(liveOwner&&state.txHash&&['G2','G4'].includes(state.pending))return liveStatus(state);
        if(state.txHash&&state.pending==='G4'){
          if(typeof reconcileSwap!=='function')return {status:'recorded-hash-read-only'};
          const result=await reconcileSwap(state.txHash);
          return {status:result?.status==='observed'?'receipt-observed':'receipt-unresolved'};
        }
        const claim=await loadClaim?.(state.runId,state.firmRequests);
        if(!claim||typeof reconcileStatus!=='function')return {status:state.phase,unknownUntil:state.unknownUntil};
        const {status}=await reconcileStatus(claim);
        check(['soliciting','quoted','no_quote','submitted','filled','failed','expired'].includes(status),'rfq-status-invalid');
        return {status,reviewOnly:true};
      });
    },
    scheduleExpiry(input) {
      return exclusive(async()=>{
        if(liveOwner)authorized('G3',input);
        const state=journal.state;
        check(!state.g4Completion&&plan,'deadline-unverified');
        const {clock}=await observe(state.approvalHash,state.approvalNonce);
        journal.scheduleRetry(plan,{reason:'quote-expired',observedAt:Math.min(clock.machine,clock.block,clock.textile)});
        plan=null;
        return journal.state.retryAt;
      });
    },
  });
}

const fields=(value,names)=>value&&Object.keys(value).sort().join(',')===names;

// Does not grant execution authority. The caller must persist a G3 intent
// before invoking this transport. The local browser has no route to it.
export function createKeylessRfqTransport(fetchResponse,route) {
  check(typeof fetchResponse==='function','rfq-transport-required');
  const expected=Object.freeze({...route});
  return async request=>{
    const body=request?.body;
    const proof=body?.takerProof;
    check(request?.url===endpoint&&request.method==='POST'&&request.redirect==='error'&&
      fields(body,'buyToken,chainId,sellAmount,sellToken,taker,takerProof')&&
      Object.entries(expected).every(([key,value])=>body[key]===value)&&
      fields(proof,'issuedAt,nonce,signature')&&hash(proof.nonce)&&Number.isSafeInteger(proof.issuedAt)&&proof.issuedAt>=0&&
      typeof proof.signature==='string'&&/^0x[0-9a-f]{130}$/i.test(proof.signature),'rfq-request-invalid');
    try{
      const response=await fetchResponse(endpoint,{method:'POST',redirect:'error',cache:'no-store',
        headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(75000)});
      if(response.redirected||response.status>=300&&response.status<400||
        !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??'')||!response.body)
        throw Error();
      const reader=response.body.getReader();
      try{
        const chunks=[];
        let size=0;
        while(true){
          const {done,value}=await reader.read();
          if(done)break;
          size+=value.byteLength;
          if(size>65536)throw Error();
          chunks.push(Buffer.from(value));
        }
        const json=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
        if(!json||Array.isArray(json)||typeof json!=='object')throw Error();
        return {http:response.status,body:json};
      } finally { await reader.cancel().catch(()=>{}); }
    }catch{throw Error('rfq-outcome-unknown');}
  };
}
