# Daha kısa üretim süresi — 25 Kasım 2026

Başlangıç: `main` / `6954049` (Sonnet 5.5 varsayılan). Solo çalışma. Kullanıcı isteği: üretim süresi kaliteyi düşürmeden kısalsın; kullanıcı iki değişikliği de onayladı ("ikisini de yap").

## Ölçüm (değişiklikten önce)

Kaynak: `runs.metrics.activeMs` ve Claude oturum kayıtları (`~/.claude/projects/...codex-workspace`), Sonnet 5.5, Standard.

| İstek | Süre | Dağılım |
| --- | --- | --- |
| "pianoyu çıkar ve bpm i de 135 yap" | 52,7 s | ana tur 33 s, inceleme 17 s |
| "128 bpm dark techno … piano" (2. deneme) | 68,5 s | ana tur 54 s, inceleme 13 s |
| aynı istek (1. deneme) | 162,6 s, `VALIDATION_FAILED` | ana 49 s, inceleme 9 s, onarım 51 s + 41 s |

Başarısız denemede aday syntax/runtime/sample kontrollerinden geçmişti. İnceleme kendi metninde "ihlal değil, dinleyerek doğrulanmalı" dediği gözlemleri `issues` içine yazdı; `runs.ts` her `issues` öğesini engelleyici sayıp doğrulanmış adayı attı ve onarım başlattı. Onarılan kod runtime'da düştü, ikinci onarım da kurtaramadı.

