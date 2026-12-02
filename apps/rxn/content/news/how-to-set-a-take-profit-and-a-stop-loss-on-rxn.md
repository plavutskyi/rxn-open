---
{
  "slug": "how-to-set-a-take-profit-and-a-stop-loss-on-rxn",
  "title": "How to set a take profit and a stop loss on RXN and size the trade by risk",
  "description": "Type what you can lose, set the take profit and the stop loss, and the ticket works out the size. Then set exits on a position you hold, whole or in parts.",
  "rubric": "guides",
  "category": "learn",
  "flag": "trading",
  "level": "first-trade",
  "device": "both",
  "status": "published",
  "published": "2026-11-17T11:32:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-17T11:29:00Z"
  },
  "image": null,
  "art": {
    "id": "stop-loss",
    "alt": "The RXN ticket at an angle in the night sky: a size by risk with its take profit and stop loss, and their lines on the chart."
  },
  "lead": null,
  "market": null,
  "facts": [
    { "text": "5", "value": 5, "what": "take-profits or stops at most on one position, in parts (lib/trading/algo/position.ts LADDER_MAX)" },
    { "text": "100%", "value": 1, "what": "of the position: what the shares of the parts add up to (rxn.gg/docs/tools#position)" },
    { "text": "0.02%", "value": 0.0002, "what": "RXN's fee on a take profit, a stop or a close (lib/landing.ts FEE_TENTHS.standard)" },
    { "text": "10%", "value": 0.1, "what": "of the margin: when fees both ways, the price impact and a day of funding would take more, the ticket refuses (lib/docs.ts TICKET.costShare)" }
  ],
  "sources": [
    { "name": "RXN docs: orders", "url": "https://rxn.gg/docs/trading#orders" },
    { "name": "RXN docs: position tools", "url": "https://rxn.gg/docs/tools#position" }
  ],
  "corrections": []
}
---
In this lesson you size a trade by the loss you accept at its stop and set its take profit and stop loss before it opens. Then you set exits on a position you already hold.

With Risk you say what you can lose, and the ticket works out the size from your stop loss.

```step exit-risk
Press Pro at the top of the ticket, then Risk, and type what you accept to lose. | The ticket with Pro and Risk picked and Can lose typed, marked (1).
```

```step exit-prices
Type your take profit in TP and your stop loss in SL. | TP and SL typed, each with how far it is from the price, marked (2).
```

Both prices go with the order, for the part it opens.

```step exit-line
Read the size and the loss at the stop above the button, then press it. | The line with the size and the loss at SL, and the button, marked (3).
```

```step exit-position
On a position you hold, press Add TP/SL in its row. | Positions with Add TP/SL on a BTC long, marked (4).
```

```step exit-parts
Pick Whole or In parts, type the prices and press Set. | The TP/SL window in parts: two take-profits of half each, marked (5).
```

On a phone, press Long or Short at the foot of the trade screen: the same ticket opens as a sheet, and each position's card has its own TP/SL.

```details How Risk sizes a trade, and the numbers
- **Risk** is what you lose if your stop loss fills at its price: the move to the stop and both fees. The ticket turns it into a size, and the line above the button says what you lose at the stop.
- **Margin** sizes by the USDC you put up, fees in; **Size** sizes in coins.
- **In parts** sets up to 5 take-profits or stops on one position, their shares adding up to 100%. Under More in the position's row, Breakeven moves the stop to your entry plus both fees.
- **Fees**: a take profit or a stop pays RXN's 0.02%, as a close does.
- **The cost check**: when fees both ways, the price impact and a day of funding would take more than 10% of the margin, the ticket refuses and asks for lower leverage.
- Behind your stop stands Guard, on by default wherever a position can be liquidated.
```

```wrong What can go wrong
The ticket says Set a stop-loss to size by risk | Type your stop loss in SL: Risk counts the size from it.
The ticket says fees and a day of funding would take too much of the margin | Lower the leverage: the same costs are then a smaller share of the margin.
The stop filled further away than its price | A stop fills at the next price there is: in a fast market, size smaller.
```

A stop does not promise its price: a gap past it can cost more than the Risk you set.

## Where the numbers come from

[RXN docs: orders](https://rxn.gg/docs/trading#orders) and [RXN docs: position tools](https://rxn.gg/docs/tools#position). This lesson explains how RXN works; it is not advice to trade.
