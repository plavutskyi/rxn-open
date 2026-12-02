---
{
  "slug": "how-to-set-a-take-profit-and-a-stop-loss-on-rxn",
  "locale": "tr",
  "of": "5867009a7b0ee64f",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "RXN’de kâr al ve zarar durdur nasıl konur, işlem riske göre nasıl boyutlanır",
  "description": "Kaybetmeyi kabul ettiğiniz tutarı girin, kâr al ve zarar durdur fiyatlarını koyun, büyüklüğü emir paneli hesaplasın. Sonra elinizdeki pozisyona tamamı ya da parçalı çıkışlar koyun.",
  "lead": null,
  "imageAlt": "Gece göğünde açılı duran RXN emir paneli: kâr al ve zarar durdur ile riske göre bir büyüklük ve grafikteki çizgileri.",
  "corrections": []
}
---
Bu derste bir işlemi, stopunda kabul ettiğiniz zarara göre boyutlandırıyor ve açılmadan önce kâr al ile zarar durdur koyuyorsunuz. Sonra elinizde zaten olan bir pozisyona çıkışlar koyuyorsunuz.

Risk tutarı ile ne kadar kaybedebileceğinizi söylersiniz, emir paneli de büyüklüğü zarar durdurunuzdan hesaplar.

```step exit-risk
Emir panelinin en üstündeki Gelişmiş’e, sonra Risk tutarı’na basın ve kaybetmeyi kabul ettiğiniz tutarı girin. | Gelişmiş ve Risk tutarı seçili, Kaybedilebilir girilmiş emir paneli, işaretli (1).
```

```step exit-prices
Kâr alı TP’ye, zarar durduru SL’ye girin. | Girilmiş TP ve SL, her biri fiyata uzaklığıyla, işaretli (2).
```

İki fiyat da emirle birlikte, açtığı kısım için gider.

```step exit-line
Düğmenin üstündeki büyüklüğü ve stoptaki zararı okuyun, sonra düğmeye basın. | Büyüklük ve SL’deki zarar satırı ile düğme, işaretli (3).
```

```step exit-position
Elinizdeki bir pozisyonun satırında TP/SL ekle’ye basın. | Bir BTC long’unda TP/SL ekle ile Pozisyonlar, işaretli (4).
```

```step exit-parts
Tamamı veya Parçalı’yı seçin, fiyatları girin ve Ayarla’ya basın. | Parçalı TP/SL penceresi: yarım yarım iki kâr al, işaretli (5).
```

Telefonda işlem ekranının altındaki Long veya Short’a basın: aynı emir paneli bir sayfa olarak açılır ve her pozisyonun kartında kendi TP/SL’si vardır.

```details Risk tutarı işlemi nasıl boyutlar, ve sayılar
- **Risk tutarı**, zarar durdurunuz kendi fiyatından gerçekleşirse kaybedeceğinizdir: stopa kadar olan hareket ve iki ücret. Emir paneli onu bir büyüklüğe çevirir, düğmenin üstündeki satır da stopta ne kaybedeceğinizi söyler.
- **Marjin**, ücretler dahil koyduğunuz USDC ile boyutlar; **Büyüklük** coin cinsindendir.
- **Parçalı**, bir pozisyona en fazla 5 kâr al veya stop koyar, payları toplamda %100 eder. Pozisyon satırındaki Daha fazla altında Başabaş, stopu girişinize artı iki ücrete taşır.
- **Ücretler**: kâr al ya da stop, bir kapanış gibi RXN’in %0,02’sini öder.
- **Maliyet kontrolü**: iki yönlü ücretler, fiyat etkisi ve bir günlük fonlama marjinin %10’undan fazlasını alacaksa emir paneli reddeder ve daha düşük kaldıraç ister.
- Stopunuzun arkasında, bir pozisyonun likide edilebildiği her yerde varsayılan olarak açık olan Guard durur.
```

```wrong Neler ters gidebilir
Emir paneli, riske göre büyüklük için bir Zarar Durdur girmenizi söylüyor | Zarar durdurunuzu SL’ye girin: Risk tutarı büyüklüğü ondan hesaplar.
Emir paneli, ücretlerin ve bir günlük fonlamanın marjinden çok fazla alacağını söylüyor | Kaldıracı düşürün: aynı maliyetler o zaman marjinin daha küçük bir payı olur.
Stop, kendi fiyatından daha uzakta gerçekleşti | Stop bir sonraki mevcut fiyattan gerçekleşir: hızlı bir piyasada daha küçük büyüklükle işlem yapın.
```

Stop fiyatını vaat etmez: onun ötesine bir boşluk, koyduğunuz Risk tutarından fazlasına mal olabilir.

## Rakamlar nereden geliyor

[RXN belgeleri: emirler](https://rxn.gg/docs/trading#orders) ve [RXN belgeleri: pozisyon araçları](https://rxn.gg/docs/tools#position). Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
