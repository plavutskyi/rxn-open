import type { Messages } from '../index.ts';

const leaderboard = {
  title: 'ランキング',
  past: '過去の実績であり、将来を約束するものではありません。',
  card: {
    kicker: 'シーズン{season} · {metric, select, volume {取引高} other {損益}} · {period, select, week {今週} month {直近4週間} other {シーズン}}',
  },
  post: 'RXN{period, select, week {第{week}週} month {直近4週間} other {シーズン{season}累計}}の{metric, select, volume {取引高{figure}} other {損益{figure}}}：{of}人中{rank}位。',
  sub: 'シーズン{n} · RXNのトレーダー',
  volume: '取引高',
  pnl: '損益',
  week: '週間',
  month: '月間',
  season: 'シーズン',
  table: 'ランキング表',
  period: '期間',
  search: 'ウォレットを検索 0x…',
  searchLabel: 'ウォレットを検索',
  you: 'あなた',
  notOn: 'このランキングにはまだ載っていません',
  share: '共有',
  rank: '順位',
  trader: 'トレーダー',
  showMore: 'さらに表示',
  noMatch: 'このランキングに一致するウォレットはありません。',
  noOne: 'このランキングにはまだ誰も載っていません。',
  ranked: '{n}ウォレットがランク入り',
  top: '上位{shown}件／全{of}件',
  how: '計算方法',
  rule1: '取引高はRXN経由で取引した額です。ポイントのルールで自己の約定の10分の1以上が対象外と判定された週はカウントされません。',
  rule2: '損益は、週間損益ランキングの条件を満たした各週の損益額（ドル）です。条件：口座残高1,000ドル以上、RXNでの取引高25,000ドル以上、2日以上にわたる5回以上の決済約定、レバレッジが常に20倍以下。',
  rule3: '「月間」はシーズンの直近4週、「シーズン」はこれまでの全週です。週の集計後、週1回更新します。',
  rule4: 'RXNの約定に関するHyperliquidの公開データから算出しています。',
  notYetLine: '今週RXNで取引すると、最初のランキング（取引高と損益）に載ります。',
  openTerminal: 'ターミナルを開く',
} satisfies Messages['leaderboard'];

export default leaderboard;
