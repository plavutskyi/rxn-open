import type { Messages } from '../index.ts';

/** Hyperliquidの口座モードをわかりやすく：rxn.gg/portfolioのカードと、注文チケット下の1行。Hyperliquidのドキュメントにある事実だけで、切り替えの勧めや、どのモードが良いかの評価は書きません。 */
const mode = {
  title: '口座モード',
  name: {
    standard: '標準',
    unified: '統合アカウント',
    portfolio: 'ポートフォリオマージン',
  },
  means: {
    standard: '無期限先物の取引所ごとに残高があり、現物とは別です。ポジションは自分の取引所の残高からのみ証拠金を使います。',
    unified: 'トークンごとに残高は1つで、現物にあります。そのUSDCが、Hyperliquidの無期限先物とUSDCで決済するすべての取引所の証拠金です。',
    portfolio: '現物と無期限先物を1つのポートフォリオとして証拠金を計算します。HYPEやBTCなどのトークンも、価値の一部が証拠金に算入されます。',
    other: 'Hyperliquidはこのモードを「{name}」と呼びます。RXNは標準口座と同じく、取引所ごとに証拠金を計算します。',
  },
  fact: {
    venues: 'HIP-3と予測市場',
    venuesApart: 'HIP-3の取引所ごとに残高があり、予測市場は現物から購入します。',
    venuesShared: 'USDC建ての取引所と予測市場は1つのUSDC残高を共有し、他のトークン建てならそのトークンを使います。',
    liquidation: '清算',
    byVenue: '同じ取引所のクロスポジションはその残高を共有し、まとめて清算されます。分離ポジションは自身の証拠金だけで成り立ちます。',
    byAccount: '証拠金率が{ratio}を超えると段階的に',
    actions: '1日のアクション数',
    upTo: '最大{n}',
    noCap: '1日の上限なし',
    limits: '上限',
    capped: 'Hyperliquidの上限に達すると、口座はポートフォリオマージンを使わない証拠金計算に戻ります。',
  },
  others: 'モードの違い',
  this: 'この口座',
  change: {
    money: {
      venue: '無期限先物の取引所ごとに残高があり、現物とは別です。',
      token: 'トークンごとに残高は1つで現物にあり、そのトークンのすべての取引所で使います。',
      portfolio: '現物と無期限先物を1つのポートフォリオとして証拠金を計算します。',
    },
    collateral: {
      none: '取引所の証拠金になるのは、その取引所のトークンだけです。',
      some: 'HYPEやBTCなどのトークンも、価値の一部が証拠金に算入されます。',
    },
    liquidation: {
      venue: '同じ取引所のクロスポジションはその残高を共有し、まとめて清算されます。分離ポジションは自身の証拠金だけで成り立ちます。',
      account: '証拠金率が{ratio}を超えると、口座は段階的に清算されることがあります。',
    },
    actions: {
      none: '1日のアクション数に上限はありません。',
      limit: '1日最大{n}アクション。',
    },
  },
  set: 'これはHyperliquid上の口座の設定で、ここでは表示のみです。RXNのキーが変更することはありません。',
  docs: 'Hyperliquidのドキュメント',
  about: 'このモードの意味',
  more: '資産ページで自分のモードを見る',
} satisfies Messages['mode'];

export default mode;
