import { expect, test, type Page } from '@playwright/test';

const base = 'setcps(120/60/4)\n// drum\n// groove\n// layer\nnote("c2").s("sine").gain(0.25)';
async function project(page: Page, name: string) {
  await page.goto('/'); await page.getByLabel('Yeni proje adı').fill(name);
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await page.getByRole('textbox', { name: 'Çalışma kodu', exact: true }).fill(base);
}
async function send(page: Page, message = '128 BPM melodi üret') {
  await page.getByLabel('Mesajınız').fill(message); await page.getByRole('button', { name: 'Gönder', exact: true }).click();
}

test('Turkish chat produces an independent candidate; acceptance saves and stays silent', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('İlk jam');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  const draft = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await draft.fill('setcps(120/60/4)\n// drum\n// groove\n// layer\nnote("c2").s("sine").gain(0.25)');
  await page.getByLabel('Mesajınız').fill('128 BPM melodi üret');
  await expect(page.getByRole('button', { name: 'Gönder', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Önerilen kod', exact: true })).toContainText('128');
  await expect(draft).toContainText('120');
  await page.getByRole('button', { name: 'Tümünü kabul et', exact: true }).click();
  await expect(draft).toContainText('128');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
  await page.reload();
  await expect(draft).toContainText('128');
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
});

test('reject A, accept B and reload preserves only the accepted change', async ({ page }) => {
  await project(page, 'A ret B kabul'); await send(page);
  await page.getByRole('button', { name: 'Değişiklik 1 reddet', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Değişiklik 2 kabul et', exact: true })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toHaveText(base.replaceAll('\n', ''));
  await page.reload();
  await page.getByRole('button', { name: 'Değişiklik 1 kabul et', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('c3');
  await page.reload();
  const id = await page.getByLabel('Proje seçimi').inputValue();
  const snapshot = await page.request.get(`/api/projects/${id}`).then(response => response.json());
  expect(snapshot.draft.code).toBe(base.replace('c2', 'c3'));
  expect(snapshot.proposals[0].status).toBe('accepted');
});

test('accept A, reload and accept B rebases without making B stale', async ({ page }) => {
  await project(page, 'A kabul B kabul'); await send(page);
  await page.getByRole('button', { name: 'Değişiklik 1 kabul et', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('128');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Değişiklik 1 kabul et', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Değişiklik 1 kabul et', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('c3');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Önerilen kod', exact: true })).toHaveCount(0);
});

test('manual edit during generation makes the proposal stale and preserves manual text', async ({ page }) => {
  await project(page, 'Elle düzenleme'); await send(page, 'gecik 128 BPM üret');
  await expect(page.getByRole('status', { name: 'Üretim durumu', exact: true })).toContainText('Üretiyor');
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await editor.fill(`${base}\n// benim değişikliğim`);
  await expect(page.getByText('Eski öneri:', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tümünü kabul et', exact: true })).toBeDisabled();
  await expect(editor).toContainText('benim değişikliğim');
  await page.reload(); await expect(editor).toContainText('benim değişikliğim');
  await expect(page.getByRole('button', { name: 'Kapat ve yeniden üret', exact: true })).toBeVisible();
});

test('candidate edits persist independently and lost decision response retries one revision', async ({ page }) => {
  await project(page, 'Aday ve karar retry'); await send(page);
  const candidate = page.getByRole('textbox', { name: 'Önerilen kod', exact: true });
  await candidate.fill('setcps(130/60/4)\nnote("eb3").s("sine")');
  await expect(page.getByRole('status', { name: 'Aday kayıt durumu', exact: true })).toContainText('kaydedildi');
  const draft = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await expect(draft).toContainText('120'); await page.reload();
  await expect(candidate).toContainText('eb3');
  const id = await page.getByLabel('Proje seçimi').inputValue();
  const before = await page.request.get(`/api/projects/${id}`).then(response => response.json());
  let lost = false; const commands: string[] = [];
  await page.route('**/api/proposals/*/decisions', async route => {
    commands.push(route.request().postDataJSON().commandId);
    if (!lost) { lost = true; await route.fetch(); await route.abort(); } else await route.continue();
  });
  await page.getByRole('button', { name: 'Tümünü kabul et', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Kararı yeniden dene', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Kararı yeniden dene', exact: true }).click();
  await expect(draft).toContainText('eb3');
  const after = await page.request.get(`/api/projects/${id}`).then(response => response.json());
  expect(after.revisions.length).toBe(before.revisions.length + 1);
  expect(commands).toHaveLength(2); expect(new Set(commands).size).toBe(1);
});

test('question cancellation clears obsolete input and preserves an unsent next message', async ({ page }) => {
  await project(page, 'Soru iptal'); await send(page, 'tempo soru');
  await expect(page.getByRole('region', { name: 'Kullanıcı sorusu' })).toBeVisible();
  await page.getByLabel('Mesajınız').fill('sonraki mesaj');
  await page.getByRole('button', { name: 'Üretimi iptal et', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Kullanıcı sorusu' })).toHaveCount(0);
  await expect(page.getByLabel('Mesajınız')).toHaveValue('sonraki mesaj');
  await expect(page.getByRole('status', { name: 'Üretim durumu', exact: true })).toContainText('İptal edildi');
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Önerilen kod', exact: true })).toBeVisible();
  await page.getByLabel('Mesajınız').fill('yeni istek');
  await expect(page.getByRole('button', { name: 'Gönder', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Öneriyi kapat', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Gönder', exact: true })).toBeEnabled();
});

test('actual SSE disconnection refreshes the snapshot without another generation', async ({ page }) => {
  await project(page, 'SSE tekrar bağlantı');
  let starts = 0; page.on('request', request => { if (request.method() === 'POST' && /\/runs$/.test(request.url())) starts++; });
  await send(page, 'bekle');
  await expect(page.getByRole('status', { name: 'Üretim durumu', exact: true })).toContainText('Üretiyor');
  await page.request.post('/__studio/disconnect');
  await page.request.post('/__studio/complete');
  await expect(page.getByRole('textbox', { name: 'Önerilen kod', exact: true })).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole('status', { name: 'Üretim durumu', exact: true })).toContainText('Tamamlandı');
  expect(starts).toBe(1);
});

test('failed autosave prevents generation and keeps the message and draft', async ({ page }) => {
  await project(page, 'Generate kayıt bariyeri');
  let starts = 0; page.on('request', request => { if (request.method() === 'POST' && /\/runs$/.test(request.url())) starts++; });
  await page.route('**/api/projects/*/draft', route => route.abort());
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true }); await editor.fill('yerel kaydedilemeyen kod');
  await send(page, 'mesajı koru');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedilemedi');
  expect(starts).toBe(0); await expect(page.getByLabel('Mesajınız')).toHaveValue('mesajı koru');
  await expect(editor).toHaveText('yerel kaydedilemeyen kod');
});
