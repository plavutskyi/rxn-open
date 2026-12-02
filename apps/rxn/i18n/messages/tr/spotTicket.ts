import type { Messages } from '../index.ts';

/**
 * Bilette spot sözcükleri: bir vadelinin Hyperliquid’deki spot çiftini (BTC’nin yanında UBTC/USDC) aynı RXN anahtarıyla alıp satmak. Spot tokenin kendisini alır: kaldıraçsız ve tasfiyesiz — açıkça, söz vermeden. RXN ücreti yalnızca satışta alınır.
 */
const spotTicket = {
  market: { label: 'Vadeli mi spot mu', perp: 'Vadeli', spot: 'Spot' },
  head: { about: '{pair} hakkında' },
  about: 'Spot: {base} tokeninin kendisini alırsınız; bedeli spot {quote} bakiyenizden tamamen ödenir. Kaldıraç yok, tasfiye yok, fonlama yok. Satmak için elinizdeki {base} gerekir. Hyperliquid spot ücretini aldığınız şeyden keser; RXN ücreti yalnızca satışlarda uygulanır.',
  side: { label: 'Al veya sat', buy: 'Al', sell: 'Sat' },
  unit: { label: 'Tutar birimi', coins: '{base}', usd: 'USD' },
  amount: 'Tutar',
  held: 'Spotta: {coins} {base} · {usd} {quote}',
  reading: 'Spot bakiyeniz okunuyor…',
  lines: { pay: 'Ödediğiniz', get: 'Aldığınız', hyperliquid: 'Hyperliquid ücreti', hyperliquidUpTo: 'Hyperliquid ücreti, en çok', rxn: 'RXN ücreti', rxnNone: 'alışta yok', slippage: 'Kayma', total: 'Tam fiyat', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd}, {base} olarak', worst: 'En kötü {price} fiyatından gerçekleşir' },
  linesAbout: 'Bu emrin maliyeti',
  linesAboutText: 'Hyperliquid spot ücretini emrin aldığı şeyden keser: alışta {base}, satışta {quote}. RXN ücreti, likidite alabilecek bir satışta {rate}, Sadece maker emirlerde 0, alışta ise hiç yoktur. Kayma, ekrandaki defterde orta fiyata göre ilerlemenin bedelidir. Piyasa emri şimdi, gösterilen fiyattan kötü olmadan gerçekleşir ya da hiç gerçekleşmez.',
  act: { buy: '{base} al', sell: '{base} sat', buyFor: '{usd} karşılığı {base} al', sellFor: '{usd} değerinde {base} sat' },
  simple: { cost: 'Ücretler ve kayma en çok {usd}', none: 'Satacak {base} yok' },
  problem: { NO_AMOUNT: 'Bir tutar girin', NO_PRICE: '{pair} için henüz fiyat yok', NO_TOKEN: 'Satacak {base} yok', NOT_ENOUGH_TOKEN: 'Elinizdeki {base} bu satıştan az', NOT_ENOUGH: 'Bu alış için spotta yeterli {quote} yok', BELOW_MINIMUM: 'Hyperliquid 10 $ ve üzeri emirleri kabul eder', POST_ONLY_CROSSES: 'Bu fiyatta Sadece maker emri likidite alır: iptal edilir', DEPTH: 'Defterde şu an bu büyüklükten az var', NOT_ENABLED: 'Bu sürümde spot işlem açık değil', NO_BOOK: 'Şu an {pair} için canlı defter yok: hiçbir şey gönderilmedi', STALE: '{pair} defteri birkaç saniyedir güncellenmedi: hiçbir şey gönderilmedi' },
  move: { needed: 'Spotunuzda bu alış için gereken {quote} yok. Önce vadeliden {usd} taşıyın.', act: '{usd} spota taşı', confirm: 'Cüzdanınızda onaylayın', after: 'Taşındı. Bakiye birazdan güncellenir.' },
  done: { bought: '{size} {base} alındı, fiyat {price}', sold: '{size} {base} satıldı, fiyat {price}', boughtSize: '{size} {base} alındı', soldSize: '{size} {base} satıldı', resting: 'Emriniz {price} fiyatında bekliyor', unmatched: 'Hiçbir şey gerçekleşmedi: defterde fiyat içinde karşı emir yoktu', silent: 'Hyperliquid henüz yanıt vermedi. Yeniden denemeden önce spot bakiyenize bakın', expired: 'Hyperliquid emri geç kaldığı için reddetti. İşlem olmadı', cancelled: 'Emir iptal edildi' },
  orders: { title: 'Açık spot emirleri', cancel: 'İptal', cancelLabel: 'Emri iptal et: {side} {size}, fiyat {price}', side: { buy: 'Alış', sell: 'Satış' } },
  confirm: { title: '{act}?', send: 'Gönder' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket.
  page: {
    title: 'Spot',
    sub: 'Hyperliquid’de token alın ve tutun. Kaldıraç yok, likidasyon yok.',
    metaTitle: 'Spot: Hyperliquid’de token alım satımı | RXN',
    metaDescription: 'Hyperliquid spot piyasasında kendi cüzdanınızdan token alıp satın. Kaldıraç yok, likidasyon yok; ücreti basmadan önce görürsünüz.',
    pairs: 'Çiftler',
    noLeverage: 'Kaldıraç yok',
    available: 'Kullanılabilir {amount}',
    shares: 'Elinizdekinin payı',
    unit: 'Tutar birimi: {unit}. Değiştir',
    youGet: 'Aldığınız',
    fee: 'Ücret',
    details: 'Ayrıntılar',
    hide: 'Gizle',
    go: '{base} {side, select, buy {al} other {sat}} · {amount}',
    reading: 'Hyperliquid’in spot çiftleri okunuyor…',
    none: 'Şu an gösterilecek spot çifti yok. Bir dakika sonra tekrar deneyin.',
    perp: '{coin} ile kaldıraçlı işlem yapın →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
