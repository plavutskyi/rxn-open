---
{
  "slug": "sample-corrected-figures",
  "title": "Sample: an article with figures, a table and a correction",
  "description": "A test fixture for the layout of a data story with big figures, a table and a visible correction. Not published on rxn.gg; its numbers are made up.",
  "rubric": "hip3-week",
  "status": "published",
  "published": "2026-11-01T10:00:00Z",
  "updated": "2026-11-01T12:00:00Z",
  "author": "rxn-data-desk",
  "approved": { "by": "fixture", "at": "2026-11-01T09:30:00Z" },
  "image": null,
  "lead": { "value": "$1.2B", "label": "made-up figure" },
  "market": "xyz:NVDA",
  "facts": [
    { "text": "$1.2B", "value": 1200000000, "what": "a made-up figure of the fixture" },
    { "text": "$340M", "value": 340000000, "what": "a made-up figure of the fixture" },
    { "text": "12%", "value": 0.12, "what": "a made-up share of the fixture" },
    { "text": "48", "value": 48, "what": "a made-up count of the fixture" }
  ],
  "sources": [{ "name": "Test fixture source", "url": "https://example.com/fixture" }],
  "corrections": [{ "at": "2026-11-01T12:00:00Z", "text": "An earlier version named the wrong day. Test fixture." }],
  "fixture": true
}
---
This is a test fixture for the layout of a data story. Its numbers are made up and are not about any market. It shows big figures, a table and a correction.

```figures
$1.2B | a made-up figure
$340M | another made-up figure
12% | a made-up share
```

## A table

| Row | Figure | Share |
| --- | --- | --- |
| First | $1.2B | 12% |
| Second | $340M | 12% |

A paragraph after the table with a [link to the method](/news/methodology) and 48 of something made up.
