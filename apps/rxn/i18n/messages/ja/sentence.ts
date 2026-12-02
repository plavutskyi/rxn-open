/** Words of «one sentence → a bot» in Japanese, from `../en/sentence.ts`: the same keys, the same placeholders. */
const sentence = {
  /** rxn.gg/autopilot's line under its title where this is the page's only part. */
  pageSub: 'ひとことで書いてください。RXNがボットを作り、直近30日でテストし、資金を使わずにデモで始めます。',
  title: 'ボットにさせたいことを書く',
  placeholder: '毎日$50分のBTCを買い、10%下がったら止める',
  build: 'ボットを作る',
  reading: '読み取り中…',
  /** Three sentences to tap; the grid's two prices come from the price now. */
  examples: '例',
  example: {
    dca: '毎日$50分のBTCを買い、10%下がったら止める',
    trend: 'SOLでトレンドに乗る、1トレードのリスクは$5',
    grid: 'ETHで{lower}〜{upper}のグリッドを置く',
  },
  note: '入力した文はAnthropicのAIモデルが読み取ります。渡すのは文だけで、ウォレットの情報は渡しません。RXNは文を保存しません。すべての数値はRXNのエンジンがチェックし、ボタンを押すまで何も始まりません。',
  /** Under the note: the way to the Privacy Policy's row on who reads the sentence. */
  privacy: '入力した文の扱い',
  /** The card. */
  understood: 'こう理解しました',
  bot: '{template, select, dca {{coin}の積立} trend {{coin}のトレンド} other {{coin}のグリッド}}',
  about: '{template, select, dca {決まった金額を一定間隔で買い、ストップ価格ですべて売ります。} trend {価格がブレイクアウトしたらポジションを持ち、ストップで決済します。} other {2つの価格の間のラインで、安く買って高く売ります。}}',
  rows: {
    buys: '買い',
    buysValue: '{every, select, 1 {1時間ごと} 4 {4時間ごと} 8 {8時間ごと} 24 {毎日} other {毎週}}に{coin}を{amount}分、{buys, plural, other {#回}}：合計{budget}',
    stop: 'ストップ',
    stopValue: '{price}。ここですべて売ります。',
    cap: 'この価格より上では買わない',
    trades: '取引',
    tradesValue: '{sides, select, long {ロングのみ} short {ショートのみ} other {ロングとショート}}、{frame}足、{signal, select, cross {2本の移動平均のクロスで} other {直近20本のブレイクアウトで}}',
    perTrade: '1トレードのリスク',
    leverage: 'レバレッジ',
    leverageValue: '{leverage}倍、分離',
    range: 'レンジ',
    rangeValue: '{lower}〜{upper}、{lines}本',
    order: '1注文あたり',
    orderValue: '{amount}。{side, select, short {先に売ります。} other {先に買います。}}',
    gridStop: 'ストップ',
    gridStopValue: '{price}。ここですべて決済します。',
    loss: '最大損失',
    lossValue: '{loss}。ギャップや障害時はそれ以上。',
  },
  assumed: '{fields}は指定がありませんでした。{count, plural, other {テンプレートが設定しました。}}',
  field: {
    amount: '金額',
    every: '間隔',
    buys: '買いの回数',
    cap: '価格上限',
    stop: 'ストップ価格',
    maxLoss: '損失上限',
    range: 'レンジ',
    lines: 'ラインの本数',
    leverage: 'レバレッジ',
    side: '方向',
    perTrade: '1トレードのリスク',
    frame: '時間足',
    signal: 'シグナル',
  },
  /** A number the person wrote in words was not taken. */
  digits: '数字は「三十ドル」ではなく「$30」のように数字で書いてください。',
  test: {
    reading: '直近30日でテスト中…',
    line: '直近{days}日：手数料{fees}差引後{net}。最大ドローダウン：{drawdown}。',
    badge: 'シミュレーションであり、実績ではありません',
    limit: '{date}に損失上限に達し、そこで止まっていたはずです。',
    anchored: 'テストでは、30日前の価格から、現在の価格からと同じ距離に価格を置きます。',
    idle: 'この30日間に取引はありません。',
    failed: '過去データでのテストを読み込めませんでした。',
    again: 'もう一度テスト',
  },
  startDemo: 'デモで開始',
  demoNote: 'デモはリアルタイム価格で紙上取引します。資金は使いません。',
  change: '変更',
  goLive: '本番へ：5つのステップとあなたの署名',
  /** One question back to the person. */
  ask: '{ask, select, MARKET {どの市場ですか？BTCやETHのように、ひとつ挙げてください。} TEMPLATE {何をさせますか？一定間隔で買う、トレンドに乗る、2つの価格の間にグリッドを置く、のどれですか？} other {わかりませんでした。何を、どの市場で、いくら取引するかを書いてください。}}',
  error: '{code, select, limit {試行回数が多すぎます。{minutes, plural, other {#分}}後にもう一度お試しください。} unavailable {現在、文章の読み取りは利用できません。後でもう一度お試しください。} markets {Hyperliquidの市場を読み込めませんでした。少し待ってからお試しください。} other {うまくいきませんでした。もう一度お試しください。}}',
  /** The engine's refusals, one a line. */
  refused: 'RXNはこのボットを作れません',
  refusal:
    '{code, select, MARKET_UNKNOWN {{market}は、ボットが取引できるHyperliquidの市場ではありません。} MARKET_DEX {{market}はHyperliquid自身の無期限先物ではありません。これらのボットはそれだけを取引します。} MARKET_THIN {{market}はボットには薄すぎます：取引も未決済建玉も少なすぎます。} NO_PRICE {{market}の価格を読み込めませんでした。少し待ってからお試しください。} LEVERAGE {{asked}倍は上限を超えています。{bot, select, dca {積立ボットは{max}倍で動きます。} trend {トレンドボットはこの市場で最大{max}倍で動きます。} other {グリッドはこの市場で最大{max}倍で動きます。}}} BELOW_MINIMUM {{asked}は、Hyperliquidの1注文あたりの最低額{min}を下回っています。} BUYS {積立ボットの買いは1〜{max}回です。} TOTAL {{total}では{amount}の買い1回分に足りません。} HORIZON {それでは{asked}日間買い続けることになります。ボットが動けるのは最長{days}日です。} CAP {価格上限はゼロより大きい価格にしてください。} STOP_LINE {ストップ価格（{stop}）は、現在価格（{price}）と価格上限より下にしてください。} STOP_DROP {{asked}%の下落はストップになりません。100%未満にしてください。} PER_TRADE {1トレードのリスク（{risk}）が損失上限（{limit}）を超えています。} LOSS_SMALL {損失上限{limit}では小さすぎて、注文を1件も置けません。{min}以上にしてください。} RANGE {グリッドには2つの価格が必要です：レンジの下限と上限。} OUTSIDE {現在価格（{price}）が{lower}〜{upper}の外にあります。グリッドは価格がレンジ内にあるときに始まります。} LINES {グリッドのラインは{min}〜{max}本です。指定は{asked}本でした。} TOO_DENSE {ラインの間隔が市場の呼値より狭くなっています。本数を減らすか、レンジを広げてください。} FEES {1ステップの利益が手数料を下回ります。本数を減らすか、レンジを広げてください。} WORST_CASE {最悪の場合は{worst}で、損失上限{limit}を超えます。上限を上げるか、ボットを小さくしてください。} HOLDS {保有額が{holds}になります。ボットの保有は損失上限の20倍までなので、{limit}では低すぎます。{need}以上にしてください。} ACCOUNT {{limit}を失う可能性があり、口座の残高（{account}）を超えます。} MARKET_TAKEN {{market}では別のボットがすでに動いています。1つの市場に1つのボットです。} other {エンジンが拒否しました（{code}）。}}',
  /** In the terminal, when «Start in Demo» could not start it there. */
  demoRefused:
    '{code, select, NOT_FLAT {デモに{coin}のポジションか注文があります。それを閉じてから、アルゴでボットを始めてください。} RUNNING {デモの{coin}ではすでにボットが動いています。先に止めてください。} ELSEWHERE {デモは別のタブで開いています。そちらでボットを始めてください。} LOST {ボットの一部が届きませんでした：{fields}。何も始まっていません。アルゴで設定してください。} LATE {ボットの待ち時間が長すぎたため、始まりませんでした。作り直すか、アルゴで設定してください。} TIMEOUT {デモで{coin}を時間内に開けませんでした。アルゴでボットを始めてください。} other {デモでボットを始められませんでした。アルゴで設定してください。}}',
};

export default sentence;
