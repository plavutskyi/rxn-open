import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: '分離のみ',
    reduceOnly: '決済のみ',
    notPermitted: '許可なし',
  },
  // One sentence behind each mark.
  about: {
    hyperp: '外部の参照価格はありません。オラクルは自身のマーク価格の8時間平均のため、偏った側に資金調達が大きく不利に働くことがあります。',
    hyperpTerms: '分離証拠金のみ、レバレッジは最大{lev}。',
    isolated: 'この市場でHyperliquidが受け付けるのは分離証拠金のみです。',
    strict: '分離証拠金のみで、ポジションを閉じるまで証拠金は引き出せません。',
    reduceOnly: '{dex}ではこの口座は決済のみに設定されています。ポジションを減らす注文だけが通ります。',
    removed: '{dex}はデプロイヤーが承認した口座の注文のみ受け付けます。この口座の承認は取り消されました。',
    notApproved: '{dex}はデプロイヤーが承認した口座の注文のみ受け付けます。この口座はリストにありません。',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: 'この市場ではクロス証拠金を使えません。Hyperliquidが受け付けるのは分離のみです。',
    marginStays: 'このポジションから証拠金は引き出せません。ポジションを閉じるにつれて戻ります。',
  },
  send: {
    reduceOnly: '「決済のみ」で送信します。{dex}ではこの口座は決済のみのため、注文がポジションを超えて建つことはありません。',
    rest: '「決済のみ」で送信します。保有分を決済し、ポジションを超える部分は建ちません。',
    unread: '「決済のみ」で送信します。ポジションを読み取れなかったため、注文は保有分の決済のみ行います。',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: '{dex}ではこの口座は決済のみのため、{coin}を建てる注文は送信せず、残りの操作は送信しました。',
    notApproved: '{dex}がこの口座を承認していないため、{coin}を建てる注文は送信せず、残りの操作は送信しました。',
    removed: '{dex}がこの口座の承認を取り消したため、{coin}を建てる注文は送信せず、残りの操作は送信しました。',
    cross: 'この市場でHyperliquidが受け付けるのは分離証拠金のみのため、{coin}を建てる注文は送信せず、残りの操作は送信しました。',
    other: 'Hyperliquid自身のルールで受け付けられないため、{coin}を建てる注文は送信せず、残りの操作は送信しました。',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: '証拠金',
    cross: '全市場でクロス可',
    isolated: '分離のみ',
    mixed: '{n}市場中{cross}市場でクロス可',
    rest: '残りは分離のみ',
    about: 'HIP-3の取引所では、デプロイヤーが市場ごとにクロス証拠金を有効にします。',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: '価格制限で待機中',
    heldNote: '制限を超えると注文は約定しません。価格が戻ると再開します。',
    waiting: 'トリガー待ち',
  },
} satisfies Messages['venueRules'];

export default venueRules;
