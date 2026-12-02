---
{
  "slug": "agents-trade-inside-a-budget",
  "locale": "tr",
  "of": "8c6911cd05f6e3a6",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:35:01Z"
  },
  "title": "RXN’de bir yapay zekâ ajanı, imzaladığınız bütçe içinde işlem yapar",
  "description": "Ajanınız RXN piyasalarını okur ve belirlediğiniz zarar sınırı, büyüklük tavanı ve süre içinde hesabınızdan işlem yapar.",
  "lead": {
    "value": "30",
    "label": "günlük azami süre; sonra yeniden imzalarsınız"
  },
  "imageAlt": null,
  "corrections": []
}
---
Bir yapay zekâ ajanı, RXN’in gösterdiği tüm piyasaları okuyabilir ve Hyperliquid hesabınızdan işlem yapabilir. Bunu imzaladığınız sınırlar içinde yapar: ne kadar kaybedebileceği, ne kadar pozisyon taşıyabileceği, hangi piyasalarda ve ne kadar süreyle. Anahtarı işlem yapabilir, ama asla para çekemez.

```figures
12 | piyasaları, herhangi bir hesabı ve takvimi okuyan araç
20 | kat zarar sınırı: taşıyabileceği en fazla pozisyon
30 | günlük azami süre; sonra yeniden imzalarsınız
```

## İmzaladığınız sınırlar

- **Zarar sınırı.** İmzaladığınız andan itibaren kaybedebileceği en fazla tutar: ücretler, fonlama ve her pozisyonun stop’unda kaybedeceği tutar. Zarardan sonra gelen bir kazanç sınırı yeniden doldurmaz.
- **Büyüklük.** Stop’ları ne kadar yakın olursa olsun, taşıdığı pozisyonlar zarar sınırının 20 katını aşmaz. $50’lık bir zarar sınırı, $1.000’lık pozisyona izin verir.
- **Kaldıraç ve piyasalar.** En yüksek kaldıraç ve işlem yapabileceği piyasalar; hiçbir zaman bir piyasanın kendi azami kaldıracının üstünde değil.
- **Süre.** En fazla 30 gün. Sonra yeniden imzalarsınız.

## Nasıl bağlanır

RXN’in sunucusu kendi bilgisayarınızda, ajanınızın yanında çalışır ve MCP ile iletişim kurar. Claude Code, Claude Desktop ya da kendi botunuz onu stdio veya HTTP üzerinden çağırabilir; her yanıt JSON’dır. Sonra sade bir dille sorarsınız, örneğin: “Short’lara en çok fonlama ödeyen piyasalar hangileri?”

İşlem yapmasına izin vermek için Hyperliquid’in API sayfasında ajan için bir anahtar onaylarsınız. Bu, tarayıcınızdaki RXN anahtarı değil, ajanın kendi anahtarıdır; Hyperliquid bu anahtarla işlem yapılmasına izin verir, para çekilmesine ise asla.

```details Bugünkü durum
Yukarıdaki sınırlar, RXN’in sunucusunun bir ajana uyguladığı sınırlardır; rxn.gg/docs onları doğrudan koddan alarak listeler.

Bir ajan, her trader gibi, sınırları içinde para kaybedebilir. Sürekli vadeli işlemler zarar riski taşır.
```
