import type { GenerationMode } from '../shared/types.ts';
export const modePolicy = (mode: GenerationMode) => mode === 'fast'
  ? { budgetMs: 60_000, children: 0, repairs: 1, searches: 0, opens: 0 }
  : { budgetMs: 180_000, children: 2, repairs: 2, searches: 2, opens: 4 };
