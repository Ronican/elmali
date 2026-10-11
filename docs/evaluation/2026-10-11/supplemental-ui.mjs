import assert from 'node:assert/strict';
import { readFile, writeFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, expect } from '@playwright/test';
import { createApp } from '../../../server/app.ts';
import { hashCode, readArtifacts, readUiChecks, readUiHealth, readUiDuration } from '../../../scripts/music-evaluate.mjs';

const scenario = process.argv[2];
const scenarios = { 'dub-edit':['dub-techno','edit','msg_6ca677e1f5b3'], 'minimal-edit':['minimal-techno','edit','msg_f902befbe9dc'], 'detroit-initial':['detroit-techno','initial','msg_f902befbe9dc'], 'detroit-edit':['detroit-techno','edit','msg_f902befbe9dc'] };
assert(scenarios[scenario], 'Only four explicitly granted new calls');
assert.equal(process.env.ELMALI_CODEX_EVAL, '1'); assert.equal(process.env.ELMALI_AUDIO_EVAL, '1');
const directory='/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-i60r3t';
const recovery=process.argv[3]==='recovery';
if(recovery){assert.equal(scenario,'dub-edit');const previous=JSON.parse(await readFile(new URL('./supplemental-dub-edit.json',import.meta.url),'utf8'));assert.equal(previous.status,'failed');assert.equal(previous.commands.length,0);assert.equal(previous.cleanup.closed,true);assert.equal(previous.cleanup.allForegroundHeld,false);}
const artifact = new URL(`./supplemental-${scenario}${recovery?'-recovery':''}.json`, import.meta.url);
const checkpoint=JSON.parse(await readFile(directory+'/checkpoint.json','utf8'));
assert.equal(Object.keys(checkpoint.records).length,40); assert(!checkpoint.stop);
await assert.rejects(access(directory+'/evaluation.lock'), {code:'ENOENT'});
assert.throws(()=>execFileSync('lsof',['-nP','-iTCP:4318','-sTCP:LISTEN'],{stdio:'pipe'}), error=>error.status===1);
const [caseId,phase,grant]=scenarios[scenario];
const initial=checkpoint.records[`${caseId}:standard:initial`];
const fixture=JSON.parse(await readFile(new URL('../../../tests/fixtures/music-requests.json',import.meta.url),'utf8'));
const item=fixture.cases.find(item=>item.id===caseId);
let expected=initial.accepted;
if(scenario==='detroit-edit') {
  const prior=JSON.parse(await readFile(new URL('./supplemental-detroit-initial.json',import.meta.url),'utf8'));
  assert.equal(prior.status,'completed'); assert.equal(prior.cleanup.closed,true); expected=prior.accepted;
}
if(phase==='edit') assert(expected?.codeHash && expected.version);
const evidence={scenario,caseId,phase,grant,kind:'real public UI supplemental; original checkpoint immutable',directory,projectId:initial.projectId,pid:process.pid,
  command:`ELMALI_CODEX_EVAL=1 ELMALI_AUDIO_EVAL=1 node docs/evaluation/2026-10-11/supplemental-ui.mjs ${scenario}${recovery?' recovery':''}`,
  originalRunId:checkpoint.records[`${caseId}:standard:${phase}`]?.runId??initial.runId,source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  startedAt:new Date().toISOString(),status:'intent',request:item[phase],mode:'standard',model:null,effort:null,seed:null,listening:'pending_human_listening',steps:[],commands:[]};
