import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: '模拟交易入门',
  of: '第 {n} 步，共 {total} 步',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: '第 {n} 步，共 {total} 步：{title}',
  close: '永久关闭模拟交易入门',
  fold: '收起模拟交易入门',
  folded: '模拟交易入门',
  skip: '跳过',
  done: '已完成',
  skipped: '已跳过',
  steps: {
    trade: '交易',
    stop: '止损',
    exit: '平仓',
    plan: '计划',
    bot: '机器人',
  },
  trade: {
    title: '你的第一笔交易',
    do: '选好金额，再点做多或做空。',
    why: '点下之前，下单面板会显示最多可能亏损多少、需要支付多少。',
    go: '打开下单面板',
    glow: '点之前先看这里',
  },
  stop: {
    title: '别让亏损扩大',
    do: '给持仓设一个止损。',
    why: '它把亏损限制在你的价格附近；行情剧烈时成交可能略差。',
    at: '你的持仓将在 {price} 平仓。',
    none: '请先开一笔交易：第 1 步。',
    go: '设置止损',
    change: '修改止损',
    glow: '你的止损',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: '你的持仓',
  },
  exit: {
    title: '如何平仓',
    do: '先平一半，再平剩下的——就在你的持仓上。',
    why: '平掉一半就锁定部分结果，其余仍然持有。',
    go: '打开我的持仓',
    glow: '平一半或全部',
  },
  plan: {
    title: '你自己的计划',
    do: '下一笔交易前写三行。',
    why: '在市场考验你之前，先想好哪里算你错了。',
    lights: '价格走势',
    lightsAbout: '价格在 1 小时、4 小时和一天里的走向。是已经发生的，不是预测。',
    frame: '{frame, select, 1h {1小时} 4h {4小时} other {日线}}',
    way: '{way, select, up {上涨} down {下跌} flat {横盘} other {未读取}}',
    side: '方向',
    long: '做多',
    short: '做空',
    whyLabel: '为什么入场',
    whys: {
      trend: '趋势',
      level: '价位',
      news: '新闻',
      other: '其他',
    },
    wrong: '哪里算我错',
    take: '哪里止盈',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Guard 在此以市价平仓，跳空时可能越过它成交。',
    keep: '保存计划',
    kept: '计划已保存。止损和止盈已挂在你的持仓上。',
    // The same, for a plan with no take: only its stop is set.
    keptStop: '计划已保存。止损已挂在你的持仓上。',
    keptNoPosition: '计划已保存。下一笔交易可以用它。',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: '此浏览器未保存计划：仅在本次访问中有效。',
    notKeptOnPosition: '止损和止盈已设在持仓上，但此浏览器未保存计划。',
    notKeptOnPositionStop: '止损已设在持仓上，但此浏览器未保存计划。',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: '价格已按市场最小变动单位调整。请检查后再按一次。',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: '下一步',
    change: '修改',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: '若触发止损，持仓约亏 {usd}，含手续费。',
    lossShare: '若触发止损，一笔交易约亏其规模的 {pct}，含手续费。',
    problems: {
      price: '正在等待价格…',
      wrong: '做多时止损应低于现价，做空时应高于现价。',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'Guard 会先于这个止损平仓。请把止损设得离价格更近。',
      take: '做多时止盈应高于现价，做空时应低于现价。',
    },
  },
  bot: {
    title: '交给机器人',
    do: '在模拟交易里启动一个机器人。',
    doPlanTake: '一句话就把你的计划连同止损和止盈交给模拟交易里的机器人。',
    // The same, for a plan with no take: its stop only.
    doPlan: '一句话就把你的计划连同止损交给模拟交易里的机器人。',
    why: '机器人在 RXN 打开时运行——先在模拟盘上。',
    sentence: '一句话生成机器人',
    grid: '下单面板里的网格',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: '打开机器人',
    say: '{side} {coin}，止损 {wrong}',
    sayTake: '{side} {coin}，止损 {wrong}，止盈 {take}',
    sayTrend: '趋势一致时 {side} {coin}，止损 {wrong}',
    sayTrendTake: '趋势一致时 {side} {coin}，止损 {wrong}，止盈 {take}',
    glow: '模拟交易中的机器人',
  },
  end: {
    title: '五步全部完成',
    line: '准备好用真钱了吗？连接钱包。你的模拟账户会保留。',
    wallet: '连接钱包',
    learn: '钱包如何运作',
    finish: '完成',
  },
  offer: {
    title: '刚接触合约？',
    line: '在模拟交易中用 {amount} 练习资金走五个小步骤。',
    go: '开始模拟交易',
    close: '以后再说',
  },
} satisfies Messages['path'];

export default path;
