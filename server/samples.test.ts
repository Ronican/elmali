import Fastify from 'fastify';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createStore } from './store.ts';
import { registerSampleRoutes } from './samples.ts';
import { registerLocalSession } from './local-session.ts';
const cleanup: (() => unknown | Promise<unknown>)[] = [];
afterEach(async () => { for (const fn of cleanup.splice(0).reverse()) await fn(); });
async function fixture() {
 const dir = mkdtempSync(join(tmpdir(), 'elmali-samples-')); cleanup.push(() => rmSync(dir, {recursive:true,force:true}));
 const store = createStore({dataDir:dir}); cleanup.push(() => store.close());
 const app = Fastify(); registerLocalSession(app,{origin:'http://127.0.0.1:4327'}); registerSampleRoutes(app,{store}); cleanup.push(() => app.close());
 const session = await app.inject({url:'/api/session',headers:{host:'127.0.0.1:4327'}});
 const headers = {host:'127.0.0.1:4327',cookie:String(session.headers['set-cookie']).split(';')[0],'x-csrf-token':session.json().csrfToken};
 const p = store.createProject({commandId:'p',name:'sample'});
 const draft = store.writeDraft(p.project.id,{commandId:'d',expectedVersion:0,code:'setcpm(126/4); note("c2").s("sine").gain(0.2)'});
 const payload = {commandId:'save',projectId:p.project.id,expectedDraftVersion:draft.version,name:'Gece bası',kind:'bass',durationSeconds:30};
 return {app,store,headers,payload,dir};
}
it('saves immutable library snapshots, retries once, and survives database reopen', async () => {
 const {app,headers,payload,store,dir} = await fixture();
 const saved = await app.inject({method:'POST',url:'/api/samples',headers,payload}); expect(saved.statusCode).toBe(201);
 expect(saved.json()).toMatchObject({name:'Gece bası',kind:'bass',code:expect.stringContaining('126')});
 expect((await app.inject({method:'POST',url:'/api/samples',headers,payload})).json()).toEqual(saved.json());
 store.writeDraft(payload.projectId,{commandId:'edit',expectedVersion:1,code:'changed'});
 expect((await app.inject({url:'/api/samples',headers})).json()).toHaveLength(1);
 const second = createStore({dataDir:dir}); try { expect(second.transaction(db => JSON.parse(db.prepare('SELECT data FROM samples').get()!.data as string).code)).toContain('126'); } finally { second.close(); }
 expect((await app.inject({method:'POST',url:'/api/samples',headers,payload:{...payload,commandId:'stale'}})).statusCode).toBe(409);
 expect((await app.inject({method:'POST',url:'/api/samples',headers,payload:{...payload,name:'different'}})).statusCode).toBe(409);
});
it('rejects invalid metadata and unauthenticated library access', async () => {
 const {app,headers,payload} = await fixture();
 for (const patch of [{kind:'unknown'},{name:''},{durationSeconds:1000},{extra:true}]) expect((await app.inject({method:'POST',url:'/api/samples',headers,payload:{...payload,...patch}})).statusCode).toBe(400);
 expect((await app.inject({url:'/api/samples',headers:{host:headers.host}})).statusCode).toBe(401);
 expect((await app.inject({url:'/api/samples',headers})).json()).toEqual([]);
});
it('v3 upgrade backs up old data and rolls back a failed schema change', async () => {
 const {store,dir} = await fixture();
 store.transaction(db=>{db.exec('DROP TABLE samples; DELETE FROM schema_migrations WHERE version=4; PRAGMA user_version=3;');});
 const upgraded=createStore({dataDir:dir});try {expect(upgraded.listProjects()).toHaveLength(1);expect(upgraded.transaction(db=>db.prepare('PRAGMA user_version').get()?.user_version)).toBe(4);}finally{upgraded.close();}
 const {readdirSync}=await import('node:fs'); const {DatabaseSync}=await import('node:sqlite');
 const backup=readdirSync(dir).find(name=>name.startsWith('pre-migration-v3-'))!;expect(backup).toBeTruthy();
 const old=new DatabaseSync(join(dir,backup),{readOnly:true});try{expect(old.prepare('PRAGMA user_version').get()?.user_version).toBe(3);expect(old.prepare('SELECT count(*) AS n FROM projects').get()?.n).toBe(1);}finally{old.close();}
 store.transaction(db=>{db.exec('DELETE FROM schema_migrations WHERE version=4; PRAGMA user_version=3;');});
 expect(()=>createStore({dataDir:dir})).toThrow();
 expect(store.transaction(db=>db.prepare('PRAGMA user_version').get()?.user_version)).toBe(3);
});
it('persists exact WAV bytes and waveform through backup/restore, rejects malformed audio', async () => {
 const {app,headers,payload,store,dir} = await fixture();
 const {encodeWav}=await import('../src/audio/wav.ts');
 const pcm=new Float32Array(44100*30).fill(0.1);const wav=Buffer.from(encodeWav([pcm,pcm],44100));
 const saved=await app.inject({method:'POST',url:'/api/samples',headers,payload:{...payload,audioBase64:wav.toString('base64'),bpm:128,bars:16}});
 expect(saved.statusCode).toBe(201);expect(saved.json()).toMatchObject({hasAudio:true,bpm:128,bars:16,waveform:expect.any(Array)});
 const downloaded=await app.inject({url:`/api/samples/${saved.json().id}/audio`,headers});expect(downloaded.rawPayload.equals(wav)).toBe(true);
 const backupDir=dir+'-backup';const restoreDir=dir+'-restore';cleanup.push(()=>rmSync(backupDir,{recursive:true,force:true}),()=>rmSync(restoreDir,{recursive:true,force:true}));
 const path=await store.backupTo(backupDir);const {restoreBackup}=await import('./store.ts');const restored=await restoreBackup({backupPath:path,dataDir:restoreDir});
 try{expect(restored.transaction(db=>Buffer.from(db.prepare('SELECT audio FROM samples').get()!.audio as Uint8Array)).equals(wav)).toBe(true);}finally{restored.close();}
 expect((await app.inject({method:'POST',url:'/api/samples',headers,payload:{...payload,commandId:'bad',audioBase64:'YQ=='}})).statusCode).toBe(400);
});
