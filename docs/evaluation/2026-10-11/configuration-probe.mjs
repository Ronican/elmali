import { writeFile } from 'node:fs/promises';
import { createCodexProvider } from '../../../server/codex.ts';
import { CodexTransport } from '../../../server/codex-transport.ts';

const evidence = { kind: 'official isolated adapter configuration-only diagnostic after fix', at: new Date().toISOString(),
  sourceCommit: '04aad21375c3a553930629a963a088465d2be2fb', configurationReads: [], catalog: [], effectiveThreads: [], turnStarts: 0, ownedAdapterClosed: false };
const originalRequest = CodexTransport.prototype.request;
CodexTransport.prototype.request = async function(method, params) {
  if (method === 'turn/start') { evidence.turnStarts++; throw new Error('Inference forbidden in configuration diagnostic'); }
  const result = await originalRequest.call(this, method, params);
  if (method === 'config/read') evidence.configurationReads.push({ model: result.config?.model ?? null,
    modelReasoningEffort: result.config?.model_reasoning_effort ?? result.config?.modelReasoningEffort ?? null });
  if (method === 'model/list') evidence.catalog.push(...result.data.map(model => ({ model: model.model, isDefault: model.isDefault,
    defaultReasoningEffort: model.defaultReasoningEffort, supportedReasoningEfforts: model.supportedReasoningEfforts.map(effort => effort.reasoningEffort) })));
  if (method === 'thread/start' || method === 'thread/resume') evidence.effectiveThreads.push({ method, threadId: result.thread?.id,
    model: result.model, reasoningEffort: result.reasoningEffort, modelProvider: result.modelProvider });
  return result;
};
const provider = createCodexProvider({ workspaceDir: '/private/var/folders/wm/plt005ss4391cyjn7jmp1xh40000gn/T/elmali-t15-product-M6ULz3/data/codex-workspace' });
try {
  await provider.connect();
  const threadId = await provider.startThread();
  await provider.resumeThread(threadId);
} finally {
  await provider.close();
  evidence.ownedAdapterClosed = true;
  CodexTransport.prototype.request = originalRequest;
  evidence.configuredAndSelectedModelDiffer = evidence.effectiveThreads.some(thread => thread.model !== evidence.configurationReads.at(-1)?.model);
  evidence.note = 'No inference, auth file/token/secret output, or budget/model/effort override. Public start/resume acknowledgements measured; historic failed-run settings were not persisted publicly.';
  await writeFile(new URL('./official-config-diagnostic-after-fix.json', import.meta.url), JSON.stringify(evidence, null, 2) + '\n');
}
if (evidence.turnStarts || evidence.configuredAndSelectedModelDiffer || evidence.effectiveThreads.length !== 2) throw new Error('Configuration diagnostic failed');
console.log(JSON.stringify({ turnStarts: evidence.turnStarts, ownedAdapterClosed: evidence.ownedAdapterClosed, effectiveThreads: evidence.effectiveThreads }));
