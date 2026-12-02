---
{
  "slug": "how-to-see-news-and-events-beside-the-chart",
  "title": "How to see a market's news and events beside the chart on RXN",
  "description": "One line above the chart says what is new on a market: an earnings report, an inflation or jobs release, a listing, unusual funding. Four steps on real screens.",
  "rubric": "guides",
  "category": "learn",
  "flag": "wire",
  "level": "look",
  "device": "both",
  "status": "published",
  "published": "2026-11-16T06:59:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-16T06:58:00Z"
  },
  "image": null,
  "art": {
    "id": "wire",
    "alt": "The RXN terminal at an angle in the night sky, with the line of news and events above the chart and its feed open."
  },
  "lead": null,
  "market": "xyz:NVDA",
  "facts": [
    { "text": "7", "value": 7, "what": "days a new market stays news, and how far ahead earnings come into the feed (lib/calendar/wire.ts WIRE.listingDays, pastHours, aheadHours.earnings)" },
    { "text": "3", "value": 3, "what": "days ahead a market holiday comes into the feed, and the longest the rest stays (lib/calendar/wire.ts WIRE.aheadHours.holiday, pastHours)" },
    { "text": "1", "value": 1, "what": "the shortest a past item stays in the feed: a macro date, a holiday or a move (lib/calendar/wire.ts WIRE.pastHours)" },
    { "text": "5%", "value": 0.05, "what": "a stock's or an index's move in a day that makes a line (lib/calendar/wire.ts WIRE.move.minChange)" },
    { "text": "$1M", "value": 1000000, "what": "what must trade in that day for the move to count (lib/calendar/wire.ts WIRE.move.minVolume)" },
    { "text": "2", "value": 2, "what": "minutes between the page's reads of the feed while it is open, and days ahead the other dates come in (WIRE_PAGE.everyMs, WIRE.aheadHours.macro)" },
    { "text": "8", "value": 8, "what": "markets «All my positions» reads at most (lib/wire/client.ts WIRE_PAGE.heldMost)" }
  ],
  "sources": [
    { "name": "RXN docs: news and events beside the chart", "url": "https://rxn.gg/docs/markets#wire" },
    { "name": "Nasdaq earnings calendar", "url": "https://www.nasdaq.com/market-activity/earnings" }
  ],
  "corrections": []
}
---
In this lesson you see what is new on a market without leaving the chart: what is due, what just happened, and where each fact comes from. It works in Live and in Demo, with a wallet or without one.

```step wire-line
Open a market in the terminal and read the line above the chart. | The terminal on NVIDIA with the line above the chart, marked (1).
```

```step wire-feed
Tap the line to open the feed. | The feed open under the line, with what is coming up, marked (2).
```

```step wire-scope
Switch the feed to All my positions to see every market you hold. | The feed with All my positions picked, marked (3).
```

```step wire-source
Switch to Detailed and tap a fact to see its source. | The detailed feed with a fact open to its source, marked (4).
```

```details Where the facts come from, and how often
- **From the calendar**: a company's earnings, inflation (CPI), jobs and Fed decisions, oil's EIA and OPEC+ dates and stock market holidays. Crypto has none, as on the calendar.
- **From Hyperliquid**: a market in its first 7 days, funding past the highest or below the lowest of the settled week, and a stock's or an index's move past 5% in a day on $1M traded.
- **From RXN**: an article of rxn.gg/news about the market, and an SEC filing RXN's editor read.
- **When**: earnings come into the feed 7 days ahead, holidays 3 and the other dates 2; a new market, a filing or an article stays 7 days, the rest 1 to 3. The line shows first what is due or happened within a day, and the page reads the feed again every 2 minutes while it is open.
- **All my positions**: up to 8 markets you hold, from your Demo account or your wallet's.
- **Plain or Detailed**: plain sentences, or the exact time and the type of each fact. The facts are the same.
- **On a phone**: the line stands between the market and the chart, and the feed opens as a sheet that rests on Long and Short.
```

```wrong What can go wrong
The line says News and events with a number | Nothing on the market is due or happened within a day. The number is how many facts the feed holds: tap the line for Coming up, Latest and All my positions.
A half-filled ring stands beside the line | A source did not answer this time; what the line shows was read. It tries again by itself.
News and events stands with a half-filled ring and no number | No source answered. Wait a minute: the chart and the ticket work as usual.
```

Every line is a fact with its time and its source, not advice and not a forecast. A report or a release can move a price fast, and perps with leverage can lose your margin.

## Where the numbers come from

[RXN docs: news and events beside the chart](https://rxn.gg/docs/markets#wire) and the [Nasdaq earnings calendar](https://www.nasdaq.com/market-activity/earnings). This lesson explains how RXN works; it is not advice to trade.
