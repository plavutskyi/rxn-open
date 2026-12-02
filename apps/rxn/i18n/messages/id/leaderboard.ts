import type { Messages } from '../index.ts';

const leaderboard = {
  title: 'Papan Peringkat',
  past: 'Hasil masa lalu, bukan janji.',
  card: {
    kicker: 'MUSIM {season} · {metric, select, volume {VOLUME} other {PNL}} · {period, select, week {MINGGU INI} month {4 MINGGU TERAKHIR} other {MUSIM}}',
  },
  post: '{metric, select, volume {Volume {figure}} other {PnL {figure}}} di RXN {period, select, week {pada minggu {week}} month {dalam 4 minggu terakhir} other {sepanjang Musim {season} sejauh ini}}: peringkat #{rank} dari {of}.',
  sub: 'Musim {n} · Trader RXN',
  volume: 'Volume',
  pnl: 'PnL',
  week: 'Minggu',
  month: 'Bulan',
  season: 'Musim',
  table: 'Tabel',
  period: 'Periode',
  search: 'Cari wallet 0x…',
  searchLabel: 'Cari wallet',
  you: 'Anda',
  notOn: 'Belum ada di tabel ini',
  share: 'Bagikan',
  rank: '#',
  trader: 'Wallet',
  showMore: 'Tampilkan lebih banyak',
  noMatch: 'Tidak ada wallet di tabel ini yang cocok.',
  noOne: 'Belum ada siapa pun di tabel ini.',
  ranked: '{n} masuk peringkat',
  top: '{shown} teratas dari {of}',
  how: 'Cara penghitungannya',
  rule1: 'Volume adalah yang Anda trading lewat RXN. Minggu di mana aturan poin menandai sepersepuluh atau lebih fill Anda sendiri tidak dihitung sama sekali.',
  rule2: 'PnL adalah hasil dalam dolar dari setiap minggu yang masuk tabel PnL mingguan: $1.000 di akun, $25.000 volume trading di RXN, 5 fill penutupan di minimal 2 hari berbeda, dan leverage tidak pernah di atas 20×.',
  rule3: 'Bulan adalah empat minggu terakhir musim ini; Musim adalah semua minggu sejauh ini. Diperbarui seminggu sekali, setelah minggu tersebut dinilai.',
  rule4: 'Dihitung dari data publik Hyperliquid atas fill RXN.',
  notYetLine: 'Trading di RXN minggu ini untuk masuk tabel pertama: volume dan PnL.',
  openTerminal: 'Buka terminal',
} satisfies Messages['leaderboard'];

export default leaderboard;
