---
{
  "slug": "how-to-place-a-limit-and-a-stop-order-on-rxn",
  "title": "How to place a limit order and a stop order on RXN",
  "description": "Enter at your own price with a limit, catch a move at a trigger with a stop, and cancel either one under the chart. Four steps on real screens.",
  "rubric": "guides",
  "category": "learn",
  "flag": "trading",
  "level": "first-trade",
  "device": "both",
  "status": "published",
  "published": "2026-11-17T11:31:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-17T11:29:00Z"
  },
  "image": null,
  "art": {
    "id": "limit-order",
    "alt": "The RXN terminal at an angle in the night sky: a limit and a stop waiting on the chart and in the Orders tab."
  },
  "lead": null,
  "market": null,
  "facts": [
    { "text": "2%", "value": 0.02, "what": "of the middle price: the furthest a market order may fill; what cannot fill there is cancelled (lib/docs.ts TICKET.marketSlippage)" },
    { "text": "0.02%", "value": 0.0002, "what": "RXN's fee on an order that may take from the book (lib/landing.ts FEE_TENTHS.standard)" },
    { "text": "$10", "value": 10, "what": "Hyperliquid's least order (lib/docs.ts TICKET.minOrderUsd)" }
  ],
  "sources": [
    { "name": "RXN docs: orders", "url": "https://rxn.gg/docs/trading#orders" },
    { "name": "RXN docs: RXN's fee on trades", "url": "https://rxn.gg/docs/fees#rxn" }
  ],
  "corrections": []
}
---
In this lesson you place a limit order that waits at your price and a stop order that fires at a trigger. Then you find them under the chart and cancel one.

A market order fills now at the best prices in the book. A limit waits for your price, and a stop waits for the price to reach your trigger.

```step limit-price
Press Pro at the top of the ticket, then Limit, and type your price. | The ticket with Pro and Limit picked and the price typed, marked (1).
```

GTC under it keeps the order until it fills or you cancel it. Mid puts the middle of the book in the field.

```step limit-send
Type the amount and press the button at the foot of the ticket. | The amount, the line above the button and the button, marked (2).
```

Above the button the ticket shows the size, the liquidation price and the cost before you send.

```step limit-stop
Press Stop, type the trigger and pick At market or At limit. | Stop picked, the trigger typed and how it fills, marked (3).
```

Then type the amount and press the button, as for a limit. A stop to buy waits above the price, a stop to sell below it.

```step limit-orders
Open Orders under the chart and press × to cancel an order. | The Orders tab with a stop and a limit, the stop's × marked (4).
```

Each order that waits also stands on the chart as a line, with its own ×.

On a phone, press Long or Short at the foot of the trade screen: the same ticket opens as a sheet, with Limit and Stop beside Market.

```details What each order does, and the numbers
- **Market** fills now at the best prices in the book, within 2% of the middle price. What cannot fill there is cancelled.
- **Limit** waits at your price. **GTC** waits until it fills or you cancel it, **IOC** fills what it can now and cancels the rest, and **Post-only** only rests in the book and never takes.
- **Stop** becomes a market order when the mark price reaches your trigger, or a limit order at your price with **At limit**.
- **Reduce-only** can only make a position smaller, never open or flip it.
- **Fees**: RXN takes 0.02% on an order that may take from the book, a GTC limit too. A post-only order you place pays RXN no fee.
- Hyperliquid takes no order under $10.
```

```wrong What can go wrong
The ticket says Post-only at this price would fill now | Move the price away from the book: under the best ask to buy, over the best bid to sell.
The ticket says the trigger is on the wrong side of the price | A stop to buy waits above the price, a stop to sell below it.
A stop filled at a worse price than its trigger | At market it fills at the next price there is, and in a fast market that can be far. At limit caps the price, but the order may not fill.
```

A stop does not promise its price, and a limit does not promise to fill.

## Where the numbers come from

[RXN docs: orders](https://rxn.gg/docs/trading#orders) and [RXN docs: RXN's fee on trades](https://rxn.gg/docs/fees#rxn). This lesson explains how RXN works; it is not advice to trade.
