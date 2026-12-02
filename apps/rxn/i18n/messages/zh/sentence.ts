/** Words of «one sentence → a bot» in Simplified Chinese, from `../en/sentence.ts`: the same keys, the same placeholders. */
const sentence = {
  /** rxn.gg/autopilot's line under its title where this is the page's only part. */
  pageSub: '用一句话说出来。RXN 生成机器人，用最近30天回测，并在模拟交易中启动，不动用资金。',
  title: '说出您的机器人要做什么',
  placeholder: '每天买入 $50 的 BTC，直到下跌 10%',
  build: '生成机器人',
  reading: '正在读取…',
  /** Three sentences to tap; the grid's two prices come from the price now. */
  examples: '试试',
  example: {
    dca: '每天买入 $50 的 BTC，直到下跌 10%',
    trend: '在 SOL 上跟随趋势，每笔风险 $5',
    grid: '在 ETH 上设一个 {lower} 到 {upper} 的网格',
  },
  note: '您的这句话由 Anthropic 的 AI 模型读取。模型只收到这句话，不会收到您的钱包信息。RXN 不保存这句话。RXN 的引擎核对每一个数字，在您按下按钮之前，什么都不会启动。',
  /** Under the note: the way to the Privacy Policy's row on who reads the sentence. */
  privacy: '这句话如何被处理',
  /** The card. */
  understood: '我的理解是这样',
  bot: '{template, select, dca {{coin} 定投} trend {{coin} 趋势} other {{coin} 网格}}',
  about: '{template, select, dca {按计划买入固定金额，到止损价时全部卖出。} trend {价格突破时开仓，到止损时平仓。} other {在两个价格之间的网格线上低买高卖。}}',
  rows: {
    buys: '买入',
    buysValue: '{every, select, 1 {每小时} 4 {每4小时} 8 {每8小时} 24 {每天} other {每周}}买入 {amount} 的 {coin}，{buys, plural, other {共 # 次}}：合计 {budget}',
    stop: '止损价',
    stopValue: '{price}。到这里全部卖出。',
    cap: '高于此价不买',
    trades: '交易',
    tradesValue: '{sides, select, long {只做多} short {只做空} other {做多和做空}}，{frame} K线，{signal, select, cross {在两条均线交叉时} other {在突破最近20根K线时}}',
    perTrade: '每笔风险',
    leverage: '杠杆',
    leverageValue: '{leverage}倍，逐仓',
    range: '区间',
    rangeValue: '{lower} 至 {upper}，{lines} 条网格线',
    order: '每笔委托',
    orderValue: '{amount}。{side, select, short {先卖出。} other {先买入。}}',
    gridStop: '止损价',
    gridStopValue: '{price}。到这里全部平仓。',
    loss: '最多可能亏损',
    lossValue: '{loss}。跳空或故障时可能更多。',
  },
  assumed: '您没有说明{fields}。{count, plural, other {模板已代为设定。}}',
  field: {
    amount: '金额',
    every: '买入间隔',
    buys: '买入次数',
    cap: '价格上限',
    stop: '止损价',
    maxLoss: '亏损上限',
    range: '区间',
    lines: '网格线数量',
    leverage: '杠杆',
    side: '方向',
    perTrade: '每笔风险',
    frame: 'K线周期',
    signal: '信号',
  },
  /** A number the person wrote in words was not taken. */
  digits: '数字请用阿拉伯数字书写：写「$30」，而不是「三十美元」。',
  test: {
    reading: '正在用最近30天回测…',
    line: '最近 {days} 天：扣除 {fees} 手续费后 {net}。最大回撤：{drawdown}。',
    badge: '仅为模拟，并非实际结果',
    limit: '它会在 {date} 触及亏损上限，并在那里停止。',
    anchored: '回测设定的价格与30天前价格的距离，和它们与当前价格的距离相同。',
    idle: '这30天内没有交易。',
    failed: '无法读取历史回测。',
    again: '重新回测',
  },
  startDemo: '在模拟交易中启动',
  demoNote: '模拟交易以实时价格在纸面上成交。不动用资金。',
  change: '修改',
  goLive: '转为实盘：五个步骤和您的签名',
  /** One question back to the person. */
  ask: '{ask, select, MARKET {哪个市场？请说一个，例如 BTC 或 ETH。} TEMPLATE {它要做什么：按计划买入、跟随趋势，还是在两个价格之间做网格？} other {我没有理解。请说明交易什么、在哪个市场、用多少资金。}}',
  error: '{code, select, limit {尝试次数过多。请在 {minutes, plural, other {# 分钟}}后重试。} unavailable {暂时无法读取句子。请稍后再试。} markets {无法读取 Hyperliquid 的市场。请稍后再试。} other {没有成功。请重试。}}',
  /** The engine's refusals, one a line. */
  refused: 'RXN 无法生成这个机器人',
  refusal:
    '{code, select, MARKET_UNKNOWN {{market} 不是 Hyperliquid 上机器人可以交易的市场。} MARKET_DEX {{market} 不是 Hyperliquid 自己的永续合约。这些机器人只交易这类合约。} MARKET_THIN {{market} 对机器人来说太冷清：成交和持仓量都太少。} NO_PRICE {无法读取 {market} 的价格。请稍后再试。} LEVERAGE {{asked}倍超过了上限。{bot, select, dca {定投机器人以 {max}倍运行。} trend {趋势机器人在这个市场上最多以 {max}倍运行。} other {网格在这个市场上最多以 {max}倍运行。}}} BELOW_MINIMUM {{asked} 低于 Hyperliquid 每笔委托 {min} 的最低金额。} BUYS {定投机器人的买入次数为1到 {max} 次。} TOTAL {{total} 不够买一次 {amount}。} HORIZON {这样要买入 {asked} 天。机器人最多运行 {days} 天。} CAP {价格上限必须是大于零的价格。} STOP_LINE {止损价（{stop}）必须低于当前价格（{price}），也必须低于价格上限。} STOP_DROP {下跌 {asked}% 不是止损。它必须小于100%。} PER_TRADE {每笔风险（{risk}）高于亏损上限（{limit}）。} LOSS_SMALL {{limit} 的亏损上限太小，连一笔委托都下不了。请至少设为 {min}。} RANGE {网格需要两个价格：区间的下限和上限。} OUTSIDE {当前价格（{price}）在 {lower} 至 {upper} 之外。网格启动时，价格必须在区间之内。} LINES {网格有 {min} 到 {max} 条网格线。您要的是 {asked} 条。} TOO_DENSE {这些网格线的间距小于市场的最小价格变动。请减少网格线或放宽区间。} FEES {每一格的收益会低于它的手续费。请减少网格线或放宽区间。} WORST_CASE {它的最坏情况是 {worst}，高于您的亏损上限 {limit}。请提高上限或把机器人调小。} HOLDS {它会持有 {holds}。机器人最多持有其亏损上限的20倍，所以 {limit} 太低。请至少设为 {need}。} ACCOUNT {它可能亏损 {limit}，超过账户中的金额（{account}）。} MARKET_TAKEN {{market} 上已有另一个机器人在运行。一个市场，一个机器人。} other {引擎拒绝了它（{code}）。}}',
  /** In the terminal, when «Start in Demo» could not start it there. */
  demoRefused:
    '{code, select, NOT_FLAT {模拟交易在 {coin} 上有持仓或委托。请先平仓或撤单，然后在「策略」中启动机器人。} RUNNING {模拟交易中已有一个机器人在 {coin} 上运行。请先停止它。} ELSEWHERE {模拟交易已在另一个标签页中打开。请在那里启动机器人。} LOST {机器人的一部分没有送达：{fields}。什么都没有启动。请在「策略」中设置。} LATE {机器人等待太久，没有启动。请重新创建，或在「策略」中设置。} TIMEOUT {模拟交易没有及时打开 {coin}。请在「策略」中启动机器人。} other {机器人没有在模拟交易中启动。请在「策略」中设置。}}',
};

export default sentence;
