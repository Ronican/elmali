import { expect, test } from 'vitest';
import type { ProjectSnapshot, StudioApi } from './api';
import { ApiFailure, createApi } from './api';
import { createProjectState } from './project-state';
import type { AppEvent, Run } from '../shared/types';

function snapshot(id: string): ProjectSnapshot {
  return {
    project: { id, name: id, mode: 'standard', settingsVersion: 0, brief: '', activeRevisionId: null, createdAt: '', updatedAt: '' },
    draft: { projectId: id, code: '', version: 0, codeHash: '', updatedAt: '' },
    revisions: [], messages: [], proposals: [], runs: [], lastSeq: 0, tasks: [], validations: [], validationRequests: [],
  };
}
function fixture() {
  const projects = { a: snapshot('a'), b: snapshot('b') };
  const api: StudioApi = {
    ...createApi(),
    status: async () => ({ status: { connected: true, authMethod: 'chatgpt', features: [] } }),
    knowledge: async () => ({ corpusVersion: null, sources: [], coverage: [], gaps: [] }),
    events: () => () => {},
    list: async () => Object.values(projects).map(item => item.project),
    get: async id => structuredClone(projects[id as keyof typeof projects]),
    create: async () => snapshot('new'),
    write: async (id, command) => {
      const item = projects[id as keyof typeof projects];
      item.draft = { ...item.draft, code: command.code, version: item.draft.version + 1 }; return item.draft;
    },
    settings: async (id, command) => {
      const item = projects[id as keyof typeof projects];
      item.project = { ...item.project, mode: command.mode, settingsVersion: item.project.settingsVersion + 1 }; return item.project;
    },
    restore: async id => structuredClone(projects[id as keyof typeof projects]),
  };
  return { api, projects };
}
function running(): Run { return { id: 'run', projectId: 'a', mode: 'standard', status: 'running', deadline: '', providerIds: {}, inputSnapshot: { code: '', codeHash: '', draftVersion: 0, message: 'tempo', brief: '', sourceIds: [] } }; }

test('question retry sends only contract fields and retains the same command after response loss', async () => {
  const { api, projects } = fixture();
  projects.a.runs = [{ ...running(), status: 'waiting_input', inputRequest: { requestId: 'question', kind: 'question', prompt: 'Nasıl olsun?', questions: [{ id: 'mood', question: 'Nasıl olsun?', options: ['Rahat', 'Hareketli'] }] } }];
  const commands: unknown[] = [];
  api.input = async (_id, command) => {
    commands.push(command);
    if (commands.length === 1) throw new Error('response lost');
    projects.a.runs = [running()]; return { run: projects.a.runs[0] };
  };
  const studio = createProjectState(api); await studio.initialize('a');
  try {
    await expect(studio.input('question', { mood: ['Rahat'] })).rejects.toThrow('response lost');
    await studio.input('question', { mood: ['Rahat'] });
    expect(commands).toHaveLength(2); expect(commands[1]).toEqual(commands[0]);
    expect(Object.keys(commands[0] as object).sort()).toEqual(['commandId', 'requestId', 'response']);
    expect(studio.getState().snapshot?.runs[0].status).toBe('running');
  } finally { studio.dispose(); }
});

test('a completed run refreshes newly persisted source metadata while preserving a dirty draft', async () => {
  const { api, projects } = fixture(); let receive: ((event: AppEvent) => void) | undefined; let reads = 0;
  projects.a.runs = [running()];
  api.events = (_id, _seq, handler) => { receive = handler; return () => {}; };
  api.knowledge = async () => ({ corpusVersion: 'fixture', coverage: [], gaps: [], sources: ++reads > 1 ? [{ id: 'new-source', title: 'New public source', url: 'https://example.org/source', publisher: 'Fixture', license: 'fixture', accessedAt: '', status: 'sourced' }] : [] });
  const studio = createProjectState(api); await studio.initialize('a'); studio.edit('// local work');
  projects.a.runs = [{ ...running(), status: 'completed' }]; projects.a.lastSeq = 1;
  projects.a.messages = [{ id: 'm', projectId: 'a', runId: 'run', role: 'assistant', content: 'Sourced public result', sourceIds: ['new-source'], createdAt: '' }];
  receive!({ seq: 1, projectId: 'a', runId: 'run', type: 'run.finished', at: '', data: projects.a.runs[0] });
  try { await expect.poll(() => studio.getState().knowledge?.sources.length).toBe(1); expect(studio.getState().save?.code).toBe('// local work'); }
  finally { studio.dispose(); }
});

