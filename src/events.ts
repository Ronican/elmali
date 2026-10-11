import type { AppEvent, Run } from '../shared/types';
import type { ProjectSnapshot } from './api';

export const activeRun = (run: Run) => ['queued', 'running', 'waiting_input'].includes(run.status);
function put<T extends { id: string }>(items: T[], value: T) { return items.some(item => item.id === value.id) ? items.map(item => item.id === value.id ? value : item) : [...items, value]; }
export function reduceEvent(snapshot: ProjectSnapshot, event: AppEvent): ProjectSnapshot {
  if (event.projectId !== snapshot.project.id || event.seq <= snapshot.lastSeq) return snapshot;
  const next = { ...snapshot, lastSeq: event.seq };
  const run = snapshot.runs.find(item => item.id === event.runId);
  if (run && !activeRun(run) && ['message.delta', 'input.requested', 'proposal.ready', 'task.updated'].includes(event.type)) return next;
  switch (event.type) {
    case 'project.updated': if (event.data.settingsVersion >= snapshot.project.settingsVersion) next.project = event.data; break;
    case 'draft.updated': if (event.data.version >= snapshot.draft.version) next.draft = event.data; break;
    case 'message.created': next.messages = put(snapshot.messages, event.data); break;
    case 'message.delta': next.messages = snapshot.messages.map(item => item.id === event.data.messageId ? { ...item, content: item.content + event.data.delta } : item); break;
    case 'run.started': next.runs = put(snapshot.runs, event.data); break;
    case 'run.finished': next.runs = put(snapshot.runs, { ...event.data, inputRequest: undefined }); break;
    case 'task.updated': if (run && event.data.taskId === run.id && activeRun(run)) next.runs = put(snapshot.runs, { ...run, status: event.data.status, inputRequest: event.data.status === 'waiting_input' ? run.inputRequest : undefined }); break;
    case 'input.requested': if (run && !run.inputRequest) next.runs = put(snapshot.runs, { ...run, status: 'waiting_input', inputRequest: event.data }); break;
    case 'proposal.ready': case 'proposal.updated': {
      const previous = snapshot.proposals.find(item => item.id === event.data.id);
      if (!previous || previous.version <= event.data.version) next.proposals = put(snapshot.proposals, event.data);
      break;
    }
    case 'revision.created': next.revisions = put(snapshot.revisions, event.data); next.project = { ...snapshot.project, activeRevisionId: event.data.id }; break;
  }
  return next;
}
