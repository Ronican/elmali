import { appendFile, readFile } from 'node:fs/promises';

const state = JSON.parse(await readFile('/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-i60r3t/checkpoint.json','utf8'));
const record = Object.values(state.records).at(-1);
const evidence = { observationAt:new Date().toISOString(),caseId:record.caseId,mode:record.mode,phase:record.phase,
  status:record.status,runId:record.runId??null,providerIds:record.run?.providerIds??null,stop:state.stop??null,
  eventCounts:(record.artifacts?.events??[]).reduce((counts,event)=>{counts[event.type]=(counts[event.type]??0)+1;return counts;},{}) };
await appendFile(new URL('./public-provider-identities.jsonl',import.meta.url),JSON.stringify(evidence)+'\n');
console.log(JSON.stringify(evidence));
