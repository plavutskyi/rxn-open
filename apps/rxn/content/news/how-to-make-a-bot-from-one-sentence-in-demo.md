---
{
  "slug": "how-to-make-a-bot-from-one-sentence-in-demo",
  "title": "How to make a trading bot from one sentence and start it in Demo on RXN",
  "description": "Write what your bot should do in plain words, check what RXN understood and its test on the last 30 days, then start it on paper in Demo with no money.",
  "rubric": "guides",
  "category": "learn",
  "flag": "sentence",
  "level": "bots",
  "device": "both",
  "status": "published",
  "published": "2026-11-16T07:03:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-16T07:02:00Z"
  },
  "image": null,
  "art": {
    "id": "sentence",
    "alt": "The RXN autopilot at an angle in the night sky: one sentence, the bot RXN understood from it and its test on history."
  },
  "lead": { "value": "30", "label": "days of history each bot is tested on" },
  "market": null,
  "facts": [
    { "text": "30", "value": 30, "what": "days of history a bot made from a sentence is tested on (engine/sentence.ts SENTENCE.testDays)" },
    { "text": "$10", "value": 10, "what": "the least order on Hyperliquid, which the engine holds each order to (lib/docs.ts TICKET.minOrderUsd)" },
    { "text": "10", "value": 10, "what": "sentences a person may send in ten minutes (lib/sentence/serve.ts DRAFT_LIMITS.caller.tenMinutes)" },
    { "text": "40", "value": 40, "what": "sentences a person may send in a day (DRAFT_LIMITS.caller.day)" },
    { "text": "280", "value": 280, "what": "characters a sentence holds at most (engine/sentence.ts SENTENCE.maxChars)" }
  ],
  "sources": [
    { "name": "RXN docs: one sentence to a bot", "url": "https://rxn.gg/docs/automation#sentence" },
    { "name": "RXN docs: the autopilot", "url": "https://rxn.gg/docs/automation#autopilot" }
  ],
  "corrections": []
}
---
In this lesson you write one sentence, see the bot RXN makes of it with its test on history, and start it in Demo: on paper, at live prices, with no money.

A model only sorts your words, and RXN's engine checks every number.

```step sentence-open sentence-open-phone
Open Bots at the top and press Say what your bot should do. | Bots with Say what your bot should do, marked (1).
```

On a phone, Bots is a tab at the bottom.

```step sentence-write
Write what your bot should do and press Make the bot. | The field with a sentence and Make the bot, marked (2).
```

```step sentence-card
Read the card: what RXN understood, what the template set and the test. | The bot's card with its numbers and the test on history, marked (3).
```

The test is a simulation, not results. Change takes you back to your sentence.

```step sentence-demo
Press Start in Demo. | The card with Start in Demo, marked (4).
```

```step sentence-run sentence-run-phone
Watch your bot in Demo and press its Stop button to end it. | The bot running in Demo with its Stop button, marked (5).
```

The terminal opens in Demo with the bot in Algo, and Bots lists it under My bots. It runs while RXN is open.

```details What the model does, what RXN checks, and the limits
- **Three bots**: a DCA bot that buys on a schedule, a Trend bot, or a Grid. Write in any language of the site, with numbers in digits.
- **The model only sorts your words**: it picks one of the three templates and copies your numbers into it. It counts nothing, sees no account and sends nothing.
- **RXN's engine checks every number**: the market is one of Hyperliquid's own perps that bots trade, the leverage is within the bot's limit, each order is at least $10, and the worst case fits the loss limit. A bot it cannot make is refused in plain words.
- **What you did not say** is set by the template, and the card names each such value.
- **The test** is one line: the result after fees over the last 30 days and the deepest drop.
- **Real money** goes only through the autopilot: its steps and your signature. Without the autopilot, a sentence never leads to real money.
- **Limits**: 10 sentences in ten minutes and 40 a day, up to 280 characters each. A sentence is not kept after it is read.
```

```wrong What can go wrong
RXN can't make this bot | Read each line under it: it names the number to change, such as the leverage or an order under $10. Change your sentence and press Make the bot again.
It asks you a question back | Name the market, like BTC or ETH, and what the bot should do, then send it again.
Too many tries | Wait the minutes it names: one person may send 10 sentences in ten minutes and 40 a day.
```

## Where the numbers come from

[RXN docs: one sentence to a bot](https://rxn.gg/docs/automation#sentence) and [RXN docs: the autopilot](https://rxn.gg/docs/automation#autopilot). This lesson explains how RXN works; it is not advice to trade.
