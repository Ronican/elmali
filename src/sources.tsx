import type { KnowledgeSummary } from '../shared/types';
export function sourceUrl(value: string) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; } catch { return null; }
}
export function SourceList({ ids, knowledge }: { ids: string[]; knowledge: KnowledgeSummary | null }) {
  return <details className="sources"><summary>Kaynaklar · {ids.length}</summary><ul>{ids.map(id => {
    const source = knowledge?.sources.find(item => item.id === id); const url = source && sourceUrl(source.url);
    return <li key={id}>{source ? <>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}<p>{source.publisher} · {source.status === 'sourced' ? 'Kaynaklı' : source.status === 'stale' ? 'Eski kaynak' : source.status === 'rejected' ? 'Reddedilmiş kaynak' : 'Aday kaynak'} · {source.accessedAt}</p><small>{source.license}</small></> : <>{id} · Kaynak bilgisi yüklenemedi.</>}</li>;
  })}</ul></details>;
}
export function KnowledgePanel({ knowledge, error }: { knowledge: KnowledgeSummary | null; error: string | null }) {
  return <details className="knowledge"><summary>Müzik bilgisi kapsamı</summary>{error ? <p>{error} Bağlantıyı yeniden deneyin.</p> : knowledge ? <><p>Koleksiyon {knowledge.corpusVersion ?? '—'}. Kaynak bilgisi, motor doğrulaması ve dinleme ayrı gösterilir.</p><ul>{knowledge.coverage.map(item => <li key={item.genreId}><strong>{item.title}</strong> · {item.family} · {item.knowledge === 'sourced' ? 'Kaynaklı bilgi' : item.knowledge}<p>Motorla doğrulanmış tarif: {item.verifiedRecipeIds.length} · Dinleme değerlendirmesi: {item.listeningReviewedRecipeIds.length}</p></li>)}</ul>{knowledge.gaps.length > 0 && <><h3>Açık kapsam eksikleri</h3><ul>{knowledge.gaps.map(gap => <li key={gap}>{gap}</li>)}</ul></>}</> : <p>Kapsam bilgisi yükleniyor…</p>}</details>;
}
