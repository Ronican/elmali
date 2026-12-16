import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createAgyProvider, DEFAULT_AGY_FAST_MODEL, DEFAULT_AGY_MODEL } from './agy.ts';
import type { CodexEvent } from './provider-codex.ts';

const defaultModelsOutput = [
  '\r\x1b[2Kgemini-4-neon-high             Gemini 4 Neon (High)',
  'gemini-4-neon-low              Gemini 4 Neon (Low)',
  'gemini-4-carbon-low            Gemini 4 Carbon (Low)',
  'gemini-4-hydrogen-high         Gemini 4 Hydrogen (High)',
].join('\n') + '\n';

// Fake agy CLI reads its behavior from config.json beside it because the provider passes only an allowlisted environment.
const fakeCli = (dir: string) => `#!${process.execPath}
const fs = require('node:fs'); const path = require('node:path');
const config = JSON.parse(fs.readFileSync(path.join(${JSON.stringify(dir)}, 'config.json'), 'utf8'));
const args = process.argv.slice(2);
const out = value => process.stdout.write(JSON.stringify(value) + '\\n');
if (args[0] === 'login' && args[1] === '--status') {
  if (config.loginStdout) process.stdout.write(config.loginStdout);
  if (config.loginStderr) process.stderr.write(config.loginStderr);
  process.exit(config.loginExit ?? 0);
}
if (args[0] === 'models') {
  if (config.modelsStdout !== undefined) process.stdout.write(config.modelsStdout);
  process.exit(config.modelsExit ?? 0);
}
let input = ''; process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('end', () => {
  fs.appendFileSync(path.join(${JSON.stringify(dir)}, 'calls.jsonl'), JSON.stringify({ args, envKeys: Object.keys(process.env), input, pid: process.pid }) + '\\n');
  const convIndex = args.indexOf('--conversation');
  const conversation_id = convIndex >= 0 ? args[convIndex + 1] : (config.convId ?? 'conv-' + Math.random().toString(36).slice(2, 10));
  const mode = config.modes.shift() ?? 'ok';
  fs.writeFileSync(path.join(${JSON.stringify(dir)}, 'config.json'), JSON.stringify(config));
  if (mode === 'crash') process.exit(1);
  const requestedModel = args[args.indexOf('--model') + 1];
  const initModel = config.initModel ?? requestedModel;
  const permissionMode = config.permissionMode ?? 'strict';
  out({ event: 'init', conversation_id, init: { model: initModel, cwd: process.cwd(), tools: ['run_command', 'read_file'], permission_mode: permissionMode } });
  if (mode === 'hang') { setInterval(() => {}, 1000); return; }
  if (mode === 'tool_done') {
    out({ event: 'step_update', step_update: { conversation_id, step_index: 1, state: 'DONE', step_type: 'tool', tool_name: 'run_command' } });
    setInterval(() => {}, 1000);
    return;
  }
  if (mode === 'tool_denied') {
    out({ event: 'step_update', step_update: { conversation_id, step_index: 1, state: 'ERROR', step_type: 'tool', tool_name: 'run_command', tool_info: { name: 'run_command', error: { type: 'TOOL_ERROR', message: 'Permission denied' } } } });
  }
  if (mode === 'auth') {
    out({ event: 'result', result: { conversation_id, status: 'ERROR', response: '', error: 'authentication required: token expired (401)' } });
    process.exit(1);
  }
  if (mode === 'rate') {
    out({ event: 'result', result: { conversation_id, status: 'ERROR', response: '', error: 'quota exceeded: rate limit (429)' } });
    process.exit(1);
  }
  out({ event: 'step_update', step_update: { conversation_id, step_index: 2, state: 'ACTIVE', step_type: 'agent_response', text_delta: '{"code":"s(\\\\"bd\\\\")","explanation":"Kı' } });
  out({ event: 'step_update', step_update: { conversation_id, step_index: 2, state: 'DONE', step_type: 'agent_response', text_delta: 'sa açıklama"}' } });
  out({ event: 'result', result: { conversation_id, status: 'SUCCESS', response: '{"code":"s(\\"bd\\")","explanation":"Kısa açıklama"}', structured_output: { code: 's("bd")', explanation: 'Kısa açıklama' } } });
});
`;

