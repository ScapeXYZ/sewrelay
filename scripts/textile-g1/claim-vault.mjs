import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const script=fileURLToPath(new URL('./claim-vault.ps1',import.meta.url));
const tokenPattern=/^rfqc_[A-Za-z0-9_-]{1,512}$/;
export function claimVault(directory) {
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
  }
  function slot(id) {
    if(typeof id!=='string'||!/^rfq_[A-Za-z0-9_-]{1,256}$/.test(id))throw Error('invalid-rfq-id');
    return createHash('sha256').update(id).digest('hex');
  }
  return Object.freeze({directory,
    put(id,token){if(!tokenPattern.test(token))throw Error('invalid-claim-token');action('put',slot(id),token);},
    get(id){const value=action('get',slot(id));if(!tokenPattern.test(value))throw Error('invalid-claim-token');return value;},
    verify(id){action('verify',slot(id));}
  });
}

