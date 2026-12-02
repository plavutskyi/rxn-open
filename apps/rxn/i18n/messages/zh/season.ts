import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: '第{n}赛季 · 即将开启',
  word: '即将开启',
  points: '赛季开启后，积分将按您在 RXN 支付的费用计算。',
  leaderboard: '赛季开启后，这里将显示 RXN 交易者按成交额和盈亏的排名。',
  meta: {
    points: {
      title: 'RXN 积分｜第1赛季即将开启',
      description: 'RXN 积分第1赛季即将开启。积分将按您在 RXN 支付的 Builder 费用计算。积分不具有任何现金价值。',
      alt: 'RXN 积分第1赛季即将开启：积分将按您在 RXN 支付的 Builder 费用计算。积分不具有任何现金价值。',
    },
    leaderboard: {
      title: 'RXN 排行榜｜第1赛季即将开启',
      description: 'RXN 排行榜第1赛季即将开启。RXN 交易者按成交额和盈亏排名，数据来自 Hyperliquid 公开数据。',
      alt: 'RXN 排行榜第1赛季即将开启：RXN 交易者按成交额和盈亏排名。',
    },
  },
} satisfies Messages['season'];

export default season;
