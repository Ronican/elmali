import type { ProjectState } from './project-state';
import type { StudioTransport } from './transport';
import { proposalReview } from './proposals';

export function createLiveEditing(studio: ProjectState, transport: StudioTransport) {
  let view = { enabled: false, busy: false, message: '' };
  let disposed = false;
  let serial = 0;
  let projectId: string | undefined;
  let knownRuns = new Set<string>();
  const eligible = new Set<string>();
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<typeof view>) => { view = { ...view, ...patch }; listeners.forEach(listener => listener()); };
  function disable(message = '') { ++serial; eligible.clear(); publish({ enabled: false, message }); }
  function process() {
    if (disposed || !view.enabled) return;
    const state = studio.getState(), audio = transport.getState();
    if (state.snapshot?.project.id !== projectId || ['stopped', 'error', 'previewing'].includes(audio.status) || state.pendingRestore) {
      disable('Canlı düzenleme kapandı. Yeniden başlatmak için Play ve canlı düzenlemeyi seçin.'); return;
    }
    if (!view.busy && audio.status === 'playing' && view.message.startsWith('Kaydedildi.')) publish({ message: 'Geçiş tamamlandı. Yeni isteğinizi gönderebilirsiniz.' });
    const review = proposalReview(state);
    if (view.busy || state.busy || audio.busy || audio.status !== 'playing' || state.pendingDecision || !review || !eligible.has(review.proposal.runId)) return;
    if (!state.snapshot?.runs.some(run => run.id === review.proposal.runId && run.status === 'completed')) return;
    eligible.delete(review.proposal.runId);
    if (review.stale || (!review.hunks.length && !review.durationChanged)) { publish({ message: 'Öneri otomatik uygulanmadı: çalışma kodu değişmiş veya yeni değişiklik yok. Öneriyi inceleyin.' }); return; }
    const ticket = serial, epoch = transport.controller?.runtimeEpoch;
    const candidate = { code: review.code, durationSeconds: review.proposedDuration, label: 'Canlı düzenleme' };
    const current = () => !disposed && view.enabled && serial === ticket && transport.controller?.runtimeEpoch === epoch && transport.getState().status === 'playing' && studio.getState().snapshot?.project.id === projectId;
    publish({ busy: true, message: 'Değişiklik kontrol ediliyor…' });
    void (async () => {
      await transport.check(async () => candidate);
      if (!current()) return;
      if (transport.getState().validation?.bpm !== audio.bpm) throw new Error('Tempo değişikliği otomatik uygulanmadı. Öneriyi inceleyin; mevcut müzik korunuyor.');
      const latest = proposalReview(studio.getState());
      if (!latest || latest.stale || latest.proposal.id !== review.proposal.id || latest.proposal.version !== review.proposal.version || latest.code !== review.code) throw new Error('Kontrol sırasında kod değişti. Öneriyi inceleyin.');
      await studio.decide('accept_all');
      if (!current()) return;
      if (studio.getState().save?.code !== candidate.code) throw new Error('Kayıt sırasında kod değişti. Ses geçişi yapılmadı.');
      await transport.apply(async () => candidate, 4);
      if (serial === ticket) publish({ message: 'Kaydedildi. Sonraki ölçüden başlayarak 4 ölçüde geçiş yapılıyor.' });
    })().catch(error => { if (serial === ticket) publish({ message: error instanceof Error ? error.message : 'Canlı değişiklik uygulanamadı. Öneriyi inceleyin.' }); })
      .finally(() => { publish({ busy: false }); });
  }
  const unsubscribe = studio.subscribe(process);
  const unsubscribeAudio = transport.subscribe(process);
  return {
    getState: () => view,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    registerRun(runId: string) { if (view.enabled && !knownRuns.has(runId)) { knownRuns.add(runId); eligible.add(runId); process(); } },
    setEnabled(enabled: boolean) {
      if (!enabled) { disable(); return; }
      if (view.busy || transport.getState().status !== 'playing') return;
      ++serial; projectId = studio.getState().snapshot?.project.id;
      knownRuns = new Set(studio.getState().snapshot?.runs.map(run => run.id)); eligible.clear();
      publish({ enabled: true, message: 'Yeni istekler aynı BPM’de doğrulanıp kaydedilerek 4 ölçüde müziğe geçer.' });
    },
    dispose() { disposed = true; ++serial; unsubscribe(); unsubscribeAudio(); listeners.clear(); },
  };
}
