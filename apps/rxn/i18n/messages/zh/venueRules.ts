import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: '仅逐仓',
    reduceOnly: '只减仓',
    notPermitted: '未获准入',
  },
  // One sentence behind each mark.
  about: {
    hyperp: '没有可跟随的外部价格：预言机取自身标记价格的 8 小时均值，因此资金费率可能对拥挤的一方非常不利。',
    hyperpTerms: '仅支持逐仓，杠杆最高 {lev}。',
    isolated: 'Hyperliquid 在该市场仅接受逐仓保证金。',
    strict: '仅支持逐仓，且平仓前无法取出保证金。',
    reduceOnly: '该账户在 {dex} 被设为只减仓：只有减少仓位的订单才能通过。',
    removed: '{dex} 只接受其部署者批准的账户下单，而该账户的批准已被撤销。',
    notApproved: '{dex} 只接受其部署者批准的账户下单，而该账户不在名单上。',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: '该市场不支持全仓保证金：Hyperliquid 在此仅接受逐仓。',
    marginStays: '无法从该仓位取出保证金：保证金会随仓位平掉而返还。',
  },
  send: {
    reduceOnly: '以「只减仓」发送：该账户在 {dex} 只能减仓，订单不会超出现有仓位开仓。',
    rest: '以「只减仓」发送：订单平掉现有仓位，超出仓位的部分不会开仓。',
    unread: '以「只减仓」发送：未能读取仓位，订单只会平掉现有仓位。',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: '该账户在 {dex} 只能减仓，因此开仓 {coin} 的订单未发送，其余操作已发送。',
    notApproved: '{dex} 未批准该账户，因此开仓 {coin} 的订单未发送，其余操作已发送。',
    removed: '{dex} 已撤销该账户的批准，因此开仓 {coin} 的订单未发送，其余操作已发送。',
    cross: 'Hyperliquid 在该市场仅接受逐仓保证金，因此开仓 {coin} 的订单未发送，其余操作已发送。',
    other: 'Hyperliquid 自身的规则在此不接受该订单，因此开仓 {coin} 的订单未发送，其余操作已发送。',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: '保证金',
    cross: '所有市场均可全仓',
    isolated: '仅逐仓',
    mixed: '{n} 个市场中有 {cross} 个可全仓',
    rest: '其余仅逐仓',
    about: '在 HIP-3 交易平台上，部署者按市场逐个开放全仓保证金。',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: '停在价格限制处',
    heldNote: '超出限制时其订单不会成交；价格回来后继续执行。',
    waiting: '等待触发',
  },
} satisfies Messages['venueRules'];

export default venueRules;
