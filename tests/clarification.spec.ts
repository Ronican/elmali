import { expect, test } from '@playwright/test';

test('plain-language composition questions survive reload and continue silently on the same thread', async ({ page }) => {
  await page.goto('/'); await page.getByLabel('Yeni proje adı').fill('Birlikte beste');
  await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  await page.getByLabel('Mesajınız').fill('birlikte bir müzik yapalım');
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
  const questions = page.getByRole('region', { name: 'Kullanıcı sorusu' });
  await expect(questions).toContainText('Nasıl hissettirsin?');
  await expect(page.getByRole('textbox', { name: 'Önerilen kod', exact: true })).toHaveCount(0);
  const projectId = await page.getByLabel('Proje seçimi').inputValue();
  const snapshot = () => page.request.get(`/api/projects/${projectId}`).then(response => response.json());
  const before = await snapshot();
  await page.reload(); await expect(questions).toBeVisible();
  await questions.getByLabel('Rahat mı, hareketli mi olsun?').fill('Sıcak house, yağmurlu bir akşam gibi');
  await questions.getByRole('button', { name: 'Yanıtı gönder', exact: true }).click();
  await expect(questions).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Önerilen kod', exact: true })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
  const after = await snapshot();
  expect(after.runs).toHaveLength(1); expect(after.runs[0].status).toBe('completed');
  expect(after.runs[0].providerIds.threadId).toBe(before.runs[0].providerIds.threadId);
  expect(after.runs[0].providerIds.turnId).not.toBe(before.runs[0].providerIds.turnId);
  expect(after.runs[0].runtimeId).not.toBe(before.runs[0].runtimeId);
  expect(after.validations.at(-1).checks.runtime.status).toBe('passed');
  expect(after.draft).toEqual(before.draft);
  expect(after.messages.some((item: { role: string; content: string }) => item.role === 'user' && item.content.includes('yağmurlu'))).toBe(true);
});
