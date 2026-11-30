# agent-runtime sözleşmesi

[Modül haritası](SPEC.md). Amaç: kullanıcının kendi aboneliğini, sınırları belirli müzik üretim işlerine bağlamak.

**9 Kasım 2026 motor kararı:** Kullanıcının ücretli ChatGPT/Codex üyeliği bittiği için varsayılan motor, kullanıcının kendi Claude aboneliğiyle giriş yapılmış resmi `claude` CLI'dir ([server/claude.ts](server/claude.ts), [rapor](docs/reports/2026-11-09-claude-engine.md)). Her tur araçsız (`--tools ""`), `--safe-mode`, boş MCP, `--json-schema` yapılandırılmış çıktılı bir `claude -p` sürecidir; thread = Claude oturumu (`--session-id`, sonra `--resume`). Yalnız `claude.ai` abonelik girişi kabul edilir; API anahtarı ortam değişkenleri CLI'ye aktarılmaz. Standard kompozisyon, inceleme ve kaynak araştırması `claude-opus-5-5` (`ELMALI_CLAUDE_MODEL`); Fast kompozisyon ve onarımı `tier: 'fast'` ile `claude-sonnet-5-5` (`ELMALI_CLAUDE_FAST_MODEL`). 25 Kasım kör dinleme testinde kullanıcı aynı istek için Opus'u Sonnet varsayılan ve Sonnet `high` eforuna tercih etti ([rapor](docs/reports/2026-11-25-faster-generation.md)); 25 Kasım'daki tek Sonnet varsayılanı kararı ([rapor](docs/reports/2026-11-25-sonnet-default.md)) böylece Fast ile sınırlandı; CLI farklı model bildirirse tur başarısız olur, sessiz fallback yok. Bütçe, onarım, alt görev ve iptal kuralları aşağıdaki gibi aynen geçerlidir. 13 Kasım token kararı: Fast kompozisyon/onarım ve tüm child turları `low` efor; onarım yalnız talimat gönderir; child'lar ve ana istem ham karar günlüğünü almaz ([rapor](docs/reports/2026-11-13-token-efficiency.md)). 25 Kasım hız kararı: sabit ürün bağlamı (talimat, temel skill, sample manifest) `instructions` olarak sağlayıcının önbelleklenebilir sistem istemine gider, istek verisi ayrı mesajdır; inceleme `issues` (engelleyici, onarım başlatır) ve `notes` (dinleme gerektiren gözlem, onarım başlatmaz) döndürür ([rapor](docs/reports/2026-11-25-faster-generation.md)). Aşağıdaki Codex ayrıntıları `ELMALI_PROVIDER=codex` yolu ve tarihsel kanıt içindir.

## Gereksinimler

| ID | Davranış | Kabul kanıtı |
|---|---|---|
| AGT-01 | Resmi kurulu app-server, stdio ve mevcut resmi giriş kullanılır. | Gerçek abonelik turu, streaming, resume ve model listesinden kullanılabilir seçim. |
| AGT-02 | Kimlik bilgisi client'a aktarılmaz; ücretli API'ye sessiz fallback yoktur. | Auth/limit hatası bağlantı durumudur, başka ödeme kanalı açılmaz. |
| AGT-03 | Üretim flush edilmiş taslak snapshot'ı, brief, ilgili kaynak ve kabul/ret durumunu alır. | Son manuel değişiklik ve reddedilmiş öneri bir sonraki istekte doğru temsil edilir. |
| AGT-04 | Aday çıktı kod ve açıklama olarak doğrulanır; aktif projeye doğrudan yazmaz. | Model araç veya düz metin yoluyla kabul edilmiş kodu değiştiremez. |
| AGT-05 | Proje başına tek aktif run; ilk sürümde uygulama genelinde tek foreground üretim. | Çift gönderim/iki sekme ikinci kontrolsüz tur açmaz. |
| AGT-06 | İptal parent ve bütün child işleri kapsar; eski olaylar aktif sonuç olmaz. | İptalden sonra gelen child sonucunda kod/öneri değişmez. |
| AGT-07 | Fast/Standard gerçek bütçe farkı uygular; doğrulama gereklilikleri aynıdır. | Sahte saat/yanıtlarla bütçe, onarım ve alt görev sınırları test edilir. |
| AGT-08 | İzin soruları ve kullanıcı soruları açık durumla UI'a iletilir; cevap yoksa işlem varsayılan onaylanmaz. Belirsiz beste niyeti bir tur kısa, teori gerektirmeyen seçenek/serbest yanıt sorularıyla netleştirilebilir. | Gecikmiş cevap, iptal ve bağlantı kopmasında izin uygulanmaz; cevap aynı taslak snapshot'ı ve kalan aktif bütçeyle sürdürür. |
| AGT-09 | Yeniden bağlantı olayları tekrar oynatır, model işini tekrar başlatmaz. | SSE kopup dönünce tek üretim ve tutarlı konuşma görünür. |

