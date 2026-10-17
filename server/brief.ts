import { decideMusicIntent, preservedLayers, preserves, type MusicIntent } from './music-intent.ts';
import type { Draft, Message, Proposal } from '../shared/types.ts';
import { assertId, assertText, assertVersion, codeHash, StoreError } from './store.ts';

export interface BriefInput {
  projectId: string; request: string; draft: Draft; messages: Message[]; proposals: Proposal[];
  genreAliases?: { id: string; aliases: string[] }[];
}
export interface MusicalBrief {
  projectId: string; request: string; currentDraft: Draft;
  genreInfluences: string[]; tempoBpm: number | null; requestedDurationSeconds: number | null; durationSeconds: number; energy: 'low' | 'medium' | 'high' | null;
  intent: MusicIntent; supersededConstraints: { messageId: string; text: string; reason: string }[];
  layers: string[]; preserve: string[]; constraints: { messageId: string; text: string }[]; ambiguity: string[];
  history: { role: Message['role']; content: string; applied: false; truncated: boolean }[];
  omittedMessages: number; omittedProposals: number;
  proposals: { id: string; status: Proposal['status']; applied: false }[];
}
export function boundedText(value: string, bytes: number): string {
  let result = ''; let size = 0;
  for (const character of value) { size += Buffer.byteLength(character); if (size > bytes) break; result += character; }
  return result;
}
const musical = /koru|dokunma|değiştirme|preserve|keep|unchanged|bpm|saniye|seconds?|enerji|energy|bass|bas\b|davul|drum|hi.?hat|kick|melodi|melody|groove|techno|tekno|house|tempo|makam|seyir|akor|chord|armoni|harmony|nota|note|dizi|scale|motif|soru.?cevap|call.?response|senkop|syncopat|swing|tını|timbre|sıcak|warm|ruhlu|soulful|gerilim|tension|çözül|release|varyasyon|variation|boşluk|space|phrase|cümle|dinamik|dynamic|enstrüman|instrument/i;
export function buildBrief(input: BriefInput): MusicalBrief {
  assertId(input.projectId); assertText(input.request, 32 * 1024); assertText(input.draft.code, 256 * 1024); assertVersion(input.draft.version);
  if (!input.request.trim() || input.draft.projectId !== input.projectId || codeHash(input.draft.code) !== input.draft.codeHash ||
      input.messages.length > 2000 || input.proposals.length > 1000) throw new StoreError(400, 'VALIDATION_FAILED', 'Brief snapshot geçersiz.');
  let constraints: MusicalBrief['constraints'] = [];
  const supersededConstraints: MusicalBrief['supersededConstraints'] = [];
  let userTexts: string[] = [];
  const statements: { id: string; content: string }[] = [];
  for (const message of input.messages) {
    assertId(message.id); assertText(message.content, 32 * 1024);
    if (message.projectId !== input.projectId || !['user', 'assistant', 'system'].includes(message.role)) throw new StoreError(400, 'VALIDATION_FAILED', 'Brief proje aidiyeti geçersiz.');
    if (message.role === 'user') statements.push(message);
  }
  statements.push({ id: 'current-request', content: input.request });
  for (const statement of statements) {
    const decision = decideMusicIntent(statement.content);
    if (decision.mode === 'fresh') {
      supersededConstraints.push(...constraints.map(item => ({ ...item, reason: `fresh:${statement.id}` })));
      constraints = []; userTexts = [];
    } else if (decision.replaceLayers.length) {
      constraints = constraints.flatMap(item => {
        if (!preserves(item.text) || !preservedLayers(item.text).some(layer => decision.replaceLayers.includes(layer))) return [item];
        supersededConstraints.push({ ...item, reason: `layer-replacement:${statement.id}` });
        const names = { drums: 'Davulları', bass: 'Bası', melody: 'Melodiyi', harmony: 'Akorları' };
        return preservedLayers(item.text).filter(layer => !decision.replaceLayers.includes(layer)).map(layer => ({ messageId: item.messageId, text: `${names[layer]} koru.` }));
      });
    }
    userTexts.push(statement.content);
    for (const sentence of statement.content.split(/(?<=[.!?])\s+|[;,\n]+|\bama\b|\bbut\b/iu)) {
      if (musical.test(sentence)) constraints.push({ messageId: statement.id, text: sentence });
    }
  }
  // Keep explicit supersession evidence; never silently trim constraints to fit a prompt.
  assertText(JSON.stringify({ constraints, supersededConstraints }), 16 * 1024);
  const intent = decideMusicIntent(input.request);
  const text = userTexts.join('\n');
  const lastNumber = (pattern: RegExp) => { const matches = [...text.matchAll(pattern)]; return matches.length ? Number(matches.at(-1)![1]) : null; };
  const tempoBpm = lastNumber(/(\d+(?:\.\d+)?)\s*bpm\b/gi);
  const duration = lastNumber(/(\d+(?:\.\d+)?)\s*(?:saniye|seconds?|sn\b)/gi);
  const energyWords = [...text.matchAll(/(düşük|low|orta|medium|yüksek|high)\s*(?:enerji|energy)/gi)];
  const energyWord = energyWords.at(-1)?.[1].toLocaleLowerCase('tr');
  const energy = energyWord ? /düşük|low/.test(energyWord) ? 'low' : /orta|medium/.test(energyWord) ? 'medium' : 'high' : null;
  const ambiguity: string[] = [];
  if (tempoBpm === null) ambiguity.push('Tempo belirtilmedi.');
  if (tempoBpm !== null && (tempoBpm <= 0 || tempoBpm > 400)) ambiguity.push('Tempo 0–400 BPM sınırında açıklama gerektiriyor.');
  if (duration !== null && (duration < 30 || duration > 90)) ambiguity.push('İstenen süre 30–90 saniye kapsamı dışında.');
  if (energy === null) ambiguity.push('Enerji belirtilmedi.');
  if (/makam|seyir/i.test(text)) ambiguity.push('Makam/seyir için ek kaynak ve kullanıcı açıklaması gerekli.');
  const aliases = input.genreAliases ?? [{ id: 'techno', aliases: ['techno', 'tekno'] }, { id: 'house', aliases: ['house'] }];
  const lastTransform = userTexts.findLastIndex(value => decideMusicIntent(value).mode === 'transform');
  const genreStatements = lastTransform < 0 ? userTexts : userTexts.slice(lastTransform);
  const genreText = genreStatements.findLast(value => aliases.some(genre => genre.aliases.some(alias => value.toLocaleLowerCase('tr').includes(alias.toLocaleLowerCase('tr'))))) ?? '';
  const genreInfluences = aliases.filter(genre => genre.aliases.some(alias => genreText.toLocaleLowerCase('tr').includes(alias.toLocaleLowerCase('tr')))).map(genre => genre.id);
  if (!genreInfluences.length) ambiguity.push('Tür etkisi belirtilmedi veya yerel katalogda bulunamadı.');
  const layers = [['drums', /davul|drum|kick|hi.?hat/i], ['bass', /bass|\bbas\b/i], ['melody', /melodi|melody/i], ['harmony', /akor|chord|armoni|harmony/i]] as const;
  return { projectId: input.projectId, request: input.request, currentDraft: { ...input.draft },
    intent, supersededConstraints, genreInfluences, tempoBpm, requestedDurationSeconds: duration, durationSeconds: duration !== null && duration >= 30 && duration <= 90 ? duration : 60, energy,
    layers: layers.filter(([, pattern]) => pattern.test(input.request)).map(([role]) => role),
    preserve: [...new Set(constraints.filter(constraint => preserves(constraint.text)).map(constraint => constraint.text))], constraints, ambiguity,
    omittedMessages: Math.max(0, input.messages.length - 12), omittedProposals: Math.max(0, input.proposals.length - 20),
    history: input.messages.slice(-12).map(({ role, content }) => ({ role, content: boundedText(content, 512), applied: false, truncated: Buffer.byteLength(content) > 512 })),
    proposals: input.proposals.slice(-20).map(({ id, status }) => ({ id, status, applied: false })) };
}
