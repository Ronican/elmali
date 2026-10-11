import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

async function assertPortFree() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(4310, '127.0.0.1', resolve);
  });
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

function groupExists(pid) {
  try { process.kill(-pid, 0); return true; } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

const dataDir = await mkdtemp(join(tmpdir(), 'elmali-lifecycle-'));
try {
  // macOS/Linux process groups make leftover descendants observable, including npm's shell.
  for (const [command, signal] of [['dev', 'SIGINT'], ['start', 'SIGTERM']]) {
    await assertPortFree();
    const child = spawn('npm', ['run', command], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PORT: '4310', ELMALI_DATA_DIR: dataDir },
    });
    const exited = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', (code, exitSignal) => resolve({ code, exitSignal }));
    });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    try {
      const deadline = Date.now() + 15_000;
      let ready = false;
      while (Date.now() < deadline && child.exitCode === null && child.signalCode === null) {
        try {
          const response = await fetch('http://127.0.0.1:4310/api/health', { signal: AbortSignal.timeout(500) });
          ready = response.ok && (await response.json()).ok === true;
          if (ready) break;
        } catch { /* Server is still starting. */ }
        await delay(100);
      }
      assert(ready, `${command} did not become healthy: ${output}`);
      const html = await (await fetch('http://127.0.0.1:4310/')).text();
      assert(html.includes('id="root"'), `${command} did not serve the UI`);
      process.kill(-child.pid, signal);
      const stopDeadline = Date.now() + 5_000;
      while (groupExists(child.pid) && Date.now() < stopDeadline) await delay(100);
      assert(!groupExists(child.pid), `${command} left a process behind: ${output}`);
      await exited;
      await assertPortFree();
      console.log(`npm run ${command}: health + UI passed; ${signal} left no process group; port 4310 reusable.`);
    } finally {
      if (groupExists(child.pid)) process.kill(-child.pid, 'SIGKILL');
      await exited;
    }
  }
} finally {
  await rm(dataDir, { recursive: true, force: true });
}
