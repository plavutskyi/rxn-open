---
{
  "slug": "how-to-set-up-a-grid-bot-on-rxn",
  "locale": "tr",
  "of": "7fd75f9d7170d6fd",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "RXN’de grid bot nasıl kurulur",
  "description": "Bir aralık, çizgiler ve emir başına dolar belirleyin, grid başlamadan neyi kaybedebileceğini okuyun, sonra onu başlatın ve durdurun. Gerçek ekranlarla beş adım.",
  "lead": null,
  "imageAlt": "Gece göğünde açılı duran RXN grid paneli: aralık, çizgiler, emir başına dolar ve üç sayı.",
  "corrections": []
}
---
Bu derste bilgisayarda bir grid kuruyorsunuz: bir aralık, çizgiler ve emir başına dolar. Sonra neyi kaybedebileceğini okuyor, onu başlatıyor ve durduruyorsunuz.

Grid, kendi Hyperliquid hesabınıza gerçek emirler koyar ve RXN açık olduğu sürece çalışır. Aynı panel Demo’da canlı fiyatlarla ve parasız çalışır: önce orada deneyin.

```step grid-open
Emir panelinin en üstündeki Gelişmiş’e, ardından emir türlerindeki Gelişmiş’e ve Grid’e basın. | Gelişmiş, Gelişmiş ve Grid seçili emir paneli, işaretli (1).
```

Üstündeki Long veya Short gridin yönünü belirler: long yönlü grid bir çizgide alır ve bir çizgi yukarıda satar, short yönlü grid bir çizgide satar ve bir çizgi aşağıda geri alır.

```step grid-form
Aralığı, çizgileri ve emir başına doları belirleyin. | Alt fiyat ve Üst fiyat, fiyatın çevresindeki aralıklar, Çizgi ve Emir başına, işaretli (2).
```

```step grid-numbers
Kaldıracı seçin ve altındaki üç sayıyı okuyun. | Kaldıraç ve üç sayı: Emirlerde, Çift başına ve Aralık dışı, işaretli (3).
```

Altlarında kırmızı bir satır çıkarsa kaldıracınız likidasyonu gridin stopundan önceye koyuyordur ve satır bunun hangi fiyatta olduğunu söyler. Satır kaybolana kadar kaldıracı düşürün.

```step grid-start
Grid başlat’a basın. | Sayıların altındaki Grid başlat, işaretli (4).
```

```step grid-stop
Bitirmek istediğinizde gridin panelindeki Gridi durdur’a basın. | Çalışan bir grid ve Gridi durdur, işaretli (5).
```

Gridi durdur, gridin emirlerini kaldırır. Elinde tuttuğu açık kalır, likide edilebiliyorsa Guard ile birlikte: onu Pozisyonlar’da kapatın.

Telefonda gerçek hesapta grid başlatılmaz: emir paneli, gerçek hesapta gridin bilgisayardan, Demo işlemde ise Botlar sekmesinden başlatıldığını söyler. Çalışan bir grid orada da görünür, kendi Gridi durdur düğmesiyle.

```details Grid nasıl işlem yapar, ve sayılar
- **Çizgi**: Alt fiyat ile Üst fiyat arasında 3 ile 41 arası, başlangıçta 11. Eşit $ veya Eşit % aralığı Ayrıntılar’dadır.
- **Emir başına**: Hyperliquid’in $10’ından başlayan herhangi bir tutar, her çizgide bu büyüklükte bir emir.
- **Kaldıraç**: piyasanın kendi üst sınırına kadar herhangi bir tam sayı, izole. 2 ile başlar.
- **Emirlerde**, gridin kurabileceği en büyük pozisyondur. **Çift başına**, kapanan bir çiftin iki ücretten sonra getirdiğidir. **Aralık dışı**, fiyat aralığı baştan sona geçerse gridin kaybedebileceği en fazla tutardır: stopunda ya da likidasyon önce gelirse o ana kadar gerçekleşen emirlerin marjini.
- **Ücretler**: her çizgi sadece maker’dır ve her gerçekleşme Hyperliquid’in maker ücretini ve RXN’in %0,01’ini öder.
- **Aralığın ötesinde**: uzak ucun ötesinde grid 15 dakika bekler, sonra aynı aralığı fiyatın çevresine kurar. Stopta önce pozisyonu kapatır, yeni aralığı yalnızca zarar sınırından kalanla kurar. Günde en fazla 6 kaydırma.
- **Kendi kendine durur**: zarar sınırında veya serbest marjin tabanında, ikisi de Ayrıntılar’da. Aynı anda en fazla 2 grid çalışır.
```

```wrong Neler ters gidebilir
Düğme BTC pozisyonunu kapat veya BTC emirlerini iptal et diyor | Grid, sizin pozisyonunuz ve emriniz olmayan bir piyasada başlar. Piyasayı boşaltmak için ona basın ya da başka bir piyasa seçin.
Panel, her çiftin adımının getirdiğinden fazla ücret ödeyeceğini söylüyor | Çizgiler birbirine çok yakın: daha az çizgi veya daha geniş bir aralık seçin.
Kırmızı bir satır, bir fiyatta likidasyonun stoptan önce geldiğini söylüyor | Kaldıracınız likidasyonu gridin stopundan önceye koyuyor: satır kaybolana kadar düşürün.
```

Sonuç; kapanan çiftleri, işaret fiyatından açık pozisyonu, fonlamayı ve her ücreti sayar. Aralığı boydan boya geçen bir trend, gridi zararda bir pozisyonla bırakır ve geçmiş sonuçlar hiçbir şey vaat etmez.

## Rakamlar nereden geliyor

[RXN belgeleri: grid](https://rxn.gg/docs/tools#grid) ve [RXN belgeleri: grid fiyatı izler](https://rxn.gg/docs/tools#grid-follow). Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
