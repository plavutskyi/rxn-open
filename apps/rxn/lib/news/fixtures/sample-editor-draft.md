---
{
  "slug": "sample-editor-draft",
  "title": "Sample: Apple’s results land while Wall Street is shut; the $AAPL perp holds $340.12",
  "description": "Apple filed an 8-K with the SEC at 21:30 UTC. Its perp on Hyperliquid was -1.1% on the day.",
  "rubric": "earnings",
  "status": "draft",
  "published": null,
  "updated": null,
  "author": "rxn-data-desk",
  "approved": null,
  "image": null,
  "lead": {
    "value": "-1.1%",
    "label": "perp on the day"
  },
  "market": "xyz:AAPL",
  "facts": [
    {
      "text": "$340.12",
      "value": 340.115,
      "what": "the perp’s price on Hyperliquid"
    },
    {
      "text": "-1.1%",
      "value": -0.011466023368017164,
      "what": "the perp’s move over the last day"
    },
    {
      "text": "$96.1M",
      "value": 96052484.52474009,
      "what": "traded in the perp over the last day"
    },
    {
      "text": "$79M",
      "value": 79001867.8454,
      "what": "the perp’s open interest"
    }
  ],
  "sources": [
    {
      "name": "SEC EDGAR",
      "url": "https://www.sec.gov/Archives/edgar/data/320193/000032019326000024/0000320193-26-000024-index.htm"
    },
    {
      "name": "Hyperliquid info API",
      "url": "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint"
    }
  ],
  "corrections": [],
  "fixture": true
}
---
This is a test fixture: the editor's template draft from the live data it read on 2026-11-02, kept to look at the page. It waits as a draft and is never published on rxn.gg.

Apple filed an 8-K with the SEC at 21:30 UTC on Nov 2, with its quarterly results (Item 2.02). The filing is on [SEC EDGAR](https://www.sec.gov/Archives/edgar/data/320193/000032019326000024/0000320193-26-000024-index.htm).

The filing lists: Item 2.02: Results of Operations and Financial Condition; Item 9.01: Financial Statements and Exhibits.

```figures
$340.12 | the perp’s price on Hyperliquid
-1.1% | the perp over the day
$79M | open interest
```

## The perp on Hyperliquid

$AAPL trades around the clock as a perp on Hyperliquid, listed by XYZ. At 22:06 UTC on Nov 2 it was at $340.12, -1.1% over the day, with $96.1M traded and $79M in open interest. When its exchange is shut, its price comes from the order book.

## Where the numbers come from

- [SEC EDGAR](https://www.sec.gov/Archives/edgar/data/320193/000032019326000024/0000320193-26-000024-index.htm): Apple filed a current report (8-K) with the SEC: its quarterly results.
- The perp’s day: Hyperliquid’s public info API, read at 22:06 UTC.

```details Method
The filing is read from SEC EDGAR’s feed of current reports; the perp’s day from Hyperliquid’s public info API. Code checks every number in the article against what it read.
```
