// Explicit bounded external smoke, excluded from the automatic/offline test suite.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../../../server/store.ts';
import { loadCatalog, createRetrieval } from '../../../server/retrieval.ts';
import { loadProjectPreferences } from '../../../server/preferences.ts';
import { prepareComposition } from '../../../server/compose.ts';
import { createResearch } from '../../../server/research.ts';

const dataDir = mkdtempSync(join(tmpdir(), 'elmali-t11-public-smoke-'));
const store = createStore({ dataDir });
try {
  const project = store.createProject({ name: 'Synthetic isolated source smoke', commandId: 'public-smoke-project' });
  const corpus = loadCatalog(new URL('../../../knowledge/', import.meta.url).pathname);
  const retrieval = createRetrieval(store); retrieval.ingest(corpus);
  const source = corpus.sources.find(source => source.origin === 'official-docs');
  assert(source);
  const startedAt = new Date().toISOString();
  const context = await prepareComposition({ briefInput: { projectId: project.project.id, draft: project.draft,
    request: 'Techno, 128 BPM, 60 saniye, orta enerji.', messages: [], proposals: [] }, retrieval,
    engineVersion: 'smoke-no-audio', sampleManifest: { version: 'smoke-no-audio', samples: [] }, skill: null,
    projectPreferences: loadProjectPreferences(store, project.project.id) }, {
    mode: 'standard', researchEnabled: true, researchQuery: 'Techno', researchSources: [source], researchService: createResearch(),
  });
  assert(context.research.searches <= 2); assert(context.research.opens <= 4);
  assert(context.inventory.cards.length > 0); assert.equal(context.brief.currentDraft.code, project.draft.code);
  console.log(JSON.stringify({ startedAt, finishedAt: new Date().toISOString(), port: 4314, actualExternalNetwork: true,
    searches: context.research.searches, opens: context.research.opens,
    openedSources: context.research.sources.map(source => ({ id: source.id, url: source.url, accessedAt: source.accessedAt, license: source.license,
      origin: source.origin, status: source.status, excerptBytes: Buffer.byteLength(source.evidence) })),
    localCards: context.inventory.cards.length, gaps: context.gaps, runtime: 'not_run' }, null, 2));
  assert(context.research.sources.length > 0, 'Real public source unavailable; local fallback is not a successful network smoke.');
} finally { store.close(); rmSync(dataDir, { recursive: true, force: true }); }
