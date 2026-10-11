# Entegrasyon ve gerçek deney kanıtı

11 Ekim2026. Bu dosya son kabul raporu değil, güncel kanıt dizinidir. Ürün ilerlemesi [todo](../tasks/todo.md), Orca lifecycle/commit eşlemesi [orchestration](orchestration.md) içindedir.

| Kapı | Gerçek kanıt | Sınır |
|---|---|---|
| G01 | [Codex0.162.1](experiments/G01-codex-0.162.1.md): ChatGPT auth, streaming, resume, araç izolasyonu, native iptal; [T05](reports/T05-backend.md): gerçek ürün HTTP/SQLite önerisi. | Canlı kota/logout ve hook pozitif-kontrol duyarlılığı ölçülmedi; API fallback yok. |
| G02 | [Ses izolasyonu](experiments/G02-audio-isolation.md): opaque iframe + sonlandırılabilir eval Worker, gerçek örnek/sample, sonsuz döngüde UI/Stop, sahte mesaj ve ağ saldırıları. | OS heap kotası/containment ve Chromium dışı motorlar kanıtlanmadı. |
| G03 | [Ses saati](experiments/G03-audio-clock.md):120→128 BPM, gerçek ölçü sınırı, kaçırılan sınır, Stop ve efekt kuyrukları; T07 gerçek-clock acknowledgment düzeltmesi. | Son20ms ikinci Uygula düzeltmesi yeniden ölçülüyor; akustik cihaz gecikmesi ve dinleme beğenisi ölçülmedi. |
| G04 | [Alt thread lifecycle](experiments/G04-codex-threads.md): gerçek provider thread/turn IDs, iki child started/completed-interrupted, start-ack iptal yarışı düzeltildi. | Tam ürün Fast/Standard orkestrasyonu T13'te henüz entegre değil. |

Son root checkpoint:222/222 unit/integration test, production build geçti. Önceki tam browser sweep14/14; editör temeli ayrıca9/9. T14 ses worker'ı20 gerçek Chromium senaryosunu raporladı; root yeni ses birleşimini kaynak devrinden sonra yeniden çalıştıracak. Sayılar birbirine eklenerek toplam test iddiası yapılmaz.

T14 gerçek pre-safety ses penceresi: sessizlik peak/RMS0/0; normal sinüs0.072/0.032;16 square synth3.604/1.483. Sessizlik/clipping ayrı başarısız, final volume0 iken kaynak clipping'i gizlenmiyor. Eşik ve süreler [T14 raporunda](reports/T14-audio-health-preview.md). Ölçüm tek pencereye aittir, bütün parçanın estetik onayı değildir.

Bekleyen kabul işleri: kaynaklı üretimin ve gerçek child bütçelerinin ürüne bağlanması, tam chat/diff/transport UI, assignment doğrulaması, birleşmiş E01–E11, iki modda10 istek/edit çifti ve kullanıcı dinleme paketi. Bunlar henüz tamamlandı sayılmaz.

## 12:34–12:36 UTC entegrasyon hatası

UI checkpoint6571d85 sonrası `npm run test:e2e -- tests/bootstrap.spec.ts tests/editor.spec.ts tests/recovery.spec.ts tests/studio.spec.ts` yanlış launcher varsayılanını ortaya çıkardı: fixture yalnız `ELMALI_STUDIO_FIXTURE=1` ile seçildiği için normal suite gerçek resmi Codex sağlayıcısına bağlandı. Sonuç10 passed/7 failed,2.2 dakika; fixture beklenen kodu gerçek modelden beklemek doğru test değildir.

Geçici test SQLite'ından7 gerçek run başlangıcı gözlendi: yakalama anında2 completed,4 cancelled,1 running. Kullanıcının gerçek veri dizini kullanılmadı. Süreç normal suite sonunda teardown yaptı; koordinatörün SIGINT girişiminden önce PID çıkmıştı. Sonrasında test PID'leri ve4310 listener yoktu. Son run'ın native terminal bildirimi ayrıca yakalanmadı; maliyet/token miktarı ölçülmedi, başarılı smoke diye sayılmıyor. UI sahibi normal E2E'yi fixture'a zorunlu bağlayan regression/fix üzerinde; gerçek çağrılar ayrı pozitif opt-in ile kalacak.
