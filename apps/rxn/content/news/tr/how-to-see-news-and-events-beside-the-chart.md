---
{
  "slug": "how-to-see-news-and-events-beside-the-chart",
  "locale": "tr",
  "of": "b9ab5a1a84f33dff",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:45Z"
  },
  "title": "RXN’de bir piyasanın haberlerini ve olaylarını grafiğin yanında görme",
  "description": "Grafiğin üstündeki tek satır bir piyasada neyin yeni olduğunu söyler: bilanço, enflasyon ya da istihdam verisi, listeleme, olağandışı fonlama. Gerçek ekranlarla dört adım.",
  "lead": null,
  "imageAlt": "Gece gökyüzünde açılı duran RXN terminali: grafiğin üstünde haber ve olay satırı ve açık akışı.",
  "corrections": []
}
---
Bu derste grafikten ayrılmadan bir piyasada neyin yeni olduğunu görüyorsunuz: ne bekleniyor, az önce ne oldu ve her olgu nereden geliyor. Gerçek’te ve Demo’da, cüzdanla ya da cüzdansız çalışır.

```step wire-line
Terminalde bir piyasa açın ve grafiğin üstündeki satırı okuyun. | NVIDIA’da terminal ve grafiğin üstündeki satır, (1) ile işaretli.
```

```step wire-feed
Akışı açmak için satıra dokunun. | Satırın altında açılan akış ve Yaklaşan bölümü, (2) ile işaretli.
```

```step wire-scope
Tuttuğunuz her piyasayı görmek için akışı Tüm pozisyonlarım’a geçirin. | Tüm pozisyonlarım seçili akış, (3) ile işaretli.
```

```step wire-source
Ayrıntılı’ya geçin ve kaynağını görmek için bir olguya dokunun. | Bir olgusu kaynağına kadar açılmış ayrıntılı akış, (4) ile işaretli.
```

```details Olgular nereden ve ne sıklıkla geliyor
- **Takvimden**: şirket bilançoları, enflasyon (TÜFE), istihdam ve Fed kararları, petrolde EIA ve OPEC+ tarihleri ve borsa tatilleri. Kriptoda bunlar yoktur, takvimde olduğu gibi.
- **Hyperliquid’den**: ilk 7 gününde olan bir piyasa, kapanmış haftanın en yükseğini aşan ya da en düşüğünün altına inen fonlama ve bir hissenin ya da endeksin bir günde $1 milyon işlem hacmiyle %5’i aşan hareketi.
- **RXN’den**: rxn.gg/news’te piyasa hakkında bir makale ve RXN editörünün okuduğu bir SEC başvurusu.
- **Ne zaman**: bilançolar akışa 7 gün önceden, tatiller 3 gün, diğer tarihler 2 gün önceden girer; yeni bir piyasa, bir SEC başvurusu ya da bir makale 7 gün kalır, geri kalanı 1 ile 3 gün arası. Satır önce bir gün içinde beklenen ya da olan şeyi gösterir ve sayfa açıkken akışı her 2 dakikada bir yeniden okur.
- **Tüm pozisyonlarım**: Demo hesabınızdan ya da cüzdanınızın hesabından, tuttuğunuz en fazla 8 piyasa.
- **Sade ya da Ayrıntılı**: sade cümleler ya da her olgunun tam saati ve türü. Olgular aynıdır.
- **Telefonda**: satır piyasa ile grafik arasında durur ve akış, Long ve Short’un üzerine oturan bir alt sayfa olarak açılır.
```

```wrong Neler ters gidebilir
Satırda Haberler ve olaylar ve bir sayı yazıyor | Piyasada bir gün içinde beklenen ya da olan bir şey yok. Sayı, akıştaki gelişme sayısıdır: Yaklaşan, Son gelişmeler ve Tüm pozisyonlarım’ı görmek için satıra dokunun.
Satırın yanında yarısı dolu bir halka duruyor | Bir kaynak bu sefer yanıt vermedi; satırın gösterdiği okundu. Satır kendiliğinden yeniden dener.
Haberler ve olaylar yarısı dolu bir halkayla ve sayısız duruyor | Hiçbir kaynak yanıt vermedi. Bir dakika bekleyin: grafik ve emir paneli her zamanki gibi çalışır.
```

Her satır, saati ve kaynağıyla bir olgudur; tavsiye ya da tahmin değildir. Bir bilanço ya da veri açıklaması fiyatı hızla hareket ettirebilir ve kaldıraçlı sürekli vadeli işlemlerde marjininizi kaybedebilirsiniz.

## Rakamlar nereden geliyor

[RXN belgeleri: grafiğin yanında haberler ve olaylar](https://rxn.gg/docs/markets#wire) ve [Nasdaq bilanço takvimi](https://www.nasdaq.com/market-activity/earnings). Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
