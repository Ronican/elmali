import { expect, test } from '@playwright/test';

test('built studio renders locally without browser errors and exposes truthful controls', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Elmali', level: 1 })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Yeni proje adı' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sohbet', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Çalışma kodu', level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Gönder', exact: true })).toBeDisabled();
  expect(await page.locator('html').getAttribute('lang')).toBe('tr');
  expect((await request.get('/api/health')).status()).toBe(200);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Elmali', level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('shell.png'), fullPage: true });
});

test('keyboard resize and narrow tabs keep editor and transport accessible', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByLabel('Yeni proje adı').fill('Klavye ve ekran');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Çalışma kodu', exact: true })).toBeFocused();
  const width = page.getByRole('separator', { name: 'Panel genişliği' });
  await width.focus();
  const previousWidth = Number(await width.getAttribute('aria-valuenow'));
  await width.press('ArrowRight');
  expect(Number(await width.getAttribute('aria-valuenow'))).toBeGreaterThan(previousWidth);
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await editor.fill('s("bd*4")');
  await editor.press('ControlOrMeta+s');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await editor.press('Tab');
  await expect(editor).not.toBeFocused();
  for (const size of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width: size, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(editor).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`studio-${size}.png`), fullPage: true });
  }
  await page.getByRole('tab', { name: 'Kod', exact: true }).focus();
  await page.getByRole('tab', { name: 'Kod', exact: true }).press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'Sohbet' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('textbox', { name: 'Mesajınız' })).toBeVisible();
  await expect(editor).toBeHidden();
  const message = page.getByRole('textbox', { name: 'Mesajınız' });
  const composition = await message.evaluate(element => {
    const composing = new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true });
    const normal = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    return { composingAllowed: element.dispatchEvent(composing), normalAllowed: element.dispatchEvent(normal) };
  });
  expect(composition).toEqual({ composingAllowed: true, normalAllowed: false });
  await message.fill('Bir fikir'); await message.press('Shift+Enter'); await message.press('a');
  await expect(message).toHaveValue('Bir fikir\na');
  await page.getByRole('tab', { name: 'Kod', exact: true }).click();
  await expect(editor).toHaveText('s("bd*4")');
});
