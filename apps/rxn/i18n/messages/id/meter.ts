import type { Messages } from '../index.ts';

/** Penghitung biaya di rxn.gg/portfolio: 30 hari terakhir dan ringkasan minggu ini. Hanya fakta: tanpa penilaian, tanpa «trade lebih banyak». */
const meter = {
  month: '30 hari terakhir',
  week: '7 hari terakhir',
  since: 'Sejak {day}',
  volume: 'Volume',
  fees: 'Biaya',
  funding: 'Funding',
  net: 'Hasil bersih',
  netNote: '{funding, select, part {trade yang ditutup, setelah biaya; funding sebagian} other {trade yang ditutup, setelah biaya dan funding}}',
  share: 'Biaya = {pct} dari rata-rata nilai akun ({value})',
  perDay: 'Trade per hari',
  closed: '{n, plural, other {# trade ditutup}}',
  makerTaker: 'Maker · Taker',
  ofVolume: 'porsi volume',
  guard: 'Guard terpicu',
  times: '{n, plural, other {# kali}}',
  noneMonth: 'Tidak ada trade dalam 30 hari terakhir.',
  noneWeek: 'Tidak ada trade dalam 7 hari terakhir.',
  about: 'Cara angka-angka ini dihitung',
  about1: 'Dari fill dan funding Anda di Hyperliquid: angka yang sama dengan kartu Hasil Anda. Hanya posisi tertutup.',
  about2: 'Biaya: semua biaya perpetual, dari Hyperliquid dan RXN. Volume: angka Hyperliquid sendiri, perpetual dan spot.',
  about3: 'Maker: order Anda menunggu di buku order. Taker: order langsung terisi dari buku order.',
  about4: 'Guard: stop RXN sebelum harga likuidasi. Terpicu: menutup sebuah posisi.',
  about5: 'Setiap angka dibulatkan ke arah yang kurang menguntungkan bagi Anda.',
  about6: 'Hasil bersih hanya menghitung trade yang sudah ditutup; PnL di atas juga menghitung posisi terbuka.',
} satisfies Messages['meter'];

export default meter;
