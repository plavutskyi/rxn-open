import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: 'Сезон {n} — скоро',
  word: 'Скоро',
  points: 'Когда сезон откроется, баллы будут начисляться за комиссии, которые вы платите на RXN.',
  leaderboard: 'Когда сезон откроется, здесь будет рейтинг трейдеров RXN по объёму и PnL.',
  meta: {
    points: {
      title: 'Баллы RXN | Сезон 1 — скоро',
      description: 'Баллы RXN, сезон 1 — скоро. Баллы будут начисляться за комиссию билдера, уплаченную на RXN. Баллы не имеют денежной стоимости.',
      alt: 'Баллы RXN — сезон 1, скоро: баллы будут начисляться за комиссию билдера, уплаченную на RXN. Баллы не имеют денежной стоимости.',
    },
    leaderboard: {
      title: 'Рейтинг RXN | Сезон 1 — скоро',
      description: 'Рейтинг RXN, сезон 1 — скоро. Трейдеры RXN по объёму и PnL, по публичным данным Hyperliquid.',
      alt: 'Рейтинг RXN — сезон 1, скоро: трейдеры RXN по объёму и PnL.',
    },
  },
} satisfies Messages['season'];

export default season;
