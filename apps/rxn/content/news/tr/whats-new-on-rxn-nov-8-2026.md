---
{
  "slug": "whats-new-on-rxn-nov-8-2026",
  "locale": "tr",
  "of": "1e76654012715c89",
  "translated": {
    "by": "RXN",
    "at": "2026-11-08T11:59:00Z"
  },
  "title": "RXN’de yenilikler: Scalping’de birden çok piyasa, en iyi platform ve herkese açık API",
  "description": "Yan yana dört piyasa, büyüklüğünüz için en ucuz platform, bir emri gerçekleştirmenin üç yolu, plan ve gerçekleşen günlüğü ve okuma API’si. Hepsi rxn.gg’de.",
  "lead": null,
  "imageAlt": "Dört sabitlenmiş piyasasıyla RXN Scalping masası, Dünya’nın gece yüzünün üzerinde.",
  "corrections": []
}
---
7 ve 8 Kasım 2026’da rxn.gg’de sekiz şey değişti ve hepsi şimdiden çalışıyor. Scalper’lar tek masada birden çok piyasa kazandı. Hisse işlemi yapan, büyüklüğü için girişin hangi platformda en ucuz olduğunu görüyor; piyasa emri ise her birinin kendi fiyatı olan üç gerçekleşme yolu kazandı. Geliştiriciler herkese açık bir API kazandı.

Çoğunu Demo işlem’de, cüzdan olmadan, birkaç dakikada deneyebilirsiniz.

```figures
4 | piyasa Scalping masasında yan yana
3 | yolla bir emir gerçekleşir, her birinin tam fiyatıyla
60 | API isteği dakikada, anahtar gerekmez
```

| Ne yeni | Nerede |
| --- | --- |
| Birden çok piyasa | İşlem, Scalping görünümü, piyasada Sabitle |
| En iyi platform | Emir panelinin Piyasa sekmesi, birden çok platformda listelenen bir piyasada |
| Akıllı emir | Emir panelinin Piyasa sekmesi, Nasıl gerçekleşir altında |
| Basit emir paneli | Emir paneli, Basit |
| Algoritma günlüğü | Portföy, Günlük, Algoritmalar |
| Ücret sayacı | Portföy, hesap değerinin altında |
| Oran radarı | Tahminler, Radar |
| Herkese açık API ve webhook’lar | `rxn.gg/v1`, [geliştirici belgelerinde](/docs/developers) anlatılıyor |

## Scalping masasında birden çok piyasa

Scalping masasında bir piyasayı sabitleyin, orada kalsın; aynı anda dörde kadar. Sabitlenen her piyasanın Hyperliquid adımında kendi defteri, her fiyattaki işlemleri ve kendi akışı var; böylece BTC, ETH, SOL ve HYPE’ı yan yana izlersiniz.

```shot whats-new-multi
Demo işlem’de dört sabitlenmiş piyasalı Scalping masası, numaralı | Defterleri ve işlemleriyle dört sabitlenmiş piyasa (1), grafikteki piyasa (2) ve fiyat merdiveniyle grafik (3).
```

Bir piyasa Grafikte’dir: grafik, fiyat merdiveni, emir paneli ve kısayol tuşları onunla işlem yapar. Başka bir piyasanın adına, defterine ya da işlemlerine tıklayıp onu grafiğe taşıyın. Geçişten sonraki bir saniye boyunca her şeyi açan, kapatan ya da iptal eden tuşlar bekler; hızlı bir el yanlış piyasada işlem yapmaz.

## Büyüklüğünüz için en iyi platform

Aynı hisse birden çok Hyperliquid platformunda işlem görebilir. Örneğin NVDA hem trade[XYZ]’de hem EntropyIO’da var. Böyle bir piyasada emir panelinin Piyasa sekmesi tutarın altına bir satır ekler: büyüklüğünüzle piyasa fiyatından girişin en az nereye mal olduğu.

```shot whats-new-venue
Platform satırı ve açık karşılaştırmayla NVDA emir paneli, numaralı | Büyüklüğünüz için sonuç (1), ücretler, spread, fonlama ve derinlikle her platformun tam fiyatı (2) ve Geç (3).
```

Satır «Bu büyüklük için en ucuz giriş burada» der ya da daha ucuz platformu, ne kadar ve neden ucuz olduğunu söyler: daha iyi fiyat, daha derin defter, daha düşük ücretler ya da büyüme modu. Karşılaştır, aynı dolar tutarı için her platformu bu saatin fonlamasıyla ve orta fiyatın %2 yakınındaki derinlikle açar.

RXN emrinizi asla taşımaz. Geç piyasayı değiştirir, emri her zamanki gibi siz incelersiniz. %2’den fazla uzaktaki bir fiyat başka bir kontrattır; teminatı başka bir tokende tutan bir platform da paranızı atıl bırakır; bu yüzden ikisi de daha ucuz sayılmaz.

