import type { StudioState } from './project-state';
import { Text } from '@codemirror/state';
import { Chunk } from '@codemirror/merge';
export interface Hunk { fromA: number; toA: number; fromB: number; toB: number }
export function proposalHunks(base: string, candidate: string): Hunk[] {
  return Chunk.build(Text.of(base.split('\n')), Text.of(candidate.split('\n'))).map(chunk => ({
    fromA: chunk.fromA + chunk.changes[0].fromA, toA: chunk.fromA + chunk.changes.at(-1)!.toA,
    fromB: chunk.fromB + chunk.changes[0].fromB, toB: chunk.fromB + chunk.changes.at(-1)!.toB,
  }));
}
export function decideHunk(base: string, candidate: string, hunk: Hunk, action: 'accept' | 'reject') {
  return action === 'accept'
    ? { resolvedCode: base.slice(0, hunk.fromA) + candidate.slice(hunk.fromB, hunk.toB) + base.slice(hunk.toA), nextCandidateCode: candidate }
    : { nextCandidateCode: candidate.slice(0, hunk.fromB) + base.slice(hunk.fromA, hunk.toA) + candidate.slice(hunk.toB) };
}

export function proposalReview(state: StudioState) {
  const proposal = state.snapshot?.proposals.find(item => item.id === state.candidateId);
  if (!proposal || !state.candidateSave) return null;
  const code = state.candidateSave.code;
  const stale = proposal.status === 'stale' || state.save?.code !== proposal.baseCode || state.save?.version !== proposal.baseDraftVersion;
  const hunks = proposalHunks(proposal.baseCode, code);
  const proposedDuration = state.snapshot?.runs.find(item => item.id === proposal.runId)?.durationSeconds ?? 60;
  const acceptedDuration = state.snapshot?.revisions.find(item => item.id === state.snapshot?.project.activeRevisionId)?.durationSeconds ?? 60;
  const durationChanged = proposedDuration !== acceptedDuration;
  return { proposal, code, stale, hunks, proposedDuration, acceptedDuration, durationChanged };
}
