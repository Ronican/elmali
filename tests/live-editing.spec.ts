import { expect, test } from '@playwright/test';

async function open(page: import('@playwright/test').Page, bpm = 128) {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Canlı geçiş');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await page.getByRole('textbox', { name: 'Çalışma kodu', exact: true }).fill(`setcps(${bpm}/240); note("c2*4").s("triangle").gain(0.15)`);
}
async function send(page: import('@playwright/test').Page) {
  await page.getByLabel('Mesajınız').fill('128 BPM house');
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
}

test('live mode is opt-in, cannot autoplay and reload stays silent', async ({ page }) => {
  await open(page);
  const toggle = page.getByRole('checkbox', { name: 'Canlı düzenleme · 4 ölçü' });
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toBeDisabled();
  await send(page);
  await expect(page.getByRole('button', { name: 'Sohbetten tümünü kabul et', exact: true })).toBeEnabled();
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('c2');
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
});

test('live request saves and crossfades without approval; Stop closes live mode', async ({ page }) => {
  test.setTimeout(30_000);
  await open(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses çalıyor');
  const toggle = page.getByRole('checkbox', { name: 'Canlı düzenleme · 4 ölçü' });
  await toggle.check();
  await send(page);
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('c3');
  await expect(page.locator('.live-editing')).toContainText('Kaydedildi.');
  await expect(page.getByRole('button', { name: 'Sohbetten tümünü kabul et', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('c3');
});

test('live tempo mismatch keeps current music and proposal for explicit review', async ({ page }) => {
  await open(page, 120);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses çalıyor');
  await page.getByRole('checkbox', { name: 'Canlı düzenleme · 4 ölçü' }).check();
  await send(page);
  await expect(page.locator('.live-editing')).toContainText('Tempo değişikliği otomatik uygulanmadı');
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('120');
  await expect(page.getByRole('button', { name: 'Sohbetten tümünü kabul et', exact: true })).toBeEnabled();
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses çalıyor');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
});

test('enabling live mode does not accept an existing proposal; Stop during a new acceptance prevents late playback', async ({ page }) => {
  await open(page);
  await send(page);
  const accept = page.getByRole('button', { name: 'Sohbetten tümünü kabul et', exact: true });
  await expect(accept).toBeEnabled();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  const toggle = page.getByRole('checkbox', { name: 'Canlı düzenleme · 4 ölçü' });
  await toggle.check();
  await expect(accept).toBeEnabled();
  await page.getByRole('button', { name: 'Sohbetten öneriyi kapat', exact: true }).click();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let reached = false;
  await page.route('**/api/proposals/*/decisions', async route => {
    const response = await route.fetch(); reached = true;
    await gate; await route.fulfill({ response });
  });
  await send(page);
  await expect.poll(() => reached).toBe(true);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  release();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('c3');
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
});
