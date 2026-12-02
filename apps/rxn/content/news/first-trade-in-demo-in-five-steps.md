---
{
  "slug": "first-trade-in-demo-in-five-steps",
  "title": "How to make your first trade in Demo in five steps, with a stop and a plan",
  "description": "Five steps in Demo with play money on live prices: a first trade, a stop, a way out, a plan in three lines and a bot. No wallet, no sign-up.",
  "rubric": "guides",
  "category": "learn",
  "flag": "path",
  "level": "demo",
  "device": "both",
  "status": "published",
  "published": "2026-11-16T07:04:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-16T07:03:00Z"
  },
  "image": null,
  "art": {
    "id": "demo-path",
    "alt": "The RXN terminal in Demo with the five-step path card above the ticket and its two lines lit."
  },
  "lead": null,
  "market": "BTC",
  "facts": [
    { "text": "$10,000", "value": 10000, "what": "the play money a Demo account starts with (lib/practice/rules.ts PRACTICE_START)" },
    { "text": "1", "value": 1, "what": "the first of the trend's frames, in hours (engine/trend.ts TREND_FRAMES)" },
    { "text": "4", "value": 4, "what": "the second of the trend's frames, in hours (engine/trend.ts TREND_FRAMES)" }
  ],
  "sources": [
    { "name": "RXN docs: five steps in Demo", "url": "https://rxn.gg/docs/start#path" },
    { "name": "RXN docs: trading", "url": "https://rxn.gg/docs/trading" },
    { "name": "Hyperliquid docs: funding", "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/trading/funding" }
  ],
  "corrections": []
}
---
In this lesson you walk RXN's Demo path: five short steps from two buttons to a plan a bot can keep, with $10,000 of play money on Hyperliquid's live prices.

No wallet and no sign-up. Each step is one action and one line of why, and it lights the part of the terminal it is about.

```step demo-path-trade demo-path-phone
Open Demo, pick an amount and press Long or Short. | The path's first step above the ticket, with Long and Short marked (1) and the two lines under them lit.
```

```step demo-path-stop
Set a stop on your position. | The stop step, with the position's stop typed in and Set marked (2).
```

```step demo-path-exit
Close half of the position, then the rest. | The exit step above the ticket, and Close and Close half on the position, marked (3).
```

```step demo-path-plan
Write your plan: why you enter, where you are wrong and, if you want, where you take. | The plan's prices, the line under them and Keep the plan, marked (4).
```

```step demo-path-bot
Hand the plan to a bot from one sentence, or start a grid. | The bot step with Bot from one sentence, marked (5).
```

```details What each step shows you
- **Your first trade**: before you press, the two lines under the buttons say the most this position can lose and what you pay to open it: Hyperliquid's fee, RXN's and what the order book adds for your size.
- **Your stop**: the step says the price your position closes at. Wherever a position can be liquidated, Guard already stands before liquidation; your own stop is the plan.
- **Getting out**: closing half fixes part of the result, and the rest stays open. The same step shows funding on your position in dollars.
- **Your plan**: first why you enter, with three lights beside it: the trend over 1 hour, 4 hours and a day, what the price did and not a forecast. Then the prices, and under them what the stop costs if it is hit, fees included. With no stop yet, where you are wrong starts at Guard's price, just before liquidation, and the line under it says Guard closes at the market there and a jump can fill past. A stop beyond Guard's price is not kept. Keep the plan puts the stop on your position, and the take only if you gave one.
- **A bot**: a bot from one sentence takes your plan's stop, and its take if it has one; a grid starts in the ticket, or in Bots on a phone. Bots in Demo run while RXN is open.
- **Moving around**: Skip leaves a step for later, the row of five brings any step back, and the cross closes the path for good. On a phone the path is a sheet under the chart, so the chart and Long and Short stay in sight.
```

```wrong What can go wrong
There is no path above the ticket | It stands in Demo on a device where no wallet has been connected. Closed with the cross, it stays closed.
Keep the plan stays off, with a line about Guard | Your stop is beyond Guard's price, so Guard would close the position first. Put your stop closer to the price.
The stop filled at a worse price than you set | A stop becomes a market order at your price, and in a fast market the price can jump past it.
```

Everything in the path is play money: no order ever reaches Hyperliquid.

Perps with leverage can lose your margin fast. The path is there so that the first time you take that risk with real money, you already have a stop, a way out and a plan. When all five are done, it offers a wallet; your Demo account stays as it is.

## Where the numbers come from

[RXN docs: five steps in Demo](https://rxn.gg/docs/start#path), [RXN docs: trading](https://rxn.gg/docs/trading) and [Hyperliquid docs: funding](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/funding). This lesson explains how RXN works; it is not advice to trade.
