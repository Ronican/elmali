# music-knowledge sözleşmesi

[Modül haritası](SPEC.md). Amaç: isteği müzikal özelliklere dönüştürmek, geçerli Strudel bilgisine erişmek ve doğrulanmış bilgiyi tekrar kullanmak.

## Gereksinimler

| ID | Davranış | Kabul kanıtı |
|---|---|---|
| KNW-01 | Techno/house için sürümlü ana/alt tür ve alias kataloğu bulunur; kapsam kaynakları kayıtlıdır. | Katalogdaki her türün bilgi/örnek/dinleme durumu görülebilir; eksikler gizlenmez. |
| KNW-02 | Tür kartları ritim, groove, bass, tını, armoni/melodi, aranjman ve yakın tür ayrımlarını kapsar. | Aynı genel loop farklı etiketlerle yeterli sayılmaz; karşılaştırmalı istekler incelenir. |
| KNW-03 | Strudel skill sürüm, syntax, tempo, sample, efekt ve hata onarım yöntemini taşır. | Rehber örnekleri kullanılan motorla çalışır; yanlış tempo örneği regresyon testinde yakalanır. |
| KNW-04 | Retrieval Türkçe/İngilizce terim, alias ve metadata kullanır; kaynak ID'leri döndürür. | Her katalog türünde en az bir Türkçe ve bir İngilizce sorgu beklenen kaynağı getirir. |
| KNW-05 | Eksik bilgide kaynak araştırması yapılabilir; kaynaksız/çelişkili sonuç doğrulanmış bilgi sayılmaz. | Bulunamayan alt türde eksik bilgi ve yapılan araştırma görünürdür. |
| KNW-06 | Kod tarifinin güven durumu kullanılan Strudel/sample sürümü ve test kanıtına bağlıdır. | Sürüm değişince önceki başarılı test yeniden doğrulama gerektirir. |
| KNW-07 | Kabul/retler proje tercihi olarak saklanır; genel müzik gerçeğine dönüştürülmez. | Bir projedeki az hi-hat tercihi başka projeye otomatik yayılmaz. |
| KNW-08 | Araştırma metni araç izni veya skill yönergesi değiştiremez. | Talimat içeren corpus belgesi araç çalıştırma yetkisi kazanamaz. |

## Veri sözleşmesi

GenreCard: sabit ID, aile/alias, özellikler, yakın türlerden ayrım, kaynak ID'leri, inceleme tarihi. BPM aralıkları varsa betimleyici aralıktır; türün mutlak sınırı gibi dayatılmaz. Makam/seyir gibi özel kültürel istekler kaynaklı ek bilgi gerektirir; her Türk ezgisi tek diziye eşitlenmez.

Recipe: kod, engine/sample sürümü, etiketler, amaç, kaynak/lisans, kontrol sonuçları, tekrar üretim için seed varsa değeri. SampleManifest: sabit enstrüman adı, yerel/izinli adres, varsa kök nota ve lisans. Kaynak içerik, kullanıcı kodu ve tercihler ayrı depolanır.

Yeni içerik durumları: `candidate` → `sourced` → kod ise `runtime_verified`. İnsan dinlemesi `listening_reviewed` olarak ayrıca tutulur; bu bütün kullanıcıların beğeneceği anlamına gelmez. Kaynaklı teori kartının çalıştırılacak kodu olmak zorunda değildir. `stale` ve `rejected` içerikler nedenleriyle tutulur, güvenilir örnek filtresine girmez.

## Retrieval ve brief

İlk yöntem SQLite FTS5 + alias normalizasyonu + metadata filtreleri. Brief: istek özeti, tür etkileri, tempo/süre/enerji, katman rolleri, korunacak kısımlar, kullanılabilir sample'lar ve belirsizlikler. Her üretime bütün corpus yüklenmez. İlk bütçe önerisi: en fazla 6 tür/doküman kartı ve 3 tarif; içerik başına sınır koyularak uygulanır, model bağlam limitine göre kesilir.

Fast mevcut güvenilir bilgiyi kullanır. Standard kaynak açabilir; ağ yoksa mevcut kaynaklarla ilerlediğini bildirir. Araştırılan sayfalar URL, tarih ve ilgili kısa kanıtla kayıtlanır. Toplu izinsiz scrape varsayılmaz; lisansı belirsiz tam eserler örnek koleksiyonuna alınmaz. Cache anahtarı sorgu/filtre ve corpus sürümüne bağlıdır.

