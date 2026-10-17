# Küçük RAG, aktif müzikal niyet ve değerlendirme

17 Ekim 2026. Kaynak başlangıcı `0c95dbd`, devam dalı `codex/panel-resize`. Bu çalışma önceki perküsyon/canlı düzenleme işinin devamıdır; o commit zinciri korundu. Solo uygulama, yeni agent/Orca run yok. Push yapılmadı.

## Kullanıcı davranışı

Yeni isteklerde fresh/transform/develop/edit kapsamı çıkarılır. Açık fresh talebi geçmiş müzikal korumaları devreden çıkarır; aynı istekte yeniden belirtilen korunacaklar geçerlidir. Açık katman değiştirme talebi yalnız o role ilişkin geçmiş korumayı kaldırır. Birden çok rolü kapsayan korumada diğer roller korunur. Son açık tür ifadesi geçmiş tür etkilerinin yerini alır; aynı istekteki tür karışımı korunur. Orijinal mesajlar, kararlar ve taslak değiştirilmez. SupersededConstraints kaynak messageId ve gerekçeyle denetim verisi olarak kalır.

Sınırlı TR/EN sözcük/kalıp çözümleyicisidir; model tabanlı evrensel bir anlam sınıflandırıcısı değildir. Anlaşılamayan ifadeler edit varsayımıyla tam kullanıcı isteği içinde modele aktarılır. Açık güncel istek skill varsayımından önceliklidir. Çelişkili/karmaşık doğal dil için mevcut açıklama turu ve bağımsız değerlendirme önemini korur.

12 yeni özgün gelişim kartı: motif cevabı, perküsyon cevabı, cümlede nefes, sınır dolgusu, kick/bas boşluğu, aksan, melodi sonu, akor cevabı, oktav cevabı, çıkararak gelişim, gerilim/dönüş ve tür dönüşümü. Bunlar yeni motor API’si veya bağımsız çalıştırılacak kod tarifleri değildir. Kaynak bağlantılı beste önerileri, avoid koşulları ve mevcut runtime-verified recipe referanslarıdır. Önceki26 ses/recipe kanıtı değiştirilmedi. Kaynak araştırması bu egzersizleri evrensel kural olarak onaylamış sayılmaz; kartlar özgün CC0 tasarım önerileridir, insan dinlemesi pending.

İstek başına bellek içi SQLite FTS5 indeksi en fazla3 kart seçer. Kaynak karantinası, örneğin engine/sample sürümü ve runtime_verified durumu korunur. Açık korunmuş roller elenir; kategori çeşitliliği tercih edilir. En fazla3 toplam kod örneği bütçesi korunur. Yeni bir servis, dış embedding sağlayıcısı, API anahtarı, dependency veya kullanıcı DB migration’ı yok. Mevcut tür RAG’ı kalıcı SQLite üzerinde aynen devam eder; küçük gelişim eki ayrı geçici FTS indeksidir.

Yapılandırılmış `musicPlan`, önerilen ve henüz doğrulanmamış formdur. Hedefli editte form zorlanmaz; gelişim/yeni müzikte kullanıcıya tabi sekiz ölçülük motif/cevap/varyasyon/boşluk/dönüş önerilir. Kullanıcının açık farklı formu önceliklidir. Kod üreten model planı gerçek bounded loop süresine uyarlamalıdır. Sonuç yine sınırlı loop’tur; sonsuz evrim veya yeni sürgü motoru uygulanmış sayılmaz.

Standard’ın mevcut child incelemesine somut kod/istek/plan rubriği eklendi. Dönüşümün yalnız BPM veya yorum değişikliğiyle karşılandığı iddiaları incelenir. Somut ifade/rol ve minimal onarım istenir; öznel kalite puanı/dinleme uydurulmaz. Yanıt şeması ve Fast60s/0child/1repair, Standard180s/2child/2repair bütçeleri aynı. Fresh/transform/develop isteğine birebir aynı kod dönmesi backend’de VALIDATION_FAILED olur; yalnız farklı hash duyulur fark kanıtı değildir. Ayrı decider/model sağlayıcısı kurulmadı; sınırlı karar katmanı mevcut üretimin bağlamındadır.

## Dosya ve sahiplik

- `server/music-intent.ts`, `server/brief.ts`: kapsam ve aktif kısıtlar.
- `knowledge/development.json`, `server/development.ts`: schema, filtreli FTS ve öneri planı.
- `server/compose.ts`, `server/product-context.ts`: üretime bağlama, doğrulanmış paket hash’i, kaynak/örnek bütçeleri.
- `server/music-review.ts`, `server/runs.ts`: mevcut judge bağlamı; runtime yetkisi veya lifecycle değişmedi.
- `skills/strudel/SKILL.md`: gerçek desteklenen davranışa uygun model rehberi. Yeni harici skill kurulmadı.
- Test fixture/evaluation ve sözleşme/dokümanlar bu raporla aynı commit içindedir.

