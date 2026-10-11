# Yerel AI müzik stüdyosu — araştırma ve karar notları

Tarih: 11 Ekim 2026. Durum: araştırma tamamlandı; kullanıcı yanıtlarıyla ilk sürüm kapsamı aşağıda güncellendi. Güncel uygulama planı [tasks/plan.md](../../tasks/plan.md), görev durumları [tasks/todo.md](../../tasks/todo.md) dosyasında. Aşağıdaki fazlar araştırma aşamasının taslağı olarak korunuyor. Uygulama kodu yazılmadı, paket veya skill kurulmadı.

## Kullanıcının netleştirdiği hedef

- İlk kullanım yalnızca kişisel ve yerel olacak.
- İlk sürüm yalnız Codex ve mevcut ChatGPT aboneliğini kullanacak. Claude daha sonra seçilebilir alternatif motor olacak; aynı görevde iki sağlayıcılı orkestrasyon istenmiyor. Arayüz/dosyalar yerel; model çıkarımı servis sağlayıcıda gerçekleşebilir.
- İlk çıktı iyi duyulan, düzenlenebilir 30–90 saniyelik loop/jam.
- Chat, gerektiğinde araştırma yapan alt agent'lar, kaynaklı müzik bilgisi/RAG, Strudel kod üretimi, elle düzenleme, diff kabul/ret/accept-all, play/stop ve konuşma devamlılığı isteniyor.

Temel ürün önerisi: yerel bir müzik kodlama çalışma alanı. İlk başarı ölçütü, kullanıcının Türkçe isteğinden dinlenebilir bir jam üretmek ve sonraki istekte kabul edilmiş müzikal özellikleri koruyarak güvenilir düzenleme yapmak.

### Kesinleşen ürün kararları

| Alan | Kullanıcı kararı |
|---|---|
| Motor | İlk sürümde yalnız Codex; Claude sonraki sürümlerde seçilebilir alternatif. Alt agent'lar da ilk sürümde Codex kullanır. |
| Müzik kapsamı | Techno ve house'un ana/alt türlerinde geniş bilgi; tek acid-house veya Türk ezgisi örneğiyle sınırlı değil. |
| Üretim modları | Fast: hedef 30–60 saniye. Standard: hedef 1–3 dakika. Deep kapsam dışı. |
| Çalan müziği güncelleme | Kabul kodu kaydeder; kullanıcı ayrıca Uygula dediğinde sonraki ölçüde çalan sürüme geçilir. |
| İlk sürüm çıktısı | Uygulamada dinleme ve yerel kod/proje kaydı. WAV/MIDI export ilk sürüme dahil değil. |

Mod süreleri ilk doğrulanmış kod önerisine kadar hedef gecikmelerdir; üretilen jam'in 30–90 saniyelik süresinden ayrıdır. Bu süreler ölçülmüş performans veya kesin üst sınır değildir.

## 1. Teknik uygulanabilirlik ve bağlantılar

Yerel ortamda `codex-cli 0.162.1`, `Claude Code 2.1.296` ve Node 22.23.1 bulundu. Sürüm ve help çıktıları okundu; giriş durumu, hesap yetkileri, model çağrısı ve faturalandırma denenmedi. Çalışma klasöründe mevcut uygulama kaynakları yok.

### Codex

Önerilen bağlantı `codex app-server` ve backend üzerinden stdio JSON-RPC. Konuşma başlatma/devam ettirme, streaming olayları, turn iptali ve araç onayları belgelenmiş. Yerel CLI, ChatGPT veya API girişi destekliyor. Uygulama kendi proje kimliğini provider thread kimliğine bağlamalı. Doğrudan tarayıcıdan Codex portuna bağlanmak yerine backend köprüsü öneriyorum; WebSocket taşıması güncel dokümanda deneysel. Kurulu CLI'nin ürettiği protokol şemasıyla sürüm uyumu doğrulanmalı. [App Server](https://developers.openai.com/codex/app-server/), [Authentication](https://developers.openai.com/codex/auth/).

### Claude Code — sonraki sürüm için araştırma

Bu bölüm referans olarak korunuyor. İlk sürümün kurulum, bağlantı, test veya arayüz kapsamına Claude eklenmeyecek.

