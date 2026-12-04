import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createWalletDiscovery, checkOwner, signDisplayedProof, sendReviewedSwap } from './owner-wallet.mjs';

const owner='0xfb156464412d4FB0b87802c9cfDb5833dd7C648d';
const wrong='0x1111111111111111111111111111111111111111';
const uuid='7b4d52b2-294c-4dd5-9698-3ac486bc3623';
const uuid2='80dc777d-327c-400d-8d64-856972266eed';
function wallet(accounts=[owner],chain='0xa4ec') {
  const provider=new EventEmitter();
  provider.calls=[];
  provider.request=async({method})=>{
    provider.calls.push(method);
    if(method==='eth_chainId')return chain;
    if(method==='eth_accounts'||method==='eth_requestAccounts')return accounts;
    throw Error('unexpected-wallet-method');
  };
  return provider;
}
function discover(legacy){
  const target=new EventTarget();
  target.ethereum=legacy;
  const connectButton={};
  let requests=0;
  target.addEventListener('eip6963:requestProvider',()=>requests++);
  const discovery=createWalletDiscovery(target,{connectButton});
  function announce(provider,info={}){
    target.dispatchEvent(new CustomEvent('eip6963:announceProvider',{
      detail:{provider,info:{name:'Rabby Wallet',rdns:'io.rabby',uuid,icon:'data:image/svg+xml,example',...info}}
    }));
  }
  return {discovery,announce,connectButton,requests:()=>requests};
}

test('discovery requests announcements and handles a missing provider without prompting',async()=>{
  const h=discover();
  assert.equal(h.requests(),1);
  assert.deepEqual(h.discovery.candidates(),[]);
  assert.throws(()=>h.discovery.wallet(),/wallet-selection-required/);
  await assert.rejects(h.discovery.inspect(),/wallet-selection-required/);
});

test('one announced provider is never selected automatically',async()=>{
  const h=discover();
  const provider=wallet();
  h.announce(provider);
  const [record]=h.discovery.candidates();
  assert.deepEqual([record.name,record.rdns,record.uuid],['Rabby Wallet','io.rabby',uuid]);
  assert.throws(()=>h.discovery.wallet(),/wallet-selection-required/);
  assert.deepEqual(provider.calls,[]);
  h.discovery.select(record.id);
  assert.deepEqual(await h.discovery.inspect(),{account:owner,chain:'0xa4ec',matches:true});
  assert.equal(h.discovery.selection().uuid,uuid);
});

test('multiple providers and duplicate UUID claims remain separately visible and require explicit selection',async()=>{
  const h=discover();
  const rabby=wallet(),other=wallet();
  h.announce(rabby);
  h.announce(rabby);
  h.announce(other,{name:'Another Wallet'});
  const rows=h.discovery.candidates();
  assert.equal(rows.length,2);
  assert.throws(()=>h.discovery.wallet(),/wallet-selection-required/);
  h.discovery.select(rows[1].id);
  await h.discovery.inspect();
  assert.deepEqual(rabby.calls,[]);
  assert.deepEqual(other.calls,['eth_chainId','eth_accounts']);
});

for(const [description,accounts,chain,info] of [
  ['wrong account',[wrong],'0xa4ec',{uuid:uuid2,rdns:'example.wallet',name:'Example'}],
  ['wrong chain',[owner],'0x1',{}],
  ['empty accounts',[],'0xa4ec',{}],
  ['spoofed Rabby rdns',[wrong],'0xa4ec',{name:'Rabby Wallet',rdns:'io.rabby'}]
]){
  test(description+' cannot pass wallet verification or reach a signing prompt',async()=>{
    const h=discover();
    const provider=wallet(accounts,chain);
    h.announce(provider,info);
    h.discovery.select(h.discovery.candidates()[0].id);
    assert.equal((await h.discovery.inspect()).matches,false);
    await assert.rejects(checkOwner(h.discovery.wallet()),/wallet-or-chain-mismatch/);
    await assert.rejects(signDisplayedProof(h.discovery.wallet(),'{}'),/wallet-or-chain-mismatch/);
    assert.ok(provider.calls.every(method=>['eth_chainId','eth_accounts'].includes(method)));
  });
}

for(const change of ['accountsChanged','chainChanged','disconnect']){
  test(change+' invalidates active and in-flight wallet selection',async()=>{
    const h=discover();
    const provider=wallet();
    h.announce(provider);
    h.discovery.select(h.discovery.candidates()[0].id);
    const selected=h.discovery.wallet();
    provider.emit(change);
    assert.throws(()=>h.discovery.wallet(),/wallet-selection-required/);
    await assert.rejects(checkOwner(selected),/wallet-selection-required/);
    h.discovery.select(h.discovery.candidates()[0].id);
    await checkOwner(h.discovery.wallet());
  });
}

