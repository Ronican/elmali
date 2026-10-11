import { expect, test } from 'vitest';
import { proposalHunks, decideHunk } from './proposals';

const base = 'tempo(120)\n// drum\n// groove\n// layer\nnote("c2")';
const candidate = 'tempo(128)\n// drum\n// groove\n// layer\nnote("c3")';
test('reject A then accept B removes A permanently without changing working draft on rejection', () => {
  const hunks = proposalHunks(base, candidate); expect(hunks).toHaveLength(2);
  const rejected = decideHunk(base, candidate, hunks[0], 'reject').nextCandidateCode;
  expect(rejected).toBe(base.replace('c2', 'c3'));
  const accepted = decideHunk(base, rejected, proposalHunks(base, rejected)[0], 'accept');
  expect(accepted.resolvedCode).toBe(rejected);
});
test('accept A rebases remaining B; insertion and deletion preserve exact EOF and newlines', () => {
  const accepted = decideHunk(base, candidate, proposalHunks(base, candidate)[0], 'accept');
  expect(accepted.resolvedCode).toBe(base.replace('120', '128'));
  expect(proposalHunks(accepted.resolvedCode!, candidate)).toHaveLength(1);
  for (const [a, b] of [['', 'new\n'], ['one\ntwo\n', 'one\n'], ['one', 'one\ntwo'], ['one\ntwo', 'one']]) {
    const hunks = proposalHunks(a, b); expect(hunks).toHaveLength(1);
    expect(decideHunk(a, b, hunks[0], 'accept').resolvedCode).toBe(b);
    expect(decideHunk(a, b, hunks[0], 'reject').nextCandidateCode).toBe(a);
  }
});
