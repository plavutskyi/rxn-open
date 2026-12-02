/** 予測ショーケースの文言。英語とキーごとに対応。 */
const predictBrowse = {
  names: {
    draw: '引き分け',
    tie: '引き分け',
    other: 'その他',
    none: '該当なし',
    yes: 'Yes',
    no: 'No',
    over: 'オーバー',
    under: 'アンダー',
    up: '上昇',
    down: '下落',
  },
  lines: {
    over: 'オーバー {line}',
    under: 'アンダー {line}',
    higher: '上',
    lower: '下',
  },
  viewOnly: '閲覧のみ',
  viewOnlyTitle: '{venues} でのみ取引されています。RXNはそこで代わりに購入できません',
  fastAll: 'すべて',
  embed: {
    action: '埋め込み',
    title: 'このイベントを埋め込む',
    line: 'どのサイトやブログにも1行で。確率、小さなチャート、RXNで取引するボタンが入ります。',
    code: 'パートナーコード',
    optional: '任意',
    copy: 'コピー',
    copied: 'コピーしました',
  },
  widget: {
    chance: '確率',
    week: '7日間',
    ends: '{date} 終了',
    thin: '流動性の薄い市場',
    none: 'まだ価格なし',
    lost: 'このイベントは現在RXNにありません。',
    down: '取引所から応答がありません。1分後にもう一度お試しください。',
    open: 'RXNで開く',
    sourceAgg: '{venues}(AGG経由)· {time} UTC',
    title: '{title} — RXNでの確率',
  },
};

export default predictBrowse;
