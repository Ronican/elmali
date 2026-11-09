import type { buildCompositionContext, CompositionCandidate } from './compose.ts';

export function musicReviewContext(composition: ReturnType<typeof buildCompositionContext>, candidate: CompositionCandidate) {
  return {
    version: 'elmali-music-review-v1',
    scope: 'code-and-plan-only; no listening or aesthetic score',
    intent: composition.brief.intent,
    plan: composition.musicPlan,
    exactDraftChanged: candidate.code.trim() !== composition.brief.currentDraft.code.trim(),
    rubric: [
      'Resolve latest active intent before evaluating. Historical/superseded requests and accepted old proposals are not permanent preservation instructions.',
      'Fresh: rebuild unprotected motifs and rhythm; transform: change target-genre rhythm/arrangement, not just a BPM literal or explanation.',
      'Edit: preserve unrelated layers and form. Develop: implement audible-event variation, phrase space and a recognizable return in code, not only comments.',
      'Follow explicit user phrase length and restrictions instead of forcing the suggested 8-bar default. Check the whole loop horizon and return.',
      'Check that retrieved techniques apply to unprotected roles, and fills do not indiscriminately densify every layer or raise gains.',
      'Report only concrete code/request violations with a cited layer or expression and a minimal repair. Do not invent a numerical musical quality score.',
      'If code analysis cannot establish an audible claim, say it remains unverified; never pretend to have heard audio. PREPARE_ONLY listening and audioHealth not_run are expected.',
    ],
  };
}
