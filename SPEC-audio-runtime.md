# audio-runtime sözleşmesi

[Modül haritası](SPEC.md). Amaç: kodu kontrollü çalmak, güncellemek ve ölçmek; kullanıcı verisine erişim vermemek.

## Gereksinimler

| ID | Davranış | Kabul kanıtı |
|---|---|---|
| AUD-01 | Kullanıcı hareketiyle Play; Stop bütün aktif sesi ve bekleyen uygulamayı durdurur. | Autoplay engeli, tekrar Play/Stop ve bekleyen geçiş senaryoları. |
| AUD-02 | Kabul ses üzerinde yan etki yapmaz. Uygula doğrulanmış snapshot'ı çalan sürümün sonraki ölçüsüne kuyruklar. | Ölçü ortasında kabul/Uygula; yalnız hedef sınırda değişiklik. |
| AUD-03 | Yeni Uygula bekleyen snapshot'ı değiştirir; sıradan metin düzenleme değiştirmez. | A'yı kuyrukla, B yaz, C'yi uygula; yalnız C devreye girer. |
| AUD-04 | Yeni kodun yüklenmesi/derlenmesi başarısızsa çalışan sürüm korunur. | Eksik sample veya bozuk kodla mevcut sesin kontrol edilebilir kalması. |
| AUD-05 | Kontrol aşamaları ayrı görünür: syntax, runtime, sample, audio-health. | Henüz ses ölçülmemiş kodda audio-health başarılı gösterilmez. |
| AUD-06 | Preview ana sesi durdurur, kabul edilmiş kodu değiştirmez; çıkışta otomatik devam etmez. | İki sürüm aynı anda duyulmaz; kullanıcı ana sürümü tekrar başlatabilir. |
| AUD-07 | Çalıştırılan kod proje API'sine, uygulama kimliğine veya serbest ağa erişemez. | İzolasyon ve kaynak izin listesi saldırı testleri. |
| AUD-08 | Uzun/sonsuz kod UI'ı ve kurtarma kontrolünü kullanılamaz yapmaz. | G02 deneyinin başarılı kanıtı; yalnız iframe varlığı kanıt değildir. |
| AUD-09 | Aynı uygulamada tek sekme ses sahibidir; başka sekme kendi kendine çalmaya başlayamaz. | İki sekme Play/Preview; sahip kapanınca ancak yeni açık Play ile geçiş. |

## Zaman ve transport

İlk desteklenen transport 4/4, bir cycle bir ölçü; aranjman yaklaşık 30–90 saniye sonra tekrar eder. Varsayılan hedef 60 saniyedir, istemde süre varsa brief'e alınır. Desteklenmeyen ölçü/dinamik transport açıkça belirtilir; sessizce başka davranışa çevrilmez.

Tempo için tek otorite çalıştırılan snapshot'ın normalize edilmiş transport bilgisidir. Üretim çıktısı tempo/metre brief'i ve kodun gerçek temposu için kontrol edilir. Kod içindeki tempo tanımı ile UI bağımsız değişebilir iki gerçek sayılmaz. UI ilk sürümde gerçek çalan BPM'i gösterir; tempo değişikliği chat/kod üzerinden öneriye girer. G03, Strudel tempo komutları için bu eşleşmenin nasıl çıkarılacağını kanıtlar; regex ile keyfi JavaScript tempo çıkarımı yapılmaz.

Uygula için yeni kodun hazırlığı önce tamamlanır. Geçiş çalan sürümün clock'una göre seçilir; yeni tempo sınırda devreye girer. UI timer'ı ses planlayıcısı olmaz. Hedef sınır kaçırılmışsa yarım ölçüde uygulama yapılmaz; sıradaki sınır ve bekleme durumu gösterilir. Efekt kuyrukları ve çift scheduler oluşmaması gerçek sesle kontrol edilir.

## Doğrulama ve ses durumu

Kod taslak olarak her durumda korunabilir. Play/Uygula/Preview için güncel hash'e ait zorunlu syntax/runtime ve gereken sample kontrolleri geçmeli. Ses sağlık ölçümü henüz yoksa `not_run`/`waiting_audio`; sessizce `passed` yapılmaz. Kontroller sonucu kodun estetik açıdan iyi olduğu iddia edilmez.

Ses ölçümü gerçek motor çıkışındaki son güvenlik kazancından önce alınır; limiter ölçümü gizlememeli. Başlangıç eşikleri test örnekleriyle kalibre edilir ve rapora yazılır. Sessizlik, peak ve clipping riskini gösterir; tür/makam uygunluğu ayrı değerlendirmedir. Ses dosyası dışa aktarma bu modülün ilk sürüm çıktısı değildir.

## İzolasyon deneyi ve API

Runtime dar, tipli mesajlarla kontrol edilir; proje/provider kimlikleri yalnız korelasyon ID'si olarak gerekirse iletilir, oturum sırrı verilmez. Sample kaynakları sürümlü izin listesiyle ve uygulama kimliği gerektirmeyen salt-okunur asset yüzeyiyle sağlanır.

G02, Strudel'in CPU çalıştırma ve ses kısmını güvenli biçimde ayırmayı dener. Gerekirse worker veya ayrı denetlenen runtime süreci kullanılır; uygulanabilir yöntem kanıtlandıktan sonra sınır sabitlenir. UI ile aynı kilitlenebilir bağlam, test başarısızsa kabul edilmez. Karar görevleri ve fallback sınırı [contracts.md](docs/contracts.md) içinde.

Doğrulama: pattern/tempo için hedef testler; gerçek Chromium ve gerçek sample ile playback, clock, Stop, preview ve kötü kod senaryoları. Offline render API'si çalıştırılarak doğrulanmadan var sayılmaz.

## Açık canlı düzenleme seçeneği — 14 Ekim 2026

Kullanıcı Play sonrasında bu sekmede “Canlı düzenleme · 4 ölçü” seçeneğini açabilir. Yalnız açılıştan sonraki, bu sekmeden gönderilmiş ve başarılı sonuçlanmış istekler kapsanır. Tam aday tekrar hazırlanır; stale/manuel edit, belirsiz karar veya tempo uyuşmazlığında otomatik kabul yapılmaz. Kabul ve ses uygulama ayrı işlemler kalır; bu mod ikisini kullanıcı seçimiyle ardışık yürütür. Mod kapalıyken AUD-02 aynen korunur.

Aynı BPM'de `scheduleApply(transitionBars: 4)` eski ölçü sınırında başlayan, dört ölçülük tamamlayıcı doğrusal kaynak kazancı geçişidir. Tek clock eski ve yeni event'leri planlar; eski efekt kuyrukları doğal sönümlenir. Tamamlanma bildirimi rampanın sonunda gelir; geçiş sırasında yeni uygulama reddedilir ve mevcut geçiş korunur. Stop bütün kaynakları ve geçişi iptal eder. Stop, proje değişimi, preview veya reload canlı modu kapatır. Dinamik tempo rampası ve enstrüman kimliğine göre sırayla yeniden orkestrasyon bu ilk crossfade diliminin dışında, açık geliştirmedir. Teknik kesintisizlik insan dinlemesi/beğenisi anlamına gelmez.
