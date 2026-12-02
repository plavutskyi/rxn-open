/**
 * Today, rxn.gg/today, in this language: every key of `en/today.ts`, the same values in braces. Plain words,
 * never a signal to buy or sell, never a promise.
 */
const today = {
  metaTitle: 'Bugün: piyasada neyi izlemeli',
  metaDescription: 'Tek satırda piyasa, bugünün ve yarının olayları, göz atmaya değer piyasalar. Gününüz için bir ila üç piyasa seçin.',
  title: 'Bugün',
  lead: 'Tek satırda piyasa, günün olayları ve göz atmaya değer piyasalar. Gününüz için bir ila üç piyasa seçin.',
  // {time}: «09:14».
  readAt: 'Okuma saati: {time}',
  readAgain: 'Yeniden oku',
  reading: 'Piyasa okunuyor…',
  offline: 'Hyperliquid ile bağlantı yok: rakamlar bağlantıyla birlikte geri gelecek.',
  fullScreener: 'Tarayıcının tamamı',
  mood: {
    label: 'Piyasa',
    up: 'Piyasaların çoğu yükseliyor',
    down: 'Piyasaların çoğu düşüyor',
    mixed: 'Ortak bir yön yok',
    selective: 'bugün seçici olun',
    // {pct}: «62%».
    breadth: 'Yükselen piyasalar: {pct}',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: 'Yükseliş beklentisi en güçlü: {market}, Long’lar saatte {rate} ödüyor',
    fundingShorts: 'Düşüş beklentisi en güçlü: {market}, Short’lar saatte {rate} ödüyor',
  },
  events: {
    label: 'Olaylar',
    none: 'Bugün ve yarın planlı bir veri açıklaması ya da bilanço yok',
    failed: 'Günün olayları okunamadı.',
    retry: 'Tekrar dene',
    cpi: 'ABD enflasyonu (CPI)',
    jobs: 'ABD istihdam raporu',
    fomc: 'Fed faiz kararı',
    eia: 'ABD ham petrol stokları',
    opec: 'OPEC toplantısı',
    // {market}: «NVDA».
    earnings: '{market} bilançosu',
    // {n}: «2».
    more: '+{n} daha',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: 'bugün',
    tomorrow: 'yarın',
    // {time}: «16:30».
    todayAt: 'bugün saat {time}',
    tomorrowAt: 'yarın saat {time}',
    pre: 'ABD piyasası açılmadan önce',
    post: 'ABD piyasası kapandıktan sonra',
    todayPre: 'bugün ABD piyasası açılmadan önce',
    todayPost: 'bugün ABD piyasası kapandıktan sonra',
    tomorrowPre: 'yarın ABD piyasası açılmadan önce',
    tomorrowPost: 'yarın ABD piyasası kapandıktan sonra',
  },
  picks: {
    title: 'Bugün göz atmaya değer',
    note: 'Aktiviteye göre sıralandı: hacim, hareket, fonlama ve seviyeler. Alım ya da satım sinyali değildir.',
    empty: 'Piyasa sakin: şu an öne çıkan bir şey yok. Seçici olmak da bir plandır.',
    why: {
      // {when}: «today after the US close».
      earnings: 'Bilanço açıklaması: {when}',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind}: {when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: 'Fiyat, {n, plural, one {# kez} other {# kez}} temas edilen bir seviyenin {pct} üzerinde',
      levelAbove: 'Fiyat, {n, plural, one {# kez} other {# kez}} temas edilen bir seviyenin {pct} altında',
      levelAt: 'Fiyat, {n, plural, one {# kez} other {# kez}} temas edilen bir seviyenin içinde',
      // {rate}: «0.031%».
      crowdedShort: 'Çoğunluk düşüş bekliyor: Short’lar saatte {rate} ödüyor',
      crowdedLong: 'Çoğunluk yükseliş bekliyor: Long’lar saatte {rate} ödüyor',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: '24 saatte {pct} yükseldi, işlem hacmi {volume}',
      moveDown: '24 saatte {pct} düştü, işlem hacmi {volume}',
      // {pct}: «5.2%».
      ownUp: 'Kendi yolunda: bugün BTC’nin {pct} önünde',
      ownDown: 'Kendi yolunda: bugün BTC’nin {pct} gerisinde',
      // {x}: «3.1».
      burst: 'Hacim şu an olağan hızının {x} katı',
      // {volume}: «$310M».
      busy: 'Bugünün en hareketli piyasalarından: işlem hacmi {volume}',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: 'Yükseliş {price} altında bozulur',
      fall: 'Düşüş {price} üzerinde bozulur',
      support: 'Seviye {price} altında kırılır',
      resistance: 'Seviye {price} üzerinde kırılır',
      // {low}: «$176.20»; {high}: «$184.90».
      range: 'Son 4 saat: {low} – {high}',
    },
    edgeWhy: {
      rise: 'son 4 saatin en düşük fiyatı',
      fall: 'son 4 saatin en yüksek fiyatı',
      support: 'seviyenin alt sınırı',
      resistance: 'seviyenin üst sınırı',
    },
    edgeWait: 'Mumlar okunuyor…',
    edgeNone: 'Henüz net bir sınır yok',
    add: 'Bugüne ekle',
    added: 'Bugünün listesinde',
    // {max}: «3».
    full: 'Liste dolu ({max})',
    details: 'Ayrıntılar',
    figures: {
      volume: '24s hacim',
      funding: 'Saatlik fonlama',
      oi: 'Açık pozisyon',
      activity: 'Aktivite puanı',
      range: 'Gün içi aralık',
    },
    open: 'Terminalde aç',
    // {market}: «NVDA».
    chart: '{market}: son 24 saatte fiyat',
  },
  list: {
    title: 'Bugünün listesi',
    // {n}: «2»; {max}: «3».
    count: '{n}/{max}',
    empty: 'Yukarıdakilerden bir ila üç piyasa ekleyin. Bu cihazdaki terminalde ve masada ★ ile sabit kalırlar.',
    pinned: 'Bu cihazdaki terminalde ve masada ★ ile sabitlendi.',
    // {n}: «5».
    many: 'Listenizde {n} piyasa var: bir gün, bir ila üç piyasayla daha iyi geçer.',
    // {market}: «NVDA».
    remove: 'Kaldır: {market}',
    start: 'Terminalde başla',
    desk: 'Masayı aç',
  },
  rules: {
    title: 'Bugünkü kurallarım',
    connect: 'Kurallarınızı görmek için bir cüzdan bağlayın: her cüzdan için bu cihazda saklanırlar.',
  },
  disclaimer: 'Rakamlar Hyperliquid’in canlı verileridir, RXN’in motoru tarafından hesaplanır. Alım ya da satım tavsiyesi değildir; hiçbir sonuç vaat edilmez.',
};

export default today;
