import type { ReactNode } from 'react';
import type { StudioState, ProjectState } from './project-state';
import type { StudioTransport, TransportView, Selection } from './transport';
import { validFor } from './transport';
import type { ValidationChecks } from '../shared/types';

const statuses = { stopped: 'Ses duruyor', preparing: 'Kod hazırlanıyor', playing: 'Ses çalıyor', queued: 'Sonraki ölçü bekleniyor', previewing: 'Öneri önizlemesi çalıyor', error: 'Ses başlatılamadı' };
const checkText = { not_run: 'Çalıştırılmadı', waiting_audio: 'Ses ölçümü bekleniyor', passed: 'Geçti', failed: 'Başarısız', stale: 'Eski sonuç', unavailable: 'Kullanılamıyor' };
function workingDuration(state: StudioState) { return state.snapshot?.revisions.find(item => item.id === state.snapshot?.project.activeRevisionId)?.durationSeconds ?? 60; }
const errorText: Record<string, string> = { AUDIO_OWNED_BY_ANOTHER_TAB: 'Başka bir sekme ses sahibi. O sekmede Stop seçip burada Play ile yeniden deneyin.', USER_GESTURE_REQUIRED: 'Kod hazır. Sesi başlatmak için Play düğmesine yeniden basın.', STALE_VALIDATION: 'Kod veya motor sürümü değişti. Güncel kodu yeniden kontrol edin.', NOT_PREPARED: 'Önce güncel kodu kontrol edin.', AUDIO_UNAVAILABLE: 'Ses motoruna ulaşılamadı. Stop ile sıfırlayıp yeniden deneyin.', MISSING_SAMPLE: 'Gereken sample bulunamadı.', SAMPLE_INTEGRITY: 'Sample bütünlük kontrolü başarısız.', CANCELLED: 'Ses işlemi iptal edildi.', TRANSITION_ACTIVE: 'Yumuşak geçiş sürüyor. Tamamlanınca yeniden uygulayın.', LIVE_TEMPO_CHANGE: 'Yumuşak geçiş aynı BPM gerektirir. Tempo değişikliğini ayrıca inceleyin.' };
export async function selectWorking(studio: ProjectState): Promise<Selection> {
  await studio.flush();
  const snapshot = studio.getState().snapshot;
  if (!snapshot || !snapshot.draft.code.trim()) throw new Error('Çalışma kodu boş.');
  return { code: snapshot.draft.code, codeHash: snapshot.draft.codeHash, durationSeconds: workingDuration(studio.getState()), label: `Taslak v${snapshot.draft.version}` };
}
export async function selectCandidate(studio: ProjectState): Promise<Selection> {
  await studio.flushCandidate();
  const state = studio.getState(); const proposal = state.snapshot?.proposals.find(item => item.id === state.candidateId);
  if (!proposal || !state.candidateSave?.code.trim()) throw new Error('Önizlenecek aday yok.');
  return { code: state.candidateSave.code, durationSeconds: state.snapshot?.runs.find(item => item.id === proposal.runId)?.durationSeconds ?? 60, label: `Aday v${proposal.version}` };
}
export function ValidationPanel({ state, audio, transport, studio }: { state: StudioState; audio: TransportView; transport: StudioTransport; studio: ProjectState }) {
  const current = audio.validation && state.save?.code === state.snapshot?.draft.code && validFor(audio.validation, { code: state.snapshot!.draft.code, codeHash: state.snapshot!.draft.codeHash, durationSeconds: workingDuration(state) }, transport.controller?.runtimeEpoch ?? -1);
  const failed = !!audio.failure && !!state.snapshot && audio.failure.codeHash === state.snapshot.draft.codeHash && state.save?.code === state.snapshot.draft.code;
  const checks: ValidationChecks = failed ? audio.failure!.checks : current ? audio.validation!.checks : Object.fromEntries(['syntax', 'runtime', 'sample', 'audioHealth'].map(key => [key, { status: audio.validation || audio.failure ? 'stale' : 'not_run' }])) as unknown as ValidationChecks;
  return <details className="checks"><summary>Kod ve ses kontrolleri{failed && <span className="validation-failed">Kontrol başarısız</span>}</summary><ul>{(['syntax', 'runtime', 'sample', 'audioHealth'] as const).map((key, index) => <li key={key}>{['Sözdizimi', 'Motor', 'Sample', 'Kaynak ses sağlığı'][index]}: {checkText[checks[key].status]}{checks[key].message && ` · ${checks[key].message}`}</li>)}</ul><button disabled={!state.save?.code.trim() || state.busy || audio.busy || state.pendingDecision} onClick={() => void transport.check(() => selectWorking(studio)).catch(() => {})}>Çalışma kodunu kontrol et</button>
    {state.validationRequests.length > 0 && <p>Sunucu ses doğrulaması bekliyor. Otomatik ses başlamaz.</p>}
    {state.validations.map(value => <details key={value.id}><summary>Sunucu kontrolü · {value.codeHash.slice(0, 8)}</summary><ul>{(['syntax', 'runtime', 'sample', 'audioHealth'] as const).map(key => <li key={key}>{key}: {checkText[value.checks[key].status]}{value.checks[key].message && ` · ${value.checks[key].message}`}</li>)}</ul></details>)}
    {audio.health && <p>Gerçek kaynak çıkışı: peak {audio.health.peak.toFixed(4)} · RMS {audio.health.rms.toFixed(4)} · clipping {audio.health.clippedSamples}/{audio.health.sampleCount} · {audio.health.measuredSeconds.toFixed(2)} s. {checkText[audio.health.check.status]}.</p>}
    <p>Kaydetme ve ses sağlık ölçümü müzikal beğeni değerlendirmesi değildir.</p>
  </details>;
}
export function TransportPanel({ state, audio, transport, studio, children }: { state: StudioState; audio: TransportView; transport: StudioTransport; studio: ProjectState; children?: ReactNode }) {
  const run = (work: Promise<unknown>) => { void work.catch(() => {}); };
  const playing = audio.status === 'playing' || audio.status === 'queued';
  const ready = !!state.snapshot && state.save?.code === state.snapshot.draft.code && validFor(audio.validation, { code: state.snapshot.draft.code, codeHash: state.snapshot.draft.codeHash, durationSeconds: workingDuration(state) }, transport.controller?.runtimeEpoch ?? -1);
  return <footer className="transport" aria-label="Ses kontrolleri"><div className="transport-buttons">
    <button className="primary play-button" aria-describedby="transport-help" disabled={!state.save?.code.trim() || state.busy || audio.busy || playing || audio.status === 'previewing' || state.pendingDecision} onClick={event => { const native = event.nativeEvent; run(transport.play(native, () => selectWorking(studio))); }}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3 17 10 6 17Z" fill="currentColor" /></svg>Play</button>
    <button id="stop-control" className="stop-button" onClick={() => run(transport.stop())}><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="4" width="12" height="12" rx="1" fill="currentColor" /></svg>Stop</button>
    <button aria-describedby="transport-help" disabled={!playing || !ready || state.busy || audio.busy || state.pendingDecision} onClick={() => run(transport.apply(() => selectWorking(studio)))}>Uygula</button>
    <button disabled={!state.candidateSave?.code.trim() || state.busy || audio.busy || state.pendingDecision} onClick={event => { const native = event.nativeEvent; run(transport.preview(native, () => selectCandidate(studio))); }}>Önizleme</button>
    {audio.status === 'previewing' && <button onClick={() => run(transport.exitPreview())}>Önizlemeyi kapat</button>}
  </div><div className="transport-state" role="status" aria-label="Ses durumu"><strong>{audio.status === 'queued' && audio.boundary?.transitionBars === 4 ? '4 ölçülük yumuşak geçiş' : statuses[audio.status]}{audio.bpm && ` · BPM ${audio.bpm}`}</strong><span>Çalan sürüm {audio.activeLabel} · Bekleyen sürüm {audio.queuedLabel}</span><details className="transport-details"><summary>Döngü bilgisi</summary><span aria-label="Döngü süresi">Çalan döngü: {audio.durationSeconds?.toFixed(2) ?? '—'} s · Kontrol edilmiş döngü: {audio.validation?.durationSeconds.toFixed(2) ?? '—'} s</span></details>{audio.boundary && <span>{audio.boundary.priorCommitted ? 'Önceki seçim sınırda çalacak; son Uygula sonraki güvenli ölçüye ertelendi.' : `Hedef ölçü ${audio.boundary.targetCycle}`}</span>}</div>
    <label className="volume"><span>Ses seviyesi <span>{Math.round(audio.volume * 100)}%</span></span><input type="range" aria-label="Ses seviyesi" min="0" max="100" value={audio.volume * 100} onChange={event => run(transport.setVolume(Number(event.target.value) / 100))} /></label>
    {children}
    <small id="transport-help">{playing ? !ready ? 'Uygula için güncel çalışma kodunu kontrol edin.' : 'Uygula, değişikliği sonraki ölçüde duyurur. Stop sesi ve bekleyen geçişi durdurur.' : !state.save?.code.trim() ? 'Başlamak için bir öneriyi kabul edin veya çalışma kodunu yazın.' : 'Play ile dinleyin. Çalarken yeni kabul ettiğiniz kod için kontrol edip Uygula seçin.'}</small>
    {audio.error && <p className="audio-error" role="alert">{errorText[audio.error] ?? audio.error}</p>}
  </footer>;
}