let dir: string; let command: string; let events: CodexEvent[];

async function configure(config: {
  modes?: string[];
  initModel?: string;
  permissionMode?: string;
  convId?: string;
  loginStdout?: string;
  loginStderr?: string;
  loginExit?: number;
  modelsStdout?: string;
  modelsExit?: number;
}) {
  await writeFile(join(dir, 'config.json'), JSON.stringify({
    modes: [],
    loginStdout: 'Signed in as user@example.com (Google OAuth).\n',
    loginExit: 0,
    modelsStdout: defaultModelsOutput,
    modelsExit: 0,
    ...config,
  }));
}

async function calls() {
  return (await readFile(join(dir, 'calls.jsonl'), 'utf8').catch(() => ''))
    .trim()
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line) as { args: string[]; envKeys: string[]; input: string; pid: number });
}

function provider(options: { model?: string; fastModel?: string; effort?: string; agyCommand?: string } = {}) {
  const value = createAgyProvider({ workspaceDir: dir, agyCommand: command, ...options });
  value.subscribe(event => events.push(event));
  return value;
}

const finished = async (count = 1) => {
  for (let attempt = 0; attempt < 200 && events.filter(event => event.type === 'finished').length < count; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  return events.filter((event): event is CodexEvent & { type: 'finished' } => event.type === 'finished');
};

const schema = {
  type: 'object',
  properties: { code: { type: 'string' }, explanation: { type: 'string' } },
  required: ['code', 'explanation'],
  additionalProperties: false,
};

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'elmali-agy-provider-'));
  command = join(dir, 'agy');
  await writeFile(command, fakeCli(dir), { mode: 0o700 });
  events = [];
});

afterEach(async () => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  await rm(dir, { recursive: true, force: true });
});

test('connect accepts Google OAuth login when configured models exist in catalog and rejects invalid auth/catalog states', async () => {
  await configure({});
  const ok = await provider().connect();
  expect(ok.status).toEqual({
    connected: true,
    authMethod: 'antigravity',
    features: ['resume', 'isolated-sessions', 'structured-output'],
  });
  expect(ok.models.map(item => item.id)).toContain(DEFAULT_AGY_MODEL);

  await configure({ loginExit: 1, loginStdout: '', loginStderr: 'Not signed in' });
  expect((await provider().connect()).status).toMatchObject({ connected: false, authMethod: 'none' });

  await configure({ loginExit: 0, loginStdout: 'Signed in with API key\n' });
  expect((await provider().connect()).status).toMatchObject({ connected: false, authMethod: 'unknown' });

  await configure({ modelsStdout: 'gemini-4-neon-high Gemini 4 Neon (High)\n' });
  expect((await provider().connect()).status).toMatchObject({ connected: false, authMethod: 'unknown' });

  expect((await provider({ agyCommand: join(dir, 'missing-agy') }).connect()).status).toMatchObject({
    connected: false,
    authMethod: 'unknown',
  });
});