## RED ve düzeltmeler

`npm test -- server/brief.test.ts`: başlangıçta3 yeni test başarısız,7 eski test geçti. Eski koruma fresh sonrası kalıyor, katman değiştirme korumayı kaldırmıyor ve intent alanı yoktu. Uygulama sonrası10/10; ek birleşik koruma/tür testleri de geniş koşuda geçti.

`npm test -- server/product-context.test.ts`: yeni gelişim bağlamı testi başlangıçta development alanı olmadığı için başarısız,12 eski test geçti. Bu mevcut çağrı yüzeyine eksik yeni davranış assertion’ıdır; ortam/import hatası değildir. Entegrasyondan sonra geçti.

İlk tam unit koşusunda666/667 geçti: eski HTTP testi noktalı virgülle ayrılan iki aktif koruma cümlesini tek metin olarak bekliyordu. İki korumanın da gerçekten aktif kaldığını sınayan assertion güncellendi. İlk browser koşusunda19pass/1fail/7skip: daha önce eklenmiş ses paleti ile bilgi paneli aynı `.knowledge` CSS sınıfını kullandığından test seçicisi belirsizdi. Test yalnız başlığı “Müzik bilgisi kapsamı” olan paneli hedefleyecek şekilde düzeltildi; beklenti kaldırılmadı.

## Taze doğrulama sonuçları

| Komut | Sonuç |
| --- | --- |
| `npm test -- server/brief.test.ts server/music-intent.test.ts server/development.test.ts server/compose.test.ts server/product-context.test.ts server/orchestrator.test.ts` |110/110 |
| `ELMALI_TEST_PORT=4327 npm test -- --no-file-parallelism` |667/667,43 dosya,77.41s |
| `ELMALI_TEST_PORT=4326 ELMALI_UI_AUDIO=1 npm run test:e2e -- tests/clarification.spec.ts tests/quick-approval.spec.ts tests/live-editing.spec.ts tests/studio.spec.ts` |27/27,41.6s; fixture provider, gerçek Chromium ses kontrolleri |
| `npm run typecheck` / `npm run lint` / `npm run build` |PASS; mevcut büyük bundle uyarısı sürüyor |
| `git diff --check` |PASS |

[30 senaryo karşılaştırması](../evaluation/2026-10-17/intent-comparison.json):0c95dbd brief’i ve yeni brief aynı sentetik girdilerle çalıştırıldı. Korunacak rol kümelerinde eski14/30, yeni30/30; yeni intent sınıflaması30/30. Bu dar ve geliştirme sırasında kullanılan bir regresyon setidir; bağımsız holdout, gerçek model başarısı, tür doğruluğu veya müzikal kalite ölçümü değildir. Development testleri12 kartın24 TR/EN sorgusunu, kaynak/sürüm/korunan rol filtrelerini ve veri-talimat sınırını doğrular.

Yeniden üretim: `node scripts/evaluate-musical-context.ts`. Karşılaştırma için0c95dbd:server/brief.ts içeriğini bir geçici .ts dosyasına çıkarıp göreli store/shared importlarını çalışma ağacındaki mutlak karşılıklarına çevir; `node scripts/evaluate-musical-context.ts --baseline /tmp/elmali-brief-baseline.ts --baseline-sha 0c95dbd --output /tmp/intent-comparison.json`. Script provider, ağ, ses ve kullanıcı DB’si açmaz. Her iki tarafta aynı rol-normalizasyonu kullanılır. Ana kaynak aynı kalırken test biçimi/seçici düzeltmelerinden sonra geniş kontroller yeniden çalıştırıldı.

## Açık kabul

Gerçek Codex üretimi ve insan A/B dinlemesi çalıştırılmadı. Modelin her istekte önerilen formu kusursuz uyguladığı, daha güzel müzik ürettiği veya her farklı yazımın intent çözümleyicisinde tanındığı iddia edilmiyor. Teknik kontroller müzikal beğeniyi ölçmez. Sonraki adım açık çağrı bütçesiyle eski/yeni üretim karşılaştırması ve kullanıcının dinlemesidir. Safari AUDIO_TIMEOUT ve T15.3 bu işte çözülmüş/kapanmış değildir.

## Yerel teslim

`npm run dev` ile güncel uygulama başlatıldı;127.0.0.1:4310 `/api/health`200 `{ok:true}` doğrulandı. Bu oturumda sunucu PID22744, çalışır bırakıldı. Gerçek kullanıcı verisi test fixture’ı yapılmadı; uygulama normal veri diziniyle açıldı. Üretim/Play gönderilmedi.
