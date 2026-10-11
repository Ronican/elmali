# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: recovery.spec.ts >> lost restore response keeps the candidate editor read-only until receipt retry completes
- Location: tests/recovery.spec.ts:121:1

# Error details

```
Error: expect(locator).toHaveAttribute(expected) failed

Locator:  getByRole('textbox', { name: 'Önerilen kod', exact: true })
Expected: "true"
Received: "false"
Timeout:  5000ms

Call log:
  - Expect "toHaveAttribute" getByRole('textbox', { name: 'Önerilen kod', exact: true }) with timeout 5000ms
  - waiting for getByRole('textbox', { name: 'Önerilen kod', exact: true })
    14 × locator resolved to <div translate="no" role="textbox" autocorrect="off" spellcheck="false" class="cm-content" autocapitalize="off" aria-multiline="true" aria-readonly="false" contenteditable="true" aria-label="Önerilen kod" writingsuggestions="false" data-language="javascript">…</div>
       - unexpected value "false"

```

```yaml
- textbox "Önerilen kod":
  - deletion: setcps(120/60/4)
  - deletion: note("c2").s("sine")
  - insertion: setcps(128/60/4)
  - insertion: // drum
  - insertion: // groove
  - insertion: // layer
  - insertion: note("c3").s("sine").gain(0.25)setcps(128/60/4)
  - insertion: // restore öncesi aday
  - insertion: note("c3").s("sine")
```

# Test source

