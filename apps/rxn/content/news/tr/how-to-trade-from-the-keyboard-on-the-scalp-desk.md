---
{
  "slug": "how-to-trade-from-the-keyboard-on-the-scalp-desk",
  "locale": "tr",
  "of": "a3648d78fd79f8ef",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:11:00Z"
  },
  "title": "RXN’in Scalping masasında klavyeden işlem nasıl yapılır",
  "description": "Scalping düzenini açın, kısayolun göndereceği tutarı belirleyin, tek tıkla işlemi ve kısayolları açın, istediğiniz tuşu değiştirin. Gerçek ekranlarla beş adım.",
  "lead": null,
  "imageAlt": "Gece gökyüzünde açılı duran RXN Scalping masası: emir panelinin yanında scalper defteri, işlem akışı ve grafik.",
  "corrections": []
}
---
Bu derste Scalping masasını kuruyor ve klavyeden işlem yapıyorsunuz: bir kısayol ekrandaki piyasada çalışır ve emri hemen gönderir.

Hız, bir hatanın bedelini artırır. Kısayollar siz açana kadar kapalı kalır ve tek tıkla işlem olmadan hiçbir şey göndermez.

```step keys-view
Sağ üstteki Düzen menüsünü açın ve Scalping’i seçin. | Scalping görünümüyle Düzen menüsü, işaretli (1).
```

Emir defterinin yerini scalper defteri alır: her fiyattaki işlemler, defterin ne kadarının göründüğü ve altında büyük işlemlerin akışı.

```step keys-amount
Emir panelinde Gelişmiş’e basın ve bir kısayolun göndereceği tutarı yazın. | USDC cinsinden tutarla Gelişmiş emir paneli, işaretli (2).
```

```step keys-oneclick
Emir panelinin altındaki Tek tıkla işlem kutusunu işaretleyin. | Emir panelinin düğmesinin altında Tek tıkla işlem, işaretli (3).
```

```step keys-on
Soru işareti tuşuna basın ve Kısayollar açık kutusunu işaretleyin. | Kısayollar açık ile kısayol listesi, işaretli (4).
```

```step keys-change
Listede bir kısayola tıklayın, ardından onun yerine istediğiniz tuşa basın. | Listede yeni tuşunu bekleyen bir kısayol, işaretli (5).
```

Delete bir kısayolu siler. Scalping masasında başlığının altında liste masanın kendi tuşlarını gösterir.

```details Her tuş ne yapar ve frenler
- **B ve S** emir panelindeki tutarla takipli alım ya da satım başlatır, **C** onu durdurur. Kısayolla takip tutarı USDC veya coin cinsinden alır, asla Risk tutarı olarak değil.
- **F, R, E ve H** ekrandaki pozisyonu sıfırlar, çevirir, stopu başabaşa alır ve yarısını kapatır. **X** piyasanın emirlerini iptal eder.
- **Scalping masasında** Shift B ve Shift S bir piyasa emri gönderir; defter 1 saniyeden eskiyse emir reddedilir. Shift C pozisyonu kapatır, Shift X tüm emirleri iptal eder.
- **Tek tıkla işlem** grafikten, defterden ya da bir kısayoldan ikinci bir basış olmadan hemen gönderir. Sayfayı yenilediğinizde yeniden kapanır.
- **Scalp Guard** önemli anlarda sizi yavaşlatır: dakikada en fazla 30 emir, art arda 3 kayıptan sonra 5 dakikalık bir mola ve %0,1’in üzerindeki bir spread’e hiç emir yok.
- **Kısayollarınız** ve Kısayollar açık bu cihazda saklanır. Bir alana yazarken ya da bir pencere açıkken hiçbir kısayol çalışmaz.
```

```wrong Neler ters gidebilir
Kısayol işlem yapmak yerine bir satır gösteriyor | Tek tıkla işlem kapalı: emir panelinin altındaki Tek tıkla işlem kutusunu işaretleyin. Kısayol onsuz hiçbir zaman göndermez.
Kısayolla takip tutarı USDC veya coin cinsinden istiyor | Emir paneli Risk tutarına göre boyutlanıyor: Marjin’e ya da Büyüklük’e basın ve tutarı yazın.
Kısayol pozisyon olmadığını söylüyor | R, E ve H ekrandaki piyasanın pozisyonunda çalışır: önce pozisyon tuttuğunuz piyasayı açın.
```

## Rakamlar nereden geliyor

[RXN belgeleri: kısayollar ve scalping masası](https://rxn.gg/docs/tools#scalp) ve [RXN belgeleri: onaylar ve anahtarlar](https://rxn.gg/docs/trading#confirm). Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
