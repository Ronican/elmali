import { expect, test } from '@playwright/test';

test('failed autosave retains local document and blocks project switching until retry succeeds', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Kayıt kurtarma');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await expect(page.getByLabel('Proje seçimi').locator('option:checked')).toHaveText('Kayıt kurtarma');
  const firstId = await page.getByLabel('Proje seçimi').inputValue();
  await page.locator('.project-create > summary').click();
  await page.getByLabel('Yeni proje adı').fill('Diğer proje');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await expect(page.getByLabel('Proje seçimi').locator('option:checked')).toHaveText('Diğer proje');
  const secondId = await page.getByLabel('Proje seçimi').inputValue();
  expect(secondId).not.toBe(firstId);
  await page.route('**/api/projects/*/draft', route => route.abort('failed'));
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await editor.fill('s("hh*8")');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedilemedi');
  await page.getByLabel('Proje seçimi').selectOption(firstId);
  await expect(page.getByLabel('Proje seçimi')).toHaveValue(secondId);
  await expect(editor).toHaveText('s("hh*8")');
  await page.unroute('**/api/projects/*/draft');
  await page.getByRole('button', { name: 'Kaydı yeniden dene' }).click();
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await page.reload();
  await expect(editor).toHaveText('s("hh*8")');
});

test('two tabs conflict preserves both documents until explicit local recovery', async ({ page, context }) => {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('İki sekme');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await expect(page.getByLabel('Proje seçimi').locator('option:checked')).toHaveText('İki sekme');
  const projectId = await page.getByLabel('Proje seçimi').inputValue();
  const other = await context.newPage();
  await other.route('**/api/projects/*/events*', route => route.abort());
  await other.goto('/');
  await other.getByLabel('Proje seçimi').selectOption(projectId);
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  const otherEditor = other.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await expect(otherEditor).toHaveText('');
  await editor.fill('s("bd*4")');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await otherEditor.fill('s("hh*8")');
  await expect(other.getByRole('alert')).toContainText('Başka bir sekme taslağı değiştirdi');
  await expect(otherEditor).toHaveText('s("hh*8")');
  await other.getByRole('button', { name: 'Sunucudaki sürümü incele' }).click();
  await expect(other.locator('.recovery pre')).toHaveText('s("bd*4")');
  await expect(otherEditor).toHaveText('s("hh*8")');
  await other.getByRole('button', { name: 'Yerel metni bu sürümün üzerine kaydet' }).click();
  await expect(other.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await other.reload();
  await expect(otherEditor).toHaveText('s("hh*8")');
  await expect(other.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await expect(other.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
  await other.close();
});

test('restore creates a new revision and survives reload without starting audio', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Geçmiş testi');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await editor.fill('s("bd*4")');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await page.getByText('Revizyon geçmişi', { exact: false }).click();
  await page.getByRole('button', { name: 'Revizyon 1 geri al', exact: true }).click();
  await expect(editor).toHaveText('');
  await expect(page.locator('.history li')).toHaveCount(2);
  await page.reload();
  await expect(editor).toHaveText('');
  await page.locator('.history > summary').click();
  await expect(page.locator('.history li')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
});

test('lost draft response retries its receipt before saving newer local text', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Kayıp yanıt');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await expect(page.getByLabel('Proje seçimi').locator('option:checked')).toHaveText('Kayıp yanıt');
  let loseResponse = true;
  await page.route('**/api/projects/*/draft', async route => {
    if (loseResponse) { loseResponse = false; await route.fetch(); await route.abort('failed'); }
    else await route.continue();
  });
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await editor.fill('s("bd*4")');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedilemedi');
  await editor.fill('s("bd*4, hh*8")');
  await page.getByRole('button', { name: 'Kaydı yeniden dene' }).click();
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await expect(page.locator('.editor-footer')).toContainText('Çalışma taslağı v2');
  await page.reload();
  await expect(editor).toHaveText('s("bd*4, hh*8")');
});

test('lost restore response remains read-only and retries exactly one revision', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Geri alma kurtarma');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await expect(page.getByLabel('Proje seçimi').locator('option:checked')).toHaveText('Geri alma kurtarma');
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await editor.fill('s("bd*4")');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  let loseResponse = true;
  await page.route('**/api/projects/*/restore', async route => {
    if (loseResponse) { loseResponse = false; await route.fetch(); await route.abort('failed'); }
    else await route.continue();
  });
  await page.locator('.history > summary').first().click();
  await page.getByRole('button', { name: 'Revizyon 1 geri al', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('editör yeniden denemeye kadar salt okunur');
  await expect(editor).toHaveAttribute('aria-readonly', 'true');
  await expect(editor).toHaveText('s("bd*4")');
  await page.getByRole('button', { name: 'Geri almayı yeniden dene' }).click();
  await expect(editor).toHaveText('');
  await expect(editor).toHaveAttribute('aria-readonly', 'false');
  await expect(page.locator('.history li')).toHaveCount(2);
});

test('lost restore response keeps the candidate editor read-only until receipt retry completes', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Aday geri alma kurtarma');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await editor.fill('setcps(120/60/4)\nnote("c2").s("sine")');
  await page.getByLabel('Mesajınız').fill('128 BPM melodi üret');
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
  const candidate = page.getByRole('textbox', { name: 'Önerilen kod', exact: true });
  const candidateText = async () => (await candidate.locator(':scope > .cm-line').allTextContents()).join('\n');
  await expect(candidate).toContainText('128');
  const code = 'setcps(128/60/4)\n// restore öncesi aday\nnote("c3").s("sine")';
  await candidate.fill(code);
  let loseResponse = true;
  await page.route('**/api/projects/*/restore', async route => {
    if (loseResponse) { loseResponse = false; await route.fetch(); await route.abort('failed'); }
    else await route.continue();
  });
  await page.locator('.history > summary').first().click();
  await page.getByRole('button', { name: 'Revizyon 1 geri al', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('editör yeniden denemeye kadar salt okunur');
  await expect(candidate).toHaveAttribute('aria-readonly', 'true');
  await candidate.focus(); await candidate.press('End'); await candidate.press('x');
  await expect.poll(candidateText).toBe(code);
  await page.getByRole('button', { name: 'Geri almayı yeniden dene' }).click();
  await expect(editor).toHaveText('');
  await expect(candidate).toHaveAttribute('aria-readonly', 'false');
  await expect.poll(candidateText).toBe(code);
  await expect(page.locator('.history li')).toHaveCount(2);
  const recovered = `${code}\n// kurtarma sonrası aday`;
  await candidate.fill(recovered);
  await expect(page.getByRole('status', { name: 'Aday kayıt durumu', exact: true })).toContainText('Aday v2 kaydedildi');
  await page.reload();
  await expect.poll(candidateText).toBe(recovered);
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
});
