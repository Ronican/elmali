import type { LibrarySample, SaveSample } from '../shared/samples';
import type { ApiError, AppEvent, Draft, DraftWriteCommand, GenerationMode, KnowledgeSummary, Project, ProjectSnapshot as SharedProjectSnapshot, Proposal, ProposalDecisionCommand, ProviderStatus, Revision, Run, Validation, ValidationResultCommand, ValidationRuntime } from '../shared/types';

export type ProjectSnapshot = SharedProjectSnapshot;
export interface SettingsCommand { commandId: string; mode: GenerationMode; expectedSettingsVersion: number }
export interface RestoreCommand { commandId: string; revisionId: string; expectedDraftVersion: number }
export class ApiFailure extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export function createApi(fetcher: typeof fetch = fetch) {
  const fetchLocal = (path: string, options: RequestInit) => fetcher(path, options).catch(() => {
    throw new ApiFailure(0, 'NETWORK_ERROR', 'Sunucuya ulaşılamadı. Yerel metni koruyarak yeniden deneyin.');
  });
  let csrfToken = '';
  let session: Promise<void> | null = null;
  async function connect() {
    session ??= (async () => {
      const response = await fetchLocal('/api/session', { credentials: 'same-origin' });
      if (!response.ok) throw new ApiFailure(response.status, 'AUTH_REQUIRED', 'Yerel oturum açılamadı. Yeniden deneyin.');
      const body: unknown = await response.json();
      if (!body || typeof body !== 'object' || !('csrfToken' in body) || typeof body.csrfToken !== 'string') throw new Error('Yerel oturum yanıtı geçersiz.');
      csrfToken = body.csrfToken;
    })().catch(error => { session = null; throw error; });
    await session;
  }
  async function request<T>(path: string, method = 'GET', command?: unknown): Promise<T> {
    await connect();
    const options: RequestInit = { method, credentials: 'same-origin', headers: command ? { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken } : {}, ...(command ? { body: JSON.stringify(command) } : {}) };
    let response = await fetchLocal(path, options);
    if (response.status === 401) {
      session = null; await connect();
      if (command) options.headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken };
      response = await fetchLocal(path, options);
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null) as ApiError | null;
      throw new ApiFailure(response.status, body?.error?.code ?? 'INTERNAL_ERROR', body?.error?.message ?? 'İstek tamamlanamadı. Yeniden deneyin.');
    }
    return response.json() as Promise<T>;
  }
  const path = (id: string) => `/api/projects/${encodeURIComponent(id)}`;
  return {
    samples: () => request<LibrarySample[]>('/api/samples'),
    saveSample: (command: SaveSample) => request<LibrarySample>('/api/samples', 'POST', command),
    status: () => request<{ status: ProviderStatus }>('/api/status'),
    knowledge: () => request<KnowledgeSummary>('/api/knowledge'),
    registerRuntime: (command: { commandId: string; runtimeEpoch: number; engineVersion: string; sampleManifestVersion: string }) => request<ValidationRuntime>('/api/runtimes', 'POST', command),
    renewRuntime: (id: string, command: { commandId: string; runtimeEpoch: number }) => request<ValidationRuntime>(`/api/runtimes/${encodeURIComponent(id)}`, 'PATCH', command),
    validationResult: (id: string, command: ValidationResultCommand) => request<Validation>(`/api/validations/${encodeURIComponent(id)}/result`, 'POST', command),
    list: () => request<Project[]>('/api/projects'),
    get: (id: string) => request<ProjectSnapshot>(path(id)),
    create: (command: { commandId: string; name: string }) => request<ProjectSnapshot>('/api/projects', 'POST', command),
    write: (id: string, command: DraftWriteCommand) => request<Draft>(`${path(id)}/draft`, 'PATCH', command),
    settings: (id: string, command: SettingsCommand) => request<Project>(path(id), 'PATCH', command),
    restore: (id: string, command: RestoreCommand) => request<ProjectSnapshot>(`${path(id)}/restore`, 'POST', command),
    generate: (id: string, command: { commandId: string; message: string; mode: GenerationMode; expectedDraftVersion: number; runtimeId?: string }) => request<{ run: Run; runId: string }>(`${path(id)}/runs`, 'POST', command),
    cancel: (id: string, command: { commandId: string }) => request<{ run: Run }>(`/api/runs/${encodeURIComponent(id)}/cancel`, 'POST', command),
    input: (id: string, command: { commandId: string; requestId: string; response: unknown; runtimeId?: string }) => request<{ run: Run }>(`/api/runs/${encodeURIComponent(id)}/input`, 'POST', command),
    candidate: (id: string, command: { commandId: string; candidateCode: string; expectedProposalVersion: number }) => request<{ proposal: Proposal }>(`/api/proposals/${encodeURIComponent(id)}`, 'PATCH', command),
    decide: (id: string, command: ProposalDecisionCommand) => request<{ proposal: Proposal; draft: Draft; revision?: Revision }>(`/api/proposals/${encodeURIComponent(id)}/decisions`, 'POST', command),
    events(id: string, after: number, receive: (event: AppEvent) => void, connection: (connected: boolean) => void) {
      const source = new EventSource(`${path(id)}/events?after=${after}`, { withCredentials: true });
      source.onopen = () => connection(true);
      source.onerror = () => connection(false);
      source.onmessage = message => {
        try {
          const event: AppEvent = JSON.parse(message.data);
          if (!Number.isSafeInteger(event.seq) || event.seq < 1 || event.projectId !== id || typeof event.type !== 'string' || !event.data) throw new Error('Invalid event');
          receive(event);
        } catch { connection(false); source.close(); }
      };
      return () => source.close();
    },
  };
}
export type StudioApi = ReturnType<typeof createApi>;
