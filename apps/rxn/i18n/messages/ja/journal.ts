/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: '取引',
  lead: 'ご自身の取引を、エントリー時の相場とともに。',
  device: 'メモはこの端末にだけ保存されます。',
  empty: '過去30日間にご自身の取引はありません。',
  more: 'さらに表示',
  open: '保有中',
  capped: 'Hyperliquidが返すのは直近2,000件の約定です：それより古い取引はここにありません。',
  partial: '一部の相場データを読み込めませんでした：その記録は「未読込」と表示されます。',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: '資金調達前',
  noFunding: '一部の資金調達を読み込めませんでした：該当の取引は手数料後・資金調達前です。次回の訪問で読み込みます。',
  // While the funding of the trades' hours is still being read.
  fundingReading: '資金調達を読み込み中：それまでは手数料後の結果です。',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: '他の取引所の一部市場：手数料後・資金調達前 — Hyperliquidがその資金調達をすべては返しません。',
  entry: 'エントリー価格',
  funding: '資金調達率',
  fundingRate: '1時間あたり {rate}',
  trend: 'トレンド',
  frames: {
    h1: '1時間',
    h4: '4時間',
    d1: '1日',
  },
  way: {
    up: '上昇',
    down: '下落',
    flat: '横ばい',
    unread: '未読込',
  },
  align: {
    with: 'トレンド方向',
    against: 'トレンドに逆行',
    mixed: '混在',
    unread: '未読込',
  },
  checks: {
    AGAINST_TREND: 'トレンドに逆行',
    REENTRY_AFTER_GUARD: 'Guard後の再エントリー',
    TOPUP_AFTER_LIMIT: '日次上限後の入金',
    OVERNIGHT: 'オーバーナイト保有',
  },
  plan: 'プラン',
  noPlan: 'プランなし',
  why: {
    trend: 'トレンド',
    level: '価格帯',
    news: 'ニュース',
    other: 'その他',
  },
  planLine: '{why} · 損切り {stop} · リスク {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: '結果',
  resultLine: {
    funded: '損益 {pnl} · 手数料 {fees} · 資金調達 {funding}',
    reading: '損益 {pnl} · 手数料 {fees} · 資金調達 読み込み中',
    unread: '損益 {pnl} · 手数料 {fees} · 資金調達 未読み込み',
    hip3: '損益 {pnl} · 手数料 {fees} · この市場の資金調達はHyperliquidがすべては返しません',
  },
  news: 'その時間のニュース',
  noNews: 'その時間のニュースはありません',
  note: '自分のメモ',
  add: 'メモを追加',
  edit: '編集',
  save: '保存',
  cancel: 'キャンセル',
  placeholder: 'なぜエントリーしたか、何を見たか',
  notSaved: 'このブラウザは何も保存しません：メモは今回の訪問中だけ残ります。',
  mirror: {
    title: '今週',
    with: 'トレンド方向',
    against: 'トレンドに逆行',
    afterGuard: 'Guard後',
    kept: 'プラン順守',
    broken: 'プラン違反',
    mixed: '混在',
    unread: '未読込',
    closed: '決済済み',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count}件 資金調達前',
    reading: '資金調達を読み込み中',
    planPending: '資金調達の読み込み後に表示',
    open: '保有中',
    none: '今週決済された取引はありません。',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: '未集計：今週決済されたうち、30日以上前または読み込んだ最古の約定より前に建てた{count}件。',
    before: 'Hyperliquidが返すのは直近2,000件の約定です：今週の{date}より前は集計されていません。',
    about: '今週の集計方法',
    about1: 'トレンド方向：エントリー時に1時間・4時間・1日がすべて取引の方向。逆行：3つとも逆。混在：それ以外。',
    about2: 'Guard後：Guardが同じ市場・同じ方向を6時間以内に2回決済した後に建てた取引。',
    about3: '今週（この端末の時計で月曜〜日曜）に決済された取引と、手数料と資金調達を差し引いた結果。',
    about3Fees: '今週（この端末の時計で月曜〜日曜）に決済された取引と、手数料を差し引いた結果。資金調達は読み込めた分のみ。',
    about4: 'トレンドは価格がすでにたどった動きで、予測ではありません。',
    // {times}: «1.5».
    about5: 'プラン違反：プラン付きで開いた取引がプランのサイズを超えたか、プランのリスクの{times}倍を超えて損失。',
  },
};

export default journal;