İstem: ~81 bin karakter tek mesaj. Her istekte aynı kalan kısım ~20,6 bin karakter (talimat 1,2 bin, temel skill ~15,8 bin, sample manifest 3,5 bin); bilgi inventory'si, brief, mevcut kod ve tercihler isteğe göre değişir. Önbellek okuması ~600–800 token'dı (yalnız CLI'nin sabit sistem istemi).

## Keşif (G kapısı, 4 küçük gerçek CLI çağrısı)

`scratchpad/cache-probe.mjs`, Sonnet 5.5 `low`, ayrı oturumlar, aynı provider bayrakları:

- Büyük `--system-prompt`: 1. çağrı `cacheWrite 5514`, 2. çağrı (farklı istek) `cacheRead 4857`.
- Aynı büyük içerik kullanıcı mesajının başında: iki çağrıda da `cacheRead 0`.

Sonuç: CLI sistem istemini oturumlar arasında önbellekten okur; mesaj içindeki ortak önek okunmaz. Bu yüzden sabit bağlam mesajın başına değil sistem istemine taşındı.

## Değişiklik

- `TurnOptions.instructions` (`server/provider-codex.ts`): her istekte aynı ürün bağlamı, ≤256 KiB. Claude sağlayıcısı bunu sabit temel talimatın arkasına sistem istemi olarak ekler ve oturumda saklar; `--resume` turları (onarım) aynı sistem istemini kullanır. Codex yolu `instructions`'ı girdinin başına ekler.
- `server/runs.ts` ana tur: `instructions` = `{instruction, engineVersion, sampleManifest, skill: temel skill}`; kullanıcı mesajı = `{clarificationAllowed, clarification, snapshot, composition (skill/manifest olmadan), sourceResearchSummary}`. Compose'un isteğe göre eklediği en fazla iki skill referansı `composition.skillReferences` olarak istekte kalır; modelin gördüğü içerik aynıdır.
- İnceleme şeması `{summary, issues, notes}`: `issues` yalnız kodda değişmesi gereken somut kod/istek ihlalleri, onarım başlatır; `notes` dinleme gerektiren gözlem, öneri ve belirsizlik, onarım başlatmaz ve görev sonucunda `Not:` ile gösterilir. Eski `{summary, issues}` yanıtı kabul edilmeye devam eder. Engelleyici kural gevşetilmedi.

## RED / GREEN

- İnceleme: `tests/runs-http.test.ts` "review notes that need listening do not discard a validated candidate" → RED: şemada `notes` yok. GREEN sonrası 73/73 (runs-http + orchestrator).
- Sistem istemi: `server/claude.test.ts` "stable instructions go to the cacheable system prompt…" → RED: sistem istemi talimatı içermiyor. GREEN 7/7.
- Ana istem ayrımı: "composition sends the fixed product context as identical stable instructions…" → RED: `instructions` tanımsız. İlk GREEN denemesi, compose'un skill'e isteğe göre referans eklediğini gösterdi; yalnız temel skill sabit bölüme alındı, referanslar `skillReferences` ile istekte kaldı.
- `tests/codex-provider.test.ts` Codex girdi sırası testi uygulamadan sonra yazıldı (RED kaydı yok).
- `server/app.test.ts` üretim istemi testi skill sürümünü artık `instructions` içinde bekliyor (kasıtlı davranış değişikliği).
- Tam unit: `ELMALI_TEST_PORT=4327 npm test -- --no-file-parallelism` **686/686**; typecheck, lint, build geçti.

## Gerçek ölçüm (değişiklikten sonra, 2 Standard istek)

| İstek | Süre | Ana tur | İnceleme | Önbellek okuması (ana) |
| --- | --- | --- | --- | --- |
| "128 bpm dark techno … piano" ("Hız testi 1") | **32,9 s** | 16,3 s, 1.906 çıktı | 15,6 s | 726 (ilk yazım) |
| "122 BPM sakin bir deep house …" ("Hız testi 2") | **29,6 s** | 13,7 s, 1.744 çıktı | 15,0 s | **7.552** |

İki inceleme de "engelleyici ihlal yok" dedi ve 5'er not yazdı (gerçek piyano örneği yok, miks dengesi dinlenmeli vb.); önceki başarısız denemede onarım başlatan türden gözlemler artık onarım başlatmadı. Ana turdaki çıktı token düşüşü (6–9 bin → ~1,8 bin) bu değişikliklere kesin olarak atfedilemez; istekler/projeler farklı, örnek sayısı 2. Uygulama içi panelde runtime kontrolü `AUDIO_UNAVAILABLE`; dinleme yapılmadı.

## Kör dinleme testi ve model ayrımı

Kullanıcı Sonnet çıktılarının kalitesini düşük buldu. Aynı istek ("128 bpm dark techno olsun ve arkadan yavaşça yükselen bir piano olsun"), Standard, yeni kod, rastgele sırayla üç proje; kullanıcı eşleşmeyi bilmeden dinledi:

| Proje | Ayar | activeMs | ana tur | ana çıktı token'ı | onarım |
| --- | --- | --- | --- | --- | --- |
| Karşılaştırma 1 | Opus 5.5, varsayılan efor | 64,5 s | 50,7 s | 5.195 | 0 |
| Karşılaştırma 2 | Sonnet 5.5, `high` | 45,8 s | 33,8 s | 4.506 | 0 |
| Karşılaştırma 3 | Sonnet 5.5, varsayılan | 37,0 s | 19,0 s | 2.397 | 0 |

Kullanıcı kararı: "kesinlikle 1 numara en iyisi" (katmanlı girişler ve drop'lar). Sonnet'e daha yüksek efor vermek farkı kapatmadı. Tek istek, tek dinleyici; genel kalite kanıtı değildir.

Değişiklik: `TurnOptions.tier: 'fast'`; `modePolicy` Fast kompozisyon ve onarımında `tier: 'fast'` ister. Claude sağlayıcısı `DEFAULT_CLAUDE_MODEL = 'claude-opus-5-5'` (Standard, inceleme, kaynak araştırması) ve `DEFAULT_CLAUDE_FAST_MODEL = 'claude-sonnet-5-5'` kullanır (`ELMALI_CLAUDE_FAST_MODEL` ile değişir). `system/init` model doğrulaması o turun istediği modele göre yapılır; sessiz fallback yok. Codex `tier`'ı yok sayar. RED: `server/claude.test.ts` 3 beklenen hata (Opus varsayılanı, fast tier modeli, model uyuşmazlığı), `tests/runs-http.test.ts` Fast tier testi `[undefined, undefined]`; GREEN 8/8 ve hedef test.

## Açık

- Müzikal kalite dinlemesi; notlara taşınan gözlemlerin gerçek hataları kaçırıp kaçırmadığı izlenmeli. T15.3 açık.
- İnceleme child'ı hâlâ ~15 s; Standard toplam sürenin yarısı.
