---
{
  "slug": "hip3-weekend-volume-sep-oct-2026",
  "locale": "tr",
  "of": "4e35aeb9a309aff3",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:35:01Z"
  },
  "title": "HIP-3, 7 Eylül – 31 Ekim arası hafta sonlarında yaklaşık $8,9 milyar hacim yaptı",
  "description": "Hyperliquid’in HIP-3 piyasalarında hafta sonu günlük ortalama hacim yaklaşık $590 milyon, hafta içi yaklaşık $2,9 milyar. Herkese açık günlük mumlardan tahmin.",
  "lead": {
    "value": "$8,9 milyar",
    "label": "hafta sonlarında, 7 Eylül – 31 Ekim"
  },
  "imageAlt": null,
  "corrections": []
}
---
7 Eylül – 31 Ekim 2026 arasında Hyperliquid’deki HIP-3 piyasaları cumartesi ve pazar günleri yaklaşık $8,9 milyar hacim yaptı. 15 hafta sonu gününe bölündüğünde bu, günde yaklaşık $590 milyon eder. Aynı haftalarda ortalama bir hafta içi günde yaklaşık $2,9 milyar işlem gördü; yani bir hafta sonu günü, bir hafta içi gününün hacminin yaklaşık beşte birini taşıdı.

```figures
$8,9 milyar | hafta sonlarında, 7 Eylül – 31 Ekim
$590 milyon | ortalama bir hafta sonu günü
$2,9 milyar | ortalama bir hafta içi günü
```

## Borsalar kapalıyken işlem

HIP-3, builder’ların Hyperliquid’de hisseler, endeksler ve emtialar dahil kendi sürekli vadeli piyasalarını kurmasına olanak tanır. Bu piyasalar, dayanak varlıkları listeleyen borsalar kapalıyken de günün her saati işlem görür.

Hafta sonu fiyatları açılışa kadar emir defterinden gelir. Pazartesi dayanak varlığın açıldığı fiyattan uzaklaşabilirler.

## Yöntem

- **Kaynak.** Hyperliquid’in açık API’si: her HIP-3 piyasasının günlük mumları.
- **Piyasalar.** 166 HIP-3 piyasası: mumların okunduğu 2 Kasım 2026’da listelenmiş ve işlem gören piyasalar.
- **Günler.** UTC. Cumartesi ve pazar günlerinin her biri UTC 00:00’dan 24:00’e kadar sürer.
- **Hacim.** Nominal, dolar cinsinden, mumlardan tahmin edilmiştir. Bu bizim tahminimizdir, resmi bir rakam değildir.
- **Yuvarlama.** İki anlamlı basamak.

```details Rakamların söylemedikleri
UTC günleri borsa saatleriyle örtüşmez. Büyük hisse borsaları UTC’ye göre cuma akşamı kapanır ve pazartesi öğleden sonra açılır; bu yüzden kapalı saatlerin bir kısmı burada hafta içi günlere düşer.

Tahmin, varlık türü ne olursa olsun, mumların okunduğu sırada listelenmiş ve işlem gören HIP-3 piyasalarını sayar. O tarihten önce listeden çıkarılan ya da o gün hiç işlem görmeyen bir piyasa buna dahil değildir; bu yüzden toplamlar biraz düşük olabilir.

Hacim açık pozisyon değildir ve fiyatların bundan sonra nereye gideceği hakkında hiçbir şey söylemez.
```
