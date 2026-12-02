import type { Messages } from '../index.ts';

const chart = {
  label: 'Grafik {market}',
  tickLine: 'Garis tick {market}',

  intervals: {
    seconds: 'Detik',
    minutes: 'Menit',
    hours: 'Jam',
    days: 'Hari dan lebih',
    trades: 'Per jumlah trade',
    tick: 'Tick',
    tickLabel: 'Garis tick',
    all: 'Semua interval',
    pin: 'Sematkan {interval}',
    unpin: 'Lepas sematan {interval}',
  },

  settings: {
    label: 'Pengaturan grafik',
    volume: 'Volume',
    funding: 'Funding',
    interest: 'Open Interest',
    grid: 'Kisi',
    spot: 'Level spot',
    candles: 'Candle',
    scale: 'Skala',
    colours: 'Warna',
    zone: 'Zona waktu',
    device: 'Perangkat ini',
    styles: {
      candles: 'Candle',
      hollow: 'Berongga',
      bars: 'Bar',
      line: 'Garis',
    },
    scales: {
      linear: 'Lin.',
      log: 'Log.',
      percent: '%',
    },
    colors: {
      mint: 'Mint dan jingga',
      classic: 'Teal dan merah muda',
      contrast: 'Biru dan amber',
      mono: 'Putih dan abu',
    },
    zones: {
      utc: 'UTC',
      newYork: 'New York',
      chicago: 'Chicago',
      london: 'London',
      kyiv: 'Kyiv',
      dubai: 'Dubai',
      singapore: 'Singapura',
      hongKong: 'Hong Kong',
      tokyo: 'Tokyo',
      sydney: 'Sydney',
    },
  },

  layers: {
    label: 'Garis di grafik',
    labelHidden: 'Garis di grafik: {n} disembunyikan',
    head: 'Bagian akun Anda yang tampil di atas candle. Yang disembunyikan di sini tetap ada di Posisi dan Order.',
    kinds: {
      position: 'Posisi dan PnL',
      orders: 'Order, TP dan SL',
      liquidation: 'Likuidasi',
      guard: 'Guard',
    },
    fills: 'Beli dan jual saya',
    tags: 'Label',
    tagStyles: { compact: 'Ringkas', full: 'Lengkap' },
    showAll: 'Tampilkan semua',
    hideAll: 'Sembunyikan semua',
  },

  menu: {
    label: 'Menu grafik',
    order: 'Order di {price}',
    notLive: 'Data grafik tidak live.',
    alert: 'Alert di {price}',
    removeAlert: 'Hapus alert di {price}',
    blocked: 'Notifikasi diblokir di browser ini.',
    reading: 'Membaca pasar…',
    copy: 'Salin {price}',
    copied: 'Disalin',
    reset: 'Atur ulang tampilan',
  },

  alertAbove: 'Di atas',
  alertBelow: 'Di bawah',

  tick: {
    lastPrice: 'Harga terakhir {market}',
    lastPriceAt: 'Harga terakhir {market}, {price}',
    entry: 'Masuk',
    tp: 'TP',
    sl: 'SL',
    liquidation: 'Lik.',
  },

  bigTrades: {
    label: 'Trade besar, {threshold} ke atas',
    title: 'Trade besar',
    from: '{threshold}+',
    seconds: '{n}dtk',
    minutes: '{n}mnt',
    hours: '{n}j',
  },
  draft: { buy: 'Beli', sell: 'Jual', shown: 'Draf order', hide: 'Sembunyikan', guard: 'Guard setelah dikirim' },
} satisfies Messages['chart'];

export default chart;
