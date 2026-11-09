import type { AppEvent, GenerationMode, KnowledgeSummary, Project, ProposalDecisionCommand, ProviderStatus, Validation } from '../shared/types';
import { ApiFailure } from './api';
import type { ProjectSnapshot, RestoreCommand, SettingsCommand, StudioApi } from './api';
import { createAutosave } from './autosave';
import type { Autosave, SaveState } from './autosave';
import { activeRun, reduceEvent } from './events';

export interface StudioState {
  projects: Project[]; snapshot: ProjectSnapshot | null; save: SaveState | null;
  busy: boolean; error: Error | null; recovery: ProjectSnapshot | null;
  pendingMode: GenerationMode | null; pendingRestore: string | null;
  provider: ProviderStatus | null; connected: boolean; candidateSave: SaveState | null; candidateId: string | null;
  pendingDecision: boolean; pendingGenerate: string | null; pendingCancel: string | null;
  tasks: (AppEvent & { type: 'task.updated' })[]; validations: Validation[]; validationRequests: (AppEvent & { type: 'validation.requested' })[];
  knowledge: KnowledgeSummary | null; knowledgeError: string | null;
}
export function createProjectState(api: StudioApi, options: { onGenerated?: (runId: string) => void; beforeSwitch?: () => Promise<void>; candidateChanged?: () => void; runtimeId?: () => Promise<string | undefined> } = {}) {
  let state: StudioState = { projects: [], snapshot: null, save: null, busy: false, error: null, recovery: null, pendingMode: null, pendingRestore: null, provider: null, connected: false, candidateSave: null, candidateId: null, pendingDecision: false, pendingGenerate: null, pendingCancel: null, tasks: [], validations: [], validationRequests: [], knowledge: null, knowledgeError: null };
  let queue: Autosave | null = null;
  let candidateQueue: Autosave | null = null;
  let closeStream: (() => void) | null = null;
  let streamSerial = 0;
  let refreshing: Promise<void> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<StudioState>) => { state = { ...state, ...patch }; listeners.forEach(listener => listener()); };
  function syncCandidate() {
    const proposal = state.snapshot?.proposals.find(item => item.id === state.candidateId && ['pending', 'stale'].includes(item.status)) ?? state.snapshot?.proposals.find(item => ['pending', 'stale'].includes(item.status));
    if (!proposal) { candidateQueue?.dispose(); candidateQueue = null; publish({ candidateId: null, candidateSave: null }); return; }
    const draft = { projectId: proposal.id, code: proposal.candidateCode, version: proposal.version, codeHash: '', updatedAt: '' };
    if (state.candidateId === proposal.id && candidateQueue) { candidateQueue.acceptSnapshot(draft); return; }
    candidateQueue?.dispose();
    candidateQueue = createAutosave(draft, async command => {
      const result = await api.candidate(proposal.id, { commandId: command.commandId, candidateCode: command.code, expectedProposalVersion: command.expectedVersion });
      if (state.snapshot) publish({ snapshot: { ...state.snapshot, proposals: state.snapshot.proposals.map(item => item.id === proposal.id && item.version <= result.proposal.version ? result.proposal : item) } });
      return { ...draft, code: result.proposal.candidateCode, version: result.proposal.version };
    }, candidateSave => publish({ candidateSave }));
    publish({ candidateId: proposal.id, candidateSave: candidateQueue.getState() });
  }
  function mergeSnapshot(snapshot: ProjectSnapshot) {
    if (!state.snapshot || state.snapshot.project.id !== snapshot.project.id || snapshot.lastSeq < state.snapshot.lastSeq) return;
    const accepted = !state.pendingRestore && !state.pendingDecision && queue?.acceptSnapshot(snapshot.draft);
    if (snapshot.messages.some(message => message.sourceIds.some(id => !state.knowledge?.sources.some(source => source.id === id)))) void knowledge();
    publish({ snapshot: { ...snapshot, draft: accepted ? snapshot.draft : state.snapshot.draft }, projects: state.projects.map(item => item.id === snapshot.project.id ? snapshot.project : item), tasks: snapshot.tasks ?? state.tasks, validations: snapshot.validations ?? state.validations, validationRequests: snapshot.validationRequests ?? state.validationRequests });
    reconcileInput();
    syncCandidate();
  }
  async function refresh(reconnect = false) {
    if (refreshing) return refreshing;
    const id = state.snapshot?.project.id; const serial = streamSerial;
    if (!id) return;
    refreshing = (async () => {
      const latest = await api.get(id);
      if (serial !== streamSerial || state.snapshot?.project.id !== id) return;
      mergeSnapshot(latest);
      if (reconnect) startStream();
    })().catch(error => { if (serial === streamSerial) publish({ error: error instanceof Error ? error : new Error('Bağlantı yenilenemedi.') }); }).finally(() => { refreshing = null; });
    return refreshing;
  }
  function startStream() {
    clearTimeout(reconnectTimer);
    closeStream?.(); const serial = ++streamSerial;
    const snapshot = state.snapshot; if (!snapshot) return;
    let opened = false;
    closeStream = api.events(snapshot.project.id, snapshot.lastSeq, event => {
      if (serial !== streamSerial || !state.snapshot || event.seq <= state.snapshot.lastSeq) return;
      // Sequence is global: another project's event can create a legitimate gap.
      if (event.seq > state.snapshot.lastSeq + 1) { void refresh(true); return; }
      const current = state.snapshot;
      const next = reduceEvent(current, event);
      if (next.draft !== current.draft && (state.pendingRestore || state.pendingDecision || !queue?.acceptSnapshot(next.draft))) next.draft = current.draft;
      publish({ snapshot: next });
      reconcileInput();
      const run = current.runs.find(item => item.id === event.runId);
      if (event.type === 'task.updated' && event.projectId === current.project.id) {
        const previous = state.tasks.find(item => item.data.taskId === event.data.taskId);
        const childStopped = run && event.data.taskId !== run.id && previous?.runId === run.id &&
          ['queued','running','waiting_input'].includes(previous.data.status) && ['cancelled','interrupted','failed'].includes(event.data.status) &&
          (!previous.data.threadId || previous.data.threadId === event.data.threadId) && (!previous.data.turnId || previous.data.turnId === event.data.turnId);
        if (!run || activeRun(run) || childStopped) publish({ tasks: [...state.tasks.filter(item => item.data.taskId !== event.data.taskId), event] });
      }
      if (event.type === 'validation.updated') publish({ validations: [...state.validations.filter(item => item.id !== event.data.id), event.data], validationRequests: state.validationRequests.filter(item => item.data.validationId !== event.data.id) });
      if (event.type === 'validation.requested' && (!run || activeRun(run))) publish({ validationRequests: [...state.validationRequests.filter(item => item.data.validationId !== event.data.validationId), event] });
      syncCandidate();
      if (event.type === 'run.finished' || event.type === 'proposal.updated' || (event.type === 'task.updated' && event.data.taskId === event.runId)) void refresh();
    }, connected => {
      if (serial !== streamSerial) return;
      publish({ connected });
      if (!connected) { clearTimeout(reconnectTimer); reconnectTimer = setTimeout(() => void refresh(true), 1000); }
      else clearTimeout(reconnectTimer);
      if (connected && opened) void refresh(true);
      if (connected) opened = true;
    });
  }
  function install(snapshot: ProjectSnapshot) {
    queue?.dispose();
    queue = createAutosave(snapshot.draft, async command => {
      const draft = await api.write(snapshot.project.id, command);
      if (state.snapshot?.project.id === draft.projectId && draft.version >= state.snapshot.draft.version) {
        publish({ snapshot: { ...state.snapshot, draft } });
      }
      return draft;
    }, save => publish({ save }));
    candidateQueue?.dispose(); candidateQueue = null;
    publish({ snapshot, save: queue.getState(), recovery: null, error: null, candidateId: null, candidateSave: null, tasks: snapshot.tasks ?? [], validations: snapshot.validations ?? [], validationRequests: snapshot.validationRequests ?? [] });
    syncCandidate(); startStream();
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
  let generateCommand: { commandId: string; message: string; mode: GenerationMode; expectedDraftVersion: number; runtimeId?: string } | null = null;
  let decisionCommand: { id: string; command: ProposalDecisionCommand } | null = null;
  let cancelCommand: { id: string; commandId: string } | null = null;
  let inputCommand: { id: string; commandId: string; requestId: string; response: unknown; runtimeId?: string } | null = null;
  function reconcileInput() {
    if (inputCommand && !state.snapshot?.runs.some(run => run.id === inputCommand!.id && activeRun(run) && run.inputRequest?.requestId === inputCommand!.requestId)) inputCommand = null;
  }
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
    if (decisionCommand) throw new Error('Önce öneri kararını yeniden deneyin.');
    await queue?.flush();
    if (state.pendingMode) await saveSettings(state.pendingMode);
  }
  async function leaveProject() {
    await flush(); await candidateQueue?.flush();
    if (generateCommand) throw new Error('Önce gönderimin sonucunu yeniden deneyin.');
    if (cancelCommand) await cancelRun(cancelCommand.id);
    const run = state.snapshot?.runs.find(activeRun);
    if (run) await cancelRun(run.id);
    await options.beforeSwitch?.();
  }
  async function cancelRun(id: string) {
    if (cancelCommand && cancelCommand.id !== id) throw new Error('Önce iptal sonucunu yeniden deneyin.');
    cancelCommand ??= { id, commandId: crypto.randomUUID() };
    publish({ pendingCancel: id });
    const { run } = await api.cancel(id, { commandId: cancelCommand.commandId }); cancelCommand = null;
    inputCommand = null; publish({ pendingCancel: null });
    if (state.snapshot) publish({ snapshot: { ...state.snapshot, runs: state.snapshot.runs.map(item => item.id === id ? run : item) } });
    await refresh();
  }
  async function generate(message: string) {
    if (!state.snapshot) throw new Error('Önce proje açın.');
    if (cancelCommand) await cancelRun(cancelCommand.id);
    if (!generateCommand) {
      if (state.snapshot.runs.some(activeRun)) throw new Error('Üretim sürüyor. Mesajınız korunuyor; iptal et ve gönder seçebilirsiniz.');
      if (state.snapshot.proposals.some(item => ['pending', 'stale'].includes(item.status))) throw new Error('Yeni üretimden önce öneriyi açıkça kapatın.');
      await flush();
      const runtimeId = await options.runtimeId?.();
      generateCommand = { commandId: crypto.randomUUID(), message, mode: state.snapshot.project.mode, expectedDraftVersion: queue!.getState().version, ...(runtimeId ? { runtimeId } : {}) };
      publish({ pendingGenerate: message });
    } else if (generateCommand.message !== message) throw new Error('Önce önceki gönderimi yeniden deneyin.');
    try {
      const result = await api.generate(state.snapshot.project.id, generateCommand);
      options.onGenerated?.(result.runId);
      generateCommand = null; publish({ pendingGenerate: null }); await refresh();
    } catch (error) {
      if (error instanceof ApiFailure && error.status >= 400 && error.status < 500) { generateCommand = null; publish({ pendingGenerate: null }); }
      throw error;
    }
  }
  async function knowledge() {
    try { publish({ knowledge: await api.knowledge(), knowledgeError: null }); }
    catch { publish({ knowledgeError: 'Kaynak ve kapsam bilgisine ulaşılamadı.' }); }
  }
  return {
    getState: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    initialize: (selected?: string | null) => action(async () => {
      const result = await api.status(); publish({ provider: result.status });
      const projects = await api.list(); publish({ projects });
      const id = projects.find(item => item.id === selected)?.id ?? projects[0]?.id;
      if (id) install(await api.get(id));
      await knowledge();
    }),
    open: (id: string) => action(async () => {
      await leaveProject(); install(await api.get(id)); restoreCommand = null;
    }),
    create: (name: string) => action(async () => {
      await leaveProject();
      if (createCommand && createCommand.name !== name) throw new Error('Önce önceki proje oluşturmayı yeniden deneyin.');
      createCommand ??= { commandId: crypto.randomUUID(), name };
      const snapshot = await api.create(createCommand); createCommand = null;
      publish({ projects: [...state.projects, snapshot.project] }); install(snapshot);
    }),
    edit(code: string) { if (!state.busy && !state.pendingRestore && !state.pendingDecision) queue?.edit(code); },
    editCandidate(code: string) { if (!state.busy && !state.pendingRestore && !state.pendingDecision) { options.candidateChanged?.(); candidateQueue?.edit(code); } },
    flushCandidate: () => action(async () => { await candidateQueue?.flush(); }),
    reconnect: () => action(async () => { const result = await api.status(); publish({ provider: result.status }); await refresh(true); await knowledge(); }),
    generate: (message: string) => action(() => generate(message)),
    cancel: () => action(async () => { const id = cancelCommand?.id ?? state.snapshot?.runs.find(activeRun)?.id; if (id) await cancelRun(id); }),
    cancelAndSend: (message: string) => action(async () => { const run = state.snapshot?.runs.find(activeRun); if (run) await cancelRun(run.id); await generate(message); }),
    input: (requestId: string, response: unknown) => action(async () => {
      const run = state.snapshot?.runs.find(item => activeRun(item) && item.inputRequest?.requestId === requestId);
      if (!run) throw new Error('Bu soru artık açık değil.');
      if (inputCommand && (inputCommand.id !== run.id || inputCommand.requestId !== requestId || JSON.stringify(inputCommand.response) !== JSON.stringify(response))) throw new Error('Önce önceki yanıtı yeniden deneyin.');
      if (!inputCommand) {
        const runtimeId = await options.runtimeId?.();
        inputCommand = { id: run.id, commandId: crypto.randomUUID(), requestId, response, ...(runtimeId ? { runtimeId } : {}) };
      }
      try { await api.input(run.id, { commandId: inputCommand.commandId, requestId, response, ...(inputCommand.runtimeId ? { runtimeId: inputCommand.runtimeId } : {}) }); inputCommand = null; await refresh(); }
      catch (error) { if (error instanceof ApiFailure && error.status >= 400 && error.status < 500) { inputCommand = null; await refresh(); } throw error; }
    }),
    decide: (actionType: ProposalDecisionCommand['action'], documents?: { resolvedCode?: string; nextCandidateCode?: string }) => action(async () => {
      if (!decisionCommand) {
        await flush(); await candidateQueue?.flush();
        const proposal = state.snapshot?.proposals.find(item => item.id === state.candidateId);
        if (!proposal || !queue) throw new Error('Açık öneri yok.');
        const command = { commandId: crypto.randomUUID(), expectedDraftVersion: queue.getState().version, expectedProposalVersion: proposal.version, action: actionType,
          ...(actionType === 'accept_all' ? { resolvedCode: proposal.candidateCode } : documents) } as ProposalDecisionCommand;
        decisionCommand = { id: proposal.id, command }; publish({ pendingDecision: true });
      }
      try {
        await api.decide(decisionCommand.id, decisionCommand.command);
        decisionCommand = null; publish({ pendingDecision: false }); await refresh();
      } catch (error) {
        if (error instanceof ApiFailure && error.status >= 400 && error.status < 500) { decisionCommand = null; publish({ pendingDecision: false }); await refresh(); }
        throw error;
      }
    }),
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
      if (!restoreCommand) { await flush(); await candidateQueue?.flush(); } if (!state.snapshot || !queue) return;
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
    refresh: () => refresh(true),
    dispose() { ++streamSerial; clearTimeout(reconnectTimer); closeStream?.(); queue?.dispose(); candidateQueue?.dispose(); },
  };
}
export type ProjectState = ReturnType<typeof createProjectState>;
