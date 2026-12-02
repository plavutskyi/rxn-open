---
{
  "slug": "how-to-check-your-account-risk-and-run-a-stress-test",
  "locale": "tr",
  "of": "cf9fed2c06a39466",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:52:45Z"
  },
  "title": "RXN’de tüm hesabınızın riskini kontrol etme ve stres testi yapma",
  "description": "Portföy’deki tek kart işlem yaptığınız her platformu sayar: ilk likidasyondan önce fiyatların ne kadar hareket edebileceği, sınıfa göre varlıklarınız ve bir stres testi.",
  "lead": null,
  "imageAlt": "Gece gökyüzünde açılı duran RXN Risk kartı: ilk likidasyona kadarki pay, stres testi ve sınıfa göre maruziyet.",
  "corrections": []
}
---
Bu derste tüm hesabınızın riskini tek ekranda okuyorsunuz: herhangi bir şey likide edilmeden önce fiyatların ne kadar hareket edebileceği, sınıfa göre neler tuttuğunuz ve tüm fiyatların ya da tek bir sınıfın hareketinin ne yapacağı.

Kart Hyperliquid’deki ve her HIP-3 platformundaki pozisyonlarınızı sayar, bu yüzden açık pozisyonları olan bağlı bir cüzdan gerekir.

```step risk-mark
Terminalin üstünde hesabınızı açın ve değerinin altındaki risk satırına basın. | Risk etiketi, rakamı ve Portföyde risk bağlantısıyla hesap menüsü, (1) ile işaretli.
```

```step risk-room
İlk rakamı okuyun: ilk likidasyondan önce fiyatların ne kadar hareket edebileceği. | Risk kartının üstü: “İlk likidasyona kadar” ve oraya varmak için neyin hareket etmesi gerektiği, (2) ile işaretli.
```

```step risk-stress
Stres testinde “Ne hareket ediyor” ve “Ne kadar” seçin. | Bir sınıf ve bir hareket seçili stres testi ve bunun neyi değiştirdiği, (3) ile işaretli.
```

```step risk-positions
Pozisyona göre bölümünde likidasyona en yakın pozisyonu bulun. | Pozisyona göre, likidasyona en yakın pozisyon (4) ile işaretli.
```

```details Etiket ne diyor ve nasıl hesaplanır
- **Pay var**: %20’lik bir hareket içinde likidasyon yok. **Dikkat**: %20 içinde bir likidasyon var. **Likidasyona yakın**: %5 içinde.
- **İlk rakam**, herhangi bir şeyi likide eden en küçük harekettir: tek başına bir piyasa, birlikte bir sınıf ya da birlikte tüm fiyatlar. Altındaki satır hangisi olduğunu söyler.
- **Stres testi** tüm fiyatları ya da tek bir sınıfı %5, %10 veya %20 aşağı ya da yukarı hareket ettirir: Değişim, Sonraki hesap ve Likide edilir; bu fiyatlarda ve herhangi bir likidasyondan önce.
- **Çapraz pozisyonlar** platformlarının bakiyesini (birleşik hesapta tokenlarının bakiyesini) paylaşır ve birlikte likide edilir; izole bir pozisyon kendi marjiniyle durur.
- **Günlük fonlama**, bu saatin oranının 24 saatlik dolar karşılığıdır.
- **Portföy marjininde** likidasyon fiyatı yoktur: rakamın yerinde bir tire durur ve satır, aşıldığında Hyperliquid’in hesabı parça parça likide ettiği %95 marjin oranını belirtir.
- **Eksik**: bir platform ya da bir piyasanın koşulları yüklenmedi. Okunmayan hiçbir şey asla “Pay var” sayılmaz.
```

```wrong Neler ters gidebilir
Etiket “Eksik” diyor | Bir platform ya da bir piyasanın koşulları yüklenmedi. Portföy’ü bir dakika sonra yeniden açın: okunmamış hiçbir şey “Pay var” sayılmaz.
Kart “Hiçbir platformda açık pozisyon yok” diyor | Bağlı cüzdanın pozisyonu yok. İşlem yaptığınız cüzdan olduğunu kontrol edin.
Rakamın yerinde tire var ve etiket “Marjin oranına göre” diyor | Hesabınız portföy marjininde ve bunun likidasyon fiyatı yok: altındaki satırda marjin oranını okuyun.
```

Kart hareket etmiş fiyatlardaki olguları söyler, ne yapmanız gerektiğini değil. Bir likidasyon, pozisyonun arkasındaki tüm marjine mal olabilir ve fiyatlar bu karttaki her rakamın ötesine geçebilir.

## Rakamlar nereden geliyor

[RXN belgeleri: hesap genelinde risk](https://rxn.gg/docs/portfolio#risk) ve [Hyperliquid belgeleri: likidasyonlar](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations). Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
