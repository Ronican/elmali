import { Instruments } from './instruments';
import { useRef, useState } from 'react';
import type { InputRequest, RunStatus } from '../shared/types';
import { proposalReview } from './proposals';
import { activeRun } from './events';
import type { ProjectState, StudioState } from './project-state';
import { KnowledgePanel, SourceList } from './sources';

export const runText: Record<RunStatus, string> = { queued: 'Sırada', running: 'Üretiyor', waiting_input: 'Yanıt bekliyor', completed: 'Tamamlandı', failed: 'Başarısız', cancelled: 'İptal edildi', interrupted: 'Kesildi · yeniden gönderin' };
const failures: Record<string, string> = { AUTH_REQUIRED: 'Müzik motoru girişi gerekiyor. Terminalde agy login (Claude için claude auth login) ile giriş yapıp bağlantıyı yeniden deneyin.', RATE_LIMITED: 'Abonelik limiti doldu. Daha sonra tekrar deneyin.', PROVIDER_UNAVAILABLE: 'Müzik motoruna ulaşılamadı. Bağlantıyı yeniden deneyin.', BUDGET_EXCEEDED: 'Üretim bütçesi bitti. İsteği daraltıp yeniden gönderin.', budget: 'Üretim bütçesi bitti. Kod hazırlık kontrollerinden geçen aday öneri olarak sunuldu.', INPUT_TIMEOUT: 'Yanıt süresi doldu. İsteğinizi yeniden gönderin.', VALIDATION_FAILED: 'Kod önerisi doğrulanamadı. Taslağınız değişmedi.' };
const starters = [
  ['Beni şaşırt', 'Beni şaşırt. Müzikal yönü sen seç ve doğrudan bir parça hazırla.'],
  ['Yumuşak bir house ritmi', 'Yumuşak bir house ritmi istiyorum; sıcak ve sakin olsun.'],
  ['Enerjik bir techno ritmi', 'Enerjik bir techno ritmi istiyorum; güçlü davullar ve karanlık bir hava olsun.'],
];

function InputPanel({ request, studio, busy }: { request: InputRequest; studio: ProjectState; busy: boolean }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const questions = request.questions ?? [];
  const run = (response: unknown) => { void studio.input(request.requestId, response).catch(() => {}); };
  const answered = questions.length > 0 && questions.every(question => answers[question.id]?.trim());
  return <section className="input-request" aria-label={request.kind === 'permission' ? 'İzin isteği' : 'Kullanıcı sorusu'}>
    <h3>{request.prompt}</h3>
    {request.kind === 'permission' ? <>
      <p>İzin otomatik verilmez. Bu çalışma alanında araç izni reddedilir veya üretim iptal edilir.</p>
      <div className="input-actions"><button disabled={busy} onClick={() => run('decline')}>İzni reddet</button><button disabled={busy} onClick={() => run('cancel')}>Üretimi iptal et</button></div>
    </> : <form onSubmit={event => {
      event.preventDefault();
      if (answered && !busy) run(Object.fromEntries(questions.map(question => [question.id, [answers[question.id]]])));
    }} onKeyDown={event => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault(); }}>
      <p id="question-help">Bir seçenek seçin veya kendi sözlerinizle yazın. Seçiminiz, Yanıtı gönder dediğinizde iletilir.</p>
      {questions.map(question => <fieldset key={question.id} disabled={busy}>
        <legend>{question.question}</legend>
        <div className="answer-options" role="group" aria-label="Hazır yanıtlar">
          {question.options.map(option => <button type="button" key={option} aria-pressed={answers[question.id] === option} onClick={() => setAnswers(previous => ({ ...previous, [question.id]: option }))}>{option}</button>)}
        </div>
        <label htmlFor={`answer-${question.id}`}>Yanıtınız · değiştirebilirsiniz</label>
        <input id={`answer-${question.id}`} aria-label={question.question} aria-describedby="question-help" required value={answers[question.id] ?? ''} onChange={event => setAnswers(previous => ({ ...previous, [question.id]: event.target.value }))} placeholder="Örn. Daha sakin olsun" />
      </fieldset>)}
      <button className="primary" disabled={busy || !answered}>Yanıtı gönder</button>
    </form>}
  </section>;
}

