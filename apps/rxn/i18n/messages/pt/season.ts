import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: 'Temporada {n} — em breve',
  word: 'Em breve',
  points: 'Quando a temporada abrir, os pontos vão seguir as taxas que você paga na RXN.',
  leaderboard: 'Quando a temporada abrir, o ranking dos traders da RXN por volume e PnL fica aqui.',
  meta: {
    points: {
      title: 'Pontos RXN | Temporada 1 — em breve',
      description: 'Pontos RXN, Temporada 1: em breve. Os pontos vão seguir a taxa de builder paga na RXN. Pontos não têm valor em dinheiro.',
      alt: 'Pontos RXN — Temporada 1, em breve: os pontos vão seguir a taxa de builder paga na RXN. Pontos não têm valor em dinheiro.',
    },
    leaderboard: {
      title: 'Ranking RXN | Temporada 1 — em breve',
      description: 'Ranking RXN, Temporada 1: em breve. Traders da RXN por volume e PnL, com dados públicos da Hyperliquid.',
      alt: 'Ranking RXN — Temporada 1, em breve: traders da RXN por volume e PnL.',
    },
  },
} satisfies Messages['season'];

export default season;
