/**
 * Today, rxn.gg/today, in Indonesian: every key of `en/today.ts`, the same values in braces. Plain words a
 * newcomer reads at a glance; never a signal to buy or sell, never a promise.
 */
const today = {
  metaTitle: 'Hari ini: apa yang perlu dipantau di pasar',
  metaDescription: 'Pasar dalam satu baris, agenda hari ini dan besok, serta pasar yang layak dilihat. Pilih satu sampai tiga untuk hari Anda.',
  title: 'Hari ini',
  lead: 'Pasar dalam satu baris, agenda hari ini, dan pasar yang layak dilihat. Pilih satu sampai tiga untuk hari Anda.',
  // {time}: «09:14».
  readAt: 'Dibaca pukul {time}',
  readAgain: 'Baca ulang',
  reading: 'Membaca pasar…',
  offline: 'Tidak ada koneksi ke Hyperliquid: angka akan kembali bersama koneksinya.',
  fullScreener: 'Pemindai lengkap',
  mood: {
    label: 'Pasar',
    up: 'Sebagian besar pasar naik',
    down: 'Sebagian besar pasar turun',
    mixed: 'Tidak ada arah bersama',
    selective: 'lebih selektif hari ini',
    // {pct}: «62%».
    breadth: '{pct} pasar naik',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: 'Taruhan naik terbanyak: {market}, long membayar {rate} per jam',
    fundingShorts: 'Taruhan turun terbanyak: {market}, short membayar {rate} per jam',
  },
  events: {
    label: 'Agenda',
    none: 'Tidak ada rilis atau laporan terjadwal hari ini maupun besok',
    failed: 'Gagal membaca agenda hari ini.',
    retry: 'Coba lagi',
    cpi: 'Inflasi AS (CPI)',
    jobs: 'Laporan ketenagakerjaan AS',
    fomc: 'Keputusan suku bunga Fed',
    eia: 'Stok minyak mentah AS',
    opec: 'Pertemuan OPEC',
    // {market}: «NVDA».
    earnings: 'Laporan keuangan {market}',
    // {n}: «2».
    more: '+{n} lainnya',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: 'hari ini',
    tomorrow: 'besok',
    // {time}: «16:30».
    todayAt: 'hari ini pukul {time}',
    tomorrowAt: 'besok pukul {time}',
    pre: 'sebelum pasar AS dibuka',
    post: 'setelah pasar AS tutup',
    todayPre: 'hari ini sebelum pasar AS dibuka',
    todayPost: 'hari ini setelah pasar AS tutup',
    tomorrowPre: 'besok sebelum pasar AS dibuka',
    tomorrowPost: 'besok setelah pasar AS tutup',
  },
  picks: {
    title: 'Layak dilihat hari ini',
    note: 'Diurutkan menurut aktivitas: volume, pergerakan, funding, dan level. Bukan sinyal untuk membeli atau menjual.',
    empty: 'Pasar sedang sepi: tidak ada yang menonjol saat ini. Bersikap selektif juga sebuah rencana.',
    why: {
      // {when}: «today after the US close».
      earnings: 'Merilis laporan keuangan {when}',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind} {when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: 'Diperdagangkan {pct} di atas level yang disentuh {n, plural, other {# kali}}',
      levelAbove: 'Diperdagangkan {pct} di bawah level yang disentuh {n, plural, other {# kali}}',
      levelAt: 'Diperdagangkan tepat di level yang disentuh {n, plural, other {# kali}}',
      // {rate}: «0.031%».
      crowdedShort: 'Banyak yang bertaruh harga turun: short membayar {rate} per jam',
      crowdedLong: 'Banyak yang bertaruh harga naik: long membayar {rate} per jam',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: 'Naik {pct} dalam 24 jam dengan volume {volume}',
      moveDown: 'Turun {pct} dalam 24 jam dengan volume {volume}',
      // {pct}: «5.2%».
      ownUp: 'Bergerak sendiri: unggul {pct} dari BTC hari ini',
      ownDown: 'Bergerak sendiri: tertinggal {pct} dari BTC hari ini',
      // {x}: «3.1».
      burst: 'Volume {x} kali laju biasanya saat ini',
      // {volume}: «$310M».
      busy: 'Salah satu pasar tersibuk hari ini: volume {volume}',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: 'Kenaikan patah di bawah {price}',
      fall: 'Penurunan patah di atas {price}',
      support: 'Level tertembus di bawah {price}',
      resistance: 'Level tertembus di atas {price}',
      // {low}: «$176.20»; {high}: «$184.90».
      range: '4 jam terakhir: {low} – {high}',
    },
    edgeWhy: {
      rise: 'harga terendah dalam 4 jam terakhir',
      fall: 'harga tertinggi dalam 4 jam terakhir',
      support: 'batas bawah level',
      resistance: 'batas atas level',
    },
    edgeWait: 'Membaca candle…',
    edgeNone: 'Belum ada batas yang jelas',
    add: 'Tambah ke hari ini',
    added: 'Di daftar hari ini',
    // {max}: «3».
    full: 'Daftar penuh ({max})',
    details: 'Detail',
    figures: {
      volume: 'Volume 24j',
      funding: 'Funding per jam',
      oi: 'Open Interest',
      activity: 'Skor aktivitas',
      range: 'Rentang hari ini',
    },
    open: 'Buka di terminal',
    // {market}: «NVDA».
    chart: '{market}: harga dalam 24 jam terakhir',
  },
  list: {
    title: 'Daftar hari ini',
    // {n}: «2»; {max}: «3».
    count: '{n} dari {max}',
    empty: 'Tambahkan satu sampai tiga pasar dari bacaan ini. Di perangkat ini, pasar itu tetap disematkan dengan ★ di terminal dan Meja Scalping.',
    pinned: 'Disematkan dengan ★ di terminal dan Meja Scalping, di perangkat ini.',
    // {n}: «5».
    many: 'Daftar Anda berisi {n}: hari berjalan lebih baik dengan satu sampai tiga.',
    // {market}: «NVDA».
    remove: 'Hapus {market}',
    start: 'Mulai di terminal',
    desk: 'Buka Meja Scalping',
  },
  rules: {
    title: 'Aturan saya hari ini',
    connect: 'Hubungkan wallet untuk melihat aturan Anda: aturan disimpan untuk tiap wallet di perangkat ini.',
  },
  disclaimer: 'Angka berasal dari data live Hyperliquid, dihitung oleh mesin RXN. Bukan saran untuk membeli atau menjual; tidak ada hasil yang dijanjikan.',
};

export default today;
