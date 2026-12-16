import { SAMPLE_MANIFEST_VERSION } from '../src/audio/events';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import type { KnowledgeCorpus } from '../server/retrieval.ts';
import type { BoundaryUpdate, AudioHealth } from '../src/audio/controller.ts';
import { test, expect, type Page } from '@playwright/test';
import { rolldown } from 'rolldown';

let demo = '';
test.beforeAll(async () => {
  const build = await rolldown({ input: 'tests/fixtures/audio/demo.ts', platform: 'browser' });
  try { demo = (await build.generate({ format: 'iife', codeSplitting: false })).output[0].code!; }
  finally { await build.close(); }
});

async function open(page: Page, hash = '') {
  page.on('pageerror', (error) => { throw error; });
  await page.route('**/audio/demo.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Audio experiment</title><body><script src="/audio/demo.js"></script>' }));
  await page.route('**/audio/demo.js', (route) => route.fulfill({ contentType: 'text/javascript', body: demo }));
  await page.goto('/audio/demo.html' + hash);
}
async function prepare(page: Page, code?: string) {
  if (code !== undefined) await page.getByRole('textbox', { name: 'Code' }).fill(code);
  await page.getByRole('button', { name: 'Prepare', exact: true }).click();
  await expect(page.locator('#result')).not.toHaveText('pending');
}
async function readEvidence(page: Page) {
  return page.evaluate(() => (window as unknown as { audioTest: {
    evidence: { peak: number; outputPeak: number; audioTime: number; evidence: { time: number; cycle: number; bpm: number; sound: string }[] };
    applied: { targetCycle: number; targetTime: number }[];
    queued: { targetCycle: number; targetTime: number }[];
    missed: BoundaryUpdate[];
    meters: { peak: number; time: number }[];
  } }).audioTest);
}

test('Stop and dispose after synth prepare create no unused AudioContext', async ({ page }) => {
  let contexts = 0;
  page.on('console', message => { if (message.text() === 'T15 native AudioContext created') contexts++; });
  await page.addInitScript(() => {
    const NativeAudioContext = window.AudioContext;
    window.AudioContext = new Proxy(NativeAudioContext, {
      construct(target, args) {
        console.log('T15 native AudioContext created');
        return Reflect.construct(target, args);
      },
    });
  });
  await open(page);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  await expect(page.locator('#result')).toHaveText('ok');
  expect(contexts).toBe(0);
  await prepare(page, 'note("c3").s("sine").gain(0.25)');
  await expect(page.locator('#result')).toHaveText('ok');
  expect(contexts).toBe(0);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  await expect(page.locator('#result')).toHaveText('ok');
  expect(contexts).toBe(0);
  await prepare(page, 'note("e3").s("sine").gain(0.25)');
  await expect(page.locator('#result')).toHaveText('ok');
  await page.evaluate(async () => {
    const controller = (window as unknown as { audioTest: { controller: { dispose(): Promise<void> } } }).audioTest.controller;
    await controller.dispose();
  });
  expect(contexts).toBe(0);
});

test('known sample and synth produce real nonzero output after gesture; Stop clears audio', async ({ page }) => {
  await open(page);
  await prepare(page);
  await expect(page.locator('#result')).toHaveText('ok');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  await expect.poll(() => page.evaluate(() => (window as unknown as { audioTest: { controller: { health: AudioHealth | null } } }).audioTest.controller.health?.peak ?? 0), { timeout: 8000 }).toBeGreaterThan(0.001);
  const observed = await readEvidence(page);
  console.log('G02 sample output', JSON.stringify(observed.evidence));
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  await prepare(page, 'setcps(0.5); note("c3 e3 g3").s("sine").gain(0.25)');
  await expect(page.locator('#result')).toHaveText('ok');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(async () => (await readEvidence(page)).evidence.peak).toBeGreaterThan(0.001);
  console.log('G02 synth output', JSON.stringify((await readEvidence(page)).evidence));
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  for (let repeat = 0; repeat < 2; repeat++) {
    await prepare(page, 'setcps(0.5); note("c3*4").s("sine").gain(0.25)');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect.poll(async () => (await readEvidence(page)).evidence.peak).toBeGreaterThan(0.001);
    await expect.poll(async () => (await readEvidence(page)).evidence.evidence.length).toBeGreaterThan(2);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.locator('#status')).toHaveText('stopped');
  }
});

test('invalid syntax, missing sample and sample HTTP error fail without replacing playing version', async ({ page }) => {
  await open(page);
  await prepare(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  for (const code of ['s(', 's("missing_sample")']) {
    await prepare(page, code);
    await expect(page.locator('#result')).not.toHaveText('ok');
    await expect(page.locator('#status')).toHaveText('playing');
  }
  await page.route('**/audio/elmali-kick-v1.wav', (route) => route.fulfill({ status: 404 }));
  await prepare(page);
  await expect(page.locator('#result')).toHaveText('MISSING_SAMPLE');
  await expect(page.locator('#status')).toHaveText('playing');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
});

test('infinite evaluation and infinite query leave UI and Stop responsive; timeout recovery works', async ({ page }) => {
  await open(page);
  await prepare(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  await page.getByRole('textbox', { name: 'Code' }).fill('while(true){}; s("sine")');
  await page.getByRole('button', { name: 'Prepare', exact: true }).click();
  const ticks = Number(await page.locator('#ticks').textContent());
  await expect.poll(async () => Number(await page.locator('#ticks').textContent())).toBeGreaterThan(ticks + 3);
  const start = Date.now();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  const stopLatency = Date.now() - start;
  expect(stopLatency).toBeLessThan(1000);
  await prepare(page, 's("sine").fmap(() => { while(true){} })');
  await expect(page.locator('#result')).toHaveText('EVALUATION_TIMEOUT');
  await prepare(page, 's("elmali_kick*4").gain(0.3)');
  await expect(page.locator('#result')).toHaveText('ok');
  console.log('G02 infinite loop Stop latency ms', stopLatency);
});

test('opaque Worker blocks network, app/storage access, imports and forged controller messages', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => { if (/attack|api\/projects/.test(request.url())) requests.push(request.url()); });
  await open(page);
  const attacks = [
    'await fetch("http://127.0.0.1:4312/api/projects"); s("sine")',
    'await fetch("https://elmali-attack.invalid/attack"); s("sine")',
    'new WebSocket("wss://elmali-attack.invalid/attack"); s("sine")',
    'importScripts("https://elmali-attack.invalid/attack.js"); s("sine")',
    'await import("https://elmali-attack.invalid/attack.js"); s("sine")',
    'document.cookie; s("sine")',
    'localStorage.getItem("fixture"); s("sine")',
    'indexedDB.open("fixture"); s("sine")',
    'new Worker(URL.createObjectURL(new Blob(["while(true){}"],{type:"text/javascript"}))); s("sine")',
    'postMessage({type:"validationResult",runtimeEpoch:0}); s("sine")',
    'postMessage({type:"applied",runtimeEpoch:0}); s("sine")',
    'Object.getPrototypeOf(self).postMessage.call(self, {type:"validationResult",runtimeEpoch:0}); while(true){}; s("sine")',
    'Object.getPrototypeOf(self).postMessage.call(self, {type:"applied",runtimeEpoch:0}); while(true){}; s("sine")',
    's("sine").fast(1000)',
  ];
  for (const code of attacks) {
    await prepare(page, code);
    await expect(page.locator('#result')).not.toHaveText('ok');
  }
  expect(requests).toEqual([]);
  await prepare(page, 's("elmali_kick*4").gain(0.3)');
  await expect(page.locator('#result')).toHaveText('ok');
  console.log('G02 attack cases', attacks.length, 'network requests', requests);
});

