---
{
  "slug": "hip3-markets-24h-nov-3-2026",
  "title": "HIP-3 markets traded about $4.5B in a day, and oil led",
  "description": "In the 24 hours to 15:35 UTC on Nov 3, Hyperliquid’s 167 HIP-3 markets traded about $4.5B, 43% of all perp volume there. Crude oil led.",
  "rubric": "hip3-week",
  "category": "news",
  "status": "published",
  "published": "2026-11-04T12:14:00Z",
  "updated": null,
  "author": "rxn-data-desk",
  "approved": {
    "by": "RXN",
    "at": "2026-11-04T12:10:00Z"
  },
  "image": null,
  "lead": {
    "value": "$4.5B",
    "label": "HIP-3 volume in 24 hours"
  },
  "market": "xyz:CL",
  "facts": [
    {
      "text": "$4.5B",
      "value": 4477931254,
      "what": "notional volume of all HIP-3 markets over the 24 hours to Nov 3, 2026, 15:35 UTC; Hyperliquid info API, metaAndAssetCtxs of each HIP-3 dex"
    },
    {
      "text": "24",
      "value": 24,
      "what": "hours in the rolling window of volume Hyperliquid's info API gives"
    },
    {
      "text": "167",
      "value": 167,
      "what": "HIP-3 markets listed and trading on Nov 3, 2026, 15:35 UTC, across every HIP-3 dex"
    },
    {
      "text": "43%",
      "value": 0.4265,
      "what": "HIP-3's share of all Hyperliquid perp volume (HIP-3 and the main perps) over the same 24 hours"
    },
    {
      "text": "$6.0B",
      "value": 6020413130,
      "what": "notional volume of Hyperliquid's main perps (179 markets) over the same 24 hours"
    },
    {
      "text": "$4.4B",
      "value": 4425286087,
      "what": "open interest of all HIP-3 markets at the mark price, Nov 3, 2026, 15:35 UTC"
    },
    {
      "text": "$580M",
      "value": 580152170,
      "what": "24-hour notional volume of xyz:CL, crude oil (WTI), to Nov 3, 2026, 15:35 UTC"
    },
    {
      "text": "$470M",
      "value": 474734369,
      "what": "24-hour notional volume of xyz:BRENTOIL, Brent crude, same window"
    },
    {
      "text": "$380M",
      "value": 381233660,
      "what": "24-hour notional volume of xyz:XYZ100, an index perp, same window"
    },
    {
      "text": "$190M",
      "value": 188167036,
      "what": "24-hour notional volume of xyz:SILVER, same window"
    }
  ],
  "sources": [
    {
      "name": "Hyperliquid API: info endpoint (perpDexs, metaAndAssetCtxs)",
      "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals"
    },
    {
      "name": "Hyperliquid docs: HIP-3, builder-deployed perpetuals",
      "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/hyperliquid-improvement-proposals-hips/hip-3-builder-deployed-perpetuals"
    }
  ],
  "corrections": []
}
---
In the 24 hours to 15:35 UTC on Nov 3, 2026, Hyperliquid’s 167 HIP-3 markets traded about $4.5B. Hyperliquid’s main perps traded about $6.0B in the same hours, so HIP-3 carried 43% of all perp volume there.

```figures
$4.5B | HIP-3 volume in 24 hours
43% | of all perp volume on Hyperliquid
$4.4B | HIP-3 open interest
```

## Oil led the day

The busiest HIP-3 market was crude oil (WTI), with about $580M traded. Brent crude followed with about $470M, then the index perp `XYZ100` with about $380M. Further down the list, silver traded about $190M.

These markets are perpetual futures on stocks, indices, commodities and currencies, deployed by builders under HIP-3. They trade around the clock. While the exchanges that list the underlying assets are closed, the price comes from the order book, and it can move away from where the underlying opens.

## Method

- **Source.** Hyperliquid’s public API: the list of HIP-3 dexes, then each market’s day from `metaAndAssetCtxs`.
- **Time.** One read, at 15:35 UTC on Nov 3, 2026. Volume is the rolling 24 hours the API gives at that moment.
- **Volume.** Notional, in dollars. Open interest is valued at each market’s mark price.
- **Rounding.** Two significant figures.

```details What the numbers don’t say
A rolling 24 hours is not a calendar day, and a single read is not a trend: another hour gives other numbers.

Volume is not open interest, and neither says where prices go next.
```
