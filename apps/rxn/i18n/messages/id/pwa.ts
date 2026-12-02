import type { Messages } from '../index.ts';

const pwa = {
  install: {
    go: 'Pasang RXN',
    share: 'Ketuk <icon></icon> Bagikan, lalu Tambah ke Layar Utama.',
  },
  alerts: {
    on: 'Alert',
    blocked: 'Alert diblokir',
    allow: 'Izinkan notifikasi untuk situs ini di pengaturan browser.',
    full: 'Saat ini tidak ada tempat untuk alert saat RXN ditutup. Selama RXN terbuka, alert tetap datang.',
    account: 'Akun ini sudah mencapai jumlah perangkat terbanyak dari jaringan ini untuk alert saat RXN ditutup. Selama RXN terbuka di sini, alert tetap datang.',
    busy: 'Terlalu banyak perangkat baru dari jaringan ini hari ini. Selama RXN terbuka, alert tetap datang.',
  },
  bell: {
    title: 'Alert harga · {coin}',
    field: 'Harga alert untuk {coin}',
    add: 'Tambah',
    none: 'Belum ada alert di {coin}. Ketik harga: Anda akan mendengar bunyi saat pasar melewatinya.',
    side: '{op, select, above {Di atas} other {Di bawah}}',
    remove: 'Hapus alert {op, select, above {di atas} other {di bawah}} {price}',
  },
  window: {
    full: 'Layar penuh',
    exitFull: 'Keluar layar penuh',
    close: 'Tutup',
    openWindows: 'Blok terbuka',
    goOut: 'Buka di monitor lain',
    backToDesk: 'Kembali ke meja',
    confirmInWallet: 'Konfirmasi di wallet Anda',
    outTray: 'Blok di monitor lain',
    bringBack: 'Kembalikan {title}',
    loading: 'Memuat',
    snap: 'Taruh di sini',
  },
  offline: {
    title: 'Tidak ada koneksi',
    retry: 'Coba lagi',
  },
  desktop: {
    title: 'RXN untuk desktop',
    soon: 'Trading segera dibuka',
  },
  wayBack: {
    label: 'Tinggalkan halaman ini',
    terminal: 'Buka terminal',
    download: 'Dapatkan RXN untuk Windows',
    home: 'Beranda',
  },
  aggCheck: {
    wait: 'Sebentar: AGG meminta verifikasi singkat karena banyak orang sedang masuk.',
    wrongWay: 'Buka ini dari tiket prediksi di RXN.',
    done: 'Selesai. Kembali ke tiket.',
    failed: 'Verifikasi gagal dimuat. Tutup jendela ini dan coba lagi.',
  },
} satisfies Messages['pwa'];

export default pwa;
