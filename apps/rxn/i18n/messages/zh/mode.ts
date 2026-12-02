import type { Messages } from '../index.ts';

/** Hyperliquid 账户模式的通俗说明：rxn.gg/portfolio 上的一张卡片，以及下单面板下方的一行。只写 Hyperliquid 文档中的事实：不建议切换，也不评判哪种模式更好。 */
const mode = {
  title: '账户模式',
  name: {
    standard: '标准',
    unified: '统一账户',
    portfolio: '组合保证金',
  },
  means: {
    standard: '每个永续合约平台各有余额，与现货分开：仓位只从所在平台的余额中占用保证金。',
    unified: '每种代币一个余额，放在现货：其中的 USDC 是 Hyperliquid 永续合约和所有以 USDC 结算的平台的保证金。',
    portfolio: '现货和永续合约作为一个组合计算保证金：HYPE、BTC 等代币也按其部分价值计入保证金。',
    other: 'Hyperliquid 称此模式为“{name}”。RXN 按标准账户计算其保证金，逐个平台分开。',
  },
  fact: {
    venues: 'HIP-3 与预测',
    venuesApart: '每个 HIP-3 平台各有余额；预测从现货买入。',
    venuesShared: '以 USDC 计价的平台和预测共用同一个 USDC 余额；使用其他代币的则用该代币。',
    liquidation: '强平',
    byVenue: '同一平台上的全仓仓位共用其余额，并一起被强平；逐仓仓位只依靠自己的保证金。',
    byAccount: '保证金率超过 {ratio} 时分批强平',
    actions: '每日操作数',
    upTo: '最多 {n}',
    noCap: '无每日上限',
    limits: '限制',
    capped: '触及 Hyperliquid 的上限时，账户会回到不使用组合保证金的保证金计算。',
  },
  others: '各模式的区别',
  this: '本账户',
  change: {
    money: {
      venue: '每个永续合约平台各有余额，与现货分开。',
      token: '每种代币一个余额，放在现货，供该代币的所有平台使用。',
      portfolio: '现货和永续合约作为一个组合计算保证金。',
    },
    collateral: {
      none: '只有平台自己的代币计入其保证金。',
      some: 'HYPE、BTC 等代币按其部分价值计入保证金。',
    },
    liquidation: {
      venue: '同一平台上的全仓仓位共用其余额，并一起被强平；逐仓仓位只依靠自己的保证金。',
      account: '保证金率超过 {ratio} 时，账户可能被分批强平。',
    },
    actions: {
      none: '每日操作数无上限。',
      limit: '每日最多 {n} 次操作。',
    },
  },
  set: '这是账户在 Hyperliquid 上的设置，此处仅作显示。RXN 的密钥从不更改它。',
  docs: 'Hyperliquid 文档',
  about: '此模式的含义',
  more: '在资产页查看你的模式',
} satisfies Messages['mode'];

export default mode;
