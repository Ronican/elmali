import { expect, test, type Page } from '@playwright/test';

async function createProject(page: Page) {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('T18 stüdyo');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
}
async function send(page: Page, message: string) {
  await page.getByLabel('Mesajınız').fill(message);
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  // Any accidental playback fails immediately; this suite owns no audio resource.
  await page.addInitScript(() => {
    window.AudioContext = class { constructor() { throw new Error('T18 must remain silent'); } } as typeof AudioContext;
  });
});

for (const [label, prompt] of [
  ['Yumuşak bir house ritmi', 'Yumuşak bir house ritmi istiyorum; sıcak ve sakin olsun.'],
  ['Beni şaşırt', 'Beni şaşırt. Müzikal yönü sen seç ve doğrudan bir parça hazırla.'],
]) test(`starter ${label} fills and focuses the composer without generation`, async ({ page }) => {
  await createProject(page);
  const starts = await page.request.get('/__studio/stats').then(response => response.json());
  await page.getByRole('button', { name: label, exact: true }).click();
  await expect(page.getByLabel('Mesajınız')).toHaveValue(prompt);
  await expect(page.getByLabel('Mesajınız')).toBeFocused();
  expect(await page.request.get('/__studio/stats').then(response => response.json())).toEqual(starts);
  await expect(page.getByRole('button', { name: 'Gönder', exact: true })).toBeEnabled();
});

test('question choices remain editable and submit the exact answer only on explicit action', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await createProject(page);
  const responses: unknown[] = [];
  page.on('request', request => { if (request.url().endsWith('/input')) responses.push(request.postDataJSON().response); });
  await send(page, 'tempo soru');
  const panel = page.getByRole('region', { name: 'Kullanıcı sorusu' });
  await expect(panel.getByRole('button', { name: 'Yanıtı gönder' })).toBeDisabled();
  await panel.getByRole('button', { name: '120', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(panel.getByRole('button', { name: '120', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByLabel('Hangi tempo?')).toHaveValue('120');
  expect(responses).toEqual([]);
  await panel.getByLabel('Hangi tempo?').fill('Daha sakin, 116 olsun');
  expect(await panel.getByLabel('Hangi tempo?').evaluate(element => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })))).toBe(false);
  expect(responses).toEqual([]);
  await panel.getByLabel('Hangi tempo?').press('Tab');
  await expect(panel.getByRole('button', { name: 'Yanıtı gönder' })).toBeFocused();
  const submit = await panel.getByRole('button', { name: 'Yanıtı gönder' }).boundingBox();
  const transport = await page.getByLabel('Ses kontrolleri', { exact: true }).boundingBox();
  expect(submit!.y + submit!.height).toBeLessThanOrEqual(transport!.y);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Öneriyi incele', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Önerilen kod', exact: true })).toBeVisible();
  expect(responses).toEqual([{ tempo: ['Daha sakin, 116 olsun'] }]);
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
});

test('mobile guides chat to proposal and acceptance without starting audio or stealing focus', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await createProject(page);
  await expect(page.getByRole('tab', { name: 'Sohbet', exact: true })).toHaveAttribute('aria-selected', 'true');
  await send(page, 'house ritmi üret');
  const review = page.getByRole('button', { name: 'Öneriyi incele', exact: true });
  await expect(review).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Sohbet', exact: true })).toHaveAttribute('aria-selected', 'true');
  await review.click();
  await expect(page.getByRole('heading', { name: 'Önerilen kod', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Tümünü kabul et', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Çalışma kodu', exact: true })).toContainText('128');
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await page.reload();
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
});

test('transport remains inside the viewport and keyboard can reach Stop at every width', async ({ page }, testInfo) => {
  await createProject(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [1440, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await page.getByLabel('Proje seçimi').boundingBox())!.width).toBeGreaterThanOrEqual(140);
    expect((await page.locator('.connection').boundingBox())!.width).toBeGreaterThanOrEqual(120);
    for (const control of [page.getByRole('button', { name: 'Stop', exact: true }), page.getByRole('slider', { name: 'Ses seviyesi', exact: true })]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(812);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    await page.getByRole('link', { name: 'Sesi durdurmaya git' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeFocused();
    expect(await page.getByRole('button', { name: 'Stop', exact: true }).evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe('none');
    await page.screenshot({ path: testInfo.outputPath(`layout-${width}.png`), fullPage: true });
  }
});

test('rendered text and controls keep readable contrast with reduced motion', async ({ page }) => {
  await createProject(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByLabel('Mesajınız').fill('Sakin bir ritim');
  const contrasts = await page.evaluate(() => {
    const rgb = (value: string) => value.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    const luminance = (value: string) => rgb(value).map(channel => {
      const c = channel / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }).reduce((total, c, index) => total + c * [0.2126, 0.7152, 0.0722][index], 0);
    const ratio = (a: string, b: string) => {
      const light = luminance(a), dark = luminance(b);
      return (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05);
    };
    return ['.panel-caption', '.composer-footer small', '.composer-footer button', '.volume', '.stop-button'].map(selector => {
      const element = document.querySelector(selector)!;
      let parent: Element | null = element;
      let background = 'rgba(0, 0, 0, 0)';
      while (parent && background === 'rgba(0, 0, 0, 0)') { background = getComputedStyle(parent).backgroundColor; parent = parent.parentElement; }
      return { selector, ratio: ratio(getComputedStyle(element).color, background) };
    });
  });
  for (const item of contrasts) expect(item.ratio, item.selector).toBeGreaterThanOrEqual(4.5);
  const stop = page.getByRole('button', { name: 'Stop', exact: true });
  expect(await stop.evaluate(element => getComputedStyle(element).transitionDuration)).toBe('0s');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('tab', { name: 'Kod', exact: true }).click();
  await page.getByRole('textbox', { name: 'Çalışma kodu', exact: true }).fill(`// ${'uzun_müzik_notu_'.repeat(50)}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.locator('.cm-scroller').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test('disconnected provider exposes reconnection without hiding the next action', async ({ page }) => {
  let connected = false;
  await page.route('**/api/status', async route => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, status: { ...body.status, connected } } });
  });
  await page.goto('/');
  await expect(page.getByRole('status', { name: 'Müzik motoru bağlantısı' })).toContainText('Müzik motoru bağlı değil');
  const retry = page.getByRole('button', { name: 'Bağlantıyı yeniden dene', exact: true });
  await expect(retry).toBeVisible();
  connected = true;
  await retry.click();
  await expect(page.getByRole('status', { name: 'Müzik motoru bağlantısı' })).toContainText('Claude bağlı · Claude aboneliği');
});

test('all starter prompts remain reachable by keyboard at compact desktop height', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 812 });
  await createProject(page);
  await expect(page.getByRole('heading', { name: 'Çalışma kodu', exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Beni şaşırt', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Beni şaşırt', exact: true }).focus();
  for (const label of ['Beni şaşırt', 'Yumuşak bir house ritmi', 'Enerjik bir techno ritmi']) {
    const button = page.getByRole('button', { name: label, exact: true });
    await expect(button).toBeFocused();
    const box = await button.boundingBox();
    const history = await page.locator('.chat-history').boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(history!.y);
    expect(box!.y + box!.height).toBeLessThanOrEqual(history!.y + history!.height);
    await page.keyboard.press('Tab');
  }
});
