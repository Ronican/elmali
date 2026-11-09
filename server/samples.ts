import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { assertId, assertText, assertVersion, StoreError, codeHash, type Store } from './store.ts';
import { sampleKinds, type LibrarySample, type SaveSample } from '../shared/samples.ts';
import { ENGINE_VERSION, SAMPLE_MANIFEST_VERSION } from '../src/audio/events.ts';
export function registerSampleRoutes(app: FastifyInstance, {store}: {store:Store}) {
 app.register(async routes => {
  routes.setErrorHandler((error, _request, reply) => {
   const known = error instanceof StoreError;
   reply.code(known ? error.statusCode : 500).send({error:{code:known ? error.code : 'INTERNAL_ERROR',message:known ? error.message : 'Sample kaydedilemedi.',retryable:!known}});
  });
  routes.get<{Params:{id:string}}>('/api/samples/:id/audio', async (request,reply) => {
   assertId(request.params.id);
   const row=store.transaction(db=>db.prepare('SELECT audio FROM samples WHERE id=?').get(request.params.id));
   if(!row?.audio) throw new StoreError(404,'VALIDATION_FAILED','Kaydedilmiş ses dosyası yok.');
   return reply.type('audio/wav').header('Content-Disposition','attachment; filename="elmali-sample.wav"').send(Buffer.from(row.audio as Uint8Array));
  });
  routes.get('/api/samples', async () => store.transaction(db => db.prepare('SELECT data FROM samples ORDER BY rowid DESC').all().map(row => JSON.parse(row.data as string) as LibrarySample)));
  routes.post('/api/samples', {bodyLimit: 24 * 1024 * 1024}, async (request, reply) => {
   const input = request.body as SaveSample;
   if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['commandId','projectId','expectedDraftVersion','name','kind','durationSeconds','audioBase64','bpm','bars'].includes(key))) throw new StoreError(400,'VALIDATION_FAILED','Sample alanları geçersiz.');
   assertId(input.commandId); assertId(input.projectId); assertVersion(input.expectedDraftVersion); assertText(input.name,256);
   if (!input.name.trim() || !Object.hasOwn(sampleKinds,input.kind) || !Number.isFinite(input.durationSeconds) || input.durationSeconds < 30 || input.durationSeconds > 90) throw new StoreError(400,'VALIDATION_FAILED','Sample adı, türü veya süresi geçersiz.');
   if (input.bpm !== undefined && (!Number.isFinite(input.bpm) || input.bpm < 40 || input.bpm > 240)) throw new StoreError(400,'VALIDATION_FAILED','Tempo geçersiz.');
   if (input.bars !== undefined && (!Number.isSafeInteger(input.bars) || input.bars < 1 || input.bars > 90)) throw new StoreError(400,'VALIDATION_FAILED','Ölçü sayısı geçersiz.');
   let audio: Buffer | null = null; let waveform: number[] | undefined;
   if (input.audioBase64 !== undefined) {
    if (typeof input.audioBase64 !== 'string' || input.audioBase64.length > 22 * 1024 * 1024 || !/^[A-Za-z0-9+/]*={0,2}$/.test(input.audioBase64)) throw new StoreError(400,'VALIDATION_FAILED','Ses verisi geçersiz.');
    audio = Buffer.from(input.audioBase64,'base64');
    if (audio.length < 44 || audio.length > 16*1024*1024 || audio.toString('ascii',0,4)!=='RIFF' || audio.toString('ascii',8,12)!=='WAVE' || audio.readUInt32LE(16)!==16 || audio.readUInt16LE(20)!==1 || audio.readUInt16LE(22)!==2 || audio.readUInt32LE(24)!==44100 || audio.readUInt16LE(34)!==16 || audio.toString('ascii',36,40)!=='data' || audio.readUInt32LE(40)!==audio.length-44 || (audio.length-44)%4!==0) throw new StoreError(400,'VALIDATION_FAILED','44.1 kHz stereo PCM WAV gerekli.');
    const actual = (audio.length-44)/176400;
    if(actual<30 || actual>90.001 || Math.abs(actual-input.durationSeconds)>6) throw new StoreError(400,'VALIDATION_FAILED','Ses süresi uyuşmuyor.');
    if (input.bpm !== undefined && input.bars !== undefined && Math.abs(actual-input.bars*240/input.bpm)>0.001) throw new StoreError(400,'VALIDATION_FAILED','Ses ve ölçü süresi uyuşmuyor.');
    waveform = Array.from({length:80},(_,bucket)=>{
      const frames=(audio!.length-44)/4;const start=Math.floor(bucket*frames/80);const end=Math.floor((bucket+1)*frames/80);let peak=0;
      for(let i=start;i<end;i++)peak=Math.max(peak,Math.abs(audio!.readInt16LE(44+i*4))/32768,Math.abs(audio!.readInt16LE(46+i*4))/32768);
      return Math.round(peak*1000)/1000;
    });
   }
   const value = store.command(input.commandId,{operation:'saveSample',...input,audioBase64:audio ? codeHash(audio.toString('base64')) : null}, db => {
    const {draft} = store.getProject(input.projectId);
    if (draft.version !== input.expectedDraftVersion) throw new StoreError(409,'VERSION_CONFLICT','Taslak değişti; sample kaydını yeniden hazırlayın.');
    if (!draft.code.trim()) throw new StoreError(400,'VALIDATION_FAILED','Önce sample kodu oluşturun.');
    const sample: LibrarySample = {bpm:input.bpm,bars:input.bars,hasAudio:!!audio,...(waveform ? {waveform}:{}),id:randomUUID(),name:input.name.trim(),kind:input.kind,projectId:input.projectId,code:draft.code,codeHash:draft.codeHash,durationSeconds:audio ? (audio.length-44)/176400 : input.durationSeconds,engineVersion:ENGINE_VERSION,sampleManifestVersion:SAMPLE_MANIFEST_VERSION,createdAt:new Date().toISOString()};
    db.prepare('INSERT INTO samples VALUES (?,?,?)').run(sample.id,JSON.stringify(sample),audio); return sample;
   });
   return reply.code(201).send(value);
  });
 });
}
