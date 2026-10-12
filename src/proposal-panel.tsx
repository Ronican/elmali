import type { ProjectState, StudioState } from './project-state';
import { CodeEditor } from './editor';
import { decideHunk, proposalHunks } from './proposals';

export function ProposalPanel({ studio, state }: { studio: ProjectState; state: StudioState }) {
  const proposal = state.snapshot?.proposals.find(item => item.id === state.candidateId);
  if (!proposal || !state.candidateSave) return state.pendingDecision ? <section className="proposal"><p>Karar sonucu yeniden alınmalı. Yerel düzenleme sonucu kesinleşene kadar bekler.</p><button disabled={state.busy} onClick={() => void studio.decide('close').catch(() => {})}>Kararı yeniden dene</button></section> : null;
  const code = state.candidateSave.code;
  const stale = proposal.status === 'stale' || state.save?.code !== proposal.baseCode || state.save?.version !== proposal.baseDraftVersion;
  const hunks = proposalHunks(proposal.baseCode, code);
  const proposedDuration = state.snapshot?.runs.find(item => item.id === proposal.runId)?.durationSeconds ?? 60;
  const acceptedDuration = state.snapshot?.revisions.find(item => item.id === state.snapshot?.project.activeRevisionId)?.durationSeconds ?? 60;
  const durationChanged = proposedDuration !== acceptedDuration;
  const run = (work: Promise<unknown>) => { void work.catch(() => {}); };
  const regenerate = () => { const message = state.snapshot?.runs.find(item => item.id === proposal.runId)?.inputSnapshot.message; run(studio.decide('close').then(() => message ? studio.generate(message) : undefined)); };
  return <section className="proposal" aria-label="Kod önerisi">
    <div className="panel-header"><div><h3 id="proposal-heading" tabIndex={-1}>Önerilen kod</h3><p className="panel-caption">İnceleyin, düzenleyin, sonra karar verin.</p></div><span role="status" aria-label="Aday kayıt durumu">{state.candidateSave.status === 'saved' ? `Aday v${proposal.version} kaydedildi` : state.candidateSave.status === 'error' ? 'Aday kaydedilemedi · metin korundu' : 'Aday kaydediliyor…'}</span></div>
    {stale && <p role="status" className="stale-notice">Eski öneri: çalışma kodu değişti. Manuel metniniz korunuyor; öneriyi kapatıp güncel koddan yeniden üretin.</p>}
    <p className="proposal-summary">{hunks.length} değişiklik · Önerilen döngü: {proposedDuration} s{durationChanged && ` · Kabul edilmiş döngü: ${acceptedDuration} s`}</p>
    <div className="proposal-actions"><button className="primary" disabled={stale || (!hunks.length && !durationChanged) || state.busy || state.pendingDecision} onClick={() => run(studio.decide('accept_all'))}>Tümünü kabul et</button><button disabled={stale || state.busy || state.pendingDecision} onClick={() => run(studio.decide('reject_all'))}>Tümünü reddet</button><button disabled={state.busy || state.pendingDecision} onClick={() => run(studio.decide('close'))}>Öneriyi kapat</button>{stale && <button disabled={state.busy || state.pendingDecision} onClick={regenerate}>Kapat ve yeniden üret</button>}</div>
    <p className="accept-help">Kabul yalnız kaydeder. Dinlemek için Play; çalan müziği değiştirmek için Uygula seçin.</p>
    <p className="diff-legend">− Önceki · + Önerilen · Ctrl/⌘+Alt+N/P: sonraki/önceki fark</p>
    <CodeEditor key={proposal.id} label="Önerilen kod" value={code} original={proposal.baseCode} disabled={state.busy || !!state.pendingRestore || state.pendingDecision} onChange={studio.editCandidate} onSave={() => run(studio.flushCandidate())} />
    {state.candidateSave.error && <div role="alert"><p>{state.candidateSave.error.message}</p><button onClick={() => run(studio.flushCandidate())}>Aday kaydını yeniden dene</button></div>}
    <div className="hunk-actions" aria-label="Değişiklik kararları">{hunks.map((hunk, index) => <div key={`${proposal.version}-${index}`}><span>Değişiklik {index + 1}</span><button disabled={stale || state.busy || state.pendingDecision} onClick={() => run(studio.decide('accept', decideHunk(proposal.baseCode, code, hunk, 'accept')))} aria-label={`Değişiklik ${index + 1} kabul et`}>Kabul et</button><button disabled={stale || state.busy || state.pendingDecision} onClick={() => run(studio.decide('reject', decideHunk(proposal.baseCode, code, hunk, 'reject')))} aria-label={`Değişiklik ${index + 1} reddet`}>Reddet</button></div>)}</div>
    {state.pendingDecision && <button disabled={state.busy} onClick={() => run(studio.decide('close'))}>Kararı yeniden dene</button>}
  </section>;
}
