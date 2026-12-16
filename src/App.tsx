import { SampleWorkshop } from './sample-workshop';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import { ApiFailure, createApi } from './api';
import { CodeEditor } from './editor';
import { createProjectState } from './project-state';
import { Chat } from './chat';
import { usePanelLayout } from './panel-layout';
import { ProposalPanel } from './proposal-panel';
import { createLiveEditing } from './live-editing';
import { createTransport } from './transport';
import { TransportPanel, ValidationPanel } from './transport-panel';
import { createValidationClient } from './validation-client';

const selectedKey = 'elmali-selected-project';
function selectedProject() { try { return localStorage.getItem(selectedKey); } catch { return null; } }
const statusText = { saved: 'Kaydedildi', pending: 'Kaydedilmedi · kayıt bekliyor', saving: 'Kaydediliyor…', error: 'Kaydedilemedi · yerel metin korundu' };

export default function App() {
  const [api] = useState(() => createApi());
  const validationClient = useRef<ReturnType<typeof createValidationClient> | null>(null);
  const [transport] = useState(() => createTransport());
  const liveRef = useRef<ReturnType<typeof createLiveEditing> | null>(null);
  const [studio] = useState(() => createProjectState(api, { onGenerated: runId => liveRef.current?.registerRun(runId), beforeSwitch: () => transport.stop(), candidateChanged: () => { void transport.invalidatePreview().catch(() => {}); }, runtimeId: () => validationClient.current!.ensure() }));
  const [liveEditing] = useState(() => createLiveEditing(studio, transport));
  liveRef.current = liveEditing;
  const live = useSyncExternalStore(liveEditing.subscribe, liveEditing.getState);
  const state = useSyncExternalStore(studio.subscribe, studio.getState);
  const audio = useSyncExternalStore(transport.subscribe, transport.getState);
  const started = useRef(false);
  const mounted = useRef(false);
  const [section, setSection] = useState<'studio' | 'samples'>('studio');
  const [name, setName] = useState('');
  const [showCreate, setShowCreate] = useState(() => !selectedProject());
  const [tab, setTab] = useState<'chat' | 'code'>(() => window.matchMedia('(max-width: 760px)').matches ? 'chat' : 'code');
  const panelLayout = usePanelLayout();
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const project = state.snapshot?.project;
  const run = (work: Promise<unknown>) => { void work.catch(() => {}); };
  useEffect(() => {
    if (!started.current) { started.current = true; run(studio.initialize(selectedProject())); }
  }, [studio]);
  useEffect(() => {
    mounted.current = true;
    validationClient.current ??= createValidationClient(api, studio, transport);
    const close = () => { liveEditing.dispose(); validationClient.current?.dispose(); studio.dispose(); void transport.dispose(); };
    window.addEventListener('pagehide', close);
    return () => { window.removeEventListener('pagehide', close); mounted.current = false; queueMicrotask(() => { if (!mounted.current) close(); }); };
  }, [api, studio, transport, liveEditing]);
  useEffect(() => {
    if (project) {
      try { localStorage.setItem(selectedKey, project.id); } catch { /* Project data stays on the server when selection storage is unavailable. */ }
      if (window.matchMedia('(max-width: 760px)').matches && !studio.getState().save?.code) {
        setTab('chat');
        requestAnimationFrame(() => document.getElementById('chat-heading')?.focus());
      } else {
        setTab('code');
        requestAnimationFrame(() => editorHeading.current?.focus());
      }
    }
  }, [project?.id]);
  useEffect(() => {
    if (project?.id) void validationClient.current!.ensure().catch(() => {});
  }, [project?.id]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      const current = studio.getState();
      if ((current.save && current.save.status !== 'saved') || (current.candidateSave && current.candidateSave.status !== 'saved') || current.pendingMode || current.pendingRestore || current.pendingDecision || current.pendingGenerate || current.pendingCancel || current.busy) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [studio]);
  const saveError = state.save?.error;
  const error = saveError ?? state.error;
  const conflict = error instanceof ApiFailure && error.status === 409 && !state.pendingMode;
  function reviewProposal() {
    setTab('code');
    requestAnimationFrame(() => {
      const heading = document.getElementById('proposal-heading');
      heading?.focus();
      heading?.scrollIntoView({ block: 'nearest' });
    });
  }
  function downloadDraft() {
    const url = URL.createObjectURL(new Blob([state.save?.code ?? ''], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'elmali-taslak.strudel'; anchor.click(); URL.revokeObjectURL(url);
  }
  return (
    <main className="studio" aria-busy={state.busy}>
      <a className="skip-link" href="#stop-control">Sesi durdurmaya git</a>
      <div className="studio-content">
      <header className="topbar">
        <div className="brand"><span className="brand-mark" aria-hidden="true">e</span><div><h1>Elmali</h1><p>Yerel müzik stüdyosu</p></div></div>
        <label className="project-picker">Proje<select aria-label="Proje seçimi" value={project?.id ?? ''} disabled={state.busy || !state.projects.length} onChange={event => run(studio.open(event.target.value))}>
          {!project && <option value="">Proje seçin</option>}{state.projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <details className="connection" open={state.provider?.connected === false || state.provider?.authMethod === 'none'}><summary><span role="status" aria-label="Müzik motoru bağlantısı">{state.provider?.authMethod === 'none' ? 'Müzik motoru girişi gerekiyor' : state.provider?.connected ? (state.provider.authMethod === 'antigravity' ? 'Antigravity bağlı · Google OAuth' : state.provider.authMethod === 'claude' ? 'Claude bağlı · Claude aboneliği' : state.provider.authMethod === 'chatgpt' ? 'Codex bağlı · ChatGPT' : 'Bağlı · giriş doğrulanmadı') : 'Müzik motoru bağlı değil'}</span></summary><button disabled={state.busy} onClick={() => run(studio.reconnect())}>Bağlantıyı yeniden dene</button></details>
        <div className="mode-control" role="group" aria-label="Üretim modu">
          {(['fast', 'standard'] as const).map(mode => <button key={mode} aria-pressed={project?.mode === mode} disabled={!project || state.busy || !!state.pendingMode || !!state.pendingRestore} onClick={() => run(studio.setMode(mode))}>{mode === 'fast' ? 'Fast' : 'Standard'}</button>)}
          <span role="status" aria-label="Mod kayıt durumu">{state.pendingMode ? 'Mod kaydedilmedi' : project ? `${project.mode === 'fast' ? 'Fast' : 'Standard'} kaydedildi` : 'Proje seçin'}</span>
        </div>
      </header>
      <nav className="section-tabs" aria-label="Çalışma alanı"><button aria-pressed={section === 'studio'} onClick={() => setSection('studio')}>Stüdyo</button><button aria-pressed={section === 'samples'} onClick={() => setSection('samples')}>Sample Atölyesi · Kütüphanem</button></nav>
      <div hidden={section !== 'samples'}><SampleWorkshop api={api} studio={studio} transport={transport} onStudio={() => setSection('studio')} /></div>
      <div className="studio-section" hidden={section !== 'studio'}>
      <section className="project-strip" aria-label="Yeni proje">
        <details className="project-create" open={!project || showCreate} onToggle={event => { if (project) setShowCreate(event.currentTarget.open); }}><summary>Yeni proje</summary>
        <form onSubmit={event => { event.preventDefault(); run(studio.create(name.trim()).then(() => { setName(''); setShowCreate(false); setTab(window.matchMedia('(max-width: 760px)').matches ? 'chat' : 'code'); })); }}>
          <label htmlFor="project-name">Yeni proje adı</label><input id="project-name" value={name} onChange={event => setName(event.target.value)} placeholder="Örn. Gece seansı" required maxLength={64} disabled={state.busy} />
          <button className="primary" type="submit" disabled={state.busy || !name.trim()}>Proje oluştur</button>
        </form></details><p className="workflow-hint">{state.busy ? 'İşlem sürüyor…' : project ? 'Fikrini anlat → Öneriyi kabul et → Play ile dinle' : 'Başlamak için projenize bir ad verin.'}</p><button className="layout-reset" onClick={panelLayout.reset}>Panel düzenini sıfırla</button>
      </section>
      {error && <section className="error-banner" role="alert"><div><strong>{conflict ? 'Başka bir sekme taslağı değiştirdi.' : 'İşlem tamamlanamadı.'}</strong><p>{error.message} {state.pendingRestore && 'Geri almanın sonucu bekleniyor; editör yeniden denemeye kadar salt okunur.'} {saveError && 'Çalışma kodunuz bu editörde korunuyor. Proje değiştirmeden önce kaydı çözün.'}</p></div>
        <div className="error-actions">{saveError && <button onClick={downloadDraft}>Yerel metni indir</button>}
          {conflict ? <button disabled={state.busy} onClick={() => run(studio.inspectConflict())}>Sunucudaki sürümü incele</button> : saveError ? <button disabled={state.busy} onClick={() => run(studio.flush())}>Kaydı yeniden dene</button> : state.pendingRestore ? <button disabled={state.busy} onClick={() => run(studio.restore(state.pendingRestore!))}>Geri almayı yeniden dene</button> : state.pendingMode ? <button disabled={state.busy} onClick={() => run(studio.retryMode())}>Modu yeniden kaydet</button> : !project && <button disabled={state.busy} onClick={() => run(studio.initialize(selectedProject()))}>Bağlantıyı yeniden dene</button>}</div>
      </section>}
      <div className="narrow-tabs" role="tablist" aria-label="Stüdyo panelleri">{(['chat', 'code'] as const).map(item => <button role="tab" id={`${item}-tab`} aria-controls={`${item}-panel`} aria-selected={tab === item} tabIndex={tab === item ? 0 : -1} key={item} onClick={() => setTab(item)} onKeyDown={event => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { event.preventDefault(); const next = event.key === 'Home' ? 'chat' : event.key === 'End' ? 'code' : item === 'chat' ? 'code' : 'chat'; setTab(next); document.getElementById(`${next}-tab`)?.focus(); } }}>{item === 'chat' ? 'Sohbet' : 'Kod'}</button>)}</div>
      <div ref={panelLayout.workspace} className={`workspace${panelLayout.dragging ? ' resizing' : ''}`} style={{ '--chat-width': panelLayout.width } as CSSProperties}>
        <section role="tabpanel" id="chat-panel" className={`panel chat-panel ${tab === 'chat' ? 'selected-panel' : ''}`} aria-labelledby="chat-heading">
        <div className="live-editing">
          <div className="live-editing-controls"><label><input type="checkbox" checked={live.enabled} disabled={!live.enabled && (live.busy || audio.status !== 'playing')} onChange={event => liveEditing.setEnabled(event.target.checked)} /> Canlı düzenleme · 4 ölçü</label>
            <details className="live-editing-help"><summary aria-label="Canlı düzenleme nasıl çalışır?">Nasıl çalışır?</summary><p>Play sonrası açın. Yeni istekler kontrol edilip otomatik kaydedilir ve aynı BPM’de 4 ölçü boyunca müziğe geçer. Stop veya sayfa yenileme modu kapatır.</p></details>
          </div>
          {live.message && <p role="status">{live.message}</p>}
        </div>
          <Chat studio={studio} state={state} onReview={reviewProposal} />
        </section>
        <div className="resize-rail" {...panelLayout.separator} />
        <section role="tabpanel" id="code-panel" className={`panel code-panel ${tab === 'code' ? 'selected-panel' : ''}`} aria-labelledby="code-heading">
          <div className="panel-header"><div><h2 id="code-heading" ref={editorHeading} tabIndex={-1}>Çalışma kodu</h2><p className="panel-caption">Taslağınız · değişiklikler otomatik kaydedilir.</p></div><span className={`save-status ${state.save?.status ?? ''}`} role="status" aria-label="Kayıt durumu">{state.save ? statusText[state.save.status] : 'Proje bekleniyor'}</span></div>
          {project && state.save && !state.save.code && <p className="draft-hint">Sohbette müziğinizi tarif edin. Kabul ettiğiniz kod burada görünür; isterseniz kendiniz de yazabilirsiniz.</p>}
          {state.busy && !project ? <div className="editor-empty" role="status">Projeler yükleniyor…</div> : project && state.save ? <CodeEditor key={project.id} label="Çalışma kodu" value={state.save.code} disabled={state.busy || !!state.pendingRestore || state.pendingDecision} onChange={studio.edit} onSave={() => run(studio.flush())} /> : <div className="editor-empty"><span className="line-hint" aria-hidden="true">01</span><p>Bir proje oluşturun veya seçin.<br /><span className="muted">Kodunuz burada düzenlenir ve otomatik kaydedilir.</span></p></div>}
          <div className="editor-footer"><span>{state.save ? `Çalışma taslağı v${state.save.version} · Strudel` : 'Manuel kod editörü'}</span><button disabled={!project || state.busy || state.save?.status === 'saved'} onClick={() => run(studio.flush())}>Şimdi kaydet</button></div>
          <ProposalPanel studio={studio} state={state} />
          {state.recovery && <section className="recovery"><h3>Sunucudaki taslak · v{state.recovery.draft.version}</h3><pre>{state.recovery.draft.code || '(Boş belge)'}</pre><p>Yerel metni kaydetmek sunucudaki bu taslağın yerini alır. Önce iki metni karşılaştırın.</p><button disabled={state.busy} onClick={() => run(studio.recoverLocal())}>Yerel metni bu sürümün üzerine kaydet</button></section>}
          <details className="history"><summary>Revizyon geçmişi <span>{state.snapshot?.revisions.length ?? 0}</span></summary>{state.snapshot?.revisions.length ? <><p>Geri alma çalışma kodunu değiştirir. Manuel taslaklar otomatik revizyon oluşturmaz.</p><button onClick={downloadDraft}>Yerel metni indir</button><ul>{state.snapshot.revisions.map((revision, index) => <li key={revision.id}><div><strong>Revizyon {index + 1}</strong><small>{revision.origin === 'restore' ? 'Geri alınmış' : revision.origin === 'proposal' ? 'Öneriden' : 'Manuel'} · {new Date(revision.createdAt).toLocaleString('tr-TR')}</small><details className="revision-code"><summary>Kodu incele</summary><pre>{revision.code || '(Boş belge)'}</pre></details></div><button disabled={state.busy || !!state.pendingRestore} onClick={() => run(studio.restore(revision.id))} aria-label={`Revizyon ${index + 1} geri al`}>Geri al</button></li>)}</ul></> : <p>Henüz bir revizyon yok.</p>}</details>
          <ValidationPanel state={state} audio={audio} studio={studio} transport={transport} />
        </section>
      </div>
      </div>
      </div>
      <TransportPanel state={state} audio={audio} studio={studio} transport={transport} />
    </main>
  );
}