test('provider change during a pre-prompt chain check prevents dispatch',async()=>{
  const h=discover();
  const provider=wallet();
  h.announce(provider);
  h.discovery.select(h.discovery.candidates()[0].id);
  const request=provider.request;
  provider.request=async input=>{
    const result=await request(input);
    if(input.method==='eth_accounts')provider.emit('accountsChanged',[wrong]);
    return result;
  };
  await assert.rejects(sendReviewedSwap(h.discovery.wallet(),{}),/wallet-selection-required/);
  assert.deepEqual(provider.calls,['eth_chainId','eth_accounts']);
});

test('legacy window.ethereum requires explicit selection and is displaced by a later valid announcement',async()=>{
  const legacy=wallet();
  const h=discover(legacy);
  const [candidate]=h.discovery.candidates();
  assert.match(candidate.name,/legacy discovery, less certain/);
  assert.throws(()=>h.discovery.wallet(),/wallet-selection-required/);
  assert.deepEqual(legacy.calls,[]);
  h.discovery.select(candidate.id);
  await checkOwner(h.discovery.wallet());
  h.announce(wallet());
  assert.equal(h.discovery.candidates().some(item=>item.id===candidate.id),false);
  assert.throws(()=>h.discovery.wallet(),/wallet-selection-required/);
});

test('only a trusted click on the bound Connect button requests address permission',async()=>{
  const h=discover();
  const provider=wallet();
  h.announce(provider);
  const [entry]=h.discovery.candidates();
  const click={type:'click',isTrusted:true,currentTarget:h.connectButton};
  await assert.rejects(h.discovery.connect(click),/wallet-selection-required/);
  h.discovery.select(entry.id);
  await h.discovery.inspect();
  for(const event of [{...click,isTrusted:false},{...click,currentTarget:{}},{...click,type:'keydown'}])
    await assert.rejects(h.discovery.connect(event),/explicit-connect-required/);
  assert.deepEqual(provider.calls,['eth_chainId','eth_accounts']);
  await h.discovery.connect(click);
  assert.deepEqual(provider.calls,['eth_chainId','eth_accounts','eth_requestAccounts']);
  const fresh=discover();
  fresh.announce(provider);
  assert.throws(()=>fresh.discovery.wallet(),/wallet-selection-required/);
});

test('served read-only page binds discovery controls and never auto-connects',async t=>{
  const {start}=await import('./helper.mjs');
  const app=await start({mode:'live-read-only'});
  t.after(()=>app.close());
  const html=await fetch(app.url).then(response=>response.text());
  assert.match(html,/Announced metadata is not proof of identity\./);
  assert.match(html,/Connect gives this helper permission to see your address\./);
  assert.match(html,/src="\/owner.js"/);
  assert.match(html,/Live wallet actions are locked/);

  function element(){
    const listeners=new Map();
    return {textContent:'',children:[],attr:{},disabled:false,
      addEventListener:(type,callback)=>listeners.set(type,callback),
      setAttribute(name,value){this.attr[name]=value;},
      replaceChildren(){this.children=[];},append(child){this.children.push(child);},
      get childElementCount(){return this.children.length;},
      async click(isTrusted){await listeners.get('click')?.({type:'click',currentTarget:this,isTrusted});}};
  }
  const list=element(),details=element(),connect=element();
  const selectors=new Map([['#wallet-providers',list],['#connection',details],['#wallet-connect',connect],
    ['meta[name=session]',{content:app.token}]]);
  const injected=wallet();
  const target=new EventTarget();
  target.addEventListener('eip6963:requestProvider',()=>{
    target.dispatchEvent(new CustomEvent('eip6963:announceProvider',{
      detail:{provider:injected,info:{name:'Rabby Wallet',rdns:'io.rabby',uuid,icon:'data:image/svg+xml,example'}}
    }));
  });
  globalThis.document={querySelector:name=>selectors.get(name),createElement:element};
  globalThis.window=target;
  t.after(()=>{delete globalThis.document;delete globalThis.window;});
  const script=await fetch(app.url+'owner.js').then(response=>response.text());
  await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'));
  assert.equal(connect.disabled,true);
  assert.equal(list.children.length,1);
  assert.match(list.children[0].textContent,/Rabby Wallet.*io\.rabby.*Matches Rabby/);
  assert.deepEqual(injected.calls,[]);
  await list.children[0].click(false);
  assert.deepEqual(injected.calls,[]);
  await list.children[0].click(true);
  assert.match(details.textContent,/Expected owner account detected/);
  assert.equal(connect.disabled,false);
  await connect.click(false);
  assert.deepEqual(injected.calls,['eth_chainId','eth_accounts']);
  await connect.click(true);
  assert.deepEqual(injected.calls,['eth_chainId','eth_accounts','eth_requestAccounts','eth_chainId','eth_accounts']);
  injected.emit('disconnect');
  assert.equal(connect.disabled,true);
  assert.match(details.textContent,/Select your wallet/);
});
