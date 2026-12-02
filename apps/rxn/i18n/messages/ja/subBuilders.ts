import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Japanese: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: '送信されていません：RXN 手数料のうち{who}への配分が合計 {total}% で、このサイトで設定された上限 {limit}% を超えています。配分なしで送ると、誰にも気づかれずに失われます。決済と保有分の売却は引き続き行えます。',
    whole: '送信されていません：RXN 手数料のうち{who}への配分が合計 {total}% で、手数料全体を超えています。配分なしで送ると、誰にも気づかれずに失われます。決済と保有分の売却は引き続き行えます。',
    split: '決済する注文は配分なしで送信され、新規の注文は保留されました。{held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: '作者',
    agent: 'エージェントの作成者',
    partner: 'パートナー',
    order: 'この注文',
    two: '{a}と{b}',
    three: '{a}、{b}、{c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