test('project switch is blocked by failed flush until local text is saved', async () => {
  const { api, projects } = fixture();
  const write = api.write;
  api.write = async () => { throw new Error('offline'); };
  const studio = createProjectState(api);
  await studio.initialize('a');
  studio.edit('keep this');
  await expect(studio.open('b')).rejects.toThrow('offline');
  expect(studio.getState().snapshot?.project.id).toBe('a');
  expect(studio.getState().save?.code).toBe('keep this');
  api.write = write;
  await studio.open('b');
  expect(projects.a.draft.code).toBe('keep this');
  expect(studio.getState().snapshot?.project.id).toBe('b');
});

test('mode persists immediately and its response cannot erase unsaved local text', async () => {
  const { api, projects } = fixture();
  const studio = createProjectState(api);
  await studio.initialize('a'); studio.edit('local');
  await studio.setMode('fast');
  expect(projects.a.project.mode).toBe('fast');
  expect(projects.a.draft.code).toBe('');
  expect(studio.getState().save?.code).toBe('local');
  expect(studio.acceptSnapshot(snapshot('a'))).toBe(false);
  await studio.flush();
});

test('settings conflict is recovered explicitly without replacing the local draft', async () => {
  const { api } = fixture();
  const settings = api.settings;
  let stale = true;
  api.settings = async (id, command) => {
    if (stale) { stale = false; throw new ApiFailure(409, 'VERSION_CONFLICT', 'conflict'); }
    return settings(id, command);
  };
  const studio = createProjectState(api);
  await studio.initialize('a'); studio.edit('local');
  await expect(studio.setMode('fast')).rejects.toThrow('conflict');
  expect(studio.getState().pendingMode).toBe('fast');
  await studio.retryMode();
  expect(studio.getState().snapshot?.project.mode).toBe('fast');
  expect(studio.getState().save?.code).toBe('local');
  await studio.flush();
});

test('repeated mode command after lost response does not create another settings version', async () => {
  const { api } = fixture();
  const settings = api.settings;
  const receipts = new Map<string, Awaited<ReturnType<StudioApi['settings']>>>();
  api.settings = async (id, command) => {
    const result = receipts.get(command.commandId);
    if (result) return result;
    receipts.set(command.commandId, await settings(id, command));
    throw new Error('response lost');
  };
  const studio = createProjectState(api);
  await studio.initialize('a');
  await expect(studio.setMode('fast')).rejects.toThrow('response lost');
  await studio.retryMode();
  expect(studio.getState().snapshot?.project).toMatchObject({ mode: 'fast', settingsVersion: 1 });
  expect(receipts.size).toBe(1);
});

test('uncertain restore stays read-only until the same command receipt is recovered', async () => {
  const { api, projects } = fixture();
  let receipt: ProjectSnapshot | null = null;
  let commandId = '';
  api.restore = async (_id, command) => {
    if (receipt) { expect(command.commandId).toBe(commandId); return receipt; }
    commandId = command.commandId;
    receipt = snapshot('a'); receipt.draft.version = projects.a.draft.version + 1;
    throw new Error('restore response lost');
  };
  const studio = createProjectState(api);
  await studio.initialize('a'); studio.edit('saved work'); await studio.flush();
  await expect(studio.restore('revision')).rejects.toThrow('restore response lost');
  studio.edit('later text');
  expect(studio.getState().save?.code).toBe('saved work');
  await expect(studio.open('b')).rejects.toThrow('geri almayı');
  await studio.restore('revision');
  expect(studio.getState().save).toMatchObject({ code: '', version: 2, status: 'saved' });
});

test('rejected restore retains local text and releases the uncertainty barrier', async () => {
  const { api } = fixture();
  api.restore = async () => { throw new ApiFailure(409, 'VERSION_CONFLICT', 'conflict'); };
  const studio = createProjectState(api);
  await studio.initialize('a'); studio.edit('local'); await studio.flush();
  await expect(studio.restore('revision')).rejects.toThrow('conflict');
  expect(studio.getState().pendingRestore).toBeNull();
  studio.edit('newer local');
  expect(studio.getState().save?.code).toBe('newer local');
  await studio.flush();
});

