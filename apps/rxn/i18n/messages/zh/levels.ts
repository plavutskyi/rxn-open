import type { Messages } from '../index.ts';

/** 终端图表上的价位：价格曾经掉头的位置、当日区间、趋势线和订单簿里的大单。 */
const levels = {
  label: '价位',
  show: '在图表上显示价位',
  head: '价格曾经掉头的位置、当日区间、趋势线和订单簿里的大单。这是价格做过的事，不是预测。',
  kinds: {
    levels: '价位',
    day: '当日最高和最低',
    lines: '趋势线',
    big: '大单',
  },
  hints: {
    levels: '在1小时、4小时和1日K线上至少掉头两次的价格：上方和下方各显示最近的两个。',
    day: '今天从 00:00 UTC 起，与 Hyperliquid 的计日方式一致。',
    lines: '穿过三个转折点的斜线。图表显示它现在所在的位置。',
    big: '订单簿中比其他档位大很多倍的一档，距价格 {pct} 以内。',
  },
  line: {
    level: '价位 · {n, plural, other {触及#次}}',
    dayHigh: '当日最高',
    dayLow: '当日最低',
    support: '趋势支撑 {arrow}',
    resistance: '趋势阻力 {arrow}',
    bid: '大额买单 {usd} · {pct} · {age}',
    ask: '大额卖单 {usd} · {pct} · {age}',
    bidCard: '大额买单 {usd}',
    askCard: '大额卖单 {usd}',
  },
  age: {
    under: '<1分钟',
    m: '{m}分钟',
    hm: '{h}小时{m}分钟',
  },
  touches: '{n, plural, other {触及#次}}',
  stands: '已挂 {age}',
  eats: '≈正常成交 {age}',
  now: '图表上当前显示',
  pick: '显示内容',
  states: {
    off: '开启后即可查看该市场的价位。',
    reading: '正在读取K线…',
    waiting: '交易优先：价位马上就到。',
    thin: '该市场成交太少，无法计算价位。',
    few: '该市场的历史还不够，暂时无法计算价位。',
    failed: 'Hyperliquid 没有响应，正在重试。',
    none: '价格附近没有价位。',
    noBig: '目前价格附近没有大单。',
    noBook: '打开该市场的订单簿即可查看大单。',
  },
  frames: {
    h1: '1小时',
    h4: '4小时',
    d1: '1日',
  },
} satisfies Messages['levels'];

export default levels;
