import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: 'Hanya Isolated',
    reduceOnly: 'Reduce-Only',
    notPermitted: 'Tidak diizinkan',
  },
  // One sentence behind each mark.
  about: {
    hyperp: 'Tidak mengikuti harga luar: oracle-nya adalah rata-rata 8 jam dari harga mark-nya sendiri, jadi funding bisa bergerak keras melawan sisi yang padat.',
    hyperpTerms: 'Hanya margin Isolated, leverage hingga {lev}.',
    isolated: 'Di pasar ini Hyperliquid hanya menerima margin Isolated.',
    strict: 'Hanya margin Isolated, dan margin tidak bisa ditarik sampai posisi ditutup.',
    reduceOnly: 'Di {dex} akun ini hanya boleh mengurangi posisi: order lain tidak akan lolos.',
    removed: '{dex} hanya menerima order dari akun yang disetujui deployer-nya, dan persetujuan akun ini sudah dicabut.',
    notApproved: '{dex} hanya menerima order dari akun yang disetujui deployer-nya, dan akun ini tidak ada di daftarnya.',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: 'Margin Cross tidak tersedia di pasar ini: Hyperliquid hanya menerima Isolated di sini.',
    marginStays: 'Margin tidak bisa ditarik dari posisi ini: margin kembali seiring posisi ditutup.',
  },
  send: {
    reduceOnly: 'Dikirim sebagai Reduce-Only: di {dex} akun ini hanya boleh mengurangi, jadi order tidak membuka melebihi posisi.',
    rest: 'Dikirim sebagai Reduce-Only: menutup posisi yang ada, dan bagian yang melebihi posisi tidak dibuka.',
    unread: 'Dikirim sebagai Reduce-Only: posisi tidak terbaca, jadi order hanya menutup yang ada.',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: 'Order yang membuka {coin} tidak dikirim karena di {dex} akun ini hanya boleh mengurangi; sisa aksi tetap dikirim.',
    notApproved: 'Order yang membuka {coin} tidak dikirim karena {dex} belum menyetujui akun ini; sisa aksi tetap dikirim.',
    removed: 'Order yang membuka {coin} tidak dikirim karena {dex} mencabut persetujuan akun ini; sisa aksi tetap dikirim.',
    cross: 'Order yang membuka {coin} tidak dikirim karena Hyperliquid hanya menerima margin Isolated di pasar ini; sisa aksi tetap dikirim.',
    other: 'Order yang membuka {coin} tidak dikirim karena aturan Hyperliquid sendiri menolaknya di sana; sisa aksi tetap dikirim.',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: 'Margin',
    cross: 'Cross di semua pasar',
    isolated: 'Hanya Isolated',
    mixed: 'Cross di {cross} dari {n} pasar',
    rest: 'sisanya hanya Isolated',
    about: 'Di venue HIP-3, deployer membuka margin Cross per pasar.',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: 'Tertahan di batas harganya',
    heldNote: 'Di luar batas, ordernya tidak tereksekusi; TWAP lanjut saat harga kembali.',
    waiting: 'Menunggu pemicunya',
  },
} satisfies Messages['venueRules'];

export default venueRules;
