import type { Messages } from '../index.ts';

/**
 * Words of a playbook in Indonesian: the card of a HIP-3 position before an event that can jump past a stop,
 * its numbers, three actions that only lower the risk, and the fact after it. Said plainly: neither a stop nor the Guard
 * protects from a gap. No promise.
 */
const playbook = {
  name: 'Rencana',
  about: 'Tentang rencana ini',
  head: '{event}',
  liquidates: 'Pada {leverage}×, pergerakan {move} melawan Anda melikuidasi posisi',
  noLiquidation: 'Tidak ada harga likuidasi pada margin ini',
  guard: 'Guard {price} · berjarak {move}',
  guardOff: 'Guard mati',
  stop: 'Stop {price} · berjarak {move}',
  gap: 'Stop dan Guard tidak melindungi dari gap: jika harga melompatinya, keduanya bisa tereksekusi jauh dari levelnya, atau tidak tereksekusi sama sekali.',
  internal: '{from} – {until}: harga saham itu sendiri dibekukan, jadi di XYZ {coin} hanya bergerak dengan transaksi di Hyperliquid — dan bisa melompat saat harga itu kembali.',
  within: 'Nilainya {leverage}× marginnya: masih dalam batas ≤{cap}× yang disarankan RXN untuk ini.',
  reduced: 'Sudah dikurangi untuk ini. Masih {leverage}×: margin turun bersama nilainya, jadi menutup lagi tidak akan menurunkannya.',
  reduce: 'Kurangi ke {cap}×',
  moveStop: 'Dekatkan stop',
  addStop: 'Pasang stop',
  keep: 'Biarkan saja',
  kept: 'Dibiarkan apa adanya.',
  change: 'Ubah',
  advice: 'Saran RXN, bukan prediksi: paling banyak {cap}× selama ini. Kartu tidak pernah bertindak sendiri: setiap aksi adalah order yang Anda tinjau dulu, dan tidak ada yang menambah posisi.',
  sources: 'Sumber: <sources></sources>. Waktu dalam zona waktu Anda.',
  reduceReview: {
    title: 'Kurangi {coin} ke {cap}×?',
    what: 'Menutup {size} {coin} pada harga pasar. Hanya kurangi: order hanya bisa memperkecil posisi.',
    left: 'Tersisa {size} {coin}, senilai {value} — {leverage}× margin saat ini {margin}. Biaya sekitar {fee}.',
    whole: 'Itu seluruh posisi: yang tersisa kurang dari satu lot. Biaya sekitar {fee}.',
    act: 'Kurangi',
  },
  stopReview: {
    title: 'Pindahkan stop {coin}',
    field: 'Harga stop',
    fires: 'Terpicu pada pergerakan {move}. Jika tereksekusi di sana: {result} setelah biaya.',
    problem: {
      NO_PRICE: 'Ketik harga.',
      SIDE: 'Itu di sisi lain harga: akan langsung terpicu.',
      LOOSER: 'Lebih jauh dari stop Anda sekarang ({at}): di sini stop hanya bisa didekatkan.',
      PAST_LIQUIDATION: 'Melewati harga likuidasi ({at}).',
    },
    note: 'Saat gap, stop bisa tereksekusi jauh dari harga stop, atau tidak tereksekusi sama sekali.',
    act: 'Pindahkan stop',
  },
  after: '{kind, select, earnings {Setelah laporan} closed {Setelah dibuka kembali} other {Setelah {title}}}',
  afterOf: '{coin} · {kind, select, earnings {setelah laporan} closed {setelah dibuka kembali} other {setelah {title}}}',
  jump: '{gap, select, yes {Ada gap} other {Tanpa gap}}: {move} {span, select, report {sepanjang laporan} other {dalam 5 menit}} ({from} → {to}).',
  jumpUnknown: 'Harga di sekitar saat itu belum bisa dibaca sekarang.',
  fired: {
    guard: 'Guard menutup {size} {coin} di {price}{trigger, select, yes { — sebelumnya di {at}} other {}}.',
    stop: 'Stop Anda menutup {size} {coin} di {price}{trigger, select, yes { — sebelumnya di {at}} other {}}.',
    liquidation: 'Terlikuidasi: {size} {coin} di {price}.',
    close: 'Ditutup: {size} {coin} di {price}.',
    none: 'Tidak ada yang menutup posisi.',
  },
  dismiss: 'Tutup',
  dismissOf: 'Tutup rencana untuk {coin}',
} satisfies Messages['playbook'];

export default playbook;
