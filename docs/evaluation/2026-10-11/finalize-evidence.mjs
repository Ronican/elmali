import assert from 'node:assert/strict';
import { access, readFile, writeFile, copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { readArtifacts } from '../../../scripts/music-evaluate.mjs';

const directory='/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-i60r3t';
const output=new URL('./final/',import.meta.url);
await assert.rejects(access(directory+'/evaluation.lock'),{code:'ENOENT'});
assert.throws(()=>execFileSync('lsof',['-nP','-iTCP:4318','-sTCP:LISTEN'],{stdio:'pipe'}),error=>error.status===1);
const db=new DatabaseSync(directory+'/data/elmali.sqlite',{readOnly:true});
let runs;
try {runs=db.prepare('SELECT data FROM runs').all().map(row=>JSON.parse(row.data));assert(runs.every(run=>!run.foregroundHeld));}
finally {db.close();}
const state=JSON.parse(await readFile(directory+'/checkpoint.json','utf8'));
assert.equal(Object.keys(state.records).length,40);assert(!state.stop);assert(Object.values(state.records).every(record=>['completed','failed','blocked'].includes(record.status)));
const supplements=[];
for(const name of ['dub-edit','dub-edit-recovery','minimal-edit','detroit-initial','detroit-edit']) {
  try {const item=JSON.parse(await readFile(new URL(`./supplemental-${name}.json`,import.meta.url),'utf8'));assert.notEqual(item.status,'intent');assert.equal(item.cleanup.closed,true);assert.equal(item.cleanup.allForegroundHeld,false);supplements.push(item);}
  catch(error){if(error.code!=='ENOENT') throw error;}
}
const metrics=Object.values(state.records).map(record=>{
  const run=runs.find(run=>run.id===record.runId);
  const events=run?readArtifacts(directory+'/data/elmali.sqlite',record.projectId,run.id).events:[];
  const tasks={};for(const event of events.filter(event=>event.type==='task.updated')) tasks[event.data.taskId]={at:event.at,...event.data};
  const start=events.find(event=>event.type==='run.started')?.at;
  const valid=events.find(event=>event.type==='validation.updated'&&['syntax','runtime','sample'].every(key=>event.data.checks?.[key]?.status==='passed'));
  const ready=events.find(event=>event.type==='proposal.ready');
  return {caseId:record.caseId,mode:record.mode,phase:record.phase,assessment:record.status,reason:record.reason??null,
    projectId:record.projectId??null,runId:run?.id??null,nativeStatus:run?.status??'not_run',finishReason:run?.finishReason??null,
    source:!run?null:record.provenance?.gitHead??(record.mode==='fast'||['detroit-techno','dub-techno'].includes(record.caseId)?'2037058fbb1fc4814590e60033c0e7f109ddb0d2':'59bcff2677b896706d23a5373fb831269b67740f'),
    sourceBasis:record.provenance?'persisted record provenance':'explicit launch receipts; blocked phases have no execution source',
    providerIds:run?.providerIds??null,model:null,effort:null,seed:null,
    metrics:run?.metrics??null,runnerTiming:record.timing??null,
    timingNote:'Runner total on success stops before acceptance/audio inspection; server Run.metrics is production wall/wait/active. Whole supplemental phase wall is separate.',
    firstValidPreparedCandidate:valid?{at:valid.at,sinceRunStartMs:Date.parse(valid.at)-Date.parse(start),codeHash:valid.data.codeHash}:null,
    firstProposal:ready?{at:ready.at,sinceRunStartMs:Date.parse(ready.at)-Date.parse(start),codeHash:record.codeHash}:null,
    eventCounts:events.reduce((counts,event)=>{counts[event.type]=(counts[event.type]??0)+1;return counts;},{}),
    finalTasks:Object.values(tasks),accepted:record.accepted?{version:record.accepted.version,codeHash:record.accepted.codeHash}:null,
    sourceIds:record.sourceIds??[],checks:record.validation??null,commands:record.commands??null,
    repairValidationAttempts:events.filter(event=>event.type==='validation.updated').map(event=>({at:event.at,...event.data})),
    finalForegroundHeld:run?.foregroundHeld??false};
});
const counts=items=>items.reduce((result,item)=>{result[item]=(result[item]??0)+1;return result;},{});
const attempted=metrics.filter(item=>item.runId);
const supplementalCalls=supplements.filter(item=>item.runId);
const summary={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),original:{planned:40,actualCalls:2,failed:2,completed:0,blocked:1,unattempted:37},
  corrected:{planned:40,actualCalls:attempted.length,assessment:counts(metrics.map(item=>item.assessment)),native:counts(attempted.map(item=>item.nativeStatus)),
    byMode:Object.fromEntries(['fast','standard'].map(mode=>[mode,counts(metrics.filter(item=>item.mode===mode).map(item=>item.assessment))]))},
  supplemental:{actualCalls:supplementalCalls.length,status:counts(supplementalCalls.map(item=>item.status)),setupFailures:supplements.filter(item=>!item.runId).length},
  allActualGenerationRequests:2+attempted.length+supplementalCalls.length,productionBudgetsMs:{fast:60000,standard:180000},
  listening:'pending_human_listening',musicalJudgment:'unproven',model:'Per-Run model/effort metadata unavailable; safe official configuration diagnostics observed configured/selected gpt-6-astra/xhigh after fix, not historical turn proof.',
  cleanup:{appBrowserProviderClosed:true,listener4318:'absent',evaluationLock:'absent',allForegroundHeld:false},
  mainDatabase:directory+'/data/elmali.sqlite',originalDatabase:'/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-M6ULz3/data/elmali.sqlite'};
