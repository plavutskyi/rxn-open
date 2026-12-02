# The engine

RXN's money logic, and the only place it lives: orders, fees, risk, Guard, liquidation, the mandates of agents and bots,
signing and recorded history, for Hyperliquid's perps, its HIP-3 markets and its spot. Plain TypeScript in a package of
its own; the terminal, the MCP server, the bots and the tests import the same modules.

```bash
npm ci
npm run typecheck
node --test --no-warnings "**/*.test.mjs"
```

How to call it and the rules it keeps: [guide/engine.md](../../../guide/engine.md).

## Modules, by what they do

Every module has its test beside it (`<name>.test.mjs`) and says at its top what it does and why.

| Group | What | Modules |
| --- | --- | --- |
| **The ticket** | an order before the button: the amount as your own money and the position it opens, size three ways, the full cost, what it opens | `ticket.ts` `ticket-money.ts` `ticket-switches.ts` `trade-exits.ts` `order-size.ts` `order-opens.ts` `market.ts` `lot.ts` `price-step.ts` `simple.ts` `stop-cost.ts` `receipt.ts` `speed.ts` |
| **Orders on the venue** | Hyperliquid's own rules and actions; one state machine for every way an order goes | `actions.ts` `intent.ts` `venues.ts` `venue-order.ts` `venue-rules.ts` `margin-rule.ts` `dex-permit.ts` `hyperp.ts` `book-close.ts` `priority.ts` `priority-hold.ts` |
| **Ways to trade** | the smart order, TWAP, the chart's trading layer, the Scalp desk, spot, the best venue | `smart-order.ts` `twap-slices.ts` `twap-state.ts` `chart-trading.ts` `dom.ts` `scalp.ts` `spot.ts` `spot-order.ts` `spot-rates.ts` `best-venue.ts` `route-cost.ts` |
| **Signing and keys** | the two signing schemes, msgpack, hashes, the RXN key's vault, approvals, a key from a Solana wallet | `signing.ts` `msgpack.ts` `sha256.ts` `canonical-json.ts` `key-vault.ts` `agent-key.ts` `address.ts` `solana-account.ts` |
| **Risk** | a whole account's risk, the day limit, a grid's liquidation, a trade plan and its trend | `risk.ts` `day-limit.ts` `grid-liquidation.ts` `plan.ts` `hold.ts` `trend.ts` `regime.ts` |
| **Fees** | RXN's rates and a person's own, the rates of bots and algorithms, sub-builders, the fee meter | `bot-rates.ts` `person-rates.ts` `algo-rates.ts` `paper-maker.ts` `sub-builders.ts` `fee-meter.ts` |
| **Reads** | Hyperliquid's `/info` and socket, the book, the tape, second candles, funding, dexes, the account | `info.ts` `feed.ts` `book.ts` `tape.ts` `seconds.ts` `funding.ts` `funding-history.ts` `funding-spread.ts` `dexes.ts` `dex-facts.ts` `dex-board.ts` `config.ts` `account-mode.ts` `account-worth.ts` `account-history.ts` |
| **Money in and out** | withdrawals, deposits in one press, a card, Unit, vaults, staking | `withdraw.ts` `deposit-move.ts` `dex-money.ts` `unit-money.ts` `card-deposit.ts` `vault.ts` `stake.ts` |
| **Agents** | an agent's mandate and who signed it, what it may sign, the night watch, its passport and skills | `agent-mandate.ts` `agent-mandate-sign.ts` `reduce-only.ts` `watch-count.ts` `agent-position.ts` `agent-card.ts` `agent-pro.ts` `agent-score.ts` `skill.ts` `skill-passport.ts` `skill-recall.ts` `skill-trades.ts` `verdicts.ts` `assistant.ts` `sentence.ts` |
| **Bots** | a bot's mandate, the actions it may ever sign, the autopilot, shadow runs, the test on history, grids, copying | `mandate.ts` `mandate-sign.ts` `allow.ts` `bot-sign.ts` `pilot.ts` `pilot-sign.ts` `shadow.ts` `server-bots.ts` `backtest.ts` `bot-board.ts` `bot-money.ts` `grid-range.ts` `grid-presets.ts` `follow.ts` `follow-run.ts` `copy.ts` `copyable.ts` `copyable-sign.ts` `algo-journal.ts` `bots/` (DCA, trend, a ladder, two legs, Earnings Guard) |
| **Journals and history** | every fill matched to a trade, a trade's replay, recorded market history in Postgres | `journal.ts` `journal-trades.ts` `trade-journal.ts` `replay.ts` `flight-log.ts` `league-history.ts` `history-collector.ts` `history-coverage.ts` `history-main.ts` `history-postgres.ts` `history-read.ts` `history-sources.ts` `history-store.ts` `history-trades.ts` `history-venues.ts` `history-wire.ts` |
| **Outcome markets** | HIP-4: a held position, quick sums, a cash out, a buy ladder, a hedge, odds across venues | `outcome-position.ts` `outcome-sums.ts` `cash-out.ts` `predict-ladder.ts` `hedge.ts` `radar.ts` `agg-limits.ts` `agg-money.ts` |
| **Alerts** | rules checked every minute, alerts in words, where a notification goes, the builder account's watch | `alerts.ts` `alerts-draft.ts` `alerts-monitor.ts` `alerts-routes.ts` `alerts-words.ts` `alerts-builder.ts` `playbook.ts` `stream.ts` |
| **Seasons and leagues** | the agents' arena, competitions, the Demo league, Versus, missions, a daily question | `arena.ts` `arena-farm.ts` `competition.ts` `demo-league.ts` `versus.ts` `versus-prize.ts` `missions.ts` `daily-call.ts` `discipline.ts` |
| **Elysium** | an L2 for Hyperliquid: reads, the radar of new tokens, exits, an agent whose rules live in a contract | `elysium.ts` `elysium-board.ts` `elysium-radar.ts` `elysium-sell-check.ts` `elysium-exit.ts` `elysium-guard.ts` `elysium-mandate.ts` `elysium-order.ts` `elysium-precompiles.ts` `token-code.ts` |
| **Compliance** | the OFAC list, looked up locally, and the one-time country confirmation | `ofac.ts` `ofac-list.ts` `country.ts` |

`parity/` holds the engine to a recorded `golden.json`: the bytes of its actions, typed data and signatures, so a change
that moves one byte of a signature fails here first. `fixtures/` holds Hyperliquid's answers in its own shapes, so the
tests read no network.