## Bir emri gerçekleştirmenin üç yolu

Piyasa sekmesi artık emrin nasıl gerçekleşeceğini soruyor ve her yolu o anki defterde büyüklüğünüz için fiyatlıyor: gerçekleşme fiyatı, Hyperliquid ücreti, RXN ücreti ve gerçekleşme olasılığı.

```shot whats-new-smart
Üç gerçekleşme yoluyla Piyasa sekmesi, numaralı | Pasif (1), Dengeli (2) ve Acil (3), her biri baz puan ve dolar olarak tam fiyatıyla.
```

- **Pasif**, en iyi fiyata tek bir post-only emir koyar. Maker ücreti öder; fiyat uzaklaşırsa hiç gerçekleşmeyebilir.
- **Dengeli**, en iyi fiyatı %1 uzaklığa kadar izler. 30 saniye sonra kalan kısım piyasa fiyatından gider, o fiyatı asla aşmadan.
- **Acil**, şimdi gönderilen bir piyasa emridir, orta fiyatın %2 yakınında.

Siz seçene kadar emir paneli, her zamanki gibi bir piyasa emri gönderir. Seçiminiz bu cihazda kalır.

## İlk işlem için basit emir paneli

Yeni bir cihaz artık basit emir paneliyle açılıyor: tutar için tek bir alan ve iki düğme. Hissede Al ve Sat, kriptoda Long ve Short yazar.

```shot whats-new-simple
Tutar, iki düğme ve altlarındaki satırlarla NVDA basit emir paneli, numaralı | Tutar (1), iki düğme (2) ve ne kadar kaybedebileceğiniz, ne ödeyeceğiniz ve borsanın açık olup olmadığı (3).
```

İzole teminatla 1 kaldıraçla işlem yapar; bu yüzden bir alım en fazla koyduğunuzu kaybedebilir, bir satış ise Guard korumasında durur. Düğmelerin altındaki satırlar ne kadar kaybedebileceğinizi, açmak için ne ödeyeceğinizi ve hissenin ana borsasının kapalı olup olmadığını söyler. Gelişmiş, tam emir panelini tek dokunuşla aynı rakamlarla açar ve panel seçiminizi hatırlar.

## Plan ve gerçekleşen: algoritma günlüğü

Takip, Kademeli ya da TWAP’ın her çalışmasının artık kendi sayfası var; Demo işlem’de bir grid ya da bir botun her çalışmasının da. Emir panelinin başta hesapladığı planı, yani büyüklüğü, en kötü fiyatı ve orta fiyatı saklar ve yanına emirlerin gerçekte ne gerçekleştirdiğini koyar: ortalama fiyat, maker ve taker payları ve iki ücret, kuruşuna kadar.

```shot whats-new-journal
Demo işlem’de bitmiş bir sanal Takip, planı ve gerçekleşeniyle, numaralı | Çalışma (1), Günlük’teki sayfasına giden yol (2) ve planı ile gerçekleşeni (3).
```

Gerçekleşmeler, Hyperliquid’in algoritma etiketiyle işaretlediklerle karşılaştırılır ve fark varsa sayfa bunu söyler. Sayfa kapandığı için duran bir Takip kesildi olarak görünür, asla bitti olarak değil. Diğer her emir de aynı anlayışla bir makbuz alır: emir panelinin vaat ettiği ve gerçekleşen yan yana.

Çalışmalar Portföy, Günlük, Algoritmalar altında. Demo işlem’de Takip ve TWAP sanal parayla aynı günlükle çalışır. Çalışmalar tarayıcınızda kalır ve her biri CSV olarak kaydedilebilir.

## Ücretleriniz bir bakışta

Portföy artık son 30 günü dört rakamla gösteriyor: hacim, ücretler, fonlama ve net sonuç. Yanında son 7 gün: günlük işlem, maker ve taker dağılımı ve Guard’ın kaç kez devreye girdiği.

```shot whats-new-fees
Portföy’de iki yarısı numaralı ücret sayacı | Son 30 gün (1) ve son 7 gün (2).
```

Rakamlar Hyperliquid’deki gerçekleşmelerinizden ve fonlamanızdan gelir; Hyperliquid’in ve RXN’in her ücreti sayılır. Her biri daha az iç açıcı tarafa yuvarlanır; puan da tavsiye de yoktur.

## Tahminler’de oran radarı

Aynı olay iki platformda farklı oranlarla işlem görebilir. Tahminler’deki Radar panosu bu çiftleri arar ve iki olasılığın ne kadar ayrıştığını, her tarafın en iyi fiyatının 2¢ yakınındaki parayı ve iki platformun ücretlerinden sonra kalanı gösterir.

