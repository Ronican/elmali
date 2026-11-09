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

test('opening and reloading a project registers fresh silent leases without model or audio', async ({ page }) => {
  await page.addInitScript(() => {
    const Native = window.AudioContext; const contexts: AudioContext[] = [];
    Object.assign(window, { studioContexts: contexts });
    window.AudioContext = class extends Native { constructor(options?: AudioContextOptions) { super(options); contexts.push(this); } };
  });
  const runtimeIds: string[] = []; let starts = 0;
  page.on('request', request => { if (request.method() === 'POST' && /\/runs$/.test(request.url())) starts++; });
  page.on('response', async response => {
    if (response.request().method() === 'POST' && response.url().endsWith('/api/runtimes') && response.ok()) runtimeIds.push((await response.json()).runtimeId);
  });
  await project(page, 'Sessiz kayıt');
  await expect.poll(() => runtimeIds.length).toBe(1);
  await page.reload(); await expect.poll(() => runtimeIds.length).toBe(2);
  expect(new Set(runtimeIds).size).toBe(2); expect(starts).toBe(0);
  const counts = await Promise.all(page.frames().map(frame => frame.evaluate(() => (window as unknown as { studioContexts: AudioContext[] }).studioContexts.length)));
  expect(counts.every(count => count === 0)).toBe(true);
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
});

test('Turkish chat produces an independent candidate; acceptance saves and stays silent', async ({ page }, testInfo) => {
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
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('textbox', { name: 'Önerilen kod', exact: true }).focus();
    await page.getByRole('textbox', { name: 'Önerilen kod', exact: true }).press('ControlOrMeta+Alt+n');
    await page.screenshot({ path: testInfo.outputPath(`diff-${width}.png`), fullPage: true });
  }
  await page.getByRole('button', { name: 'Tümünü kabul et', exact: true }).click();
  await expect(draft).toContainText('128');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
  await page.reload();
  await expect(draft).toContainText('128');
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
});

test('Standard reports actual child review tasks and mounted knowledge coverage', async ({ page }) => {
  await project(page, 'Standard inceleme');
  await page.getByRole('button', { name: 'Standard', exact: true }).click();
  const before = await page.request.get('/__studio/stats').then(response => response.json());
  await send(page, 'house kaynak 128 BPM üret');
  await expect(page.getByRole('textbox', { name: 'Önerilen kod', exact: true })).toBeVisible();
  await expect(page.getByLabel('Model görevleri')).toContainText('Bağımsız inceleme · Tamamlandı');
  await expect(page.getByLabel('Model görevleri')).toContainText('studio-thread-');
  const knowledgePanel = page.locator('.knowledge').filter({ has: page.getByText('Müzik bilgisi kapsamı', { exact: true }) });
  await knowledgePanel.locator('summary').click();
  await expect(knowledgePanel).toContainText('Motorla doğrulanmış tarif:');
  const id = await page.getByLabel('Proje seçimi').inputValue();
  const snapshot = await page.request.get(`/api/projects/${id}`).then(response => response.json());
  expect(snapshot.runs.at(-1).providerIds.childThreadIds).toHaveLength(1);
  expect(snapshot.runs.at(-1).metrics.activeMs).toBeGreaterThan(0);
  const stats = await page.request.get('/__studio/stats').then(response => response.json());
  expect(stats.researchCalls).toBe(before.researchCalls + 1);
  const sourceId = snapshot.messages.find((message: { role: string }) => message.role === 'assistant').sourceIds[0];
  expect(sourceId).toBeTruthy();
  const knowledge = await page.request.get('/api/knowledge').then(response => response.json());
  const source = knowledge.sources.find((item: { id: string }) => item.id === sourceId);
  await page.locator('.sources > summary').click();
  await expect(page.getByRole('link', { name: source.title, exact: true })).toHaveAttribute('href', source.url);
});

test('manual edit after partial acceptance makes the remaining hunk stale', async ({ page }) => {
  await project(page, 'Kısmi kabul ve manuel'); await send(page);
  await page.getByRole('button', { name: 'Değişiklik 1 kabul et', exact: true }).click();
  await page.getByRole('textbox', { name: 'Çalışma kodu', exact: true }).fill(base.replace('120', '128') + '\n// manuel katman');
  await expect(page.getByRole('button', { name: 'Değişiklik 1 kabul et', exact: true })).toBeDisabled();
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('manuel katman');
  await expect(page.getByRole('button', { name: 'Tümünü kabul et', exact: true })).toBeDisabled();
});

