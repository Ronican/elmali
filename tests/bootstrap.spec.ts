import { expect, test } from '@playwright/test';

test('T01 built shell renders locally without browser errors', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Elmali', level: 1 })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Henüz bir proje açılmadı.');
  expect(await page.locator('html').getAttribute('lang')).toBe('tr');
  expect((await request.get('/api/health')).status()).toBe(200);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Elmali', level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('shell.png'), fullPage: true });
});
