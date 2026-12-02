import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: 'Yalnızca izole',
    reduceOnly: 'Sadece azalt',
    notPermitted: 'İzin yok',
  },
  // One sentence behind each mark.
  about: {
    hyperp: 'Takip ettiği bir dış fiyat yok: oracle, kendi işaret fiyatının 8 saatlik ortalamasıdır; bu yüzden fonlama kalabalık tarafın aleyhine sert işleyebilir.',
    hyperpTerms: 'Yalnızca izole marjin, kaldıraç en fazla {lev}.',
    isolated: 'Hyperliquid bu piyasada yalnızca izole marjin kabul eder.',
    strict: 'Yalnızca izole marjin; pozisyon kapanana kadar marjin geri çekilemez.',
    reduceOnly: '{dex} üzerinde bu hesap yalnızca pozisyon azaltabilir: diğer emirler geçmez.',
    removed: '{dex} yalnızca dağıtıcısının onayladığı hesaplardan emir kabul eder ve bu hesabın onayı kaldırıldı.',
    notApproved: '{dex} yalnızca dağıtıcısının onayladığı hesaplardan emir kabul eder ve bu hesap listede değil.',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: 'Bu piyasada çapraz marjin kullanılamaz: Hyperliquid burada yalnızca izole kabul eder.',
    marginStays: 'Bu pozisyondan marjin çekilemez: pozisyon kapandıkça geri döner.',
  },
  send: {
    reduceOnly: '«Sadece azalt» olarak gider: bu hesap {dex} üzerinde yalnızca azaltabilir, emir pozisyonun ötesinde açamaz.',
    rest: '«Sadece azalt» olarak gider: açık pozisyonu kapatır, pozisyonun ötesindeki kısım açılmaz.',
    unread: '«Sadece azalt» olarak gider: pozisyon okunamadı, emir yalnızca açık olanı kapatır.',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: '{coin} açan emir gönderilmedi, çünkü bu hesap {dex} üzerinde yalnızca azaltabilir; işlemin geri kalanı gitti.',
    notApproved: '{coin} açan emir gönderilmedi, çünkü {dex} bu hesabı onaylamadı; işlemin geri kalanı gitti.',
    removed: '{coin} açan emir gönderilmedi, çünkü {dex} bu hesabın onayını kaldırdı; işlemin geri kalanı gitti.',
    cross: '{coin} açan emir gönderilmedi, çünkü Hyperliquid bu piyasada yalnızca izole marjin kabul eder; işlemin geri kalanı gitti.',
    other: '{coin} açan emir gönderilmedi, çünkü Hyperliquid’in kuralları onu burada kabul etmiyor; işlemin geri kalanı gitti.',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: 'Marjin',
    cross: 'Tüm piyasalarda çapraz',
    isolated: 'Yalnızca izole',
    mixed: '{n} piyasanın {cross} tanesinde çapraz',
    rest: 'kalanında yalnızca izole',
    about: 'Bir HIP-3 platformunda dağıtıcı, çapraz marjini piyasa piyasa açar.',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: 'Fiyat sınırında bekliyor',
    heldNote: 'Sınırın ötesinde emirleri gerçekleşmez; fiyat geri dönünce devam eder.',
    waiting: 'Tetiğini bekliyor',
  },
} satisfies Messages['venueRules'];

export default venueRules;
