---
{
  "slug": "how-to-make-a-bot-from-one-sentence-in-demo",
  "locale": "tr",
  "of": "0887b23801aa6fc8",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "RXN’de tek bir cümleden işlem botu kurma ve onu Demo’da başlatma",
  "description": "Botunuzun ne yapacağını sade sözlerle yazın, RXN’in ne anladığını ve son 30 gündeki testini kontrol edin, sonra onu Demo’da kâğıt üzerinde, parasız başlatın.",
  "lead": {
    "value": "30",
    "label": "günlük geçmiş: her botun test edildiği süre"
  },
  "imageAlt": "Gece gökyüzünde açılı duran RXN Otopilot: tek bir cümle, RXN’in ondan anladığı bot ve geçmiş üzerindeki testi.",
  "corrections": []
}
---
Bu derste tek bir cümle yazıyor, RXN’in ondan kurduğu botu geçmişteki testiyle birlikte görüyor ve onu Demo’da başlatıyorsunuz: kâğıt üzerinde, canlı fiyatlarla, para olmadan.

Bir model yalnızca sözlerinizi ayıklar, RXN’in motoru ise her sayıyı kontrol eder.

```step sentence-open sentence-open-phone
Üstteki Botlar’ı açın ve Botunuzun ne yapacağını söyleyin kartına basın. | Botunuzun ne yapacağını söyleyin kartıyla Botlar, işaretli (1).
```

Telefonda Botlar alttaki bir sekmedir.

```step sentence-write
Botunuzun ne yapacağını yazın ve Botu kur’a basın. | Bir cümle yazılmış alan ve Botu kur, işaretli (2).
```

```step sentence-card
Kartı okuyun: RXN’in ne anladığı, şablonun neyi ayarladığı ve test. | Sayıları ve geçmişteki testiyle botun kartı, işaretli (3).
```

Testin rozeti şöyle der: Simülasyon, sonuç değil. Değiştir sizi cümlenize geri götürür.

```step sentence-demo
Demo’da başlat’a basın. | Demo’da başlat ile kart, işaretli (4).
```

```step sentence-run sentence-run-phone
Botunuzu Demo’da izleyin ve bitirmek için onun Durdur düğmesine basın. | Demo’da çalışan bot ve Durdur düğmesi, işaretli (5).
```

Terminal Demo’da açılır, bot Gelişmiş sekmesindedir ve Botlar onu Botlarım altında listeler. RXN açık olduğu sürece çalışır.

```details Model ne yapar, RXN neyi kontrol eder ve sınırlar
- **Üç bot**: programa göre alım yapan bir DCA botu, bir Trend botu veya bir Grid. Sitenin herhangi bir dilinde yazın, sayıları rakamla yazın.
- **Model yalnızca sözlerinizi ayıklar**: üç şablondan birini seçer ve sayılarınızı içine kopyalar. Hiçbir şey hesaplamaz, hiçbir hesap görmez ve hiçbir şey göndermez.
- **RXN’in motoru her sayıyı kontrol eder**: piyasa, botların işlem yaptığı Hyperliquid’in kendi perp’lerinden biridir, kaldıraç botun sınırı içindedir, her emir en az $10’dır ve en kötü durum zarar sınırına sığar. Kuramadığı bir bot sade sözlerle reddedilir.
- **Söylemediğiniz şeyleri** şablon ayarlar ve kart bu değerlerin her birini adıyla gösterir.
- **Test** tek satırdır: son 30 günde ücretler sonrası sonuç ve en derin düşüş.
- **Gerçek para** yalnızca otopilottan geçer: onun adımları ve sizin imzanız. Otopilot olmadan bir cümle asla gerçek paraya götürmez.
- **Sınırlar**: on dakikada 10 cümle ve günde 40 cümle, her biri en fazla 280 karakter. Bir cümle okunduktan sonra saklanmaz.
```

```wrong Neler ters gidebilir
RXN bu botu kuramaz | Altındaki her satırı okuyun: değiştirilecek sayıyı söyler, örneğin kaldıraç veya $10’dan küçük bir emir. Cümlenizi değiştirin ve yeniden Botu kur’a basın.
Size bir soru soruyor | BTC veya ETH gibi piyasayı ve botun ne yapacağını söyleyin, sonra yeniden gönderin.
Çok fazla deneme | Söylediği kadar dakika bekleyin: bir kişi on dakikada 10 cümle ve günde 40 cümle gönderebilir.
```

## Rakamlar nereden geliyor

[RXN belgeleri: tek cümleden bota](https://rxn.gg/docs/automation#sentence) ve [RXN belgeleri: otopilot](https://rxn.gg/docs/automation#autopilot). Bu ders RXN’in nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
