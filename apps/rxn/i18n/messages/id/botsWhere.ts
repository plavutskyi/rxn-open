/** Where a bot runs now in Indonesian, from `../en/botsWhere.ts`: the same keys, the same placeholders. */
const botsWhere = {
  app: 'Berjalan di aplikasi RXN di komputer ini, juga saat jendelanya ditutup, selama RXN tetap di halaman trading.',
  tab: 'Berjalan selama tab ini terbuka.',
  window: 'Berjalan selama jendela ini terbuka.',
  elsewhere: 'Berjalan di tab atau jendela lain.',
  trayOpen: 'Buka RXN',
  trayStopAll: 'Hentikan semua bot',
  trayQuit: 'Keluar dari RXN',
  trayRunning: 'RXN · {n, plural, other {# bot berjalan}}',
  awayTitle: 'Bot Anda tetap berjalan',
  awayBody: 'RXN menjalankannya selama komputer menyala. Buka atau tutup RXN dari ikonnya di dekat jam.',
  stopAllNote: 'Menghentikan semua bot sekarang — jalannya autopilot, salinan, grid, dan chase — dan membatalkan order mereka di Hyperliquid, beserta TWAP yang Anda mulai di RXN di browser atau aplikasi ini. TWAP yang dimulai di tempat lain tetap berjalan. Stop pada posisi terbuka tetap ada sampai Anda menutupnya.',
  stopAllNoteShadow: 'Menghentikan semua bot live sekarang — jalannya autopilot, salinan, grid, dan chase — dan membatalkan order mereka di Hyperliquid, beserta TWAP yang Anda mulai di RXN di browser atau aplikasi ini. TWAP yang dimulai di tempat lain tetap berjalan. Stop pada posisi terbuka tetap ada sampai Anda menutupnya. Bot dalam mode bayangan tetap berjalan: hentikan masing-masing di kartunya.',
  stopAllLine: 'Menghentikan semua bot dan membatalkan ordernya. Stop pada posisi terbuka tetap ada.',
  stopAllLineShadow: 'Menghentikan semua bot live dan membatalkan ordernya. Bot dalam mode bayangan tetap berjalan.',
  details: 'Detail',
  leftGrid: 'grid {coin}',
  leftChase: 'chase {coin}',
  leftTwaps: '{n, plural, other {# TWAP}} yang dimulai di RXN',
  leftTwapsUnread: 'TWAP yang dimulai di RXN (Hyperliquid tidak menampilkannya)',
  stopLeft: 'Belum berhenti: {what}. Mungkin masih berjalan — tekan Hentikan semua lagi, atau hentikan di terminal.',
};

export default botsWhere;
