import type { Store } from './store.ts';
import { assertId, assertText, assertVersion, codeHash, StoreError } from './store.ts';
import type { Proposal } from '../shared/types.ts';

export interface ProjectPreference {
  decisionId: string; proposalId: string; projectId: string; scope: 'project';
  action: 'accept' | 'accept_all' | 'reject' | 'reject_all' | 'close'; intent: string; applied: boolean;
  acceptedCodeHash: string | null; revisionId: string | null;
}
export interface PreferenceProjection { projectId: string; decisions: ProjectPreference[]; preferences: ProjectPreference[]; gaps: string[]; omittedDecisions: number }
function proposal(value: unknown): asserts value is Proposal {
  if (!value || typeof value !== 'object') throw new Error('Missing T05 proposal snapshot');
  const data = value as Proposal;
  assertId(data.id); assertId(data.runId); assertVersion(data.version); assertVersion(data.baseDraftVersion);
  assertText(data.baseCode, 256 * 1024); assertText(data.candidateCode, 256 * 1024);
  if (codeHash(data.baseCode) !== data.baseCodeHash || !['pending', 'stale', 'accepted', 'rejected', 'closed'].includes(data.status)) throw new Error('Invalid T05 proposal snapshot');
}
export function loadProjectPreferences(store: Store, projectId: string): PreferenceProjection {
  assertId(projectId); store.getProject(projectId);
  return store.transaction(db => {
    const projection: PreferenceProjection = { projectId, decisions: [], preferences: [], gaps: [], omittedDecisions: 0 };
    const rows = db.prepare(`SELECT d.id,d.revisionId,d.data,r.data AS runData,v.codeHash AS revisionHash
      FROM decisions d LEFT JOIN runs r ON r.id=json_extract(d.data,'$.before.runId') AND r.projectId=d.projectId
      LEFT JOIN revisions v ON v.id=d.revisionId AND v.projectId=d.projectId
      WHERE d.projectId=? ORDER BY d.rowid DESC LIMIT 1001`).all(projectId);
    if (rows.length > 1000) throw new StoreError(400, 'BUDGET_EXCEEDED', 'Karar özeti için açık proje geçmişi kapsamı gerekli.');
    for (const row of rows.reverse()) {
      try {
        const data = JSON.parse(row.data as string) as Record<string, unknown>;
        const run = row.runData ? JSON.parse(row.runData as string) : null;
        proposal(data.before); proposal(data.after); assertId(data.proposalId);
        if (!['accept', 'accept_all', 'reject', 'reject_all', 'close'].includes(data.action as string) || data.before.id !== data.proposalId ||
          data.after.id !== data.proposalId || data.before.runId !== data.after.runId || run?.id !== data.before.runId || run.projectId !== projectId) throw new Error('Unsupported decision');
        assertText(run.inputSnapshot?.message, 32 * 1024);
        const applied = data.action === 'accept' || data.action === 'accept_all';
        if (applied ? !row.revisionId || typeof data.acceptedCodeHash !== 'string' || row.revisionHash !== data.acceptedCodeHash :
          row.revisionId !== null || data.acceptedCodeHash !== null) throw new Error('Missing accepted revision evidence');
        const value: ProjectPreference = { decisionId: row.id as string, proposalId: data.proposalId, projectId, scope: 'project',
          action: data.action as ProjectPreference['action'], intent: run.inputSnapshot.message, applied,
          acceptedCodeHash: data.acceptedCodeHash as string | null, revisionId: row.revisionId as string | null };
        projection.decisions.push(value);
        // Decisions are request-specific evidence, never a claim that every candidate detail is preferred.
        if (value.action !== 'close' && value.intent.trim()) projection.preferences.push(value);
      } catch { projection.gaps.push(`Decision ${row.id}: unsupported/missing T05 provenance; preference not inferred.`); }
    }
    projection.omittedDecisions = Math.max(0, projection.decisions.length - 32);
    projection.decisions = projection.decisions.slice(-32); projection.preferences = projection.preferences.slice(-32);
    if (projection.omittedDecisions) projection.gaps.push(`${projection.omittedDecisions} older decisions omitted from bounded projection.`);
    assertText(JSON.stringify(projection), 32 * 1024); return projection;
  });
}
