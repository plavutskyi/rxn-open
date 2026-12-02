import type { Messages } from '../index.ts';

/**
 * Emniyet kilidinin metinleri, Türkçe; kaynak `en/safety.ts`. Sınır frenler, söz vermez.
 */
const safety = {
  group: 'Emniyet kilidi',
  strict: {
    label: 'Katı mod',
    hint: 'Aşılan sınır yeni işlemi durdurur',
  },
  trades: {
    label: 'Günlük işlem',
    hint: 'Gece yarısından beri en çok yeni işlem',
    empty: 'Sınır yok',
  },
  streak: {
    label: 'Art arda zarar',
    hint: 'Sonra yeni işlem olmadan mola',
    off: 'Kapalı',
    pause: 'Mola',
    hours: '{h} sa',
  },
  honest: 'Sınır zararın kendisini sınırlamaz: kayma ve tasfiye stoptan fazlasını alabilir. Yalnızca RXN üzerinden gönderilen emirleri tutar.',
  warns: 'Her zaman söyler: zarardan sonra daha büyük işlem ve zarardaki pozisyona ekleme.',
  glance: {
    strict: 'katı',
    trades: 'günde {n, plural, one {# işlem} other {# işlem}}',
    streak: '{n, plural, one {# zarardan} other {# zarardan}} sonra mola',
  },
  find: {
    RISK_OVER: 'Risk {risk}: işlem başına {limit} sınırınızın üstünde',
    RISK_OVER_MARGIN: 'Stop yok: {risk} teminat riskte, işlem başına {limit} sınırınızın üstünde',
    RISK_OVER_ACCOUNT: 'Stop yok: tüm hesap riskte; sınırınız işlem başına {limit}',
    TRADES_DAY: 'Bugünkü işlemler: {n}/{limit}; yenileri {when} itibarıyla',
    LOSS_STREAK: 'Art arda {n, plural, one {# zarar} other {# zarar}}: {when} saatine kadar mola',
    SIZE_UP: 'Az önce zarar eden işlemden büyük: {usd}, öncekiyse {last}',
    ADD_TO_LOSER: 'Zarardaki {side, select, long {long} other {short}} pozisyona ekleme: şu an {usd}',
    UNREAD: 'Bugünkü işlemler okunuyor…',
    UNREAD_POSITION: 'Pozisyon okunuyor…',
    UNREAD_PRICE: 'Emrin fiyatı hesaplanıyor…',
  },
  held: 'Katı mod: {say}. Kapatmak yine mümkün.',
  open: 'Kurallarım',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: 'En uzun zarar serisi: art arda {n, plural, one {# işlem} other {# işlem}}, {usd}',
    make: 'Kural yap',
  },
} satisfies Messages['safety'];

export default safety;
