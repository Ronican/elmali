// Application contracts from docs/contracts.md; provider wire schemas belong to the adapter.
export type GenerationMode = 'fast' | 'standard';
export type RunStatus = 'queued' | 'running' | 'waiting_input' | 'completed' | 'failed' | 'cancelled' | 'interrupted';

export interface HealthResponse { ok: true }

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  mode: GenerationMode;
  settingsVersion: number;
  activeRevisionId: string | null;
  brief: string;
}

export interface Draft {
  projectId: string;
  code: string;
  version: number;
  codeHash: string;
  updatedAt: string;
}

export interface Revision {
  readonly id: string;
  readonly projectId: string;
  readonly parentId: string | null;
  readonly code: string;
  readonly codeHash: string;
  readonly origin: 'manual' | 'proposal' | 'restore';
  readonly durationSeconds?: number;
  readonly createdAt: string;
}

export interface Message {
  id: string;
  projectId: string;
  runId?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sourceIds: string[];
  createdAt: string;
}

export interface InputSnapshot {
  readonly draftVersion: number;
  readonly codeHash: string;
  readonly code: string;
  readonly message: string;
  readonly brief: string;
  readonly sourceIds: readonly string[];
}

export interface ProviderIds {
  threadId?: string;
  turnId?: string;
  childThreadIds?: string[];
}

export interface ProviderStatus {
  connected: boolean;
  authMethod: 'antigravity' | 'chatgpt' | 'claude' | 'none' | 'unknown';
  features: string[];
}

export interface KnowledgeSummary {
  corpusVersion: string | null;
  sources: {
    id: string; title: string; url: string; publisher: string; license: string; accessedAt: string;
    status: 'candidate' | 'sourced' | 'stale' | 'rejected';
  }[];
  coverage: {
    genreId: string; title: string; family: 'techno' | 'house';
    knowledge: 'candidate' | 'sourced' | 'stale' | 'rejected'; sourceIds: string[];
    verifiedRecipeIds: string[]; listeningReviewedRecipeIds: string[];
  }[];
  gaps: string[];
}

export interface Run {
  id: string;
  projectId: string;
  mode: GenerationMode;
  inputSnapshot: InputSnapshot;
  status: RunStatus;
  finishReason?: string;
  providerIds: ProviderIds;
  deadline: string;
  durationSeconds?: number;
  metrics?: { wallMs: number; waitingMs: number; activeMs: number };
  inputRequest?: InputRequest;
  usage?: { inputTokens: number; outputTokens: number };
}

export interface Proposal {
  id: string;
  runId: string;
  baseCode: string;
  baseDraftVersion: number;
  baseCodeHash: string;
  candidateCode: string;
  version: number;
  status: 'pending' | 'stale' | 'accepted' | 'rejected' | 'closed';
}

export interface ProjectSnapshot {
  project: Project; draft: Draft; revisions: Revision[]; messages: Message[]; proposals: Proposal[]; runs: Run[];
  lastSeq: number;
  tasks: Extract<AppEvent, { type: 'task.updated' }>[];
  validations: Validation[];
  validationRequests: Extract<AppEvent, { type: 'validation.requested' }>[];
}

export type CheckStatus = 'not_run' | 'waiting_audio' | 'passed' | 'failed' | 'stale' | 'unavailable';
export interface ValidationCheck {
  status: CheckStatus;
  message?: string;
}
export interface ValidationChecks {
  syntax: ValidationCheck;
  runtime: ValidationCheck;
  sample: ValidationCheck;
  audioHealth: ValidationCheck;
}
export interface Validation {
  id: string;
  assignedRuntimeId?: string;
  runtimeEpoch?: number;
  codeHash: string;
  engineVersion: string;
  sampleManifestVersion: string;
  checks: ValidationChecks;
  createdAt: string;
}

export interface ValidationRuntime {
  runtimeId: string;
  runtimeEpoch: number;
  engineVersion: string;
  sampleManifestVersion: string;
  expiresAt: string;
}

export interface ValidationRequest {
  validationId: string;
  assignedRuntimeId: string;
  runtimeEpoch: number;
  codeHash: string;
  code: string;
  engineVersion: string;
  sampleManifestVersion: string;
  durationSeconds: number;
}

export interface ValidationResultCommand {
  commandId: string;
  assignedRuntimeId: string;
  runtimeEpoch: number;
  codeHash: string;
  engineVersion: string;
  sampleManifestVersion: string;
  checks: ValidationChecks;
}

export interface ApiError {
  error: {
    code: 'VERSION_CONFLICT' | 'PROPOSAL_STALE' | 'RUN_ACTIVE' | 'AUTH_REQUIRED'
      | 'RATE_LIMITED' | 'PROVIDER_UNAVAILABLE' | 'VALIDATION_FAILED'
      | 'AUDIO_UNAVAILABLE' | 'BUDGET_EXCEEDED' | 'FORBIDDEN' | 'INTERNAL_ERROR';
    message: string;
    retryable: boolean;
    details?: Record<string, unknown>;
  };
}

export interface DraftWriteCommand {
  commandId: string;
  code: string;
  expectedVersion: number;
}

interface DecisionVersion {
  commandId: string;
  expectedDraftVersion: number;
  expectedProposalVersion: number;
}
export type ProposalDecisionCommand = DecisionVersion & (
  | { action: 'accept'; resolvedCode: string; nextCandidateCode: string }
  | { action: 'reject'; nextCandidateCode: string }
  | { action: 'accept_all'; resolvedCode: string }
  | { action: 'reject_all' | 'close' }
);

export interface InputRequest {
  requestId: string;
  kind: 'permission' | 'question';
  prompt: string;
  options?: string[];
  questions?: { id: string; question: string; options: string[] }[];
}

export interface EventData {
  'project.created': Project;
  'project.updated': Project;
  'draft.updated': Draft;
  'message.created': Message;
  'run.started': Run;
  'message.delta': { messageId: string; delta: string };
  'task.updated': { taskId: string; name: string; status: RunStatus; threadId?: string; turnId?: string; result?: string };
  'input.requested': InputRequest;
  'validation.requested': ValidationRequest;
  'validation.updated': Validation;
  'proposal.ready': Proposal;
  'proposal.updated': Proposal;
  'revision.created': Revision;
  'run.finished': Run;
}

export type AppEvent = {
  [K in keyof EventData]: {
    seq: number;
    type: K;
    projectId: string;
    runId?: string;
    at: string;
    data: EventData[K];
  }
}[keyof EventData];

export type TransportState = 'stopped' | 'preparing' | 'playing' | 'queued' | 'previewing' | 'error';
export interface AudioSnapshot {
  readonly code: string;
  readonly codeHash: string;
  readonly engineVersion: string;
  readonly sampleManifestVersion: string;
}
export interface AudioMessageIdentity {
  requestId: string;
  runtimeEpoch: number;
}
export type AudioCommand = AudioMessageIdentity & (
  | { type: 'prepare' | 'validate' | 'play' | 'scheduleApply' | 'preview'; codeHash: string; snapshot: AudioSnapshot }
  | { type: 'stop' | 'dispose' }
);
export type AudioEvent = AudioMessageIdentity & (
  | { type: 'ready'; codeHash: string }
  | { type: 'validationResult'; codeHash: string; checks: ValidationChecks }
  | { type: 'transportState'; state: TransportState; codeHash?: string; bpm?: number; cycle?: number }
  | { type: 'applied'; codeHash: string; cycle: number }
  | { type: 'runtimeError'; codeHash?: string; message: string }
);
