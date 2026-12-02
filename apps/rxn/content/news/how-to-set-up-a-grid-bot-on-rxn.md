---
{
  "slug": "how-to-set-up-a-grid-bot-on-rxn",
  "title": "How to set up a grid bot on RXN",
  "description": "Set a range, the lines and the dollars per order, read what the grid can lose before it starts, then start it and stop it. Five steps on real screens.",
  "rubric": "guides",
  "category": "learn",
  "flag": "grid",
  "level": "bots",
  "device": "desktop",
  "status": "published",
  "published": "2026-11-17T11:30:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-17T11:29:00Z"
  },
  "image": null,
  "art": {
    "id": "grid",
    "alt": "The RXN grid panel at an angle in the night sky: the range, the lines, the dollars per order and the three numbers."
  },
  "lead": null,
  "market": null,
  "facts": [
    { "text": "3", "value": 3, "what": "the fewest lines a grid holds (lib/trading/algo/grid.ts GRID_LINES_MIN)" },
    { "text": "41", "value": 41, "what": "the most lines a grid holds (lib/trading/algo/grid.ts GRID_LINES_MAX)" },
    { "text": "11", "value": 11, "what": "the lines a new grid starts with (lib/trading/algo/grid.ts GRID_LINES_DEFAULT)" },
    { "text": "$10", "value": 10, "what": "Hyperliquid's least order, the one floor on a grid's dollars per order (lib/docs.ts TICKET.minOrderUsd)" },
    { "text": "2", "value": 2, "what": "the leverage a grid starts at (lib/trading/algo/grid.ts GRID_LEVERAGE_DEFAULT), and the live grids at once (lib/trading/algo/grid-store.ts MAX_GRIDS)" },
    { "text": "0.01%", "value": 0.0001, "what": "RXN's fee on a post-only fill of an algorithm, a grid's line (lib/landing.ts FEE_TENTHS.algo)" },
    { "text": "15", "value": 15, "what": "minutes the price stays past the range before the grid moves it (engine/grid-range.ts GRID_RANGE.pauseMs)" },
    { "text": "6", "value": 6, "what": "moves of the range in a day at most (engine/grid-range.ts GRID_RANGE.perDay)" }
  ],
  "sources": [
    { "name": "RXN docs: grid", "url": "https://rxn.gg/docs/tools#grid" },
    { "name": "RXN docs: grid follows the price", "url": "https://rxn.gg/docs/tools#grid-follow" }
  ],
  "corrections": []
}
---
In this lesson you set up a grid on a computer: a range, the lines and the dollars per order. Then you read what it can lose, start it and stop it.

A grid places real orders on your own Hyperliquid account and runs while RXN is open. The same panel runs in Demo on live prices without money: try it there first.

```step grid-open
Press Pro at the top of the ticket, then Algo and Grid. | The ticket with Pro, Algo and Grid picked, marked (1).
```

Long or Short above it sets the grid's side: a long grid buys at a line and sells one line up, a short grid sells at a line and buys one line down.

```step grid-form
Set the range, the lines and the dollars per order. | Lower and Upper, the ranges around the price, Lines and Per order, marked (2).
```

```step grid-numbers
Pick the leverage and read the three numbers under it. | Leverage and the three numbers: In orders, Per pair and Out of range, marked (3).
```

If a red line shows under them, your leverage puts a liquidation before the grid's stop, and the line says at what price. Lower the leverage until it goes.

```step grid-start
Press Start grid. | Start grid under the numbers, marked (4).
```

```step grid-stop
Press Stop grid on its panel when you want it to end. | A grid running, with Stop grid, marked (5).
```

Stop grid takes the grid's orders off. What it holds stays open, with its Guard if it can be liquidated: close it in Positions.

On a phone, a live grid does not start: the ticket says it starts on a computer, while a Demo grid starts from the Bots tab. A grid that runs shows there too, with its Stop grid.

```details How a grid trades, and the numbers
- **Lines**: from 3 to 41 between Lower and Upper, 11 to start. Equal $ or Equal % spacing is under Details.
- **Per order**: any amount from Hyperliquid's $10, one order of that size on each line.
- **Leverage**: any whole number up to the market's own maximum, isolated. It starts at 2.
- **In orders** is the largest position the grid can build. **Per pair** is what one closed pair makes after both fees. **Out of range** is the most it can lose if the price runs through the range: at its stop, or, liquidated first, the margin of the orders filled by then.
- **Fees**: every line is post-only, and each fill pays Hyperliquid's maker fee and RXN's 0.01%.
- **Past the range**: beyond the far end the grid waits 15 minutes, then lays the same range around the price. At the stop it closes the position first, then lays a new range only from what is left of the loss limit. At most 6 moves a day.
- **It stops itself** at its loss limit or at a floor of free margin, both under Details. At most 2 grids run at once.
```

```wrong What can go wrong
The button says Close BTC position or Cancel BTC orders | A grid starts on a market with no position and no orders of yours. Press it to clear the market, or pick another market.
It says each pair would pay more in fees than its step makes | The lines are too close: set fewer lines or a wider range.
A red line says Liquidated at a price, before the stop | Your leverage puts the liquidation before the grid's stop: lower it until the line goes.
```

The result counts closed pairs, the open position at mark price, funding and every fee. A trend through the range leaves the grid holding a position at a loss, and past results promise nothing.

## Where the numbers come from

[RXN docs: grid](https://rxn.gg/docs/tools#grid) and [RXN docs: grid follows the price](https://rxn.gg/docs/tools#grid-follow). This lesson explains how RXN works; it is not advice to trade.
