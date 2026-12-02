/**
 * Today, rxn.gg/today, in this language: every key of `en/today.ts`, the same values in braces. Plain words,
 * never a signal to buy or sell, never a promise.
 */
const today = {
  metaTitle: '今日：市场上值得关注什么',
  metaDescription: '一句话看懂市场，再看今明两天的事件和值得一看的市场。挑一到三个作为今天的重点。',
  title: '今日',
  lead: '一句话看懂市场，再看当日事件和值得一看的市场。挑一到三个作为今天的重点。',
  // {time}: «09:14».
  readAt: '读取于 {time}',
  readAgain: '重新读取',
  reading: '正在读取市场…',
  offline: '无法连接 Hyperliquid：连接恢复后，数据会随之回来。',
  fullScreener: '完整筛选器',
  mood: {
    label: '市场',
    up: '多数市场在上涨',
    down: '多数市场在下跌',
    mixed: '没有共同方向',
    selective: '今天宜精挑细选',
    // {pct}: «62%».
    breadth: '{pct} 的市场在上涨',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: '看涨的人最多：{market}，多头每小时支付 {rate}',
    fundingShorts: '看跌的人最多：{market}，空头每小时支付 {rate}',
  },
  events: {
    label: '事件',
    none: '今明两天没有已排期的数据发布或财报',
    failed: '无法读取当日事件。',
    retry: '重试',
    cpi: '美国通胀（CPI）',
    jobs: '美国就业报告',
    fomc: '美联储利率决议',
    eia: '美国原油库存',
    opec: '欧佩克会议',
    // {market}: «NVDA».
    earnings: '{market} 财报',
    // {n}: «2».
    more: '另有{n}项',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: '今天',
    tomorrow: '明天',
    // {time}: «16:30».
    todayAt: '今天{time}',
    tomorrowAt: '明天{time}',
    pre: '美股开盘前',
    post: '美股收盘后',
    todayPre: '今天美股开盘前',
    todayPost: '今天美股收盘后',
    tomorrowPre: '明天美股开盘前',
    tomorrowPost: '明天美股收盘后',
  },
  picks: {
    title: '今日值得一看',
    note: '按活跃度排序：成交额、涨跌、资金费率和价位。不是买入或卖出信号。',
    empty: '市场很平静：眼下没有突出的市场。有所取舍，本身也是一种计划。',
    why: {
      // {when}: «today after the US close».
      earnings: '{when}发布财报',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind}：{when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: '位于触及过{n, plural, other {#次}}的价位上方 {pct}',
      levelAbove: '位于触及过{n, plural, other {#次}}的价位下方 {pct}',
      levelAt: '正处在触及过{n, plural, other {#次}}的价位上',
      // {rate}: «0.031%».
      crowdedShort: '很多人看跌：空头每小时支付 {rate}',
      crowdedLong: '很多人看涨：多头每小时支付 {rate}',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: '24小时上涨 {pct}，成交额 {volume}',
      moveDown: '24小时下跌 {pct}，成交额 {volume}',
      // {pct}: «5.2%».
      ownUp: '走出独立行情：今天领先 BTC {pct}',
      ownDown: '走出独立行情：今天落后 BTC {pct}',
      // {x}: «3.1».
      burst: '当前成交额是平时节奏的{x}倍',
      // {volume}: «$310M».
      busy: '今天最活跃的市场之一：成交额 {volume}',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: '跌破 {price}，涨势即被打破',
      fall: '涨破 {price}，跌势即被打破',
      support: '跌破 {price}，该价位即失守',
      resistance: '涨破 {price}，该价位即被突破',
      // {low}: «$176.20»; {high}: «$184.90».
      range: '过去4小时：{low} – {high}',
    },
    edgeWhy: {
      rise: '过去4小时的最低价',
      fall: '过去4小时的最高价',
      support: '价位的下沿',
      resistance: '价位的上沿',
    },
    edgeWait: '正在读取 K 线…',
    edgeNone: '暂无明确界线',
    add: '加入今日清单',
    added: '已在今日清单',
    // {max}: «3».
    full: '清单已满（{max}）',
    details: '详情',
    figures: {
      volume: '24小时成交额',
      funding: '每小时资金费率',
      oi: '持仓量',
      activity: '活跃度评分',
      range: '当日区间',
    },
    open: '在交易终端中打开',
    // {market}: «NVDA».
    chart: '{market}：过去24小时的价格',
  },
  list: {
    title: '今日清单',
    // {n}: «2»; {max}: «3».
    count: '{n}/{max}',
    empty: '从上面挑选一到三个市场加入。在此设备上，它们会以 ★ 固定在交易终端和工作台。',
    pinned: '已在此设备上以 ★ 固定在交易终端和工作台。',
    // {n}: «5».
    many: '您的清单里有{n}个市场：一天专注一到三个会更好。',
    // {market}: «NVDA».
    remove: '移除 {market}',
    start: '在交易终端开始',
    desk: '打开工作台',
  },
  rules: {
    title: '我的今日规则',
    connect: '连接钱包即可查看您的规则：规则按钱包保存在此设备上。',
  },
  disclaimer: '数据为 Hyperliquid 的实时数据，由 RXN 引擎计算。不构成买入或卖出建议；不承诺任何结果。',
};

export default today;