test('flush rejects while a settings action owns busy instead of reporting unsaved text as saved', async () => {
  const { api, projects } = fixture();
  let resolveSettings!: (project: ProjectSnapshot['project']) => void;
  api.settings = () => new Promise(resolve => { resolveSettings = resolve; });
  const studio = createProjectState(api);
  await studio.initialize('a'); studio.edit('not saved yet');
  const settings = studio.setMode('fast');
  await expect(studio.flush()).rejects.toThrow('işlem');
  expect(projects.a.draft.code).toBe('');
  expect(studio.getState().save?.code).toBe('not saved yet');
  resolveSettings({ ...projects.a.project, mode: 'fast', settingsVersion: 1 });
  await settings; await studio.flush();
  expect(projects.a.draft.code).toBe('not saved yet');
});

test('after flush snapshot exposes the saved draft version and hash from the API receipt', async () => {
  const { api } = fixture();
  api.write = async (_id, command) => ({ projectId: 'a', code: command.code, version: command.expectedVersion + 1, codeHash: 'server-computed-hash', updatedAt: 'saved-at' });
  const studio = createProjectState(api);
  await studio.initialize('a'); studio.edit('new code');
  await studio.flush();
  expect(studio.getState().snapshot?.draft).toMatchObject({ code: 'new code', version: 1, codeHash: 'server-computed-hash', updatedAt: 'saved-at' });
});

test('SSE receipt during uncertain restore updates metadata but preserves the locked local document', async () => {
  const { api } = fixture(); let receive!: (event: AppEvent) => void;
  api.events = (_id, _seq, listener) => { receive = listener; return () => {}; };
  api.restore = async () => { throw new Error('lost restore'); };
  const studio = createProjectState(api);
  await studio.initialize('a'); studio.edit('saved work'); await studio.flush();
  await expect(studio.restore('r')).rejects.toThrow('lost restore');
  receive({ seq: 1, projectId: 'a', at: '', type: 'draft.updated', data: { projectId: 'a', code: 'restored', codeHash: 'restored-hash', version: 2, updatedAt: '' } });
  expect(studio.getState().save?.code).toBe('saved work');
  expect(studio.getState().snapshot?.lastSeq).toBe(1);
});

test('lost cancellation response retries the same command after SSE already terminalized the run', async () => {
  const { api, projects } = fixture(); projects.a.runs = [running()];
  let receive!: (event: AppEvent) => void; const commands: string[] = [];
  api.events = (_id, _seq, listener) => { receive = listener; return () => {}; };
  api.cancel = async (_id, command) => {
    commands.push(command.commandId);
    const run: Run = { ...running(), status: 'cancelled' }; projects.a.runs = [run]; projects.a.lastSeq = 1;
    if (commands.length === 1) { receive({ seq: 1, projectId: 'a', runId: 'run', at: '', type: 'run.finished', data: run }); throw new Error('lost cancel'); }
    return { run };
  };
  const studio = createProjectState(api); await studio.initialize('a');
  await expect(studio.cancel()).rejects.toThrow('lost cancel');
  await studio.cancel();
  expect(commands).toHaveLength(2); expect(new Set(commands).size).toBe(1);
  studio.dispose();
});

test('dirty local draft survives SSE metadata while old stream events after project switch are ignored', async () => {
  const { api } = fixture(); let receive!: (event: AppEvent) => void; const streams: ((event: AppEvent) => void)[] = [];
  api.events = (_id, _seq, listener) => { streams.push(listener); receive = listener; return () => {}; };
  const studio = createProjectState(api); await studio.initialize('a'); studio.edit('manual text');
  receive({ seq: 1, projectId: 'a', at: '', type: 'message.created', data: { id: 'm', projectId: 'a', role: 'assistant', content: 'public message', sourceIds: [], createdAt: '' } });
  receive({ seq: 2, projectId: 'a', at: '', type: 'draft.updated', data: { projectId: 'a', code: 'external', codeHash: 'hash', version: 2, updatedAt: '' } });
  expect(studio.getState().save?.code).toBe('manual text'); expect(studio.getState().snapshot?.messages[0].content).toBe('public message');
  await studio.open('b');
  streams[0]({ seq: 3, projectId: 'a', at: '', type: 'draft.updated', data: { projectId: 'a', code: 'late', codeHash: 'hash', version: 3, updatedAt: '' } });
  expect(studio.getState().snapshot?.project.id).toBe('b'); expect(studio.getState().save?.code).toBe(''); studio.dispose();
});

