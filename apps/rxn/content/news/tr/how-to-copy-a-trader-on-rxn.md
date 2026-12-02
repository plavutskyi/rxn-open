---
{
  "slug": "how-to-copy-a-trader-on-rxn",
  "locale": "tr",
  "of": "3fa6e9d9f7635248",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "RXN’de kendi bütçen ve bir zarar sınırıyla bir trader nasıl kopyalanır",
  "description": "Bir ajanı çalıştıran hesabı takip et: kendi bütçen, kendi zarar sınırın, kendi Hyperliquid hesabın ve çıkmak istediğinde Durdur. Gerçek ekranlarda altı adım.",
  "lead": { "value": "$100", "label": "bir kopyanın hesap yaptığı en küçük bütçe" },
  "imageAlt": "Gece gökyüzünde açılı duran RXN Takip et penceresi: bir ajanın sayfası üzerinde bütçe ve zarar sınırı.",
  "corrections": []
}
---
Bu derste bir ajanı çalıştıran hesabın işlemlerini kendi bütçenle ve senin koyduğun bir zarar sınırıyla, kendi Hyperliquid hesabında kopyalarsın.

Bir kopya, sen durdurana kadar senin paranla gerçek emirler verir ve RXN masaüstü uygulamasında çalışır.

```step follow-bots
Botlar’ı aç ve Ajanlar’a bas. | Ajanlar satırıyla Botlar, işaretli (1).
```

```step follow-agent
İşlem yapan bir ajan seç ve sayfasında Takip et’e bas. | Takip et düğmesiyle bir ajanın sayfası, işaretli (2).
```

```step follow-leader
Kopyalamak istediğin hesabın yanındaki Takip et’e bas. | Kopyalanmaya izin veren hesaplarla Bu ajanı takip et, Takip et işaretli (3).
```

Burada yalnızca kendi cüzdanıyla kopyalanmaya izin verdiğini imzalamış bir hesap listelenir ve senin hesabından hiçbir şey görmez.

```step follow-budget
Bütçeni ve en fazla zararı yaz. | Bütçe ve En fazla zarar alanlarıyla Takip et penceresi, işaretli (4).
```

Altında pencere, senin sayılarınla ne olacağını tek cümlede ve liderin temposunda bir aylık ücretlerin bütçenden ne kadarını yiyeceğini söyler. Ayrıntılar’da kaldıraç, günler ve piyasalar var, her biri zaten ayarlı.

```step follow-sign
İmzala ve takip et’e bas, sonra cüzdanında onayla. | İmzala ve takip et düğmesiyle Takip et penceresi, işaretli (5).
```

Bundan sonra kopya hesabında gerçek emirler verir, boyutu bütçenden hesaplar ve her emir gerçekleştiği anda Hyperliquid’de kendi stopunu alır.

Zararlar da kazançlar gibi kopyalanır, bir kopya liderden daha kötü bir fiyattan gerçekleşebilir ve bir gap ya da kesinti zarar sınırından fazlasını kaybettirebilir.

```step follow-stop
Çıkmak istediğinde Portföy’de kopyanın kartındaki Durdur’a bas. | Portföy’de kopyanın Durdur düğmesiyle Takip ettiklerin, işaretli (6).
```

Durdur kopyayı bitirir: artık hiçbir şey kopyalamaz. Tuttuğu şey stoplarıyla açık kalır; bunu Pozisyonlar’da kapat ya da Otopilot sayfasında Hepsini durdur ve bot pozisyonlarını kapat’a bas.

Telefonda: bir kopya yalnızca RXN masaüstü uygulamasında, otomatik pilotun yönettiği yerde çalışır. Telefonda pencereyi açıp sayılarını okuyabilirsin; düğme bir kopyanın nerede çalıştığını söyler.

```details Bir kopyanın kuralları ve sayılar
- Bir kopya her işlemi bütçenin liderin sermayesindeki payına göre boyutlandırır, en az $100 bütçeden. Zarar sınırı bütçenin beşte biriyle başlar; kopya en iyi sonucunun o kadar altına düştüğünde tamamen durur ve tuttuğunu kapatır.
- Kaldıraç bütçenin en fazla 3 katına kadar çıkar, Ayrıntılar’da ayarlanır. Orada başka bir süre seçmezsen bir kopya 7 gün sürer, en fazla 30.
- Para asla lidere ya da RXN’ye geçmez: kopyalanan emirler para çekemeyen RXN anahtarınla gider.
- Bir kopya kendi hesabını elle yaptığın işlemlerden ayrı tutar: stopları yalnızca onun aldığını kapsar ve elle işlem yaptığın bir piyasada artık hiçbir şey açmaz.
- Fiyat liderinkinden çok uzaklaştığında, lider önce kapattığında, işlem Hyperliquid’in $10 minimumunun altında kaldığında ya da sınırlarını aştığında işlem atlanır. Liderin çıkışı asla bir şey açmaz.
- Liderden sonraki bir kapanış gerçekleşene kadar yeniden gider; her bekleme bir öncekinin iki katı sürer, en fazla 5 dakika.
- Kopyalanan her emirdeki RXN ücreti, bir aylık ücretlerin yanındaki «i»nin arkasındadır. Pencere liderin kopyandan bir şey kazanıp kazanmadığını söyler: her pay yalnızca RXN ücretinden çıkar, asla senin paradan.
```

```wrong Ne ters gidebilir
İmzala ve takip et gri ve bir kopyanın masaüstü uygulamasında çalıştığını söylüyor | RXN’yi masaüstü uygulamasında aç ve oradan takip et: bir kopya otomatik pilotun yönettiği yerde çalışır.
Pencere cüzdanını bağlamanı ve işlemi açmanı istiyor | Sayfanın üstünden cüzdanını bağla, terminalde işlemi aç, sonra pencereyi yeniden aç.
Pencere en fazla zararın bir stop için çok küçük olduğunu söylüyor | En fazla zararı artır ya da Ayrıntılar’da kaldıracı düşür.
```

## Sayılar nereden geliyor

[RXN belgeleri: Takip et](https://rxn.gg/docs/agents#copy) ve [RXN belgeleri: otomatik pilot](https://rxn.gg/docs/automation#autopilot). Bu ders RXN’nin nasıl çalıştığını anlatır; işlem yapma tavsiyesi değildir.
