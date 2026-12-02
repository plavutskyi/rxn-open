# Architecture

RXN is three layers: screens that ask, an engine that decides, and Hyperliquid that matches and settles. These eight
schemes show how. Each one names the files that do what it draws.

1. [Three layers](#1-three-layers)
2. [The way of an order](#2-the-way-of-an-order)
3. [Three keys, three boundaries](#3-three-keys-three-boundaries)
4. [An agent's mandate](#4-an-agents-mandate)
5. [Guard and liquidation](#5-guard-and-liquidation)
6. [Fees and their split](#6-fees-and-their-split)
7. [The packages](#7-the-packages)
8. [From closed to open](#8-from-closed-to-open)

## 1. Three layers

<img src="guide/schemes/layers.svg" alt="People and agents use the terminal, the MCP server or the desktop app; the engine decides; Hyperliquid settles" width="100%">

- **Clients.** The terminal (`apps/rxn`, Next.js), the MCP server for agents (`apps/rxn-mcp`), the SDK, the desktop app.
  None of them counts money on its own.
- **The engine** (`apps/rxn/engine`) is a TypeScript package with no screen and no server of its own: orders and sizes,
  fees to the tenth of a basis point, risk, Guard, liquidation, the mandates of agents and bots, and the bytes of every
  signature. The page, the MCP server and the tests import the same modules.
- **Hyperliquid** reads (`/info`), takes orders (`/exchange`) and streams prices over a WebSocket. The account and its
  money stay there.

## 2. The way of an order

<img src="guide/schemes/order-path.svg" alt="Ticket, checks, signature, Hyperliquid, Guard; a refused order is never signed" width="100%">

| Step | What happens | Where |
| --- | --- | --- |
| Ticket | the size from margin, coins or the loss you accept; the full cost on the live book before the click | `engine/ticket.ts`, `engine/order-size.ts` |
| Checks | the venue's own rules, leverage, the day limit, the sanctions list, the fee's ceiling | `engine/venue-rules.ts`, `engine/day-limit.ts`, `engine/ofac.ts` |
| Signature | the RXN key signs the action's msgpack hash under EIP-712, in the browser | `engine/signing.ts`, `engine/key-vault.ts` |
| Hyperliquid | `/exchange` matches it; the order's builder field carries RXN's fee | `engine/intent.ts`, `engine/venues.ts` |
| Guard | a reduce-only stop ahead of liquidation, kept on the venue | `lib/trading/tools/guard.ts` |

The ticket, the chart, the order book and an agent call the same trade tools (`lib/trading/tools`), one layer of plain
functions over the engine. A check that fails says which rule and why; nothing is signed.

## 3. Three keys, three boundaries

<img src="guide/schemes/keys.svg" alt="The wallet, the RXN key in the browser and an agent's key: what each may do" width="100%">

Hyperliquid has two kinds of signed action. **L1 actions** — an order, a cancel, the leverage of a market — may be signed
by a key the account approved. **User-signed actions** — approving a key or a builder fee, moving money out — are
accepted only from the account's own wallet. So a key that trades can never withdraw, whoever holds it.

- The **RXN key** is a Hyperliquid agent made in the browser, sealed with AES-GCM under a WebCrypto key made with
  `extractable: false`, both in IndexedDB, bound to its wallet, address and end date (`engine/key-vault.ts`). It lives 1 to 7
  days (`engine/agent-key.ts`).
- An **agent's key** is made by `rxn-mcp connect` on the person's computer (`~/.rxn/agent-key`, readable by that user
  only). The person's wallet approves it on Hyperliquid and signs its mandate; the key itself never leaves the computer.

## 4. An agent's mandate

<img src="guide/schemes/mandate.svg" alt="preview_order, the engine's check, a preview; execute_preview, the check again, the signature" width="100%">

The mandate is EIP-712 typed data the person signs in their wallet on rxn.gg/agents/connect: the account, the agent key's
address, 1 to 10 markets by name, the most the agent may lose ($10 to $100,000), a leverage ceiling, 1 to 30 days. What
it may hold is 20 × that loss. Signing it moves nothing and costs nothing (`engine/agent-mandate.ts`).

An agent acts in two calls. `preview_order` returns a quote, the full cost, where Guard would stand and an id;
`execute_preview` with that id, within two minutes, runs every check again on the account as it is then and only then
signs. A refusal is `isError` with the reason in words. The night watch is a mandate under which an agent may only make
risk smaller (`engine/reduce-only.ts`). More: [guide/mandate.md](guide/mandate.md).

## 5. Guard and liquidation

<img src="guide/schemes/guard.svg" alt="Entry at 100, Guard at 84, liquidation at 80: Guard closes the position first" width="100%">

Guard is a stop of Hyperliquid's own: a stop-market that only reduces, sized to the whole position, under an id that
says «Guard», so any device and an agent tell it from the person's own stop. It stands 80 % of the way from the entry to
Hyperliquid's liquidation price, never nearer to that price than 0.5 % of it, and moves when the margin, the leverage or
the size changes. It is on for every position until the person turns it off, one market at a time
(`lib/trading/tools/guard.ts`, `lib/docs.ts` `GUARD_FACTS`).

## 6. Fees and their split

<img src="guide/schemes/fees.svg" alt="Hyperliquid's fee and RXN's builder fee on an order; RXN's rates; the shares of a partner and an agent's creator" width="100%">

Every order pays Hyperliquid's own fee and RXN's builder fee, both shown in the ticket before the signature. RXN's
rates are in tenths of a basis point (`engine/ticket.ts`, `engine/bot-rates.ts`):

| Order | RXN's fee |
| --- | --- |
| market, limit, stop | 2 bps |
| on a HIP-3 market in growth mode | 0.5 bps |
| an algorithm's or a bot's passive order | 1 bp |
| post-only, a trailing stop | 0 |

The person's wallet approves a ceiling of 0.05 % once. Of RXN's fee, a partner's link earns 25 % of what the traders it
brought pay, for 12 months (`lib/partners/rules.ts`), and an agent's creator 30 % of what the agent's runs pay
(`lib/agents/rules.ts`) — win or lose, a share of a fee and never of a result. Sub-builders — a part of RXN's fee paid
per order to up to five other addresses by Hyperliquid itself — are built and off until a deployment names them
(`engine/sub-builders.ts`).

## 7. The packages

<img src="guide/schemes/packages.svg" alt="The site with its engine, the MCP server, the SDK, the agent template and the desktop app" width="100%">

| Package | Install and check |
| --- | --- |
| `apps/rxn` | `npm ci`, `npm test`, `npm run build` |
| `apps/rxn/engine` | `npm ci`, `npm run typecheck`, `node --test --no-warnings "**/*.test.mjs"` |
| `apps/rxn-mcp` | `npm ci` in `apps/rxn` first, then `npm ci`, `npm test` |
| `apps/rxn-sdk`, `apps/rxn-agent-template` | `npm ci`, `npm run typecheck`, `npm test` |
| `apps/rxn-desktop` | `npm ci`, `npm test`; Rust: `npm run test:rust`, `npm run check` |

Money logic lives in the engine only. A new piece of arithmetic is a new `engine/<name>.ts` with its tests beside it;
the site and the MCP server call it and never repeat it.

## 8. From closed to open

<img src="guide/schemes/open-copy.svg" alt="RXN's repository, the allowlist, the copy's own words, the checks, this repository, its CI" width="100%">

This repository is a projection of RXN's private repository, made by a script that pushes nothing itself:

- **An allowlist** names what may go: folders in, folders out, single files by name. RXN's recorded trades and the
  tests that read them never go. A fixed list of nevers (keys, environment files, the operations) holds whatever the
  allowlist says.
- **The copy's own words.** A task's label is taken out of comments and test titles, and the person who runs RXN is
  «the operator». A sentence the rules cannot reach is said in other words by the allowlist itself.
- **Checks before anything is pushed:** forbidden words and paths, wallet addresses outside a short public list, the ids
  of real trades, credential patterns, a test or a module that would load a file the copy does not hold. The copy holds
  exactly the files the allowlist lets out — one more, one fewer, or one swapped stops it.
- **CI here** runs the engine, the site's tests and build, the MCP server, the SDK, the agent template and the desktop
  app. No workflow reads a secret, and every run says what this copy cannot check.
