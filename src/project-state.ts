import type { GenerationMode, Project } from '../shared/types';
import { ApiFailure } from './api';
import type { ProjectSnapshot, RestoreCommand, SettingsCommand, StudioApi } from './api';
import { createAutosave } from './autosave';
import type { Autosave, SaveState } from './autosave';

export interface StudioState {
  projects: Project[]; snapshot: ProjectSnapshot | null; save: SaveState | null;
  busy: boolean; error: Error | null; recovery: ProjectSnapshot | null;
  pendingMode: GenerationMode | null; pendingRestore: string | null;
}
export function createProjectState(api: StudioApi) {
  let state: StudioState = { projects: [], snapshot: null, save: null, busy: false, error: null, recovery: null, pendingMode: null, pendingRestore: null };
  let queue: Autosave | null = null;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<StudioState>) => { state = { ...state, ...patch }; listeners.forEach(listener => listener()); };
  function install(snapshot: ProjectSnapshot) {
    queue?.dispose();
    queue = createAutosave(snapshot.draft, async command => {
      const draft = await api.write(snapshot.project.id, command);
      if (state.snapshot?.project.id === draft.projectId && draft.version >= state.snapshot.draft.version) {
        publish({ snapshot: { ...state.snapshot, draft } });
      }
      return draft;
    }, save => publish({ save }));
    publish({ snapshot, save: queue.getState(), recovery: null, error: null });
  }
  async function action(work: () => Promise<void>) {
    if (state.busy) throw new Error('Önce sürmekte olan işlemin bitmesini bekleyin.');
    publish({ busy: true, error: null });
    try { await work(); }
    catch (error) { publish({ error: error instanceof Error ? error : new Error('İşlem tamamlanamadı.') }); throw error; }
    finally { publish({ busy: false }); }
  }
  let createCommand: { commandId: string; name: string } | null = null;
  let settingsCommand: SettingsCommand | null = null;
  let restoreCommand: RestoreCommand | null = null;
  async function saveSettings(mode: GenerationMode) {
    if (!state.snapshot) return;
    const id = state.snapshot.project.id;
    settingsCommand ??= { commandId: crypto.randomUUID(), mode, expectedSettingsVersion: state.snapshot.project.settingsVersion };
    const project = await api.settings(id, settingsCommand);
    settingsCommand = null;
    publish({ snapshot: { ...state.snapshot, project }, projects: state.projects.map(item => item.id === id ? project : item), pendingMode: null });
  }
  async function flush() {
    if (restoreCommand) throw new Error('Önce geri almayı yeniden deneyin.');
    await queue?.flush();
    if (state.pendingMode) await saveSettings(state.pendingMode);
  }
  return {
    getState: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    initialize: (selected?: string | null) => action(async () => {
      const projects = await api.list(); publish({ projects });
      const id = projects.find(item => item.id === selected)?.id ?? projects[0]?.id;
      if (id) install(await api.get(id));
    }),
    open: (id: string) => action(async () => {
      await flush(); install(await api.get(id)); restoreCommand = null;
    }),
    create: (name: string) => action(async () => {
      await flush();
      if (createCommand && createCommand.name !== name) throw new Error('Önce önceki proje oluşturmayı yeniden deneyin.');
      createCommand ??= { commandId: crypto.randomUUID(), name };
      const snapshot = await api.create(createCommand); createCommand = null;
      publish({ projects: [...state.projects, snapshot.project] }); install(snapshot);
    }),
    edit(code: string) { if (!state.busy && !state.pendingRestore) queue?.edit(code); },
    flush: () => action(flush),
    setMode: (mode: GenerationMode) => action(async () => {
      if (state.pendingMode && state.pendingMode !== mode) throw new Error('Önce kaydedilmemiş modu yeniden deneyin.');
      publish({ pendingMode: mode }); await saveSettings(mode);
    }),
    retryMode: () => action(async () => {
      if (!state.pendingMode || !state.snapshot) return;
      try { await saveSettings(state.pendingMode); }
      catch (error) {
        if (!(error instanceof ApiFailure) || error.status !== 409) throw error;
        const latest = await api.get(state.snapshot.project.id);
        publish({ snapshot: { ...state.snapshot, project: latest.project } }); settingsCommand = null;
        await saveSettings(state.pendingMode!);
      }
    }),
    inspectConflict: () => action(async () => {
      if (state.snapshot) publish({ recovery: await api.get(state.snapshot.project.id) });
    }),
    recoverLocal: () => action(async () => {
      if (!state.recovery || !queue) return;
      queue.rebase(state.recovery.draft); await queue.flush(); publish({ recovery: null });
    }),
    restore: (revisionId: string) => action(async () => {
      if (!restoreCommand) await flush(); if (!state.snapshot || !queue) return;
      if (restoreCommand && restoreCommand.revisionId !== revisionId) throw new Error('Önce önceki geri almayı yeniden deneyin.');
      restoreCommand ??= { commandId: crypto.randomUUID(), revisionId, expectedDraftVersion: queue.getState().version };
      publish({ pendingRestore: revisionId });
      try {
        const snapshot = await api.restore(state.snapshot.project.id, restoreCommand);
        restoreCommand = null; publish({ pendingRestore: null }); install(snapshot);
      } catch (error) {
        if (error instanceof ApiFailure && error.status >= 400 && error.status < 500) {
          restoreCommand = null; publish({ pendingRestore: null });
        }
        throw error;
      }
    }),
    acceptSnapshot(snapshot: ProjectSnapshot) {
      if (state.busy || state.pendingRestore || snapshot.project.id !== state.snapshot?.project.id || !queue?.acceptSnapshot(snapshot.draft)) return false;
      publish({ snapshot }); return true;
    },
  };
}
export type ProjectState = ReturnType<typeof createProjectState>;
