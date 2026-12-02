import type { Messages } from '../index.ts';

const meta = {
  home: {
    title: 'RXN — Terminal pro untuk semua pasar Hyperliquid, 24/7',
    description: 'Futures perpetual saham, emas, minyak, forex, dan kripto 24/7 di semua pasar Hyperliquid. Lihat biaya penuh sebelum klik. Dana tetap milik Anda.',
    alt: 'RXN — Semua pasar. Satu terminal. NVDA di hari Minggu. BTC jam 3 pagi. Terminal RXN di NVDA saat NYSE tutup: grafik, buku order, dan tiket order.',
  },
  trade: {
    title: 'Terminal RXN | Futures perpetual di Hyperliquid',
    description: 'Grafik live, buku order, tiket order, dan posisi untuk semua pasar Hyperliquid: kripto, saham, indeks, emas, minyak, dan forex. Buka tanpa wallet.',
    alt: 'Terminal RXN — futures perpetual di semua pasar Hyperliquid: kripto, saham, indeks, Pra-IPO, emas, minyak, dan forex. Buka tanpa wallet.',
    heading: 'Terminal RXN: futures perpetual di semua pasar Hyperliquid',
  },
  docs: {
    title: 'Dokumentasi RXN | Kunci, biaya, Guard, dan deposit',
    description: 'Cara kerja RXN: kunci yang bisa trading tapi tidak bisa menarik dana, biaya, alamat builder, Guard, deposit, agen, dan risiko futures perpetual.',
    alt: 'Dokumentasi RXN — cara kerja RXN: kunci, biaya, Guard, deposit, dan risiko futures perpetual.',
  },
  points: {
    title: 'Poin RXN | Peringkat Musim 1',
    description: 'Poin RXN Musim 1: poin Anda, peringkat Anda, dan wallet teratas, dari biaya builder yang dibayar di RXN. Poin tidak memiliki nilai uang.',
    alt: 'Poin RXN — Musim 1: poin dari biaya builder yang dibayar di RXN, peringkat Anda, dan wallet teratas, 12 minggu. Poin tidak memiliki nilai uang.',
  },
  leaderboard: {
    title: 'Papan Peringkat RXN | Trader teratas: volume dan PnL',
    description: 'Trader RXN teratas Musim 1 berdasarkan volume dan PnL — minggu ini, empat minggu terakhir, dan sepanjang musim — dari data publik Hyperliquid.',
    alt: 'Papan Peringkat RXN — trader RXN teratas Musim 1 berdasarkan volume dan PnL: minggu ini, empat minggu terakhir, dan sepanjang musim.',
  },
  referrals: {
    title: 'Referral RXN | 25% biaya RXN, dibayar tiap Senin',
    description: 'Bagikan tautan referral RXN dan dapatkan 25% biaya RXN yang dibayar trader Anda, selama 12 bulan sejak trade pertama mereka. Dibayar tiap Senin dalam USDC.',
    alt: 'Referral RXN — bagikan tautan Anda dan dapatkan 25% biaya RXN yang dibayar trader Anda, selama 12 bulan sejak trade pertama mereka, dibayar tiap Senin dalam USDC.',
  },
  portfolio: {
    title: 'Portofolio RXN | Akun Hyperliquid Anda di satu halaman',
    description: 'Nilai akun dan PnL dari waktu ke waktu, saldo, posisi, order terbuka, riwayat trade, funding, serta deposit dan penarikan akun Hyperliquid Anda. Hanya baca.',
    alt: 'Portofolio RXN — akun Hyperliquid Anda di satu halaman: nilai dan PnL dari waktu ke waktu, saldo, posisi, order, dan riwayat. Hanya baca.',
  },
  markets: {
    title: 'Pasar RXN | Semua futures perpetual Hyperliquid, live',
    description: 'Harga live, perubahan 24j, volume, Open Interest, dan funding rate setiap futures perpetual Hyperliquid: kripto, saham, indeks, komoditas, dan forex.',
  },
  agents: {
    title: 'Agen RXN | Pilih agen trading AI. Ia trading untuk Anda.',
    description: 'Agen trading AI buatan trader, diperingkat dari fill nyata di Hyperliquid. Jalankan dengan anggaran Anda. Kreator dapat 30% biaya RXN, untung atau rugi.',
    alt: 'Agen RXN — pilih agen dan ia trading untuk Anda di akun Hyperliquid Anda sendiri. Diperingkat dari fill nyata; kreator mendapat 30% biaya RXN, untung atau rugi.',
  },
  apps: {
    title: 'Dapatkan RXN | Aplikasi web, Windows, Android, Telegram',
    description: 'Pasang RXN sebagai aplikasi web di ponsel atau komputer mana pun. Aplikasi Windows dan Android serta bot Telegram mendapat tombol unduh di sini saat rilis.',
    alt: 'Dapatkan RXN — aplikasi web bisa dipasang dari browser hari ini; aplikasi Windows dan Android serta bot Telegram menyusul.',
  },
} satisfies Messages['meta'];

export default meta;