test('validation is hash/version/epoch-bound, audio-health not_run, and autoplay requires gesture', async ({ page }) => {
  const decision = page.waitForEvent('console', { predicate: (message) => message.text().startsWith('Audio autoplay:'), timeout: 5000 });
  await open(page, '#autoplay');
  expect((await decision).text()).toBe('Audio autoplay: USER_GESTURE_REQUIRED');
  await expect(page.locator('#result')).toHaveText('USER_GESTURE_REQUIRED');
  const results = await page.evaluate(async () => {
    const controller = (window as unknown as { audioTest: { controller: { play(): Promise<void>; prepare(value: unknown): Promise<unknown> } } }).audioTest.controller;
    const errors: string[] = [];
    for (const operation of [
      () => controller.prepare({ code: 's("sine")', codeHash: '0'.repeat(64) }),
      () => controller.prepare({ code: 's("sine")', engineVersion: 'wrong' }),
      () => controller.prepare({ code: 's("sine")', sampleManifestVersion: 'wrong' }),
    ]) { try { await operation(); } catch (cause) { errors.push((cause as Error).message); } }
    return errors;
  });
  expect(results).toEqual(['STALE_VALIDATION', 'STALE_VALIDATION', 'STALE_VALIDATION']);
  await prepare(page);
  const validation = await page.evaluate(() => (window as unknown as { audioTest: { controller: { validation: { codeHash: string; runtimeEpoch: number; checks: { audioHealth: { status: string } } } } } }).audioTest.controller.validation);
  expect(validation.codeHash).toMatch(/^[a-f0-9]{64}$/);
  expect(validation.runtimeEpoch).toBe(0);
  expect(validation.checks.audioHealth.status).toBe('not_run');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const after = await page.evaluate(() => (window as unknown as { audioTest: { controller: { validation: unknown; runtimeEpoch: number } } }).audioTest.controller);
  expect(after.validation).toBeNull();
  expect(after.runtimeEpoch).toBe(1);
});

test('explicit 30–90s duration compiles whole bars from executed tempo without truncation', async ({ page }) => {
  await open(page);
  const results = await page.evaluate(async () => {
    const controller = (window as unknown as { audioTest: { controller: { prepare(value: unknown): Promise<{ bpm: number; loopCycles: number; durationSeconds: number }> } } }).audioTest.controller;
    const result = [];
    for (const durationSeconds of [30, 60, 90]) result.push(await controller.prepare({ code: 'setcpm(30); s("elmali_kick*4").gain(0.3)', durationSeconds }));
    return result;
  });
  expect(results.map((value) => value.durationSeconds)).toEqual([30, 60, 90]);
  expect(results.map((value) => value.loopCycles)).toEqual([15, 30, 45]);
  expect(results.every((value) => value.bpm === 120)).toBe(true);
  const more = await page.evaluate(async () => {
    const controller = (window as unknown as { audioTest: { controller: { prepare(value: unknown): Promise<{ bpm: number; loopCycles: number; durationSeconds: number }> } } }).audioTest.controller;
    const constantControl = await controller.prepare({ code: 's("elmali_kick*4").gain(0.3).cps(128/240)', durationSeconds: 90 });
    const errors: string[] = [];
    for (const input of [
      { code: 's("sine")', durationSeconds: 29 },
      { code: 's("sine")', durationSeconds: 91 },
      { code: 's("sine").fast(1000)', durationSeconds: 60 },
      { code: 's("sine").cps("<0.5 0.5333333333333333>")', durationSeconds: 60 },
      { code: 'setcpm(30); s("sine").cps(128/240)', durationSeconds: 60 },
    ]) { try { await controller.prepare(input); } catch (cause) { errors.push((cause as Error).message); } }
    return { constantControl, errors };
  });
  expect(more.constantControl.bpm).toBe(128);
  expect(more.constantControl.loopCycles).toBe(48);
  expect(more.constantControl.durationSeconds).toBe(90);
  expect(more.errors).toEqual(['UNSUPPORTED_DURATION', 'UNSUPPORTED_DURATION', 'EVENT_LIMIT', 'DYNAMIC_TEMPO_UNSUPPORTED', 'AMBIGUOUS_TEMPO']);
  console.log('G02 duration normalization', JSON.stringify({ durations: results.map(({ bpm, loopCycles, durationSeconds }) => ({ bpm, loopCycles, durationSeconds })), constantControl: more.constantControl, errors: more.errors }));
});

