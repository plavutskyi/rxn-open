/**
 * Today, rxn.gg/today, in this language: every key of `en/today.ts`, the same values in braces. Plain words,
 * never a signal to buy or sell, never a promise.
 */
const today = {
  metaTitle: '今日：マーケットで注目すべきこと',
  metaDescription: '市場の流れを1行で、今日と明日のイベント、注目のマーケットを表示します。今日追うものを1〜3つ選びましょう。',
  title: '今日',
  lead: '市場の流れを1行で、今日のイベントと注目のマーケットとあわせて表示します。今日追うものを1〜3つ選びましょう。',
  // {time}: «09:14».
  readAt: '{time}時点',
  readAgain: '再読み込み',
  reading: '市場を読み込み中…',
  offline: 'Hyperliquid に接続できません。接続が戻ると数値も戻ります。',
  fullScreener: 'スクリーナー全体',
  mood: {
    label: '市場',
    up: 'ほとんどのマーケットが上昇中',
    down: 'ほとんどのマーケットが下落中',
    mixed: '共通の方向なし',
    selective: '今日は銘柄を絞りましょう',
    // {pct}: «62%».
    breadth: '{pct}のマーケットが上昇',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: '上昇を見込む人が最多：{market}、ロングが1時間あたり{rate}を支払い',
    fundingShorts: '下落を見込む人が最多：{market}、ショートが1時間あたり{rate}を支払い',
  },
  events: {
    label: 'イベント',
    none: '今日と明日に予定された指標発表や決算はありません',
    failed: 'イベントを読み込めませんでした。',
    retry: 'もう一度試す',
    cpi: '米国のインフレ（CPI）',
    jobs: '米国の雇用統計',
    fomc: 'FRBの金利決定',
    eia: '米国の原油在庫',
    opec: 'オペック会合',
    // {market}: «NVDA».
    earnings: '{market}の決算',
    // {n}: «2».
    more: 'ほか{n}件',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: '今日',
    tomorrow: '明日',
    // {time}: «16:30».
    todayAt: '今日{time}',
    tomorrowAt: '明日{time}',
    pre: '米国市場の寄り付き前',
    post: '米国市場の引け後',
    todayPre: '今日の米国市場の寄り付き前',
    todayPost: '今日の米国市場の引け後',
    tomorrowPre: '明日の米国市場の寄り付き前',
    tomorrowPost: '明日の米国市場の引け後',
  },
  picks: {
    title: '今日注目のマーケット',
    note: '活況度順：出来高、値動き、資金調達率、価格帯。売買のシグナルではありません。',
    empty: '市場は静かです。今は目立つものがありません。銘柄を絞ることも立派なプランです。',
    why: {
      // {when}: «today after the US close».
      earnings: '決算発表：{when}',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind}：{when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: '{n, plural, other {#回}}タッチした価格帯より{pct}上で推移',
      levelAbove: '{n, plural, other {#回}}タッチした価格帯より{pct}下で推移',
      levelAt: '{n, plural, other {#回}}タッチした価格帯の中で推移',
      // {rate}: «0.031%».
      crowdedShort: '下落を見込む人が多数：ショートが1時間あたり{rate}を支払い',
      crowdedLong: '上昇を見込む人が多数：ロングが1時間あたり{rate}を支払い',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: '24時間で{pct}上昇、出来高{volume}',
      moveDown: '24時間で{pct}下落、出来高{volume}',
      // {pct}: «5.2%».
      ownUp: '独自の動き：今日はBTCより{pct}強い',
      ownDown: '独自の動き：今日はBTCより{pct}弱い',
      // {x}: «3.1».
      burst: '現在の出来高はふだんのペースの{x}倍',
      // {volume}: «$310M».
      busy: '今日最も活発なマーケットのひとつ：出来高{volume}',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: '{price}を下回ると上昇の流れは崩れる',
      fall: '{price}を上回ると下落の流れは崩れる',
      support: '{price}を下回ると価格帯は破られる',
      resistance: '{price}を上回ると価格帯は破られる',
      // {low}: «$176.20»; {high}: «$184.90».
      range: '直近4時間：{low} – {high}',
    },
    edgeWhy: {
      rise: '直近4時間の最安値',
      fall: '直近4時間の最高値',
      support: '価格帯の下端',
      resistance: '価格帯の上端',
    },
    edgeWait: 'ローソク足を読み込み中…',
    edgeNone: 'まだ明確な境目はありません',
    add: '今日のリストに追加',
    added: '今日のリストに追加済み',
    // {max}: «3».
    full: 'リストがいっぱいです（{max}）',
    details: '詳細',
    figures: {
      volume: '24時間出来高',
      funding: '1時間あたりの資金調達率',
      oi: '未決済建玉',
      activity: '活況度スコア',
      range: '当日の値幅',
    },
    open: 'ターミナルで開く',
    // {market}: «NVDA».
    chart: '{market}：直近24時間の価格',
  },
  list: {
    title: '今日のリスト',
    // {n}: «2»; {max}: «3».
    count: '{n}/{max}',
    empty: '上から1〜3つのマーケットを追加してください。この端末のターミナルとデスクに★で固定表示されます。',
    pinned: 'この端末のターミナルとデスクに★で固定表示されます。',
    // {n}: «5».
    many: 'リストに{n}件あります。1日に追うのは1〜3つがおすすめです。',
    // {market}: «NVDA».
    remove: '{market}を削除',
    start: 'ターミナルで始める',
    desk: 'デスクを開く',
  },
  rules: {
    title: '今日のマイルール',
    connect: 'ルールを見るにはウォレットを接続してください。ルールはウォレットごとにこの端末に保存されます。',
  },
  disclaimer: '数値はHyperliquidのリアルタイムデータを、RXNのエンジンが計算したものです。売買の助言ではなく、いかなる結果も約束しません。',
};

export default today;
