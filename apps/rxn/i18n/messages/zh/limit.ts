import type { Messages } from '../index.ts';

/**
 * 账户每日上限文案：整个账户每天一个上限——最多亏损、最多成交额和最高杠杆——保存在本设备上，在每一笔开仓订单之前检查，
 * 无论来自下单面板、策略、网格还是智能体。它是约束，不是承诺：这里没有任何一句说它能挡住一切亏损（跳空可能亏得更多），
 * 也没有说它在 RXN 之外生效。
 */
const limit = {
  title: '每日上限',
  off: '已关闭',
  set: '设置',
  edit: '修改',
  reading: '正在读取今日成交…',
  unread: '今日成交尚未读取：开仓订单需等待',
  left: {
    loss: '今日还可亏损 {usd}',
    volume: '今日还可成交 {usd}',
    leverage: '最高 {x}',
  },
  part: {
    loss: '每日最多亏损 {usd}',
    volume: '每日最多成交 {usd}',
  },
  reached: {
    title: '已达每日上限',
    loss: '今日盈亏为 {result}。您的上限是亏损 {limit}。',
    volume: '您今日已成交 {volume}。您的上限是 {limit}。',
    tomorrow: '到您当地时间的午夜，新的一天开始，订单可再次开仓。在此之前，平仓、撤单和紧急平仓照常可用。',
    resting: '已挂出的委托和运行中的 TWAP 不会被撤销：如需撤销请自行操作。',
  },
  refused: {
    DAY_LOSS: '已达每日上限：今日亏损已到上限。午夜前不能开新仓；平仓不受影响。',
    DAY_VOLUME: '已达每日上限：今日成交额已到上限。午夜前不能开新仓；平仓不受影响。',
    DAY_VOLUME_ORDER: '这笔订单会使今日成交额超出每日上限。改小数量仍可下单。',
    DAY_LEVERAGE: '您的每日上限不允许这么高的杠杆。请调低杠杆后再开仓。',
    DAY_UNREAD: '无法读取今日成交，暂时无法核对每日上限。请稍后重试。',
  },
  form: {
    title: '本账户的每日上限',
    lead: 'RXN 从本设备发出的一切共用一个上限：下单面板、策略、网格和您的智能体。',
    loss: '每日最多亏损, $',
    volume: '每日最多成交, $',
    leverage: '最高杠杆, ×',
    empty: '不设上限',
    counts: '统计本设备午夜以来已平仓的交易、手续费和资金费用。持仓在平仓后才计入。',
    only: '只约束通过 RXN 发出的订单，不包括 Hyperliquid 自己的应用。',
    later: '更严的上限立即生效；更宽的上限或关闭，次日生效。',
    waiting: '次日起：{parts}',
    none: '不设上限',
    agent: '用于您的智能体（MCP），请在其配置中加入：',
    copy: '复制',
    copied: '已复制',
    save: '保存',
    cancel: '取消',
    turnOff: '关闭',
  },
} satisfies Messages['limit'];

export default limit;
