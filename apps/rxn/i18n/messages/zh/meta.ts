import type { Messages } from '../index.ts';

const meta = {
  home: {
    title: 'RXN｜Hyperliquid 全市场永续合约专业终端',
    description: '全天候交易股票、黄金、原油、外汇和加密货币永续合约，覆盖 Hyperliquid 全部市场。下单前看清全部成本，资金始终归您所有。',
    alt: 'RXN：所有市场，一个终端。周日交易 NVDA，凌晨3点交易 BTC。纽交所休市时 RXN 终端上的 NVDA：图表、订单簿和下单面板。',
  },
  trade: {
    title: 'RXN 交易终端｜Hyperliquid 全市场永续合约',
    description: 'Hyperliquid 全部市场的实时图表、订单簿、下单面板和仓位：加密货币、股票、指数、黄金、原油和外汇。无需钱包即可打开。',
    alt: 'RXN 交易终端：Hyperliquid 全部市场的永续合约，涵盖加密货币、股票、指数、上市前公司、黄金、原油和外汇。无需钱包即可打开。',
    heading: 'RXN 交易终端：Hyperliquid 全市场永续合约',
  },
  docs: {
    title: 'RXN 文档｜密钥、费用、Guard 与充值',
    description: 'RXN 如何运作：只能交易、不能提现的密钥，费用，Builder 地址，Guard，充值，AI 智能体，以及永续合约的风险。',
    alt: 'RXN 文档：RXN 如何运作——密钥、费用、Guard、充值，以及永续合约的风险。',
  },
  points: {
    title: 'RXN 积分｜第1赛季排名',
    description: 'RXN 第1赛季积分：您的积分、排名和排名靠前的钱包，按您在 RXN 支付的 Builder 费用计算。积分不具有任何现金价值。',
    alt: 'RXN 积分第1赛季：积分按您在 RXN 支付的 Builder 费用计算，查看您的排名和排名靠前的钱包，共12周。积分不具有任何现金价值。',
  },
  leaderboard: {
    title: 'RXN 排行榜｜成交额与盈亏领先的交易者',
    description: 'RXN 第1赛季按成交额和盈亏排名领先的交易者：本周、最近四周和整个赛季，数据来自 Hyperliquid 公开数据。',
    alt: 'RXN 排行榜：第1赛季按成交额和盈亏排名领先的 RXN 交易者——本周、最近四周和整个赛季。',
  },
  referrals: {
    title: 'RXN 邀请返佣｜RXN 费用的25%，每周一发放',
    description: '分享您的 RXN 邀请链接，获得您邀请的交易者所付 RXN 费用的25%，自其首笔交易起12个月，每周一以 USDC 发放。',
    alt: 'RXN 邀请返佣：分享您的链接，获得您邀请的交易者所付 RXN 费用的25%，自其首笔交易起12个月，每周一以 USDC 发放。',
  },
  portfolio: {
    title: 'RXN 资产｜一页看清您的 Hyperliquid 账户',
    description: '您 Hyperliquid 账户的权益和盈亏走势、余额、仓位、当前委托、历史成交、资金费用和充提记录。只读。',
    alt: 'RXN 资产：一页看清您的 Hyperliquid 账户——账户权益和盈亏走势、余额、仓位、委托和历史记录。只读。',
  },
  markets: {
    title: 'RXN 市场｜Hyperliquid 全部永续合约实时行情',
    description: 'Hyperliquid 全部永续合约的实时价格、24小时涨跌、成交额、持仓量和资金费率：加密货币、股票、指数、大宗商品和外汇。',
  },
  agents: {
    title: 'RXN AI 交易智能体｜选好智能体，它替您交易',
    description: '由交易者打造的 AI 交易智能体，按 Hyperliquid 上的真实成交排名。用您设定的预算在自己的账户上运行；无论盈亏，创建者都获得 RXN 费用的30%。',
    alt: 'RXN 智能体：选一个智能体，它在您自己的 Hyperliquid 账户上替您交易。按真实成交排名；无论盈亏，创建者都获得 RXN 费用的30%。',
  },
  apps: {
    title: '获取 RXN｜网页版、桌面端、安卓与 Telegram',
    description: '在任意手机或电脑上把 RXN 安装为网页应用。Windows 版、安卓版和 Telegram 机器人上线后，会在这里提供下载按钮。',
    alt: '获取 RXN：网页应用现在即可从浏览器安装；Windows、安卓应用和 Telegram 机器人即将推出。',
  },
} satisfies Messages['meta'];

export default meta;
