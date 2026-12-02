---
{
  "slug": "hip3-weekend-volume-sep-oct-2026",
  "title": "HIP-3 traded about $8.9B on weekends from Sep 7 to Oct 31",
  "description": "Saturdays and Sundays on Hyperliquid’s HIP-3 markets averaged about $590M a day, against about $2.9B on a weekday. Estimated from public daily candles.",
  "rubric": "rxn-data",
  "category": "stocks-indices",
  "status": "published",
  "published": "2026-11-04T12:15:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-04T12:10:00Z"
  },
  "image": null,
  "lead": {
    "value": "$8.9B",
    "label": "on weekends, Sep 7 – Oct 31"
  },
  "market": null,
  "facts": [
    {
      "text": "$8.9B",
      "value": 8891623449,
      "what": "HIP-3 volume on Saturdays and Sundays, Sep 7 – Oct 31, 2026, UTC days; estimate from Hyperliquid’s public daily candles, read Nov 2, 2026"
    },
    {
      "text": "$590M",
      "value": 592774897,
      "what": "average HIP-3 volume on a Saturday or Sunday in the same window"
    },
    {
      "text": "$2.9B",
      "value": 2946023780,
      "what": "average HIP-3 volume on a weekday (Monday to Friday) in the same window"
    },
    {
      "text": "15",
      "value": 15,
      "what": "Saturdays and Sundays from Sep 7 to Oct 31, 2026"
    },
    {
      "text": "166",
      "value": 166,
      "what": "HIP-3 markets listed and trading when the candles were read, Nov 2, 2026"
    }
  ],
  "sources": [
    {
      "name": "Hyperliquid API: info endpoint, daily candles",
      "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint"
    },
    {
      "name": "Hyperliquid docs: HIP-3, builder-deployed perpetuals",
      "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/hyperliquid-improvement-proposals-hips/hip-3-builder-deployed-perpetuals"
    }
  ],
  "corrections": []
}
---
From Sep 7 to Oct 31, 2026, HIP-3 markets on Hyperliquid traded about $8.9B on Saturdays and Sundays. Across 15 weekend days, that is about $590M a day. An average weekday in the same weeks traded about $2.9B, so a weekend day carried about a fifth of a weekday’s volume.

```figures
$8.9B | on weekends, Sep 7 – Oct 31
$590M | an average weekend day
$2.9B | an average weekday
```

## Trading while the exchanges are shut

HIP-3 lets builders deploy their own perpetual markets on Hyperliquid, including stocks, indices and commodities. These markets trade around the clock, also when the exchanges that list the underlying assets are closed.

Weekend prices come from the order book until the open. They can move away from where the underlying opens on Monday.

## Method

- **Source.** Hyperliquid’s public API: the daily candles of each HIP-3 market.
- **Markets.** 166 HIP-3 markets: those listed and trading when the candles were read, on Nov 2, 2026.
- **Days.** UTC. Saturday and Sunday each run from 00:00 to 24:00 UTC.
- **Volume.** Notional, in dollars, estimated from the candles. It is our estimate, not an official figure.
- **Rounding.** Two significant figures.

```details What the numbers don’t say
UTC days don’t match exchange hours. The big stock exchanges close on Friday evening UTC and open on Monday afternoon UTC, so some of the closed hours fall on weekdays here.

The estimate counts the HIP-3 markets listed and trading when the candles were read, whatever their asset. A market delisted before then, or idle on that day, is not in it, so the totals may be a little low.

Volume is not open interest, and it says nothing about where prices go next.
```
