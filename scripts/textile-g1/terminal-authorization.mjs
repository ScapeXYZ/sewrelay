import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

const runPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const digestPattern=/^0x[0-9a-f]{64}$/;
function binding({gate,runId,revision,digest}) {
  if(!['G2','G3','G4','G3-RECOVERY','G3-SHORT'].includes(gate)||!runPattern.test(runId)||!digestPattern.test(digest)||
    !Number.isSafeInteger(revision)||revision<0)throw Error('terminal-binding-invalid');
  return [gate,runId,String(revision),digest].join(' ');
}

export function terminalInterlock({input=process.stdin,output=process.stdout,now=Date.now,
  readline=createInterface}={}) {
  if(input.isTTY!==true||output.isTTY!==true)throw Error('interactive-terminal-required');
  let authorization=null;
  let short=null;
  let running=false;
  return Object.freeze({
    async run() {
      if(running)throw Error('terminal-already-running');
      running=true;
      const io=readline({input,output,terminal:true});
      try {
        for(;;) {
          const command=await io.question('Type the displayed AUTHORIZE command, or EXIT: ');
          if(command==='EXIT')return;
          if(command.startsWith('CONFIRM ')){
            const offer=short;
            short=null;
            if(!offer||offer.expiresAt<now()||command!=='CONFIRM '+offer.code){output.write('Authorization refused.\n');continue;}
            authorization={key:offer.key,expiresAt:offer.expiresAt};
            output.write('Short authorization ready for one use.\n');
            continue;
          }
          const [verb,gate,runId,revision,digest,...extra]=command.split(' ');
          if(verb!=='AUTHORIZE'||gate==='G3-SHORT'||extra.length||!/^(0|[1-9][0-9]*)$/.test(revision??'')){output.write('Invalid authorization command.\n');continue;}
          let key;
          try{key=binding({gate,runId,revision:Number(revision),digest});}
          catch{output.write('Invalid authorization binding.\n');continue;}
          const nonce=randomBytes(12).toString('hex');
          const expiry=now()+120000;
          const answer=await io.question('Type CONFIRM '+gate+' '+runId+' '+nonce+': ');
          if(answer!=='CONFIRM '+gate+' '+runId+' '+nonce||now()>expiry){
            output.write('Authorization refused.\n');continue;
          }
          authorization={key,expiresAt:now()+120000};
          output.write('Authorization ready for one use for 120 seconds.\n');
        }
      } finally { authorization=null;short=null;io.close();running=false; }
    },
    offer(input) {
      if(input.gate!=='G3-SHORT')throw Error('terminal-binding-invalid');
      const key=binding(input);
      const code=randomBytes(4).toString('hex');
      authorization=null;
      short={key,code,expiresAt:now()+120000};
      return code;
    },
    consume(input) {
      const key=binding(input);
      if(!authorization||authorization.expiresAt<now()||authorization.key!==key)throw Error('terminal-authorization-required');
      authorization=null;
    }
  });
}

const approvedOrigin='https://api.textilecredit.com';
export function approvedTransport(transport=fetch) {
  return async (input,options)=>{
    const url=new URL(input);
    if(url.origin!==approvedOrigin||url.username||url.password||url.hash||options?.redirect!=='error')
      throw Error('outbound-target-refused');
    const response=await transport(url.href,{...options,redirect:'error'});
    if(response.redirected||response.status>=300&&response.status<=399||
      (response.url&&new URL(response.url).origin!==url.origin))throw Error('outbound-redirect-refused');
    return response;
  };
}