## Başlatma ve erişim

G01 kurulu CLI'nin şemasını, giriş tipini ve etkin ayarlarını doğrular. Runtime müzik çalışma alanını kullanır; genel repository değiştirme, terminalde keyfi komut ve ilgisiz global plugin/hook çalıştırma izni verilmez. Bu sınırlama yalnız prompt talimatıyla sağlanmış sayılmaz; kurulu runtime izin/araç yapılandırmasıyla test edilir. G01 bu kontrolü kanıtlayamazsa sınırsız izinle devam edilmez.

Uygulama Codex auth dosyasını parse edip token almaz. Giriş gerekiyorsa Codex'in resmi giriş akışı kullanıcıya açılır. App-server hata ve kullanım durumu hassas alanlardan temizlenir. Model adı hardcode edilmez; erişilebilir modellerden desteklenen ayarlar seçilir. Yerel ayarlar kimlik bilgilerini miras alma ile gereksiz araç/hook miras almayı aynı şey saymaz.

Varsayılan model seçiminde resmi etkin config'in model değeri katalogda doğrulanıp korunur; config model belirtmiyorsa katalog varsayılanı kullanılır. Yapılandırılmış model erişilebilir katalogda yoksa sessizce başka modele geçilmez. Çağıranın açık seçimi yine katalogla doğrulanır; uygulama eforu kendiliğinden değiştirmez.

## Önerilen ilk bütçeler

| Politika | Fast | Standard |
|---|---|---|
| İlk geçerli öneri hedefi | 30–60 s | 60–180 s |
| Yeni iş başlatma bütçesi | 60 s | 180 s |
| Alt görev | 0 | En fazla 2; araştırma ve bağımsız inceleme |
| Kod onarım denemesi | En fazla 1 | En fazla 2 |
| Ek web araştırması | Varsayılan yok; yerel retrieval | En fazla 2 arama ve 4 kaynak açma |

Bunlar uygulama başlangıç ayarlarıdır, model sağlayıcısının garanti ettiği limitler değildir. Bütçe denetimi backend'dedir. Kullanıcı girdisi bekleme süresi iş bütçesini duraklatır; performans raporu toplam duvar süresini ve kullanıcı bekleme süresini ayrı kaydeder. Başlangıç/sample yükleme toplam gecikmeye dahildir. Beklenmedik uzun servis yanıtında iptal istenir; kesin durdurma kanıtı G01/G04'te alınır.

Süre bitince yeni alt görev açılmaz. Önceden tamamlanıp kontrol edilmiş aday varsa bütçe nedeniyle durulduğu belirtilerek sunulabilir. Geçerli aday yoksa açıklanmış başarısızlık döner; çalışma kodu değişmez. Kullanıcının seçmediği Standard/Deep veya ücretli bağlantıya geçilmez.

## Orkestrasyon

Orkestratör brief ve görev sınırlarını belirler. Araştırmacı kaynaklı özellik önerir; besteci kod üretir; inceleyen istek/kod/ölçüm kanıtını kontrol eder. Her rol için her mesajda ayrı süreç açılmaz. Standard'ın basit edit isteği araştırmasız tamamlanabilir.

İlk seçenek kurulu Codex'in yönetilebilir native alt görevleri; gereken görünürlük/iptal kanıtlanamazsa backend'in sahip olduğu ayrı app-server thread'leri. G04 iki yoldan birini kanıtlayıp seçer. Bağımsız child görevleri aynı kabul edilmiş kodu yazmaz. Child raporları run/child ID ve kaynaklarıyla parent'a gelir; UI görev adı/durum/sonuç gösterir, gizli muhakeme vaat etmez.

Run durumları, hata biçimi ve olay şeması [contracts.md](docs/contracts.md) içinde. Ses doğrulaması tarayıcı runtime'ına yönlendirilir. Tarayıcı yoksa çıktı metin olarak kaydedilebilir ama ses kontrolü `not_run` kalır; yeniden bağlanınca otomatik çalma yapılmaz.

## Test

Unit/integration: JSON satır parçalanması, şema hatası, izin sorusu, cancel, child timeout, geç sonuç, çift gönderim, context yeniden kurma. Gerçek çağrılar yalnız sınırlı smoke/eval turlarında; çoğu regresyon sahte adapter ile. Planlanan komutlar ana SPEC'te; G01/G04 sonuçları `docs/validation.md` içinde kanıt olarak yazılır.
