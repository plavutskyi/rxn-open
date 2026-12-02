---
{
  "slug": "what-a-trade-costs-on-rxn",
  "locale": "tr",
  "of": "ed4bff8af380691b",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:35:01Z"
  },
  "title": "RXN’de bir işlemin maliyeti: tıklamadan önce görürsünüz",
  "description": "RXN ücreti, Hyperliquid’in kendi ücretinin üstüne eklenir. Emir paneli, büyüklüğünüze göre emir defterini tarar ve imzalamadan önce toplam fiyatı gösterir.",
  "lead": {
    "value": "2 baz puan",
    "label": "çoğu piyasada RXN ücreti"
  },
  "imageAlt": null,
  "corrections": []
}
---
RXN’deki her emir Hyperliquid’e gider ve orada sonuçlanır. Hyperliquid’in ücretini, üstüne de RXN ücretini öder. İmzalamadan önce emir paneli, emrin büyüklüğünüzdeki toplam fiyatını gösterir: hangi fiyattan gerçekleşeceğini, bunun orta fiyattan ne kadar uzak olduğunu ve iki ücreti.

```figures
2 baz puan | çoğu piyasada RXN ücreti
0,5 baz puan | büyüme modundaki HIP-3 piyasalarında
%0,045 | Hyperliquid’in ana vadeli işlemlerdeki temel taker ücreti
```

## İki ücret

**Hyperliquid’in ücreti.** Ana vadeli işlemlerinde ücret tarifesi taker için %0,045, maker için %0,015’ten başlar ve hesap daha fazla işlem yaptıkça düşer. HIP-3 piyasalarının, deployer’larıyla birlikte belirlenen kendi oranları vardır. Emir paneli her piyasada sizin kendi oranınızı kullanır.

**RXN ücreti.** Kripto ve standart piyasalarda 2 baz puan (%0,02), büyüme modundaki HIP-3 piyasalarında ise 0,5 baz puan (%0,005); büyüme modunu her piyasa için o piyasanın deployer’ı belirler. Sizin verdiğiniz sadece maker limit emir RXN ücreti ödemez. Takip veya kademeli emir, beklettiği her sadece maker emirde 1 baz puan öder; piyasanın kendi oranı daha düşükse onu.

## Örnek hesap

Bir kripto vadeli işleminde, Hyperliquid’in temel oranıyla $10.000’lık bir piyasa emri: Hyperliquid’in ücreti $4,50, RXN’inki $2. Toplamda, kayma öncesi $6,50. Emir paneli, emrin defterden geçerken kaybedeceği tutarı da ekler; böylece gördüğünüz rakam, o anda ödediğiniz rakamdır.

## Toplam fiyat nasıl hesaplanır

“Toplam”, büyüklüğünüz için canlı emir defterini seviye seviye tarar: ortalama gerçekleşme fiyatı, bunun orta fiyata uzaklığı, sizin oranınızla Hyperliquid ücreti ve RXN ücreti. Bekleyen bir limit emirde kayma sayılmaz ve maker ücreti alınır. Hyperliquid’in her iki tarafta gösterdiği 20 seviye büyüklüğü dolduramıyorsa, emir paneli tahmin yürütmek yerine “defter çok sığ” der.

```details Ücret nasıl onaylanır
Cüzdanınız RXN ücreti için bir kez bir tavan onaylar: 5 baz puan. Hyperliquid onayladığınızdan fazlasını asla almaz. Ardından her emir kendi piyasasının oranını taşır. Bu onay olmadan emirler RXN ücreti olmadan gider: ücret yüzünden asla reddedilmezler.

Hyperliquid builder ücretini gerçekleşme başına değil, emir başına alır. Bekleyen bir limit emir maker olarak gerçekleşse bile RXN ücretini öder; yalnızca sizin verdiğiniz sadece maker emir kesinlikle ücret ödemez.
```