assert.equal(attempted.length,27);assert.equal(summary.corrected.assessment.completed,13);assert(supplementalCalls.length<=4);
await mkdir(output); // Exclusive final archive, once only.
for(const file of ['checkpoint.json','listening-package.json','summary.json','owned-session.json']) await copyFile(directory+'/'+file,new URL(file,output),constants.COPYFILE_EXCL);
const archive=new DatabaseSync(directory+'/data/elmali.sqlite',{readOnly:true});
try {archive.prepare('VACUUM INTO ?').run(new URL('elmali.sqlite',output).pathname);} finally {archive.close();}
await writeFile(new URL('metrics.json',output),JSON.stringify({summary,metrics,supplemental:supplements.map(item=>({scenario:item.scenario,status:item.status,error:item.error??null,
  source:item.source,grant:item.grant,projectId:item.projectId,originalRunId:item.originalRunId,runId:item.runId??null,
  command:item.command??`ELMALI_CODEX_EVAL=1 ELMALI_AUDIO_EVAL=1 node docs/evaluation/2026-10-11/supplemental-ui.mjs ${item.scenario}${item.scenario==='dub-edit'&&item.runId?' recovery':''}`,
  nativeStatus:item.finalRun?.status??'not_run',finishReason:item.finalRun?.finishReason??null,providerIds:item.finalRun?.providerIds??null,metrics:item.finalRun?.metrics??null,
  wholePhaseWallMs:item.wallMs,commands:item.commands,inputHash:item.input?.codeHash??null,accepted:item.accepted?{version:item.accepted.version,codeHash:item.accepted.codeHash}:null,
  initialListening:item.initialListening??null,acceptedListening:item.acceptedListening??null,steps:item.steps,cleanup:item.cleanup,
  sourceIds:[...new Set((item.messages??[]).flatMap(message=>message.sourceIds))],finalTasks:Object.values((item.artifacts?.events??[]).filter(event=>event.type==='task.updated').reduce((tasks,event)=>{tasks[event.data.taskId]={at:event.at,...event.data};return tasks;},{}))}))},null,2)+'\n',{flag:'wx'});
await writeFile(new URL('failure-table.md',output),'| Case | Mode | Phase | Harness | Native | Reason | Run |\n| --- | --- | --- | --- | --- | --- | --- |\n'+metrics.filter(item=>item.assessment!=='completed').map(item=>`| ${item.caseId} | ${item.mode} | ${item.phase} | ${item.assessment} | ${item.nativeStatus} | ${item.reason??'initial not completed'} | ${item.runId??'not_run'} |`).join('\n')+'\n',{flag:'wx'});
const files=[];
const walk=async(base,prefix='')=>{for(const item of await readdir(base,{withFileTypes:true})){const relative=prefix+item.name;if(relative.startsWith('corrected-attempt-01/'))continue;const path=new URL(item.name+(item.isDirectory()?'/':''),base);if(item.isDirectory()) await walk(path,relative+'/');else {const info=await stat(path);files.push({path:relative,bytes:info.size,sha256:createHash('sha256').update(await readFile(path)).digest('hex'),git:relative.endsWith('.sqlite')?'ignored; local durable artifact':'reviewable artifact'});}}};
await walk(new URL('./',import.meta.url));await writeFile(new URL('artifact-index.json',output),JSON.stringify({createdAt:new Date().toISOString(),directory,files},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(summary));
