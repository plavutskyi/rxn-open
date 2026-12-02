import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: '下单',
    simple: '简单',
    pro: '专业',
  },
  terms: '1× · 逐仓',
  guard: '{on, select, yes {Guard 已开启} other {Guard 已关闭}}',
  noLiquidation: '无强平',
  guardTurnOn: '开启',
  amount: '金额',
  free: '可用 {usd}',
  act: '{way, select, buy {买入 {coin}} sell {卖出 {coin}} long {做多 {coin}} close {平仓 {coin}} other {做空 {coin}}}',
  actFor: '{way, select, buy {买入 {usd} {coin}} sell {卖出 {usd} {coin}} long {做多 {coin} · {usd}} other {做空 {coin} · {usd}}}',
  close: '平仓 {coin} · {usd}',
  lines: {
    lose: '最多可能亏损 ≈ {usd}',
    loseAbout: '1× 逐仓时，最多亏掉投入的资金：连同开仓手续费共 {usd}。',
    noLiquidation: '1× {way, select, buy {买入} sell {卖出} long {做多} other {做空}}没有强平价，因此不会设置自动止损。',
    guardAbout: '{way, select, buy {买入} sell {卖出} long {做多} other {做空}}时，Guard 会在强平前平仓，但跳空的价格（开盘时、消息出来时）可能越过它成交。',
    pay: '需支付 ≈ {usd}',
    payAbout: '按实时订单簿现在开仓：Hyperliquid 手续费、RXN 手续费，以及订单簿深度为这个数量增加的成本。平仓费用大致相同；持仓需付资金费用。',
    counting: '正在按实时订单簿计算…',
    open: '交易所开放至 {time}',
    closed: '交易所休市至 {time}：价格跟随订单簿，价差更大',
    hoursAbout: 'Hyperliquid 全天候交易 {coin}。其美国交易所休市时，价格只跟随 Hyperliquid 的订单簿：价差更大，开盘时可能跳过止损。',
  },
  held: '你持有 {coin}，{leverage}× {mode, select, cross {全仓} other {逐仓}}：该仓位请在专业模式下操作。',
  passport: {
    about: '关于 {coin}',
    what: '这是什么',
    future: '{stock, select, yes {永续合约，不是股票：没有所有权，没有分红} other {永续合约：你并不持有币本身}}',
    listed: '上线方',
    price: '价格来源',
    oracleDeployer: '部署者的预言机',
    oracleHyperliquid: 'Hyperliquid 预言机：主要交易所价格的中位数',
    growth: '增长模式',
    growthYes: '已开启：该市场手续费更低',
    holding: '持有 {usd} 一天',
    holdingPays: '{stock, select, yes {买入方支付 ≈ {fee}，卖出方收取} other {多头支付 ≈ {fee}，空头收取}}',
    holdingGets: '{stock, select, yes {买入方收取 ≈ {fee}，卖出方支付} other {多头收取 ≈ {fee}，空头支付}}',
  },
} satisfies Messages['simple'];

export default simple;
