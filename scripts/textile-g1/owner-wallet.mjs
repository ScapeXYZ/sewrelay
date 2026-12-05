const configuredWallet='0xfb156464412d4FB0b87802c9cfDb5833dd7C648d';
const chainId='0xa4ec';

const rabbyRdns='io.rabby';
const uuidV4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const selectionEvents=['accountsChanged','chainChanged','disconnect'];

async function readOwner(provider) {
  const chain=await provider.request({method:'eth_chainId'});
  const accounts=await provider.request({method:'eth_accounts'});
  const account=Array.isArray(accounts)&&typeof accounts[0]==='string'&&/^0x[0-9a-f]{40}$/i.test(accounts[0])?accounts[0]:null;
  return {account,chain:typeof chain==='string'&&/^0x[0-9a-f]{1,16}$/i.test(chain)?chain:null,
    matches:chain===chainId&&account?.toLowerCase()===configuredWallet.toLowerCase()};
}

export function createWalletDiscovery(window,{connectButton,onChange=()=>{}}={}) {
  const announced=[];
  let active=null;
  const legacy=()=>announced.length===0&&typeof window.ethereum?.request==='function'?
    {id:'legacy',name:'window.ethereum (legacy discovery, less certain)',rdns:null,uuid:null,provider:window.ethereum}:null;
  const choices=()=>announced.length?announced:[legacy()].filter(Boolean);
  const metadata=({id,name,rdns,uuid})=>({id,name,rdns,uuid});

  function invalidate() {
    if(!active)return;
    const {provider,clear}=active;
    active=null;
    for(const event of selectionEvents)provider.removeListener(event,clear);
    onChange();
  }
  function selection() {
    if(!active)throw Error('wallet-selection-required');
    return active;
  }

  window.addEventListener('eip6963:announceProvider',event=>{
    const {info,provider}=event.detail??{};
    if(typeof provider?.request!=='function'||typeof info?.name!=='string'||!info.name.trim()||
      typeof info.rdns!=='string'||!info.rdns.trim()||typeof info.uuid!=='string'||!uuidV4.test(info.uuid))return;
    // Provider identity, not uuid or rdns, is used to deduplicate re-announcements.
    if(announced.some(item=>item.provider===provider&&item.uuid===info.uuid&&
      item.name===info.name&&item.rdns===info.rdns))return;
    announced.push({id:String(announced.length+1),provider,name:info.name,rdns:info.rdns,uuid:info.uuid});
    if(active?.entry.id==='legacy')invalidate();
    else onChange();
  });
  window.dispatchEvent(new Event('eip6963:requestProvider'));

  return Object.freeze({
    candidates:()=>choices().map(metadata),
    selection:()=>active?metadata(active.entry):null,
    select(id) {
      const entry=choices().find(item=>item.id===id);
      if(!entry||typeof entry.provider.on!=='function'||typeof entry.provider.removeListener!=='function')
        throw Error('wallet-unavailable');
      invalidate();
      const {provider}=entry;
      const picked={entry,provider,clear:()=>{
        if(active===picked)invalidate();
      }};
      picked.wallet=Object.freeze({
        async request(input) {
          if(active!==picked)throw Error('wallet-selection-required');
          if(input.method==='eth_requestAccounts')throw Error('explicit-connect-required');
          const result=await provider.request(input);
          if(['eth_chainId','eth_accounts'].includes(input.method)&&active!==picked)throw Error('wallet-selection-required');
          // If a transaction was already sent, let the caller record its returned hash.
          return result;
        }
      });
      active=picked;
      for(const name of selectionEvents)provider.on(name,picked.clear);
      onChange();
    },
    wallet:()=>selection().wallet,
    async inspect(){return readOwner(selection().wallet);},
    async connect(event) {
      const {provider}=selection();
      if(!connectButton||event?.isTrusted!==true||event.type!=='click'||event.currentTarget!==connectButton)
        throw Error('explicit-connect-required');
      await provider.request({method:'eth_requestAccounts'});
    }
  });
}

