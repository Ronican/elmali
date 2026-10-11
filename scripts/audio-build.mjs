import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { rolldown } from 'rolldown';

async function bundle(input, define = {}) {
  const build = await rolldown({ input, platform: 'browser', transform: { define: { 'import.meta.url': '"http://invalid.invalid/unused"', ...define } } });
  try {
    const result = await build.generate({ format: 'iife', codeSplitting: false, minify: true });
    if (result.output.length !== 1 || result.output[0].type !== 'chunk') throw new Error('Audio must be self-contained');
    return result.output[0].code;
  } finally { await build.close(); }
}
// Worker handler setup uses async initialization inside a closed IIFE, no module/network imports.
const worker = await bundle('src/audio/eval-worker.ts');
const health = await bundle('src/audio/health-worklet.ts');
const frame = await bundle('src/audio/frame.ts', { ELMALI_EVAL_SOURCE: JSON.stringify(worker), ELMALI_HEALTH_SOURCE: JSON.stringify(health) });
const inline = frame.replaceAll('</script', '<\\/script');
const hash = createHash('sha256').update(inline).digest('base64');
const csp = `default-src 'none'; script-src 'sha256-${hash}' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`;
await mkdir('public/audio', { recursive: true });
await writeFile('public/audio/runtime.html', `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>Elmali isolated audio</title><script>${inline}</script>`);
console.log(`Audio built: worker ${worker.length} bytes, frame ${frame.length} bytes; CSP SHA256 ${hash}`);
