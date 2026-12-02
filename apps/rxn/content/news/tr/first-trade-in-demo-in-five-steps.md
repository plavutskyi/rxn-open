---
{
  "slug": "first-trade-in-demo-in-five-steps",
  "locale": "tr",
  "of": "d6f9ee459c7c1aa9",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:45Z"
  },
  "title": "Demo’da ilk işleminizi beş adımda, bir stop ve bir planla yapma",
  "description": "Canlı fiyatlarda deneme parasıyla Demo’da beş adım: ilk işlem, bir stop, bir çıkış yolu, üç satırlık bir plan ve bir bot. Cüzdan yok, kayıt yok.",
  "lead": null,
  "imageAlt": "Demo’daki RXN terminali: emir panelinin üstünde beş adımlık yol kartı ve yanan iki satırı.",
  "corrections": []
}
---
Bu derste RXN’in Demo yolunu yürüyorsunuz: iki düğmeden bir botun izleyebileceği bir plana uzanan beş kısa adım, Hyperliquid’in canlı fiyatlarında $10.000 deneme parasıyla.

Cüzdan yok, kayıt yok. Her adım bir eylem ve nedenini anlatan bir satırdır ve terminalin ilgili kısmını yakar.

```step demo-path-trade demo-path-phone
Demo’yu açın, bir tutar seçin ve Long ya da Short’a basın. | Emir panelinin üstünde yolun ilk adımı: Long ve Short (1) ile işaretli, altlarındaki iki satır yanıyor.
```

```step demo-path-stop
Pozisyonunuza bir stop koyun. | Stop adımı: pozisyonun stopu yazılmış ve Ayarla (2) ile işaretli.
```

```step demo-path-exit
Pozisyonun yarısını, sonra kalanını kapatın. | Emir panelinin üstünde çıkış adımı ve pozisyondaki Kapat ile ½ kapat, (3) ile işaretli.
```

```step demo-path-plan
Planınızı yazın: neden girdiğinizi, nerede yanıldığınızı ve isterseniz nerede aldığınızı. | Planın fiyatları, altlarındaki satır ve Planı kaydet, (4) ile işaretli.
```

```step demo-path-bot
Planı tek cümleden bir bota verin ya da bir grid başlatın. | Tek cümleden bot düğmesiyle bot adımı, (5) ile işaretli.
```

```details Her adım size neyi gösterir
- **İlk işleminiz**: basmadan önce düğmelerin altındaki iki satır, bu pozisyonun en fazla ne kaybedebileceğini ve açmak için ne ödediğinizi söyler: Hyperliquid’in ücreti, RXN’in ücreti ve emir defterinin büyüklüğünüz için eklediği.
- **Stopunuz**: adım, pozisyonunuzun hangi fiyattan kapanacağını söyler. Bir pozisyonun likide edilebildiği her yerde Guard zaten likidasyondan önce durur; kendi stopunuz ise plandır.
- **Çıkış**: yarısını kapatmak sonucun bir kısmını sabitler, kalanı açık kalır. Aynı adım pozisyonunuzdaki fonlamayı dolar olarak gösterir.
- **Planınız**: önce neden girdiğiniz, yanında üç ışıkla: 1 saatte, 4 saatte ve bir günde trend; fiyatın yaptığı, tahmin değil. Sonra fiyatlar ve altlarında, stop tetiklenirse ücretler dahil neye mal olacağı. Henüz stop yokken “Nerede yanılıyorum”, likidasyonun hemen önündeki Guard fiyatından başlar ve altındaki satır, Guard’ın orada piyasa emriyle kapattığını ve bir sıçramada fiyatın onu geçerek dolabileceğini söyler. Guard fiyatının ötesindeki bir stop kaydedilmez. Planı kaydet stopu pozisyonunuza koyar, take’i ise yalnızca verdiyseniz.
- **Bot**: tek cümleden bir bot planınızın stopunu ve varsa take’ini alır; grid emir panelinde, telefonda ise Botlar’da başlar. Demo’daki botlar RXN açıkken çalışır.
- **Gezinme**: Geç bir adımı sonraya bırakır, beşli sıra herhangi bir adımı geri getirir ve çarpı yolu kalıcı olarak kapatır. Telefonda yol grafiğin altında bir alt sayfadır, böylece grafik ile Long ve Short görünür kalır.
```

```wrong Neler ters gidebilir
Emir panelinin üstünde yol yok | Yol, hiç cüzdan bağlanmamış bir cihazda Demo’da görünür. Çarpıyla kapatılınca kapalı kalır.
Planı kaydet kapalı kalıyor ve Guard hakkında bir satır var | Stopunuz Guard fiyatının ötesinde, bu yüzden Guard pozisyonu önce kapatırdı. Stopunuzu fiyata daha yakın koyun.
Stop belirlediğinizden daha kötü bir fiyattan doldu | Stop, fiyatınızda bir piyasa emrine dönüşür ve hızlı bir piyasada fiyat onu atlayabilir.
```

Yoldaki her şey deneme parasıdır: hiçbir emir Hyperliquid’e ulaşmaz.

Kaldıraçlı sürekli vadeli işlemlerde marjininizi hızla kaybedebilirsiniz. Yol, bu riski ilk kez gerçek parayla aldığınızda elinizde zaten bir stop, bir çıkış yolu ve bir plan olsun diye var. Beşi de bittiğinde bir cüzdan önerir; Demo hesabınız olduğu gibi kalır.

## Rakamlar nereden geliyor

[RXN belgeleri: Demo’da beş adım](https://rxn.gg/docs/start#path), [RXN belgeleri: işlem](https://rxn.gg/docs/trading) ve [Hyperliquid belgeleri: fonlama](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/funding). Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