export function bindWalletDiscovery(document,window) {
  const list=document.querySelector('#wallet-providers');
  const details=document.querySelector('#connection');
  const connectButton=document.querySelector('#wallet-connect');
  let discovery;
  function render() {
    if(!discovery)return;
    const selected=discovery.selection();
    connectButton.disabled=!selected;
    list.replaceChildren();
    for(const candidate of discovery.candidates()){
      const button=document.createElement('button');
      button.type='button';
      button.setAttribute('aria-pressed',String(candidate.id===selected?.id));
      button.textContent=candidate.uuid?
        [candidate.name,candidate.rdns,candidate.uuid,candidate.rdns===rabbyRdns?'Matches Rabby’s documented rdns':''].filter(Boolean).join(' · '):
        candidate.name;
      button.addEventListener('click',async event=>{
        if(!event.isTrusted)return;
        try{discovery.select(candidate.id);await inspect();}
        catch{details.textContent='Wallet unavailable or selection changed. Select your wallet again.';}
      });
      list.append(button);
    }
    if(!selected)details.textContent=list.childElementCount?'Select your wallet.':'No wallet provider found.';
  }
  async function inspect() {
    const current=discovery.selection();
    const wallet=discovery.wallet();
    const result=await discovery.inspect();
    if(wallet!==discovery.wallet())throw Error('wallet-selection-required');
    const chain=result.chain===chainId?'42220 (Celo mainnet)':result.chain??'unavailable';
    details.textContent=[
      current.name,'UUID '+(current.uuid??'unavailable'),'Account '+(result.account??'not shared'),'Chain '+chain,
      result.matches?'Expected owner account detected.':'Select the expected owner account on Celo mainnet.'
    ].join(' · ');
  }
  discovery=createWalletDiscovery(window,{connectButton,onChange:render});
  connectButton.addEventListener('click',async event=>{
    try{await discovery.connect(event);await inspect();}
    catch{details.textContent=discovery.selection()?
      'Address permission was not confirmed.':'Wallet selection changed. Select your wallet again.';}
  });
  render();
  return discovery;
}

export async function checkOwner(provider) {
  if(!provider?.request)throw Error('wallet-unavailable');
  if(!(await readOwner(provider)).matches)throw Error('wallet-or-chain-mismatch');
}

export async function signDisplayedProof(provider,wire) {
  await checkOwner(provider);
  const typed=JSON.parse(wire);
  if(typed.primaryType!=='ProofOfFunds'||typed.domain?.chainId!==42220||
    typed.message?.wallet?.toLowerCase()!==configuredWallet.toLowerCase())throw Error('typed-data-mismatch');
  const signature=await provider.request({method:'eth_signTypedData_v4',params:[configuredWallet,wire]});
  await checkOwner(provider);
  return signature;
}

export async function sendReviewedSwap(provider,transaction,promptBefore) {
  await checkOwner(provider);
  if(promptBefore!==undefined&&(!Number.isSafeInteger(promptBefore)||Date.now()>promptBefore))throw Error('quote-expiry');
  return provider.request({method:'eth_sendTransaction',params:[transaction]});
}

