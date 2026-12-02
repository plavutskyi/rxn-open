import type { Messages } from '../index.ts';

/** Mode akun di Hyperliquid dalam bahasa sederhana: kartu di rxn.gg/portfolio dan satu baris di bawah tiket. Hanya fakta dari dokumentasi Hyperliquid: tanpa saran pindah dan tanpa penilaian mode mana yang lebih baik. */
const mode = {
  title: 'Mode akun',
  name: {
    standard: 'Standar',
    unified: 'Akun unified',
    portfolio: 'Margin portofolio',
  },
  means: {
    standard: 'Setiap venue futures perpetual punya saldo sendiri, terpisah dari spot: posisi hanya mengambil margin dari saldo venue-nya.',
    unified: 'Satu saldo per token, di spot: USDC-nya jadi margin untuk futures perpetual Hyperliquid dan setiap venue yang menyelesaikan dalam USDC.',
    portfolio: 'Spot dan futures perpetual dimarginkan sebagai satu portofolio: token seperti HYPE dan BTC ikut dihitung sebagai margin, sebagian dari nilainya.',
    other: 'Hyperliquid menyebut mode ini “{name}”. RXN menghitung marginnya seperti akun standar, venue demi venue.',
  },
  fact: {
    venues: 'HIP-3 dan prediksi',
    venuesApart: 'Setiap venue HIP-3 punya saldo sendiri; prediksi dibeli dari spot.',
    venuesShared: 'Venue dan prediksi dalam USDC berbagi satu saldo USDC; yang memakai token lain memakai token itu.',
    liquidation: 'Likuidasi',
    byVenue: 'Posisi cross di satu venue berbagi saldonya dan dilikuidasi bersama; posisi isolated bertumpu pada marginnya sendiri.',
    byAccount: 'Bertahap, jika rasio margin melewati {ratio}',
    actions: 'Aksi per hari',
    upTo: 'Hingga {n}',
    noCap: 'Tanpa batas harian',
    limits: 'Batas',
    capped: 'Saat batas Hyperliquid tercapai, akun kembali dimarginkan tanpa margin portofolio.',
  },
  others: 'Beda tiap mode',
  this: 'akun ini',
  change: {
    money: {
      venue: 'Setiap venue futures perpetual punya saldo sendiri, terpisah dari spot.',
      token: 'Satu saldo per token, di spot, untuk setiap venue dalam token itu.',
      portfolio: 'Spot dan futures perpetual dimarginkan sebagai satu portofolio.',
    },
    collateral: {
      none: 'Hanya token milik venue itu yang dihitung sebagai marginnya.',
      some: 'Token seperti HYPE dan BTC dihitung sebagai margin, sebagian dari nilainya.',
    },
    liquidation: {
      venue: 'Posisi cross di satu venue berbagi saldonya dan dilikuidasi bersama; posisi isolated bertumpu pada marginnya sendiri.',
      account: 'Jika rasio margin melewati {ratio}, akun bisa dilikuidasi secara bertahap.',
    },
    actions: {
      none: 'Tanpa batas harian untuk aksi.',
      limit: 'Hingga {n} aksi per hari.',
    },
  },
  set: 'Ini pengaturan akun di Hyperliquid, hanya ditampilkan di sini. Kunci RXN tidak pernah mengubahnya.',
  docs: 'Dokumentasi Hyperliquid',
  about: 'Arti mode ini',
  more: 'Mode Anda di Portofolio',
} satisfies Messages['mode'];

export default mode;
