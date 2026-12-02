/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: 'İşlemler',
  lead: 'Kendi işlemleriniz, her biri girişteki piyasayla.',
  device: 'Notlarınız yalnızca bu cihazda kalır.',
  empty: 'Son 30 günde kendi işleminiz yok.',
  more: 'Daha fazla göster',
  open: 'Açık',
  capped: 'Hyperliquid son 2.000 gerçekleşmeyi verir: daha eski işlemler burada yok.',
  partial: 'Bazı piyasa verileri yüklenmedi: bu kayıtlarda «Okunmadı» yazar.',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: 'fonlama hariç',
  noFunding: 'Fonlamanın bir kısmı yüklenmedi: bu işlemler ücretlerden sonra, fonlama hariç. Bir sonraki ziyaretinizde yüklenir.',
  // While the funding of the trades' hours is still being read.
  fundingReading: 'Fonlama yükleniyor: o zamana kadar sonuçlar ücretlerden sonra.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: 'Diğer platformların bazı piyasaları: ücretlerden sonra, fonlama hariç — Hyperliquid fonlamalarını tam vermiyor.',
  entry: 'Giriş fiyatı',
  funding: 'Fonlama',
  fundingRate: 'saatte {rate}',
  trend: 'Trend',
  frames: {
    h1: '1 sa',
    h4: '4 sa',
    d1: '1 g',
  },
  way: {
    up: 'Yukarı',
    down: 'Aşağı',
    flat: 'Yatay',
    unread: 'Okunmadı',
  },
  align: {
    with: 'Trend yönünde',
    against: 'Trende karşı',
    mixed: 'Karışık',
    unread: 'Okunmadı',
  },
  checks: {
    AGAINST_TREND: 'Trende karşı',
    REENTRY_AFTER_GUARD: 'Guard sonrası yeniden giriş',
    TOPUP_AFTER_LIMIT: 'Günlük limitten sonra para ekleme',
    OVERNIGHT: 'Gece boyunca açık',
  },
  plan: 'Plan',
  noPlan: 'Plan yok',
  why: {
    trend: 'Trend',
    level: 'Seviye',
    news: 'Haber',
    other: 'Diğer',
  },
  planLine: '{why} · zarar durdur {stop} · risk {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: 'Sonuç',
  resultLine: {
    funded: 'PnL {pnl} · ücretler {fees} · fonlama {funding}',
    reading: 'PnL {pnl} · ücretler {fees} · fonlama yükleniyor',
    unread: 'PnL {pnl} · ücretler {fees} · fonlama yüklenmedi',
    hip3: 'PnL {pnl} · ücretler {fees} · Hyperliquid bu piyasanın fonlamasını tam vermiyor',
  },
  news: 'O saatin haberleri',
  noNews: 'O saatte haber yok',
  note: 'Notum',
  add: 'Not ekle',
  edit: 'Düzenle',
  save: 'Kaydet',
  cancel: 'İptal',
  placeholder: 'Neden girdim, ne gördüm',
  notSaved: 'Bu tarayıcı hiçbir şey saklamıyor: not bu ziyaret boyunca kalır.',
  mirror: {
    title: 'Bu hafta',
    with: 'Trend yönünde',
    against: 'Trende karşı',
    afterGuard: 'Guard sonrası',
    kept: 'Plana uyuldu',
    broken: 'Plan bozuldu',
    mixed: 'Karışık',
    unread: 'Okunmadı',
    closed: 'Kapanan',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} fonlama hariç',
    reading: 'fonlama yükleniyor',
    planPending: 'fonlama yüklenince',
    open: 'Açık',
    none: 'Bu hafta kapanan işlem yok.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: 'Sayılmadı: bu hafta kapanan, 30 günden önce ya da okunan en eski gerçekleşmeden önce açılmış {count} işlem.',
    before: 'Hyperliquid son 2.000 gerçekleşmeyi verir: bu haftanın {date} öncesi sayılmadı.',
    about: 'Hafta nasıl sayılır',
    about1: 'Trend yönünde: girişte 1 sa, 4 sa ve 1 g işlemin yönündeydi. Karşı: üçü de ters yönde. Karışık: geri kalanı.',
    about2: 'Guard sonrası: Guard aynı piyasayı ve yönü 6 saat içinde iki kez kapattıktan sonra açılan işlem.',
    about3: 'Bu hafta kapanan işlemler — bu cihazın saatine göre pazartesiden pazara — ve ücretler ile fonlamadan sonra getirdikleri.',
    about3Fees: 'Bu hafta kapanan işlemler — bu cihazın saatine göre pazartesiden pazara — ve ücretlerden sonra getirdikleri; fonlama yalnızca yüklendiği yerde.',
    about4: 'Trend, fiyatın yaptığıdır; bir tahmin değildir.',
    // {times}: «1.5».
    about5: 'Plan bozuldu: planla açılan işlem planın büyüklüğünü aştı ya da planın riskinin {times} katından fazla kaybetti.',
  },
};

export default journal;