test('prepare captures snapshot before async hashing and overlapping Stop is idempotent', async ({ page }) => {
  await open(page);
  const validation = await page.evaluate(async () => {
    const controller = (window as unknown as { audioTest: { controller: { prepare(value: unknown): Promise<{ bpm: number; codeHash: string }> } } }).audioTest.controller;
    const snapshot = { code: 'setcpm(30); s("elmali_kick*4").gain(0.3)' };
    const pending = controller.prepare(snapshot);
    snapshot.code = 'setcpm(32); s("elmali_kick*4").gain(0.3)';
    return pending;
  });
  expect(validation.bpm).toBe(120);
  const stopped = await page.evaluate(async () => {
    const controller = (window as unknown as { audioTest: { controller: { stop(): Promise<void>; state: string; validation: unknown } } }).audioTest.controller;
    const results = await Promise.allSettled([controller.stop(), controller.stop()]);
    return { results: results.map((result) => result.status), state: controller.state, validation: controller.validation };
  });
  expect(stopped).toEqual({ results: ['fulfilled', 'fulfilled'], state: 'stopped', validation: null });
});

test('first Play owns exclusive lock; losing tab needs a new explicit Play', async ({ page, context }) => {
  await open(page);
  const second = await context.newPage();
  await open(second);
  await prepare(page); await prepare(second);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  await second.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(second.locator('#result')).toHaveText('AUDIO_OWNED_BY_ANOTHER_TAB');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  await expect(second.locator('#status')).toHaveText('stopped');
  await second.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(second.locator('#status')).toHaveText('playing');
  await second.getByRole('button', { name: 'Stop', exact: true }).click();
});

test('G03 single audio clock applies 120 to 128 at old bar boundary', async ({ page }) => {
  await open(page);
  await prepare(page, 'setcpm(30); s("elmali_kick*4").gain(0.3).delay(0.2).delaytime(0.15).delayfeedback(0.3)');
  const runtime = page.frames().find(frame => frame.url().endsWith('/audio/runtime.html'))!;
  await runtime.evaluate(() => {
    const contexts: AudioContext[] = [];
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () { contexts.push(this); return resume.call(this); };
    const send = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (data: unknown) {
      if ((data as { type?: string }).type === 'applied') Object.assign(window, { ackTime: contexts[0].currentTime });
      send.call(this, data);
    };
  });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  await expect.poll(async () => (await readEvidence(page)).evidence.evidence.length).toBeGreaterThan(2);
  await prepare(page, 'setcpm(32); note("c3*4").s("sine").gain(0.25)');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('queued');
  await expect.poll(async () => (await readEvidence(page)).applied.length).toBe(1);
  await expect.poll(async () => (await readEvidence(page)).evidence.evidence.filter((event) => event.bpm === 128).length).toBeGreaterThan(3);
  const observed = await readEvidence(page);
  const transition = observed.applied[0];
  const ackTime = await runtime.evaluate(() => (window as unknown as { ackTime: number }).ackTime);
  expect(ackTime).toBeGreaterThanOrEqual(transition.targetTime);
  const old = observed.evidence.evidence.filter((event) => event.bpm === 120);
  const next = observed.evidence.evidence.filter((event) => event.bpm === 128);
  expect(old.every((event) => event.time < transition.targetTime)).toBe(true);
  expect(next.every((event) => event.time >= transition.targetTime)).toBe(true);
  expect(next[0].time).toBeCloseTo(transition.targetTime, 3);
  expect(next[1].time - next[0].time).toBeCloseTo(60 / 128, 3);
  console.log('G03 clock transition', JSON.stringify({ transition, ackTime, old, next }));
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
});

