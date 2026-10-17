import { normalizeKnowledgeText } from './retrieval.ts';

export const layerPatterns = {
  drums: /\b(davul\w*|drums?|kick|hi hat|perkusyon|percussion|shaker|conga|bongo)\b/,
  bass: /\b(bas|basi|baslari|bass)\b/,
  melody: /\b(melodi\w*|melody|melodic|motif\w*)\b/,
  harmony: /\b(akor\w*|chords?|armoni|harmony)\b/,
};
export type MusicalLayer = keyof typeof layerPatterns;
export type MusicIntent = { mode: 'fresh' | 'transform' | 'develop' | 'edit'; explicit: boolean; replaceLayers: MusicalLayer[]; reason: string };
export function mentionedLayers(text: string): MusicalLayer[] {
  const value = normalizeKnowledgeText(text);
  return (Object.keys(layerPatterns) as MusicalLayer[]).filter(layer => layerPatterns[layer].test(value));
}
export function preservedLayers(text: string): MusicalLayer[] {
  return /\b(her seyi|herseyi|tum katmanlari|everything|all layers)\b/.test(normalizeKnowledgeText(text))
    ? Object.keys(layerPatterns) as MusicalLayer[] : mentionedLayers(text);
}
export function preserves(text: string) {
  const value = normalizeKnowledgeText(text);
  return /\b(koru|koruyarak|korunsun|dokunma|degistirme|preserve|keep|unchanged|don t change|do not change)\b/.test(value) &&
    !/\b(koruma|korumayin|don t preserve|do not preserve|don t keep|do not keep)\b/.test(value);
}
export function decideMusicIntent(request: string): MusicIntent {
  const text = normalizeKnowledgeText(request);
  const fresh = /\b(sifirdan|bastan|from scratch|start over|completely new|yeni bir parca|yeni parca)\b/.test(text);
  const negative = /\b(sifirdan|bastan)\s+(?:baslatma|yapma|uretme|yazma)\b|\b(don t|do not|never)\s+(?:start over|start from scratch|rewrite)\b/.test(text);
  const transform = /\b(donustur\w*|tarzi degistir|tarzini degistir|change the genre|change genre|transform|convert)\b/.test(text) &&
    !/\b(donusturme|degistirme|don t transform|do not transform)\b/.test(text);
  const develop = /\b(tekrar\w*|varyasyon\w*|gelisim\w*|gelistir\w*|gariplik|weirdness|variation|development|evolve|repetitive|call response|soru cevap)\b/.test(text);
  const mode = fresh && !negative ? 'fresh' : transform ? 'transform' : develop ? 'develop' : 'edit';
  const replaceLayers = request.split(/[.!?;,\n]+|\bama\b|\bbut\b/iu).flatMap(clause => {
    const value = normalizeKnowledgeText(clause);
    return !preserves(clause) && /\b(degistir|yenile|replace|rewrite|change|koruma)\b/.test(value) ? mentionedLayers(clause) : [];
  });
  return { mode, explicit: mode !== 'edit' || replaceLayers.length > 0, replaceLayers: [...new Set(replaceLayers)],
    reason: mode === 'fresh' ? 'Explicit fresh composition; historical musical constraints retired.' : mode === 'transform' ? 'Explicit style transformation; current genre replaces earlier genres, explicit preserved layers survive.' : mode === 'develop' ? 'Develop the current musical idea with controlled variation.' : 'Targeted edit; retain unrelated active constraints.' };
}
