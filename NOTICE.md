# Notice

What in this repository is not RXN's code, or not under the same terms as the code. No license for the code has been
chosen yet (see the [README](README.md#license)); whatever is chosen, the items below keep their own terms.

## RXN's name and mark

The name RXN and its mark — «the cross»: a tile with cut corners, a short violet leg and a long orange leg
(`apps/rxn/components/Mark.tsx`, the app icons in `apps/rxn/public/icons` and `apps/rxn-desktop/src-tauri/icons`) — are
RXN's own. They are here so the code runs as it does on rxn.gg, not to be used for another product. A fork names itself.

## Images

| What | Where | Terms |
| --- | --- | --- |
| Markets' logos, 324 files | `apps/rxn/public/coins` | the pictures Hyperliquid's own app shows for each market (`app.hyperliquid.xyz/coins/<coin>.svg`), reduced to 64 × 64 WebP by `apps/rxn/scripts/coin-logos.mjs`. Each belongs to its project; they are shown only to name a market, and no license to them comes with this repository |
| Coins of outcome markets, 4 files | `apps/rxn/public/predictions/coins` | from [cryptocurrency-icons](https://github.com/spothq/cryptocurrency-icons) 0.18.1, CC0-1.0 (public domain) |
| Wallets' logos | `apps/rxn/public/wallets` | the marks of the wallets a person picks from: Backpack, Binance, Bitget, Coinbase, Ledger, MetaMask, OKX, Rabby, Rainbow, Trust, Uniswap, WalletConnect, Zerion — each its maker's, shown only to name the wallet |
| Illustrations | `apps/rxn/public/predictions/art`, `apps/rxn/public/news/art` | made for RXN; they show a thing — a ball, a ballot box — never a brand or a person |
| Screens of RXN | `apps/rxn/public/landing`, `apps/rxn/public/docs-shots`, `apps/rxn/public/news/shots` | RXN's own screens |

## Fonts

| Font | Where | License |
| --- | --- | --- |
| Hubot Sans, Mona Sans (GitHub) | `@fontsource-variable/hubot-sans`, `@fontsource-variable/mona-sans`; `apps/rxn/public/fonts` | SIL Open Font License 1.1 — `apps/rxn/public/fonts/OFL-*.txt` |
| RXN Figures | `apps/rxn/styles/rxn-figures.woff2` | the figures of Mona Sans only, tabular, renamed as the license's Reserved Font Name asks; SIL Open Font License 1.1 — `apps/rxn/styles/rxn-figures.OFL.txt`; made by `apps/rxn/scripts/figures-font.py` |
| Geist (Vercel) | loaded at build time by `next/font/google` | SIL Open Font License 1.1 |

## Data

- The OFAC SDN list's digital currency addresses (`apps/rxn/engine/ofac-list.ts`): a public list of the US Treasury.
- Hyperliquid's answers recorded for the tests (`fixtures/` folders): public data of the exchange, read from its API.

## Packages

Every npm package and Rust crate the code installs keeps its own license: the lock files (`package-lock.json` of each
package, `apps/rxn-desktop/src-tauri/Cargo.lock`) name each one at its version. `npm ls --all` lists them;
`npx license-checker` or `cargo license` show their licenses.

The chart core the site is built with is another product's closed package. It is not in this repository in any form,
and nothing here licenses it.

## Hyperliquid

RXN is an independent interface built on Hyperliquid, paid by Hyperliquid's builder fee. The name Hyperliquid is its
holders'; RXN speaks for itself only.
