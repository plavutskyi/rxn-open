import type { Messages } from '../index.ts';

const apps = {
  title: 'Dapatkan RXN',
  sub: 'Terminal dan akun yang sama di setiap layar tempat Anda trading.',
  ready: 'Tersedia',
  web: {
    title: 'Pintasan di ponsel atau Mac',
    line: 'Tanpa mengunduh pemasang: tambahkan ikon rxn.gg ke layar utama iPhone, iPad, Android atau Dock Mac agar terbuka di jendela terpisah.',
  },
  ships: {
    desktop: {
      line: 'Terminal di jendela sendiri, di semua monitor Anda. Wallet Anda tetap menandatangani di browser. Belum bertanda tangan: Windows mungkin meminta Anda mengonfirmasi.',
      action: 'Unduh untuk Windows',
    },
    android: {
      line: "Tersedia di toko Solana Seeker — aplikasi RXN layar penuh untuk Solana Seeker dan Android.",
      action: 'Unduh untuk Android',
    },
    bot: {
      line: 'Alert harga, funding, dan likuidasi, posisi Anda lewat perintah /status, dan tautan trade yang terbuka di RXN.',
      action: 'Buka di Telegram',
      actionNamed: 'Buka {bot}',
    },
  },
  more: 'Trading dengan agen AI? <docs>Agen di dokumentasi</docs> · atau langsung <terminal>buka terminal</terminal>',
  install: {
    go: 'Tambah pintasan',
    installed: 'Sudah terpasang di perangkat ini. Buka RXN dari layar utama atau daftar aplikasi Anda.',
    share: 'Ketuk <icon></icon> <b>Bagikan</b>, lalu <b>Tambah ke Layar Utama</b>.',
    elsewhere: 'Chrome dan Edge: Instal di bilah alamat atau menu. Safari di Mac: File → Tambahkan ke Dock.',
    apple: 'Di iPhone atau iPad: Bagikan, lalu Tambah ke Layar Utama.',
  },
} satisfies Messages['apps'];

export default apps;