export function Chat({ studio, state, onReview }: { studio: ProjectState; state: StudioState; onReview: () => void }) {
  const [message, setMessage] = useState('');
  const composer = useRef<HTMLTextAreaElement>(null);
  const project = state.snapshot?.project;
  const active = state.snapshot?.runs.find(activeRun);
  const latest = state.snapshot?.runs.at(-1);
  const pending = state.snapshot?.proposals.some(item => ['pending', 'stale'].includes(item.status));
  const review = proposalReview(state);
  const decisionBusy = state.busy || state.pendingDecision || !!state.pendingRestore;
  const send = (cancel = false) => {
    if (!message.trim() || state.busy) return;
    const current = message;
    void (cancel ? studio.cancelAndSend(current) : studio.generate(current)).then(() => setMessage(value => value === current ? '' : value)).catch(() => {});
  };
  return <>
    <div className="panel-header"><div><h2 id="chat-heading" tabIndex={-1}>Sohbet</h2><p className="panel-caption">Nasıl bir müzik istediğinizi anlatın.</p></div><span className="connection-state" role="status" aria-label="Olay bağlantısı">{state.connected ? 'Canlı' : 'Bağlantı bekleniyor'}</span></div>
    {latest && <div className={`run-progress ${latest.status}`}>
      <p role="status" aria-label="Üretim durumu"><strong>{runText[latest.status]}</strong> · {latest.mode === 'fast' ? 'Fast' : 'Standard'}{latest.finishReason && <span className="run-reason">{failures[latest.finishReason] ?? latest.finishReason}</span>}</p>
      {active && <><p className="muted">{active.status === 'waiting_input' ? 'Devam etmek için aşağıdaki soruyu yanıtlayın.' : 'Kodunuz hazırlanıyor. Bu sırada yeni fikrinizi yazabilirsiniz.'}</p><button className="cancel-run" disabled={state.busy} onClick={() => void studio.cancel().catch(() => {})}>Üretimi iptal et</button></>}
    </div>}
    <div className="chat-history">
      {active?.inputRequest && <InputPanel key={active.inputRequest.requestId} request={active.inputRequest} studio={studio} busy={state.busy} />}
      {state.snapshot?.messages.length ? state.snapshot.messages.map(item => <article className={`message ${item.role}`} key={item.id}><span className="message-author">{item.role === 'user' ? 'Siz' : item.role === 'assistant' ? 'Asistan' : 'Sistem'}</span><p>{item.content}</p>{item.sourceIds.length > 0 && <SourceList ids={item.sourceIds} knowledge={state.knowledge} />}</article>) : <div className="empty-chat">
        <h3>{project ? 'Aklınızdaki ritim nasıl?' : 'İlk seansınızı açın'}</h3>
        <p>{project ? 'Müzik bilgisi gerekmez. Bir his veya ortam tarif edin.' : 'Yukarıdan projenize bir ad verin. Konuşmanız ve kodunuz bu projede saklanır.'}</p>
        {project && !message && <div className="starter-prompts" aria-label="Başlangıç fikirleri">{starters.map(([label, text]) => <button key={label} disabled={state.busy} onClick={() => { setMessage(text); composer.current?.focus(); }}>{label}</button>)}<small>Bir fikre dokunun, düzenleyip siz gönderin.</small></div>}
        {!project && <ol className="first-steps"><li>Fikrinizi sohbete yazın.</li><li>Öneriyi inceleyip kabul edin.</li><li>Dinlemek için Play seçin.</li></ol>}
      </div>}
      {(latest?.metrics || state.tasks.length > 0) && <details className="run-details"><summary>Üretim ayrıntıları</summary>
        {latest?.metrics && <p>Geçen süre {(latest.metrics.wallMs / 1000).toFixed(1)} s · Etkin üretim {(latest.metrics.activeMs / 1000).toFixed(1)} s · Yanıt bekleme {(latest.metrics.waitingMs / 1000).toFixed(1)} s</p>}
        {state.tasks.length > 0 && <ul className="task-list" aria-label="Model görevleri">{state.tasks.map(event => <li key={event.data.taskId}>{event.data.name} · {runText[event.data.status]}{event.data.threadId && <details><summary>Teknik görev bilgisi</summary><p>Oturum: {event.data.threadId}{event.data.turnId && ` · Tur: ${event.data.turnId}`}</p></details>}{event.data.result && <p>{event.data.result === 'Run finished.' ? 'Üretim tamamlandı.' : event.data.result}</p>}</li>)}</ul>}
      </details>}
      <KnowledgePanel knowledge={state.knowledge} error={state.knowledgeError} />
      <Instruments />
    </div>
    {(pending || state.pendingDecision) && <div className="proposal-ready">
      <p><strong>{review?.stale ? 'Çalışma kodunuz değişti.' : 'Öneriniz hazır.'}</strong> {review?.stale ? 'Bu öneriyi kapatıp güncel koddan yeni bir istek gönderin.' : 'Tüm değişiklikleri tek seferde kabul edebilirsiniz. Kabul kaydeder; sesi başlatmaz.'}</p>
      <div className="proposal-ready-actions">
        <button className="primary" aria-label="Sohbetten tümünü kabul et" disabled={decisionBusy || !review || review.stale || (!review.hunks.length && !review.durationChanged)} onClick={() => void studio.decide('accept_all').catch(() => {})}>Tümünü kabul et</button>
        <button aria-label="Sohbetten öneriyi kapat" disabled={decisionBusy || !review} onClick={() => void studio.decide('close').catch(() => {})}>Öneriyi kapat</button>
        <button onClick={onReview}>Öneriyi incele</button>
      </div>
      {review && !review.stale && !review.hunks.length && !review.durationChanged && <p>Yeni değişiklik yok. Devam etmek için öneriyi kapatabilirsiniz.</p>}
      {state.pendingDecision && <div role="status"><p>Kararın sonucu henüz kesinleşmedi. Aynı kararı güvenle yeniden sorgulayabilirsiniz.</p><button disabled={state.busy} onClick={() => void studio.decide('close').catch(() => {})}>Karar sonucunu yeniden al</button></div>}
    </div>}
    {state.pendingCancel && <button disabled={state.busy} onClick={() => void studio.cancel().catch(() => {})}>İptal sonucunu yeniden al</button>}
    {state.pendingGenerate && <button disabled={state.busy} onClick={() => { const sent = state.pendingGenerate!; void studio.generate(sent).then(() => setMessage(value => value === sent ? '' : value)).catch(() => {}); }}>Gönderimin sonucunu yeniden al</button>}
    <div className="composer"><label htmlFor="message">Mesajınız</label><textarea id="message" ref={composer} placeholder={project ? 'Örn. Gece yürüyüşü için sakin, sıcak bir ritim…' : 'Önce bir proje oluşturun…'} value={message} onChange={event => setMessage(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) { event.preventDefault(); if (!active && !pending) send(); } }} aria-describedby="composer-help" /><div className="composer-footer"><small id="composer-help">{pending ? 'Yeni istek için öneriyi kabul edin veya kapatın.' : active ? 'Yazdığınız sonraki mesaj burada korunur.' : 'Enter gönderir · Shift+Enter yeni satır'}</small><button className="primary" disabled={!project || state.busy || !!active || !!pending || !message.trim()} onClick={() => send()}>Gönder</button></div>{active && message.trim() && <button className="cancel-and-send" disabled={state.busy || pending} onClick={() => send(true)}>İptal et ve gönder</button>}</div>
  </>;
}