```shot whats-new-radar
rxn.gg’de Tahminler’in Radar panosu, numaralı | Farklı oranlarla platform çiftleri (1), bugün aynı kurallarla hiçbiri yok, ve Hyperliquid fiyat olaylarının vadelilerine karşı durumu (2).
```

İki piyasayı yalnızca soru, sonuç, saat, kaynak ve kurallar bilindiğinde ve aynı olduğunda eşleştirir. Bugün bunların hepsini belirten platform az, bu yüzden liste çoğu zaman boştur; benzer çiftler nedeniyle birlikte ayrı listelenir.

İkinci pano her Hyperliquid fiyat olayını, vadelisinin fiyatının ve oynaklığının ima ettiği olasılıkla karşılaştırır: bu bir model, tahmin değil. Radar yalnızca okur; asla işlem yapmaz.

## Herkese açık API ve webhook’lar

`rxn.gg/v1`, RXN’in MCP sunucusuyla aynı okumaları ve yanıtları veren, ücretsiz ve yalnızca okuma amaçlı bir API: piyasalar, defterler, işlemler, mumlar, fonlama, tarayıcı, olay takvimi ve kabul ettiğiniz zarar için pozisyon büyüklüğü. `rxn.gg/v1/openapi.json` adresinde OpenAPI ile anlatılıyor, adres başına dakikada 60 istek kabul ediyor ve anahtar gerektirmiyor.

```shot whats-new-api
Belgelerin geliştirici bölümü, REST API numaralı | API ve durumu (1) ve rotaları (2).
```

Webhook’lar sunucunuza üç piyasa olayı gönderir: `listing`, `price` ve `funding-record`. Her gönderim `RXN-Webhook-Signature` başlığında HMAC-SHA256 ile imzalıdır; böylece RXN’den geldiğini doğrulayabilirsiniz. Bir `listing` ya da `price` piyasadan yaklaşık üç dakika sonra, bir `funding-record` ise bir saat içinde gelir: uyarılar içindir, saniyelik işlem için değil. Bir adres 5 abonelik tutabilir.

Hiçbir rota imza atmaz, emir göndermez, anahtar almaz ya da hesap okumaz. Her rota ve sınır [geliştirici belgelerinde](/docs/developers).

## Ayrıca yeni

- **Scalping’de fiyat merdiveni.** Grafiğin yanında Hyperliquid adımında her fiyat; bir satıra tıklamak, emir panelindeki büyüklükte bir limit emri hazırlar.
- **Bilanço ve hafta sonu öncesi oyun planları.** Hisse pozisyonunuzdaki bir kart ne olabileceğini ve neye mal olacağını söyler.
- **Fiyatın yanında piyasa değeri** piyasa listesinde, kripto ve hisseler için, hangi yöne sıraladığını söyleyen bir sıralamayla.

[Yol haritasında](/roadmap) geliştiriliyor: kendi bilgisayarınızda çalışan bir otopilot, ajanlar için bir arena ve RXN kapalıyken telefonunuza ulaşan uyarılar.

## Yatırımcıların sorduğu sorular

### Bunları denemek için cüzdan gerekir mi?

Hayır. Birden çok piyasa, basit emir paneli ve sanal bir Takip Demo işlem’de çalışır. Üç gerçekleşme yolu ve en iyi platform, gerçek bir piyasanın emir panelinde siz hiçbir şey bağlamadan görünür. Radar ve API yalnızca okur.

### RXN emrimi daha ucuz platforma taşır mı?

Hayır. Satır yalnızca karşılaştırır. Geç, emir panelindeki piyasayı değiştirir; emri inceleyip düğmeye basana kadar hiçbir şey gönderilmez.

### API ücretsiz mi, anahtar gerekir mi?

Ücretsizdir ve anahtar gerekmez; adres başına dakikada 60 istek. Asla işlem yapmaz ve asla hesap okumaz.

### Algoritma çalışmalarım nerede tutulur?

Yalnızca tarayıcınızda. Sunucuya hiçbir şey gönderilmez ve her çalışmayı CSV olarak kaydedebilirsiniz.

## Rakamlar nereden geliyor

Buradaki her rakam 8 Kasım 2026 itibarıyla [RXN belgelerinden](/docs) ve [ürün haritasından](/docs/map) geliyor. Görüntüler rxn.gg’nin anahtarlarıyla kurulmuş bir sürümünde, kaydedilmiş Hyperliquid verileri ve uydurma bir hesapla alındı; sanal Takip Hyperliquid’in canlı fiyatlarında çalıştı, radar ise rxn.gg’nin kendisi. Görüntülerdeki fiyatlar ve tutarlar örnek amaçlıdır.

Bu yazı RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