test('queued snapshot survives a later preparation without Apply', async ({ page }) => {
  await open(page);
  await prepare(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  await prepare(page, 'setcpm(32); note("c3*4").s("sine").gain(0.25)');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('queued');
  await prepare(page, 'setcpm(36); note("c4*4").s("triangle").gain(0.25)');
  await expect.poll(async () => (await readEvidence(page)).applied.length).toBe(1);
  await expect.poll(async () => {
    const data = await readEvidence(page);
    return data.evidence.evidence.filter((event) => event.time >= data.applied[0].targetTime).length;
  }).toBeGreaterThan(0);
  const observed = await readEvidence(page);
  expect(observed.evidence.evidence.find((event) => event.time >= observed.applied[0].targetTime)!.bpm).toBe(128);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
});

test('G03 missed boundary defers to the following old-tempo bar', async ({ page }) => {
  await open(page);
  await prepare(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  // A newly resumed context can report >0 before its device clock starts advancing.
  await expect.poll(async () => (await readEvidence(page)).evidence.audioTime).toBeGreaterThan(0.5);
  await prepare(page, 'setcpm(32); note("c3*4").s("sine").gain(0.25)');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('queued');
  const before = await readEvidence(page);
  const target = before.queued[0];
  const stall = Math.min(3000, (target.targetTime - before.evidence.audioTime) * 1000 + 250);
  // Controlled trusted-scheduler stall tests a missed clock callback, never user/generated code in UI.
  const audioFrame = page.frames().find((frame) => frame.url().endsWith('/audio/runtime.html'))!;
  await audioFrame.evaluate((milliseconds) => {
    const end = performance.now() + milliseconds;
    while (performance.now() < end) { /* bounded scheduler delay */ }
  }, stall);
  await expect.poll(async () => (await readEvidence(page)).missed.length).toBeGreaterThan(0);
  await expect.poll(async () => (await readEvidence(page)).applied.length).toBe(1);
  const after = await readEvidence(page);
  expect(after.applied[0].targetCycle).toBe(target.targetCycle + 1);
  expect(after.applied[0].targetTime).toBeCloseTo(target.targetTime + 2, 3);
  console.log('G03 missed boundary', JSON.stringify({ target, missed: after.missed, applied: after.applied }));
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
});

test('G03 native delay tail remains after Apply to silence; Stop closes the output', async ({ page }) => {
  await open(page);
  await prepare(page, 'setcpm(30); s("elmali_kick*4").gain(0.3).delay(0.7).delaytime(0.3).delayfeedback(0.5)');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(async () => (await readEvidence(page)).evidence.evidence.length).toBeGreaterThan(2);
  await prepare(page, 'setcpm(32); silence');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect.poll(async () => (await readEvidence(page)).applied.length).toBe(1);
  await expect.poll(async () => {
    const observed = await readEvidence(page);
    return observed.meters.filter((meter) => meter.time > observed.applied[0].targetTime + 0.3 && meter.peak > 0.0001).length;
  }).toBeGreaterThan(0);
  const observed = await readEvidence(page);
  const boundary = observed.applied[0].targetTime;
  expect(observed.evidence.evidence.filter((event) => event.time >= boundary)).toEqual([]);
  console.log('G03 delay tail without new notes', JSON.stringify({ boundary, meters: observed.meters.filter((meter) => meter.time > boundary) }));
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  const count = (await readEvidence(page)).meters.length;
  const ticks = Number(await page.locator('#ticks').textContent());
  await expect.poll(async () => Number(await page.locator('#ticks').textContent())).toBeGreaterThan(ticks + 4);
  expect((await readEvidence(page)).meters.length).toBe(count);
});

test('pinned runtime CSP and sample integrity manifest are present', async () => {
  const html = await readFile('public/audio/runtime.html', 'utf8');
  expect(html).toContain("connect-src 'none'");
  expect(html).toContain("default-src 'none'");
  const manifest = JSON.parse(await readFile('public/audio/manifest.json', 'utf8'));
  expect(manifest.samples[0].license).toBe('CC0-1.0');
});

test('latest Apply replaces queue; mutable validation and failed prepare cannot change selected audio', async ({ page }) => {
  await open(page);
  await prepare(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await prepare(page, 'setcpm(32); note("c3*4").s("sine").gain(0.25)');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await prepare(page, 'setcpm(36); note("c4*4").s("triangle").gain(0.25)');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('#result')).toHaveText('ok');
  const selected = await page.evaluate(() => {
    const controller = (window as unknown as { audioTest: { controller: { validation: { codeHash: string }; queued: { codeHash: string } } } }).audioTest.controller;
    const selected = controller.queued.codeHash;
    controller.validation.codeHash = 'mutated';
    controller.queued.codeHash = 'mutated';
    return { selected, queued: controller.queued.codeHash };
  });
  expect(selected.queued).toBe(selected.selected);
  await prepare(page, 's("missing_sample")');
  await expect(page.locator('#result')).toHaveText('MISSING_SAMPLE');
  await expect.poll(async () => (await readEvidence(page)).applied.length).toBe(1);
  expect((await readEvidence(page)).applied[0]).toMatchObject({ codeHash: selected.selected });
  await expect.poll(async () => (await readEvidence(page)).evidence.evidence.some(event => event.bpm === 144)).toBe(true);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
});

test('Stop cancels pending Apply and late prepare; failed mount Stop and dispose remain bounded', async ({ page }) => {
  await open(page);
  await prepare(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await prepare(page, 'setcpm(32); s("sine*4").gain(0.2)');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.getByRole('textbox', { name: 'Code' }).fill('while(true){}; s("sine")');
  await page.getByRole('button', { name: 'Prepare', exact: true }).click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  const ticks = Number(await page.locator('#ticks').textContent());
  await expect.poll(async () => Number(await page.locator('#ticks').textContent())).toBeGreaterThan(ticks + 45);
  expect((await readEvidence(page)).applied).toEqual([]);
  await page.route('**/audio/runtime.html', route => route.fulfill({ contentType: 'text/html', body: '<title>Unavailable runtime</title>' }));
  await open(page);
  const elapsed = await page.evaluate(async () => {
    const controller = (window as unknown as { audioTest: { controller: { stop(): Promise<void>; dispose(): Promise<void> } } }).audioTest.controller;
    const start = performance.now();
    await Promise.all([controller.stop(), controller.dispose()]);
    return { ms: performance.now() - start, frames: document.querySelectorAll('iframe').length };
  });
  expect(elapsed.ms).toBeLessThan(1000);
  expect(elapsed.frames).toBe(0);
});

test('active synthesis failure is correlated after prepare reply was consumed', async ({ page }) => {
  await open(page);
  await prepare(page, 'note("c3*4").s("sine").gain(0.25)');
  const runtime = page.frames().find(frame => frame.url().endsWith('/audio/runtime.html'))!;
  await runtime.evaluate(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: Parameters<AudioNode['connect']>) {
      if (this instanceof OscillatorNode) throw new Error('controlled hardware failure');
      return Reflect.apply(connect, this, args);
    } as AudioNode['connect'];
  });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#result')).toHaveText('SYNTHESIS_FAILED');
  await expect(page.locator('#status')).toHaveText('error');
});

test('Apply replacement during scheduler pre-roll cancels already-enqueued candidate onsets', async ({ page }) => {
  await open(page);
  await prepare(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await prepare(page, 'setcpm(32); s("sine*4").gain(0.25)');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('#result')).toHaveText('ok');
  await prepare(page, 'setcpm(36); s("triangle*4").gain(0.25)');
  const runtime = page.frames().find(frame => frame.url().endsWith('/audio/runtime.html'))!;
  // A trusted control-channel hook simulates a second Apply in the same scheduling wake.
  await runtime.evaluate(() => {
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (time?: number) {
      parent.postMessage('preroll-ready', '*');
      OscillatorNode.prototype.start = start;
      return start.call(this, time);
    };
  });
  await page.evaluate(() => new Promise<void>(resolve => {
    window.addEventListener('message', function listener(event) {
      if (event.data !== 'preroll-ready') return;
      window.removeEventListener('message', listener);
      const controller = (window as unknown as { audioTest: { controller: { scheduleApply(): Promise<void> } } }).audioTest.controller;
      void controller.scheduleApply().then(resolve);
    });
  }));
  await expect.poll(async () => (await readEvidence(page)).applied.length).toBe(1);
  await expect.poll(async () => (await readEvidence(page)).evidence.evidence.some(event => event.bpm === 144)).toBe(true);
  const observed = await readEvidence(page);
  expect(observed.applied[0].targetTime).toBe(observed.queued[0].targetTime);
  expect(observed.evidence.evidence.filter(event => event.time >= observed.applied[0].targetTime).every(event => event.bpm === 144)).toBe(true);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
});

for (const fixture of [
  { name: 'quiet sine', code: 'note("a3").s("sine").gain(0.03).sustain(1)', sourcePeak: 0.009, minimum: 0.012 },
  { name: 'normal sine', code: 'note("a3").s("sine").gain(0.25).sustain(1)', sourcePeak: 0.075, minimum: 0.1 },
]) test(`T16 ${fixture.name} has calibrated output at default volume`, async ({ page }) => {
  await open(page);
  await prepare(page, fixture.code);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  await expect.poll(async () => (await readEvidence(page)).evidence.peak).toBeCloseTo(fixture.sourcePeak, 4);
  const observed = (await readEvidence(page)).evidence;
  console.log('T16 calibration', fixture.name, JSON.stringify(observed));
  expect(observed.outputPeak).toBeGreaterThan(fixture.minimum);
  expect(observed.outputPeak).toBeLessThan(0.4);
  await page.getByRole('slider', { name: 'Main output volume' }).press('End');
  await expect.poll(async () => (await readEvidence(page)).evidence.outputPeak / observed.outputPeak).toBeCloseTo(2, 1);
  await page.getByRole('slider', { name: 'Main output volume' }).press('Home');
  await expect.poll(async () => (await readEvidence(page)).evidence.outputPeak).toBe(0);
  const readHealth = () => page.evaluate(() => (window as unknown as { audioTest: { controller: { health: AudioHealth | null } } }).audioTest.controller.health);
  await expect.poll(async () => (await readHealth())?.check.status, { timeout: 8000 }).toBe('passed');
  console.log('T16 health while muted', fixture.name, JSON.stringify(await readHealth()));
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
});

test('T14 actual source silence, healthy synth and combined clipping have identity-bound measured health', async ({ page }) => {
  await open(page);
  for (const fixture of [
    { code: 'silence', status: 'failed', reason: 'silence' },
    { code: 'note("c3").s("sine").gain(0.25)', status: 'passed', reason: null },
    { code: 'stack(' + Array.from({ length: 16 }, () => 'note("c3").s("square").gain(0.6)').join(',') + ')', status: 'failed', reason: 'clipping' },
  ]) {
    await prepare(page, fixture.code);
    if (fixture.reason === 'clipping') await page.getByRole('slider', { name: 'Main output volume' }).press('Home');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.locator('#result')).toHaveText('ok');
    await expect(page.locator('#status')).toHaveText('playing');
    await expect.poll(() => page.evaluate(() => (window as unknown as { audioTest: { controller: { health?: { check: { status: string } } } } }).audioTest.controller.health?.check.status), { timeout: 8000 }).toBe(fixture.status);
    const result = await page.evaluate(() => {
      const controller = (window as unknown as { audioTest: { controller: { health: { reason: string | null; sampleCount: number; codeHash: string }; active: { codeHash: string } } } }).audioTest.controller;
      return { health: controller.health, active: controller.active };
    });
    expect(result.health.reason).toBe(fixture.reason);
    expect(result.health.sampleCount).toBeGreaterThan(0);
    expect(result.health.codeHash).toBe(result.active.codeHash);
    console.log('T14 measured output', JSON.stringify(result.health));
    if (fixture.reason === 'clipping') {
      expect((await readEvidence(page)).evidence.outputPeak).toBe(0);
      await page.getByRole('slider', { name: 'Main output volume' }).press('End');
      await expect.poll(async () => (await readEvidence(page)).evidence.outputPeak).toBeGreaterThan(0.01);
      expect((await readEvidence(page)).evidence.outputPeak).toBeLessThanOrEqual(0.8);
      const { peak, outputPeak } = (await readEvidence(page)).evidence;
      console.log('T16 limited output', JSON.stringify({ peak, outputPeak }));
    }
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
  }
});

