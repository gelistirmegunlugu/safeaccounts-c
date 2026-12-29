# SafeAccounts ilan görseli editörü

Steam XP / kart seti ilan görsellerini tarayıcıda hazırlayan Türkçe editör. İlk açılışta düzenlenebilir sarı 55K tasarımı gelir. Logo, yazılar, fırça, kartlar, folyo, şeritler, parıltılar ve bandın her parçası ayrı katmandır. Dosyalar tarayıcından çıkmaz; sunucu, hesap veya çerez yoktur.

![Referans, uygulama çıktısı ve 250 px önizleme](docs/karsilastirma/yan-yana-55K.png)

## Çalıştırma

```bash
npm install
npm run dev        # http://127.0.0.1:5273
npm test           # birim testleri
npx playwright install chromium webkit
npm run test:e2e   # Chromium + WebKit, üretim derlemesi üzerinde
npm run build      # dist/
```

`main` dalına her gönderimde `.github/workflows/pages.yml` testleri çalıştırıp GitHub Pages'e yayınlar.

## Kısa kullanım

- **XP / set:** `55000`, `55.000`, `55K` aynı değerdir. 1 set = 100 XP; tam bölünmeyen değerde set alanı gizlenir, yuvarlanmaz.
- **Seçim:** tıkla; grubun içine çift tıkla gir, Esc ile çık. Cmd+tık en içteki katmanı, Shift+tık birden çok öğeyi seçer.
- **Klavye:** oklar 1 px, Shift+ok 10 px, Cmd+Z / Shift+Cmd+Z, Cmd+D, Cmd+G.
- **Taşınabilir proje:** Proje menüsünden inen `.safeproje` dosyası görselleri, fontları ve maskeleri içerir. Otomatik kayıt yalnız o tarayıcıda durur; önemli tasarımlar için bu dosyayı sakla.
- **Toplu üretim ve ilan paketi:** Proje menüsündedir. Galeri 10 görselle sınırlıdır, toplu tasarım üretimi değildir.
- **Kurallar:** `itemsatis.rules.json` tek kaynaktır; uygulama içinden dosya yükleyip farkı görerek güncelleyebilir ve geri dönebilirsin. Kontroller yol göstericidir, site onayı anlamına gelmez.

## Tasarımın kaynağı

Geometri `layout.json` ve `reference-layout.json` içindedir; `scripts/calibrate_layout.py` üretir (elle düzenleme yerine betiği değiştir). İlk hâlleri `docs/layout.original.json` ve `docs/reference-layout.original.json` dosyalarındadır. Ekran ve dışa aktarma aynı çizim motorunu kullanır; PNG/JPG ekran görüntüsü değildir.

## Karşılaştırma görselleri

`docs/karsilastirma/` klasöründedir. `npm run dev` açıkken `node scripts/karsilastir.mjs` hepsini yeniden üretir.

| Dosya | İçerik |
| --- | --- |
| `yan-yana-55K.png`, `yan-yana-55.000.png`, `yan-yana-1000.png` | referans / gerçek çıktı / 250 px |
| `cikti-55K-*`, `cikti-55.000-*` | 1110×750 ve 1000×640 PNG |
| `paket-renkleri.png` | siyah, kırmızı, kobalt, gümüş, mor |
| `yazi-ve-logo-gizli.png` | bütün yazı ve logolar gizli; altta düzleştirilmiş reklam yok |
| `font-ornekleri.png` | Türkçe karakterler, bütün hazır fontlar |

Karşılaştırmada bulunup giderilenler: küçük başlık, sağa kayık kart yelpazesi, zeytinimsi şerit ve gölge, dikenli fırça kenarı, soluk tram, gümüş pakette okunmayan rakamlar, folyo kenarına taşan ve basık kalan 55.000.

Kalan farklar: referans 1568×1003, form önerisi 1110×750 olduğu için bant ve boşluk oranları biraz farklıdır. Fırça dokusu, kart yüzeyi ve tram referansın kopyası değil, benzer biçimde yeniden üretilmiş hâlidir. Tram noktaları referanstan biraz daha belirgindir.

## Test sonuçları (29 Aralık 2026)

- Birim testleri: 28/28.
- Tarayıcı testleri: 48/48 (24 senaryo × Chromium ve WebKit), 1440×900 ve 900×700.
- Kapsam: XP sınırları ve taşma ölçümü, fareyle taşıma/ölçekleme/döndürme, grup, hizalama, geri alma, bant konumları, dokuz tuval ölçüsü, tek şerit rengi, maske, şekiller, SVG temizliği, özel font, şablon, boş profilde proje açma, 10/11 görsel, WebP→JPG, toplu ZIP, kural güncelleme ve geri dönüş.
- WebKit aynı sahneyi yeniden çizdiğinde birkaç piksel 1/255, dokular baştan üretildiğinde en çok 5/255 oynayabilir; testler bu payı tanır.

## Eksikler ve sınırlar

- Özgün PSD/katman dosyası yoktu; yalnız `assets/foil.png` ve `assets/card.png` hazır görseldir.
- Gerçek Safari uygulamasında ve dokunmatik cihazda elle denenmedi; WebKit testi Playwright iledir.
- İtemSatış'ın okunamayan kural alanları uygulamada “Elle kontrol et” olarak görünür. Uygulama ilan yayımlamaz.

## Lisans ve markalar

Fontlar SIL OFL 1.1 altındadır; metinler `public/fonts/lisanslar/` içindedir. Steam adı ve logosu Valve Corporation'a aittir; bu proje Valve veya İtemSatış ile bağlantılı değildir. Referans ve ürün görselleri için ayrıca açık lisans verilmemiştir.
