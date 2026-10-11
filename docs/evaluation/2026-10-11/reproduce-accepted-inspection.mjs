import { mkdtemp, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createProductDriver } from '../../../scripts/music-evaluate.mjs';
import { CodexTransport } from '../../../server/codex-transport.ts';

const [attempt] = process.argv.slice(2);
if(!['red','green'].includes(attempt)) throw new Error('Expected red or green artifact name');
const cohort='/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-i60r3t';
const state=JSON.parse(await readFile(cohort+'/checkpoint.json','utf8'));
const record=structuredClone(state.records['dub-techno:standard:initial']);
if(record.run?.status!=='completed'||record.accepted?.codeHash!=='aa71dd4ce90693b7a7ee786032078dec5c007a93907d36b7a9012cca0910dd7c') throw new Error('Accepted snapshot mismatch');
const directory=await realpath(await mkdtemp(join(tmpdir(),'elmali-t15-inspect-')));
await mkdir(join(directory,'data'));
const db=new DatabaseSync(cohort+'/data/elmali.sqlite',{readOnly:true});
try{db.prepare('VACUUM INTO ?').run(directory+'/data/elmali.sqlite');}finally{db.close();}
const fixture=JSON.parse(await readFile(new URL('../../../tests/fixtures/music-requests.json',import.meta.url),'utf8'));
const evidence={kind:'supplemental accepted-snapshot inspection only',attempt,at:new Date().toISOString(),grant:'msg_5359b01307d3',directory,
  originalRunId:record.runId,acceptedHash:record.accepted.codeHash,turnStarts:0,status:'not_run',ownedDriverClosed:false};
const originalRequest=CodexTransport.prototype.request;
CodexTransport.prototype.request=function(method,params){
  if(method==='turn/start'){evidence.turnStarts++;throw new Error('Inference forbidden');}
  return originalRequest.call(this,method,params);
};
let driver;
try{
  driver=await createProductDriver({directory,fixture});
  evidence.validation=await driver.inspect({record,item:fixture.cases.find(item=>item.id==='dub-techno'),signal:AbortSignal.timeout(30000)});
  evidence.status='completed';
}catch(error){evidence.status='failed';evidence.publicBrowserError=error.message;evidence.validation=record.validation;}
finally{
  await driver?.close();evidence.ownedDriverClosed=true;CodexTransport.prototype.request=originalRequest;
  evidence.note='Original cohort checkpoint/outcome unchanged. Copied owned SQLite, fresh Chromium context, exact existing public product inspection; generation forbidden and no private browser/controller fields used.';
  await writeFile(new URL('./accepted-inspection-'+attempt+'.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
}
if(evidence.turnStarts) throw new Error('Inference guard violated');
console.log(JSON.stringify({status:evidence.status,turnStarts:evidence.turnStarts,ownedDriverClosed:evidence.ownedDriverClosed,publicBrowserError:evidence.publicBrowserError,validation:evidence.validation}));
process.exitCode=evidence.status==='completed'?0:1;
