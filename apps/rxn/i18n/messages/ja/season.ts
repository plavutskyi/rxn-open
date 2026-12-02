import type { Messages } from '../index.ts';

/** The points season before it opens: «soon» — no dates, no week's number, no tables. */
const season = {
  soon: 'シーズン{n}・まもなく開始',
  word: 'まもなく',
  points: 'シーズン開始後、ポイントはRXNで支払った手数料に応じて付与されます。',
  leaderboard: 'シーズン開始後、RXNトレーダーの取引高と損益のランキングをここに表示します。',
  meta: {
    points: {
      title: 'RXNポイント｜シーズン1まもなく開始',
      description: 'RXNポイント・シーズン1はまもなく開始。ポイントはRXNで支払ったBuilder手数料に応じて付与されます。ポイントに現金価値はありません。',
      alt: 'RXNポイント・シーズン1、まもなく開始：ポイントはRXNで支払ったBuilder手数料に応じて付与されます。ポイントに現金価値はありません。',
    },
    leaderboard: {
      title: 'RXNランキング｜シーズン1まもなく開始',
      description: 'RXNランキング・シーズン1はまもなく開始。RXNトレーダーを取引高と損益で。Hyperliquidの公開データから算出します。',
      alt: 'RXNランキング・シーズン1、まもなく開始：RXNトレーダーを取引高と損益で。',
    },
  },
} satisfies Messages['season'];

export default season;