```ts
  41  |   await editor.fill('s("bd*4")');
  42  |   await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  43  |   await otherEditor.fill('s("hh*8")');
  44  |   await expect(other.getByRole('alert')).toContainText('Başka bir sekme taslağı değiştirdi');
  45  |   await expect(otherEditor).toHaveText('s("hh*8")');
  46  |   await other.getByRole('button', { name: 'Sunucudaki sürümü incele' }).click();
  47  |   await expect(other.locator('.recovery pre')).toHaveText('s("bd*4")');
  48  |   await expect(otherEditor).toHaveText('s("hh*8")');
  49  |   await other.getByRole('button', { name: 'Yerel metni bu sürümün üzerine kaydet' }).click();
  50  |   await expect(other.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  51  |   await other.reload();
  52  |   await expect(otherEditor).toHaveText('s("hh*8")');
  53  |   await expect(other.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  54  |   await expect(other.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
  55  |   await other.close();
  56  | });
  57  | 
  58  | test('restore creates a new revision and survives reload without starting audio', async ({ page }) => {
  59  |   await page.goto('/');
  60  |   await page.getByLabel('Yeni proje adı').fill('Geçmiş testi');
  61  |   await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  62  |   const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  63  |   await editor.fill('s("bd*4")');
  64  |   await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  65  |   await page.getByText('Revizyon geçmişi', { exact: false }).click();
  66  |   await page.getByRole('button', { name: 'Revizyon 1 geri al', exact: true }).click();
  67  |   await expect(editor).toHaveText('');
  68  |   await expect(page.locator('.history li')).toHaveCount(2);
  69  |   await page.reload();
  70  |   await expect(editor).toHaveText('');
  71  |   await page.locator('.history > summary').click();
  72  |   await expect(page.locator('.history li')).toHaveCount(2);
  73  |   await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled();
  74  | });
  75  | 
  76  | test('lost draft response retries its receipt before saving newer local text', async ({ page }) => {
  77  |   await page.goto('/');
  78  |   await page.getByLabel('Yeni proje adı').fill('Kayıp yanıt');
  79  |   await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  80  |   await expect(page.getByLabel('Proje seçimi').locator('option:checked')).toHaveText('Kayıp yanıt');
  81  |   let loseResponse = true;
  82  |   await page.route('**/api/projects/*/draft', async route => {
  83  |     if (loseResponse) { loseResponse = false; await route.fetch(); await route.abort('failed'); }
  84  |     else await route.continue();
  85  |   });
  86  |   const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  87  |   await editor.fill('s("bd*4")');
  88  |   await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedilemedi');
  89  |   await editor.fill('s("bd*4, hh*8")');
  90  |   await page.getByRole('button', { name: 'Kaydı yeniden dene' }).click();
  91  |   await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  92  |   await expect(page.locator('.editor-footer')).toContainText('Çalışma taslağı v2');
  93  |   await page.reload();
  94  |   await expect(editor).toHaveText('s("bd*4, hh*8")');
  95  | });
  96  | 
  97  | test('lost restore response remains read-only and retries exactly one revision', async ({ page }) => {
  98  |   await page.goto('/');
  99  |   await page.getByLabel('Yeni proje adı').fill('Geri alma kurtarma');
  100 |   await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  101 |   await expect(page.getByLabel('Proje seçimi').locator('option:checked')).toHaveText('Geri alma kurtarma');
  102 |   const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  103 |   await editor.fill('s("bd*4")');
  104 |   await expect(page.getByRole('status', { name: 'Kayıt durumu', exact: true })).toContainText('Kaydedildi');
  105 |   let loseResponse = true;
  106 |   await page.route('**/api/projects/*/restore', async route => {
  107 |     if (loseResponse) { loseResponse = false; await route.fetch(); await route.abort('failed'); }
  108 |     else await route.continue();
  109 |   });
  110 |   await page.locator('.history > summary').first().click();
  111 |   await page.getByRole('button', { name: 'Revizyon 1 geri al', exact: true }).click();
  112 |   await expect(page.getByRole('alert')).toContainText('editör yeniden denemeye kadar salt okunur');
  113 |   await expect(editor).toHaveAttribute('aria-readonly', 'true');
  114 |   await expect(editor).toHaveText('s("bd*4")');
  115 |   await page.getByRole('button', { name: 'Geri almayı yeniden dene' }).click();
  116 |   await expect(editor).toHaveText('');
  117 |   await expect(editor).toHaveAttribute('aria-readonly', 'false');
  118 |   await expect(page.locator('.history li')).toHaveCount(2);
  119 | });
  120 | 
  121 | test('lost restore response keeps the candidate editor read-only until receipt retry completes', async ({ page }) => {
  122 |   await page.goto('/');
  123 |   await page.getByLabel('Yeni proje adı').fill('Aday geri alma kurtarma');
  124 |   await page.getByRole('button', { name: 'Proje oluştur', exact: true }).click();
  125 |   const editor = page.getByRole('textbox', { name: 'Çalışma kodu', exact: true });
  126 |   await editor.fill('setcps(120/60/4)\nnote("c2").s("sine")');
  127 |   await page.getByLabel('Mesajınız').fill('128 BPM melodi üret');
  128 |   await page.getByRole('button', { name: 'Gönder', exact: true }).click();
  129 |   const candidate = page.getByRole('textbox', { name: 'Önerilen kod', exact: true });
  130 |   await expect(candidate).toContainText('128');
  131 |   const code = 'setcps(128/60/4)\n// restore öncesi aday\nnote("c3").s("sine")';
  132 |   await candidate.fill(code);
  133 |   let loseResponse = true;
  134 |   await page.route('**/api/projects/*/restore', async route => {
  135 |     if (loseResponse) { loseResponse = false; await route.fetch(); await route.abort('failed'); }
  136 |     else await route.continue();
  137 |   });
  138 |   await page.locator('.history > summary').first().click();
  139 |   await page.getByRole('button', { name: 'Revizyon 1 geri al', exact: true }).click();
  140 |   await expect(page.getByRole('alert')).toContainText('editör yeniden denemeye kadar salt okunur');
> 141 |   await expect(candidate).toHaveAttribute('aria-readonly', 'true');
      |                           ^ Error: expect(locator).toHaveAttribute(expected) failed
  142 |   await candidate.focus(); await candidate.press('End'); await candidate.press('x');
  143 |   await expect(candidate).toHaveText(code);
  144 |   await page.getByRole('button', { name: 'Geri almayı yeniden dene' }).click();
  145 |   await expect(editor).toHaveText('');
  146 |   await expect(candidate).toHaveAttribute('aria-readonly', 'false');
  147 |   await expect(candidate).toHaveText(code);
  148 |   await expect(page.locator('.history li')).toHaveCount(2);
  149 |   const recovered = `${code}\n// kurtarma sonrası aday`;
  150 |   await candidate.fill(recovered);
  151 |   await expect(page.getByRole('status', { name: 'Aday kayıt durumu', exact: true })).toContainText('kaydedildi');
  152 |   await page.reload();
  153 |   await expect(candidate).toHaveText(recovered);
  154 |   await expect(page.getByRole('status', { name: 'Ses durumu', exact: true })).toContainText('Ses duruyor');
  155 | });
  156 | 
```