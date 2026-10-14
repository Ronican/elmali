import { expect, test } from '@playwright/test';
test('sound palette exposes the local percussion pack without generating or playing', async ({ page }) => {
  await page.addInitScript(() => { window.AudioContext = class { constructor() { throw new Error('Inventory must stay silent'); } } as typeof AudioContext; });
  await page.goto('/');
  const before = await page.request.get('/__studio/stats').then(response => response.json());
  await page.getByText('Ses paleti · 9 vurmalı ses', { exact: true }).click();
  for (const name of ['elmali_closed_hat', 'elmali_open_hat', 'elmali_clap', 'elmali_snare', 'elmali_shaker', 'elmali_conga', 'elmali_bongo', 'elmali_tom']) await expect(page.getByText(name, { exact: true })).toBeVisible();
  expect(await page.request.get('/__studio/stats').then(response => response.json())).toEqual(before);
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
});
