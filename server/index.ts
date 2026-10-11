import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createApp } from './app.ts';

const port = Number(process.env.PORT ?? process.env.ELMALI_TEST_PORT ?? 4310);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error('PORT must be an integer between 1024 and 65535.');
}

const dev = process.argv.includes('--dev');
const dataDir = process.env.ELMALI_DATA_DIR ?? join(homedir(), 'Library', 'Application Support', 'Elmali');
const app = await createApp({ dev, port, dataDir, uiRoot: resolve('dist/client') });

async function shutdown() {
  process.removeListener('SIGINT', shutdown);
  process.removeListener('SIGTERM', shutdown);
  try {
    await app.close();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

try {
  console.log(`Elmali ${dev ? 'dev' : 'start'}: ${await app.listen({ host: '127.0.0.1', port })}`);
} catch (error) {
  console.error(error);
  await shutdown();
  process.exitCode = 1;
}
