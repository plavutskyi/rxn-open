import type { Messages } from '../index.ts';

/** ターミナルのチャートの価格帯：価格が反転した場所、当日のレンジ、トレンドライン、板の大口注文。 */
const levels = {
  label: '価格帯',
  show: 'チャートに価格帯を表示',
  head: '価格が以前反転した場所、当日のレンジ、トレンドライン、板の大口注文。価格がたどった事実であり、予測ではありません。',
  kinds: {
    levels: '価格帯',
    day: '当日の高値と安値',
    lines: 'トレンドライン',
    big: '大口注文',
  },
  hints: {
    levels: '1時間・4時間・日足で2回以上反転した価格：上下それぞれ最も近い2本。',
    day: '本日 00:00 UTC から。Hyperliquid の1日の数え方です。',
    lines: '3つの転換点を通る斜めの線。チャートには現在の位置を表示します。',
    big: '板の中で他の価格帯より何倍も大きい価格帯で、価格から {pct} 以内にあるもの。',
  },
  line: {
    level: '価格帯 · {n, plural, other {#回タッチ}}',
    dayHigh: '当日高値',
    dayLow: '当日安値',
    support: 'トレンドのサポート {arrow}',
    resistance: 'トレンドのレジスタンス {arrow}',
    bid: '大口買い注文 {usd} · {pct} · {age}',
    ask: '大口売り注文 {usd} · {pct} · {age}',
    bidCard: '大口買い注文 {usd}',
    askCard: '大口売り注文 {usd}',
  },
  age: {
    under: '<1分',
    m: '{m}分',
    hm: '{h}時間{m}分',
  },
  touches: '{n, plural, other {#回タッチ}}',
  stands: '{age}継続',
  eats: '通常の取引で≈{age}',
  now: '現在チャートに表示',
  pick: '表示する項目',
  states: {
    off: 'オンにすると、この市場の価格帯が表示されます。',
    reading: 'ローソク足を読み込み中…',
    waiting: '取引を優先しています。価格帯はまもなく表示されます。',
    thin: 'この市場は取引が少なすぎて価格帯を出せません。',
    few: 'この市場はまだ価格帯を出せるだけの履歴がありません。',
    failed: 'Hyperliquid から応答がありません。再試行しています。',
    none: '価格の近くに価格帯はありません。',
    noBig: '現在、価格の近くに大口注文はありません。',
    noBook: 'この市場の板を開くと大口注文が表示されます。',
  },
  frames: {
    h1: '1時間',
    h4: '4時間',
    d1: '日足',
  },
} satisfies Messages['levels'];

export default levels;
