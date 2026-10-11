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
