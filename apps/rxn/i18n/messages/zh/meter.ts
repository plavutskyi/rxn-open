import type { Messages } from '../index.ts';

/** rxn.gg/portfolio 的手续费统计：近 30 天与本周概览。只列事实，不做评价，也不劝您多交易。 */
const meter = {
  month: '近 30 天',
  week: '近 7 天',
  since: '自{day}起',
  volume: '成交额',
  fees: '手续费',
  funding: '资金费用',
  net: '净盈亏',
  netNote: '{funding, select, part {已平仓交易，已扣手续费，资金费用部分计入} other {已平仓交易，已扣手续费并计入资金费用}}',
  share: '手续费 = 平均账户权益的 {pct}（{value}）',
  perDay: '日均交易笔数',
  closed: '{n, plural, other {已平仓 # 笔}}',
  makerTaker: '挂单 · 吃单',
  ofVolume: '占成交额比例',
  guard: 'Guard 触发',
  times: '{n, plural, other {# 次}}',
  noneMonth: '近 30 天没有交易。',
  noneWeek: '近 7 天没有交易。',
  about: '这些数字如何计算',
  about1: '取自您在 Hyperliquid 的成交和资金费用，与「业绩」卡片的数字一致。仅计已平仓位。',
  about2: '手续费：所有永续合约手续费，包括 Hyperliquid 和 RXN 的。成交额：Hyperliquid 自己的数字，含永续和现货。',
  about3: '挂单：您的订单在订单簿中等待成交。吃单：按订单簿价格立即成交。',
  about4: 'Guard：RXN 设在强平价之前的止损。触发：它已平掉一个仓位。',
  about5: '每个数字都按对您较不利的方向取整。',
  about6: '净盈亏只计已平仓交易；上方的盈亏也计入未平仓位。',
} satisfies Messages['meter'];

export default meter;