test('reject A, accept B and reload preserves only the accepted change', async ({ page }) => {
  await project(page, 'A ret B kabul'); await send(page);
  await page.getByRole('button', { name: 'Değişiklik 1 reddet', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Değişiklik 2 kabul et', exact: true })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toHaveText(base.replaceAll('\n', ''));
  await page.reload();
  await page.getByRole('button', { name: 'Değişiklik 1 kabul et', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('c3');
  const id = await page.getByLabel('Proje seçimi').inputValue();
  await page.reload();
  await expect(page.getByLabel('Proje seçimi')).toHaveValue(id);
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

test.describe('actual UI audio @audio', () => {
  test.skip(process.env.ELMALI_UI_AUDIO !== '1', 'Exclusive real audio grant and explicit UI audio test opt-in required.');
  test('assigned browser validation persists through actual HTTP and SQLite without autoplay', async ({ page }) => {
    await project(page, 'Sunucu ses kontrolü'); await send(page);
    await expect(page.getByRole('textbox', { name: 'Önerilen kod', exact: true })).toBeVisible();
    const id = await page.getByLabel('Proje seçimi').inputValue();
    await expect.poll(async () => {
      const snapshot = await page.request.get(`/api/projects/${id}`).then(response => response.json());
      return snapshot.validations.at(-1)?.checks.runtime.status;
    }).toBe('passed');
    const snapshot = await page.request.get(`/api/projects/${id}`).then(response => response.json());
    expect(snapshot.validations.at(-1).checks.audioHealth.status).toBe('not_run');
    expect(snapshot.runs.at(-1).runtimeId).toBeTruthy();
    await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
    await page.reload();
    const restored = await page.request.get(`/api/projects/${id}`).then(response => response.json());
    expect(restored.validations).toEqual(snapshot.validations);
  });
  test('equal-code duration acceptance survives reload and real Play selects the accepted loop', async ({ page }) => {
    await project(page, 'Yalnız süre'); await send(page, 'yalnız süre 30 saniye');
    await expect(page.getByRole('button', { name: 'Tümünü kabul et', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Değişiklik 1 kabul et', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Tümünü kabul et', exact: true }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByLabel('Döngü süresi')).toContainText('Çalan döngü: 30.00 s');
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
  });
  test('invalid candidate acceptance saves code; failed check preserves active sound and blocks Apply', async ({ page }) => {
    await project(page, 'Geçersiz aday'); await page.getByRole('button', { name: 'Play', exact: true }).click();
    const status = page.getByRole('status', { name: 'Ses durumu', exact: true }); await expect(status).toContainText('BPM 120');
    await send(page); await page.getByRole('textbox', { name: 'Önerilen kod', exact: true }).fill('note(');
    await page.getByRole('button', { name: 'Tümünü kabul et', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toHaveText('note(');
    await page.locator('.checks > summary').click();
    await page.getByRole('button', { name: 'Çalışma kodunu kontrol et', exact: true }).click();
    await expect(page.locator('.checks')).toContainText('Motor: Başarısız');
    await expect(status).toContainText('BPM 120'); await expect(status).toContainText('Ses çalıyor');
    await expect(page.getByRole('button', { name: 'Uygula', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Stop', exact: true }).click(); await page.reload();
    await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toHaveText('note(');
  });
  test('failed autosave prevents Play and Apply selection without replacing active audio', async ({ page }) => {
    await project(page, 'Ses kayıt bariyeri');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    const status = page.getByRole('status', { name: 'Ses durumu', exact: true }); await expect(status).toContainText('BPM 120');
    await page.route('**/api/projects/*/draft', route => route.abort());
    await page.getByRole('textbox', { name: 'Çalışma kodu', exact: true }).fill(base.replace('120', '128'));
    await expect(page.getByRole('button', { name: 'Uygula', exact: true })).toBeDisabled();
    await page.locator('.checks > summary').click(); await page.getByRole('button', { name: 'Çalışma kodunu kontrol et', exact: true }).click();
    await expect(status).toContainText('BPM 120'); await expect(status).toContainText('Bekleyen sürüm —');
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Sunucuya ulaşılamadı' }).first()).toBeVisible();
    await expect(status).toContainText('Ses duruyor');
  });
  test('first Play flushes, measures real output; Apply captures immutable queue and Stop clears it', async ({ page }) => {
    await page.addInitScript(() => {
      const Native = window.AudioContext; const contexts: AudioContext[] = [];
      Object.assign(window, { studioContexts: contexts });
      window.AudioContext = class extends Native { constructor(options?: AudioContextOptions) { super(options); contexts.push(this); } };
    });
    await project(page, 'Gerçek ses ilk Play');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    const status = page.getByRole('status', { name: 'Ses durumu', exact: true });
    await expect(status).toContainText('Ses çalıyor'); await expect(status).toContainText('BPM 120');
    const frame = page.frames().find(item => item.url().endsWith('/audio/runtime.html'))!;
    expect(await frame.evaluate(() => (window as unknown as { studioContexts: AudioContext[] }).studioContexts.some(context => context.state === 'running'))).toBe(true);
    await page.locator('.checks > summary').click();
    await expect(page.locator('.checks')).toContainText('Gerçek kaynak çıkışı:', { timeout: 8000 });
    await expect(page.locator('.checks')).toContainText('Kaynak ses sağlığı: Geçti', { timeout: 8000 });
    const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true }); await editor.fill(base.replace('120', '128'));
    await page.getByRole('button', { name: 'Çalışma kodunu kontrol et', exact: true }).click();
    await page.getByRole('button', { name: 'Uygula', exact: true }).click();
    await expect(status).toContainText('Bekleyen sürüm Taslak v2');
    await editor.fill(base.replace('120', '144'));
    await expect(status).toContainText('Bekleyen sürüm Taslak v2');
    await expect(status).toContainText('BPM 128', { timeout: 5000 });
    await page.getByRole('button', { name: 'Çalışma kodunu kontrol et', exact: true }).click();
    await page.getByRole('button', { name: 'Uygula', exact: true }).click();
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(status).toContainText('Ses duruyor'); await expect(status).toContainText('Bekleyen sürüm —');
    expect(frame.isDetached()).toBe(true);
    await page.reload(); await expect(status).toContainText('Ses duruyor');
  });

  test('candidate Preview stops main, edits invalidate it and exit never resumes main', async ({ page }) => {
    await project(page, 'Gerçek önizleme');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    const status = page.getByRole('status', { name: 'Ses durumu', exact: true }); await expect(status).toContainText('Ses çalıyor');
    await send(page); await page.getByRole('button', { name: 'Önizleme', exact: true }).click();
    await expect(status).toContainText('Öneri önizlemesi çalıyor'); await expect(status).toContainText('Bekleyen sürüm —');
    await page.getByRole('button', { name: 'Önizlemeyi kapat', exact: true }).click();
    await expect(status).toContainText('Ses duruyor');
    await page.getByRole('button', { name: 'Önizleme', exact: true }).click(); await expect(status).toContainText('Öneri önizlemesi çalıyor');
    await page.getByRole('textbox', { name: 'Önerilen kod', exact: true }).fill('setcps(130/60/4)\nnote("eb3").s("sine")');
    await expect(status).toContainText('Ses duruyor');
    await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('120');
  });

  test('other tab reports audio ownership and project change stops and releases it', async ({ page, context }) => {
    await project(page, 'Ses sahibi'); await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses çalıyor');
    const id = await page.getByLabel('Proje seçimi').inputValue(); const other = await context.newPage(); await other.goto('/'); await other.getByLabel('Proje seçimi').selectOption(id);
    await other.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(other.getByRole('alert')).toContainText('Başka bir sekme ses sahibi');
    await page.locator('.project-create > summary').click();
    await page.getByLabel('Yeni proje adı').fill('Sessiz yeni proje'); await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
    await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
    await other.getByRole('button', { name: 'Play', exact: true }).click(); await expect(other.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses çalıyor');
    await other.getByRole('button', { name: 'Stop', exact: true }).click(); await other.close();
  });
});
