/**
 * Words of the day's band on the Predictions storefront: the biggest win of the last 24 hours and the biggest
 * loss in the same markets, from the venues' public data. English, the source. `{who}` a wallet shortened, `{usd}`
 * dollars as the band writes them, `{side}` a side's name, `{market}` a market's title.
 */
const predictDay = {
  label: "Last 24h",
  region: "Biggest win of the last 24 hours and the biggest loss in the same markets",
  win: "Biggest win",
  loss: "Other side",
  wallet: "Wallet {who}",
  info: "Where this comes from",
  infoBody: "Polymarket’s public data. The win: the biggest result settled in the last 24 hours. The other side: the biggest loss in the markets those wins settled in. Each is one wallet’s whole result in its market, both sides counted — what went in and what came back. Hyperliquid’s outcome markets publish no holders of a settled market yet. Someone else’s result says nothing about the next.",
  share: "Share on X",
  shareText: "Biggest win on Polymarket in the last 24h: {usd} on {side} — {market}",
};

export default predictDay;
