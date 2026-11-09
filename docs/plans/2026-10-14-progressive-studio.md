# Elmali — sade başlayıp derinleşen stüdyo

Tarih: 14 Ekim 2026. İnceleme tabanı: `main`, `3f7d736`.
Durum: tasarım ve uygulama sırası önerisi; uygulandı veya doğrulandı anlamına gelmez.
Kullanıcı yönü: sade başlangıç, gerektiğinde açılan gelişmiş kontroller; genel bir şablon yerine Elmali'ye özgü UX. Remix/upload geliştirmesi bu çalışmaya dahil değildir.

## Dayanak ve sınır

- [UI sözleşmesi](../../SPEC-studio-ui.md), [bilgi sözleşmesi](../../SPEC-music-knowledge.md), [teknik sözleşmeler](../contracts.md) korunur.
- [T18](../reports/T18-studio-design.md) mevcut tasarımın ve önceki skill kullanımının tarihsel kanıtıdır. Önceki ekranda yaşanan gizli karar düğmesi ve engellenen mesaj sorunları güncel sürümde yeniden sınanır; otomatik olarak devam eden bug sayılmaz.
- [Test stratejisi](../testing-strategy.md), [todo](../../tasks/todo.md) ve mevcut T15 açık kabul maddeleri geçerlidir. Bu belge yeni bir tamamlanma kaydı değildir.

## Ürün kararları

1. Sade görünümün merkezi sohbet, güncel müzik durumu ve bekleyen öneridir. Kod görünümü isteğe bağlı açılır; çalışma kodu ve aday editörü ayrı kalır. Görünüm değiştirmek kayıtları veya editör içeriğini sıfırlamaz.
2. Birincil öneri kartı açıklama, doğrulama durumu ve görünür karar eylemlerini bir araya getirir. Uzun teknik görev ve kaynak listeleri ikincil ayrıntılardır; hatalar gizlenmez.
3. Kullanıcının üç sorusu her durumda cevaplanır: Ne istedim? Şimdi hangi sürümü dinliyorum? Sıradaki eylem ne?
4. Kabul yalnız kaydeder. Dinleme/Play/Önizleme/Uygula açık kullanıcı eylemidir. Önizleme sonrası ana müzik kendiliğinden devam etmez. Stop sürekli erişilebilir kalır.
5. Bekleyen öneri yeni üretimi engelliyorsa çözüm mesaj alanının yanında bulunur: öneriye ulaş, kabul et veya kapat. Gönder düğmesi kendiliğinden öneriyi kabul etmez/reddetmez. Yazılmış sonraki mesaj korunur.
6. Teknik olarak doğrulanamayan müzikal değişiklik özetleri model açıklaması olarak sunulur. Modelin “bas azaldı” cümlesi ölçülmüş gerçek gibi gösterilmez; kod farkına ve kontrole erişim korunur.
7. Yeni katman mixer'ı veya waveform ilk dilime dahil değildir. Rastgele üretilmiş Strudel kodundan bağımsız katman kontrolü garanti edilemez; bunun için ayrı veri/ses sözleşmesi gerekir. Süs amaçlı ses ölçer veya çalışmayan kontrol yapılmaz.

## Görsel yön ve tasarım kapsamı

Elmali'nin kömür grisi/adaçayı kimliği başlangıç noktasıdır. Daha az iç içe çerçeve, daha belirgin yazı hiyerarşisi, ölçülü boşluklar ve tutarlı eylem yerleşimi hedeflenir. Hazır pazarlama sayfası düzeni kullanılmaz.

Önce aynı akışın boş proje, üretim, soru bekleme, öneri, kabul sonrası, önizleme, hata ve stale görünümleri çizilir. Dar görünüm tek görev alanına iner; gelişmiş araçlara ulaşmak mümkün kalır. Kabul eylemleri kodun sonuna kadar kaydırmayı gerektirmez.

## Panel boyutlandırma — kullanıcıyla netleşen davranış

Kullanıcı yan yana yerleşim ve dar ekranda sekmeler seçti; üst-alt yerleşim bu kapsamda yok.

Mevcut kod incelemesi: `src/App.tsx` genişliği yüzde 36 ile başlatıyor ve 24–52 aralığında bir range input ile değiştiriyor. `src/styles.css` bu input'u dikey gösterirken yatay resize imleci kullanıyor. Bu, yatay genişlik değişimiyle hareket yönünü tutarsız kılıyor. Henüz yeni browser reproducer çalıştırılmadı.

- Gerçek panel sınırı sağa-sola sürüklenir. Sağa hareket sol paneli büyütür, kod panelini daraltır; sola hareket tersini yapar. Hareket çalışma alanının gerçek konumuna göre hesaplanır.
- İnce görünen ayırıcının kolay tutulabilen etkileşim alanı olur. Mouse, pointer/touch ve klavye desteklenir; sürükleme sırasında metin seçilmez. Pointer pencere dışına çıktığında veya iptal edildiğinde durum takılı kalmaz.
- Her panelin içerik odaklı minimum genişliği olur; düğmeler veya editör erişilemez hale gelmez. İki minimum sığmıyorsa sekmelere geçilir; sayfa yatay taşmaz.
- Ayırıcı erişilebilir bir separator olarak adlandırılır; sol/sağ okla boyutlandırma ve görünür focus sağlanır. Başlangıç düzenine dönmek için erişilebilir bir sıfırlama eylemi bulunur; çift tıklama yalnız ek kısayol olabilir.
- Son genişlik tercihi cihaz/tarayıcı düzeyinde saklanır; yeniden açılışta mevcut pencereye göre sınırlandırılır. Dar ekrana geçiş masaüstü tercihini silmez. Bu tercih müzikal brief/RAG bağlamına girmez.
- Görünüm değişimi editör metnini, kaydırma/odak durumunu mümkün olduğunca korur; üretim, kabul veya ses işlemi başlatmaz.
- RED/GREEN kapsamı: sağ/sol yönün sonucu, minimumlar, yeniden boyutlanan pencere, klavye, pointer iptali, tercih/reload ve dar-geniş geçişi. Gerçek ses/model çağrısı gerekmez.

