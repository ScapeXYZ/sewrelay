import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const script=fileURLToPath(new URL('./claim-vault.ps1',import.meta.url));
const tokenPattern=/^rfqc_[A-Za-z0-9_-]{1,512}$/;
export function claimVault(directory,{initialize=false}={}) {
  if(process.platform!=='win32')throw Error('windows-vault-required');
  function action(operation,slot,input) {
    const command=join(process.env.SystemRoot??'C:/Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    const args=['-NoProfile','-NonInteractive','-File',script,'-Operation',operation,'-Directory',directory];
    if(slot) args.push('-Slot',slot);
    const env={...process.env,PSModulePath:join(process.env.SystemRoot??'C:/Windows','System32','WindowsPowerShell','v1.0','Modules')};
    const result=spawnSync(command,args,{env,input,encoding:'utf8',windowsHide:true,timeout:10000,maxBuffer:8192});
    if(result.status!==0)throw Error('claim-vault-rejected');
    return result.stdout;
  }
  if(directory===undefined) {
    directory=mkdtempSync(join(tmpdir(),'sewrelay-g1-vault-'));
    action('initialize');
  }else if(initialize) {
    let created=false;
    try{mkdirSync(directory);created=true;}catch(error){if(error.code!=='EEXIST')throw error;}
    if(created)action('initialize');
  }
  function slot(id) {
    if(typeof id!=='string'||!/^rfq_[A-Za-z0-9_-]{1,256}$/.test(id))throw Error('invalid-rfq-id');
    return createHash('sha256').update(id).digest('hex');
  }
  function runSlot(run,attempt) {
    if(typeof run!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(run)||![1,2,3].includes(attempt))throw Error('invalid-run-claim');
    return createHash('sha256').update('run:'+run+':'+attempt).digest('hex');
  }
  return Object.freeze({directory,
    putForRun(run,attempt,id,claim){slot(id);if(!tokenPattern.test(claim))throw Error('invalid-claim-token');
      action('put-run',runSlot(run,attempt),JSON.stringify({id,claim}));},
    getForRun(run,attempt){
      const value=JSON.parse(action('get-run',runSlot(run,attempt)));
      slot(value.id);if(!tokenPattern.test(value.claim))throw Error('invalid-claim-token');return value;
    },
    expireForRun(run,attempt,status,now){
      if(!['filled','failed','expired','no_quote'].includes(status)||!Number.isSafeInteger(now)||now<0)throw Error('claim-retention-invalid');
      return action('expire',runSlot(run,attempt),JSON.stringify({status,now}))==='deleted';
    },
    put(id,token){if(!tokenPattern.test(token))throw Error('invalid-claim-token');action('put',slot(id),token);},
    get(id){const value=action('get',slot(id));if(!tokenPattern.test(value))throw Error('invalid-claim-token');return value;},
    verify(id){action('verify',slot(id));},
    expire(id,status,now){
      if(!['filled','failed','expired','no_quote','released'].includes(status)||!Number.isSafeInteger(now)||now<0)throw Error('claim-retention-invalid');
      return action('expire',slot(id),JSON.stringify({status,now}))==='deleted';
    }
  });
}

