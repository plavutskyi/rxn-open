---
{
  "slug": "how-to-check-your-account-risk-and-run-a-stress-test",
  "title": "How to check your whole account's risk on RXN and run a stress test",
  "description": "One card on Portfolio counts every venue you trade on: how far prices can move before the first liquidation, what you hold by class, and a stress test.",
  "rubric": "guides",
  "category": "learn",
  "flag": "risk",
  "level": "plan",
  "device": "both",
  "status": "published",
  "published": "2026-11-16T06:58:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-16T06:57:00Z"
  },
  "image": null,
  "art": {
    "id": "risk",
    "alt": "The RXN Risk card at an angle in the night sky: the room to the first liquidation, the stress test and exposure by class."
  },
  "lead": null,
  "market": null,
  "facts": [
    { "text": "20%", "value": 0.2, "what": "the move within which a liquidation makes the chip say Watch, and the stress test's largest step (engine/risk.ts RISK_WATCH, STRESS_STEPS)" },
    { "text": "5%", "value": 0.05, "what": "the move within which the chip says Near liquidation, and the stress test's smallest step (engine/risk.ts RISK_ALARM, STRESS_STEPS)" },
    { "text": "10%", "value": 0.1, "what": "the stress test's middle step (engine/risk.ts STRESS_STEPS)" },
    { "text": "24", "value": 24, "what": "hours of this hour's funding rate in «Funding a day» (rxn.gg/docs/portfolio#risk)" },
    { "text": "95%", "value": 0.95, "what": "the margin ratio past which Hyperliquid liquidates a portfolio-margin account part by part (engine/risk.ts, lib/docs/facts.ts pmLiquidation)" }
  ],
  "sources": [
    { "name": "RXN docs: risk across the account", "url": "https://rxn.gg/docs/portfolio#risk" },
    { "name": "Hyperliquid docs: liquidations", "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations" }
  ],
  "corrections": []
}
---
In this lesson you read the risk of your whole account on one screen: how far prices can move before anything is liquidated, what you hold by class, and what a move of every price, or of one class, would do.

It counts your positions on Hyperliquid and on every HIP-3 venue, so it needs a connected wallet with open positions.

```step risk-mark
Open your account at the top of the terminal and press the risk line under its value. | The account menu with the risk chip, its number and the way to Portfolio, marked (1).
```

```step risk-room
Read the first number: how far prices can move before the first liquidation. | The top of the Risk card: the room to the first liquidation and what moves to get there, marked (2).
```

```step risk-stress
Pick what moves and by how much in the stress test. | The stress test with a class and a move picked, and what it changes, marked (3).
```

```step risk-positions
Find the position closest to liquidation in By position. | By position, with the position closest to liquidation marked (4).
```

```details What the chip says, and how it is counted
- **Clear**: no liquidation within a move of 20%. **Watch**: a liquidation within 20%. **Near liquidation**: within 5%.
- **The first number** is the smallest move that liquidates anything: one market alone, a class together, or every price together. The line under it says which.
- **The stress test** moves every price, or one class, 5%, 10% or 20% down or up: the change, the account after and what is liquidated, at those prices and before any liquidation.
- **Cross positions** share their venue's balance (on a unified account, their token's) and are liquidated together; an isolated position stands on its own margin.
- **Funding a day** is this hour's rate for 24 hours, in dollars.
- **Portfolio margin** has no liquidation price: the number is a dash, and the line names the 95% margin ratio past which Hyperliquid liquidates the account part by part.
- **Incomplete**: a venue or a market's terms did not load. What was not read is never counted as clear.
```

```wrong What can go wrong
The chip says Incomplete | A venue or a market's terms did not load. Open Portfolio again in a minute: nothing unread is counted as clear.
The card says No open positions on any venue | The wallet connected has no positions. Check that it is the wallet you trade with.
The number is a dash and the chip says By margin ratio | Your account is on portfolio margin, which has no liquidation price: read the margin ratio in the line under it.
```

The card says facts at the moved prices, not what to do. A liquidation can cost all the margin behind a position, and prices can move past any number on this card.

## Where the numbers come from

[RXN docs: risk across the account](https://rxn.gg/docs/portfolio#risk) and [Hyperliquid docs: liquidations](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations). This lesson explains how RXN works; it is not advice to trade.