export function bindOwnerPage(document,getWallet,call,{live=false,s1=false}={}) {
  const form=document.querySelector('#owner-gates');
  const shown=document.querySelector('#typed-proof');
  const result=document.querySelector('#owner-result');
  const terminal=document.querySelector('#terminal-command');
  const displayed=document.querySelector('#displayed-transaction');
  let transactionPreview=null;
  let challenge=null;
  let recovery=null;
  let busy=false;
  const field=name=>form.elements.namedItem(name).value;
  const revision=()=>Number(field('owner-revision'));
  function update(value) {
    form.elements.namedItem('owner-revision').value=String(value.revision);
    result.textContent=JSON.stringify(value.summary);
    const auth=value.authorization;
    if(auth)terminal.textContent=['AUTHORIZE',auth.gate,auth.runId,auth.revision,auth.digest].join(' ');
  }
  for(const button of form.querySelectorAll('[data-owner-action]'))button.addEventListener('click',async()=>{
    if(busy)return;
    busy=true;
    try {
      const action=button.dataset.ownerAction;
      if(action==='status') {update(await call(action,{}));return;}
      const confirmation=field('owner-confirmation');
      if(action==='expire'){
        if(live)update(await call(action,{confirmation,revision:revision()}));
      } else if(action==='approvalPreview'||action==='swapPreview'){
        if(!live)return;
        const provider=getWallet();
        await checkOwner(provider);
        const value=await call(action,{confirmation,revision:revision()});
        transactionPreview={wire:JSON.stringify(value.transaction),digest:value.authorization.digest,gate:value.authorization.gate,provider};
        displayed.textContent=transactionPreview.wire;
        update(value);
      } else if(action==='recoveryPreview') {
        if(!live)return;
        recovery=null;
        const value=await call(action,{confirmation,revision:revision()});
        recovery=value.authorization;
        update(value);
      } else if(action==='recoverProof') {
        if(!live||!recovery)throw Error('proof-display-mismatch');
        const value=await call(action,{confirmation,revision:revision(),digest:recovery.digest});
        recovery=null;
        challenge=null;
        update(value);
      } else if(action==='prepare') {
        const provider=getWallet();
        await checkOwner(provider);
        challenge=null;
        const value=await call(action,{confirmation,revision:revision()});
        if(s1){
          challenge={digest:value.summary.digest,provider};
          shown.textContent='';
          update(value);
          terminal.textContent='CONFIRM '+value.summary.code;
          return;
        }
        challenge={...value.proof,provider};
        shown.textContent=challenge.wire;
        document.querySelector('#proof-time').textContent=new Date(JSON.parse(challenge.wire).message.issuedAt).toISOString();
        update(value);
      } else if(action==='sign') {
        const provider=getWallet();
        if(s1){
          if(!challenge||challenge.provider!==provider)throw Error('proof-display-mismatch');
          const armed=challenge;
          challenge=null;
          await checkOwner(provider);
          const value=await call('permit',{confirmation,revision:revision(),digest:armed.digest});
          const proof=value.proof;
          shown.textContent=proof.wire;
          document.querySelector('#proof-time').textContent=new Date(JSON.parse(proof.wire).message.issuedAt).toISOString();
          update(value);
          terminal.textContent='G3 proof digest: '+proof.digest;
          if(getWallet()!==provider)throw Error('proof-display-mismatch');
          if(Date.now()-JSON.parse(proof.wire).message.issuedAt>50000)throw Error('proof-expired');
          const signature=await signDisplayedProof(provider,proof.wire);
          update(await call('request',{confirmation,revision:revision(),nonce:proof.nonce,digest:proof.digest,signature}));
          return;
        }
        if(!challenge||challenge.provider!==provider||challenge.wire!==shown.textContent)throw Error('proof-display-mismatch');
        const proof=challenge;
        challenge=null;
        const age=Date.now()-JSON.parse(proof.wire).message.issuedAt;
        if(age<0||age>40000)throw Error('proof-refresh-required');
        await checkOwner(provider);
        if(live)update(await call('permit',{confirmation,revision:revision(),digest:proof.digest}));
        if(getWallet()!==provider||proof.wire!==shown.textContent)throw Error('proof-display-mismatch');
        if(Date.now()-JSON.parse(proof.wire).message.issuedAt>40000)throw Error('proof-refresh-required');
        const signature=await signDisplayedProof(provider,proof.wire);
        update(await call('request',{confirmation,revision:revision(),nonce:proof.nonce,digest:proof.digest,signature}));
      } else if(action==='swap'||action==='approve') {
        const provider=getWallet();
        await checkOwner(provider);
        const prompt={ownerDecision:form.elements.namedItem('fee-confirmed').checked,
          screenshotSha256:field('fee-proof'),feeWei:field('fee-wei')};
        const shownTx=transactionPreview;
        if(live&&(!shownTx||shownTx.provider!==provider||shownTx.wire!==displayed.textContent||shownTx.gate!==(action==='approve'?'G2':'G4')))
          throw Error('transaction-display-mismatch');
        const value=await call(action,{confirmation,revision:revision(),...(action==='approve'?{ownerFeeReview:form.elements.namedItem('approval-fee-review').checked}:s1?{ownerFeeReview:form.elements.namedItem('s1-swap-fee-review').checked}:{prompt}),...(live?{digest:shownTx.digest}:{})});
        transactionPreview=null;
        update(value);
        if(live&&JSON.stringify(value.transaction)!==shownTx.wire)throw Error('transaction-display-mismatch');
        const hash=await sendReviewedSwap(provider,live?JSON.parse(shownTx.wire):value.transaction,value.summary.promptBefore);
        update(await call(action==='approve'?'approvalHash':'swapHash',{confirmation,revision:revision(),hash}));
      }
    } catch(error) {
      const messages={
        'wallet-or-chain-mismatch':'Select the configured owner account on Celo mainnet.',
        'proof-refresh-required':'The proof expired. Review run status before preparing a fresh proof.',
        'wallet-selection-required':'Select Rabby again before reviewing the proof.',
        'approval-event-invalid':'The referenced approval event could not be verified.',
        'swap-fee-review-required':'The prepared fee no longer covers the estimate or fee review is missing.',
        'proof-expired':'The proof expired before dispatch.',
        'proof-future-dated':'The signed timestamp is ahead of the observed machine time.',
        'proof-clock-disagreement':'The machine, chain or Textile clock exceeded the permitted drift.',
        'proof-stale':'The proof expired or its clocks disagreed. Review run status.',
        'terminal-authorization-required':'Terminal authorization was absent, expired or bound to a different action.',
        'activation-denied':'The review phrase or revision does not match. Read status.',
        'proof-display-mismatch':'The selected wallet or displayed challenge changed. Read status.',
        'proof-not-authorized':'No matching proof is authorized. Read status.',
        'proof-attempt-limit':'The signature-attempt limit is exhausted. Stop and review the journal.',
        'firm-request-limit':'The firm RFQ limit is exhausted. Stop and review the journal.',
        'proof-recovery-ineligible':'This run does not qualify for one-time recovery.',
        'proof-signer-invalid':'The signature did not verify for the expected wallet.',
        'proof-signature-invalid':'The signature format was refused.',
        'approval-observation-unavailable':'The approval, RPC state or indicative preview could not be verified.',
        'approval-observation-invalid':'The approval or current chain observation failed validation.',
        'clock-skew':'The quote review clocks disagree. Read run status.',
        'deadline-unverified':'The quote deadlines could not be bound to verified evidence. Read run status.',
        'order-binding':'The quote does not match the encoded order. Read run status.',
        'unsupported-calldata':'The quote calldata could not be verified. Read run status.',
        'quote-plan-failed':'The quote plan could not be verified. Read run status.',
        'quote-observation-failed':'The post-quote observation failed. Read run status.',
        'quote-record-failed':'The quote was not recorded successfully. Read run status.',
        'quote-claim-invalid':'The RFQ response did not contain valid claim metadata. Read run status.',
        'claim-storage-failed':'The RFQ claim could not be stored. Read run status.',
        'rfq-outcome-unknown':'The RFQ outcome is unknown. Read run status.',
        'rfq-outcome-unverified':'The RFQ response could not be verified. Read run status.'
      };
      result.textContent=error.code===4001?'Rabby rejected the request. Read status before any further action.':
        (Object.hasOwn(messages,error.message)?messages[error.message]:'Action stopped. Review run status before doing anything else.');
    }
    finally{busy=false;}
  });
}
