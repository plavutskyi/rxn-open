import type { Messages } from '../index.ts';

const chart = {
  label: '{market}のチャート',
  tickLine: '{market}のティックライン',

  intervals: {
    seconds: '秒',
    minutes: '分',
    hours: '時間',
    days: '日以上',
    trades: '約定回数',
    tick: 'ティック',
    tickLabel: 'ティックライン',
    all: 'すべての時間足',
    pin: '{interval}を固定',
    unpin: '{interval}の固定を解除',
  },

  settings: {
    label: 'チャート設定',
    volume: '出来高',
    funding: '資金調達率',
    interest: '未決済建玉',
    grid: 'グリッド',
    spot: '現物価格ライン',
    candles: 'ローソク足',
    scale: 'スケール',
    colours: '配色',
    zone: 'タイムゾーン',
    device: 'この端末',
    styles: {
      candles: 'ローソク足',
      hollow: '中空足',
      bars: 'バー',
      line: 'ライン',
    },
    scales: {
      linear: '線形',
      log: '対数',
      percent: '%',
    },
    colors: {
      mint: 'ミントとフレア',
      classic: 'ティールとローズ',
      contrast: 'ブルーとアンバー',
      mono: 'ホワイトとスレート',
    },
    zones: {
      utc: 'UTC',
      newYork: 'ニューヨーク',
      chicago: 'シカゴ',
      london: 'ロンドン',
      kyiv: 'キーウ',
      dubai: 'ドバイ',
      singapore: 'シンガポール',
      hongKong: '香港',
      tokyo: '東京',
      sydney: 'シドニー',
    },
  },

  layers: {
    label: 'チャート上のライン',
    labelHidden: 'チャート上のライン：{n}件非表示',
    head: 'ローソク足の上に表示される口座の情報です。ここで非表示にしても、ポジションと注文には残ります。',
    kinds: {
      position: 'ポジションと損益',
      orders: '注文・利確・損切り',
      liquidation: '清算',
      guard: 'Guard',
    },
    fills: '自分の買いと売り',
    tags: 'ラベル',
    tagStyles: { compact: 'コンパクト', full: 'フル' },
    showAll: 'すべて表示',
    hideAll: 'すべて非表示',
  },

  menu: {
    label: 'チャートメニュー',
    order: '{price}で注文',
    notLive: 'チャートのデータがリアルタイムではありません。',
    alert: '{price}でアラート',
    removeAlert: '{price}のアラートを削除',
    blocked: 'このブラウザでは通知がブロックされています。',
    reading: '市場を読み込み中…',
    copy: '{price}をコピー',
    copied: 'コピー済み',
    reset: 'ビューをリセット',
  },

  alertAbove: '以上',
  alertBelow: '以下',

  tick: {
    lastPrice: '{market}の最終価格',
    lastPriceAt: '{market}の最終価格、{price}',
    entry: 'エントリー',
    tp: 'TP',
    sl: 'SL',
    liquidation: '清算',
  },

  bigTrades: {
    label: '大口約定（{threshold}以上）',
    title: '大口約定',
    from: '{threshold}+',
    seconds: '{n}秒',
    minutes: '{n}分',
    hours: '{n}時間',
  },
  draft: { buy: '買い', sell: '売り', shown: '注文の下書き', hide: '隠す', guard: '送信後の Guard' },
} satisfies Messages['chart'];

export default chart;
