import type { Draft, DraftWriteCommand } from '../shared/types';

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error';
export interface SaveState { code: string; version: number; status: SaveStatus; error: Error | null }

export function createAutosave(initial: Draft, write: (command: DraftWriteCommand) => Promise<Draft>, changed: (state: SaveState) => void = () => {}) {
  let state: SaveState = { code: initial.code, version: initial.version, status: 'saved', error: null };
  let savedCode = initial.code;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let command: DraftWriteCommand | null = null;
  let inFlight: Promise<void> | null = null;
  let disposed = false;
  const dirty = () => command !== null || state.code !== savedCode;
  function publish(patch: Partial<SaveState>) {
    state = { ...state, ...patch };
    if (!disposed) changed(state);
  }
  function cancelTimer() { clearTimeout(timer); timer = undefined; }
  function save() {
    if (inFlight) return inFlight;
    if (!dirty()) return Promise.resolve();
    command ??= { commandId: crypto.randomUUID(), code: state.code, expectedVersion: state.version };
    const current = command;
    publish({ status: 'saving', error: null });
    inFlight = write(current).then(draft => {
      savedCode = draft.code;
      command = null;
      publish({ version: draft.version, status: state.code === savedCode ? 'saved' : 'pending' });
    }).catch(error => {
      cancelTimer();
      publish({ status: 'error', error: error instanceof Error ? error : new Error('Kayıt tamamlanamadı.') });
      throw state.error;
    }).finally(() => { inFlight = null; });
    return inFlight;
  }
  return {
    getState: () => state,
    edit(code: string) {
      publish({ code, status: state.error ? 'error' : inFlight ? 'saving' : code === savedCode ? 'saved' : 'pending' });
      cancelTimer();
      if (!state.error && dirty()) timer = setTimeout(() => {
        timer = undefined;
        void (async () => { if (inFlight) await inFlight; if (!disposed) await save(); })().catch(() => {});
      }, 400);
    },
    async flush() {
      cancelTimer();
      if (inFlight) await inFlight;
      while (dirty()) { cancelTimer(); await save(); }
    },
    acceptSnapshot(draft: Draft) {
      if (draft.projectId !== initial.projectId || dirty() || inFlight || draft.version < state.version) return false;
      savedCode = draft.code;
      publish({ code: draft.code, version: draft.version, status: 'saved', error: null });
      return true;
    },
    rebase(draft: Draft) {
      if (inFlight || draft.projectId !== initial.projectId || draft.version < state.version) throw new Error('Kayıt sürerken kurtarma yapılamaz.');
      cancelTimer(); command = null; savedCode = draft.code;
      publish({ version: draft.version, error: null, status: state.code === savedCode ? 'saved' : 'pending' });
    },
    dispose() { disposed = true; cancelTimer(); },
  };
}
export type Autosave = ReturnType<typeof createAutosave>;
