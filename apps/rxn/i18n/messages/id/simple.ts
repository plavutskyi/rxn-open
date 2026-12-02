import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: 'Order',
    simple: 'Sederhana',
    pro: 'Lanjutan',
  },
  terms: '1× · terisolasi',
  guard: '{on, select, yes {Guard aktif} other {Guard nonaktif}}',
  noLiquidation: 'tanpa likuidasi',
  guardTurnOn: 'Aktifkan',
  amount: 'Jumlah',
  free: 'Tersedia {usd}',
  act: '{way, select, buy {Beli {coin}} sell {Jual {coin}} long {Long {coin}} close {Tutup {coin}} other {Short {coin}}}',
  actFor: '{way, select, buy {Beli {coin} senilai {usd}} sell {Jual {coin} senilai {usd}} long {Long {coin} · {usd}} other {Short {coin} · {usd}}}',
  close: 'Tutup {coin} · {usd}',
  lines: {
    lose: 'Kerugian terbesar ≈ {usd}',
    loseAbout: 'Dengan 1× dan margin terisolasi, Anda paling banyak kehilangan yang Anda setor: {usd} bersama biaya pembukaan.',
    noLiquidation: '{way, select, buy {Posisi beli} sell {Posisi jual} long {Posisi Long} other {Posisi Short}} pada 1× tidak punya harga likuidasi, jadi tidak ada stop otomatis yang dipasang.',
    guardAbout: '{way, select, buy {Pada posisi beli} sell {Pada posisi jual} long {Pada posisi Long} other {Pada posisi Short}}, Guard menutup posisi sebelum likuidasi, tetapi harga yang melompat — saat pembukaan, karena berita — bisa melewatinya.',
    pay: 'Anda bayar ≈ {usd}',
    payAbout: 'Untuk membuka sekarang, di order book langsung: biaya Hyperliquid, biaya RXN, dan tambahan dari kedalaman order book untuk ukuran ini. Menutup kira-kira sama; menahan dikenai funding.',
    counting: 'Menghitung di order book langsung…',
    open: 'Bursa buka sampai {time}',
    closed: 'Bursa tutup sampai {time}: harga mengikuti order book, spread lebih lebar',
    hoursAbout: 'Hyperliquid memperdagangkan {coin} sepanjang hari. Selama bursanya di AS tutup, harga hanya mengikuti order book Hyperliquid: spread lebih lebar, dan pembukaan bisa melompati stop.',
  },
  held: 'Anda memegang {coin} dengan {leverage}× {mode, select, cross {cross} other {terisolasi}}: posisi ini dikelola di Lanjutan.',
  passport: {
    about: 'Tentang {coin}',
    what: 'Apa ini',
    future: '{stock, select, yes {Kontrak perpetual, bukan saham: tanpa kepemilikan, tanpa dividen} other {Kontrak perpetual: Anda tidak memegang koinnya sendiri}}',
    listed: 'Didaftarkan oleh',
    price: 'Sumber harga',
    oracleDeployer: 'Oracle milik deployer',
    oracleHyperliquid: 'Oracle Hyperliquid: median dari bursa-bursa besar',
    growth: 'Mode pertumbuhan',
    growthYes: 'Aktif: biaya lebih rendah di pasar ini',
    holding: 'Sehari menahan {usd}',
    holdingPays: '{stock, select, yes {beli membayar ≈ {fee}, jual menerimanya} other {long membayar ≈ {fee}, short menerimanya}}',
    holdingGets: '{stock, select, yes {beli menerima ≈ {fee}, jual membayarnya} other {long menerima ≈ {fee}, short membayarnya}}',
  },
} satisfies Messages['simple'];

export default simple;
