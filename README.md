# PanoLab — 3B Pano Tasarım Stüdyosu (Prototip)

Tarayıcıda çalışan, ücretsiz bir 3B pano / şalt dolabı tasarım uygulaması prototipi. EPLAN Pro Panel benzeri bir iş akışını (gövde → montaj plakası → ray/kanal → cihaz yerleşimi → kontrol → BOM ve delme verisi) saf HTML/CSS/JavaScript ve Three.js ile, kurulum ve derleme adımı olmadan sunar.

## Özellikler (bu sürümde çalışanlar)

- **3B gövde:** Genişlik / yükseklik / derinlik, montaj plakası, kapı görünürlüğü, plaka ızgarası
- **2B ön görünüm:** Dik izdüşüm, seçim, sürükleme, yakınlaştırma, ölçüm
- **Bileşen kütüphanesi:** DIN rayı, kablo kanalı ve 12 cihaz (otomat, sigorta, kontaktör, röle, PLC, güç kaynağı, motor sürücüsü, klemens, fan) — tamamı parametrik 3B model
- **Yerleşim:** Katalogdan ekleme, sürükle-bırak, ızgara adımına oturtma, 90° döndürme, kopyalama, silme, ok tuşlarıyla kaydırma, geri/ileri al
- **Kontroller:** Çakışma (AABB), plaka sınırı dışı, kapı derinliği aşımı; sahada kırmızı uyarı çerçevesi
- **Termal tahmin:** IEC 60890 yaklaşımıyla güç kaybı, yüzey alanı, iç sıcaklık ve gerekiyorsa fan debisi
- **Çıktılar:** Malzeme listesi (BOM) CSV, delme noktaları CSV, Excellon `.drl`, proje JSON
- **Kalıcılık:** Otomatik yerel kayıt (localStorage), JSON proje açma/kaydetme
- **Çevrimdışı:** Three.js r158 `js/vendor/three.min.js` içinde yerel olarak gelir; internet gerekmez

## Geliştirme aşamasında

- `js/portal.js`: Veri Portalı modülü (ürün verileri, 2B SVG/PNG ve 3B PNG/OBJ/STL indirme, özel ürün ekleme, JSON/URL içe aktarma, kalıcı ürün kütüphanesi) — modül ve katalog altyapısı hazır, arayüze bağlanması sürüyor.
- Sayfalar stüdyosu: 2B çizim sayfası, proje kapak sayfası ve sayfa şablonu tasarımcısı (planlanıyor).

## Çalıştırma

1. `index.html` dosyasını doğrudan tarayıcıda açın (çift tıklama yeterli), **veya**
2. Klasörde basit bir sunucu başlatın:

   ```bash
   python3 -m http.server 8137
   # tarayıcıda: http://localhost:8137
   ```

Açılışta örnek pano yüklenir; son çalışmanız tarayıcıda otomatik saklanır.

## Klavye kısayolları

| Tuş | İşlev |
| --- | --- |
| `R` | Seçili bileşeni 90° döndür |
| `Ctrl+D` | Kopyala |
| `Delete` | Sil |
| `Ctrl+Z` / `Ctrl+Y` | Geri al / İleri al |
| `F` | Görünümü sıfırla |
| `M` / `V` | Ölçüm aracı / Seçim aracı |
| `Ok tuşları` | Seçili bileşeni ızgara adımı kadar kaydır |
| `Ctrl+S` | Projeyi JSON olarak indir |

## Teknik notlar

- 1 sahne birimi = 1 mm. Gövde X/Y merkezli, Z arka duvardan (0) kapıya (D) uzanır.
- Montaj plakası ölçüsü: `W − 2·2 mm` × `H − 2·2 mm`; kapı önü boşluğu 5 mm.
- Termal hesap mühendislik tahminidir; sertifikalı bir ısı hesabı yerine geçmez.
- Klasör yapısı: `index.html`, `css/style.css`, `js/app.js`, `js/catalog.js`, `js/portal.js` (geliştiriliyor), `js/vendor/three.min.js`.

## Kapsam hakkında

Bu proje EPLAN Pro Panel'in birebir kopyası değildir; bağımsız geliştirilmiş, ücretsiz ve tarayıcı tabanlı bir prototiptir. Profesyonel üretim ortamları için sertifikalı çıktı, geniş ürün kütüphaneleri, makro/otomasyon ve veritabanı entegrasyonları zamanla eklenmelidir.
