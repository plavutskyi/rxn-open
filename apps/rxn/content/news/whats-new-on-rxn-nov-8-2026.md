---
{
  "slug": "whats-new-on-rxn-nov-8-2026",
  "title": "What’s new on RXN: several markets on Scalp, the best venue and a public API",
  "description": "Four markets side by side, the cheapest venue for your size, three ways to fill an order, a plan-beside-fact journal and a read-only API. All live on rxn.gg.",
  "rubric": "guides",
  "category": "rxn-updates",
  "status": "published",
  "published": "2026-11-08T10:30:00Z",
  "updated": "2026-11-08T11:59:00Z",
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-08T09:30:00Z"
  },
  "image": null,
  "art": {
    "id": "whats-new-1108",
    "alt": "The RXN Scalp desk with four pinned markets, standing above the night side of the Earth."
  },
  "lead": null,
  "market": null,
  "facts": [
    { "text": "4", "value": 4, "what": "the most markets pinned on the Scalp desk (components/scalp/pinned.ts MAX_PINNED, rxn.gg/docs/tools#multi)" },
    { "text": "3", "value": 3, "what": "the ways to fill one order on the Market tab: Passive, Balanced, Urgent (rxn.gg/docs/trading#smart)" },
    { "text": "60", "value": 60, "what": "requests a minute per address on rxn.gg/v1 (lib/v1/limits.ts V1_LIMITS.perMinute)" },
    { "text": "2%", "value": 0.02, "what": "how far from the mid a market order fills (lib/docs.ts TICKET.marketSlippage), the depth the venues show, and the gap past which a venue is another contract (VENUE.apart)" },
    { "text": "1%", "value": 0.01, "what": "how far a Balanced order follows the best price (lib/docs.ts SMART.chaseCap)" },
    { "text": "30", "value": 30, "what": "seconds before a Balanced order takes what is left (SMART.takeAfterS), and the days of the fee meter" },
    { "text": "1", "value": 1, "what": "the simple ticket's leverage (engine/simple.ts SIMPLE.leverage)" },
    { "text": "7", "value": 7, "what": "the days of the fee meter's second half (i18n/messages/en/meter.ts week)" },
    { "text": "2", "value": 2, "what": "the cents within the best price the radar counts money at (rxn.gg/docs/predictions#radar)" },
    { "text": "5", "value": 5, "what": "webhook subscriptions per address (lib/v1/limits.ts WEBHOOK_LIMITS.perCaller)" }
  ],
  "sources": [
    { "name": "RXN docs: the product map", "url": "https://rxn.gg/docs/map" },
    { "name": "RXN docs: trading, the simple ticket and the smart order", "url": "https://rxn.gg/docs/trading" },
    { "name": "RXN docs: markets, the best venue", "url": "https://rxn.gg/docs/markets#venue" },
    { "name": "RXN docs: tools, several markets", "url": "https://rxn.gg/docs/tools#multi" },
    { "name": "RXN docs: portfolio, the fee meter and the algorithm journal", "url": "https://rxn.gg/docs/portfolio" },
    { "name": "RXN docs: predictions, the odds radar", "url": "https://rxn.gg/docs/predictions#radar" },
    { "name": "RXN docs: for developers, REST API and webhooks", "url": "https://rxn.gg/docs/developers" },
    { "name": "RXN public API: OpenAPI description", "url": "https://rxn.gg/v1/openapi.json" }
  ],
  "corrections": []
}
---
Eight things changed on rxn.gg on Nov 7 and Nov 8, 2026, and all of them work now. Scalpers get several markets on one desk. Anyone trading a stock sees which venue is cheapest to enter for their size, and a market order gets three ways to fill, each with its price. Developers get a public API.

You can try most of it in Practice, with no wallet, in a few minutes.

```figures
4 | markets side by side on the Scalp desk
3 | ways to fill one order, each with its full price
60 | API requests a minute, with no key
```

