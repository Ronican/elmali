import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';

test('default E2E host uses explicit fixture and cannot launch official Codex', async () => {
  const blockedPath = await mkdtemp(join(tmpdir(), 'elmali-test-host-path-'));
  await writeFile(join(blockedPath, 'codex'), '#!/bin/sh\necho TEST_ONLY_CODEX_BLOCKED >&2\nexit 98\n', { mode: 0o700 });
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: blockedPath, ELMALI_TEST_PORT: '4315' }; delete env.ELMALI_STUDIO_FIXTURE;
  const child = spawn(process.execPath, ['scripts/test-server.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; child.stdout.on('data', bytes => { output += String(bytes); }); child.stderr.on('data', bytes => { output += String(bytes); });
  try {
    const origin = 'http://127.0.0.1:4315';
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error(output);
      if (await fetch(`${origin}/api/health`).then(response => response.ok).catch(() => false)) { ready = true; break; }
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    expect(ready, output).toBe(true);
    const session = await fetch(`${origin}/api/session`);
    const cookie = session.headers.get('set-cookie')!.split(';')[0]; const { csrfToken } = await session.json();
    const headers = { Cookie: cookie, Origin: origin, 'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json' };
    const status = await fetch(`${origin}/api/status`, { headers }).then(response => response.json());
    expect(status.status.connected, output).toBe(true);
    expect(await fetch(`${origin}/__studio/stats`, { headers }).then(response => response.json())).toMatchObject({ starts: 0 });
    const project = await fetch(`${origin}/api/projects`, { method: 'POST', headers, body: JSON.stringify({ commandId: 'fixture-host-project', name: 'Fixture host isolation' }) }).then(response => response.json());
    const response = await fetch(`${origin}/api/projects/${project.project.id}/runs`, { method: 'POST', headers, body: JSON.stringify({ commandId: 'fixture-host-run', message: 'bekle', mode: 'fast', expectedDraftVersion: 0 }) });
    expect(response.status).toBe(202);
    expect(await fetch(`${origin}/__studio/stats`, { headers }).then(response => response.json())).toMatchObject({ starts: 1 });
    expect(output).not.toContain('TEST_ONLY_CODEX_BLOCKED');
  } finally {
    if (child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill('SIGTERM'); await exited; }
    await rm(blockedPath, { recursive: true, force: true });
  }
}, 10000);