test('turns run tool-isolated, strip API keys, return structured output and resume via --conversation', async () => {
  await configure({ modes: ['ok', 'ok'], convId: 'agy-conv-123' });
  process.env.GEMINI_API_KEY = 'must-not-reach-cli';
  process.env.GOOGLE_API_KEY = 'must-not-reach-cli';
  process.env.ANTHROPIC_API_KEY = 'must-not-reach-cli';

  const agy = provider();
  await agy.connect();
  const threadId = await agy.startThread();

  const first = await agy.startTurn({
    threadId,
    input: 'ilk istek',
    instructions: 'SABİT STRUDEL BİLGİSİ',
    outputSchema: schema,
    deadlineMs: 5000,
  });
  const [done] = await finished();
  await agy.startTurn({ threadId, input: 'onar', outputSchema: schema, deadlineMs: 5000 });
  await finished(2);

  expect(first).toEqual({ threadId, turnId: expect.any(String) });
  expect(done).toMatchObject({ threadId, turnId: first.turnId, status: 'completed' });
  expect(JSON.parse(done.text)).toEqual({ code: 's("bd")', explanation: 'Kısa açıklama' });
  expect(
    events
      .filter(event => event.type === 'delta' && event.turnId === first.turnId)
      .map(event => (event.type === 'delta' ? event.text : ''))
      .join(''),
  ).toBe('{"code":"s(\\"bd\\")","explanation":"Kısa açıklama"}');

  const [one, two] = await calls();
  expect(one.args).toEqual(expect.arrayContaining([
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--disable-slash-commands',
    '--model', DEFAULT_AGY_MODEL,
  ]));
  expect(one.args).not.toContain('--effort');
  expect(one.args).not.toContain('--conversation');
  expect(one.args[one.args.indexOf('--json-schema') + 1]).toBe(JSON.stringify(schema));

  const settings = JSON.parse(one.args[one.args.indexOf('--settings') + 1]) as {
    toolPermission: string;
    modelProvider: string;
    permissions: { deny: string[] };
  };
  expect(settings.toolPermission).toBe('strict');
  expect(settings.modelProvider).toBe('');
  expect(settings.permissions.deny).toEqual(
    expect.arrayContaining(['command(*)', 'read_file(*)', 'write_file(*)', 'read_url(*)', 'execute_url(*)', 'mcp(*)']),
  );

  const firstUser = JSON.parse(one.input.trim()) as { event: string; message: { content: string } };
  expect(firstUser.event).toBe('user');
  expect(firstUser.message.content).toContain('SABİT STRUDEL BİLGİSİ');
  expect(firstUser.message.content).toContain('ilk istek');

  expect(two.args).toEqual(expect.arrayContaining(['--conversation', 'agy-conv-123']));
  expect(one.envKeys).not.toContain('GEMINI_API_KEY');
  expect(one.envKeys).not.toContain('GOOGLE_API_KEY');
  expect(one.envKeys).not.toContain('ANTHROPIC_API_KEY');
});

test('tier and child effort select exact catalog slugs without conflicting --effort flags', async () => {
  await configure({
    modes: ['ok', 'ok', 'ok', 'ok'],
    modelsStdout: `${defaultModelsOutput}custom-no-suffix Custom Model\n`,
  });
  const agy = provider();
  await agy.connect();

  await agy.startTurn({ threadId: await agy.startThread(), input: 'hızlı', tier: 'fast', effort: 'low', outputSchema: schema, deadlineMs: 5000 });
  await finished();
  await agy.startTurn({ threadId: await agy.startThread(), input: 'standart', outputSchema: schema, deadlineMs: 5000 });
  await finished(2);
  await agy.startTurn({ threadId: await agy.startThread(), input: 'incele', effort: 'low', outputSchema: schema, deadlineMs: 5000 });
  await finished(3);

  const custom = provider({ model: 'custom-no-suffix', fastModel: 'gemini-4-carbon-low' });
  await custom.connect();
  await custom.startTurn({ threadId: await custom.startThread(), input: 'özel', effort: 'low', outputSchema: schema, deadlineMs: 5000 });
  await finished(4);

  const logged = await calls();
  const modelOf = (call: { args: string[] }) => call.args[call.args.indexOf('--model') + 1];
  expect(logged.map(modelOf)).toEqual([DEFAULT_AGY_FAST_MODEL, DEFAULT_AGY_MODEL, 'gemini-4-neon-low', 'custom-no-suffix']);
  expect(logged[0].args).not.toContain('--effort');
  expect(logged[1].args).not.toContain('--effort');
  expect(logged[2].args).not.toContain('--effort');
  expect(logged[3].args).toEqual(expect.arrayContaining(['--effort', 'low']));
});

