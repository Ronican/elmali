import { readFile, writeFile } from 'node:fs/promises';
import { createCodexProvider } from '../../../server/codex.ts';
import { CodexTransport } from '../../../server/codex-transport.ts';

const directory='/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-i60r3t';
const state=JSON.parse(await readFile(directory+'/checkpoint.json','utf8'));
const threadId='01a12b66-4cab-7331-9256-9247e467a433';
if(!state.records['detroit-techno:standard:initial'].run.providerIds.childThreadIds.includes(threadId)) throw new Error('Unowned review thread');
const requestSchema=JSON.parse(await readFile('/tmp/elmali-t15-codex-schema.J5Gk4V/ClientRequest.json','utf8'));
if(!requestSchema.oneOf.some(entry=>entry.properties?.method?.enum?.includes('thread/read'))) throw new Error('Undocumented read method');
const evidence={at:new Date().toISOString(),grant:'msg_5359b01307d3',method:'thread/read',params:{threadId,includeTurns:true},turnStarts:0,agentMessages:[],ownedAdapterClosed:false};
let request;
const originalRequest=CodexTransport.prototype.request;
CodexTransport.prototype.request=function(method,params){
  if(method==='turn/start'){evidence.turnStarts++;throw new Error('Inference forbidden');}
  request=originalRequest.bind(this);return originalRequest.call(this,method,params);
};
const provider=createCodexProvider({workspaceDir:directory+'/data/codex-workspace'});
try{
  await provider.connect();
  const result=await request(evidence.method,evidence.params);
  if(result.thread?.id!==threadId) throw new Error('Thread identity mismatch');
  for(const turn of result.thread.turns??[]) for(const item of turn.items??[]) {
    if(item.type!=='agentMessage') continue;
    evidence.agentMessages.push({turnId:turn.id,itemId:item.id,phase:item.phase??null,text:item.text});
  }
}catch(error){evidence.sanitizedErrorCategory=/^[A-Z][A-Z_]+$/.test(error.code??error.message)?error.code??error.message:'DIAGNOSTIC_UNAVAILABLE';}
finally{
  await provider.close();evidence.ownedAdapterClosed=true;CodexTransport.prototype.request=originalRequest;
  evidence.note='Only public agentMessage fields selected from documented official read of this owned child. Reasoning fields, auth, raw provider errors and other thread items not inspected or retained. Zero inference.';
  await writeFile(new URL('./detroit-public-review.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
}
console.log(JSON.stringify(evidence));