| What is new | Where to find it |
| --- | --- |
| Several markets | Trade, the Scalp layout, Pin on a market |
| Best venue | The ticket’s Market tab, on a market listed by several venues |
| Smart order | The ticket’s Market tab, under How it fills |
| The simple ticket | The ticket, Simple |
| Algorithm journal | Portfolio, Journal, Algorithms |
| Fee meter | Portfolio, under your account value |
| Odds radar | Predictions, Radar |
| Public API and webhooks | `rxn.gg/v1`, described in [the developers’ docs](/docs/developers) |

## Several markets on the Scalp desk

Pin a market on the Scalp desk and it stays there, up to four at once. Each pinned market has its own book at Hyperliquid’s tick, the trades at each price and its own tape, so you can watch BTC, ETH, SOL and HYPE side by side.

```shot whats-new-multi
The Scalp desk in Practice with four pinned markets, numbered | Four pinned markets with their books and trades (1), the one on the chart (2), and the chart with its price ladder (3).
```

One market is On chart: the chart, its price ladder, the ticket and the hotkeys trade it. Click another market’s name, book or trades to bring it onto the chart. For a second after a switch, the keys that open, close or cancel everything wait, so a fast hand does not trade the wrong market.

## The best venue for your size

The same stock can trade on several Hyperliquid venues. NVDA, for one, is listed by trade[XYZ] and by EntropyIO. On such a market the ticket’s Market tab adds one line under the amount: where entering your size at the market costs the least.

```shot whats-new-venue
The ticket on NVDA with the venue line and the comparison open, numbered | The verdict for your size (1), each venue’s full price with its fees, spread, funding and depth (2), and Switch (3).
```

The line reads “Cheapest entry here for this size”, or names the cheaper venue, by how much and why: a better price, a deeper book, lower fees or growth mode. Compare opens every venue for the same dollars, with this hour’s funding and the depth within 2% of the mid.

RXN never moves your order. Switch changes the market, and you review the order as usual. A price more than 2% away is another contract, and a venue that holds margin in another token would leave yours idle, so neither is called cheaper.

## Three ways to fill one order

The Market tab now asks how an order should fill, and prices each way for your size on the book of the moment: the price it fills at, Hyperliquid’s fee, RXN’s fee and how likely it is to fill.

```shot whats-new-smart
The Market tab with the three ways to fill, numbered | Passive (1), Balanced (2) and Urgent (3), each with its full price in basis points and dollars.
```

- **Passive** rests one post-only order at the best price. It pays the maker fee and may never fill if the price moves away.
- **Balanced** follows the best price up to 1% away. After 30 seconds, what is left goes at the market, never past that price.
- **Urgent** is a market order now, within 2% of the mid.

Until you pick one, the ticket sends a market order, as it always has. Your pick stays on this device.

## A simple ticket for a first trade

A new device now opens on the simple ticket: one field for the amount and two buttons. On a stock they read Buy and Sell, on crypto Long and Short.

```shot whats-new-simple
The simple ticket on NVDA with the amount, the two buttons and the lines under them, numbered | The amount (1), the two buttons (2), and what you can lose, what you pay and whether the exchange is open (3).
```

It trades at a leverage of 1 on isolated margin, so a buy can lose at most what you put in, and a sell stands under Guard. The lines under the buttons say what you can lose, what you pay to open, and whether the stock’s home exchange is closed. Pro opens the full ticket in one tap, with the same numbers, and the ticket remembers your choice.

## Plan beside fact: the algorithm journal

Each run of Chase, Scale or TWAP now has a page of its own, and so does each run of a grid or a bot in Practice. It keeps the plan the ticket counted at the start, the size, the worst price and the mid, and sets beside it what the orders really filled: the average price, the maker and taker shares and both fees, to the cent.

```shot whats-new-journal
A finished paper Chase in Practice with its plan beside its fact, numbered | The run (1), the way to its page in the Journal (2), and its plan beside its fact (3).
```

