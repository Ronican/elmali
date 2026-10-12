import { expect, test } from '@playwright/test';

test('create project, manually edit CodeMirror, reload and reopen another project', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Yeni proje adı' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Yeni proje adı' }).fill('Gece seansı');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  await expect(editor).toBeVisible();
  await editor.fill('s("bd*4")');
  await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  await page.reload();
  await expect(editor).toHaveText('s("bd*4")');
  await page.locator('.project-create > summary').click();
  await page.getByRole('textbox', { name: 'Yeni proje adı' }).fill('İkinci seans');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await expect(editor).toHaveText('');
  await page.getByLabel('Proje seçimi').selectOption({ label: 'Gece seansı' });
  await expect(editor).toHaveText('s("bd*4")');
});

test('mode persists on selection without generation and survives reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('textbox', { name: 'Yeni proje adı' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Yeni proje adı' }).fill('Mod testi');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await page.getByRole('button', { name: 'Fast', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Mod kayıt durumu' })).toContainText('Fast kaydedildi');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Fast', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Mesajınız').fill('Fast bir ritim');
  await expect(page.getByRole('button', { name: 'Gönder', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
});