test('T14 preview needs trusted gesture, cancels main and queue, and edits/exit never resume main', async ({ page }) => {
  await open(page);
  const blocked = await page.evaluate(async () => {
    const controller = (window as unknown as { audioTest: { controller: { preview(code: string): Promise<void>; setVolume(value: number): Promise<void> } } }).audioTest.controller;
    const errors: string[] = [];
    for (const action of [() => controller.preview('s("sine")'), ...[-1, 1.01, NaN].map(value => () => controller.setVolume(value))]) {
      try { await action(); } catch (cause) { errors.push((cause as Error).message); }
    }
    return errors;
  });
  expect(blocked).toEqual(['USER_GESTURE_REQUIRED', 'INVALID_VOLUME', 'INVALID_VOLUME', 'INVALID_VOLUME']);
  await prepare(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await prepare(page, 'setcpm(32); s("sine*4").gain(0.25)');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('#result')).toHaveText('ok');
  await page.getByRole('textbox', { name: 'Code' }).fill('setcpm(36); note("c4*4").s("triangle").gain(0.25)');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('previewing');
  await expect.poll(async () => (await readEvidence(page)).evidence.peak).toBeGreaterThan(0.001);
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('#result')).toHaveText('PREVIEW_ACTIVE');
  await page.getByRole('textbox', { name: 'Code' }).fill('note("d4").s("sine").gain(0.2)');
  await expect(page.locator('#status')).toHaveText('stopped');
  expect((await readEvidence(page)).applied).toEqual([]);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('previewing');
  await page.getByRole('button', { name: 'Exit preview', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  const count = (await readEvidence(page)).meters.length;
  const ticks = Number(await page.locator('#ticks').textContent());
  await expect.poll(async () => Number(await page.locator('#ticks').textContent())).toBeGreaterThan(ticks + 25);
  expect((await readEvidence(page)).meters.length).toBe(count);
});

test('T14 preview in second tab cannot take ownership; Stop cancels pending preview preparation', async ({ page, context }) => {
  await open(page);
  await prepare(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  const second = await context.newPage();
  await open(second);
  await second.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(second.locator('#result')).toHaveText('AUDIO_OWNED_BY_ANOTHER_TAB');
  await expect(page.locator('#status')).toHaveText('playing');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(second.locator('#status')).toHaveText('stopped');
  await second.getByRole('textbox', { name: 'Code' }).fill('while(true){}; s("sine")');
  await second.getByRole('button', { name: 'Preview', exact: true }).click();
  await second.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(second.locator('#status')).toHaveText('stopped');
  await second.getByRole('textbox', { name: 'Code' }).fill('s("elmali_kick*4").gain(0.3)');
  await second.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(second.locator('#status')).toHaveText('previewing');
  await second.getByRole('button', { name: 'Stop', exact: true }).click();
});

for (const crossed of [false, true]) {
test(`T07 ${crossed ? 'crossed audio boundary defers visibly' : 'inside final20ms replaces still-future candidate'}`, async ({ page }) => {
  await open(page);
  await prepare(page);
  const runtime = page.frames().find(frame => frame.url().endsWith('/audio/runtime.html'))!;
  await runtime.evaluate(() => {
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () { Object.assign(window, { guardContext: this }); return resume.call(this); };
    const starts = new WeakMap<OscillatorNode, number>();
    const startedNodes: { startTime: number; type: string; audioTime: number }[] = [];
    const cancelledNodes: { startTime: number; stopTime: number; audioTime: number }[] = [];
    Object.assign(window, { cancelledNodes, startedNodes });
    const start = OscillatorNode.prototype.start;
    const stop = OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start = function (time = 0) { starts.set(this, time); startedNodes.push({ startTime: time, type: this.type, audioTime: this.context.currentTime }); return start.call(this, time); };
    OscillatorNode.prototype.stop = function (time = 0) {
      const startTime = starts.get(this) ?? 0;
      if (time <= this.context.currentTime && this.context.currentTime < startTime) cancelledNodes.push({ startTime, stopTime: time, audioTime: this.context.currentTime });
      return stop.call(this, time);
    };
  });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await prepare(page, 'setcpm(32); s("sine*4").gain(0.25)');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.locator('#result')).toHaveText('ok');
  const original = (await readEvidence(page)).queued[0];
  await prepare(page, 'setcpm(36); s("triangle*4").gain(0.25)');
  await page.evaluate(() => {
    window.addEventListener('message', function listener(event) {
      if (event.data !== 'apply-inside-guard') return;
      window.removeEventListener('message', listener);
      const controller = (window as unknown as { audioTest: { controller: { scheduleApply(): Promise<void> } } }).audioTest.controller;
      void controller.scheduleApply();
    });
  });
  await runtime.evaluate(({ target, crossed }) => new Promise<void>(resolve => {
    const ctx = (window as unknown as { guardContext: AudioContext }).guardContext;
    const timer = setInterval(() => {
      if (ctx.currentTime < target + (crossed ? 0.001 : -0.019)) return;
      clearInterval(timer);
      Object.assign(window, { guardRequestedAt: ctx.currentTime });
      parent.postMessage('apply-inside-guard', '*');
      resolve();
    }, 1);
  }), { target: original.targetTime, crossed });
  await expect.poll(async () => (await readEvidence(page)).applied.length, { timeout: 7000 }).toBe(crossed ? 2 : 1);
  await expect.poll(async () => (await readEvidence(page)).evidence.evidence.some(event => event.bpm === 144)).toBe(true);
  const observed = await readEvidence(page);
  expect(observed.applied[0].targetTime).toBe(original.targetTime);
  const requestedAt = await runtime.evaluate(() => (window as unknown as { guardRequestedAt: number }).guardRequestedAt);
  const cancelledNodes = await runtime.evaluate(() => (window as unknown as { cancelledNodes: { startTime: number; stopTime: number; audioTime: number }[] }).cancelledNodes);
  const startedNodes = await runtime.evaluate(() => (window as unknown as { startedNodes: { startTime: number; type: string; audioTime: number }[] }).startedNodes);
  if (crossed) {
    expect(requestedAt).toBeGreaterThan(original.targetTime);
    expect(observed.applied[1].targetTime).toBeGreaterThan(requestedAt);
    expect(observed.queued[1].targetTime).toBe(observed.applied[1].targetTime);
  } else {
    expect(observed.missed).toEqual([]);
    expect(observed.evidence.evidence.filter(event => event.time >= original.targetTime).every(event => event.bpm === 144)).toBe(true);
    expect(requestedAt).toBeGreaterThanOrEqual(original.targetTime - 0.02);
    expect(cancelledNodes.some(node => node.startTime === original.targetTime && node.stopTime < node.startTime)).toBe(true);
    expect(startedNodes.some(node => node.type === 'triangle' && node.startTime === original.targetTime && node.audioTime < node.startTime)).toBe(true);
  }
  console.log('T07 clock-qualified replacement', JSON.stringify({ crossed, original, requestedAt, cancelledNodes, startedNodes, applied: observed.applied }));
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
});
}

test('T09 every original recipe executes in pinned isolated runtime with nonzero healthy output', async ({ page }) => {
  const corpus = JSON.parse(await readFile('knowledge/strudel/recipes.json', 'utf8')) as KnowledgeCorpus;
  // ELMALI_RECIPE_IDS limits the sweep (and evidence recording) to new recipes, leaving reviewed evidence files untouched.
  const only = process.env.ELMALI_RECIPE_IDS?.split(',');
  const recipes = only ? corpus.recipes.filter(recipe => only.includes(recipe.id)) : corpus.recipes;
  if (only) expect(recipes).toHaveLength(only.length);
  test.setTimeout(30_000 + recipes.reduce((total, recipe) => total + (recipe.tags.includes('arrangement') ? 75_000 : 15_000), 0));
  await open(page);
  for (const recipe of recipes) {
    await prepare(page, recipe.code);
    await expect(page.locator('#result')).toHaveText('ok');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.locator('#status')).toHaveText('playing');
    if (recipe.tags.includes('arrangement')) {
      await expect.poll(async () => (await readEvidence(page)).evidence.evidence.some(event => event.sound === 'triangle'), { timeout: 50_000 }).toBe(true);
      const thirdSection = (await readEvidence(page)).evidence.evidence.find(event => event.sound === 'triangle')!.time;
      await expect.poll(() => page.evaluate(() => (window as unknown as { audioTest: { controller: { health: { windowStart: number } | null } } }).audioTest.controller.health?.windowStart ?? 0), { timeout: 10_000 }).toBeGreaterThanOrEqual(thirdSection);
    }
    await expect.poll(() => page.evaluate(() => (window as unknown as { audioTest: { controller: { health: { check: { status: string }; windowStart: number } | null } } }).audioTest.controller.health?.check.status), { timeout: 8000 }).toBe('passed');
    const actual = await page.evaluate(() => {
      const controller = (window as unknown as { audioTest: { controller: { validation: Record<string, unknown>; health: AudioHealth } } }).audioTest.controller;
      return { ...controller.validation, health: controller.health };
    });
    expect(actual).toMatchObject({ bpm: 120, durationSeconds: 60, loopCycles: 30, engineVersion: recipe.engineVersion, sampleManifestVersion: SAMPLE_MANIFEST_VERSION });
    const observed = await readEvidence(page);
    expect(actual.health.peak).toBeGreaterThan(0.0001);
    expect(observed.evidence.evidence.every(event => event.bpm === 120)).toBe(true);
    if (process.env.ELMALI_RECORD_AUDIO_EVIDENCE === '1') {
      await mkdir('knowledge/strudel/evidence', { recursive: true });
      await writeFile(`knowledge/strudel/evidence/${recipe.id}.json`, JSON.stringify({ id: recipe.id, checkedAt: new Date().toISOString(), ...actual, scheduled: observed.evidence.evidence, listening: 'pending', method: `Actual isolated Chromium runtime on port${new URL(page.url()).port}, native Play click, continuous pre-safety AudioWorklet signal window; arrangement observed through third section` }, null, 2) + '\n');
    }
    console.log('T09 recipe runtime', recipe.id, JSON.stringify(actual));
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
  }
});

