import type { Messages } from '../index.ts';

/**
 * セーフティの文言、日本語。原文は `en/safety.ts`。上限は抑えるだけで、約束はしない。
 */
const safety = {
  group: 'セーフティ',
  strict: {
    label: '厳格モード',
    hint: '上限を超えると新しい取引を止めます',
  },
  trades: {
    label: '1日の取引数',
    hint: '午前0時からの新規取引の上限',
    empty: '上限なし',
  },
  streak: {
    label: '連続の損失',
    hint: 'その後は新規取引なしで休止',
    off: 'オフ',
    pause: '休止',
    hours: '{h}時間',
  },
  honest: '上限は損失そのものを抑えません。スリッページや清算でストップより多く失うことがあります。止められるのは RXN から送る注文だけです。',
  warns: '常に知らせます：損失の後のより大きな取引と、含み損のポジションへの買い増し。',
  glance: {
    strict: '厳格',
    trades: '1日{n, plural, other {#回}}',
    streak: '{n, plural, other {#回}}負けで休止',
  },
  find: {
    RISK_OVER: 'リスク {risk}：1取引の上限 {limit} を超えています',
    RISK_OVER_MARGIN: 'ストップなし：証拠金 {risk} がリスクに。1取引の上限 {limit} を超えています',
    RISK_OVER_ACCOUNT: 'ストップなし：口座全体がリスクに。1取引の上限は {limit} です',
    TRADES_DAY: '今日の取引：{limit}回中{n}回。新規は{when}から',
    LOSS_STREAK: '{n, plural, other {#回}}連続の損失：{when}まで休止',
    SIZE_UP: '損失を出した直前の取引より大きい：{usd}（前回 {last}）',
    ADD_TO_LOSER: '含み損の{side, select, long {ロング} other {ショート}}に追加：現在 {usd}',
    UNREAD: '今日の取引を読み込み中…',
    UNREAD_POSITION: 'ポジションを読み込み中…',
    UNREAD_PRICE: '注文の価格を計算中…',
  },
  held: '厳格モード：{say}。決済はできます。',
  open: 'マイルール',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: '最長の連続損失：{n, plural, other {#回}}連続、{usd}',
    make: 'ルールにする',
  },
} satisfies Messages['safety'];

export default safety;
