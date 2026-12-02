/** Words of the day's band on the Predictions storefront: the biggest win and loss of the last 24 hours. */
const predictDay = {
  label: "過去24時間",
  region: "過去24時間の最大の勝ちと、同じマーケットでの最大の負け",
  win: "最大の勝ち",
  loss: "反対側",
  wallet: "ウォレット {who}",
  info: "データの出どころ",
  infoBody: "Polymarketの公開データです。勝ち：過去24時間に決済された最大の結果。反対側：それらの勝ちが決済されたマーケットでの最大の負け。どちらも1つのウォレットのそのマーケットでの全体の結果で、両サイドを合算しています（投入額と戻った額）。Hyperliquidのイベントマーケットは、決済済みマーケットの保有者をまだ公開していません。他人の結果は次の結果について何も示しません。",
  share: "Xで共有",
  shareText: "過去24時間のPolymarketでの最大の勝ち：{side}に{usd} — {market}",
};

export default predictDay;
