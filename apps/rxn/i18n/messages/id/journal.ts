/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: 'Transaksi',
  lead: 'Transaksi Anda sendiri, masing-masing dengan pasar saat masuk.',
  device: 'Catatan Anda hanya disimpan di perangkat ini.',
  empty: 'Tidak ada transaksi Anda sendiri dalam 30 hari terakhir.',
  more: 'Tampilkan lagi',
  open: 'Terbuka',
  capped: 'Hyperliquid hanya memberi 2.000 eksekusi terakhir: transaksi yang lebih lama tidak ada di sini.',
  partial: 'Sebagian data pasar tidak termuat: entri itu bertanda «Belum terbaca».',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: 'sebelum funding',
  noFunding: 'Sebagian funding tidak termuat: transaksi itu setelah biaya, sebelum funding. Akan dimuat pada kunjungan berikutnya.',
  // While the funding of the trades' hours is still being read.
  fundingReading: 'Funding sedang dimuat: sampai itu, hasil setelah biaya.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: 'Sebagian pasar dari venue lain: setelah biaya, sebelum funding — Hyperliquid tidak memberikannya secara penuh.',
  entry: 'Harga masuk',
  funding: 'Funding',
  fundingRate: '{rate} per jam',
  trend: 'Tren',
  frames: {
    h1: '1 jam',
    h4: '4 jam',
    d1: '1 hari',
  },
  way: {
    up: 'Naik',
    down: 'Turun',
    flat: 'Mendatar',
    unread: 'Belum terbaca',
  },
  align: {
    with: 'Searah tren',
    against: 'Melawan tren',
    mixed: 'Campuran',
    unread: 'Belum terbaca',
  },
  checks: {
    AGAINST_TREND: 'Melawan tren',
    REENTRY_AFTER_GUARD: 'Masuk lagi setelah Guard',
    TOPUP_AFTER_LIMIT: 'Setor dana setelah batas harian',
    OVERNIGHT: 'Ditahan semalam',
  },
  plan: 'Rencana',
  noPlan: 'Tanpa rencana',
  why: {
    trend: 'Tren',
    level: 'Level harga',
    news: 'Berita',
    other: 'Lainnya',
  },
  planLine: '{why} · stop {stop} · risiko {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: 'Hasil',
  resultLine: {
    funded: 'PnL {pnl} · biaya {fees} · funding {funding}',
    reading: 'PnL {pnl} · biaya {fees} · funding sedang dimuat',
    unread: 'PnL {pnl} · biaya {fees} · funding tidak termuat',
    hip3: 'PnL {pnl} · biaya {fees} · funding pasar ini tidak diberikan penuh oleh Hyperliquid',
  },
  news: 'Berita jam itu',
  noNews: 'Tidak ada berita jam itu',
  note: 'Catatan saya',
  add: 'Tambah catatan',
  edit: 'Ubah',
  save: 'Simpan',
  cancel: 'Batal',
  placeholder: 'Kenapa saya masuk, apa yang saya lihat',
  notSaved: 'Browser ini tidak menyimpan apa pun: catatan hanya bertahan selama kunjungan ini.',
  mirror: {
    title: 'Minggu ini',
    with: 'Searah tren',
    against: 'Melawan tren',
    afterGuard: 'Setelah Guard',
    kept: 'Rencana ditepati',
    broken: 'Rencana dilanggar',
    mixed: 'Campuran',
    unread: 'Belum terbaca',
    closed: 'Ditutup',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} sebelum funding',
    reading: 'funding dimuat',
    planPending: 'setelah funding dimuat',
    open: 'Terbuka',
    none: 'Belum ada transaksi yang ditutup minggu ini.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: 'Tidak dihitung: {count} ditutup minggu ini yang dibuka lebih dari 30 hari lalu atau sebelum eksekusi tertua yang terbaca.',
    before: 'Hyperliquid hanya memberi 2.000 eksekusi terakhir: minggu ini sebelum {date} tidak dihitung.',
    about: 'Cara minggu dihitung',
    about1: 'Searah tren: saat masuk, 1 jam, 4 jam, dan 1 hari semuanya searah transaksi. Melawan: ketiganya berlawanan. Campuran: sisanya.',
    about2: 'Setelah Guard: dibuka setelah Guard menutup pasar dan arah yang sama dua kali dalam 6 jam.',
    about3: 'Transaksi yang ditutup minggu ini, Senin sampai Minggu menurut jam perangkat ini, dan hasilnya setelah biaya dan funding.',
    about3Fees: 'Transaksi yang ditutup minggu ini, Senin sampai Minggu menurut jam perangkat ini, dan hasilnya setelah biaya; funding hanya yang sudah termuat.',
    about4: 'Tren adalah apa yang sudah dilakukan harga, bukan ramalan.',
    // {times}: «1.5».
    about5: 'Rencana dilanggar: transaksi dengan rencana melebihi ukuran rencana, atau rugi lebih dari {times}× risiko rencana.',
  },
};

export default journal;
