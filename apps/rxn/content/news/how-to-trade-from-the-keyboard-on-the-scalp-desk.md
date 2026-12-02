---
{
  "slug": "how-to-trade-from-the-keyboard-on-the-scalp-desk",
  "title": "How to trade from the keyboard on RXN's Scalp desk",
  "description": "Open the Scalp layout, set the amount a key sends, turn one-click and the keys on, and change any key. Five steps on real screens.",
  "rubric": "guides",
  "category": "learn",
  "flag": "trading",
  "level": "plan",
  "device": "desktop",
  "status": "published",
  "published": "2026-11-17T11:35:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-17T11:29:00Z"
  },
  "image": null,
  "art": {
    "id": "scalp-keys",
    "alt": "RXN's Scalp desk at an angle in the night sky: the scalper's book, the tape and the chart beside the ticket."
  },
  "lead": null,
  "market": "BTC",
  "facts": [
    { "text": "1", "value": 1, "what": "second: a book older than this refuses a market order from a key on the Scalp desk (rxn.gg/docs/tools#scalp; lib/editor/built.ts LESSON_FIGURES.scalpBookSeconds)" },
    { "text": "30", "value": 30, "what": "orders a minute at most under Scalp Guard (rxn.gg/docs/tools#scalp; LESSON_FIGURES.scalpOrdersPerMinute)" },
    { "text": "5", "value": 5, "what": "minutes of Scalp Guard's pause (LESSON_FIGURES.scalpPauseMinutes)" },
    { "text": "3", "value": 3, "what": "losses in a row that bring the pause (LESSON_FIGURES.scalpLossesInARow)" },
    { "text": "0.1%", "value": 0.001, "what": "the widest spread Scalp Guard lets an order into (LESSON_FIGURES.scalpSpread)" }
  ],
  "sources": [
    { "name": "RXN docs: hotkeys and the scalping desk", "url": "https://rxn.gg/docs/tools#scalp" },
    { "name": "RXN docs: confirmations and switches", "url": "https://rxn.gg/docs/trading#confirm" }
  ],
  "corrections": []
}
---
In this lesson you set up the Scalp desk and trade from the keyboard: a key acts on the market on screen and sends at once.

Speed raises the cost of a mistake. Keys stay off until you turn them on, and they send nothing without one-click.

```step keys-view
Open the layout menu at the top right and pick Scalp. | The layout menu with the Scalp view, marked (1).
```

The scalper's book takes the order book's place: the trades at each price, how far the book is visible, and the tape of large trades under it.

```step keys-amount
Press Pro on the ticket and type the amount a key will send. | The Pro ticket with the amount in USDC, marked (2).
```

```step keys-oneclick
Tick One-click trading under the ticket. | One-click trading under the ticket's button, marked (3).
```

```step keys-on
Press the question mark key and tick Keys on. | The list of keys with Keys on, marked (4).
```

```step keys-change
Click a key in the list, then press the key you want instead. | A key of the list waiting for its new key, marked (5).
```

Delete clears a key. Under On the Scalp desk, the list shows the desk's own keys.

```details What each key does, and the brakes
- **B and S** start a chase buy or sell with the ticket's amount, and **C** stops it. A chase from a key takes the amount in USDC or coins, never Risk.
- **F, R, E and H** flatten, flip, move the stop to breakeven and close half of the position on screen. **X** cancels the market's orders.
- **On the Scalp desk**, Shift B and Shift S send a market order, refused if the book is older than 1 second. Shift C closes the position and Shift X cancels all orders.
- **One-click** sends from the chart, the book or a key at once, with no second press. It is off again when you reload.
- **Scalp Guard** slows you down when it matters: at most 30 orders a minute, a pause of 5 minutes after 3 losses in a row, and no order into a spread over 0.1%.
- **Your keys** and Keys on are kept on this device. A key never acts while you type in a field or while a window is open.
```

```wrong What can go wrong
A key shows a line instead of trading | One-click is off: tick One-click trading under the ticket. A key never sends without it.
A chase from a key asks for the amount in USDC or coins | The ticket is sized by Risk: press Margin or Size and type the amount.
A key says there is no position | R, E and H act on the position of the market on screen: open the market you hold first.
```

## Where the numbers come from

[RXN docs: hotkeys and the scalping desk](https://rxn.gg/docs/tools#scalp) and [RXN docs: confirmations and switches](https://rxn.gg/docs/trading#confirm). This lesson explains how RXN works; it is not advice to trade.
