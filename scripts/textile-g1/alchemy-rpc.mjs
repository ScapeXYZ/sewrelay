import { publicNodeRpc, textilePreviewUrl } from './read-only.mjs';

export const alchemyRpc='https://celo-mainnet.g.alchemy.com/v2';
const allowedTargets=new Set([publicNodeRpc,alchemyRpc,textilePreviewUrl]);
const rpcReadMethods=new Set(['eth_getBlockByNumber','eth_chainId','eth_getTransactionCount','eth_getBalance','eth_getCode','eth_call',
  'eth_estimateGas','eth_gasPrice','eth_maxPriorityFeePerGas','eth_getTransactionByHash','eth_getTransactionReceipt']);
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
