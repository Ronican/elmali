import { test, expect } from '@playwright/test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FixtureProvider } from './runs-fixture.ts';
// @ts-expect-error Standalone Node harness has no declaration file.
import { createFixtureBrowserDriver } from '../scripts/music-evaluate.mjs';

const fixture = JSON.parse(await readFile(new URL('./fixtures/music-requests.json', import.meta.url), 'utf8'));

test('prepare returns the selected project lease after epoch renewal without generation or Play', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'elmali-t15-browser-'));
  const provider = new FixtureProvider();
  let driver;
  try {
    driver = await createFixtureBrowserDriver({ directory, fixture, provider });
    const first = (await driver.call('/api/projects', { commandId: 'first', name: 'First preflight' })).project;
    const second = (await driver.call('/api/projects', { commandId: 'second', name: 'Second preflight' })).project;
    const lease = await driver.prepare({ record: { projectId: first.id, mode: 'fast' }, signal: AbortSignal.timeout(10_000) });
    const db = new DatabaseSync(driver.databasePath, { readOnly: true });
    try {
      const receipts = db.prepare('SELECT result FROM commands ORDER BY rowid').all()
        .map(row => JSON.parse(row.result as string)).filter(value => value.runtimeId);
      expect(receipts).toHaveLength(2);
      expect(receipts[1].runtimeId).toBe(receipts[0].runtimeId);
      expect(receipts[1].runtimeEpoch).toBeGreaterThan(receipts[0].runtimeEpoch);
      expect(lease).toEqual(receipts[1]);
    } finally { db.close(); }
    const next = await driver.prepare({ record: { projectId: second.id, mode: 'standard' }, signal: AbortSignal.timeout(10_000) });
    expect(next.runtimeId).not.toBe(lease.runtimeId); // Reload owns a new lease.
    expect(Date.parse(next.expiresAt)).toBeGreaterThan(Date.now());
    expect(next.engineVersion).toBe(fixture.inventory.engineVersion);
    expect(next.sampleManifestVersion).toBe(fixture.inventory.sampleManifestVersion);
    const sameProject = await driver.prepare({ record: { projectId: second.id, mode: 'standard' }, signal: AbortSignal.timeout(10_000) });
    expect(sameProject.runtimeId).not.toBe(next.runtimeId);
    expect(sameProject.runtimeEpoch).toBe(0); // Already selected: registration alone is current.
    expect(provider.starts).toBe(0);
    expect(provider.threadCount).toBe(0);
    expect((await driver.call(`/api/projects/${first.id}`)).runs).toEqual([]);
    expect((await driver.call(`/api/projects/${second.id}`)).runs).toEqual([]);
    expect((await driver.inspect()).checks.audioHealth.status).toBe('not_run');
  } finally {
    try { await driver?.close(); } finally { await rm(directory, { recursive: true, force: true }); }
  }
});

test('missing UI registration fails before generation instead of returning an empty binding', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'elmali-t15-missing-bridge-'));
  const provider = new FixtureProvider();
  let driver;
  try {
    driver = await createFixtureBrowserDriver({ directory, fixture, provider });
    await expect(driver.prepare({ record: { projectId: 'absent', mode: 'fast' }, signal: AbortSignal.timeout(10_000) }))
      .rejects.toThrow('UI_RUNTIME_BRIDGE_UNAVAILABLE');
    expect(provider.starts).toBe(0);
    expect(provider.threadCount).toBe(0);
  } finally {
    try { await driver?.close(); } finally { await rm(directory, { recursive: true, force: true }); }
  }
});

test('accepted snapshot preparation preserves blank lines, indentation and trailing whitespace without generation or Play', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'elmali-t15-accepted-'));
  const provider = new FixtureProvider();
  let driver;
  try {
    driver = await createFixtureBrowserDriver({ directory, fixture, provider });
    const created = await driver.call('/api/projects', { commandId: 'accepted-project', name: 'Accepted whitespace' });
    const code = 'setcpm(120 / 4);\n\n  const tone = note("c2").s("sine");  \n\n\ntone\n';
    const accepted = await driver.call(`/api/projects/${created.project.id}/draft`, {
      commandId: 'accepted-draft', code, expectedVersion: created.draft.version,
    }, undefined, 'PATCH');
    expect(accepted.code).toBe(code);
    const record = { projectId: created.project.id, mode: 'standard', accepted };
    const lease = await driver.prepare({ record, signal: AbortSignal.timeout(10_000) });
    expect(lease.runtimeId).toBeTruthy();
    await expect(driver.prepare({ record: { ...record, accepted: { ...accepted, code: code.replace('c2', 'c3') } }, signal: AbortSignal.timeout(10_000) }))
      .rejects.toThrow();
    const crlfCode = code.replace(/\n/g, '\r\n');
    const crlf = await driver.call(`/api/projects/${created.project.id}/draft`, {
      commandId: 'accepted-crlf', code: crlfCode, expectedVersion: accepted.version,
    }, undefined, 'PATCH');
    await driver.prepare({ record: { ...record, accepted: crlf }, signal: AbortSignal.timeout(10_000) });
    expect(provider.starts).toBe(0);
    expect(provider.threadCount).toBe(0);
    expect((await driver.call(`/api/projects/${created.project.id}`)).draft.code).toBe(crlfCode);
    expect((await driver.inspect()).checks.audioHealth.status).toBe('not_run');
  } finally {
    try { await driver?.close(); } finally { await rm(directory, { recursive: true, force: true }); }
  }
});

test('accepted snapshot preparation reads the complete virtualized document', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'elmali-t15-long-accepted-'));
  const provider = new FixtureProvider();
  let driver;
  try {
    driver = await createFixtureBrowserDriver({ directory, fixture, provider });
    const created = await driver.call('/api/projects', { commandId: 'long-project', name: 'Virtualized accepted snapshot' });
    const code = Array.from({ length: 1700 }, (_, i) => `// ${i} ş ${'x'.repeat(138)}`).join('\n') + '\n\n  note("c2").s("sine");  \n';
    expect(Buffer.byteLength(code)).toBeGreaterThan(240_000);
    expect(Buffer.byteLength(code)).toBeLessThan(256 * 1024);
    const accepted = await driver.call(`/api/projects/${created.project.id}/draft`, {
      commandId: 'long-draft', code, expectedVersion: created.draft.version,
    }, undefined, 'PATCH');
    const lease = await driver.prepare({ record: { projectId: created.project.id, mode: 'fast', accepted }, signal: AbortSignal.timeout(10_000) });
    expect(lease.runtimeId).toBeTruthy();
    expect(provider.starts).toBe(0);
    expect(provider.threadCount).toBe(0);
    expect((await driver.call(`/api/projects/${created.project.id}`)).draft.code).toBe(code);
  } finally {
    try { await driver?.close(); } finally { await rm(directory, { recursive: true, force: true }); }
  }
});
