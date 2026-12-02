---
{
  "slug": "how-to-buy-yes-or-no-on-rxn",
  "locale": "tr",
  "of": "e6dc88d2d8f7c351",
  "translated": {
    "by": "RXN",
    "at": "2026-11-17T22:28:00Z"
  },
  "title": "RXN’de bir tahmin piyasasında Evet ya da Hayır nasıl alınır",
  "description": "Bir etkinlik seç, Evet ya da Hayır’ı seç, bir tutar yaz ve al; Hyperliquid’in kendi sonuç piyasalarında, kendi hesabında. Gerçek ekranlarda beş adım.",
  "lead": null,
  "imageAlt": "Koyu arduvaz üzerinde kenarı üstünde dönen sade bir madeni para, RXN’nin tahmin etkinliklerinin yanında.",
  "corrections": []
}
---
Bu derste bir sonuç üzerine, örneğin bir tarihteki fiyat ya da bir maç için, Hyperliquid’in kendi tahmin piyasalarında, kendi hesabında Evet (Yes) ya da Hayır (No) alırsın.

Bir pay, tarafı kazanırsa $1 öder, kaybederse hiçbir şey; yani kaybedebileceğin şey ödediğindir.

```step predict-open predict-open-phone
RXN’nin üstünden Tahminler’i aç. | Tahminler ile RXN’nin üstü, işaretli (1).
```

```step predict-event
İşlem yapmak istediğin etkinlikte Aç’a bas. | Etkinlikler, en üstteki etkinlikte Aç işaretli (2).
```

Bir karttaki şans piyasanın fiyatıdır, bir öngörü değil: bir payın fiyatı, $1’a kadar, piyasanın verdiği şans olarak okunur.

```step predict-side predict-side-phone
Bilette Yes ya da No seç. | Yes ve No ile bilet, işaretli (3).
```

```step predict-amount predict-amount-phone
Tutarı yaz ve al düğmesine bas. | Tutar, satır ve al düğmesiyle bilet, işaretli (4).
```

Düğmenin üstündeki satır, tutarın kaç pay aldığını ve tarafın kazanırsa ne kazandıklarını söyler; alış ücretsizdir.

```step predict-review
Payları ve fiyatı kontrol et, sonra incelemede al düğmesine bas. | Al düğmesiyle inceleme, işaretli (5).
```

Payların Hyperliquid hesabında durur: Portföy → Tahminler altında bulabilirsin, her satır etkinliği senin tarafında açar. Orada Hepsini sat ile o anki fiyattan sat ya da bekle: Hyperliquid sonucu hesabında kendisi öder. Alış fiyatında $10’dan az eden paylar hemen satılamaz, çünkü Hyperliquid’in en düşük emri $10’dur: sonuca kadar tut ya da biletin söylediği fiyattan limitle sat.

Telefonda: Tahmin, ekranın altında bir sekmedir. Bir etkinlikte Yes ve No da altta durur ve bilet aynı tutar ve düğmeyle bir sayfa olarak açılır.

```details Ücretler, ödeme ve sayılar
- Kazanan bir pay $1 öder, kaybeden hiçbir şey ödemez. Kaldıraç ve likidasyon yoktur.
- Alış ücretsizdir: Hyperliquid RXN’e yalnızca satıştan öder, bu yüzden RXN likidite alabilecek bir satıştan %0,02 alır, sadece maker (post-only) bir Limit’ten hiçbir şey almaz. Bir satış ve kazanan bir ödeme Hyperliquid’in spot ücretini öder.
- Paylar spot USDC’nden ödenir. Yetmezse bilet, cüzdanında tek imzayla USDC’yi perp’lerden spota aktarmayı önerir; para Hyperliquid hesabında kalır.
- Piyasa, defterin fiyatlarından, incelemede gösterilen fiyattan kötü olmadan alır. Limit kendi fiyatını deftere koyar.
- Sığ bir defter haberlerle hızlı hareket edebilir; makas genişken RXN Sığ piyasa yazar.
- Polymarket, Kalshi ya da başka bir platformda AGG üzerinden ödenen bir kart AGG ile işlem görür: önce cüzdanınla giriş yapar ve AGG hesabını doldurursun. RXN, AGG ile bir alımdan %0,5 alır ve bir AGG emri ücretler dahil en fazla $25 harcar.
- Tahmin piyasaları senin için kısıtlıysa yerel kurallara uymak senin sorumluluğundur.
```

```wrong Ne ters gidebilir
Düğme al yerine spota aktar diyor | Paylar spot USDC ile ödenir: düğmeye bas, cüzdanında bir kez imzala, sonra al.
Bilet tutarın Hyperliquid minimumunun altında olduğunu söylüyor | Tutarı $10’un biraz üstüne çıkar: tam paylar emir fiyatında en az $10 etmeli.
Bir taraf fiyatı yerine Sığ gösteriyor | O tarafta az emir var: etkinliğin altındaki Emir defteri’ni aç ya da kendi fiyatınla Limit kullan.
```

## Sayılar nereden geliyor

[RXN belgeleri: tahminler](https://rxn.gg/docs/predictions) ve [RXN belgeleri: tahmin ücretleri](https://rxn.gg/docs/predictions#hip4). Bu ders RXN’nin nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
