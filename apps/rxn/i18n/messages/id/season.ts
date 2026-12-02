import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: 'Musim {n} — segera',
  word: 'Segera',
  points: 'Saat musim dibuka, poin akan mengikuti biaya yang Anda bayar di RXN.',
  leaderboard: 'Saat musim dibuka, peringkat trader RXN berdasarkan volume dan PnL ada di sini.',
  meta: {
    points: {
      title: 'Poin RXN | Musim 1 — segera',
      description: 'Poin RXN, Musim 1: segera. Poin akan mengikuti biaya builder yang dibayar di RXN. Poin tidak memiliki nilai uang.',
      alt: 'Poin RXN — Musim 1, segera: poin akan mengikuti biaya builder yang dibayar di RXN. Poin tidak memiliki nilai uang.',
    },
    leaderboard: {
      title: 'Papan Peringkat RXN | Musim 1 — segera',
      description: 'Papan Peringkat RXN, Musim 1: segera. Trader RXN berdasarkan volume dan PnL, dari data publik Hyperliquid.',
      alt: 'Papan Peringkat RXN — Musim 1, segera: trader RXN berdasarkan volume dan PnL.',
    },
  },
} satisfies Messages['season'];

export default season;