The fills are checked against the ones Hyperliquid marks with the algorithm’s tag, and the page says if they differ. A chase that stopped because the page closed shows as interrupted, never as done. Every other order gets a receipt in the same spirit: what the ticket promised beside what filled.

Find the runs under Portfolio, Journal, Algorithms. In Practice, Chase and TWAP run on paper money with the same journal. Runs stay in your browser, and each can be saved as CSV.

## Your fees at a glance

Portfolio now shows the last 30 days in four figures: volume, fees, funding and the net result. Beside them are the last 7 days: trades a day, the maker and taker split, and how often Guard fired.

```shot whats-new-fees
The fee meter on Portfolio with its two halves numbered | The last 30 days (1) and the last 7 days (2).
```

The figures come from your Hyperliquid fills and funding, every fee counted, Hyperliquid’s and RXN’s. Each is rounded to the less flattering side, and there is no score and no advice.

## The odds radar in Predictions

The same event can trade on two venues at different odds. The Radar board in Predictions looks for such pairs and shows how far apart the two chances are, the money within 2¢ of each side’s best price, and what is left after both venues’ fees.

```shot whats-new-radar
The Radar board in Predictions on rxn.gg, numbered | Pairs of venues at different odds (1), none under the same rules today, and Hyperliquid’s price events against their perps (2).
```

It pairs two markets only when the question, the outcome, the time, the source and the rules are all known and the same. Few venues state all of that today, so this list is often empty, and look-alikes are listed apart with the reason.

The second board sets each Hyperliquid price event against the chance its perp’s price and volatility imply: a model, not a forecast. The radar only reads; it never trades.

## A public API and webhooks

`rxn.gg/v1` is a free, read-only API with the same reads and answers as RXN’s MCP server: markets, books, trades, candles, funding, the screener, the event calendar and a position size for the loss you accept. It is described in OpenAPI at `rxn.gg/v1/openapi.json`, takes 60 requests a minute per address and needs no key.

```shot whats-new-api
The developers’ chapter of the docs with the REST API numbered | The API and its state (1), and its routes (2).
```

Webhooks send three market events to your server: `listing`, `price` and `funding-record`. Each delivery is signed with HMAC-SHA256 in the `RXN-Webhook-Signature` header, so you can check it came from RXN. A `listing` or a `price` arrives within about three minutes of the market, and a `funding-record` within the hour, which suits alerts and not trading by the second. An address can hold 5 subscriptions.

No route signs, sends an order, takes a key or reads an account. Every route and limit is in [the developers’ docs](/docs/developers).

## Also new

- **A price ladder on Scalp.** Every price at Hyperliquid’s tick beside the chart; a click on a row drafts a limit of the ticket’s size.
- **Playbooks before earnings and weekends.** A card on your stock position says what can happen and what it would cost.
- **Market cap beside the price** in the market list, for crypto and stocks, with a sort that says which way it runs.

Being built, on [the roadmap](/roadmap): an autopilot that runs on your own computer, an arena for agents, and alerts that reach your phone with RXN closed.

## Questions traders ask

### Do I need a wallet to try these?

No. Several markets, the simple ticket and a paper Chase work in Practice. The three ways to fill and the best venue show on a live market’s ticket before you connect anything. The radar and the API only read.

### Does RXN move my order to the cheaper venue?

No. The line only compares. Switch changes the market in the ticket, and nothing is sent until you review the order and press the button.

### Is the API free, and does it need a key?

It is free and needs no key, with 60 requests a minute per address. It never trades and never reads an account.

### Where are my algorithm runs kept?

In your browser only. Nothing is sent to a server, and you can save any run as CSV.

## Where the numbers come from

Every figure here is from [RXN’s docs](/docs) and [the product map](/docs/map) on Nov 8, 2026. The frames were taken on a build of rxn.gg with its switches, on recorded Hyperliquid data and a made-up account; the paper Chase ran on Hyperliquid’s live prices, and the radar is rxn.gg itself. Prices and amounts in them are an illustration.

This article explains how RXN works; it is not advice to trade.
