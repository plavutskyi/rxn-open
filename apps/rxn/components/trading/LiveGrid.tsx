'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { PerpOrder } from '../../engine/info.ts';
import { HYPERLIQUID_BASE_MAKER_RATE } from '../../engine/ticket.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { GRID_RANGE } from '../../engine/grid-range.ts';
import { GRID_FOLLOW } from '@/lib/network';
import { useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { useTicket } from '@/lib/ticket';
import { RESERVE, requestsLeft } from '@/lib/trading/algo/budget';
import { algoPassiveTenths } from '@/lib/trading/algo/fee';
import { gridNet, gridUnrealised, isGridCloid } from '@/lib/trading/algo/grid';
import { gridFixAnswer, gridFixOf, type GridFixAsk } from './grid-fix';
import { setGridRules, useGrids } from '@/lib/trading/algo/grid-store';
import { builderStanding, useTrading } from '@/lib/trading/store';
import { builderRides, orderTenthsOn } from '@/lib/trading/tools/tools';
import { hyperliquidRateOn } from '@/lib/trading/tools/quote';
import { GridPanel, type GridFix, type GridRunView } from '../grid/GridPanel';
import { setGridHandle } from '@/lib/bots-where';
import { BOTS_AWAY } from '@/lib/network';
import { BotWhereLine } from './BotWhere';
import { Confirm } from './Confirm';
import { planAnswerOrder, planSentOrder } from './ticket/plan-gate';
import { useDexAccount, useTradeMarket } from './hooks';

/*
 * A grid's start hears the person's own rules as every order that opens does: the store asks them through the
 * plan's gate — a way out first, then the keeper; none yet, the rules are still being read. In a build without
 * `RXN_PLAN` the store asks nothing.
 */
setGridRules({ ask: (request) => planAnswerOrder(request), sent: planSentOrder });

/*
 * The grids this page drives, handed to the desktop app's executor (`lib/bots-where.ts`): it counts them — the app
 * keeps them running with the terminal closed — and its «Stop all» stops them. The one way to the grid's store stays here.
 * Only in a build with the bots with the terminal closed (`RXN_BOTS_AWAY`): without it nothing is handed, as before.
 */
if (BOTS_AWAY) {
  setGridHandle({
    grids: () => useGrids.getState().grids,
    stop: (coin) => useGrids.getState().stop(coin, 'HAND'),
    subscribe: (listener) => useGrids.subscribe(listener),
  });
}

/** A coin as a person reads it: a HIP-3 market's own symbol, without its dex. */
const coinName = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/**
 * The live grid in the ticket's «Algo», behind `RXN_GRID`: the shared panel on Hyperliquid, through the RXN key
 * in this browser (`grid-store.ts`). Each fill pays the account's own maker rate and RXN's algorithm rate on post-only.
 * `send` stands for the start before a wallet («Connect wallet»): the panel counts, nothing is asked.
 * A market with a position or orders of the account's own takes no grid: the start's button is then the one step that
 * clears it — «Close BTC position» or «Cancel BTC orders» — asked once more before it goes. In a build with
 * `RXN_GRID_FOLLOW` on the grid it starts leads its range: the panel says so before the start, and its moves
 * while it runs; the stop's close is counted at the account's own taker rate with RXN's.
 */
export function LiveGrid({ coin, send }: { coin: string; send?: ReactNode }) {
  const t = useT('grid');
  const market = useTradeMarket(coin);
  const side = useTicket((st) => st.side);
  const account = useDexAccount(coin);
  const orders = useTrading((st) => st.orders);
  const profile = useTrading((st) => st.profile);
  const config = useTrading((st) => st.config);
  const grid = useGrids((st) => st.grids.find((g) => g.coin === coin) ?? null);
  const budget = useGrids((st) => st.budget);
  /* The person's own rules held the last start here: their sentence, as the panel's reason. */
  const ruled = useGrids((st) => (st.ruled?.coin === coin ? st.ruled.why : null));
  const mark = useMarket((st) => st.ctx[coin]?.markPx ?? null);
  const [refused, setRefused] = useState<string | null>(null);
  /* The step asked for, as it stood at the press: the position, or exactly the orders the question lists. */
  const [asking, setAsking] = useState<GridFixAsk | null>(null);
  const busyNow = useTrading((st) => st.busy);
  const tc = useT('chart');
  /* Another market: the question was about the one before, and goes with it. */
  useEffect(() => setAsking(null), [coin]);
  if (!market) return null;
  const px = (v: number | null) => (v === null || !Number.isFinite(v) || v <= 0 ? '—' : formatPrice(v, market.szDecimals));
  /* The account's own maker rate on this market, and RXN's algorithm rate while the builder's fee rides. */
  const venue = hyperliquidRateOn(typeof profile?.makerRate === 'number' && Number.isFinite(profile.makerRate) ? profile.makerRate : HYPERLIQUID_BASE_MAKER_RATE, market);
  const rides = send ? config === null || config.builder !== null : builderRides(builderStanding(config, profile));
  const rxn = rides ? algoPassiveTenths(market.growth === true) / 100_000 : 0;
  /* The stop's close of a grid that leads its range: at the market, the account's taker rate and RXN's order rate. */
  const taker = hyperliquidRateOn(typeof profile?.takerRate === 'number' && Number.isFinite(profile.takerRate) ? profile.takerRate : HYPERLIQUID_BASE_TAKER_RATE, market) + (rides ? orderTenthsOn(market) / 100_000 : 0);

  let run: GridRunView | null = null;
  if (grid) {
    const resting = (orders ?? []).filter((o) => o.coin === coin && isGridCloid(o.cloid, grid.key)).length;
    const over = grid.state === 'stopped';
    const unrealised = over ? (grid.final?.unrealised ?? 0) : gridUnrealised(grid.plan, grid.slots, mark);
    const totals = { realised: grid.realised + grid.outside, unrealised, funding: grid.funding, fees: grid.fees };
    run = {
      state: grid.state,
      end: grid.end,
      plan: grid.plan,
      slots: grid.slots,
      leverage: grid.leverage,
      maxLoss: grid.maxLoss,
      floor: grid.floor,
      pairs: grid.pairs,
      outside: grid.outside,
      totals: { ...totals, net: gridNet(totals) },
      mark: over ? (grid.final?.mark ?? null) : mark,
      resting: over ? 0 : resting,
      waiting: over ? 0 : Math.max(0, grid.plan.lines.length - 1 - resting),
      words: grid.away ? t('otherTab') : grid.words,
      follow: grid.follow ? { state: grid.follow.state, wait: grid.follow.wait, rules: { pauseMs: grid.follow.terms.pauseMs, perDay: grid.follow.terms.perDay } } : null,
    };
  }
  const held = account?.positions.some((p) => p.coin === coin && p.size !== 0) ?? false;
  /* What keeps the market from a grid, and the one step its button offers (`grid-fix.ts`): the position first, then the
     orders the person placed — never the Guard, whose keeper takes an orphan off by itself (a moment, `SETTLING`). */
  const flat = gridFixOf(coin, held, orders);
  /* The person's own rules hold nothing here: their sentence is said (`said`), and the next press asks them again. */
  const blocked = coin.includes(':') ? 'MARKET' : send ? null : (flat.blocked ?? (refused === 'PLAN' ? null : refused));
  const left = budget.limit ? requestsLeft(budget.limit) - budget.spent : null;
  const name = coinName(coin);
  const ask = flat.ask;
  const fix: GridFix | null = ask && blocked === 'NOT_FLAT' && !grid ? { label: t('fix', { what: ask.what, coin: name }), onFix: () => setAsking(ask) } : null;
  /* Exactly what the question said, against the market as it stands now (`gridFixAnswer`): the listed orders still resting,
     in one signed action that never touches the Guard (`cancelMarket` with `only`, the tools' `cancelMarketOrders`). */
  const clear = () => {
    const answer = gridFixAnswer(asking, { coin, held, mine: flat.mine });
    if (answer.kind === 'ask') return setAsking(answer.ask);
    setAsking(null);
    if (answer.kind === 'close') void useTrading.getState().close(coin, 1);
    else if (answer.kind === 'cancel') void useTrading.getState().cancelMarket(coin, false, answer.oids);
  };
  /* An order as the question lists it: «Buy 0.001 BTC · 72,000», a trigger's price and its TP or SL. */
  const orderWords = (o: PerpOrder) => {
    const exit = o.reduceOnly && o.triggerPrice !== null ? (o.type.startsWith('takeProfit') ? ' · TP' : ' · SL') : '';
    return `${tc(o.side === 'buy' ? 'draft.buy' : 'draft.sell')} ${Number(o.size.toFixed(8))} ${name} · ${px(o.triggerPrice ?? o.limitPrice)}${exit}`;
  };

  return (
    <>
      <GridPanel
        practice={false}
        coin={coin}
        name={name}
        szDecimals={market.szDecimals}
        maxLeverage={market.maxLeverage}
        price={market.mid ?? market.mark}
        side={side}
        rates={{ maker: venue + rxn, venue, rxn }}
        free={account?.withdrawable ?? null}
        run={run}
        blocked={blocked}
        fix={fix}
        action={send && !grid ? send : undefined}
        blockedValues={{ max: '2' }}
        said={refused === 'PLAN' ? ruled : null}
        px={px}
        follow={GRID_FOLLOW ? { pauseMs: GRID_RANGE.pauseMs, perDay: GRID_RANGE.perDay } : null}
        onStart={(start) => {
          setRefused(null);
          void useGrids
            .getState()
            .start({ coin, ...start, makerRate: venue + rxn, takerRate: taker })
            .then((why) => setRefused(why));
        }}
        onStop={() => void useGrids.getState().stop(coin, 'HAND')}
        onDismiss={() => {
          setRefused(null);
          useGrids.getState().dismiss(coin);
        }}
        details={left !== null ? t('budget', { left: Math.max(0, left).toLocaleString('en-US'), reserve: String(RESERVE) }) : null}
      />
      {/* Where the grid runs now (`RXN_BOTS_AWAY`): in the RXN app with its window closed too, or while this tab is open. */}
      {BOTS_AWAY && grid && grid.state !== 'stopped' && <BotWhereLine driving={!grid.away} />}
      <Confirm open={asking !== null} title={t('fixAsk', { what: asking?.what ?? 'position', coin: name })} act={t('fixAct', { what: asking?.what ?? 'position' })} danger={asking?.what === 'position'} busy={busyNow !== null} onAct={clear} onClose={() => setAsking(null)}>
        <p>{t('fixText', { what: asking?.what ?? 'position', coin: name })}</p>
        {asking?.what === 'orders' && (
          <ul data-testid="grid-fix-orders">
            {asking.orders.map((o) => (
              <li key={o.oid}>{orderWords(o)}</li>
            ))}
          </ul>
        )}
      </Confirm>
    </>
  );
}

/**
 * The grid this account runs on the market, wherever the ticket stands: on a phone, where «Algo» starts
 * nothing, its panel with «Stop grid» — or, once over, its result and «Dismiss». Nothing while none is here. This module
 * brings the grid's store with it, which makes a kept grid true against Hyperliquid and drives it on, as on the desk.
 */
export function RunningGrid({ coin, send }: { coin: string; send?: ReactNode }) {
  const here = useGrids((st) => st.grids.some((g) => g.coin === coin));
  return here ? <LiveGrid coin={coin} send={send} /> : null;
}
