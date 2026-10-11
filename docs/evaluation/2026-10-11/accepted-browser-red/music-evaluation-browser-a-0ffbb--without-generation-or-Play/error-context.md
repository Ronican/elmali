# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: music-evaluation-browser.spec.ts >> accepted snapshot preparation preserves blank lines, indentation and trailing whitespace without generation or Play
- Location: tests/music-evaluation-browser.spec.ts:63:1

# Error details

```
Test timeout of 30000ms exceeded.
```

# Page snapshot

```yaml
- main [ref=f4e3]:
  - generic [ref=f4e4]:
    - generic [ref=f4e5]:
      - generic [aria-hidden] [ref=f4e6]: e
      - generic [ref=f4e7]:
        - heading "Elmali" [level=1] [ref=f4e8]
        - paragraph [ref=f4e9]: YEREL MÜZİK STÜDYOSU
    - generic [ref=f4e10]:
      - text: Proje
      - combobox "Proje seçimi" [ref=f4e11]:
        - option "Accepted whitespace" [selected]
    - status "Codex bağlantısı" [ref=f4e12]:
      - text: Codex bağlı · ChatGPT
      - button "Bağlantıyı yeniden dene" [ref=f4e14] [cursor=pointer]
    - group "Üretim modu" [ref=f4e15]:
      - button "Fast" [ref=f4e16] [cursor=pointer]
      - button "Standard" [pressed] [ref=f4e17] [cursor=pointer]
      - status "Mod kayıt durumu" [ref=f4e18]: Standard kaydedildi
  - region "Yeni proje" [ref=f4e19]:
    - generic [ref=f4e20]:
      - generic [ref=f4e21]: Yeni proje adı
      - textbox "Yeni proje adı" [ref=f4e22]:
        - /placeholder: Örn. Gece seansı
      - button "Proje oluştur" [disabled] [ref=f4e23]
    - generic [ref=f4e24]: Accepted whitespace
  - generic [ref=f4e25]:
    - tabpanel [ref=f4e26]:
      - generic [ref=f4e27]:
        - heading "Sohbet" [level=2] [ref=f4e28]
        - status "Olay bağlantısı" [ref=f4e29]: Canlı
      - generic [ref=f4e30]:
        - generic [ref=f4e31]:
          - generic [aria-hidden] [ref=f4e32]: ♪
          - heading "Bir fikirle başlayın" [level=3] [ref=f4e33]
          - paragraph [ref=f4e34]: İstediğiniz ritmi ve korunacak katmanları yazın. Öneri çalışma kodunu kabulünüzle değiştirir.
        - group [ref=f4e35]:
          - generic "Müzik bilgisi kapsamı" [ref=f4e36] [cursor=pointer]
      - generic [ref=f4e37]:
        - generic [ref=f4e38]: Mesajınız
        - textbox "Mesajınız" [ref=f4e39]:
          - /placeholder: Örn. 128 BPM, karanlık bir techno groove…
        - generic [ref=f4e40]:
          - generic [ref=f4e41]: Enter gönderir · Shift+Enter yeni satır
          - button "Gönder" [disabled] [ref=f4e42]
    - generic [ref=f4e43]:
      - generic [ref=f4e44]: Panel genişliği
      - slider "Sohbet paneli genişliği" [ref=f4e45]: "36"
    - tabpanel [ref=f4e46]:
      - generic [ref=f4e47]:
        - generic [ref=f4e48]:
          - heading "Çalışma kodu" [active] [level=2] [ref=f4e49]
          - generic [ref=f4e50]: Strudel
        - status "Kayıt durumu" [ref=f4e51]: Kaydedildi
      - generic [ref=f4e54]:
        - generic [ref=f4e56]:
          - generic [ref=f4e57]: "1"
          - generic [ref=f4e58]: "2"
          - generic [ref=f4e59]: "3"
          - generic [ref=f4e60]: "4"
          - generic [ref=f4e61]: "5"
          - generic [ref=f4e62]: "6"
          - generic [ref=f4e63]: "7"
        - textbox "Çalışma kodu" [ref=f4e64]:
          - generic [ref=f4e65]: setcpm(120 / 4);
          - generic [ref=f4e67]: const tone = note("c2").s("sine");
          - generic [ref=f4e70]: tone
      - generic [ref=f4e72]:
        - generic [ref=f4e73]: Çalışma taslağı v1 · Kabul edilmiş revizyon c9e07dbd
        - button "Şimdi kaydet" [disabled] [ref=f4e74]
      - group [ref=f4e75]:
        - generic "Revizyon geçmişi 1" [ref=f4e76] [cursor=pointer]:
          - text: Revizyon geçmişi
          - generic [ref=f4e77]: "1"
      - group [ref=f4e78]:
        - generic "Kod ve ses kontrolleri" [ref=f4e79] [cursor=pointer]
  - generic "Ses kontrolleri" [ref=f4e80]:
    - generic [ref=f4e81]:
      - button "Play" [ref=f4e82] [cursor=pointer]
      - button "Stop" [ref=f4e83] [cursor=pointer]
      - button "Uygula" [disabled] [ref=f4e84]
      - button "Önizleme" [disabled] [ref=f4e85]
    - status "Ses durumu" [ref=f4e86]:
      - strong [ref=f4e87]: Ses duruyor
      - generic [ref=f4e88]: Çalan sürüm — · Bekleyen sürüm — · BPM —
      - generic "Döngü süresi" [ref=f4e89]: "Çalan döngü: — s · Kontrol edilmiş döngü: — s"
    - generic [ref=f4e90]:
      - text: Ses seviyesi
      - slider "Ses seviyesi" [ref=f4e91]: "50"
    - generic [ref=f4e92]: Kabul kaydeder · Uygula sesi değiştirir.
```