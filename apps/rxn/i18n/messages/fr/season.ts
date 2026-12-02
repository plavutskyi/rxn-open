import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: 'Saison {n} — bientôt',
  word: 'Bientôt',
  points: 'À l’ouverture de la saison, les points suivront les frais que vous payez sur RXN.',
  leaderboard: 'À l’ouverture de la saison, le classement des traders RXN par volume et PnL sera ici.',
  meta: {
    points: {
      title: 'Points RXN | Saison 1 — bientôt',
      description: 'Points RXN, Saison 1 : bientôt. Les points suivront les frais de builder payés sur RXN. Les points n’ont aucune valeur monétaire.',
      alt: 'Points RXN — Saison 1, bientôt : les points suivront les frais de builder payés sur RXN. Les points n’ont aucune valeur monétaire.',
    },
    leaderboard: {
      title: 'Classement RXN | Saison 1 — bientôt',
      description: 'Classement RXN, Saison 1 : bientôt. Les traders RXN par volume et PnL, d’après les données publiques d’Hyperliquid.',
      alt: 'Classement RXN — Saison 1, bientôt : les traders RXN par volume et PnL.',
    },
  },
} satisfies Messages['season'];

export default season;
