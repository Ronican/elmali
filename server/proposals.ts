import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Proposal, ProposalDecisionCommand, Revision } from '../shared/types.ts';
import { assertId, assertText, assertVersion, StoreError, type Store } from './store.ts';
import { requestBody, routeErrors } from './run-state.ts';

export function createProposals(store: Store) {
  function get(id: string) {
    assertId(id);
    return store.transaction(db => {
      const row = db.prepare('SELECT proposals.data,runs.projectId FROM proposals JOIN runs ON proposals.runId = runs.id WHERE proposals.id = ?').get(id);
      if (!row) throw new StoreError(404, 'VALIDATION_FAILED', 'Öneri bulunamadı.');
      return { proposal: JSON.parse(row.data as string) as Proposal, projectId: row.projectId as string };
    });
  }
  function writable(id: string, expectedVersion: number) {
    assertVersion(expectedVersion);
    const record = get(id);
    if (record.proposal.version !== expectedVersion) throw new StoreError(409, 'VERSION_CONFLICT', 'Öneri sürümü değişti.', { proposal: record.proposal });
    if (!['pending', 'stale'].includes(record.proposal.status)) throw new StoreError(409, 'PROPOSAL_STALE', 'Öneri kapanmış.');
    return record;
  }
  function save(proposal: Proposal, projectId: string) {
    store.transaction(db => db.prepare('UPDATE proposals SET data = ? WHERE id = ?').run(JSON.stringify(proposal), proposal.id));
    store.appendEvent({ type: 'proposal.updated', projectId, runId: proposal.runId, data: proposal });
    return proposal;
  }
  return {
    get,
    edit(id: string, input: { commandId: string; candidateCode: string; expectedProposalVersion: number }) {
      assertId(id); assertText(input.candidateCode, 256 * 1024); assertVersion(input.expectedProposalVersion);
      return store.command(input.commandId, { operation: 'editProposal', proposalId: id, ...input }, () => {
        const { proposal, projectId } = writable(id, input.expectedProposalVersion);
        proposal.candidateCode = input.candidateCode; proposal.version++;
        return { proposal: save(proposal, projectId), validationStatus: 'not_run' as const };
      });
    },
    decide(id: string, input: ProposalDecisionCommand) {
      assertId(id); assertVersion(input.expectedDraftVersion); assertVersion(input.expectedProposalVersion);
      if (!['accept', 'accept_all', 'reject', 'reject_all', 'close'].includes(input.action)) throw new StoreError(400, 'VALIDATION_FAILED', 'Karar geçersiz.');
      if (input.action === 'accept' || input.action === 'accept_all') assertText(input.resolvedCode, 256 * 1024);
      if (input.action === 'accept' || input.action === 'reject') assertText(input.nextCandidateCode, 256 * 1024);
      return store.command(input.commandId, { operation: 'decideProposal', proposalId: id, ...input }, db => {
        const { proposal, projectId } = writable(id, input.expectedProposalVersion);
        const before = { ...proposal };
        const snapshot = store.getProject(projectId);
        if (snapshot.draft.version !== input.expectedDraftVersion) throw new StoreError(409, 'VERSION_CONFLICT', 'Taslak sürümü değişti.', { draft: snapshot.draft });
        if (input.action !== 'close' && (proposal.status === 'stale' || snapshot.draft.version !== proposal.baseDraftVersion || snapshot.draft.codeHash !== proposal.baseCodeHash || snapshot.draft.code !== proposal.baseCode)) throw new StoreError(409, 'PROPOSAL_STALE', 'Öneri bazı değişti.');
        let revision: Revision | undefined;
        let draft = snapshot.draft;
        if (input.action === 'accept' || input.action === 'accept_all') {
          const run = snapshot.runs.find(run => run.id === proposal.runId)!;
          const durationSeconds = run.durationSeconds ?? 60;
          const currentDuration = snapshot.revisions.find(revision => revision.id === snapshot.project.activeRevisionId)?.durationSeconds ?? 60;
          if (input.resolvedCode === draft.code && durationSeconds === currentDuration) throw new StoreError(400, 'VALIDATION_FAILED', 'Kabul kodu değiştirmeli.');
          const committed = store.commitRevision(projectId, { commandId: randomUUID(), code: input.resolvedCode, expectedVersion: draft.version, origin: 'proposal', proposalId: id, durationSeconds });
          draft = committed.draft; revision = committed.revisions.at(-1)!;
          proposal.baseCode = draft.code; proposal.baseDraftVersion = draft.version; proposal.baseCodeHash = draft.codeHash;
          proposal.candidateCode = input.action === 'accept' ? input.nextCandidateCode : input.resolvedCode;
          proposal.status = proposal.candidateCode === draft.code ? 'accepted' : 'pending';
        } else if (input.action === 'reject') {
          if (input.nextCandidateCode === proposal.candidateCode) throw new StoreError(400, 'VALIDATION_FAILED', 'Ret aday kodunu değiştirmeli.');
          proposal.candidateCode = input.nextCandidateCode;
          proposal.status = proposal.candidateCode === proposal.baseCode ? 'rejected' : 'pending';
        } else if (input.action === 'reject_all') {
          proposal.candidateCode = proposal.baseCode; proposal.status = 'rejected';
        } else proposal.status = 'closed';
        proposal.version++;
        db.prepare('INSERT INTO decisions VALUES (?,?,?,?,?)').run(randomUUID(), projectId, revision?.id ?? null, input.commandId,
          JSON.stringify({ action: input.action, proposalId: id, before, after: proposal, acceptedCodeHash: revision?.codeHash ?? null }));
        save(proposal, projectId);
        return { proposal, draft, ...(revision ? { revision } : {}), validationStatus: 'not_run' as const };
      });
    },
  };
}

export function registerProposalRoutes(app: FastifyInstance, { store }: { store: Store }) {
  const proposals = createProposals(store);
  app.register(async routes => {
    routeErrors(routes);
    routes.patch<{ Params: { id: string } }>('/api/proposals/:id', { bodyLimit: 2 * 1024 * 1024 }, async request =>
      proposals.edit(request.params.id, requestBody(request.body, ['commandId', 'candidateCode', 'expectedProposalVersion'])));
    routes.post<{ Params: { id: string } }>('/api/proposals/:id/decisions', { bodyLimit: 4 * 1024 * 1024 }, async request => {
      const input = requestBody<ProposalDecisionCommand>(request.body, ['commandId', 'action', 'resolvedCode', 'nextCandidateCode', 'expectedDraftVersion', 'expectedProposalVersion']);
      const allowed = input.action === 'accept' ? ['resolvedCode','nextCandidateCode'] : input.action === 'accept_all' ? ['resolvedCode'] : input.action === 'reject' ? ['nextCandidateCode'] : [];
      if (['resolvedCode','nextCandidateCode'].some(key => key in input && !allowed.includes(key))) throw new StoreError(400, 'VALIDATION_FAILED', 'Karar şeması geçersiz.');
      return proposals.decide(request.params.id, input);
    });
  });
}
