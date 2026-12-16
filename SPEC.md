# Elmali — ilk sürüm ürün sözleşmesi

Durum: ürün sözleşmesi; uygulama ve T15.2 teknik doğrulama entegrasyonda geçti. T15.3/tam kabul Fast performansı, Deep House kapsam kanıtı ve insan dinlemesi nedeniyle açık. Güncel sonuçlar [doğrulama kaydında](docs/validation.md). Tarih: 11 Ekim 2026.

## Belge düzeni

Bu dosya kapsam ve modül haritasının kaynağıdır. Modül belgeleri davranışı; [teknik sözleşmeler](docs/contracts.md) veri/olay sınırlarını; [uygulama planı](tasks/plan.md) iş sırasını tanımlar. İlerleme yalnız [iş listesinde](tasks/todo.md) tutulur. [Araştırma](docs/research/2026-10-11-local-ai-music-studio.md) kaynak ve alternatif arşividir. Çelişki varsa kullanıcı kararı önce gelir; ilgili belgeler birlikte düzeltilir.

## Ürün hedefi

Tek kullanıcı localhost'ta Türkçe konuşarak techno/house jam üretir; Strudel kodunu görür ve düzenler. AI önerileri diff olarak sunulur, kabul/ret edilir. Kabul kaydeder. Kullanıcı ayrıca Uygula dediğinde yeni sürüm sonraki ölçüde çalar. Konuşma, manuel taslak, revizyonlar ve müzik tercihleri kalıcıdır.

| Kesinleşen alan | İlk sürüm |
|---|---|
| Motor ve dağıtım | 15 Aralık 2026'dan itibaren varsayılan motor kullanıcının Google OAuth hesabıyla yerel resmi Antigravity CLI (`agy`). `ELMALI_PROVIDER=claude` (9 Kasım 2026) ve `ELMALI_PROVIDER=codex` açıkça seçilebilir. Kişisel localhost uygulaması. [Karar](docs/reports/2026-12-15-antigravity-engine.md) |
| Müzik | Techno/house ana ve alt türlerinde geniş bilgi; 30–90 saniyelik loop/jam. |
| Üretim | Fast: 30–60 saniye hedefi. Standard: 1–3 dakika hedefi, gerektiğinde Codex alt görevleri. |
| Editör | Manuel edit, değişiklik bazında kabul/ret, Accept all; çalarken ayrı Uygula. |
| Kayıt | Proje, chat ve kod yerelde. Deep modu ve MIDI export ilk sürüm dışında. Antigravity/Claude müzik motorları ve Sample Atölyesi WAV'ı kullanıcı kararıyla kapsama alındı. |

## Açıkça seçilmiş tasarım varsayımları

Bunlar kullanıcıya tekrar kapsam sorusu yöneltmeden ilerlemek için önerilen varsayılanlardır; kullanıcı tarafından tek tek onaylanmış tercihler olarak sunulmaz.

1. İlk tarayıcı Chromium, işletim sistemi mevcut macOS. Çok kullanıcı ve aynı anda çok projeden ses yok.
2. Jam, yaklaşık 30–90 saniyelik bir aranjmanın kullanıcı Stop'a basana kadar tekrarıdır; otomatik biten ses dosyası değildir. Varsayılan ölçü 4/4 ve Strudel cycle'ı bir ölçüdür.
3. Varsayılan üretim modu Standard. Proje başına bir aktif üretim. Yeni mesaj için aktif üretim bitirilir veya kullanıcı açıkça iptal edip yeni mesajı gönderir.
4. Önizleme kabulden bağımsızdır; ana sesi durdurur, çıkışta otomatik yeniden başlatmaz. Kullanıcı ana sürümü tekrar Play ile başlatır.
5. İlk sürüm temel sample koleksiyonu içerir. Kullanıcı sample yükleme, referans ses yükleme, DAW timeline'ı ve fine-tuning taahhüt edilmez.

## Modül haritası

| Sabit modül ID | Sorumluluk | Bağımlılık | Sözleşme |
|---|---|---|---|
| project-state | Proje, chat, taslak, revizyon, öneri kararları, kalıcılık | — | [SPEC-project-state.md](SPEC-project-state.md) |
| audio-runtime | İzole Strudel çalıştırma, transport, kontroller ve ses ölçümü | — | [SPEC-audio-runtime.md](SPEC-audio-runtime.md) |
| music-knowledge | Strudel skill, tür bilgisi, retrieval, örnek doğrulama ve tercihler | project-state, audio-runtime | [SPEC-music-knowledge.md](SPEC-music-knowledge.md) |
| agent-runtime | Codex köprüsü, üretim, iptal, Fast/Standard ve alt görevler | project-state, audio-runtime, music-knowledge | [SPEC-agent-runtime.md](SPEC-agent-runtime.md) |
| studio-ui | Chat/editör/diff, kaynaklar, bağlantı ve transport ekranı | project-state, audio-runtime, agent-runtime | [SPEC-studio-ui.md](SPEC-studio-ui.md) |

