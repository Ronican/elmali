import { access, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { readArtifacts } from '../../../scripts/music-evaluate.mjs';

const [directory, name, rawPid, rawExit, action, grant = 'msg_ad2c65b0e8a9'] = process.argv.slice(2);
if (!directory?.startsWith('/private/var/folders/') || !/^corrected-attempt-\d+$/.test(name ?? '') || !/^\d+$/.test(rawPid ?? '') || !['--run','--resume'].includes(action)) throw new Error('Invalid owned capture arguments');
const owned = JSON.parse(await readFile(join(directory,'owned-session.json'),'utf8'));
if (owned.kind !== 'product' || owned.port !== 4318 || owned.dataDir !== join(directory,'data')) throw new Error('Ownership mismatch');
try { process.kill(Number(rawPid),0); throw new Error('Evaluation still alive'); } catch(error) { if(error.code !== 'ESRCH') throw error; }
try { await access(join(directory,'evaluation.lock')); throw new Error('Evaluation lock present'); } catch(error) { if(error.code !== 'ENOENT') throw error; }
try { execFileSync('lsof',['-nP','-iTCP:4318','-sTCP:LISTEN'],{stdio:'pipe'}); throw new Error('Port still held'); } catch(error) { if(error.status !== 1) throw error; }
const state = JSON.parse(await readFile(join(directory,'checkpoint.json'),'utf8'));
if(state.teardown?.status === 'unconfirmed' || state.stop === 'CLEANUP_UNCONFIRMED') throw new Error('Cleanup unconfirmed');
const output = resolve(new URL('.',import.meta.url).pathname,name);
const database = new DatabaseSync(join(owned.dataDir,'elmali.sqlite'),{readOnly:true});
let runs;
try {
  runs = database.prepare('SELECT data FROM runs').all().map(row=>JSON.parse(row.data));
  if(runs.some(run=>run.foregroundHeld)) throw new Error('Foreground still held');
} finally { database.close(); }
const metrics = Object.values(state.records).map(record=>({ caseId:record.caseId,mode:record.mode,phase:record.phase,status:record.status,reason:record.reason??null,
  runId:record.runId??null,providerIds:record.run?.providerIds??null,commands:record.commands??null,timing:record.timing??null,requested:record.request,
  accepted:record.accepted?{version:record.accepted.version,codeHash:record.accepted.codeHash}:null,validation:record.validation??null,
  eventCounts:(record.artifacts?.events??[]).reduce((counts,event)=>{counts[event.type]=(counts[event.type]??0)+1;return counts;},{}) }));
const receipt = { taskId:'task_5f86e4be84c4',dispatchId:'ctx_fd5282b86dce',grant,
  command:`ELMALI_CODEX_EVAL=1 ELMALI_AUDIO_EVAL=1 node scripts/music-evaluate.mjs ${action}${action === '--resume'?' '+directory:''}`,
  directory,port:4318,pid:Number(rawPid),gitHead:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),checkpointInitialGitHead:state.provenance.gitHead,sourceFix:'04aad21375c3a553930629a963a088465d2be2fb',exitCode:Number(rawExit),
  stop:state.stop??null,stopHistory:state.stopHistory??[],outcomeRecordedAt:new Date().toISOString(),
  latestRecord:metrics.at(-1),assessment:metrics.reduce((counts,record)=>{counts[record.status]=(counts[record.status]??0)+1;return counts;},{}),
  cleanup:{evaluationPid:'exited ESRCH',evaluationLock:'absent',listener4318:'absent',allForegroundHeld:false,driverTeardownUncertainty:state.teardown??null},
  sessionNote:'Each resume launches a new owned app/browser/provider session; checkpoint initial setup provenance is not assumed to describe subsequent sessions. Historic selected model/effort remain unpersisted.' };
const last = Object.values(state.records).at(-1);
if (last?.runId) {
  const finalRun = runs.find(run=>run.id===last.runId);
  receipt.finalPersistedRun = { status:finalRun.status,finishReason:finalRun.finishReason,foregroundHeld:finalRun.foregroundHeld,providerIds:finalRun.providerIds,metrics:finalRun.metrics };
  receipt.finalChildTaskEvents = readArtifacts(join(owned.dataDir,'elmali.sqlite'),last.projectId,last.runId).events
    .filter(event=>event.type==='task.updated'&&event.data.name!=='Üretim').map(event=>({at:event.at,...event.data}));
}
await writeFile(output+'-receipt.json',JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({output,stop:state.stop??null,assessment:receipt.assessment,latest:receipt.latestRecord,cleanup:receipt.cleanup}));
