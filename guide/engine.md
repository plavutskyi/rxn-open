# The engine

`apps/rxn/engine` is where RXN's money logic lives, and the only place: the ticket, the chart, an agent and a bot all
call it, and none of them counts on its own. It is plain TypeScript in a package of its own — two dependencies (`viem`
for signatures, `pg` for the recorded history), its own lock and typecheck.

<img src="schemes/order-path.svg" alt="The way of an order through the engine" width="100%">

## Call it

Node.js 24 runs the TypeScript as it is, so a module imports straight from its file:

```js
import { orderSizeWanted } from './apps/rxn/engine/order-size.ts';
import { builderFee, wirePrice, wireSize } from './apps/rxn/engine/market.ts';

// «I can lose $50 if ETH falls from 4,000 to 3,900»: the size, both fees counted to the stop.
const { coins } = orderSizeWanted({
  way: 'risk', amount: 50, entry: 4000, leverage: 5,
  openRate: 0.00065, exitRate: 0.00065,   // Hyperliquid's 4.5 bps and RXN's 2 bps
  sl: 3900,
});
coins;                      // 0.47557901745375
wireSize(coins, 4);         // '0.4755'  — cut to ETH's step, never rounded up
wirePrice(4012.3456, 4);    // '4012.3'  — five significant figures, as Hyperliquid takes a price
builderFee(20);             // 20        — RXN's fee in tenths of a basis point: 2 bps
builderFee(60);             // throws «RXN's fee on perps is at most 5 bps.»
```

## The rules it keeps

| Rule | Why |
| --- | --- |
| **Pure where it can be.** A module that counts takes numbers and gives numbers: no fetch, no clock, no key. | the page, the MCP server, a bot and `node --test` get the same answer |
| **Relative imports only.** No path aliases, no bundler. | `node --test` imports any module directly |
| **Fees in tenths of a basis point**, as Hyperliquid's builder field takes them. | no rounding between the ticket, the order and the books |
| **What is not read is `null`**, never a `0`. | a missing figure is never shown as a real one |
| **Byte for byte where it signs.** The actions, their msgpack, their typed data and their signatures are held to Hyperliquid's SDK vectors and to a recorded `parity/golden.json`. | a signature that changes by one byte is refused by the exchange |
| **A new piece of arithmetic is a new `<name>.ts`**, with `<name>.test.mjs` beside it. | modules stay small; a change has one place |

## Its modules, by what they do

The package holds about 170 modules. [`apps/rxn/engine`](../apps/rxn/engine) lists them group by group; in short:

| Group | What | A few of its modules |
| --- | --- | --- |
| Orders | the ticket's arithmetic, sizes, prices, the venue's own rules, smart orders, TWAP slices | `ticket.ts`, `order-size.ts`, `market.ts`, `venue-rules.ts`, `smart-order.ts` |
| Signing and keys | Hyperliquid's two signing schemes, msgpack, the RXN key's vault, approvals | `signing.ts`, `msgpack.ts`, `key-vault.ts`, `agent-key.ts` |
| Risk | a whole account's risk, the day limit, liquidation of a grid, margin rules | `risk.ts`, `day-limit.ts`, `grid-liquidation.ts`, `margin-rule.ts` |
| Fees | RXN's rates, bots' rates, a person's own rates, sub-builders, the fee meter | `ticket.ts`, `bot-rates.ts`, `person-rates.ts`, `sub-builders.ts` |
| Reads | Hyperliquid's `/info` and socket, the book, the tape, funding, spot, dexes | `info.ts`, `feed.ts`, `book.ts`, `funding.ts`, `dexes.ts` |
| Agents and bots | mandates, what a bot may sign, the autopilot, DCA, grid, trend, the night watch | `agent-mandate.ts`, `mandate.ts`, `allow.ts`, `bot-sign.ts`, `bots/` |
| Accounts and history | journals, replays, the trader journal, recorded market history | `journal.ts`, `replay.ts`, `trade-journal.ts`, `history-*.ts` |
| Predictions | outcome markets (HIP-4): positions, sums, cash out, a ladder | `outcome-position.ts`, `cash-out.ts`, `predict-ladder.ts` |
| Alerts | the Monitor's rules, alerts in words, where a notification goes | `alerts.ts`, `alerts-monitor.ts`, `alerts-routes.ts` |
| Elysium | an L2 for Hyperliquid: reads, exits, a contract's mandate | `elysium.ts`, `elysium-exit.ts`, `elysium-mandate.ts` |

## Check it

```bash
cd apps/rxn/engine
npm ci
npm run typecheck
node --test --no-warnings "**/*.test.mjs"
```

A test that reads RXN's recorded trades is not in this copy: a real trade leads to its account.
