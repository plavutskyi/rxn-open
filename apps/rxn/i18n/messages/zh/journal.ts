/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: '交易',
  lead: '你自己的交易，每笔附开仓时的市场。',
  device: '你的备注只保存在本设备上。',
  empty: '近 30 天没有你自己的交易。',
  more: '显示更多',
  open: '持仓中',
  capped: 'Hyperliquid 只提供最近 2,000 笔成交：更早的交易不在这里。',
  partial: '部分市场数据未加载：这些记录显示「未读取」。',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: '未计资金费用',
  noFunding: '部分资金费用未加载：这些交易已扣手续费，未计资金费用。下次访问时加载。',
  // While the funding of the trades' hours is still being read.
  fundingReading: '资金费用加载中：在此之前结果仅扣手续费。',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: '其他交易平台的部分市场：已扣手续费，未计资金费用——Hyperliquid 不完整提供其资金费用。',
  entry: '开仓价',
  funding: '资金费率',
  fundingRate: '每小时 {rate}',
  trend: '趋势',
  frames: {
    h1: '1小时',
    h4: '4小时',
    d1: '1天',
  },
  way: {
    up: '上涨',
    down: '下跌',
    flat: '横盘',
    unread: '未读取',
  },
  align: {
    with: '顺势',
    against: '逆势',
    mixed: '混合',
    unread: '未读取',
  },
  checks: {
    AGAINST_TREND: '逆势',
    REENTRY_AFTER_GUARD: 'Guard 后再次入场',
    TOPUP_AFTER_LIMIT: '触及日限额后追加资金',
    OVERNIGHT: '隔夜持仓',
  },
  plan: '计划',
  noPlan: '无计划',
  why: {
    trend: '趋势',
    level: '价位',
    news: '新闻',
    other: '其他',
  },
  planLine: '{why} · 止损 {stop} · 风险 {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: '结果',
  resultLine: {
    funded: '盈亏 {pnl} · 手续费 {fees} · 资金费用 {funding}',
    reading: '盈亏 {pnl} · 手续费 {fees} · 资金费用加载中',
    unread: '盈亏 {pnl} · 手续费 {fees} · 资金费用未加载',
    hip3: '盈亏 {pnl} · 手续费 {fees} · Hyperliquid 不完整提供此市场的资金费用',
  },
  news: '当小时新闻',
  noNews: '当小时没有新闻',
  note: '我的备注',
  add: '添加备注',
  edit: '编辑',
  save: '保存',
  cancel: '取消',
  placeholder: '为何入场，看到了什么',
  notSaved: '此浏览器不保存任何内容：备注只在本次访问中保留。',
  mirror: {
    title: '本周',
    with: '顺势',
    against: '逆势',
    afterGuard: 'Guard 之后',
    kept: '遵守计划',
    broken: '违背计划',
    mixed: '混合',
    unread: '未读取',
    closed: '已平仓',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} 笔未计资金费用',
    reading: '资金费用加载中',
    planPending: '资金费用加载后显示',
    open: '持仓中',
    none: '本周没有已平仓的交易。',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: '未计入：本周平仓、但开仓早于 30 天前或早于已读取最早成交的 {count} 笔。',
    before: 'Hyperliquid 只提供最近 2,000 笔成交：本周 {date} 之前未计入。',
    about: '本周如何统计',
    about1: '顺势：开仓时 1小时、4小时和 1天都与交易方向一致。逆势：三者都相反。混合：其余情况。',
    about2: 'Guard 之后：Guard 在 6 小时内两次平掉同一市场同一方向后再开的仓。',
    about3: '本周平仓的交易（按本设备时钟周一至周日），以及扣除手续费和资金费用后的结果。',
    about3Fees: '本周平仓的交易（按本设备时钟周一至周日），以及扣除手续费后的结果；资金费用仅计已加载的部分。',
    about4: '趋势是价格已经走过的路，不是预测。',
    // {times}: «1.5».
    about5: '违背计划：按计划开的交易超过计划仓位，或亏损超过计划风险的 {times} 倍。',
  },
};

export default journal;
