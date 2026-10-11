import { useState } from 'react';
import type { InputRequest, RunStatus } from '../shared/types';
import { activeRun } from './events';
import type { ProjectState, StudioState } from './project-state';
import { KnowledgePanel, SourceList } from './sources';

export const runText: Record<RunStatus, string> = { queued: 'Sırada', running: 'Üretiyor', waiting_input: 'Yanıt bekliyor', completed: 'Tamamlandı', failed: 'Başarısız', cancelled: 'İptal edildi', interrupted: 'Kesildi · yeniden gönderin' };
const failures: Record<string, string> = { AUTH_REQUIRED: 'Codex girişi gerekiyor. Resmi Codex girişini tamamlayıp bağlantıyı yeniden deneyin.', RATE_LIMITED: 'Abonelik limiti doldu. Daha sonra tekrar deneyin.', PROVIDER_UNAVAILABLE: 'Codex bağlantısı kesildi. Bağlantıyı yeniden deneyin.', BUDGET_EXCEEDED: 'Üretim bütçesi bitti. İsteği daraltıp yeniden gönderin.', budget: 'Üretim bütçesi bitti. Kod hazırlık kontrollerinden geçen aday öneri olarak sunuldu.', INPUT_TIMEOUT: 'Yanıt süresi doldu.', VALIDATION_FAILED: 'Kod önerisi doğrulanamadı. Taslağınız değişmedi.' };
function InputPanel({ request, studio, busy }: { request: InputRequest; studio: ProjectState; busy: boolean }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const run = (response: unknown) => { void studio.input(request.requestId, response).catch(() => {}); };
  return <section className="input-request" aria-label={request.kind === 'permission' ? 'İzin isteği' : 'Kullanıcı sorusu'}><h3>{request.prompt}</h3>
    {request.kind === 'permission' ? <><p>İzin otomatik verilmez. Bu çalışma alanında araç izni reddedilir veya üretim iptal edilir.</p><button disabled={busy} onClick={() => run('decline')}>İzni reddet</button><button disabled={busy} onClick={() => run('cancel')}>Üretimi iptal et</button></> : <form onSubmit={event => { event.preventDefault(); run(Object.fromEntries(request.questions!.map(question => [question.id, [answers[question.id]]]))); }}>
      {request.questions?.map(question => <label key={question.id}>{question.question}<input required list={`${request.requestId}-${question.id}`} value={answers[question.id] ?? ''} onChange={event => setAnswers({ ...answers, [question.id]: event.target.value })} /><datalist id={`${request.requestId}-${question.id}`}>{question.options.map(option => <option key={option} value={option} />)}</datalist></label>)}<button disabled={busy}>Yanıtı gönder</button></form>}
  </section>;
}
export function Chat({ studio, state }: { studio: ProjectState; state: StudioState }) {
  const [message, setMessage] = useState('');
  const project = state.snapshot?.project;
  const active = state.snapshot?.runs.find(activeRun);
  const latest = state.snapshot?.runs.at(-1);
  const pending = state.snapshot?.proposals.some(item => ['pending', 'stale'].includes(item.status));
  const send = (cancel = false) => {
    if (!message.trim() || state.busy) return;
    const current = message;
    void (cancel ? studio.cancelAndSend(current) : studio.generate(current)).then(() => setMessage(value => value === current ? '' : value)).catch(() => {});
  };
  return <>
    <div className="panel-header"><h2 id="chat-heading">Sohbet</h2><span className="muted" role="status" aria-label="Olay bağlantısı">{state.connected ? 'Canlı' : 'Bağlantı bekleniyor'}</span></div>
    <div className="chat-history">{state.snapshot?.messages.length ? state.snapshot.messages.map(item => <article className="message" key={item.id}><span className="eyebrow">{item.role === 'user' ? 'Siz' : item.role === 'assistant' ? 'Asistan' : 'Sistem'}</span><p>{item.content}</p>{item.sourceIds.length > 0 && <SourceList ids={item.sourceIds} knowledge={state.knowledge} />}</article>) : <div className="empty-chat"><span className="empty-symbol" aria-hidden="true">♪</span><h3>{project ? 'Bir fikirle başlayın' : 'İlk seansınızı açın'}</h3><p>{project ? 'İstediğiniz ritmi ve korunacak katmanları yazın. Öneri çalışma kodunu kabulünüzle değiştirir.' : 'Bir proje oluşturun. Konuşma, kod ve üretim modu bu projede saklanır.'}</p></div>}
      {latest && <p role="status" aria-label="Üretim durumu">{runText[latest.status]} · {latest.mode === 'fast' ? 'Fast' : 'Standard'}{latest.finishReason && ` · ${failures[latest.finishReason] ?? latest.finishReason}`}</p>}
      {latest?.metrics && <p>Geçen süre {(latest.metrics.wallMs / 1000).toFixed(1)} s · Etkin üretim {(latest.metrics.activeMs / 1000).toFixed(1)} s · Yanıt bekleme {(latest.metrics.waitingMs / 1000).toFixed(1)} s</p>}
      {state.tasks.length > 0 && <ul className="task-list" aria-label="Model görevleri">{state.tasks.map(event => <li key={event.data.taskId}>{event.data.name} · {runText[event.data.status]}{event.data.threadId && <details><summary>Teknik görev bilgisi</summary><p>Oturum: {event.data.threadId}{event.data.turnId && ` · Tur: ${event.data.turnId}`}</p></details>}{event.data.result && <p>{event.data.result === 'Run finished.' ? 'Üretim tamamlandı.' : event.data.result}</p>}</li>)}</ul>}
      {active?.inputRequest && <InputPanel key={active.inputRequest.requestId} request={active.inputRequest} studio={studio} busy={state.busy} />}
      <KnowledgePanel knowledge={state.knowledge} error={state.knowledgeError} />
    </div>
    {active && <button className="cancel-run" disabled={state.busy} onClick={() => void studio.cancel().catch(() => {})}>Üretimi iptal et</button>}
    {state.pendingCancel && <button disabled={state.busy} onClick={() => void studio.cancel().catch(() => {})}>İptal sonucunu yeniden al</button>}
    {state.pendingGenerate && <button disabled={state.busy} onClick={() => { const sent = state.pendingGenerate!; void studio.generate(sent).then(() => setMessage(value => value === sent ? '' : value)).catch(() => {}); }}>Gönderimin sonucunu yeniden al</button>}
    <div className="composer"><label htmlFor="message">Mesajınız</label><textarea id="message" placeholder="Örn. 128 BPM, karanlık bir techno groove…" value={message} onChange={event => setMessage(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); if (!active && !pending) send(); } }} aria-describedby="composer-help" /><div className="composer-footer"><small id="composer-help">{pending ? 'Yeni üretimden önce açık öneriyi kapatın.' : active ? 'Üretim sürüyor; yazdığınız mesaj korunur.' : 'Enter gönderir · Shift+Enter yeni satır'}</small><button disabled={!project || state.busy || !!active || !!pending || !message.trim()} onClick={() => send()}>Gönder</button></div>{active && message.trim() && <button disabled={state.busy || pending} onClick={() => send(true)}>İptal et ve gönder</button>}</div>
  </>;
}
