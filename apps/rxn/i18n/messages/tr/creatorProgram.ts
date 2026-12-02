import type { Messages } from '../index.ts';

/** rxn.gg/creators: içerik üreticisi programı — gönderiler için değil, trader’lar için ödeme; başvuru ortak panelinde. «Paid Partnership», X’in kendi etiketinin adıdır, olduğu gibi kalır. */
const creatorProgram = {
  kicker: 'İçerik üreticisi programı',
  title: 'Gönderiler için değil, trader’lar için ödeme',
  description: 'RXN’in içerik üreticisi programı: alım satım üzerine kendi videolarınızı ve gönderilerinizi yapın; bağlantınızla katılıp 2 farklı günde işlem yapan her trader için ödeme alın. Asla bir gönderi, izlenme ya da beğeni için değil.',
  lead: 'Alım satım üzerine kendi videolarınızı, canlı yayınlarınızı ve gönderilerinizi yapın. RXN, bağlantınızla katılıp 2 farklı günde işlem yapan her trader için ödeme yapar.',
  apply: 'Ortak panelinizde başvurun',
  applyLine: 'Referans sayfasını açın, ortak bağlantınızın cüzdanıyla giriş yapın ve «İçerik üreticisi programı» bölümünü açın.',
  who: {
    title: 'Kimler içerik üreticisi olabilir',
    own: 'Alım satım üzerine kendi videolarınızı, canlı yayınlarınızı, gönderilerinizi veya bültenlerinizi en az ayda bir kez yapıyorsunuz.',
    age: '18 yaşında veya daha büyüksünüz ve RXN’in sunulduğu bir yerde yaşıyorsunuz.',
    honest: 'İşlemlerinizi ne kadar dürüst gösterdiğiniz, takipçi sayısından daha önemlidir: kayıplar da kazançlar kadar açıkça.',
  },
  get: {
    title: 'Ne alırsınız',
    perTrader: 'Bağlantınızla katılıp 2 farklı günde işlem yapan her trader için: USDC olarak {amount}.',
    perTraderSoon: 'Bağlantınızla katılıp 2 farklı günde işlem yapan her trader için: sözleşmenizde yazılı, USDC olarak sabit bir tutar.',
    share: 'Bağlantınız bir ortak bağlantısı olarak kalır: trader’larınızın ödediği RXN ücretinden ortak payı, {months} ay boyunca {share}, her ortakta olduğu gibi.',
    never: 'Asla bir gönderi, izlenme ya da beğeni için değil. RXN ücretinden USDC olarak, elle, ayda bir kez, kontrolden sonra ödenir.',
  },
  steps: {
    title: 'Nasıl çalışır',
    link: 'Ortak bağlantınızı alın',
    linkLine: 'Referans sayfasında, cüzdanınızla.',
    apply: 'Panelinizde başvurun',
    applyLine: 'Ana kanalınız, ülkeniz ve size nasıl ulaşılacağı, cüzdanınızla imzalanmış olarak. İşlem yok.',
    agree: 'Sözleşmeyi imzalayın',
    agreeLine: 'RXN panelinizde yanıt verir. Kabul edildikten sonra panel, sayılan trader’ları sayar.',
  },
  rules: {
    title: 'İçerik üreticileri için kurallar',
    label: 'X’te bağlantınızı içeren her gönderi, X’in kendi Paid Partnership etiketini taşır.',
    euAu: 'X’te program, Avrupa Birliği veya Avustralya’daki içerik üreticilerine açık değildir. Diğer kanallar açıktır.',
    own: 'TikTok ve YouTube Shorts: yalnızca kendi videolarınız, asla başkalarının klipleri değil.',
    honest: 'Kâr vaadi yok, «garantili» hiçbir şey yok, «risksiz» hiçbir şey yok. Kayıpları kazançlar kadar açık gösterin.',
    fake: 'Satın alınmış takipçi, izlenme veya etkileşim yok; RXN adına kendi çekilişleriniz de yok.',
    self: 'Kendi işlemleriniz, bağlantınız üzerinden ya da kendi cüzdanlarınızdan, asla sayılmaz.',
  },
  closed: {
    title: 'Geçerli olmadığı yerler',
    line: 'Program, şu yerlerde yaşayan veya ikamet eden içerik üreticilerine açık değildir:',
    ukraine: 'Ukrayna’nın Rusya işgalindeki bölgeleri',
    law: 'Liste şu sayfamızı esas alır:',
    link: 'Kısıtlı Yargı Bölgeleri',
  },
  fine: 'RXN, kuralları çiğnenen bir sözleşmeyi sonlandırabilir. Ortaklık programının kuralları, her ortağın bağlantısında olduğu gibi sizin bağlantınızda da geçerlidir.',
} satisfies Messages['creatorProgram'];

export default creatorProgram;
