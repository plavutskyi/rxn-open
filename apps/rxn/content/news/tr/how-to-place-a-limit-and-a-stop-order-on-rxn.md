---
{
  "slug": "how-to-place-a-limit-and-a-stop-order-on-rxn",
  "locale": "tr",
  "of": "b16759add6ed4430",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "RXN’de limit emir ve stop emir nasıl verilir",
  "description": "Limit ile kendi fiyatınızdan girin, stop ile bir tetikte hareketi yakalayın ve ikisini de grafiğin altında iptal edin. Gerçek ekranlarla dört adım.",
  "lead": null,
  "imageAlt": "Gece göğünde açılı duran RXN terminali: grafikte ve Emirler sekmesinde bekleyen bir limit ve bir stop.",
  "corrections": []
}
---
Bu derste fiyatınızı bekleyen bir limit emir ve bir tetikte çalışan bir stop emir veriyorsunuz. Sonra onları grafiğin altında buluyor ve birini iptal ediyorsunuz.

Piyasa emri, defterdeki en iyi fiyatlardan hemen gerçekleşir. Limit fiyatınızı bekler, stop ise fiyatın tetiğinize ulaşmasını bekler.

```step limit-price
Emir panelinin en üstündeki Gelişmiş’e, sonra Limit’e basın ve fiyatınızı girin. | Gelişmiş ve Limit seçili, fiyatı girilmiş emir paneli, işaretli (1).
```

Altındaki GTC, emri gerçekleşene ya da siz iptal edene kadar tutar. Orta, alana defterin ortasını koyar.

```step limit-send
Tutarı girin ve emir panelinin altındaki düğmeye basın. | Tutar, düğmenin üstündeki satır ve düğme, işaretli (2).
```

Düğmenin üstünde emir paneli, göndermeden önce büyüklüğü, likidasyon fiyatını ve maliyeti gösterir.

```step limit-stop
Stop’a basın, tetiği girin ve Piyasadan veya Limitten’i seçin. | Stop seçili, tetik girilmiş ve nasıl gerçekleşeceği, işaretli (3).
```

Sonra tutarı girip limitte olduğu gibi düğmeye basın. Alış stopu fiyatın üstünde, satış stopu altında bekler.

```step limit-orders
Grafiğin altındaki Emirler’i açın ve bir emri iptal etmek için ×’e basın. | Bir stop ve bir limit ile Emirler sekmesi, stopun × düğmesi işaretli (4).
```

Bekleyen her emir grafikte de kendi × düğmesiyle bir çizgi olarak durur.

Telefonda işlem ekranının altındaki Long veya Short’a basın: aynı emir paneli bir sayfa olarak açılır, Piyasa’nın yanında Limit ve Stop ile.

```details Her emir ne yapar, ve sayılar
- **Piyasa** defterdeki en iyi fiyatlardan, orta fiyatın %2’si içinde hemen gerçekleşir. Orada gerçekleşmeyen iptal edilir.
- **Limit** fiyatınızda bekler. **GTC** gerçekleşene ya da siz iptal edene kadar bekler, **IOC** şimdi gerçekleşebileni gerçekleştirir ve gerisini iptal eder, **Sadece maker** ise yalnızca defterde durur ve hiç almaz.
- **Stop**, işaret fiyatı tetiğinize ulaştığında piyasa emrine dönüşür ya da **Limitten** ile fiyatınızda bir limit emre.
- **Sadece azalt** bir pozisyonu yalnızca küçültebilir, asla açamaz ya da ters çeviremez.
- **Ücretler**: RXN defterden alabilecek bir emirden %0,02 alır, GTC limitten de. Sizin koyduğunuz sadece maker emir RXN’e ücret ödemez.
- Hyperliquid $10’ın altındaki emri almaz.
```

```wrong Neler ters gidebilir
Emir paneli, bu fiyatta sadece maker emrin hemen gerçekleşeceğini söylüyor | Fiyatı defterden uzaklaştırın: almak için en iyi satışın altına, satmak için en iyi alışın üstüne.
Emir paneli, tetik fiyatının fiyatın yanlış tarafında olduğunu söylüyor | Alış stopu fiyatın üstünde, satış stopu altında bekler.
Bir stop tetiğinden daha kötü bir fiyattan gerçekleşti | Piyasadan seçeneğinde bir sonraki mevcut fiyattan gerçekleşir ve hızlı bir piyasada bu uzak olabilir. Limitten fiyatı sınırlar, ama emir gerçekleşmeyebilir.
```

Stop fiyatını vaat etmez, limit de gerçekleşmeyi vaat etmez.

## Rakamlar nereden geliyor

[RXN belgeleri: emirler](https://rxn.gg/docs/trading#orders) ve [RXN belgeleri: işlemlerde RXN ücreti](https://rxn.gg/docs/fees#rxn). Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