test('T09 wrong 120BPM conversion and remote/default missing sample fail; correct 0.5CPS runs', async ({ page }) => {
  await open(page);
  for (const [code, error] of [
    ['setcps(120/60); s("elmali_kick*4")', 'UNSUPPORTED_TEMPO'],
    ['setcpm(120); s("elmali_kick*4")', 'UNSUPPORTED_TEMPO'],
    ['setcps(0.5); s("bd*4")', 'MISSING_SAMPLE'],
  ]) {
    await prepare(page, code);
    await expect(page.locator('#result')).toHaveText(error);
  }
  await prepare(page, 'setcps(0.5); s("elmali_kick*4").gain(0.25)');
  await expect(page.locator('#result')).toHaveText('ok');
  const bpm = await page.evaluate(() => (window as unknown as { audioTest: { controller: { validation: { bpm: number } } } }).audioTest.controller.validation.bpm);
  expect(bpm).toBe(120);
});

test('T07 timed-out Play closes audible runtime before releasing ownership and cannot apply a late reply', async ({ page, context }) => {
  await open(page);
  await prepare(page);
  const runtime = page.frames().find(frame => frame.url().endsWith('/audio/runtime.html'))!;
  await runtime.evaluate(() => {
    const send = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (data: unknown) {
      const message = data as { type?: string; state?: string };
      if (message.type === 'transportState' && message.state === 'playing') {
        setTimeout(() => send.call(this, data), 4500);
        return;
      }
      return send.call(this, data);
    };
  });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(async () => (await readEvidence(page)).meters.some(meter => meter.peak > 0.001)).toBe(true);
  await expect(page.locator('#result')).toHaveText('AUDIO_TIMEOUT', { timeout: 6000 });
  const ticks = Number(await page.locator('#ticks').textContent());
  const count = (await readEvidence(page)).meters.length;
  await expect.poll(async () => Number(await page.locator('#ticks').textContent())).toBeGreaterThan(ticks + 12);
  expect((await readEvidence(page)).meters.length).toBe(count);
  const second = await context.newPage();
  await open(second);
  await prepare(second);
  await second.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(second.locator('#status')).toHaveText('playing');
  await second.getByRole('button', { name: 'Stop', exact: true }).click();
});

