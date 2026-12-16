# Elmali — Stüdyo Evrim Yol Haritası (16 Aralık 2026)

Bu yol haritası Grill-Me incelemesi ve dış gözlemci denetimi sonucunda kesinleşen 5 fazlı ürün/mühendislik planıdır. Her faz bağımsız, testli ve dinleme kanıtlı dilimler halinde yürütülür.

## Seçilen Ürün Kimliği ve İlkeler

- **Kimlik:** Kişisel, canlı jam & beste stüdyosu (çok kullanıcılı/ticari dağıtım veya lisans/cloud kapsamı öncelik değildir).
- **Ses yaklaşımı:** Önce yerel Strudel/WebAudio + CC0 ses/sample tavanını açmak; ücretli harici audio modelleri (ör. Lyria) yerel tavan dolduğunda ayrı karar olarak değerlendirmek.
- **Tek ana motor odağı:** Varsayılan Antigravity CLI (`agy`) üzerine odaklanmak (`claude` ve `codex` kırılmadan yedek kalır).

## 5 Fazlı Yol Haritası

| Faz | Odak | Kapsam |
| --- | --- | --- |
| **Faz 0** | Temel hijyen & Commit | `agy` motor entegrasyonunu `main`'e commit'leme; Vite `/public/audio/manifest.json` import uyarısını giderme; bu yol haritasını kaydetme. |
| **Faz 1** | **Ses Motoru Tavanı (Sound Engine v2)** | Worklet-bağımsız `superdough 1.3.0` sentez/efektlerini açma (`supersaw` native WebAudio, `sbd`, `white`/`pink`/`brown` noise, `lpenv` filtre zarfı, `hpf`/`bpf`, FM `fmi`/`fmh`, `penv`, `vib`, `phaser`, `tremolosync`); `SKILL.md` + referansları güncelleme; 3 farklı iskelette tam parça tarifi ekleyip Chromium runtime kanıtı kaydetme. |
| **Faz 2** | **`agy` Hızlandırma (`143 s → <45 s`) & Benchmark** | `gemini-4-neon-high` vs `gemini-4-neon-medium` vs `gemini-4-carbon-high` ölçümlü kıyaslama; hedefli editlerde bloklayıcı incelemeyi atlama, yeni bestede `gemini-4-carbon-low` kullanma; oturum/bağlam diyeti; 4 istemlik sabit kulak + süre benchmark'ı. |
| **Faz 3** | **Davul Paketi v3 + Sample Atölyesi Köprüsü** | Mevcut 9 `elmali_*` adını bozmadan kulüp/techno odaklı yeni CC0 davullar ekleme; Sample Atölyesi'nde `1/2/4/8` ölçülük kısa loop/one-shot ve `begin`/`end` kesit alma ile WAV'ları ana Strudel parçasında çalınabilir yapma. |
| **Faz 4** | **Stüdyo UX** | Mevcut `AnalyserNode` ve ses saati üzerinden canlı ölçü/bölüm playhead, gerçek zamanlı seviye/spektrum görseli ve tek tıkla önceki/sonraki revizyon A/B karşılaştırması. |

## Sabit 4 İstemlik Kulak + Süre Benchmark Seti

1. **Dark Techno (128 BPM, ~45 s):** Katmanlı giriş + build + drop + karanlık synth.
2. **Deep House (122 BPM, ~60 s):** Sıcak akorlar, groove, yumuşak bas ve nefes boşluğu.
3. **Afro / Melodic House (120 BPM, ~60 s):** Zengin perküsyon + soru-cevap melodi + kademeli yükseliş.
4. **Hedefli Edit (mevcut parça üstünde):** *"Bası ve ritmi koru; üst melodiyi daha hipnotik yap ve ikinci yarıda enerjiyi aç."*
