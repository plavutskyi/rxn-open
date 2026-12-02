---
{
  "slug": "how-to-show-your-trades-on-stream-with-obs",
  "locale": "tr",
  "of": "2d7530033a92585c",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:45Z"
  },
  "title": "RXN’in OBS katmanıyla işlemlerinizi yayında canlı gösterme",
  "description": "Terminalde hesabınızın bağlantısını oluşturun ve OBS’e ekleyin: yüzde olarak açık pozisyonlar, merdiven ve son işlemleriniz; büyüklükler ve cüzdan gizli kalır.",
  "lead": null,
  "imageAlt": "Gece gökyüzünde açılı duran RXN yayın katmanı; kartları, yayınladığı terminalin üzerine serilmiş.",
  "corrections": []
}
---
Bu derste hesabınızın canlı katmanını OBS’e ekliyorsunuz: yüzde olarak açık pozisyonlarınız, işlem yaptığınız piyasanın merdiveni ve son işlemleriniz.

Siz kapatmadıkça büyüklükler, dolarlar ve cüzdanınız gizli kalır. Bir bilgisayar ve bağlı bir cüzdan gerekir.

```step stream-button
Piyasanın yanındaki anten olan Yayın düğmesine basın. | Terminalin üstü ve piyasanın yanında Yayın, (1) ile işaretli.
```

```step stream-make
“Büyüklükleri, dolarları ve cüzdanı gizle” anahtarını açık bırakın ve “İmzala ve bağlantı oluştur” düğmesine basın. | “İmzala ve bağlantı oluştur” düğmesiyle Yayın modu penceresi, (2) ile işaretli.
```

```step stream-copy
Bağlantıyı kopyala düğmesine basın. | Ekranda gizli kalan bağlantınızın altındaki pencere ve Bağlantıyı kopyala, (3) ile işaretli.
```

```step stream-obs
OBS’te bir tarayıcı kaynağı ekleyin, bağlantıyı yapıştırın ve boyutunu ayarlayın. | OBS’in bir yayının üzerine çizdiği haliyle katman, (4) ile işaretli.
```

```step stream-off
Artık ihtiyacınız olmadığında Bağlantıyı kapat düğmesine basın. | Bağlantıyı kapat düğmesiyle pencere, (5) ile işaretli.
```

```details Katman neyi, ne sıklıkla gösterir ve ne gizli kalır
- **Boyut**: yatay yayın için genişlik 1920, yükseklik 1080; dikey yayın için genişlik 1080, yükseklik 1920. Arka plan şeffaftır: yayınınızın üzerinde yalnızca kartlar görünür.
- **Gizli**: “Büyüklükleri, dolarları ve cüzdanı gizle” açıkken görüntü piyasaları, yönleri ve yüzdeleri gösterir, emirlerinizi merdivende büyüklük olmadan işaretler ve işlem saatlerini dakikasına kadar verir. Kapalıyken büyüklükleri, dolarları, girişi, kaldıracı, tam saatleri ve kısa cüzdan adresini ekler.
- **Yine de size ulaştırabilecek olan**: Hyperliquid’in herkese açık işlem akışı her işlemin iki cüzdanını da adlandırır; bu yüzden katmandaki birkaç işlem piyasa, yön ve dakikaya göre eşleştirilirse yine de cüzdanınıza ulaştırabilir.
- **Kim neyi okur**: RXN’in sunucusu hesabınızı Hyperliquid’in herkese açık verilerinden adresiyle, anahtar olmadan okur ve katman ondan her 2 saniyede bir yeni görüntü ister. Bağlantının arkasındaki sayfa cüzdan adresinizi asla almaz.
- **Ne imzalıyorsunuz**: bu hesabın sizin olduğunu söyleyen sözcükler, başka hiçbir şey. İşlem yok, onay yok, gas yok.
- **Hesap başına tek bağlantı**: yenisi öncekini kapatır. Onu bir yayın anahtarı gibi kendinize saklayın: açan herkes aynı katmanı görür.
- **Yüzde**, bir pozisyonun komisyonlardan önceki teminat getirisidir; Pozisyonlar’daki gibi.
```

```wrong Neler ters gidebilir
Piyasanın yanında Yayın yok | Cüzdanınızı bir bilgisayarda bağlayın: katman orada oluşturulur ve telefonda Yayın yoktur.
Katman “Yeniden bağlanıyor…” diyor | RXN’in sunucusu Hyperliquid’in yanıtını bekliyor. Son görüntü ekranda kalır ve katman kendiliğinden devam eder.
Katman “Canlı · daha yavaş” diyor | Aynı anda çok sayıda katman canlı, bu yüzden her biri daha seyrek okunur. Görüntü yine de bu hızda hareket eder.
```

Katman hesabınızın ne yaptığını gösterir; izleyen hiç kimseye tavsiye değildir. Kaldıraçlı sürekli vadeli işlemlerde marjininizi hızla kaybedebilirsiniz, yayında olsun ya da olmasın.

## Rakamlar nereden geliyor

[RXN belgeleri: yayın modu](https://rxn.gg/docs/portfolio#stream), bağlantıyı OBS’e nasıl ekleyeceğinizle birlikte. Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
