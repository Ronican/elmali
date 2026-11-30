import type { GenerationMode } from '../shared/types.ts';
// effort: composition reasoning effort (undefined = provider default). Child reviews are short structured checks and always run at low effort.
// tier: Fast composition and repair ask the provider for its faster model; Standard keeps the default (higher quality) model.
export const modePolicy = (mode: GenerationMode) => mode === 'fast'
  ? { budgetMs: 60_000, children: 0, repairs: 1, searches: 0, opens: 0, effort: 'low' as string | undefined, tier: 'fast' as 'fast' | undefined }
  : { budgetMs: 180_000, children: 2, repairs: 2, searches: 2, opens: 4, effort: undefined as string | undefined, tier: undefined as 'fast' | undefined };
export const CHILD_EFFORT = 'low';
