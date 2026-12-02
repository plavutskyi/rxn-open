import type { Messages } from '../index.ts';

/**
 * 工单中的现货用语：用同一把 RXN 密钥在 Hyperliquid 上买卖永续合约旁的现货交易对（BTC 旁的 UBTC/USDC）。现货买入的是代币本身：无杠杆、无强平——直白说明，不作承诺。RXN 费用只在卖出时收取。
 */
const spotTicket = {
  market: { label: '永续或现货', perp: '永续', spot: '现货' },
  head: { about: '关于 {pair}' },
  about: '现货：你买入的是 {base} 本身，全额用现货中的 {quote} 支付。没有杠杆，没有强平，没有资金费。卖出需要你持有的 {base}。Hyperliquid 从你收到的资产中扣除现货手续费；RXN 费用只在卖出时收取。',
  side: { label: '买入或卖出', buy: '买入', sell: '卖出' },
  unit: { label: '金额单位', coins: '{base}', usd: 'USD' },
  amount: '金额',
  held: '现货中：{coins} {base} · {usd} {quote}',
  reading: '正在读取你的现货余额…',
  lines: { pay: '你支付', get: '你收到', hyperliquid: 'Hyperliquid 手续费', hyperliquidUpTo: 'Hyperliquid 手续费，最多', rxn: 'RXN 费用', rxnNone: '买入不收', slippage: '滑点', total: '完整价格', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd}（以 {base} 扣除）', worst: '成交价不差于 {price}' },
  linesAbout: '这笔订单的成本',
  linesAboutText: 'Hyperliquid 从订单收到的资产中扣除现货手续费：买入扣 {base}，卖出扣 {quote}。RXN 费用：可能吃单的卖出为 {rate}，只挂单为 0，买入不收。滑点是按屏幕上的订单簿逐档成交相对中间价的差额。市价单立即以不差于所示价格成交，否则不成交。',
  act: { buy: '买入 {base}', sell: '卖出 {base}', buyFor: '用 {usd} 买入 {base}', sellFor: '卖出价值 {usd} 的 {base}' },
  simple: { cost: '手续费和滑点最多 {usd}', none: '你没有可卖的 {base}' },
  problem: { NO_AMOUNT: '请输入金额', NO_PRICE: '{pair} 暂无价格', NO_TOKEN: '你没有可卖的 {base}', NOT_ENOUGH_TOKEN: '你持有的 {base} 少于这笔卖出', NOT_ENOUGH: '现货中的 {quote} 不足以完成这笔买入', BELOW_MINIMUM: 'Hyperliquid 只接受 $10 及以上的订单', POST_ONLY_CROSSES: '在这个价格只挂单会吃单：订单会被取消', DEPTH: '订单簿目前不足这个数量', NOT_ENABLED: '此版本未开启现货交易', NO_BOOK: '{pair} 目前没有实时订单簿：未发送任何订单', STALE: '{pair} 的订单簿已有几秒未更新：未发送任何订单' },
  move: { needed: '你的现货中 {quote} 少于这笔买入所需。请先从永续转入 {usd}。', act: '将 {usd} 转到现货', confirm: '请在钱包中确认', after: '已转入。余额稍后更新。' },
  done: { bought: '已买入 {size} {base}，价格 {price}', sold: '已卖出 {size} {base}，价格 {price}', boughtSize: '已买入 {size} {base}', soldSize: '已卖出 {size} {base}', resting: '你的订单挂在 {price}', unmatched: '未成交：订单簿在价格范围内没有对手单', silent: 'Hyperliquid 尚未回复。重试前请先查看现货余额', expired: 'Hyperliquid 因超时拒绝了订单。没有任何成交', cancelled: '订单已取消' },
  orders: { title: '未成交的现货订单', cancel: '取消', cancelLabel: '取消订单：{side} {size}，价格 {price}', side: { buy: '买入', sell: '卖出' } },
  confirm: { title: '{act}？', send: '发送' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket. {amount} — a balance already written.
  page: {
    title: '现货',
    sub: '在 Hyperliquid 上买入并持有代币。没有杠杆，没有强平。',
    metaTitle: '现货：在 Hyperliquid 上买卖代币 | RXN',
    metaDescription: '用你自己的钱包在 Hyperliquid 现货买卖代币。没有杠杆，没有强平，下单前先看到手续费。',
    pairs: '交易对',
    noLeverage: '无杠杆',
    available: '可用 {amount}',
    shares: '按持有量比例',
    unit: '金额单位：{unit}。切换',
    youGet: '你收到',
    fee: '手续费',
    details: '详情',
    hide: '收起',
    go: '{side, select, buy {买入} other {卖出}} {base} · {amount}',
    reading: '正在读取 Hyperliquid 的现货交易对…',
    none: '暂时没有可显示的现货交易对。请稍后再试。',
    perp: '用杠杆交易 {coin} →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
