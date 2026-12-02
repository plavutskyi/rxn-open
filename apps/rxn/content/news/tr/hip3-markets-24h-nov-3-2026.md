---
{
  "slug": "hip3-markets-24h-nov-3-2026",
  "locale": "tr",
  "of": "398a22133e4bf7d7",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:35:01Z"
  },
  "title": "HIP-3 piyasaları bir günde yaklaşık $4,5 milyar hacim yaptı, petrol başı çekti",
  "description": "3 Kasım 15:35 UTC’ye kadarki 24 saatte Hyperliquid’in 167 HIP-3 piyasası yaklaşık $4,5 milyar hacim yaptı: tüm vadeli hacmin %43’ü. Zirvede ham petrol.",
  "lead": {
    "value": "$4,5 milyar",
    "label": "24 saatte HIP-3 hacmi"
  },
  "imageAlt": null,
  "corrections": []
}
---
3 Kasım 2026, 15:35 UTC’ye kadarki 24 saatte Hyperliquid’in 167 HIP-3 piyasası yaklaşık $4,5 milyar hacim yaptı. Hyperliquid’in ana vadeli piyasaları aynı saatlerde yaklaşık $6,0 milyar hacim yaptı; böylece oradaki tüm vadeli hacmin %43’ünü HIP-3 taşıdı.

```figures
$4,5 milyar | 24 saatte HIP-3 hacmi
%43 | Hyperliquid’deki tüm vadeli hacim içindeki payı
$4,4 milyar | HIP-3 açık pozisyonu
```

## Günün lideri petrol

En yoğun HIP-3 piyasası, yaklaşık $580 milyon işlem hacmiyle ham petrol (WTI) oldu. Onu yaklaşık $470 milyon ile Brent petrol, ardından yaklaşık $380 milyon ile endeks vadelisi `XYZ100` izledi. Listenin daha aşağısında gümüş yaklaşık $190 milyon işlem gördü.

Bu piyasalar hisseler, endeksler, emtialar ve dövizler üzerine sürekli vadeli işlemlerdir; builder’lar bunları HIP-3 kapsamında kurar. 7/24 işlem görürler. Dayanak varlıkları listeleyen borsalar kapalıyken fiyat emir defterinden gelir ve dayanak varlığın açıldığı fiyattan uzaklaşabilir.

## Yöntem

- **Kaynak.** Hyperliquid’in açık API’si: önce HIP-3 dex’lerinin listesi, ardından `metaAndAssetCtxs` üzerinden her piyasanın günlük verisi.
- **Zaman.** 3 Kasım 2026, 15:35 UTC’de tek bir okuma. Hacim, API’nin o anda verdiği kayan 24 saatlik hacimdir.
- **Hacim.** Nominal, dolar cinsinden. Açık pozisyon, her piyasanın işaret fiyatı üzerinden hesaplanır.
- **Yuvarlama.** İki anlamlı basamak.

```details Rakamların söylemedikleri
Kayan 24 saat bir takvim günü değildir; tek bir okuma da bir eğilim değildir: başka bir saat başka rakamlar verir.

Hacim açık pozisyon değildir ve ikisi de fiyatların bundan sonra nereye gideceğini söylemez.
```
