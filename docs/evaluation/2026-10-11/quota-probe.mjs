import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createCodexProvider } from '../../../server/codex.ts';
import { CodexTransport } from '../../../server/codex-transport.ts';

const schemaDirectory = '/tmp/elmali-t15-codex-schema.J5Gk4V';
const schemaText = await readFile(schemaDirectory+'/v2/GetAccountRateLimitsResponse.json','utf8');
const requestSchema = JSON.parse(await readFile(schemaDirectory+'/ClientRequest.json','utf8'));
if (!requestSchema.oneOf.some(entry=>entry.properties?.method?.enum?.includes('account/rateLimits/read'))) throw new Error('Method not in installed official schema');
const schema = JSON.parse(schemaText);
await writeFile(new URL('./quota-protocol-evidence.json',import.meta.url),JSON.stringify({ officialCliVersion:'0.162.1',
  command:'codex app-server generate-json-schema --out '+schemaDirectory,method:'account/rateLimits/read',
  responseSchemaSha256:createHash('sha256').update(schemaText).digest('hex'),requestParams:requestSchema.definitions.GetAccountRateLimitsParams,
  rateLimitWindow:schema.definitions.RateLimitWindow,rateLimitSnapshot:schema.definitions.RateLimitSnapshot },null,2)+'\n',{flag:'wx'});
const evidence = { kind:'official isolated read-only quota diagnostic',at:new Date().toISOString(),grant:'msg_4ca443835912',
  method:'account/rateLimits/read',params:{excludeResetCreditDetails:true},turnStarts:0,status:'unavailable',limits:[],ownedAdapterClosed:false };
let request;
const originalRequest = CodexTransport.prototype.request;
CodexTransport.prototype.request = function(method,params) {
  if(method === 'turn/start') { evidence.turnStarts++; throw new Error('Inference forbidden'); }
  request = originalRequest.bind(this);
  return originalRequest.call(this,method,params);
};
const provider = createCodexProvider({workspaceDir:'/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-i60r3t/data/codex-workspace'});
const window = value => value ? {usedPercent:value.usedPercent,windowDurationMins:value.windowDurationMins,resetsAt:value.resetsAt,
  resetsAtUtc:typeof value.resetsAt === 'number'?new Date(value.resetsAt*1000).toISOString():null}:null;
try {
  const connection = await provider.connect();
  if(!connection.status.connected) throw new Error('AUTH_REQUIRED');
  const result = await request(evidence.method,evidence.params);
  const entries = result.rateLimitsByLimitId?Object.entries(result.rateLimitsByLimitId):[['legacy',result.rateLimits]];
  evidence.limits = entries.map(([key,value])=>({key,limitId:value.limitId??null,limitName:value.limitName??null,
    normalModelSlug:value.normalModelSlug??null,rateLimitReachedType:value.rateLimitReachedType??null,spendControlReached:value.spendControlReached??null,
    primary:window(value.primary),secondary:window(value.secondary)}));
  evidence.status = 'measured';
} catch(error) { evidence.sanitizedErrorCategory = /^[A-Z][A-Z_]+$/.test(error.code??error.message)?error.code??error.message:'DIAGNOSTIC_UNAVAILABLE'; }
finally {
  await provider.close();evidence.ownedAdapterClosed = true;CodexTransport.prototype.request = originalRequest;
  evidence.note = 'No inference turns or auth/token/secret/config dump. No model, effort, budget or provider change; reserve fallback capability omitted. Availability/latency beyond measured quota remains unproven.';
  await writeFile(new URL('./official-quota-diagnostic.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
}
if(evidence.turnStarts) throw new Error('Inference guard violated');
console.log(JSON.stringify(evidence));
