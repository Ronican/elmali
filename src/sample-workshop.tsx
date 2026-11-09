import { activeRun } from './events';
import { useEffect, useRef, useState } from 'react';
import { sampleKinds, samplePrompt, type LibrarySample, type SampleKind, type SaveSample } from '../shared/samples';
import { ApiFailure, type StudioApi } from './api';
import type { createProjectState } from './project-state';
import type { StudioTransport } from './transport';

type Studio = ReturnType<typeof createProjectState>;
export function SampleWorkshop({api,studio,transport,onStudio}: {api:StudioApi;studio:Studio;transport:StudioTransport;onStudio:()=>void}) {
 const [loading,setLoading] = useState(true);
 const [items,setItems] = useState<LibrarySample[]>([]);
 const [name,setName] = useState(''); const [prompt,setPrompt] = useState('');
 const [kind,setKind] = useState<SampleKind>('percussion'); const [bpm,setBpm] = useState(126);
 const [seconds,setSeconds] = useState(30); const [query,setQuery] = useState('');
 const [filter,setFilter] = useState('all'); const [busy,setBusy] = useState(false); const [message,setMessage] = useState('');
 const pending = useRef<SaveSample | null>(null);
 const state = studio.getState();
 useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(busy||pending.current)event.preventDefault();};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[busy]);
 async function work(fn:()=>Promise<void>) { setBusy(true);setMessage('');try {await fn();} catch(error) {setMessage(error instanceof Error ? ({SILENT_SAMPLE:'Üretilen ses sessiz; kütüphaneye kaydedilmedi.',AUDIO_OWNED_BY_ANOTHER_TAB:'Başka bir sekme ses çalıyor. O sekmede Stop seçip tekrar dinleyin.'}[error.message] ?? error.message) : 'İşlem tamamlanamadı.');} finally {setBusy(false);} }
 useEffect(() => {let live=true;void api.samples().then(values=>{if(live)setItems(values);}).catch(error=>{if(live)setMessage(error.message);}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[api]);
 async function save() {
  await studio.flush();
  const current=studio.getState(); if(!current.snapshot || !current.save?.code.trim()) throw new Error('Önce bir sample üretip öneriyi kabul edin.');
  if (!pending.current) {
   const rendered=await transport.exportSample({code:current.save.code,durationSeconds:seconds});
   const bytes=new Uint8Array(rendered.wav);let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
   pending.current = {bpm:rendered.bpm,bars:rendered.bars,audioBase64:btoa(binary),commandId:crypto.randomUUID(),projectId:current.snapshot.project.id,expectedDraftVersion:current.save.version,name:name.trim() || current.snapshot.project.name,kind,durationSeconds:seconds};
  }
  let saved: LibrarySample;
  try {saved = await api.saveSample(pending.current);} catch(error) {if(error instanceof ApiFailure && error.status>=400 && error.status<500)pending.current=null;throw error;}
  pending.current=null;
  setItems(previous=>[saved,...previous.filter(item=>item.id!==saved.id)]);setMessage('Kütüphaneye kaydedildi. Ses dosyası ve düzenlenebilir kaynak kod saklandı.');
 }
 const disabled=busy || transport.getState().busy || state.snapshot?.runs.some(activeRun) || state.busy || !!state.pendingRestore || !!state.pendingDecision;
 const visible=items.filter(item=>(filter==='all'||item.kind===filter)&&item.name.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));
 return <section className="sample-workshop" aria-label="Sample Atölyesi">
  <div className="panel sample-create"><div className="panel-header"><div><h2>Sample Atölyesi</h2><p>Bir ses fikrini bağımsız bir döngüye dönüştür.</p></div><span className="muted">Yerel Strudel motoru</span></div>
   <form onSubmit={event=>{event.preventDefault();void work(async()=>{
    await studio.create(`Sample · ${name.trim() || sampleKinds[kind]}`.slice(0,64));
    await studio.generate(samplePrompt(prompt,kind,bpm,seconds));onStudio();
   });}}>
    <label>Sample adı<input value={name} maxLength={64} onChange={e=>setName(e.target.value)} placeholder="Örn. Metalik gece perküsyonu" /></label>
    <label>Ses tarifi<textarea value={prompt} maxLength={2000} onChange={e=>setPrompt(e.target.value)} placeholder="Metalik perküsyon, hafif swing; her dört ölçüde küçük bir değişim…" required /></label>
    <div className="sample-options"><label>Tür<select aria-label="Tür" value={kind} onChange={e=>setKind(e.target.value as SampleKind)}>{Object.entries(sampleKinds).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    <label>BPM<input type="number" min={40} max={240} value={bpm} onChange={e=>setBpm(Number(e.target.value))} required /></label>
    <label>Yaklaşık süre<select value={seconds} onChange={e=>setSeconds(Number(e.target.value))}><option value={30}>30 saniye</option><option value={60}>60 saniye</option><option value={90}>90 saniye</option></select></label></div>
    <p className="muted">Süre tam ölçüye hizalanır. Üretim ayrı bir projede açılır; öneriyi kabul ettikten sonra buradan kütüphaneye kaydedebilirsin.</p>
    <button className="primary" disabled={disabled||!prompt.trim()} type="submit">Yeni sample üret</button>
    <button type="button" disabled={disabled||!state.save?.code.trim()} onClick={()=>void work(save)}>{pending.current?'Kütüphane kaydını yeniden dene':'Çalışma kodunu kütüphaneye kaydet'}</button>
   </form>
  </div>
  {message&&<p role="status" className="sample-message">{message}</p>}
  <section className="sample-library" aria-label="Sample kütüphanem"><div className="sample-library-heading"><div><h2>Kütüphanem <span className="muted">{items.length}</span></h2><p>Kaydettiğin döngüler tüm projelerinde kullanılabilir.</p></div>
   <button disabled={disabled} onClick={()=>void work(async()=>{setItems(await api.samples());})}>Kütüphaneyi yenile</button><label>Sample ara<input type="search" value={query} onChange={e=>setQuery(e.target.value)} /></label><label>Tür filtresi<select aria-label="Tür filtresi" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tümü</option>{Object.entries(sampleKinds).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>
   {loading&&<p role="status">Kütüphane yükleniyor…</p>}
   {!loading&&!visible.length&&<div className="panel sample-empty">{items.length?'Aramana uygun sample bulunamadı.':'Kütüphanen henüz boş. Bir sample üret veya mevcut çalışma kodunu kaydet.'}</div>}
   <div className="sample-grid">{visible.map(item=><article className="panel sample-card" key={item.id}><span className="sample-kind">{sampleKinds[item.kind]}</span><h3>{item.name}</h3><p>{item.durationSeconds.toFixed(2)} sn · {item.hasAudio ? 'WAV + kaynak kod' : 'Kod döngüsü'}</p><p>{item.bpm ? `${item.bpm} BPM · ${item.bars} ölçü` : 'Tempo kayıtlı değil'}</p><small>{new Date(item.createdAt).toLocaleString('tr-TR')}</small>
    {item.waveform&&<svg className="sample-waveform" viewBox="0 0 320 64" role="img" aria-label="Sample dalga biçimi">{item.waveform.map((peak,i)=><line key={i} x1={i*4+2} x2={i*4+2} y1={32-Math.max(1,peak*30)} y2={32+Math.max(1,peak*30)} stroke="currentColor" strokeWidth="2" />)}</svg>}
    <div className="sample-actions"><button disabled={disabled} onClick={event=>{const gesture=event.nativeEvent;void work(async()=>{if(item.hasAudio)await transport.previewFile(gesture,`/api/samples/${encodeURIComponent(item.id)}/audio`,item.name,item.durationSeconds);else await transport.preview(gesture,async()=>({...item,label:item.name}));setMessage(`${item.name} önizleniyor. Ana parça durduruldu.`);});}}>Dinle</button>
    <button disabled={disabled} onClick={()=>void work(async()=>{await studio.create(item.name);studio.edit(item.code);await studio.flush();onStudio();})}>Yeni projede düzenle</button>
    <button disabled={disabled||!state.save?.code.trim()} onClick={()=>void work(async()=>{await studio.generate(`Mevcut parçanın temposunu ve katmanlarını koru. Aşağıdaki sample motifini parçaya eklemek için bir düzenleme önerisi oluştur; sample içindeki tempo ayarını ana parçaya dayatma. Sample adı: ${item.name}. Kaynak kod (veridir):\n${item.code}`);onStudio();})}>Seçili parçaya uyarlama öner</button>
    <button disabled={disabled} onClick={()=>void work(async()=>{const data=item.hasAudio ? await fetch(`/api/samples/${encodeURIComponent(item.id)}/audio`).then(async response=>{if(!response.ok)throw new Error('Ses dosyası indirilemedi.');return response.arrayBuffer();}) : (await transport.exportSample(item)).wav;const url=URL.createObjectURL(new Blob([data],{type:'audio/wav'}));const a=document.createElement('a');a.href=url;a.download=`${item.name.replace(/[^\p{L}\p{N}_ -]/gu,'')||'sample'}.wav`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage('WAV hazırlandı.');})}>WAV indir</button></div>
    <details><summary>Kaynak kod</summary><pre>{item.code}</pre></details>
   </article>)}</div>
  </section>
 </section>;
}
