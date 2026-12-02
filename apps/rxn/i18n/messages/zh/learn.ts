/** rxn.gg/learn中文：博客课程按级别排列，以及讲尚未开启功能的文章上的提示。 */
const learn = {
  title: '学习 RXN',
  sub: '基于终端真实界面的简短课程。从你的级别开始。',
  levels: '级别',
  step: '第 {n} 级',
  level: {
    look: { name: '先看一看', line: '无需钱包：看懂一个市场、它的订单簿和一笔交易的成本。' },
    demo: { name: '模拟交易', line: '用模拟资金对着实时价格练习。先把每个按钮都试一遍。' },
    'first-trade': { name: '带止损的第一笔交易', line: '每个仓位都设止损：先用模拟交易练习，再用你自己的钱包和一笔充值。' },
    plan: { name: '交易计划', line: '点击之前先决定：仓位大小、出场和提醒。' },
    bots: { name: '机器人与智能体', line: '在你签署的预算之内自动交易。' },
  },
  minutes: '{n} 分钟',
  device: {
    both: '手机和电脑',
    desktop: '在电脑上',
    phone: '在手机上',
  },
  try: {
    title: '在模拟交易中试试',
    text: '模拟资金，实时价格，无需钱包。',
    button: '打开模拟交易',
  },
  blog: '全部文章',
  empty: {
    title: '第一批课程即将上线。',
    text: '每一课上线前都由人工审核。',
  },
  all: '全部课程',
  next: '下一课',
  frame: {
    phone: '在手机上',
  },
  off: {
    title: '尚未开启',
    text: '本课讲的功能在 rxn.gg 上尚未开启。以下步骤展示它如何运作；开启后它会出现在终端里。',
  },
  meta: {
    title: '学习 RXN | 基于真实界面的分步课程',
    description: '面向 Hyperliquid 永续合约的 RXN 终端课程，逐级学习：初步了解、模拟交易、带止损的第一笔交易、交易计划、机器人与智能体。',
  },
};

export default learn;