test('security guards reject mismatched model, non-strict permission mode, or completed tool execution while allowing denied tool attempts', async () => {
  await configure({ modes: ['hang'], initModel: 'gemini-4-carbon-low' });
  const agy = provider();
  await agy.connect();
  await agy.startTurn({ threadId: await agy.startThread(), input: 'a', outputSchema: schema, deadlineMs: 5000 });
  expect((await finished(1))[0]).toMatchObject({ status: 'failed', reason: 'PROVIDER_UNAVAILABLE' });

  await configure({ modes: ['hang'], permissionMode: 'always-proceed' });
  await agy.startTurn({ threadId: await agy.startThread(), input: 'b', outputSchema: schema, deadlineMs: 5000 });
  expect((await finished(2))[1]).toMatchObject({ status: 'failed', reason: 'PROVIDER_UNAVAILABLE' });

  await configure({ modes: ['tool_done'] });
  await agy.startTurn({ threadId: await agy.startThread(), input: 'c', outputSchema: schema, deadlineMs: 5000 });
  expect((await finished(3))[2]).toMatchObject({ status: 'failed', reason: 'PROVIDER_UNAVAILABLE' });

  await configure({ modes: ['tool_denied'] });
  await agy.startTurn({ threadId: await agy.startThread(), input: 'd', outputSchema: schema, deadlineMs: 5000 });
  expect((await finished(4))[3]).toMatchObject({ status: 'completed' });
});

test('auth, rate limit, crash, and concurrent active session failures preserve expected codes', async () => {
  await configure({ modes: ['auth', 'rate', 'crash', 'hang'] });
  const agy = provider();
  await agy.connect();

  await agy.startTurn({ threadId: await agy.startThread(), input: 'a', outputSchema: schema, deadlineMs: 5000 });
  await finished(1);
  await agy.startTurn({ threadId: await agy.startThread(), input: 'b', outputSchema: schema, deadlineMs: 5000 });
  await finished(2);
  await agy.startTurn({ threadId: await agy.startThread(), input: 'c', outputSchema: schema, deadlineMs: 5000 });
  await finished(3);

  expect((await finished(3)).map(event => [event.status, event.reason])).toEqual([
    ['failed', 'AUTH_REQUIRED'],
    ['failed', 'RATE_LIMITED'],
    ['failed', 'PROVIDER_UNAVAILABLE'],
  ]);

  const busy = await agy.startThread();
  await agy.startTurn({ threadId: busy, input: 'd', outputSchema: schema, deadlineMs: 5000 });
  await expect(agy.startTurn({ threadId: busy, input: 'e', outputSchema: schema, deadlineMs: 5000 })).rejects.toThrow('RUN_ACTIVE');
  await agy.close();
});

test('deadline, cancel, pauseDeadline and resumeDeadline stop the CLI process cleanly', async () => {
  await configure({ modes: ['hang', 'hang', 'hang'] });
  const agy = provider();
  await agy.connect();

  const paused = await agy.startThread();
  await agy.startTurn({ threadId: paused, input: 'pause', outputSchema: schema, deadlineMs: 120 });
  agy.pauseDeadline(paused);
  await new Promise(resolve => setTimeout(resolve, 200));
  expect(events.filter(event => event.type === 'finished')).toHaveLength(0);
  agy.resumeDeadline(paused, 80);
  expect((await finished(1))[0]).toMatchObject({ threadId: paused, status: 'failed', reason: 'BUDGET_EXCEEDED' });

  const slow = await agy.startThread();
  const cancelled = await agy.startThread();
  await agy.startTurn({ threadId: slow, input: 'a', outputSchema: schema, deadlineMs: 250 });
  await agy.startTurn({ threadId: cancelled, input: 'b', outputSchema: schema, deadlineMs: 5000 });
  for (let attempt = 0; attempt < 200 && (await calls()).length < 3; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  await agy.cancel(cancelled);
  const results = await finished(3);

  expect(results.map(event => [event.threadId, event.status, event.reason])).toEqual(
    expect.arrayContaining([
      [slow, 'failed', 'BUDGET_EXCEEDED'],
      [cancelled, 'cancelled', undefined],
    ]),
  );
  const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  for (let attempt = 0; attempt < 200 && (await calls()).some(call => alive(call.pid)); attempt++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  expect((await calls()).map(call => alive(call.pid))).toEqual([false, false, false]);
});
