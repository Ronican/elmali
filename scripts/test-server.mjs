import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Own one disposable directory; never inherit or clean a caller's data directory.
const dataDir = await mkdtemp(join(tmpdir(), 'elmali-e2e-'));
try {
  const child = spawn(process.execPath, [process.env.ELMALI_STUDIO_FIXTURE === '1' ? 'scripts/studio-test-server.mjs' : 'dist/server/server/index.js'], {
    stdio: 'inherit',
    env: { ...process.env, PORT: process.env.ELMALI_TEST_PORT ?? process.env.PORT ?? '4310', ELMALI_DATA_DIR: dataDir },
  });
  const forward = signal => { if (child.exitCode === null && child.signalCode === null) child.kill(signal); };
  const interrupt = () => forward('SIGINT'); const terminate = () => forward('SIGTERM');
  process.once('SIGINT', interrupt); process.once('SIGTERM', terminate);
  try {
    const outcome = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', (code, signal) => resolve({ code, signal }));
    });
    process.exitCode = outcome.code ?? (outcome.signal ? 1 : 0);
  } finally {
    process.removeListener('SIGINT', interrupt); process.removeListener('SIGTERM', terminate);
  }
} finally { await rm(dataDir, { recursive: true, force: true }); }
