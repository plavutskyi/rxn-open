/** Words of the day's band on the Predictions storefront: the biggest win and loss of the last 24 hours. */
const predictDay = {
  label: "过去24小时",
  region: "过去24小时最大的盈利，以及同一批市场中最大的亏损",
  win: "最大盈利",
  loss: "另一边",
  wallet: "钱包 {who}",
  info: "数据来源",
  infoBody: "Polymarket 的公开数据。盈利：过去24小时内结算的最大结果。另一边：这些盈利所在市场中最大的亏损。两者都是一个钱包在该市场的全部结果，两边合计（投入多少、拿回多少）。Hyperliquid 的事件市场尚未公开已结算市场的持有人。别人的结果不能说明下一次的结果。",
  share: "分享到 X",
  shareText: "Polymarket 过去24小时最大盈利：{side} 上 {usd} — {market}",
};

export default predictDay;
