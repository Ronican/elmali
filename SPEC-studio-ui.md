# studio-ui sözleşmesi

[Modül haritası](SPEC.md). Amaç: müziği konuşarak üretme ve kod değişikliklerini kullanıcı kontrolünde dinleme.

## Ekran düzeni

```text
┌ Proje seçimi ─── Codex bağlantısı ─── Fast / Standard ┐
│ Chat / görevler       │ Kod / Diff                   │
│ Mesajlar             │ Önceki ↔ Önerilen             │
│ Kaynaklar            │ Kabul · Reddet · Accept all   │
│ Üretimi iptal        │ Kaydedildi / kaydedilmedi     │
│ Mesaj yaz / gönder   │ Hatalar ve kontrol durumu     │
├ Play · Stop · Uygula · Önizleme · Ses seviyesi ───────┤
│ Çalan sürüm · bekleyen sürüm · BPM                   │
└─────────────────────────────────────────────────────┘
```

Bu işlevsel wireframe'dir, son görsel tasarım değildir. Paneller yeniden boyutlandırılabilir. Dar görünümde chat/kod sekmeleri yeterlidir; mobil playback desteği test edilmeden vaat edilmez. İlk sürümde kullanılamayan Claude/Deep seçenekleri gösterilmez.

## Gereksinimler

| ID | Davranış | Kabul kanıtı |
|---|---|---|
| UI-01 | Boş proje, bağlı/bağlı değil, üretiyor, soru bekliyor ve hata durumları anlaşılırdır. | Kullanıcı her durumda tek sonraki eylemi görebilir. |
| UI-02 | Chat streaming'dir; mod, görev durumu ve Cancel görünür; başarısızlık kodu silmez. | Timeout/kopma/auth/limit hataları ayrı ve yeniden denenebilir gösterilir. |
| UI-03 | Kod manuel düzenlenebilir; öneri editörü ayrı adaydır, çalışma taslağını sessizce değiştirmez. | Aday üzerinde yazarken aktif/çalan sürüm değişmez. |
| UI-04 | Değişiklik kabul/ret ve Accept all; eski öneride açık stale durumu ve güncel koddan yeniden üretim vardır. | Eski önerinin onayı engellenir; manuel metin korunur. |
| UI-05 | Kabul ile Uygula ayrı; kaydedilen/çalan/bekleyen kod görünür. | Kullanıcı kabulün sesi değiştirmediğini ve kuyruğun ne olduğunu görür. |
| UI-06 | Kaynaklar ve doğrulama durumu açılabilir; “dinledi” iddiası yalnız gerçek ses kanıtı varsa kullanılır. | Not-run ses kontrolü başarılı gösterilmez. |
| UI-07 | Temel akış klavyeyle erişilebilir; focus, etiketler, kontrast ve renk dışı diff işaretleri bulunur. | Klavye akışı ve tarayıcı erişilebilirlik kontrolleri. |
| UI-08 | Bağlantı ve yeniden açılışta chat/kod kurtarılır; ses otomatik başlamaz. | Reload sırasında kaydedilmiş proje geri gelir, ses durur. |

## Etkileşim kuralları

Generate, varsa taslak kayıt kuyruğunu flush eder. Aktif run sırasında yeni mesaj kaybolmaz; kullanıcı üretim bitince gönderir veya açık “İptal et ve gönder” eylemi kullanır. Enter gönderir, Shift+Enter yeni satır; IME kompozisyonu yanlışlıkla mesaj göndermez. Müzik Stop kontrolü editör odakta olsa da erişilebilir kalır.

İlk sürüm varsayılan diff görünümü inline; yan yana karşılaştırma editör yeteneği uygunsa ek görünüm olabilir, bitiş koşulu değildir. “Accept all” değişiklikleri kaydeder, müzik başlatmaz. Hatalı birleşim kaydedilebilir; Uygula neden kapalı olduğunu açıklar. Ret, öneriyi uygulanmış gibi chat hafızasına yazmaz.

Play dururken geçerli seçilen snapshot'ı başlatır. Çalarken yeni sürüm için Uygula kullanılır. Önizleme ana sesi durdurup aday sürümü başlatır; çıkışta kendi kendine ana müziğe dönmez. Önizleme sırasında bekleyen ana geçiş iptal edilir ve kullanıcıya gösterilir; ileride beklenmedik geçiş olmaz.

Kaydetme hatası görünür kalır; başarılıymış gibi işaretlenmez. Proje değiştirirken kaydedilmemiş metin ve aktif üretim durumu açıkça çözülür; mevcut ses ve bekleyen geçiş durdurulur. Başka sekme ses sahibiyse Play/Preview başlatılmaz; kullanıcıya diğer sekmede Stop gerektiği gösterilir. Sahip sekme kapansa bile burada otomatik ses başlamaz. Teknik loglar varsayılan ürün akışını doldurmaz; kısa hata ve ayrıntıyı aç seçeneği kullanılır.

## Kontrol senaryoları

İlk müzik üret; bası azalt; AI çalışırken elle düzenle; kısmi kabul yap; hatalı kodu düzelt; çalarken yeni sürümü kuyruğa al; kuyruğu Stop ile iptal et; preview yap; bağlantıyı kes/aç; projeyi kapat/aç. Her senaryoda kod kaybı, yanlış sürümün çalması ve sessiz onay olmaması aranır.

Vitest durum geçişleri; Playwright klavye, diff, transport ve reload. Son görsel kontrol gerçek tarayıcı screenshot ve interaksiyonlarla yapılır. Kullanıcının müzikal beğenisi UI otomasyonuyla test edilmiş sayılmaz.

### Canlı düzenleme — 14 Ekim 2026

Sohbette açıkça seçilen “Canlı düzenleme · 4 ölçü”, yalnız Play ile başlayan mevcut müzik üzerinde yeni yerel istekleri otomatik kontrol/kabul/uygulama akışına alır. Varsayılan kapalıdır; sayfa yenilemesinde kalıcı yetki oluşturmaz. Tempo uyuşmazlığı, eski öneri ve işlem hatası görünür mesajla manuel incelemeye bırakılır. Kabulün normal davranışı değişmez. Mevcut öneriler veya başka sekme istekleri modu açmakla kabul edilmez.
