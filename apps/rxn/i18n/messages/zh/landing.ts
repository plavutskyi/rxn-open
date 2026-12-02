import type { Messages } from '../index.ts';

const landing = {
  nav: {
    label: '主导航',
    brand: 'RXN，回到页面顶部',
    x: 'RXN 的 X 账号',
    menu: '菜单',
    leaderboard: '排行榜',
  },
  cta: {
    open: '打开交易终端',
    start: '开始交易',
    demo: '试用模拟交易',
    openFull: '打开交易终端',
    practice: '用实时价格模拟交易',
    more: '查看更多',
  },
  invite: {
    line: '来自 {code} 的邀请。先试试模拟交易：比特币，实时价格，无需钱包。',
  },
  hero: {
    title: '<line>{market}，{when, select, sat {周六照常交易} sun {周日照常交易} other {全天候交易}}。</line><line>全年无休。</line>',
    titlePlain: 'NVDA，全天候交易。全年无休。',
    rotate: 'NVDA · 黄金 · 特斯拉 · 原油 · 标普500',
    sub: 'Hyperliquid 全部市场，尽在一个终端。Guard 守在强平之前，点击之前看清全部成本。',
  },
  status: {
    nyse: '纽交所 <b>{state}</b>',
    state: '{state, select, open {开盘中} other {已休市}}',
    newYork: '纽约 {time}',
    timeFallback: '周一 9:30',
    rxn: 'RXN 照常交易',
  },
  ticker: {
    label: '市场行情，实时来自 Hyperliquid',
  },
  safety: {
    title: '只做终端，\n不做托管。',
    link: '交易密钥如何运作',
    wallet: { tag: '您的钱包', title: '一切由您签名', line: '充值和提现只在 Hyperliquid 上进行，由您签名。签名一次即可开启交易密钥。' },
    terminal: {
      tag: 'RXN 交易终端',
      title: '能交易，不能提现',
      line: '图表、订单簿、下单面板和 Guard。它持有一把只能交易的密钥，有效期{min}到{max}天，到期后需重新签名。',
    },
    account: {
      tag: 'Hyperliquid 账户',
      title: '您的资金留在这里',
      line: '您的保证金和仓位都在您自己的 Hyperliquid 账户中，以您的名义持有。撮合和结算都在那里完成。',
    },
    signs: '签名授权密钥',
    sends: '发送订单',
    fine: '交易有风险：行情剧烈时，Guard 可能以更差的价格成交。',
    can: {
      title: 'RXN 密钥可以',
      orders: '下达和撤销您的订单',
      guard: '设置 Guard 止损',
      close: '平仓',
    },
    never: {
      title: '它永远不能',
      withdraw: '提走资金',
      transfer: '划转资金',
      outlive: '超过{max, plural, other {#天}}有效期',
    },
  },
  markets: {
    title: '所有市场，\n一个筛选器。',
    shares: '这里的股票和指数是跟踪价格的永续合约，并非真实股份。',
    seeAll: '查看全部市场',
    live: '数据实时来自 Hyperliquid',
  },
  screener: {
    counts: {
      all: '{n, plural, other {个市场}}',
      stocks: '{n, plural, other {只美股，全天候}}',
      crypto: '{n, plural, other {个加密货币永续合约}}',
      other: '{n, plural, other {个指数、大宗商品、外汇等市场}}',
    },
    label: '市场行情，实时来自 Hyperliquid',
    kinds: '市场类型',
    tabs: { all: '全部', crypto: '加密货币', stocks: '股票', indices: '指数', commodities: '大宗商品', fx: '外汇' },
    kind: { crypto: '加密货币', stocks: '股票', indices: '指数', commodities: '大宗商品', fx: '外汇', preipo: '上市前', rates: '利率' },
    market: '市场',
    price: '价格',
    change: '24小时',
    volume: '成交额',
    funding: '资金费率/小时',
    loading: '正在读取市场…',
    // The screener's markets by the names a reader of this language knows them.
    names: { btc: '比特币', nvda: '英伟达', gold: '黄金', sp500: '标普500', eth: '以太坊', oil: 'WTI原油', tsla: '特斯拉', eur: '欧元/美元' },
  },
  weekend: {
    title: '整个周末，\n照常交易。',
    hours: '小时：从周五收盘到周一开盘铃响，股票、黄金和原油照常交易。',
  },
  clock: {
    dayShort: '{day, select, fri {周五} sat {周六} sun {周日} other {周一}}',
    when: '{day} {time}',
  },
  moments: {
    closed: {
      tag: '全天候',
      title: '华尔街收盘了，RXN 不休市。',
      line: '股票、黄金和原油通宵和周末继续交易。下单面板会显示美股何时重新开盘。',
    },
    scalp: {
      tag: '剥头皮',
      title: '凌晨3点的1秒K线。',
      line: '逐笔和1秒K线、订单簿和成交记录——城市入睡时，依然实时跳动。',
    },
    guard: {
      tag: 'Guard',
      title: '止损替您守着。',
      line: '凡是可能被强平的仓位，Guard 都设在开仓价和强平价之间。默认开启。',
    },
    practice: {
      tag: '模拟交易',
      title: '先用模拟资金演练。',
      line: '投入真实资金之前，用终端的下单面板和真实费率，以实时价格交易 Hyperliquid 自有的永续合约。',
    },
    bell: {
      tag: '您的账户',
      title: '开盘铃响时，您已经在场。',
      line: '从周五收盘到周一开盘，同一张图表、同一个订单簿、同一个账户。',
    },
  },
  figure: {
    times: '{n}倍',
    upTo: '最高{n}倍',
    days: '{n, plural, other {#天}}',
    daysShort: '{n}天',
  },
  tools: {
    title: '为下一跳\n而生。',
    scalp: {
      tag: '剥头皮视图',
      title: '1秒K线，每个价位的成交。',
      alt: 'RXN 的 Scalp 视图：按交易所自身价位排列的订单簿，以及每个价位上的成交',
    },
    risk: {
      tag: '按风险定仓位',
      title: '选好风险，下单面板算出数量。',
      result: '= {size}',
      stop: '止损 {stop}',
    },
    guard: {
      tag: 'Guard',
      title: '止损设在开仓价到强平价的 {share} 处。',
      line: '直接挂在 Hyperliquid 上，每个可能被强平的仓位都有。默认开启。',
      entry: '开仓价',
      liq: '强平价',
    },
    chase: {
      tag: '追价与分段',
      title: '跟随价格的只挂单委托。',
      alt: 'RXN 下单面板「更多选项」中的追价：在限价内跟随价格的只挂单订单',
    },
    desk: {
      tag: '您的工作台',
      title: '布置一次，一直沿用。',
      alt: '电脑上的 RXN 终端：图表、订单簿、成交和下单面板在同一屏幕',
    },
  },
  predictions: {
    eyebrow: '预测',
    title: '事件也能交易。',
    open: '打开预测',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: '实时',
    loading: '正在读取市场…',
    none: '目前没有可显示的实时价格。完整列表一点即达。',
  },
  cost: {
    title: '点击之前，\n看清全部成本。',
    cap: 'RXN 费用在 Hyperliquid 自身费用之外收取。TWAP 订单不收 RXN 费用。',
    more: '费用如何计算',
  },
  fees: {
    what: {
      standard: '加密货币和标准市场',
      growth: '增长模式市场（多数股票）',
      postOnly: '您挂出的只挂单限价单',
      algo: '追价或分段委托中的只挂单订单',
    },
  },
  calc: {
    title: 'RXN 会收多少费用？',
    size: '仓位规模',
    kind: '订单类型',
    kinds: { standard: '标准市场', growth: '增长模式', algo: '追价 / 分段', postOnly: '只挂单限价单' },
    fee: 'RXN 费用',
    of: '{size} 的 {rate}',
  },
  agents: {
    eyebrow: 'AI 智能体',
    early: '抢先体验',
    readOnly: '暂时只读',
    title: '给智能体预算，\n而不是私钥。',
    figures: {
      tools: '个读取市场的工具',
      days: '最长授权',
      withdraw: '种提现途径',
    },
    mandate: {
      label: '为智能体签名的限额示例',
      head: '智能体限额',
      tag: '示例',
      loss: '亏损上限',
      size: '仓位上限',
      guard: 'Guard',
      guardValue: '可能被强平的仓位都开启',
      note: '钱包签名一次。平仓始终可以执行。',
    },
    board: {
      title: '或者从排行榜上挑一个',
      ranked: '满 {n} 笔真实成交后排名',
      fresh: '新',
      'funding-harvest': '任意市场',
      'trend-rider': 'BTC 和 ETH',
      'earnings-guard': '美股永续合约',
      'weekend-index': 'S&P 500 永续合约',
    },
    link: '浏览智能体',
  },
  practice: {
    eyebrow: '模拟交易',
    title: '实盘之前，先练手。',
    line: '{balance} 模拟资金，交易 Hyperliquid 自有永续合约。无需钱包。',
    figures: {
      balance: '模拟余额',
      replay: '昨日行情回放的最高速度',
    },
  },
  partners: {
    title: '邀请交易者，\n赚取 {share} 费用分成。',
    line: '分成来自您邀请的交易者所付的 RXN 费用，自其首笔交易起{months, plural, other {#个月}}。',
    fine: '只计新交易者，您自己的钱包不算。',
    steps: {
      share: { title: '分享您的链接' },
      trade: { title: '他们在 RXN 上交易' },
      paid: { title: '您获得 USDC' },
    },
    go: '前往邀请返佣',
    creators: {
      tag: '智能体创建者',
      line: '分成来自您的智能体交易支付的 RXN 费用，无论盈亏。按真实成交排名。',
      go: '创建智能体',
    },
  },
  blog: {
    eyebrow: '博客',
    title: '用数字看市场。',
    all: '全部文章',
    english: '英文',
    day: '{year}年{month}{day}日',
  },
  start: {
    title: '四步完成首笔交易。',
    connect: { title: '连接钱包', line: '用您已经在用的 EVM 钱包：Rabby、MetaMask 或其他任何钱包。' },
    fund: { title: '充值', line: '从任意网络充值，约一分钟到账。资金留在您自己的 Hyperliquid 账户里。' },
    enable: { title: '开启交易', line: '一次签名。一把能交易、不能提现的密钥。' },
    trade: { title: '交易', line: '按您选择的风险确定仓位。Guard 默认守在强平之前。' },
    paused: '交易即将开放',
    pausedLine: '所有市场现已在终端中实时显示。查看行情无需钱包。',
  },
  faq: {
    title: '常见问题',
    docs: '阅读文档',
    money: {
      q: '我的资金在哪里？',
      a: '在您自己的 Hyperliquid 账户中，以您的名义持有。RXN 从不持有您的资金。充值和提现只在 Hyperliquid 上进行，由您的钱包签名。',
    },
    key: {
      q: 'RXN 密钥能提现吗？',
      a: '不能。它可以交易，但不能提现或划转，有效期为{min}到{max}天。它下达的交易仍可能亏损保证金。',
    },
    wallet: {
      q: '查看行情需要钱包吗？',
      a: '不需要。所有市场、图表和订单簿都无需钱包即可打开，模拟交易还会给您 {balance}，按实时价格练习。只有想实盘交易时才需要连接钱包。',
    },
    cost: {
      q: '费用是多少？',
      a: 'Hyperliquid 的费用加上 RXN 的费用：加密货币和标准市场 {standard}，处于增长模式的市场（大多数股票都在其中）{growth}，追价或分段委托中的只挂单订单 {algo}，您挂出的只挂单限价单 {postOnly}。下单面板在您签名前显示总费用。',
    },
    stocks: {
      q: '这些股票是真实股份吗？',
      a: '不是。它们是跟踪价格的永续合约：不享有所有权、股息或投票权。',
    },
    sunday: {
      q: '股票为什么周日也能交易？',
      a: '基于 Hyperliquid 构建的交易所上的股票永续合约全天候交易。美股交易时段以外，价格来自这些合约自身的订单簿，因此波动和价差可能更大。下单面板会显示美股何时重新开盘。',
    },
    guard: {
      q: 'Guard 一定能离场吗？',
      a: '不能。Guard 是挂在 Hyperliquid 上的止损单，设在从开仓价到强平价 {share} 的位置。行情剧烈时，止损可能以更差的价格成交。',
    },
    independent: {
      q: 'RXN 是 Hyperliquid 的一部分吗？',
      a: '不是。RXN 是基于 Hyperliquid 公开 API 构建的独立交易终端。订单发送到 Hyperliquid 并在那里结算。',
    },
  },
  final: {
    closed: '美股已休市。\nRXN 照常交易。',
    open: '美股开盘中。\nRXN 从不收盘。',
  },
} satisfies Messages['landing'];

export default landing;
