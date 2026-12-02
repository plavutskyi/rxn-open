import type { Messages } from '../index.ts';

/** Level di grafik terminal: tempat harga berbalik, rentang hari ini, garis tren, dan order besar di buku order. */
const levels = {
  label: 'Level',
  show: 'Level di grafik',
  head: 'Tempat harga pernah berbalik, rentang hari ini, garis tren, dan order besar di buku order. Yang sudah dilakukan harga, bukan prediksi.',
  kinds: {
    levels: 'Level',
    day: 'Tertinggi dan terendah hari ini',
    lines: 'Garis tren',
    big: 'Order besar',
  },
  hints: {
    levels: 'Harga tempat ia berbalik minimal dua kali, pada candle 1j, 4j, dan 1h: dua terdekat di atas dan di bawah.',
    day: 'Hari ini sejak 00:00 UTC, sesuai hitungan hari Hyperliquid.',
    lines: 'Garis miring melalui tiga titik balik. Grafik menunjukkan posisinya sekarang.',
    big: 'Level buku order yang berkali-kali lebih besar dari yang lain, dalam {pct} dari harga.',
  },
  line: {
    level: 'Level · {n, plural, other {# sentuhan}}',
    dayHigh: 'Tertinggi hari ini',
    dayLow: 'Terendah hari ini',
    support: 'Support tren {arrow}',
    resistance: 'Resistance tren {arrow}',
    bid: 'Order beli besar {usd} · {pct} · {age}',
    ask: 'Order jual besar {usd} · {pct} · {age}',
    bidCard: 'Order beli besar {usd}',
    askCard: 'Order jual besar {usd}',
  },
  age: {
    under: '<1 mnt',
    m: '{m} mnt',
    hm: '{h} j {m} mnt',
  },
  touches: '{n, plural, other {# sentuhan}}',
  stands: 'bertahan {age}',
  eats: '≈{age} perdagangan biasa',
  now: 'Sekarang di grafik',
  pick: 'Yang ditampilkan',
  states: {
    off: 'Aktifkan untuk melihat level pasar ini.',
    reading: 'Membaca candle…',
    waiting: 'Trading lebih dulu: level sebentar lagi.',
    thin: 'Transaksi di pasar ini terlalu sedikit untuk level.',
    few: 'Riwayat pasar ini belum cukup untuk level.',
    failed: 'Hyperliquid tidak menjawab. Mencoba lagi.',
    none: 'Tidak ada level di dekat harga.',
    noBig: 'Saat ini tidak ada order besar di dekat harga.',
    noBook: 'Buka buku order pasar ini untuk melihat order besar.',
  },
  frames: {
    h1: '1j',
    h4: '4j',
    d1: '1h',
  },
} satisfies Messages['levels'];

export default levels;
