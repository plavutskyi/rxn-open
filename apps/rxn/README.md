# The terminal — rxn.gg

<img src="public/landing/poster/desk-en.webp" alt="RXN's terminal: a chart, the order book and the ticket" width="100%">

The site at [rxn.gg](https://rxn.gg): a trading terminal on Hyperliquid in twelve languages. Next.js 15 with the App
Router, React 19, TypeScript; the engine (`engine/`) is a package of its own inside it.

```bash
npm ci
npm test          # about 4,000 tests
npm run dev       # http://localhost:3600/trade
npm run build     # next build, then the static pages' CSP
```

Settings: [`.env.example`](../../.env.example) at the repository's root. Testnet trading and the rest:
[guide/run.md](../../guide/run.md).

## Folders

| Folder | What |
| --- | --- |
| `app/` | pages and routes; `app/(site)` holds every page in English, `app/<language>` the same pages in each language; `app/api` the server's routes; `app/v1` the public REST API |
| `components/` | the terminal's blocks — `trading/` (the ticket), `book/`, `chart/`, `desk/`, `portfolio/`, `scalp/`, `bots/`, `predictions/` — and the site's pages |
| `lib/` | what the blocks stand on: `trading/` (the store, the trade tools, the RXN key), `market/` and `reads/` (Hyperliquid's data), `wallet/`, `practice/` (Demo's paper account), `pilot/` (the bots' executor), `docs/`, `news/` |
| `engine/` | the money logic: [its README](engine/README.md) |
| `i18n/` | the dictionaries: `messages/<language>/<section>.ts`, one set of keys for all twelve, held equal by tests |
| `public/` | fonts, marks, the screens the landing shows |
| `styles/`, `assets/` | the fonts' faces and RXN Figures; the share cards' pictures |
| `tests/` | the site's tests beside `lib/**/*.test.mjs`; `node --test`, no browser |
| `scripts/` | what makes files the site serves: the language copies of pages, logos, icons, the CSP of static pages |

## How a page stays honest

- **One engine.** A number the page shows — a size, a fee, a liquidation price — comes from `engine/`, never from a
  component's own arithmetic.
- **One switch per feature**, read when the site is built (`lib/network.ts`): a feature that is off is not offered at
  all. Mainnet trades only when a deployment says `RXN_PAUSED=false`.
- **One policy for the page** (`lib/csp.ts`, `middleware.ts`): the page talks to Hyperliquid's API of its network, and
  beyond it only to what a switched-on feature names (WalletConnect, a deposit's route). No script, font or picture from
  another site; every script runs by the request's nonce or its own hash.
- **Words from the dictionary.** A component never holds a sentence; every language has every key.

## Without the chart core

The chart is another product's package and is not in this copy. `next.config.ts` sees it is not installed and builds the
site with its own stand-ins at the core's entry points (`lib/chart/no-core/`): they draw no chart and say so where it
would stand. Practice's paper book and the shadow pilot stand on the core too; their tests are not in this copy.