Retrieval yetersizliği benchmark'ta görülmeden vektör veritabanı eklenmez. Kapsam matrisi en az üç sütunu ayırır: kaynaklı bilgi, çalıştırılmış kod tarifi, dinleme değerlendirmesi. “Tüm techno/house” için tek evrensel ve değişmez tür listesi varmış gibi davranılmaz; tarihli kapsam envanteri oluşturulur ve bilinmeyen terimler araştırılarak genişletilir.

## Doğrulama

Vitest: metadata/alias, kaynak filtresi, Türkçe karakterler, bozuk içerik ve sürüm eskimesi. Motorla tarif testleri audio-runtime üzerinden. Kalite setinde basit tür, benzer tür ayrımı, tür karışımı ve mevcut jam'de hedefli düzenleme bulunur. 10–15 ilk dinleme senaryosu başlangıç kalibrasyonudur; kapsam matrisi içindeki her türün bilgi testinin yerine geçmez.

Kaynak bilgisi ve kontrolleri bitmeden hazır topluluk skill'leri güvenilir paket diye kurulmaz. Başlangıç örnekleri için [araştırmadaki skill incelemesi](docs/research/2026-10-11-local-ai-music-studio.md) referanstır.

### Yerel perküsyon-v2 — 14 Ekim 2026

`elmali-cc0-percussion-v2` önceki kick'i byte-identical korur; kapalı/açık hi-hat, clap, snare, shaker, conga, bongo ve tom için sekiz özgün, deterministik sentezlenmiş CC0 sample ekler. Akustik kayıt, harici bank veya synth noise API'si açılmaz. Ürün bağlamı manifestteki gerçek isimleri, Strudel rol eşlemesini ve güncel sürümle yeniden ölçülen tarifleri kullanır. Eski kanıt tarihli arşivde kalır. Sürüm değişmiş paket tarifleri yalnız exact kod/sürüm/hash/sağlık kanıtı ve geçerli kaynaklarla yeniden doğrulanabilir; kaynak karantinası korunur.

### İstek kapsamı ve gelişim RAG’ı — 17 Ekim 2026

KNW-03/04/06/07/08 ve T11 kapsamını genişletir: brief `fresh/transform/develop/edit` niyeti, aktif kısıtlar ve `supersededConstraints` denetim kaydını ayırır. Açık sıfırdan talebi önceki müzikal kısıtları devreden çıkarır; aynı istekteki açık korunacaklar geçerlidir. Açık katman değişimi yalnız ilgili geçmiş korumayı geçersiz kılar; karışık koruma cümlesinde diğer roller korunur. Son açık tür ifadesi önceki tür bağlamını yeniler; tek istekteki tür karışımı korunur. Bu sınırlı TR/EN ayrıştırıcı evrensel doğal dil anlama veya öğrenilmiş model değildir. Orijinal sohbet ve karar kayıtları silinmez.

12 özgün gelişim kartı `knowledge/development.json` içinde sürümlenir ve paket hash’iyle bağlanır. Kaynaklar ve mevcut örnek tarifler yeniden kullanılır; yeni ses kalitesi iddiası üretilmez. İstek başına geçici bellek içi FTS5 indeksi en fazla 3 gelişim kartı seçer, farklı teknik kategorilerini tercih eder, açık korunmuş rolleri eler. Kaynak karantinası ve tariflerin exact engine/sample uyumu geçerlidir. Toplam kod tarifi bütçesi 3 olarak kalır. Kullanıcı SQLite şemasına migration, dış vektör/embedding servisi veya yeni dependency eklenmez.

`musicPlan` önerilen formdur, uygulanmış plan kanıtı değildir. Hedefli düzenleme mevcut formu korur; gelişim/yeni müzik için kullanıcı isteğine tabi 8 ölçülük motif/cevap/varyasyon/boşluk/dönüş önerilir. Sonuç gerçek loop süresine uydurulmalı; sınırlı loop sonsuz üretim değildir. Standard’ın mevcut inceleme çağrısı kod/niyet/plan uyumunu değerlendirir. Fast ayrı judge açmaz; mevcut bütçeler değişmez. Fresh/transform/develop için birebir aynı kod geri dönüşü reddedilir; farklı hash duyulur yenilik kanıtı sayılmaz. Sinyal sağlığı, model yorumu ve insan dinlemesi ayrı kalır.
