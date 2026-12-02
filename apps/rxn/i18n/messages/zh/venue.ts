import type { Messages } from '../index.ts';

/**
 * 最佳交易场所文案：在下单面板的市价标签页，对在多个场所交易的市场，用一行说明以这个规模按市价开仓在哪里总成本最低，
 * 下方附资金费率，比较一点即开。只比较开仓。只是比较，不是建议，也不是承诺。
 */
const venue = {
  line: {
    cheaper: '在{venue}开仓便宜{bps}',
    here: '此规模在这里开仓最便宜',
    hereOf: '此处开仓最便宜：已比较{m}个场所中的{n}个',
    thinHere: '这里的订单簿太薄；{venue}能承接这个规模',
    thinAll: '此规模下每个场所的订单簿都太薄',
    reading: '正在比较各场所…',
    noRate: '这里的费用尚未读取，无法比较',
    alone: '没有条件相同的其他场所',
    staleAll: '其他场所的订单簿未更新：无可比较',
    funding: '当前资金费率：那里{there}，这里{here}',
    fundingHere: '当前资金费率：{here}',
  },
  why: {
    price: '价格更优',
    book: '订单簿更深',
    fees: '费用更低',
    growth: '增长模式',
  },
  fund: {
    pays: '每小时支付{bps}',
    gets: '每小时收到{bps}',
    zero: '零',
    unknown: '尚未读取',
  },
  compare: '比较',
  hide: '收起',
  region: '按此规模比较的场所',
  head: '{usd}，现在按市价开仓，相对基准价格',
  headSize: '按你的规模',
  about: '如何比较各场所',
  aboutText: '每个场所都按相同美元金额、现在按市价开仓来计算，并以同一个价格为基准：你的下单面板所在场所的预言机价格。总成本是其订单簿的价差与深度（相对其中间价的滑点）、该处的 Hyperliquid 费用（含 HIP-3 场所的分成与增长模式）和 RXN 费用，再加上其价格偏离该预言机价格的幅度。偏离超过 {apart} 的价格属于另一份合约；保证金用其他代币计价的场所会让你的代币闲置：两者都不会被称为更便宜。你选择的成交方式仅作参考展示；比较的是市价单。资金费率是各场所本小时的费率，每小时都会变化。深度是你的订单所吃一侧、距中间价 {slip} 以内挂着的量。这只是比较，不是建议：订单簿、费用和资金费率都会变动。RXN 从不替你转移订单：切换会更换市场，你照常复核订单。',
  aboutSign: '每个数字都是相对基准价格的开仓成本：低于零表示该场所价格优于基准的幅度超过其成本。费用照样支付，下方一行会写明金额。',
  tag: {
    here: '当前',
    cheapest: '最便宜',
    margin: '保证金为{token}',
    marginUnknown: '保证金代币尚未读取',
    apart: '另一份合约 · 相差{pct}',
  },
  anotherToken: '其他代币',
  fees: '费用 {price}',
  slip: '价差与深度 {bps} · {gap}',
  slipOnly: '价差与深度 {bps}',
  thin: '订单簿太薄',
  reading: '正在读取订单簿…',
  stale: '订单簿未更新',
  noRate: '费用尚未读取',
  gap: {
    same: '价格与基准相同',
    dearer: '价格贵{bps}',
    better: '价格优{bps}',
  },
  wayRef: '{way}（参考）：{price}',
  funding: {
    pays: '当前资金费率：每小时你支付 {bps} · {usd}',
    gets: '当前资金费率：每小时你收到 {bps} · {usd}',
    zero: '当前资金费率：零',
    unknown: '资金费率尚未读取',
  },
  depth: {
    usd: '深度 {usd}',
    none: '深度 —',
  },
  switch: '切换',
  switchTo: '在{venue}交易',
} satisfies Messages['venue'];

export default venue;
