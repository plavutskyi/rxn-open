---
{
  "slug": "how-to-bridge-and-swap-tokens-on-rxn",
  "locale": "tr",
  "of": "7bbfefbf9013f923",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:11:00Z"
  },
  "title": "RXN’de token köprüleme ve takas: imzalamadan önce her ücreti görün",
  "description": "Bir tokeni başka bir zincire taşıyın, takas edin ya da doğrudan Hyperliquid hesabınıza gönderin, hepsi Köprü sayfasında. Gerçek ekranlarla altı adım.",
  "lead": null,
  "imageAlt": "Gece gökyüzünde açılı duran RXN Köprü sayfası: ödeyeceğiniz, alacağınız ve imzalamadan önce her ücret.",
  "corrections": []
}
---
Bu derste bir tokeni başka bir zincire taşıyor, başka bir tokenle takas ediyor ya da doğrudan Hyperliquid hesabınıza gönderiyor ve cüzdanınız imzalamadan önce her ücreti okuyorsunuz.

Parayı Relay taşır ve RXN onu hiçbir zaman tutmaz: her adımı kendi cüzdanınızda imzalarsınız.

```step swap-open swap-open-phone
Herhangi bir RXN sayfasının üstündeki çubukta Köprü’yü açın. | RXN’in üstündeki çubuk ve Köprü, işaretli (1).
```

Telefonda alttaki Ben’e dokunun: Köprü orada bir kutucuktur.

```step swap-pay
Ödeyeceğiniz başlığının altındaki tokene basın ve ağını ve tokenini seçin. | Token seçin penceresinde Base ağı ve USDC seçili, işaretli (2).
```

```step swap-get
Alacağınız başlığının altındaki tokene basın ve ne gelmesini istediğinizi seçin. | Token seçin penceresinde Base ağı ve ETH seçili, işaretli (3).
```

Takas tek bir zincirde de iki zincir arasında da çalışır. İşlem hesabınıza para eklemek için Alacağınız altında Hyperliquid’i seçin ya da formun üstündeki Hyperliquid’e yatır’a basın.

```step swap-fees
Tutarı yazın ve imzalamadan önce her ücreti görmek için Ücret ayrıntıları’na basın. | Tutar, alacağınız en az miktar, toplam maliyet ve her ücretle form, işaretli (4).
```

```step swap-sign
Takas’a ya da Hyperliquid’e yatır’a basın ve her adımı cüzdanınızda imzalayın. | Fiyat satırlarının altındaki düğme, işaretli (5).
```

```step swap-transfers
Her emri varana kadar izlemek için Transferleriniz’e basın. | Transferleriniz ve her emrin durumu, işaretli (6).
```

```details RXN ne alır, neyi kontrol eder, neyi reddeder
- **RXN ücreti**, aynı token başka bir zincire giderken %0,1, token değiştiğinde %0,2’dir. Hyperliquid’e yatırırken RXN’e hiçbir şey ödenmez. Ücret Relay’in fiyat teklifinin bir parçasıdır ve kendi satırında durur.
- **Relay ücreti ve ağ ücreti** de fiyat etkisinin, toplam maliyetin ve alacağınız en az miktarın yanında kendi satırlarında yer alır.
- **RXN her adımı** cüzdanınız görmeden önce okur ve adımlardan biri okuyamadığı bir şey yaparsa rotanın tamamını reddeder.
- **Sınırlar:** fiyat etkisiyle %30’dan fazlasını kaybeden ya da minimumu Relay’in geleceğini söylediği miktarın %90’ının altında kalan bir rota reddedilir.
- **Ağlar:** Solana, Robinhood Chain, Hyperliquid, Ethereum, Base ve Arbitrum önce gelir; Relay’in hizmet verdiği diğer her ağ tek bir aramayla bulunur. Bitcoin yalnızca hedef olarak çalışır.
- Teklif ile gerçekleşme arasında **fiyat değişebilir**: emir gösterilen minimumdan az olmamak üzere gerçekleşir ya da iade edilir.
```

```wrong Neler ters gidebilir
Düğmede Cüzdan bağla yazıyor | Tokeni tutan cüzdanı bağlayın: Ethereum, Base, Arbitrum ve Hyperliquid için bir EVM cüzdanı, Solana için bir Solana cüzdanı.
Form rota olmadığını ya da RXN’in rotayı kontrol edemediğini söylüyor | Başka bir tutar veya token deneyin: RXN yalnızca adım adım okuyabildiği rotaları sunar.
Transferleriniz’de bir emir İade edildi gösteriyor | Relay emri gösterilen minimumdan gerçekleştiremedi ve parayı geldiği yere geri gönderdi. Yeni bir fiyat için yeniden isteyin.
```

## Rakamlar nereden geliyor

[RXN belgeleri: köprü ve takas](https://rxn.gg/docs/account#bridge) ve [RXN belgeleri: tüm ücretler](https://rxn.gg/docs/fees#other). Ekranlardaki fiyatlar ve tutarlar bir örnektir. Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