test('T07 Play captures prepared snapshot before async audio resume while newer prepare remains selected', async ({ page }) => {
  await open(page);
  await prepare(page, 'setcpm(30); s("elmali_kick*4").gain(0.3)');
  const runtime = page.frames().find(frame => frame.url().endsWith('/audio/runtime.html'))!;
  await runtime.evaluate(() => {
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = async function () {
      await resume.call(this);
      await new Promise<void>(resolve => Object.assign(window, { releasePlayResume: resolve }));
    };
  });
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await prepare(page, 'setcpm(36); s("triangle*4").gain(0.25)');
  await expect(page.locator('#result')).toHaveText('ok');
  await runtime.evaluate(() => (window as unknown as { releasePlayResume(): void }).releasePlayResume());
  await expect(page.locator('#status')).toHaveText('playing');
  await expect.poll(async () => (await readEvidence(page)).evidence.evidence.length).toBeGreaterThan(0);
  const observed = await readEvidence(page);
  expect(observed.evidence.evidence[0]).toMatchObject({ bpm: 120, sound: 'elmali_kick' });
  const selected = await page.evaluate(() => (window as unknown as { audioTest: { controller: { validation: { bpm: number } } } }).audioTest.controller.validation.bpm);
  expect(selected).toBe(144);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
});

test('four-bar crossfade overlaps sources on one clock and completes only after its ramp', async ({ page }) => {
  test.setTimeout(30_000);
  await open(page);
  await prepare(page, 'setcpm(60); note("c3*4").s("sine").gain(0.15)');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  await prepare(page, 'setcpm(60); note("g3*4").s("triangle").gain(0.15)');
  await page.evaluate(async () => {
    await (window as unknown as { audioTest: { controller: { scheduleApply(bars: 4): Promise<void> } } }).audioTest.controller.scheduleApply(4);
  });
  const queued = (await readEvidence(page)).queued.at(-1)!;
  await expect.poll(async () => (await readEvidence(page)).evidence.audioTime).toBeGreaterThan(queued.targetTime + 1);
  const during = await readEvidence(page);
  expect(during.applied).toHaveLength(0);
  const notes = during.evidence.evidence.filter(event => event.time >= queued.targetTime && event.time < queued.targetTime + 4);
  expect(notes.some(event => event.sound === 'sine')).toBe(true);
  expect(notes.some(event => event.sound === 'triangle')).toBe(true);
  await expect.poll(async () => (await readEvidence(page)).applied.length, { timeout: 8000 }).toBe(1);
  const after = await readEvidence(page);
  expect(after.evidence.audioTime).toBeGreaterThanOrEqual(queued.targetTime + 4);
  expect(after.evidence.evidence.filter(event => event.time >= queued.targetTime + 4).every(event => event.sound === 'triangle')).toBe(true);
  expect(after.meters.some(window => window.time > queued.targetTime + 1 && window.time < queued.targetTime + 3 && window.peak > 0)).toBe(true);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
});

