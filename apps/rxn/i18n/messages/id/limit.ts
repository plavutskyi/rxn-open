import type { Messages } from '../index.ts';

/**
 * Kata-kata batas harian akun: satu batas per hari untuk seluruh akun — rugi maksimal, volume maksimal, dan
 * leverage tertinggi —, disimpan di perangkat ini dan dicek sebelum setiap order yang membuka posisi, dari tiket order,
 * algoritma, grid, atau agen. Batas yang menahan, bukan janji: tidak ada kata di sini yang bilang batas ini melindungi dari
 * semua kerugian (gap bisa merugikan lebih) atau berlaku di luar RXN.
 */
const limit = {
  title: 'Batas harian',
  off: 'Nonaktif',
  set: 'Pasang',
  edit: 'Ubah',
  reading: 'Membaca trade hari ini…',
  unread: 'Trade hari ini belum terbaca: order yang membuka posisi menunggu',
  left: {
    loss: 'Sisa batas rugi hari ini {usd}',
    volume: 'Sisa volume hari ini {usd}',
    leverage: 'hingga {x}',
  },
  part: {
    loss: 'rugi maksimal {usd} per hari',
    volume: 'volume maksimal {usd} per hari',
  },
  reached: {
    title: 'Batas harian tercapai',
    loss: 'Hasil hari ini {result}. Batas Anda adalah rugi {limit}.',
    volume: 'Volume Anda hari ini {volume}. Batas Anda {limit}.',
    tomorrow: 'Pada tengah malam waktu Anda, hari baru dimulai dan order bisa membuka posisi lagi. Sampai saat itu, menutup, membatalkan, dan tombol Panic tetap berfungsi.',
    resting: 'Order yang sudah terpasang dan TWAP yang sedang berjalan tidak dibatalkan: batalkan sendiri jika mau.',
  },
  refused: {
    DAY_LOSS: 'Batas harian tercapai: rugi hari ini sudah sampai batas Anda. Tidak ada posisi baru sampai tengah malam; menutup tetap bisa.',
    DAY_VOLUME: 'Batas harian tercapai: volume hari ini sudah sampai batas Anda. Tidak ada posisi baru sampai tengah malam; menutup tetap bisa.',
    DAY_VOLUME_ORDER: 'Order ini akan membuat volume hari ini melewati batas harian Anda. Order yang lebih kecil masih bisa lewat.',
    DAY_LEVERAGE: 'Batas harian Anda tidak mengizinkan leverage setinggi ini. Turunkan leverage untuk membuka.',
    DAY_UNREAD: 'Trade hari ini tidak bisa dibaca, jadi batas harian Anda belum bisa dicek. Coba lagi sebentar lagi.',
  },
  form: {
    title: 'Batas harian untuk akun ini',
    lead: 'Satu batas untuk semua yang dikirim RXN dari perangkat ini: tiket order, algoritma, grid, dan agen Anda.',
    loss: 'Rugi maksimal per hari, $',
    volume: 'Volume maksimal per hari, $',
    leverage: 'Leverage tertinggi, ×',
    empty: 'Tanpa batas',
    counts: 'Menghitung trade yang ditutup, biaya, dan funding sejak tengah malam di perangkat ini. Posisi terbuka dihitung setelah ditutup.',
    only: 'Berlaku untuk order yang dikirim lewat RXN, bukan dari aplikasi Hyperliquid sendiri.',
    later: 'Batas yang lebih ketat langsung berlaku; yang lebih longgar, atau tanpa batas, mulai besok.',
    waiting: 'Mulai besok: {parts}',
    none: 'tanpa batas',
    agent: 'Untuk agen Anda (MCP), tambahkan ke konfigurasinya:',
    copy: 'Salin',
    copied: 'Disalin',
    save: 'Simpan',
    cancel: 'Batal',
    turnOff: 'Nonaktifkan',
  },
} satisfies Messages['limit'];

export default limit;