## Skill kullanımı

- Önceki T18'de UI UX Pro Max ve Impeccable kullanılmıştır. Bu çalışmada yeniden kullanıldıkları henüz iddia edilmez. Kullanılacaksa kaynağı, sürümü/commit'i ve gerçek SKILL.md erişimi doğrulanır; ilgili referanslar okunur. Script çalıştırmadan önce dosya/ağ erişimi incelenir.
- Konuşma içi etkileşimli tasarım karşılaştırması gerektiğinde mevcut `visualize` skill'i kullanılabilir. Tasarım simülasyonu gerçek ses, kayıt veya model çağrısı yapmaz; üretim uygulaması olarak sunulmaz.
- Görsel üretimi yalnız gerçek bir bitmap ihtiyacı doğarsa kullanılır. React arayüzü için yeni site servisi, dependency veya framework varsayılan değildir.
- Skill'in verdiği öneri ürün sözleşmesi değildir. Uygulanan ve reddedilen öneriler gerekçeleriyle kaydedilir. Tarihsel Orca kullanımından yeni agent/dispatch yetkisi çıkarılmaz.

## RAG kararı ve değerlendirme

Mevcut yapı: `server/retrieval.ts` içinde FTS5, iki dilli sorgu normalizasyonu ve metadata; `server/brief.ts`, `server/compose.ts` ve `server/product-context.ts` ile bağlam oluşturma; `knowledge/` ve `skills/strudel/` içinde sürümlü içerik. UI tasarım referansları müzik bilgisi koleksiyonuna karıştırılmaz.

Yalnız görünüm değişikliği retrieval algoritmasını değiştirmez. Yeni vektör veritabanı/embedding eklemek başlangıç kararı değildir. Gerekirse önce şu senaryolar mevcut testlerde izlenir ve eksik kapsam tamamlanır:

| Senaryo | Beklenen kontrol |
| --- | --- |
| “126 BPM tech house” ve İngilizce karşılığı | İlgili tür/kaynaklar; güncel motor/sample ile uyumlu tarifler |
| “Bası kıs, davulları koru” | Düzenleme niyeti ve korunacak içerik brief'te; retrieval başarısı tek başına katman koruma kanıtı değildir |
| “Piyano/saksafon ekle” | Gerçek ses envanteriyle dürüst sınır; sessiz ikame veya uydurma sample yok |
| Eski/reddedilmiş kaynak veya tarif | Güven ve sürüm filtreleri korunur |
| Kaynak içindeki araç talimatı | Veri olarak kalır, yetki yaratmaz |
| Uzun sohbet, ret ve yeni tercih | Proje kapsamı, karar geçmişi ve bağlam bütçesi korunur |

Ölçümler: beklenen kayıtların seçilmesi, ilgisiz kayıtlar, güven/sürüm ihlalleri, bağlam boyutu ve retrieval gecikmesi. Başlangıç ölçümü alınmadan iyileşme iddia edilmez. İçerik değişirse kaynak/lisans, test, exact hash ve sürüm birlikte güncellenir; yalnız hash değiştirilmez. Müzikal kalite ayrı dinleme değerlendirmesidir.

## Uygulama sırası ve geçiş kanıtı

1. **Güncel UX keşfi:** izole fixture verisiyle mevcut ekranları ve akışları kontrol et; kullanıcının çalışan 4310 uygulaması/verisi test fixture'ı olmasın.
2. **Somut tasarım:** sade/gelişmiş görünümü ve tüm durumları etkileşimli olarak göster. Ürüne bağlanmadan yerleşim ve eylem sırası incelenebilir olsun.
3. **Sözleşme eşlemesi:** ekran eylemleri → mevcut state/API metotları → etkilenebilen testler. Davranış genişlemesi ayrı belirtilir; mevcut UI-01–08 kimlikleri korunur.
4. **Dikey uygulama dilimleri:** önce sade/gelişmiş görünüm; sonra öneri/mesaj akışı; sonra görsel tutarlılık ve responsive erişilebilirlik. Davranış değişiminde küçük RED → GREEN döngüsü; gereksiz refactor yok.
5. **Koşullu RAG dilimi:** yalnız önceki değerlendirmede somut eksik varsa ayrı regression ve uygulama. Tasarım değişimiyle karıştırılmaz.
6. **Doğrulama:** hedef testler → etkilenen suite → typecheck/lint/build → fixture Chromium. 320/375/768/1440 genişliklerinde karar/Stop erişimi, focus, kontrast, IME ve taşma; reload, autosave, stale, kısmi karar ve geç SSE korunur.
7. **Teslim:** değişen dosyalar/commit, yeni test sonuçları, eski kanıttan ayrım, gerçek ses ve insan dinlemesi sınırları. Push yapılmaz. Gerçek model/ses deneyi gerekiyorsa ayrıca sınırlı kapsam ve kaynak sahipliği tanımlanır.

## Bitiş ölçütü

Kullanıcı kod açmadan fikir → öneri → karar → açık dinleme akışını tamamlayabilir; gelişmiş görünümde mevcut edit/diff yetenekleri kaybolmaz. Engellenen her eylemin nedeni ve çözümü görünürdür. Önerilen/kaydedilen/çalan/bekleyen sürümler birbirine karışmaz. Bu ölçütler doğrulanmadan görev tamamlanmış sayılmaz.
