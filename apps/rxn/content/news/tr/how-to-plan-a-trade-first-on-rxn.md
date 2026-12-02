---
{
  "slug": "how-to-plan-a-trade-first-on-rxn",
  "locale": "tr",
  "of": "220ce4d91d7d6b54",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "RXN’de bir işlemi açmadan önce planlama: kurallarınız, trend ve stop",
  "description": "Kurallarım’da haftalık bütçe belirleyin, trendi Long ve Short’un altında okuyun, üç satırlık plan işlemi stopundan boyutlandırsın. Gerçek ekranlarla beş adım.",
  "lead": {
    "value": "%5",
    "label": "haftalık bütçeden: varsayılan olarak tek işlemin riski"
  },
  "imageAlt": "Gece gökyüzünde açılı duran RXN emir paneli: Kurallarım ve emir defterinin yanında üç satırlık bir plan.",
  "corrections": []
}
---
Bu derste sınırlarınızı bir kez belirliyor, fiyatın ne yaptığını okuyor ve üç satırlık bir planın bir sonraki işleminizi stopundan boyutlandırmasına izin veriyorsunuz.

Kurallarınız bu tarayıcıda cüzdanınız için saklanır ve buradaki hiçbir şey kendiliğinden işlem açmaz.

```step plan-rules plan-rules-phone
Emir panelinin düğmesinin üstündeki Kurallarım satırında Ayarla’ya basın. | Kurallarım ve Ayarla ile emir paneli, işaretli (1).
```

Telefonda alttaki Ben’i açın: Kurallarım orada bir kutucuktur.

```step plan-budget
Haftalık bütçenizi yazın ve Kaydet’e basın. | Haftalık bütçesi yazılmış Kurallarım ve Kaydet, işaretli (2).
```

Daha sıkı bir kural hemen, daha gevşek olanı pazartesiden itibaren geçerli olur. Kapatma, stoplar, Guard ve Panik her zaman çalışır.

```step plan-lights
Long ve Short’un altındaki Trend yönü ışıklarını okuyun. | Piyasanın trend ışıkları, işaretli (3).
```

```step plan-card
Planım satırında Ekle’ye basın, neden girdiğinizi seçin ve nerede yanılacağınızı ve nerede alacağınızı yazın. | Neden giriyorum, Nerede yanılırım ve Nerede alırım ile plan, işaretli (4).
```

```step plan-use
Büyüklüğü, stopu ve kâr alma seviyesini emir paneline koymak için Kullan’a basın. | Planın riski ve büyüklüğü ile Kullan, işaretli (5).
```

Üç satırın altında plan, stopta neyi riske attığınızı, büyüklüğü ve bu haftanın bütçesinden ne kaldığını söyler. Sonra her zamanki gibi Long’a veya Short’a basın: stop ve kâr alma emirle birlikte gider.

```details Plan nasıl hesaplar ve sarı satırlar
- **İşlem başına risk**, tek bir işlemin stopunda kaybedebileceği en fazla tutardır, ücretler ve kayma dahil. Boş bırakılırsa haftalık bütçenin %5’idir.
- **Büyüklük**, stoptaki riskinizden, iki ücretten ve her yönde %0,1 kaymadan gelir. Emirle yalnızca şimdiki plan gider: bastığınız anda defterin ortasından fiyatlanır ve 30 dakika dokunulmazsa baştan başlar.
- **Trend**, Hyperliquid mumlarının saatlikten günlüğe üç zaman diliminde yukarı, aşağı ya da yatay olmasıdır. Fiyatın ne yaptığıdır, bir tahmin değil.
- **Sarı satırlar uyarır, asla engellemez**: üç zaman diliminin hepsinde trende karşı bir işlem, Guard’ın bu piyasayı ve yönü 6 saatte 2 kez kapatması, günlük zarar sınırından sonra eklenen para, gece boyunca tutulan bir pozisyon.
- **Yalnızca planla** varsayılan olarak kapalıdır. Açıkken bir işlem yalnızca kendi piyasasının ve yönünün planıyla açılır, asla plandan büyük olmaz.
- **Haftalık bütçe**, cihazınızda pazartesiden itibaren kapanan işlemleri, ücretleri ve fonlamayı sayar. Bittiğinde yeni işlemler pazartesiyi bekler, kapatma yine çalışır.
```

```wrong Neler ters gidebilir
Emir panelinde Kurallarım ve Planım satırı yok | Cüzdanınızı bağlayın: kurallarınız ve planınız bir cüzdan için saklanır. Cüzdan olmadan emir paneli yalnızca trend ışıklarını gösterir.
Plan ne kadar riske gireceğinizi soruyor | Kurallarım’da haftalık bütçe belirleyin ya da riski planın kendi alanına yazın.
Long veya Short bekliyor, üstünde bir satır var | Satırı okuyun: Yalnızca planla önce bu yön için bir plan ister ya da bu haftanın bütçesi bitmiştir. Kapatma her zaman çalışır.
```

## Rakamlar nereden geliyor

[RXN belgeleri: Kurallarım](https://rxn.gg/docs/portfolio#my-rules) ve [RXN belgeleri: trend ve plan](https://rxn.gg/docs/portfolio#plan). Kurallar sizindir; RXN fiyatın ne yaptığını ve planın neyi riske attığını söyler. Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
