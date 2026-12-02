import type { Messages } from '../index.ts';

/**
 * チケットの現物用語：同じ RXN キーで、Hyperliquid の先物の横にある現物ペア（BTC の横の UBTC/USDC）を売買する。現物はトークンそのものを買う：レバレッジも清算もない——率直に、約束はしない。RXN の手数料は売りのみ。
 */
const spotTicket = {
  market: { label: '先物か現物か', perp: '先物', spot: '現物' },
  head: { about: '{pair} について' },
  about: '現物：{base} そのものを買い、現物口座の {quote} で全額支払います。レバレッジなし、清算なし、ファンディングなし。売るには保有している {base} が必要です。Hyperliquid の現物手数料は受け取る側から差し引かれ、RXN の手数料は売りにのみかかります。',
  side: { label: '買うか売るか', buy: '買う', sell: '売る' },
  unit: { label: '数量の単位', coins: '{base}', usd: 'USD' },
  amount: '数量',
  held: '現物：{coins} {base} · {usd} {quote}',
  reading: '現物残高を読み込み中…',
  lines: { pay: '支払い', get: '受け取り', hyperliquid: 'Hyperliquid 手数料', hyperliquidUpTo: 'Hyperliquid 手数料（最大）', rxn: 'RXN 手数料', rxnNone: '買いはなし', slippage: 'スリッページ', total: '総額', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd}（{base} で）', worst: '{price} より不利には約定しません' },
  linesAbout: 'この注文のコスト',
  linesAboutText: 'Hyperliquid の現物手数料は注文が受け取る側から差し引かれます：買いは {base}、売りは {quote}。RXN の手数料は、流動性を取りうる売りで {rate}、ポストオンリーで 0、買いではかかりません。スリッページは、画面の板を仲値から順にたどる分です。成行注文は今すぐ表示価格より不利にならずに約定するか、まったく約定しません。',
  act: { buy: '{base} を買う', sell: '{base} を売る', buyFor: '{usd} で {base} を買う', sellFor: '{usd} 分の {base} を売る' },
  simple: { cost: '手数料とスリッページは最大 {usd}', none: '売れる {base} がありません' },
  problem: { NO_AMOUNT: '数量を入力してください', NO_PRICE: '{pair} の価格がまだありません', NO_TOKEN: '売れる {base} がありません', NOT_ENOUGH_TOKEN: '保有している {base} がこの売りより少ない', NOT_ENOUGH: 'この買いには現物の {quote} が足りません', BELOW_MINIMUM: 'Hyperliquid の注文は $10 以上です', POST_ONLY_CROSSES: 'この価格ではポストオンリーが流動性を取るため、取り消されます', DEPTH: '板には今この数量に満たない分しかありません', NOT_ENABLED: 'このビルドでは現物取引がオフです', NO_BOOK: '現在{pair}のライブの板がありません：何も送信していません', STALE: '{pair}の板が数秒間更新されていません：何も送信していません' },
  move: { needed: '現物の {quote} がこの買いに足りません。先に先物から {usd} を移してください。', act: '{usd} を現物へ移す', confirm: 'ウォレットで確認してください', after: '移動しました。残高はまもなく更新されます。' },
  done: { bought: '{size} {base} を {price} で買いました', sold: '{size} {base} を {price} で売りました', boughtSize: '{size} {base} を購入しました', soldSize: '{size} {base} を売却しました', resting: '注文は {price} で待機中です', unmatched: '約定なし：価格の範囲内に板の相手がありませんでした', silent: 'Hyperliquid からまだ応答がありません。やり直す前に現物残高を確認してください', expired: 'Hyperliquid が遅延として拒否しました。取引は行われていません', cancelled: '注文を取り消しました' },
  orders: { title: '現物の未約定注文', cancel: '取消', cancelLabel: '注文を取り消す：{side} {size}、{price}', side: { buy: '買い', sell: '売り' } },
  confirm: { title: '{act}？', send: '送信' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket. {amount} — a balance already written.
  page: {
    title: '現物',
    sub: 'Hyperliquid でトークンを買って保有できます。レバレッジなし、清算なし。',
    metaTitle: '現物：Hyperliquid でトークンを売買 | RXN',
    metaDescription: '自分のウォレットから Hyperliquid の現物でトークンを売買。レバレッジなし、清算なし、手数料は注文前に表示されます。',
    pairs: 'ペア',
    noLeverage: 'レバレッジなし',
    available: '利用可能 {amount}',
    shares: '保有分に対する割合',
    unit: '数量の単位：{unit}。切り替え',
    youGet: '受け取り',
    fee: '手数料',
    details: '詳細',
    hide: '閉じる',
    go: '{base} を{side, select, buy {買う} other {売る}} · {amount}',
    reading: 'Hyperliquid の現物ペアを読み込み中…',
    none: '今は表示できる現物ペアがありません。少し待ってからもう一度お試しください。',
    perp: '{coin} をレバレッジで取引 →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