await writeFile(artifact,JSON.stringify(evidence,null,2)+'\n',{flag:'wx'}); // One intent per grant; never replay a completed/failed call.
const save=()=>writeFile(artifact,JSON.stringify(evidence,null,2)+'\n');
let app,browser,context,page;
const snapshot=async()=>{const response=await context.request.get(`/api/projects/${initial.projectId}`);assert(response.ok());return response.json();};
const step=async(name,extra={})=>{evidence.steps.push({name,at:new Date().toISOString(),...extra});await save();};
try {
  app=await createApp({dev:true,port:4318,dataDir:directory+'/data'}); await app.listen({host:'127.0.0.1',port:4318});
  browser=await chromium.launch({headless:true}); evidence.chromium=browser.version();
  context=await browser.newContext({baseURL:'http://127.0.0.1:4318',viewport:{width:1440,height:1000}});
  page=await context.newPage();page.setDefaultTimeout(5000);
  await page.goto('/');const picker=page.getByLabel('Proje seçimi');await expect(picker).toBeEnabled();await picker.selectOption(initial.projectId);
  await expect(page.getByRole('status',{name:'Kayıt durumu',exact:true})).toHaveText('Kaydedildi');
  await page.getByRole('button',{name:'Standard',exact:true}).click();await expect(page.getByRole('status',{name:'Mod kayıt durumu',exact:true})).toContainText('kaydedildi');
  let current=await snapshot();evidence.input=current.draft;
  if(expected) { assert.equal(current.draft.codeHash,expected.codeHash);assert.equal(current.draft.version,expected.version);assert.equal(hashCode(current.draft.code),expected.codeHash); }
  await step('persisted input verified');
  const panel=page.locator('details').filter({has:page.locator('summary',{hasText:/^Kod ve ses kontrolleri$/})}).first();await panel.locator('summary').first().click();
  const transport=page.getByRole('status',{name:'Ses durumu',exact:true});
  const inspect=async(label,apply=false)=>{
    await page.getByRole('button',{name:'Çalışma kodunu kontrol et',exact:true}).click();
    await expect.poll(async()=>Object.values(readUiChecks(await panel.locator(':scope > ul > li').allTextContents())).slice(0,3).every(check=>check.status==='passed'),{timeout:10000}).toBe(true);
    if(apply) {
      await expect(page.getByRole('button',{name:'Uygula',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Uygula',exact:true}).click();
      await expect(transport).toContainText(`Bekleyen sürüm Taslak v${evidence.accepted.version}`);await step('actual Apply queued',{transport:await transport.textContent()});
      await expect(transport).toContainText(`Çalan sürüm Taslak v${evidence.accepted.version}`,{timeout:10000});await expect(transport).toContainText('Bekleyen sürüm —');await step('actual bar committed',{transport:await transport.textContent()});
    } else {await page.getByRole('button',{name:'Play',exact:true}).click();await expect(transport).toContainText('Ses çalıyor');}
    await expect.poll(async()=>readUiHealth(await panel.textContent()),{timeout:10000}).not.toBeNull();
    const text=await transport.textContent();const health=readUiHealth(await panel.textContent());assert.equal(health.status,'passed');
    const checks=readUiChecks(await panel.locator(':scope > ul > li').allTextContents());assert(Object.values(checks).every(check=>check.status==='passed'));
    const bpm=Number(text.match(/BPM (\d+(?:\.\d+)?)/)?.[1]);assert.equal(bpm,item.bpm);
    const duration=readUiDuration(await page.getByLabel('Döngü süresi',{exact:true}).textContent(),item.durationSeconds,item.bpm);assert.equal(duration.status,'passed');
    evidence[label]={checks,health,transport:text,bpm,duration,source:'actual public DOM; four-second measured window'};await step(label);
  };
  if(scenario==='dub-edit') await inspect('initialListening');
  await page.getByLabel('Mesajınız').fill(item[phase]);
  const responsePromise=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().endsWith(`/api/projects/${initial.projectId}/runs`));
  await page.getByRole('button',{name:'Gönder',exact:true}).click();const response=await responsePromise;
  evidence.commands.push({operation:'generation',request:response.request().postDataJSON(),response:await response.json(),status:response.status(),at:new Date().toISOString()});
  assert(response.ok());evidence.runId=evidence.commands[0].response.runId;assert(evidence.runId);await step('one new generation requested');
  const bound=Date.now()+240000;
  while(true) {
    assert(Date.now()<bound,'Host response guard exceeded; production budget unchanged');current=await snapshot();evidence.run=current.runs.find(run=>run.id===evidence.runId);assert(evidence.run);
    evidence.artifacts=readArtifacts(directory+'/data/elmali.sqlite',initial.projectId,evidence.runId);await save();
    if(['completed','failed','cancelled','interrupted'].includes(evidence.run.status)) break;
    await delay(500);
  }
  assert.equal(evidence.run.status,'completed',evidence.run.finishReason);if(phase==='edit'){assert.equal(evidence.run.inputSnapshot.codeHash,expected.codeHash);assert.equal(evidence.run.inputSnapshot.draftVersion,expected.version);}
  evidence.proposal=current.proposals.find(proposal=>proposal.runId===evidence.runId);assert(evidence.proposal);evidence.messages=current.messages.filter(message=>message.runId===evidence.runId);
  await expect(page.getByRole('textbox',{name:'Önerilen kod',exact:true})).toBeVisible();await step('real proposal and rendered diff',{diffLegend:await page.locator('.diff-legend').textContent(),hunkCount:await page.getByLabel('Değişiklik kararları').locator(':scope > div').count()});
  const decisionPromise=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().endsWith(`/api/proposals/${evidence.proposal.id}/decisions`));
  await page.getByRole('button',{name:'Tümünü kabul et',exact:true}).click();const decision=await decisionPromise;evidence.commands.push({operation:'accept_all',request:decision.request().postDataJSON(),response:await decision.json(),status:decision.status()});assert(decision.ok());
  await expect(page.getByRole('status',{name:'Kayıt durumu',exact:true})).toHaveText('Kaydedildi');current=await snapshot();evidence.accepted=current.draft;
  assert.equal(current.draft.codeHash,hashCode(evidence.proposal.candidateCode));assert.equal(current.draft.code,evidence.proposal.candidateCode);await step('accepted persisted exact proposal');
  await inspect('acceptedListening',scenario==='dub-edit');
  await page.getByRole('button',{name:'Stop',exact:true}).click();await expect(transport).toContainText('Ses duruyor');await step('actual Stop');
  await page.reload();await expect(transport).toContainText('Ses duruyor');await expect(transport).toContainText('Bekleyen sürüm —');await step('reload silent');evidence.status='completed';
} catch(error){evidence.status='failed';evidence.error={name:error.name,message:error.message};}
finally {
  try { if(page&&!page.isClosed()) await page.getByRole('button',{name:'Stop',exact:true}).click({timeout:2000}); }
  catch(error){evidence.stopCleanupError=error.message;}
  try {await context?.close();await browser?.close();await app?.close();evidence.cleanup={closed:true};}
  catch(error){evidence.cleanup={closed:false,error:error.message};}
  const db=new DatabaseSync(directory+'/data/elmali.sqlite',{readOnly:true});
  try {const runs=db.prepare('SELECT data FROM runs').all().map(row=>JSON.parse(row.data));evidence.cleanup.allForegroundHeld=runs.some(run=>run.foregroundHeld);if(evidence.runId){evidence.finalRun=runs.find(run=>run.id===evidence.runId);evidence.artifacts=readArtifacts(directory+'/data/elmali.sqlite',initial.projectId,evidence.runId);}}
  finally {db.close();}
  evidence.finishedAt=new Date().toISOString();evidence.wallMs=Date.parse(evidence.finishedAt)-Date.parse(evidence.startedAt);await save();
}
assert.equal(evidence.cleanup.closed,true);assert.equal(evidence.cleanup.allForegroundHeld,false);
console.log(JSON.stringify({scenario,status:evidence.status,error:evidence.error,runId:evidence.runId,acceptedHash:evidence.accepted?.codeHash,cleanup:evidence.cleanup}));process.exitCode=evidence.status==='completed'?0:1;
