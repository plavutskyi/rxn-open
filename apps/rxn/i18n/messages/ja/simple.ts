import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: '注文',
    simple: 'シンプル',
    pro: 'プロ',
  },
  terms: '1× · 分離',
  guard: '{on, select, yes {Guard オン} other {Guard オフ}}',
  noLiquidation: '清算なし',
  guardTurnOn: 'オンにする',
  amount: '金額',
  free: '利用可能 {usd}',
  act: '{way, select, buy {{coin} を買う} sell {{coin} を売る} long {{coin} ロング} close {{coin} を決済} other {{coin} ショート}}',
  actFor: '{way, select, buy {{coin} を {usd} 分買う} sell {{coin} を {usd} 分売る} long {{coin} ロング · {usd}} other {{coin} ショート · {usd}}}',
  close: '{coin} を決済 · {usd}',
  lines: {
    lose: '最大損失 ≈ {usd}',
    loseAbout: '1× の分離マージンなら、失うのは入れた額までです：新規の手数料を含めて {usd}。',
    noLiquidation: '1× の{way, select, buy {買い} sell {売り} long {ロング} other {ショート}}には清算価格がないため、自動のストップは置かれません。',
    guardAbout: '{way, select, buy {買い} sell {売り} long {ロング} other {ショート}}では Guard が清算の前にポジションを閉じますが、寄り付きやニュースで価格が飛ぶと、それを越えて約定することがあります。',
    pay: '支払い ≈ {usd}',
    payAbout: '今、ライブの板で新規に建てる場合：Hyperliquid の手数料、RXN の手数料、このサイズで板の厚みが上乗せする分。決済もほぼ同じ額で、保有中は資金調達料がかかります。',
    counting: 'ライブの板で計算中…',
    open: '取引所は {time} まで開いています',
    closed: '取引所は {time} まで休場：価格は板に従い、スプレッドが広がります',
    hoursAbout: 'Hyperliquid は {coin} を 24 時間取引します。米国の取引所が休場の間、価格は Hyperliquid の板だけに従います：スプレッドが広がり、寄り付きでストップを飛び越えることがあります。',
  },
  held: '{coin} を {leverage}× {mode, select, cross {クロス} other {分離}} で保有中：このポジションはプロで扱います。',
  passport: {
    about: '{coin} について',
    what: 'これは何か',
    future: '{stock, select, yes {無期限先物であり株式ではありません：所有権も配当もありません} other {無期限先物です：コインそのものは保有しません}}',
    listed: '上場元',
    price: '価格の出所',
    oracleDeployer: 'デプロイヤーのオラクル',
    oracleHyperliquid: 'Hyperliquid のオラクル：主要取引所の中央値',
    growth: 'グロースモード',
    growthYes: 'オン：この市場は手数料が低め',
    holding: '{usd} を 1 日保有',
    holdingPays: '{stock, select, yes {買いが ≈ {fee} を払い、売りが受け取ります} other {ロングが ≈ {fee} を払い、ショートが受け取ります}}',
    holdingGets: '{stock, select, yes {買いが ≈ {fee} を受け取り、売りが払います} other {ロングが ≈ {fee} を受け取り、ショートが払います}}',
  },
} satisfies Messages['simple'];

export default simple;
