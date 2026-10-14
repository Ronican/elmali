import { expect, test } from '@playwright/test';

for (const width of [375, 1200]) test(`approve beside composer preserves next message and stays silent at ${width}px`, async ({ page }) => {
  await page.addInitScript(() => { window.AudioContext = class { constructor() { throw new Error('Approval must not start audio'); } } as typeof AudioContext; });
  await page.setViewportSize({ width, height: 812 });
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Hızlı karar');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await page.getByLabel('Mesajınız').fill('128 BPM house');
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
  const accept = page.getByRole('button', { name: 'Sohbetten tümünü kabul et', exact: true });
  await expect(accept).toBeVisible();
  const bounds = (await accept.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThan((await page.getByLabel('Ses kontrolleri', { exact: true }).boundingBox())!.y);
  await page.getByLabel('Mesajınız').fill('bası azalt');
  const before = await page.request.get('/__studio/stats').then(r => r.json());
  await accept.click();
  await expect(accept).toHaveCount(0);
  await expect(page.getByLabel('Mesajınız')).toHaveValue('bası azalt');
  await expect(page.getByRole('button', { name: 'Gönder', exact: true })).toBeEnabled();
  expect(await page.request.get('/__studio/stats').then(r => r.json())).toEqual(before);
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
  const id = await page.getByLabel('Proje seçimi').inputValue();
  const snapshot = await page.request.get(`/api/projects/${id}`).then(r => r.json());
  expect(snapshot.draft.code).toContain('128');
});

test('stale proposal cannot be accepted from chat and can be closed without losing manual code', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 850 });
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Eski öneri');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await page.getByLabel('Mesajınız').fill('128 BPM house');
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
  const accept = page.getByRole('button', { name: 'Sohbetten tümünü kabul et', exact: true });
  await expect(accept).toBeEnabled();
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await editor.fill('note("c3").s("sine")');
  await expect(accept).toBeDisabled();
  await page.getByRole('button', { name: 'Sohbetten öneriyi kapat', exact: true }).click();
  await expect(accept).toHaveCount(0);
  await expect(editor).toContainText('note("c3").s("sine")');
});

test('chat retries a lost acceptance response with the same receipt and only one revision', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Karar kurtarma');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await page.getByLabel('Mesajınız').fill('128 BPM house');
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
  const accept = page.getByRole('button', { name: 'Sohbetten tümünü kabul et', exact: true });
  await expect(accept).toBeEnabled();
  const id = await page.getByLabel('Proje seçimi').inputValue();
  const before = await page.request.get(`/api/projects/${id}`).then(response => response.json());
  const commands: string[] = [];
  await page.route('**/api/proposals/*/decisions', async route => {
    commands.push(route.request().postDataJSON().commandId);
    if (commands.length === 1) { await route.fetch(); await route.abort(); }
    else await route.continue();
  });
  await accept.click();
  const retry = page.getByRole('button', { name: 'Karar sonucunu yeniden al', exact: true });
  await expect(retry).toBeEnabled();
  await expect(accept).toBeDisabled();
  await retry.click();
  await expect(retry).toHaveCount(0);
  const after = await page.request.get(`/api/projects/${id}`).then(response => response.json());
  expect(after.revisions.length).toBe(before.revisions.length + 1);
  expect(commands).toHaveLength(2);
  expect(new Set(commands).size).toBe(1);
  expect(after.draft.code).toContain('128');
});
