# project-state sözleşmesi

[Modül haritası](SPEC.md). Amaç: AI ve manuel düzenleme sırasında kullanıcı kodunu ve konuşmasını kaybetmemek.

## Gereksinimler

| ID | Davranış | Kabul kanıtı |
|---|---|---|
| PRJ-01 | Proje oluştur/seç; chat, çalışma kodu ve mod aynı projede kalır. | İki proje arasında geçişte kod/konuşma karışmaz. |
| PRJ-02 | Manuel taslak 400 ms sessizlik sonrası kaydedilir; her sunucu yazısı `draftVersion` artırır. | Reload ve eski sekme yazısında veri korunur; kayıt hatası görünür. |
| PRJ-03 | Üretim, kabul revizyonundan ayrıca gerçek taslağın kodunu, sürümünü ve hash'ini baz alır. | AI çalışırken elle değiştirilen satır eski öneriyle ezilmez. |
| PRJ-04 | Kabul/ret/all kararları ve revizyonlar transaction ile kaydedilir; tekrar edilen komut çoğalmaz. | Yanıt gelmeden bağlantı koptuğunda tek karar ve tek revizyon oluşur. |
| PRJ-05 | Kısmi veya tüm kabul kaydetmedir; çalıştırılamayan kod da korunur, kontrol durumu başarısız gösterilir. | Hatalı kısmi kabul kayıtlıdır ama Uygula kapalıdır; son çalan sürüm korunur. |
| PRJ-06 | Geçmiş revizyon yeni taslak olarak geri alınabilir; geçmiş silinmez. | Geri al → yeniden aç; eski ve yeni snapshot'lar erişilebilir. |
| PRJ-07 | Restart aktif üretimi `interrupted` yapar; üretim veya ses kendiliğinden başlamaz. | İş ortasında backend'i kapatıp aç; yeni model çağrısı yoktur. |

## Kaynak ve sahiplik

SQLite uygulama durumunun tek kaynağıdır. Kaynak kod dosyası aynı anda ikinci otorite olmaz; dışarı alınan `.strudel` metni SQLite revizyonundan üretilen çıktıdır. Kullanıcı elle dosya düzenleyerek veritabanını örtük değiştirmez. Uygulama ilk sürümde harici dosya izleyicisi içermez.

Revision değişmezdir. WorkingDraft kullanıcı tarafından düzenlenebilir. Proposal, baz kod ve aday kodu saklar; modeli ham diff satır numarası üretmeye zorlamayız. Diff güncel metinlerden hesaplanır. Her kabulde çalışma kodu ve yeni revizyon aynı transaction içinde güncellenir. Henüz karar verilmeyen değişiklikler yeniden hesaplanır.

Kontrol kayıtları `(codeHash, engineVersion, sampleManifestVersion)` ile eşleşir. Metin, engine veya sample envanteri değiştiğinde eski başarılı kontrol yeni kod için kullanılmaz. Kaydetme izni ile çalma izni ayrıdır.

## Eşzamanlılık ve hata davranışı

Başlangıç önerisi: proje başına bir aktif run ve bir aktif proposal. Bekleyen proposal varken yeni üretim için eski öneri açıkça kapatılır; otomatik kabul edilmez. Eski öneri geçmişte kalır. Aynı projede iki sekme yazısı optimistic version kontrolüyle korunur; eski yazıya 409 + güncel sürüm bilgisi döner.

Taslak kaydı sürerken Generate/Uygula tıklanırsa önce flush sonucu beklenir. Kaydetme başarısızsa işlem başlamaz; yerel görünür metin silinmez ve yeniden dene sunulur. Kapanma anında tarayıcı isteğinin mutlaka biteceğine güvenilmez; kullanıcı kaydedilmemiş durumunu görür. Kayıt kuyruğu sıralıdır, eski autosave yeniyi geçemez.

## Teknik kapsama

Tablolar ve API işlemleri [contracts.md](docs/contracts.md) içinde. Saklama erişimleri `server/store.ts` sınırında; UI doğrudan SQLite veya provider transcript dosyası okumaz. Migrasyonlar sürümlenir, mevcut veri için yeniden oluştur/sil yaklaşımı kullanılmaz; değişim öncesi tutarlı yedek ve geri dönüş testi gerekir.

Doğrulama: transaction, idempotency, version conflict ve recovery için Vitest entegrasyon testleri; manuel edit/reload/iki sekme için Playwright. Uygulama komutları ana SPEC'te; bu görevler sırasında ilgili hedef test seçilir.
