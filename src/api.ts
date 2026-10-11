import type { ApiError, Draft, DraftWriteCommand, GenerationMode, Message, Project, Proposal, Revision, Run } from '../shared/types';

export interface ProjectSnapshot {
  project: Project; draft: Draft; revisions: Revision[]; messages: Message[]; proposals: Proposal[]; runs: Run[];
}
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
    list: () => request<Project[]>('/api/projects'),
    get: (id: string) => request<ProjectSnapshot>(path(id)),
    create: (command: { commandId: string; name: string }) => request<ProjectSnapshot>('/api/projects', 'POST', command),
    write: (id: string, command: DraftWriteCommand) => request<Draft>(`${path(id)}/draft`, 'PATCH', command),
    settings: (id: string, command: SettingsCommand) => request<Project>(path(id), 'PATCH', command),
    restore: (id: string, command: RestoreCommand) => request<ProjectSnapshot>(`${path(id)}/restore`, 'POST', command),
  };
}
export type StudioApi = ReturnType<typeof createApi>;
