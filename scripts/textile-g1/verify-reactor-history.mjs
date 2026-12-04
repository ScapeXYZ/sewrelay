import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

async function pinned(name,expected) {
  const root=join(tmpdir(),'sewrelay-r0-tools-34212af6a6b84c35bb3c00f8d2ea270f','node_modules',name);
  const manifest=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
  assert.equal(manifest.version,expected);
  return import(pathToFileURL(join(root,manifest.module)).href);
}
const viem=await pinned('viem','2.48.11');
const tags=await pinned('@celo/attribution-tags','0.7.0');
const abi=viem.parseAbi(['function executeBatch((bytes order, bytes sig)[] orders) payable']);
const reactor='0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3';
const examples=[
  '0x83e73e8cef7ade9beb911f5bdf28f6b13ae47045a4c3f1df780bf9f12c60b5e6',
  '0xd53613f2bab819298bff3f1c6bb2acb26030b65f1a52caf35ae1c0d624e391b8',
];
const endpoints=['https://celo-rpc.publicnode.com','https://forno.celo.org'];
async function rpc(url,method,params=[]) {
  const res=await fetch(url,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(12000)});
  assert.equal(res.ok,true);
  const body=await res.json();
  assert.equal(body.error,undefined);
  return body.result;
}
for(const hash of examples){
  const result=await Promise.all(endpoints.map(async(url)=>{
    const [chain,tx,receipt]=await Promise.all([
      rpc(url,'eth_chainId'),rpc(url,'eth_getTransactionByHash',[hash]),rpc(url,'eth_getTransactionReceipt',[hash]),
    ]);
    assert.equal(Number(chain),42220);
    assert.equal(tx.hash,hash);
    assert.equal(receipt.transactionHash,hash);
    assert.equal(receipt.status,'0x1');
    assert.equal(tx.to.toLowerCase(),reactor.toLowerCase());
    assert.equal(receipt.to.toLowerCase(),reactor.toLowerCase());
    assert.equal(receipt.blockHash,tx.blockHash);
    const block=await rpc(url,'eth_getBlockByNumber',[receipt.blockNumber,false]);
    assert.equal(block.hash,receipt.blockHash);
    const decoded=tags.fromDataSuffix(tx.input);
    assert.equal(decoded.schemaId,0);
    const suffix=tags.toDataSuffix(decoded.codes);
    const prefix=tx.input.slice(0,-(suffix.length-2));
    const call=viem.decodeFunctionData({abi,data:prefix});
    assert.equal(viem.encodeFunctionData({abi,...call}),prefix);
    assert.equal(viem.concatHex([prefix,suffix]),tx.input);
    const transfers=receipt.logs.filter(log=>log.topics[0]===viem.keccak256(viem.stringToHex('Transfer(address,address,uint256)')));
    assert.ok(transfers.length>0);
    return {hash,chainId:Number(chain),status:receipt.status,to:reactor,blockNumber:Number(receipt.blockNumber),
      blockHash:block.hash,codes:decoded.codes,calldataHash:viem.keccak256(tx.input),orders:call.args[0].length,
      transferEvents:transfers.length};
  }));
  assert.deepEqual(result[0],result[1]);
  console.log(JSON.stringify(result[0]));
}
