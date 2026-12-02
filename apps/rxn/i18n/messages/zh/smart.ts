import type { Messages } from '../index.ts';

/** The smart order's words — the same keys as English's (`../en/smart.ts`). */
const smart = {
  label: '成交方式',
  passive: '被动',
  balanced: '均衡',
  urgent: '立即',
  risk: { mayNot: '可能不成交', after: '{s} 秒后转市价', now: '立即成交' },
  line: '{risk} · RXN 费用 {usd}',
  sum: { thin: '深度不足', pastCap: '价差过大' },
  thin: '订单簿深度不足',
  pastCap: '价差大于 {cap}',
  noExits: '均衡不带止盈止损，也不按风险计算数量',
  about: '关于三种方式',
  aboutText: '同一笔订单，三种成交方式，每种都按当前订单簿和你的数量计算：成交价格、Hyperliquid 手续费和 RXN 手续费，以及相对中间价的综合成本。被动：在最优买价（卖出时为最优卖价）挂一笔只挂单 — Hyperliquid 挂单手续费；它会等待，价格走远时可能一直不成交。均衡：追价 — 以只挂单停在最优价格，最多追到 {cap} 之外，前提是本页保持打开；{s} 秒后剩余部分按市价成交，绝不超过该价格。立即：现在以市价成交，在中间价 {slip} 以内。这是比较，不是建议：订单簿会变化。你的选择保存在本设备上。',
  button: {
    way: '{way, select, reduce {减仓} long {做多} other {做空}} {coin} · {fill}',
    noExits: '均衡：不带止盈止损',
  },
  allIn: '综合成本 {price}',
  press: {
    STALE: '订单簿没有更新：没有可以挂单的价格。更新后再点一次。',
    MOVED: '这一行显示后最优价格已变动。请确认后再点一次。',
    NO_PRICE: '还没有可以挂单的最优价格。请稍后再点一次。',
  },
} satisfies Messages['smart'];

export default smart;
