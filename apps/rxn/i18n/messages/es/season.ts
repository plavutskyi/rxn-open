import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: 'Temporada {n}: próximamente',
  word: 'Próximamente',
  points: 'Cuando abra la temporada, los puntos seguirán las comisiones que pagas en RXN.',
  leaderboard: 'Cuando abra la temporada, aquí estará la clasificación de traders de RXN por volumen y PnL.',
  meta: {
    points: {
      title: 'Puntos de RXN | Temporada 1: próximamente',
      description: 'Puntos de RXN, Temporada 1: próximamente. Los puntos seguirán la comisión de builder pagada en RXN. Los puntos no tienen valor monetario.',
      alt: 'Puntos de RXN, Temporada 1, próximamente: los puntos seguirán la comisión de builder pagada en RXN. Los puntos no tienen valor monetario.',
    },
    leaderboard: {
      title: 'Clasificación de RXN | Temporada 1: próximamente',
      description: 'Clasificación de RXN, Temporada 1: próximamente. Traders de RXN por volumen y PnL, con datos públicos de Hyperliquid.',
      alt: 'Clasificación de RXN, Temporada 1, próximamente: traders de RXN por volumen y PnL.',
    },
  },
} satisfies Messages['season'];

export default season;
