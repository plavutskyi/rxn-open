import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: 'デモ取引ガイド',
  of: '{n}/{total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'ステップ {n}/{total}：{title}',
  close: 'デモ取引ガイドを今後表示しない',
  fold: 'デモ取引ガイドをたたむ',
  folded: 'デモ取引ガイド',
  skip: 'スキップ',
  done: '完了',
  skipped: 'スキップ済み',
  steps: {
    trade: '取引',
    stop: '損切り',
    exit: '決済',
    plan: '計画',
    bot: 'ボット',
  },
  trade: {
    title: '初めての取引',
    do: '金額を選び、ロングかショートを押します。',
    why: '押す前に、注文画面が最大損失と支払額を表示します。',
    go: '注文画面を開く',
    glow: '押す前に確認',
  },
  stop: {
    title: '損失を広げない',
    do: 'ポジションに損切りを置きます。',
    why: '損失を決めた価格の近くで抑えます。急な相場では少し不利に約定することがあります。',
    at: 'ポジションは {price} で決済されます。',
    none: 'まず取引を開きます：ステップ1。',
    go: '損切りを置く',
    change: '損切りを変える',
    glow: 'あなたの損切り',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'あなたのポジション',
  },
  exit: {
    title: '手じまい',
    do: '半分を決済し、残りも決済します — ポジションから。',
    why: '半分を決済すると結果の一部が確定し、残りは保有したままです。',
    go: 'ポジションを開く',
    glow: '半分または全部を決済',
  },
  plan: {
    title: '自分の計画',
    do: '次の取引の前に3行。',
    why: '相場に試される前に、どこで間違いと認めるかを決めます。',
    lights: '値動き',
    lightsAbout: '1時間・4時間・1日で価格が動いた方向。起きたことで、予測ではありません。',
    frame: '{frame, select, 1h {1時間} 4h {4時間} other {日足}}',
    way: '{way, select, up {上昇} down {下落} flat {横ばい} other {未読み込み}}',
    side: '方向',
    long: 'ロング',
    short: 'ショート',
    whyLabel: '入る理由',
    whys: {
      trend: 'トレンド',
      level: '価格帯',
      news: 'ニュース',
      other: 'その他',
    },
    wrong: '間違いと認める価格',
    take: '利確する価格',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Guardはここで成行決済。価格が飛べば先で約定も。',
    keep: '計画を保存',
    kept: '計画を保存しました。損切りと利確がポジションに入っています。',
    // The same, for a plan with no take: only its stop is set.
    keptStop: '計画を保存しました。損切りがポジションに入っています。',
    keptNoPosition: '計画を保存しました。次の取引で使えます。',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'このブラウザは計画を保存しませんでした。今回の訪問中のみ有効です。',
    notKeptOnPosition: '損切りと利確はポジションに設定済みですが、このブラウザは計画を保存しませんでした。',
    notKeptOnPositionStop: '損切りはポジションに設定済みですが、このブラウザは計画を保存しませんでした。',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: '価格を市場の刻みに合わせました。確認して、もう一度押してください。',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: '次へ',
    change: '変更',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: '損切りに達すると、ポジションは手数料込みで約 {usd} の損失です。',
    lossShare: '損切りに達すると、取引は手数料込みでサイズの約 {pct} を失います。',
    problems: {
      price: '価格を待っています…',
      wrong: 'ロングなら損切りは価格より下、ショートなら上に。',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'この損切りより先にGuardがポジションを閉じます。損切りは価格の近くに。',
      take: 'ロングなら利確は価格より上、ショートなら下に。',
    },
  },
  bot: {
    title: 'ボットに任せる',
    do: 'デモ取引でボットを始めます。',
    doPlanTake: '一文で、損切りと利確を含む計画をデモ取引のボットに渡します。',
    // The same, for a plan with no take: its stop only.
    doPlan: '一文で、損切りを含む計画をデモ取引のボットに渡します。',
    why: 'ボットはRXNを開いている間に動きます。まずはデモで。',
    sentence: '一文から作るボット',
    grid: '注文画面のグリッド',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'ボットを開く',
    say: '{side} {coin}、損切り {wrong}',
    sayTake: '{side} {coin}、損切り {wrong}、利確 {take}',
    sayTrend: 'トレンドが合えば {side} {coin}、損切り {wrong}',
    sayTrendTake: 'トレンドが合えば {side} {coin}、損切り {wrong}、利確 {take}',
    glow: 'デモ取引のボット',
  },
  end: {
    title: '5ステップ完了',
    line: '実際の資金で始めますか？ウォレットを接続します。デモ口座はそのまま残ります。',
    wallet: 'ウォレットを接続',
    learn: 'ウォレットのしくみ',
    finish: '終了',
  },
  offer: {
    title: '先物は初めてですか？',
    line: '{amount} の練習資金で、デモ取引の短い5ステップ。',
    go: 'デモ取引を始める',
    close: '今はしない',
  },
} satisfies Messages['path'];

export default path;