for (const sound of ['elmali_kick', 'elmali_closed_hat', 'elmali_conga']) test(`sample ${sound} first prepared during playback enters through the four-bar gain ramp`, async ({ page }) => {
  await open(page);
  await prepare(page, 'setcpm(60); s("~")');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  await prepare(page, `setcpm(60); s("${sound}*4").gain(0.3)`);
  await page.evaluate(async () => {
    await (window as unknown as { audioTest: { controller: { scheduleApply(bars: 4): Promise<void> } } }).audioTest.controller.scheduleApply(4);
  });
  const boundary = (await readEvidence(page)).queued.at(-1)!.targetTime;
  await expect.poll(async () => (await readEvidence(page)).applied.length, { timeout: 8000 }).toBe(1);
  const meters = (await readEvidence(page)).meters;
  const early = Math.max(...meters.filter(m => m.time > boundary + 0.2 && m.time < boundary + 1.5).map(m => m.peak));
  const late = Math.max(...meters.filter(m => m.time > boundary + 2.5 && m.time < boundary + 4).map(m => m.peak));
  expect(late).toBeGreaterThan(0);
  expect(early).toBeLessThan(late * 0.75);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
});

test('each percussion-v2 sample produces healthy audio individually and Stop releases it', async ({ page }) => {
  const manifest = JSON.parse(await readFile('public/audio/manifest.json', 'utf8')) as { samples: { name: string }[] };
  test.setTimeout(90_000);
  await open(page);
  for (const sample of manifest.samples) {
    await prepare(page, `setcpm(30); s("${sample.name}*4").gain(0.25)`);
    await expect(page.locator('#result')).toHaveText('ok');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.locator('#status')).toHaveText('playing');
    await expect.poll(() => page.evaluate(() => (window as unknown as { audioTest: { controller: { health: AudioHealth | null } } }).audioTest.controller.health?.check.status), { timeout: 8000 }).toBe('passed');
    const health = await page.evaluate(() => (window as unknown as { audioTest: { controller: { health: AudioHealth } } }).audioTest.controller.health);
    expect(health.clippedSamples).toBe(0);
    expect(health.peak).toBeGreaterThan(0.0001);
    expect(health.peak).toBeLessThan(1);
    console.log('Percussion individual health', sample.name, JSON.stringify(health));
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.locator('#status')).toHaveText('stopped');
  }
});

test('new sample integrity failure preserves playback and percussion samples honor playback speed', async ({ page }) => {
  const rates: number[] = [];
  page.on('console', message => { if (message.text().startsWith('Percussion playback rate:')) rates.push(Number(message.text().split(':')[1])); });
  await page.addInitScript(() => {
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) { console.log(`Percussion playback rate:${this.playbackRate.value}`); return original.apply(this, args); };
  });
  await open(page);
  await prepare(page, 'setcpm(30); s("elmali_bongo*4").speed(2).gain(0.25)');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => rates.includes(2)).toBe(true);
  await page.route('**/audio/elmali-clap-v1.wav', route => route.fulfill({ contentType: 'audio/wav', body: Buffer.from('damaged') }));
  await prepare(page, 's("elmali_clap")');
  await expect(page.locator('#result')).toHaveText('SAMPLE_INTEGRITY');
  await expect(page.locator('#status')).toHaveText('playing');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
});

for (const code of [
  "s('[elmali_closed_hat@5 elmali_closed_hat@4] ~ elmali_shaker ~').gain(0.1)",
  "s('[x@5 x@4] ~ x ~'.replaceAll('x', 'elmali_closed_hat')).gain(0.1)",
  "n('[0@5 0@4] ~ 0 ~').s(pure('elmali_closed_hat')).gain(0.1)",
]) test(`runtime mini strings prepare: ${code}`, async ({ page }) => {
  await open(page);
  await prepare(page, `setcpm(126/4); ${code}`);
  await expect(page.locator('#result')).toHaveText('ok');
});

test('Faz 1 worklet-free synths and controls play with healthy output and render cleanly to WAV', async ({ page }) => {
  test.setTimeout(45_000);
  await open(page);
  const code = [
    'setcpm(120/4);',
    'stack(',
    '  s("sbd*4").note("c1").penv(24).pdecay(0.08).decay(0.22).gain(0.22),',
    '  note("c2 eb2 g2 bb2").s("sawtooth").cutoff(350).resonance(4).lpenv(3).lpdecay(0.14).lpsustain(0.05).gain(0.16),',
    '  note("[c3,eb3,g3]").s("supersaw").detune(0.2).hpf(220).cutoff(1400).gain(0.1),',
    '  note("~ c4 ~ g4").s("sine").fm(2).fmh(2).fmdecay(0.18).fmsustain(0).vib(4).vibmod(0.2).gain(0.1),',
    '  s("~ white ~ pink").bpf(1600).bpq(1.5).decay(0.08).sustain(0).gain(0.05)',
    ')',
  ].join('\n');
  await prepare(page, code);
  await expect(page.locator('#result')).toHaveText('ok');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('playing');
  await expect.poll(() => page.evaluate(() => (window as unknown as { audioTest: { controller: { health: AudioHealth | null } } }).audioTest.controller.health?.check.status), { timeout: 8000 }).toBe('passed');
  const health = await page.evaluate(() => (window as unknown as { audioTest: { controller: { health: AudioHealth } } }).audioTest.controller.health);
  expect(health.peak).toBeGreaterThan(0.001);
  expect(health.clippedSamples).toBe(0);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.locator('#status')).toHaveText('stopped');
  const rendered = await page.evaluate(async (source) => {
    const controller = (window as unknown as { audioTest: { controller: { exportSample(snapshot: { code: string; durationSeconds: number }): Promise<{ wav: ArrayBuffer; bpm: number; bars: number }> } } }).audioTest.controller;
    const { wav, bpm, bars } = await controller.exportSample({ code: source, durationSeconds: 30 });
    const bytes = new Uint8Array(wav);
    const view = new DataView(wav);
    let peak = 0;
    for (let offset = 44; offset + 1 < bytes.byteLength; offset += 2) {
      const sample = Math.abs(view.getInt16(offset, true) / 32768);
      if (sample > peak) peak = sample;
    }
    return {
      riff: String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]),
      wave: String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]),
      byteLength: bytes.byteLength,
      bpm,
      bars,
      peak,
    };
  }, code);
  expect(rendered.riff).toBe('RIFF');
  expect(rendered.wave).toBe('WAVE');
  expect(rendered.bpm).toBe(120);
  expect(rendered.bars).toBe(15);
  expect(rendered.byteLength).toBeGreaterThan(44);
  expect(rendered.peak).toBeGreaterThan(0.001);
});
