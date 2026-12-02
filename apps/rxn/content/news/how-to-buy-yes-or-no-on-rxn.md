---
{
  "slug": "how-to-buy-yes-or-no-on-rxn",
  "title": "How to buy Yes or No on a prediction market on RXN",
  "description": "Pick an event, choose Yes or No, type an amount and buy, on Hyperliquid’s own outcome markets in your own account. Five steps on real screens.",
  "rubric": "guides",
  "category": "learn",
  "flag": "predictions",
  "level": "first-trade",
  "device": "both",
  "status": "published",
  "published": "2026-11-16T07:00:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-16T06:59:00Z"
  },
  "image": null,
  "art": {
    "id": "predictions",
    "alt": "A plain coin spinning on its edge on dark slate, beside RXN’s prediction events."
  },
  "lead": null,
  "market": null,
  "facts": [
    { "text": "$1", "value": 1, "what": "what a share pays if its side wins (rxn.gg/docs/predictions)" },
    { "text": "0.02%", "value": 0.0002, "what": "RXN’s fee on a HIP-4 sale that may take; a buy pays none (lib/landing.ts FEE_TENTHS.standard)" },
    { "text": "$10", "value": 10, "what": "the least order on Hyperliquid (lib/docs.ts TICKET.minOrderUsd)" },
    { "text": "0.5%", "value": 0.005, "what": "RXN’s fee on an AGG buy (lib/docs.ts AGG.feeBips)" },
    { "text": "$25", "value": 25, "what": "the most one AGG order may spend, fees included (lib/docs.ts AGG.maxUsd)" }
  ],
  "sources": [
    { "name": "RXN docs: predictions", "url": "https://rxn.gg/docs/predictions" },
    { "name": "RXN docs: predictions fees", "url": "https://rxn.gg/docs/predictions#hip4" }
  ],
  "corrections": []
}
---
In this lesson you buy Yes or No on an outcome, such as a price by a date or a match, on Hyperliquid’s own prediction markets, in your own account.

A share pays $1 if its side wins and nothing if it loses, so what you can lose is what you paid.

```step predict-open predict-open-phone
Open Predictions at the top of RXN. | The top of RXN with Predictions, marked (1).
```

```step predict-event
Press Open on the event you want to trade. | The events, with Open on the top event marked (2).
```

The chance on a card is the market’s price, not a forecast: a share’s price, up to $1, reads as the market’s chance.

```step predict-side predict-side-phone
Choose Yes or No in the ticket. | The ticket with Yes and No, marked (3).
```

```step predict-amount predict-amount-phone
Type the amount and press the Buy button. | The ticket with the amount, the line and the Buy button, marked (4).
```

The line above the button says how many shares the amount buys and what they win if your side wins; a buy pays no fee.

```step predict-review
Check the shares and the price, then press Buy on the review screen. | The review with Buy, marked (5).
```

The shares sit in your Hyperliquid account: find them under Portfolio → Predictions, where each row opens its event on your side. Sell there with Sell all at the price of the moment, or wait: Hyperliquid settles the outcome in your account by itself. Shares worth less than $10 at the bid cannot be sold at once, since Hyperliquid’s least order is $10: hold them to the result, or sell with a limit at the price the ticket names.

On a phone, Predict is a tab at the foot of the screen. On an event, Yes and No stand at the foot too, and the ticket opens as a sheet with the same amount and button.

```details Fees, settlement and the numbers
- A winning share pays $1 and a losing one pays nothing. There is no leverage and no liquidation.
- A buy pays no fee: Hyperliquid pays RXN only on a sale, so RXN takes 0.02% on a sale that may take, and nothing on a post-only Limit. A sale, and a winning settlement, pay Hyperliquid’s spot fee.
- Shares are paid from your spot USDC. When it is short, the ticket offers to move USDC from perps to spot with one signature in your wallet; the money stays in your Hyperliquid account.
- Market buys at the book’s prices, no worse than the price the review shows. Limit rests your own price on the book.
- A thin book can move fast on news; RXN says Thin market when the spread is wide.
- A card that says it settles on Polymarket, Kalshi or another venue via AGG trades through AGG: you sign in with your wallet and fund your AGG account first. RXN takes 0.5% on an AGG buy, and one AGG order spends at most $25, fees included.
- Where prediction markets are restricted for you, you are responsible for following your local rules.
```

```wrong What can go wrong
The button says Move to spot instead of Buy | Shares are paid from spot USDC: press it, sign once in your wallet, then buy.
The ticket says the amount is below Hyperliquid’s minimum | Raise it a little past $10: whole shares must be worth at least $10 at the price the order names.
A side shows Thin instead of its price | Few orders stand on that side: open the Order book under the event, or use Limit with your own price.
```

## Where the numbers come from

[RXN docs: predictions](https://rxn.gg/docs/predictions) and [RXN docs: predictions fees](https://rxn.gg/docs/predictions#hip4). This lesson explains how RXN works; it is not advice to trade.