Bağımlılıklar yetenek/sözleşme yönünü gösterir; her modülün tamamını bitirmeden diğerine geçmek anlamına gelmez. İnce uçtan uca dilimler yapılır. Örneğin ilk UI kabuğu bilgi koleksiyonu tamamlanmadan bağlantı ve ses deneyini gösterir. Ara katmanlar UI bileşenlerini import etmez; audio-runtime yalnız kod ve açık kontrol mesajları alır.

## Teknoloji ve kaynak yapısı

React + TypeScript + Vite; CodeMirror 6/merge; Strudel; Node.js/TypeScript + Fastify; SQLite/FTS5. Bir repository ve bir paket yöneticisi. Microservice, monorepo yöneticisi veya genel provider framework'ü yok. Vitest ve Playwright çalışır; paket sürümleri lockfile'da kilitli, Node22.23.1 yerleşik SQLite/FTS5 sürücüsü gerçek transaction ve yeniden açılış testleriyle doğrulandı.

```text
src/                 tarayıcı UI ve runtime köprüsü
src/audio/           ses runtime'ı ve transport
server/              HTTP/SSE, Codex, veri ve retrieval
shared/              yalnız iki tarafta gerçekten kullanılan sözleşmeler
skills/strudel/      uygulama agent'ının sürümlü bilgi yönergesi
knowledge/           kaynaklı müzik kartları ve örnek envanteri
tests/               entegrasyon, tarayıcı ve test örnekleri
docs/                teknik sözleşmeler ve doğrulama raporu
tasks/               plan ve tek ilerleme listesi
```

SQLite ve indirilmiş sample'lar kaynak koddan ayrı, uygulamanın kullanıcı veri dizininde tutulur; tam OS yolu bootstrap sırasında belirlenir. Kullanıcının kaynak deposuna veya kimlik dosyalarına yazılmaz.

Mevcut komutlar: `npm run dev`, `npm run build`, `npm run start`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`. Dev geliştirme; build + start Vite dev server gerektirmeyen yerel kullanım içindir. Entegrasyon test sonuçları ile gerçek Codex/audio ölçümleri ayrı raporlanır; yeşil fixture testleri gerçek üretim veya dinleme kabulü sayılmaz. Çalıştırma: [README.md](README.md).

Kod stili: sade fonksiyon/modüller, açık durum tipleri, sınırda şema doğrulaması. Örnek sözleşme biçimi:

```ts
type RunStatus = "queued" | "running" | "waiting_input" | "completed"
  | "failed" | "cancelled" | "interrupted";
```

## Uygulama sınırları

Her zaman: veri kaybetmeden taslağı koru; kod değişikliğini sürüm kontrolüyle kaydet; dış girdiyi doğrula; gereksinime uygun test yap; ilgili belgeleri değişiklikle birlikte güncelle.

Kullanıcı kararı gereken durumlar: var olan kullanıcı verisini silecek işlem, public/uzak erişim açma, ücretli başka sağlayıcıya geçme veya kapsamı Deep/export gibi yeni özelliklerle büyütme. Plan dahilindeki olağan yerel dosya, bağımlılık ve test işleri tekrar tekrar onaya bağlanmaz.

Yapılmayacaklar: token kopyalamak, sınırsız model döngüsü, ana UI/server bağlamında üretilen JavaScript'i çalıştırmak, geç gelen iptal sonucu uygulamak, başarısız testi silerek işi tamamlandı saymak.

## Gereksinim izleme ve bitiş

Her modüldeki gereksinim ID'si iş listesi ve test senaryosunda kullanılır. Teknik sözleşmedeki G01–G04 deneyleri kanıt olmadan kapatılmaz. Görev bittiğinde iş listesine komut, sonuç ve ilgili kanıt kaydı eklenir.

Ürün bitişi: PRJ/AUD/KNW/AGT/UI gereksinimleri karşılanır; otomatik kontroller geçer; gerçek Codex oturumu ve tarayıcıda temel akış denenir; kullanıcı dinleme sonuçları ile ölçülmemiş kalite alanları ayrı raporlanır. Tüm techno/house alanında eşit kalite iddia etmek bir kabul kestirmesi değildir.

## Sample Atölyesi kapsam genişlemesi — 17 Ekim 2026

Kullanıcı onayıyla yerel sample kütüphanesi ve bu atölyeye ait WAV dışa aktarma eklendi. Önceki v1 export dışı tanımı bu dilim için geçerli değildir; MIDI/upload/cloud kapsamı değişmez. Akış, saklama ve açık devam işleri [Sample Atölyesi sözleşmesinde](SPEC-sample-workshop.md).
