import type { Messages } from '../index.ts';

/**
 * Words of a playbook in Turkish: the card of a HIP-3 position before an event that can jump past a stop, its
 * numbers, three actions that only lower the risk, and the fact after it. Said plainly: neither a stop nor the Guard
 * protects from a gap. No promise.
 */
const playbook = {
  name: 'Plan',
  about: 'Bu plan hakkında',
  head: '{event}',
  liquidates: '{leverage}× kaldıraçta aleyhinize {move} hareket pozisyonu likide eder',
  noLiquidation: 'Bu marjinde likidasyon fiyatı yok',
  guard: 'Guard {price} · {move} uzakta',
  guardOff: 'Guard kapalı',
  stop: 'Stop {price} · {move} uzakta',
  gap: 'Stop ve Guard fiyat boşluğuna (gap) karşı korumaz: fiyat onların ötesine sıçrarsa, kendi seviyelerinden çok uzakta gerçekleşebilir ya da hiç gerçekleşmeyebilirler.',
  internal: '{from} – {until}: hissenin kendi fiyatı donar; XYZ’de {coin} yalnızca Hyperliquid’deki işlemlerle hareket eder ve o fiyat dönünce sıçrayabilir.',
  within: 'Değeri marjinin {leverage}× katı: RXN’in bu olay için önerdiği ≤{cap}× sınırı içinde.',
  reduced: 'Bu olay için zaten azaltıldı. Hâlâ {leverage}×: marjin değerle birlikte düştü, daha fazla kapatmak bunu düşürmez.',
  reduce: '{cap}× seviyesine azalt',
  moveStop: 'Stopu yaklaştır',
  addStop: 'Stop koy',
  keep: 'Olduğu gibi bırak',
  kept: 'Olduğu gibi bırakıldı.',
  change: 'Değiştir',
  advice: 'RXN’in önerisi, tahmin değil: bu olay boyunca en fazla {cap}×. Kart kendi başına hiçbir şey yapmaz: her eylem önce sizin incelediğiniz bir emirdir ve hiçbiri pozisyonu büyütmez.',
  sources: 'Kaynak: <sources></sources>. Saatler sizin saat diliminizde.',
  reduceReview: {
    title: '{coin} {cap}× seviyesine azaltılsın mı?',
    what: '{size} {coin} piyasa fiyatından kapatılır. Sadece azalt: emir pozisyonu yalnızca küçültebilir.',
    left: 'Kalan: {size} {coin}, değeri {value} — bugünkü {margin} marjinin {leverage}× katı. Ücret yaklaşık {fee}.',
    whole: 'Bu, pozisyonun tamamı: bir lottan az kalırdı. Ücret yaklaşık {fee}.',
    act: 'Azalt',
  },
  stopReview: {
    title: '{coin} stopunu taşı',
    field: 'Stop fiyatı',
    fires: '{move} hareketle tetiklenir. Orada gerçekleşirse: ücret dahil {result}.',
    problem: {
      NO_PRICE: 'Bir fiyat girin.',
      SIDE: 'Bu, fiyatın diğer tarafında: hemen tetiklenirdi.',
      LOOSER: 'Şu anki stopunuzdan ({at}) daha uzak: burada stop yalnızca yaklaştırılır.',
      PAST_LIQUIDATION: 'Likidasyon fiyatının ({at}) ötesinde.',
    },
    note: 'Gap olursa stop, kendi seviyesinden çok uzakta gerçekleşebilir ya da hiç gerçekleşmeyebilir.',
    act: 'Stopu taşı',
  },
  after: '{kind, select, earnings {Bilanço sonrası} closed {Yeniden açılış sonrası} other {{title} sonrası}}',
  afterOf: '{coin} · {kind, select, earnings {bilanço sonrası} closed {yeniden açılış sonrası} other {{title} sonrası}}',
  jump: '{gap, select, yes {Gap var} other {Gap yok}}: {span, select, report {bilanço boyunca} other {5 dakikada}} {move} ({from} → {to}).',
  jumpUnknown: 'O anın çevresindeki fiyat şu an okunamıyor.',
  fired: {
    guard: 'Guard {size} {coin} kapattı, fiyat {price}{trigger, select, yes { — {at} seviyesindeydi} other {}}.',
    stop: 'Stopunuz {size} {coin} kapattı, fiyat {price}{trigger, select, yes { — {at} seviyesindeydi} other {}}.',
    liquidation: 'Likidasyon: {size} {coin}, fiyat {price}.',
    close: 'Kapatıldı: {size} {coin}, fiyat {price}.',
    none: 'Pozisyonu hiçbir şey kapatmadı.',
  },
  dismiss: 'Kapat',
  dismissOf: '{coin} planını kapat',
} satisfies Messages['playbook'];

export default playbook;