test('atomic snapshot recovers real task and validation history without restarting generation', async () => {
  const { api, projects } = fixture();
  projects.a.tasks = [{ seq: 3, type: 'task.updated', projectId: 'a', runId: 'run', at: '', data: { taskId: 'research', name: 'Araştırma', status: 'completed', result: 'Kaynaklar bulundu' } }];
  projects.a.validations = [{ id: 'v', codeHash: 'h', engineVersion: 'e', sampleManifestVersion: 's', createdAt: '', checks: { syntax: { status: 'passed' }, runtime: { status: 'not_run' }, sample: { status: 'not_run' }, audioHealth: { status: 'not_run' } } }];
  let starts = 0; api.generate = async () => { starts++; return { runId: 'run', run: running() }; };
  const studio = createProjectState(api); await studio.initialize('a');
  expect(studio.getState().tasks[0].data).toMatchObject({ name: 'Araştırma', status: 'completed' });
  expect(studio.getState().validations[0].checks.runtime.status).toBe('not_run'); expect(starts).toBe(0); studio.dispose();
});
test.each(['cancelled', 'interrupted', 'failed'] as const)('child %s updates remain visible after parent completion without reviving late work', async status => {
  const { api, projects } = fixture(); let receive!: (event: AppEvent) => void;
  projects.a.runs = [{ ...running(), status: 'completed', finishReason: 'budget' }];
  projects.a.tasks = [{ seq: 1, type: 'task.updated', projectId: 'a', runId: 'run', at: '', data: { taskId: 'child', name: 'Review', status: 'running', threadId: 'native', turnId: 'turn' } }];
  projects.a.lastSeq = 1;
  api.events = (_id, _seq, handler) => { receive = handler; return () => {}; };
  const studio = createProjectState(api); await studio.initialize('a');
  const terminal: Extract<AppEvent, { type: 'task.updated' }> = { ...projects.a.tasks[0], seq: 2, data: { ...projects.a.tasks[0].data, status, result: 'budget' } };
  try {
    receive({ ...terminal, data: { ...terminal.data, turnId: 'foreign' } });
    expect(studio.getState().tasks[0].data.status).toBe('running');
    receive({ ...terminal, seq: 3 });
    expect(studio.getState().tasks[0].data).toMatchObject({ status, result: 'budget' });
    receive({ ...terminal, seq: 4, data: { ...terminal.data, status: 'running' } });
    receive({ ...terminal, seq: 5, data: { ...terminal.data, status: 'completed', result: 'late' } });
    receive({ ...terminal, seq: 6, data: { ...terminal.data, taskId: 'unknown' } });
    expect(studio.getState().tasks).toHaveLength(1);
    expect(studio.getState().tasks[0].data).toMatchObject({ status, result: 'budget' });
    expect(studio.getState().snapshot?.runs[0].status).toBe('completed');
  } finally { studio.dispose(); }
});
test('queued child can acquire confirmed native identity after parent finishes', async () => {
  const { api, projects } = fixture(); let receive!: (event: AppEvent) => void;
  projects.a.runs = [{ ...running(), status: 'cancelled' }];
  projects.a.tasks = [{ seq: 1, type: 'task.updated', projectId: 'a', runId: 'run', at: '', data: { taskId: 'child', name: 'Review', status: 'queued' } }];
  projects.a.lastSeq = 1;
  api.events = (_id, _seq, handler) => { receive = handler; return () => {}; };
  const studio = createProjectState(api); await studio.initialize('a');
  try {
    receive({ ...projects.a.tasks[0], seq: 2, data: { ...projects.a.tasks[0].data, status: 'cancelled', threadId: 'native', turnId: 'turn' } });
    expect(studio.getState().tasks[0].data).toMatchObject({ status: 'cancelled', threadId: 'native', turnId: 'turn' });
  } finally { studio.dispose(); }
});