7 Ekim 2026 tarihli resmi destek güncellemesi, Agent SDK, `claude -p` ve üçüncü taraf uygulamaların abonelik limitlerini kullanabildiğini söylüyor. Bu, ek API anahtarını kişisel prototipin zorunlu başlangıç koşulu yapmamamızı destekliyor. [Güncel abonelik açıklaması](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan).

Claude kapsam içine alındığında aday: yerel, değiştirilmemiş resmi Claude Code'u kullanan TypeScript Agent SDK adaptörü. O aşamada kurulu binary ve abonelikle çalışma doğrulanmalı; gerekirse belgelenmiş `claude -p --output-format stream-json` yüzeyi değerlendirilebilir. SDK araç onayları, oturum ve iptal işlerini kolaylaştırır. Normal `-p` ile `--bare` aynı değildir: bare modu abonelik OAuth/keychain girişini kullanmaz. Global plugin, hook ve MCP'lerin otomatik yüklenmesini de kontrol etmek gerekir. [Headless](https://code.claude.com/docs/en/headless), [SDK](https://code.claude.com/docs/en/agent-sdk/overview).

Uygulama Claude OAuth tokenlarını okuyup kopyalamamalı; giriş Claude Code'un kendi akışında kalmalı. Resmi koşullar, son kullanıcının değiştirilmemiş Claude Code binary'sine kendi aboneliğiyle giriş yapmasını ayrı ele alıyor. Başkalarına ürün sunma ve kendi uygulamasında Claude.ai login/token aracılığı yapma aynı şey değil. Dağıtım hedefi değişirse koşullar tekrar incelenmeli. [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).

Her iki bağlantı için de abonelik sınırsız kullanım anlamına gelmez. Model seçimi, erişilebilir modellerden yapılmalı; limit hataları kullanıcıya gösterilmeli, sessizce ücretli API'ye geçilmemeli.

## 2. Önerilen stack ve alternatifler

| Katman | İlk tercih | Gerekçe / alternatif |
|---|---|---|
| Web UI | React + TypeScript + Vite | Tarayıcı ağırlıklı yerel uygulama; SSR ihtiyacı yok. Next.js mümkün, bu kapsamda ek faydası sınırlı. |
| Editör ve diff | CodeMirror 6 + `@codemirror/merge` | Strudel ekosistemiyle uyumlu; inline/split merge temeli mevcut. Monaco, VS Code benzeri editör öncelik olursa alternatif. |
| Ses | Sürümü sabitlenmiş Strudel paketleri | Hazır pattern/synth/sample motoru. Özel UI için `@strudel/web`; transpiler/REPL modüllerinin tam birleşimi deneyde seçilmeli. |
| Yerel servis | Node.js + TypeScript + Fastify | CLI süreçleri, provider adaptörleri, proje API'si ve event akışı aynı dilde. Fastify zorunlu değil; az sayıda endpoint için doğal Node API'si de mümkün. |
| Kalıcı veri | SQLite + yerel dosyalar | Projeler, konuşmalar, revizyonlar ve iş durumları SQLite; kod/sample dosyaları disk üzerinde. İlk retrieval FTS5 + metadata filtreleri. |

Frontend–backend arasında HTTP komutları + SSE olay akışı yeterli başlangıç adayı. Çift yönlü tek kanal gerekirse WebSocket seçilebilir. Codex'in stdio/protokolü tarayıcıya aynen sızdırılmamalı; backend küçük uygulama olayları üretmeli. Codex bağlantısını ayrı modülde tutmak gelecekte Claude eklemeye yeterli hazırlıktır; ilk sürüm için genel provider framework'ü veya çalışmayan Claude seçeneği gerekmiyor.

Kaynaklar: [Strudel özel UI rehberi](https://strudel.cc/technical-manual/project-start/), [CodeMirror merge upstream](https://github.com/codemirror/merge), [Vite](https://vite.dev/guide/), [Fastify](https://fastify.dev/docs/latest/), [SQLite FTS5](https://sqlite.org/fts5.html). CodeMirror merge GitHub deposu güncel upstream'e taşındığını belirtiyor; arşiv etiketi tek başına paketin bırakıldığı anlamına gelmiyor.

İlk sürümde Electron/Tauri, sunuculu vector DB, Redis, Docker zorunluluğu veya ayrı Python servisi önermiyorum. Ses analizinin ihtiyacı kanıtlanırsa Python/MIR araçları ayrıca değerlendirilebilir. Bunlar nihai dışlamalar değil, mevcut kapsamın gerektirmediği katmanlar.

## 3. Benzer projeler: neyi gerçekten çözüyorlar?

| Proje | Doğrulanan yaklaşım | Bizim için çıkarım / sınır |
|---|---|---|
| [StrudAI](https://github.com/strudai/strudai) | React/TS/Vite, Strudel editörü, chat, docs/sample/example search, console ve FFT araçları. | Ürüne en yakın örnek. API çağrıları tarayıcıda; yerel abonelik köprüsü değil. [Edit aracı](https://github.com/strudai/strudai/blob/main/src/agent/tools.ts) kodu doğrudan değiştiriyor; kullanıcı review akışını ayrıca kurmalıyız. AGPL-3.0. |
| [Claude Code Web](https://github.com/fafawlf/claude-code-web) | Fastify/React, yerel Agent SDK, streaming, approve/reject diff kartları, oturum geçmişi ve event replay. | Provider köprüsü için referans. Codex desteği deneysel; kart biçimli diff, düzenlenebilir müzik editörünün tamamı değil. MIT. |
| [MCP Music Studio](https://github.com/linxule/mcp-music-studio) | MCP Apps içinde Strudel editor/player; session okuma/güncelleme, doküman/armoni araçları, ölçü/cümle sınırında değişiklik. | İnsan–AI ortak müzik düzenleme ve transport için güçlü referans. Kendi localhost chat/diff ürünümüzün yerine geçmez. AGPL-3.0-or-later. |
| [DJ Claude](https://github.com/p-poss/dj-claude) | Claude plugin + MCP; ortak layer state, farklı agent client'ları, snapshot ve audio backend. | Drums/bass/melody sahipliği örnek alınabilir. [mix_analysis](https://github.com/p-poss/dj-claude/blob/main/cli/src/mcp/server.ts) gerçek ses yerine regex ile kod özelliklerini çıkarıyor; conduct üretimi ardışık. Tam RAG/audio critic hazır değil. AGPL-3.0. |
| [codex-web](https://github.com/windoze/codex-web) | Rust/Axum, SQLite event log, Codex/Claude CLI JSON akışları ve resume. | Kopma sonrası event replay ve kalıcılık fikri faydalı. Müzik katmanı yok; yeniden kullanılacak kodun lisansı ayrıca doğrulanmalı. |

İncelenen örneklerin hiçbiri bütün isteği birlikte, çalıştırılarak doğrulanmış biçimde karşılamıyor. Küçük özel uygulama içinde Strudel motoru ve provider SDK/protokollerini kullanmak, büyük bir fork'un alakasız davranışlarını taşımaktan daha uygun görünüyor. Bu, kaynak incelemesine dayalı mimari öneridir; benchmark sonucu değildir.

## 4. Kullanıcı deneyimi ve veri bütünlüğü

Ekran önerisi: solda chat, Fast/Standard seçimi ve kısa agent görev durumları; sağda düzenlenebilir kod/diff; üstte Play, Stop, Uygula, tempo, ses seviyesi ve mevcut revizyon. Agent iç düşüncelerini göstermek yerine yapılan iş, kullanılan kaynak ve doğrulama sonucu gösterilmeli.

1. Kullanıcı isteği kısa bir müzik brief'ine dönüşür. Belirsizlik sonucu değiştirecekse tek net soru sorulur; küçük düzenlemelerde yeniden tür görüşmesi açılmaz.
2. Agent bir öneri üretir. Öneri mevcut kodu veya çalan sesi kendiliğinden değiştirmez.
3. Kullanıcı öneriyi düzenler, değişiklik bazında kabul/ret veya Accept all uygular. Kabul yeni revizyonu kaydeder. Kabul öncesi ayrı Preview öneriliyor; ana çalan sürümü değiştirmemeli.
4. Kabul edilmiş sürüm, elle çalışılan metin, AI önerisi ve çalan snapshot ayrı tutulur. Çalarken Uygula'ya basıldığında seçilen doğrulanmış snapshot sonraki ölçüde devreye girer. Dururken Play seçilen geçerli sürümü başlatır.
5. Sonraki chat isteği güncel kodu, kabul/ret olaylarını ve proje tercihlerini alır; eski AI yanıtını gerçekleşmiş değişiklik sanmaz.

Her öneri `baseRevision` taşımalı. AI üretirken kullanıcı kodu değiştirirse eski öneri otomatik uygulanmamalı: uyuşmazlık gösterilir veya güncel bazdan yeniden üretilir. Kısmi kabulden çıkan bütün belge yeniden kontrol edilmeli; iki ayrı doğru değişiklik birlikte kabul edildiğinde geçerli kod oluşacağı varsayılmamalı.

Play/Stop ses motorunu; Cancel generation agent işini yönetir. Bunlar farklı kontrollerdir. Hatalı yeni kod son çalışan sürümü kaybettirmemeli. Rastgelelik varsa A/B karşılaştırması aynı seed ve aynı zaman aralığıyla yapılmalı; aksi halde kullanıcı kod değişikliğini rastgele varyasyonla karıştırabilir.

Uygula, tıklama anındaki revizyonu kuyruğa almalı; sonraki elle düzenleme bu snapshot'ı değiştirmemeli. Stop bekleyen geçişi de iptal etmeli. UI kayıtlı, çalan ve uygulanmayı bekleyen sürümleri anlaşılır göstermeli. Ölçü sınırındaki geçişte tempo/cycle eşlemesi ve efekt kuyruklarının davranışı ayrıca doğrulanmalı; kodun yeniden başlamasını kesintisiz geçiş diye sunmamalıyız.

## 5. Orkestrasyon ve hafıza

Önerilen akış:

```mermaid
flowchart LR
    A[Türkçe istek + güncel proje] --> B[Orkestratör / müzik briefi]
    B --> C[Gerektiğinde kaynak ve corpus araştırması]
    C --> D[Strudel besteci]
    B --> D
    D --> E[Kod ve ses kontrolleri]
    E --> F[Diff + önizleme]
    F --> G[Kullanıcı kabul / ret]
    G --> H[Revizyon + proje hafızası]
    H --> A
```

Roller: orkestratör, araştırmacı, besteci ve değerlendirici. Her rolün her mesajda ayrı model süreci olması gerekmiyor. İlk üretim/derin stil araştırması daha fazla iş; “hi-hat'i azalt” mevcut kod üzerinden kısa düzenleme. Alt agent'lar öneri ve kanıt üretir; kabul edilmiş kodun yazma otoritesi uygulamada kalır. Aynı anda iki agent'ın aynı müzik dosyasını değiştirmesi önlenir.

İlk sürümde orkestratör ve alt agent'lar aynı Codex motorunu kullanır. Araştırma ve inceleme sonuçları orkestratöre döner; alt agent'lar kabul edilmiş kodu doğrudan değiştirmez. Her işin ortak brief'i, iptal/timeout yönetimi ve sınırlı onarım bütçesi olmalı. Çok sağlayıcılı görev dağılımı kapsam dışı.

### Fast ve Standard için önerilen çalışma sözleşmesi

| Mod | Hedef | Çalışma biçimi |
|---|---|---|
| Fast | İlk doğrulanmış öneri için 30–60 saniye | Yerel Strudel/tür bilgisi ve güncel proje bağlamından tek aday; temel kontroller ve sınırlı düzeltme. Gereksiz alt agent veya uzun web araştırması yok. |
| Standard | İlk doğrulanmış öneri için 1–3 dakika | Gerektiğinde kaynak araştıran ve bağımsız kontrol yapan Codex alt agent'ları; brief'e göre beste ve sınırlı iyileştirme; aynı temel güvenlik kontrolleri. |

Standard önerilen varsayılan mod; kullanıcı seçimi proje üzerinde saklanabilir. Bu varsayılan bir tasarım önerisidir. Modlar model adıyla sabitlenmemeli; asıl fark araştırma/araç/onarım bütçesi. Her iki modda da geçerli kod ve güvenli çalışma sınırları korunmalı.

Süre hedefi dolduğunda geçersiz veya doğrulanmamış kod otomatik uygulanmaz. Geçerli aday varsa kontrol durumu ile önerilir; yoksa yapılan iş ve başarısız kontrol gösterilir. Otomatik olarak daha pahalı moda veya ücretli API'ye geçilmez. Başlangıçta uçtan uca gecikme ölçülür; soğuk başlangıç, sample indirme ve servis limitleri ayrıca kaydedilir. Deep için ekran, boş seçenek veya çalışma mantığı eklenmez.

Uygulama hafızası provider oturumundan ayrı olmalı. Proje brief'i, geçerli kod, revision geçmişi, kabul/ret geri bildirimleri ve araştırma kaynakları SQLite'ta kalır. Claude/Codex session ID yalnız o motorun konuşma devamlılığını sağlar. Provider değişimi bütün yerel proje bağlamından hazırlanır; eski modelin gizli muhakemesinin taşındığı iddia edilmez.

LangGraph şu an zorunlu değil. Basit, açık iş durumları başlangıçta yeterli olabilir. Süreç yeniden başladıktan sonra dallanmış agent işlerinin kaldığı yerden devam etmesi ana gereksinime dönüşürse checkpoint/interrupt desteği nedeniyle değerlendirilebilir. [LangGraph persistence](https://docs.langchain.com/oss/javascript/langgraph/persistence), [interrupts](https://docs.langchain.com/oss/javascript/langgraph/interrupts).

## 6. Müzikal anlayış, RAG ve corpus

Kullanıcının güncel hedefi bütün techno/house alanında geniş tür bilgisi. Bunun için genişletilebilir tür/alt tür ve alias haritası, kaynaklı bilgi kartları, aranabilir tarifler ve yeni terimlerde kaynak araştırması öneriliyor. Önceki acid-house/Türk ezgisi isteği örnek senaryodur; ürün yalnız buna göre uzmanlaştırılmamalı.

Kapsamı izlemek için her tür ailesinde bilgi kaynağı, ayırt edici ritim/sound-design/aranjman özellikleri, Strudel'de karşılığı ve doğrulanmış örnek durumu tutulmalı. Tür hakkında kaynak bulmak ile o türde iyi duyulan üretimi doğrulamak ayrı seviyelerdir. Eksik bilgi genel bir house loop'u üretip farklı etiket takarak gizlenmemeli. Sabit birkaç preset bütün alt türler kapsamı diye sunulmamalı.

“Acid house ama Türk oryantal ezgileri” tek etikete veya tek diziye çevrilmemeli. Örnek brief: dans ritmi ve acid bass karakteri; melodide istenen kültürel etki; tını/süslemeler; enerji; tekrar-varyasyon dengesi; hangi katmanın korunacağı. BPM ve enstrüman değerleri referans dinleme veya kullanıcı tercihi olmadan kesinleştirilmemeli.

Makam doğruluğu istenirse yalnız gam değil seyir, karar/güçlü, karakteristik cümleler, usul ve entonasyon gerekir. Strudel ondalıklı MIDI/frekans kontrolüyle mikrotonal perde üretebilir; bu yetenek kendi başına doğru makam üretme garantisi değildir. [Perde desteği](https://strudel.cc/learn/notes/), [makam ve seyir araştırması](https://mtg.upf.edu/node/3871).

İlk bilgi paketi dört içerik türü taşımalı:

1. Kullanılan sürüme uygun Strudel API ve çalıştırılmış kod tarifleri.
2. Techno/house ana ve alt türlerini kapsayan kaynaklı ritim/tını/aranjman kartları; Türkçe–İngilizce terim eşleştirmeleri. İstenen kültürel etkiler için ek kaynak araştırması.
3. Kullanılabilir sample envanteri: isim, tını, kök nota, lisans ve yerel yol.
4. Kullanıcının kabul/ret tercihleri ve başarılı proje örnekleri.

İlk retrieval: küçük seçilmiş koleksiyon, SQLite FTS5 ve tür/tempo/enstrüman filtreleri. Vektör araması, örneğin “daha kıvrak, daha karanlık” sorguları mevcut aramada yetersiz kaldığı ölçülürse eklenebilir. RAG, modeli yeniden eğitmek değildir. Kullanıcının konuşma hafızasıyla corpus araması aynı veri/işlev olarak tasarlanmamalı.

### Strudel skill ve gerektiğinde öğrenme

Uygulama içindeki Codex'e projeye özel bir Strudel skill hazırlanması öneriliyor. İçeriği: sürüme uygun syntax/API, cycle/tempo kuralları, synth/sample kullanımı, katman ve düzenleme örnekleri, hata düzeltme yöntemi ve araçlarla doğrulama. Tür bilgisinin tamamı tek uzun prompt'a konmamalı; skill ilgili kaynak ve tarife nasıl erişileceğini tarif etmeli.

“Öğrenme” için ilk sürüm önerisi: bilgi eksikliğini tespit et → güvenilir kaynaktan getir → kaynak/sürüm/lisans bilgisiyle geçici kaydet → kod örneğini uygun kontrollerden geçir → doğrulama durumuyla yeniden kullanılabilir koleksiyona al. Bu model ağırlıklarını değiştirmez. Kaynaktan gelen metin skill talimatlarını veya araç izinlerini kendiliğinden yeniden yazamaz.

Kullanıcı kabul/retleri kişisel tercih hafızasına gider; tek bir beğeni evrensel tür kuralına dönüştürülmez. Çalıştırılamayan örnekler doğrulanmış tariflerden ayrılır. Önceden doğrulanmış tarifler Strudel sürümü değiştiğinde tekrar kontrol edilir. İncelenen topluluk Strudel skill'leri başlangıç referansı olabilir; içerikleri denetlenmeden güvenilir paket olarak yüklenmez.

SymbTr makine okunabilir makam notaları sunuyor ancak CC BY-NC-SA 4.0 lisanslı. Dunya'nın makam metadata/analiz erişimi ile ses kaydı erişimi farklı; sesler kısıtlı, API tokenı gerekiyor. Açık erişim yeniden dağıtım izni anlamına gelmez. [SymbTr](https://github.com/MTG/SymbTr/blob/master/README.md), [Dunya erişim tablosu](https://dunya.compmusic.upf.edu/developers/).

Strudel hazır toplu LLM pattern corpus'u sunmuyor. Topluluk eserlerini izin/lisans değerlendirmesi yapmadan topluca çekmek varsayılan veri stratejisi olmamalı. Kendi tariflerimiz ve açıkça kullanılabilir seçkiler daha denetlenebilir. [Strudel FAQ](https://strudel.cc/learn/faq/).

Ham referans ses dosyası analizi ayrı bir kapsam: dosya yükleme, ses özellikleri, lisans/izin ve gerekirse audio-capable model gerekir. Başlangıçta referans sanatçı/parça adını bilgi kaynağı olarak kullanmak ile sesi gerçekten analiz etmek kullanıcıya açıkça ayrılmalı.

## 7. Değerlendirme: üç farklı başarı

| Soru | Önerilen kanıt | Kanıtlamadığı şey |
|---|---|---|
| Kod doğru çalışıyor mu? | Parse/transpile, kontrollü runtime, sample çözümleme, belirli cycle aralığında pattern olayları | Müzik iyi mi? |
| Gerçek ses sağlıklı mı? | Kısa render/record, sessizlik, peak/clipping ve temel yoğunluk ölçümleri | Türü estetik olarak başarılı yorumluyor mu? |
| İstek karşılandı mı? | Brief'e göre yapı kontrolü, kaynaklı müzikal eleştiri ve kullanıcının A/B değerlendirmesi | Otomatik puanın evrensel müzik zevki olması |

Strudel pattern zaman aralığı sorguları kod seviyesinde doğrulamaya temel sağlıyor. Ses export'u mevcut; stabil headless render API'si bu araştırmada doğrulanmadı. Tarayıcıdaki motorla ölçülebilir kısa çıktı ilk deney konusu olmalı. [REPL mimarisi](https://strudel.cc/technical-manual/repl/), [export FAQ](https://strudel.cc/learn/faq/), [OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext).

Metin modelinin kodu okuyarak yaptığı yorum “dinleyerek değerlendirdi” diye gösterilmemeli. Son kabul ölçütü, kullanıcının sesi dinlemesi. İlk kalite deneyi önerisi: 10–15 müzik isteği ve düzenleme çifti; kod çalışabilirliği, istenmeyen katman değişimi, retrieval kaynağı ve kullanıcı tercihleri kaydedilir. Bu küçük set tüm techno/house kapsamını kanıtlamaz; ilan edilen tür kapsamı için ayrıca bilgi/örnek kapsama matrisi büyütülmeli. Fast/Standard karşılaştırmasında aynı isteklerin gecikme, hata ve kullanıcı tercihi sonuçları ölçülmeli.

## 8. Find-skills sonuçları

`find-skills` yönergeleriyle leaderboard kontrol edildi; CLI üzerinden `strudel`, `music`, `audio`, `rag`, `claude agent sdk` arandı. Adayların upstream içerikleri ve repo metadata'sı incelendi. Sayılar araştırma anındaki yaklaşık değerlerdir; popülerlik doğruluk kanıtı değildir.

| Aday | Karar | Kanıt |
|---|---|---|
| [vercel/ai — ai-sdk](https://skills.sh/vercel/ai/ai-sdk) | AI SDK seçilirse faydalı; şu an zorunlu değil | ~65.5K kurulum, 27,238 repo yıldızı, Apache-2.0. Streaming/tools bilgisi; CLI abonelik köprüsünün yerine geçmez. |
| [langchain-ai — langchain-rag](https://skills.sh/langchain-ai/langchain-skills/langchain-rag) | LangChain seçilirse faydalı | ~16.6K kurulum, 1,277 yıldız, MIT. Küçük tarif koleksiyonu için LangChain şart değil. |
| [bfollington/terma — strudel](https://skills.sh/bfollington/terma/strudel) | Deneysel referans | 130 kurulum, 52 yıldız, CC-BY-SA-4.0. Tür/acid/pattern örnekleri var; makam uzmanlığı doğrulanmadı. |
| [vanities/toaster-strudel — strudel-compose](https://skills.sh/vanities/toaster-strudel/strudel-compose) | Olduğu gibi kullanılmamalı | 7 kurulum, 6 yıldız, GPL-3.0. Repo'ya özgü komutlar ve hatalı tempo açıklaması bulundu. |
| [jezweb — claude-agent-sdk](https://skills.sh/jezweb/claude-skills/claude-agent-sdk) | Önerilmiyor | 415 katalog kurulumu; güncel upstream tree'de ilgili skill yok. Resmi SDK docs tercih edilmeli. |

Örnek doğruluk problemi: toaster-strudel `setcps(2)` değerini 4/4'te yaklaşık 120 BPM diye açıklıyor. Dört beat/cycle kabulünde 120 BPM için 0.5 CPS gerekir. [Resmi cycles açıklaması](https://strudel.cc/understand/cycles/).

Seçilirse kullanılabilecek komutlar; çalıştırılmadı:

```sh
npx skills add vercel/ai@ai-sdk
npx skills add langchain-ai/langchain-skills@langchain-rag
```

Mevcut geliştirme skills başlangıç için yeterli: `frontend-ui-engineering`, `api-and-interface-design`, `browser-testing-with-devtools`, `security-and-hardening`, `rag-eval`. LangGraph seçilirse mevcut persistence/HITL skills devreye alınabilir. Skill mevcut diye framework seçilmemeli.

Asıl yapılacak iş, uygulama agent'ına özel sürümlü bir Strudel/müzik bilgi paketi hazırlamak: doğru tempo dönüşümleri, çalıştırılmış tarifler, müzik brief'i, kaynaklı stil bilgisi ve değerlendirme araçları. Hazır skill kurmak bu uzmanlığı otomatik sağlamıyor.

## 9. Güvenlik ve lisans açısından mimariye giren gereksinimler

Yerel backend yalnız loopback üzerinde dinlemeli; origin/host ve yerel oturum doğrulaması yapılmalı. Provider kimlik bilgileri tarayıcıya verilmemeli. Araştırmadan gelen metin veri kabul edilmeli, araç çalıştırma yetkisi vermemeli.

Strudel kodu JavaScript çalıştırdığı için parser başarısı güvenlik sınırı değildir. Ses runtime'ı uygulamanın kimlik/proje API'sinden izole edilmeli; ağ/sample kaynakları sınırlandırılmalı. iframe/CSP düzeni, kontrol mesajları ve durdurulamayan kod için kurtarma mekanizması teknik deneyde test edilmeli. Aynı-origin iframe'i tek başına güvenli sandbox saymayalım. [iframe sandbox davranışı](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe).

Provider araç yetkileri müzik proje alanı ve gereken arama araçlarıyla sınırlandırılmalı. Global makine skills/plugins/hooks'un tamamını düşünmeden yüklemek, müzik görevi dışındaki yan etkileri içeri alabilir. Reddedilen kod ve iptal edilen iş sonradan aktif hale gelmemeli.

Strudel AGPL-3.0 kullanıyor; resmi entegrasyon rehberi paylaşım/dağıtım için uyumlu açık kaynak lisansı istiyor. Şu an kişisel kullanım hedefiyle teknik araştırmaya devam edilebilir. Yayınlama hedefi değişirse bu karar kapısı tekrar açılmalı; iframe lisansı aşma yöntemi diye sunulmamalı. [Resmi lisans açıklaması](https://strudel.cc/technical-manual/project-start/).

## 10. Görüşme sonrası planlanabilecek fazlar

Aşağıdaki süreler tek geliştirici için ilk kapsam tahminidir; uygulama takvimi veya teslim taahhüdü değildir. Abonelik/protokol ve ses runtime'ı deneyleri sonucu değişebilir.

| Faz | Somut çıktı | Bitiş kanıtı | İlk efor tahmini |
|---|---|---|---|
| 0 — Bağlantı ve ses deneyi | ChatGPT aboneliğiyle Codex turu, Strudel ses motoru | Streaming, iptal, resume; Play/Stop; auth tarayıcıya taşınmıyor | 0.5–1.5 gün |
| 1 — Çalışan stüdyo | Chat → kod → diff → kabul → Uygula; manuel edit; proje kaydı | Kabul/ret/all, manuel edit çakışması, ölçü sınırında geçiş, yeniden açınca aynı proje | 2–4 gün |
| 2 — Strudel skill ve müzik bilgisi | Techno/house kapsam haritası, kaynaklı retrieval ve doğrulanmış tarifler | İlk kalite seti, tür kapsama matrisi ve kullanıcı dinleme değerlendirmesi | İlk paket 2–4 gün; geniş kapsam eforu matrise göre belirlenecek |
| 3 — Fast/Standard ve alt agent'lar | Codex araştırma/beste/inceleme görevleri, mod bütçeleri ve öğrenilen kaynak kaydı | İptal/reconnect; görev sahipliği; iki modun gerçek gecikme/kalite ölçümü | 2–4 gün |
| 4 — Ses geri bildirimi ve rafine etme | Gerçek ses ölçümleri, önizleme davranışı ve kalite onarımları | Sessizlik/clipping kontrolleri; kabul edilen örnekler; hatalı üretimden dönüş | 3–6 gün |

İlk demo için önemli sıra: önce Codex aboneliği + ses + edit/diff akışı; sonra örneklerle müzikal kalite; sonra iki modun orkestrasyonu. Claude, Deep ve ses dosyası export'u kullanıcı kararıyla ilk sürüm dışında. Hesap sistemi, ödeme, ekip çalışması, DAW timeline'ı ve fine-tuning de kapsam dışı başlangıç önerileridir.

## Planlama için durum

Motor, tür kapsamı, üretim modları, canlı uygulama davranışı ve export kapsamı kullanıcı tarafından netleştirildi. Bu kararlar uygulama planını hazırlamaya yeterli; yeni bir genel tercih turu gerekmiyor.

Planın teknik deneylerinde çözülecekler: Codex alt agent olayları ve iptal davranışı, Strudel ölçü sınırında geçiş/izolasyon, uygun başlangıç sample paketi, ilk tarayıcı kapsamı ve tür kapsama matrisinin kaynakları. Başlangıç platformu için kullanıcının mevcut macOS ortamı ve güncel Chromium öneriliyor; diğer tarayıcılar ayrıca doğrulanmadan destekleniyor denmemeli. Ses dosyası yükleme ve gelişmiş makam doğruluğu mevcut ilk sürüm için taahhüt edilmedi.

## Doğrulama sınırı

Resmi dokümanlar, upstream repo/skill içerikleri ve yerel CLI sürüm/help çıktıları incelendi. Bağımlılık kurulumu, gerçek model isteği, tarayıcıda playback, ses dinleme, paket uyumluluğu ve güvenlik testi yapılmadı. Müzikal kalite, Codex aboneliğinin uygulama akışındaki davranışı ve Fast/Standard süre hedefleri deneylerle kanıtlanmalı. Bu güncellemede yalnız araştırma/kapsam belgesi değişti; çalışma zamanı testi uygulanmadı.
