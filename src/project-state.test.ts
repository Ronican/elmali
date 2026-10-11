import { expect, test } from 'vitest';
import type { ProjectSnapshot, StudioApi } from './api';
import { ApiFailure, createApi } from './api';
import { createProjectState } from './project-state';
import type { AppEvent } from '../shared/types';

function snapshot(id: string): ProjectSnapshot {
  return {
    project: { id, name: id, mode: 'standard', settingsVersion: 0, brief: '', activeRevisionId: null, createdAt: '', updatedAt: '' },
    draft: { projectId: id, code: '', version: 0, codeHash: '', updatedAt: '' },
    revisions: [], messages: [], proposals: [], runs: [], lastSeq: 0,
  };
}
function fixture() {
  const projects = { a: snapshot('a'), b: snapshot('b') };
  const api: StudioApi = {
    ...createApi(),
    status: async () => ({ status: { connected: true, authMethod: 'chatgpt', features: [] } }),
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
