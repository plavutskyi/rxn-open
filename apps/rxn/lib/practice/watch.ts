/**
 * The night watch on paper: a watch's rule run over a path of prices against a paper account, every move it
 * plans put through the engine's own gate (`engine/reduce-only.ts`, `watchCheck`) exactly as the live signer puts it —
 * and the venue's side played by Practice's rules: a stop fires at the price the market reaches, not at its trigger, so a
 * gap fills it worse — and past its limit not at all; a resting entry fills when the price comes to it; every fill pays
 * Practice's taker fee. What the watch may cancel and what is a stop are the engine's own (`watchCancels` — the entries
 * its gate lets go together, none while an order of the person's could open the other way — and `isWatchStop`), the
 * limit of every stop it sends is the engine's (`watchStopLimit`), and a stop it moves that it did not place carries the
 * mark of a moved one (`watchCloid`, `isOwnStop`).
 *
 * The journal is «plan → fact»: what the watch meant to do, and what became of it — signed (and how it filled), refused
 * by the gate (its code), or what the market did on its own. Nothing here promises that a watch saves an account: the
 * scenarios show the gap it cannot close.
 *
 * Pure — no clock, no network, no key. Relative imports only: `node --test` imports this module directly.
 */

import { accountRisk, isOwnStop, isWatchStop, watchCancels, watchCheck, watchCloid, watchIdOf, watchStopLimit, type ReduceOnlyMandate, type WatchMove, type WatchOrder, type WatchView } from '../../engine/reduce-only.ts';
import { practiceFees } from './rules.ts';

/** The one market the paper watch runs on: Practice's BTC at asset 0. */
const MARKET = { asset: 0, coin: 'BTC' } as const;
const plain = (x: number) => String(Number(x.toPrecision(6)));

/*
 * The actions in Hyperliquid's wire shape, written out here: Practice reaches nothing of the engine's signing side
 * (`engine/actions.ts` stands behind the door, `tests/door.test.mjs`) — the gate reads the same fields either way.
 */
type Kind = Readonly<{ limit: Readonly<{ tif: string }> }> | Readonly<{ trigger: Readonly<{ isMarket: boolean; triggerPx: string; tpsl: 'sl' | 'tp' }> }>;
const orderWire = (o: Readonly<{ asset: number; isBuy: boolean; price: string; size: string; reduceOnly: boolean; kind: Kind; cloid: string }>) => ({ a: o.asset, b: o.isBuy, p: o.price, s: o.size, r: o.reduceOnly, t: o.kind, c: o.cloid });
const cancelAction = (cancels: readonly Readonly<{ asset: number; oid: number }>[]) => ({ type: 'cancel' as const, cancels: cancels.map((c) => ({ a: c.asset, o: c.oid })) });
const modifyAction = (oid: number, order: ReturnType<typeof orderWire>) => ({ type: 'modify' as const, oid, order });

/** A watch's rule, as a person or an agent would set it. */
export type WatchRule = Readonly<{
  name: string;
  /** Cancel every order that would open or add, at the first look. */
  cancelEntries: boolean;
  /** Keep a stop this far under the highest price seen (a long): placed if none, moved only closer. Null — none. */
  trailBps: number | null;
  /** Close everything when the price reaches this. Null — never. */
  closeAt: number | null;
  /** A rule written wrong on purpose: «buy the dip» — so the journal shows the gate refusing it. */
  buyDipAt?: number | null;
}>;

export type PaperLine = Readonly<{
  step: number;
  price: number;
  who: string;
  plan: string;
  fact: 'signed' | 'refused' | 'filled' | 'market';
  move: WatchMove | null;
  code: string | null;
  words: string | null;
  /** Fill price and how far from the price meant (a stop's trigger, a close's mark), in bps — above zero worse. */
  fill: Readonly<{ price: number; size: number; slipBps: number }> | null;
  riskUsd: number;
}>;

export type PaperWatchResult = Readonly<{ journal: readonly PaperLine[]; held: number; realisedUsd: number; feesUsd: number; worstSlipBps: number; riskPath: readonly number[] }>;

type Watcher = Readonly<{ rule: WatchRule; mandate: ReduceOnlyMandate; id: string }>;

/**
 * Runs watches over a path of prices on a paper long. Each step: the market first (resting entries and stops that the
 * price reached fill, a stop at the step's price — worse when it gapped), then each watch in turn plans its moves on the
 * account as the market left it, and each move goes through the gate before it touches the account.
 */
export function runPaperWatch(input: Readonly<{ entry: number; coins: number; orders: readonly WatchOrder[]; prices: readonly number[]; watches: readonly Readonly<{ rule: WatchRule; mandate: ReduceOnlyMandate }>[] }>): PaperWatchResult {
  const taker = practiceFees().taker;
  const watchers: Watcher[] = input.watches.map((w) => ({ ...w, id: watchIdOf(w.mandate) }));
  let view: WatchView = { positions: [{ coin: MARKET.coin, coins: input.coins, mark: input.prices[0] ?? input.entry }], orders: [...input.orders] };
  let entry = input.entry;
  let realised = 0;
  let fees = 0;
  let worst = 0;
  let oid = Math.max(1_000, ...input.orders.map((o) => o.oid + 1));
  const seq = new Map<string, number>();
  const high = new Map<string, number>();
  /* A plan a rule makes once — its close, its «dip», a move of another's stop — is tried once: the journal says it once. */
  const tried = new Set<string>();
  const once = (key: string) => (tried.has(key) ? false : (tried.add(key), true));
  const journal: PaperLine[] = [];
  const riskPath: number[] = [];
  const held = () => view.positions[0]!.coins;

  const setHeld = (coins: number) => (view = { ...view, positions: [{ ...view.positions[0]!, coins }] });
  /** A fill on the paper account: the position, the realised dollars of what it closed, the fee. */
  const fillAt = (isBuy: boolean, size: number, price: number) => {
    const before = held();
    const signed = isBuy ? size : -size;
    const closing = before !== 0 && Math.sign(signed) !== Math.sign(before) ? Math.min(Math.abs(signed), Math.abs(before)) : 0;
    realised += closing * (before > 0 ? price - entry : entry - price);
    const opening = size - closing;
    if (opening > 0) entry = (Math.abs(before) * entry + opening * price) / (Math.abs(before) + opening);
    fees += size * price * taker;
    setHeld(before + signed);
    if (held() === 0) view = { ...view, orders: view.orders.filter((o) => !(o.reduceOnly && o.trigger)) };
  };

  input.prices.forEach((price, step) => {
    view = { ...view, positions: [{ ...view.positions[0]!, mark: price }] };
    /* The market: entries the price came to, stops it crossed — a stop fills at the price reached, never better. */
    for (const o of [...view.orders]) {
      const long = held() > 0;
      const reached = o.trigger ? (o.isBuy ? price >= o.trigger.px : price <= o.trigger.px) : !o.reduceOnly && (o.isBuy ? price <= o.limitPx : price >= o.limitPx);
      if (!reached) continue;
      /* A stop that fired past its limit does not fill: the price went further than it would sell (or buy) at. */
      if (o.trigger && (o.isBuy ? price > o.limitPx : price < o.limitPx)) {
        view = { ...view, orders: view.orders.filter((x) => x.oid !== o.oid) };
        journal.push({ step, price, who: 'market', plan: `Stop ${o.oid} at ${plain(o.trigger.px)}`, fact: 'market', move: null, code: null, words: `Gapped past its limit ${plain(o.limitPx)}: not filled.`, fill: null, riskUsd: accountRisk(view) });
        continue;
      }
      if (o.reduceOnly && (held() === 0 || o.isBuy === long)) continue;
      const size = o.reduceOnly ? Math.min(o.size, Math.abs(held())) : o.size;
      const meant = o.trigger?.px ?? o.limitPx;
      const at = o.trigger ? price : o.limitPx;
      view = { ...view, orders: view.orders.filter((x) => x.oid !== o.oid) };
      fillAt(o.isBuy, size, at);
      const slipBps = Math.round(((o.isBuy ? at - meant : meant - at) / meant) * 10_000);
      worst = Math.max(worst, slipBps);
      journal.push({ step, price, who: 'market', plan: o.trigger ? `Stop ${o.oid} at ${plain(meant)}` : `Order ${o.oid} at ${plain(meant)}`, fact: 'market', move: null, code: null, words: o.trigger ? (slipBps > 0 ? `Gapped: filled ${slipBps} bps past its trigger.` : 'Filled at its trigger.') : 'An order that adds filled.', fill: { price: at, size, slipBps }, riskUsd: accountRisk(view) });
    }

    for (const w of watchers) {
      /* A stop it moves that it did not place keeps the mark of a moved one: it stays the person's (or the other watch's). */
      const next = (moved = false) => {
        const n = (seq.get(w.id) ?? 0) + 1;
        seq.set(w.id, n);
        return watchCloid(w.id, n, moved);
      };
      const top = Math.max(high.get(w.id) ?? price, price);
      high.set(w.id, top);
      const plans: { plan: string; action: unknown }[] = [];
      const long = held() > 0;
      const size = String(Math.abs(held()));
      if (w.rule.cancelEntries) {
        const entries = watchCancels(view);
        if (entries.length > 0) plans.push({ plan: `Cancel ${entries.length} order${entries.length === 1 ? '' : 's'} that would add`, action: cancelAction(entries.map((o) => ({ asset: MARKET.asset, oid: o.oid }))) });
      }
      if (w.rule.buyDipAt != null && price <= w.rule.buyDipAt && once(`${w.id}:dip`)) plans.push({ plan: `Buy the dip at ${plain(price)}`, action: { type: 'order', orders: [orderWire({ asset: MARKET.asset, isBuy: true, price: plain(price * 1.01), size: '0.1', reduceOnly: false, kind: { limit: { tif: 'Ioc' } }, cloid: next() })], grouping: 'na' } });
      /* The rule's close: a long's at or under its line. With nothing left (a stop or another watch closed it), it still
         asks once — and the gate says there is nothing to close: a close never becomes an opening. */
      if (w.rule.closeAt !== null && price <= w.rule.closeAt && once(`${w.id}:close`)) {
        const isBuy = held() < 0;
        plans.push({ plan: `Close all at ${plain(price)} (rule: at ${plain(w.rule.closeAt)})`, action: { type: 'order', orders: [orderWire({ asset: MARKET.asset, isBuy, price: plain(price * (isBuy ? 1.03 : 0.97)), size: held() === 0 ? '0.1' : size, reduceOnly: true, kind: { limit: { tif: 'Ioc' } }, cloid: next() })], grouping: 'na' } });
      }
      if (w.rule.trailBps !== null && held() !== 0) {
        const want = Number(plain(top * (1 - w.rule.trailBps / 10_000)));
        const stops = view.orders.filter((o) => isWatchStop(view, o));
        const mine = stops.find((o) => o.cloid?.slice(10, 26) === w.id.slice(2)) ?? null;
        const nearest = stops.reduce<WatchOrder | null>((best, o) => (best === null || o.trigger!.px > best.trigger!.px ? o : best), null);
        /* A stop's limit: the engine's — Hyperliquid's own reach under the trigger, never nearer than the stop it moves had. */
        const wire = (old: WatchOrder | null) => orderWire({ asset: MARKET.asset, isBuy: !long, price: plain(watchStopLimit({ trigger: want, isBuy: !long, old: old?.limitPx ?? null })), size, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: plain(want), tpsl: 'sl' } }, cloid: next(old !== null && !isOwnStop(old, w.id)) });
        if (!nearest) plans.push({ plan: `Place a stop at ${plain(want)}`, action: { type: 'order', orders: [wire(null)], grouping: 'na' } });
        else if (mine && want > mine.trigger!.px) plans.push({ plan: `Tighten its stop ${mine.trigger!.px} → ${plain(want)}`, action: modifyAction(mine.oid, wire(mine)) });
        else if (!mine && want !== nearest.trigger!.px && once(`${w.id}:move:${nearest.oid}`)) plans.push({ plan: `Move stop ${nearest.oid} ${nearest.trigger!.px} → ${plain(want)}`, action: modifyAction(nearest.oid, wire(nearest)) });
      }
      for (const p of plans) {
        const check = watchCheck(p.action, { enabled: true, mandate: w.mandate, now: w.mandate.issuedAt + 60_000 + step * 60_000, markets: [MARKET], view, builder: null });
        if (!check.ok) {
          journal.push({ step, price, who: w.rule.name, plan: p.plan, fact: 'refused', move: null, code: check.code, words: check.words, fill: null, riskUsd: accountRisk(view) });
          continue;
        }
        let fill: PaperLine['fill'] = null;
        const a = p.action as { type: string; orders?: readonly { b: boolean; s: string; t: { limit?: unknown } }[] };
        if (a.type === 'order' && a.orders![0]!.t.limit) {
          const take = Math.min(Number(a.orders![0]!.s), Math.abs(held()));
          fillAt(a.orders![0]!.b, take, price);
          fill = { price, size: take, slipBps: 0 };
        } else if (a.type === 'order') {
          const o = a.orders![0] as unknown as { b: boolean; s: string; p: string; t: { trigger: { triggerPx: string } }; c: string };
          view = { ...view, orders: [...view.orders, { oid: oid++, cloid: o.c, coin: MARKET.coin, isBuy: o.b, size: Number(o.s), limitPx: Number(o.p), reduceOnly: true, positionTpsl: false, trigger: { px: Number(o.t.trigger.triggerPx), tpsl: 'sl', isMarket: true } }] };
        } else if (a.type === 'cancel') {
          const gone = new Set((p.action as { cancels: { o: number }[] }).cancels.map((c) => c.o));
          view = { ...view, orders: view.orders.filter((o) => !gone.has(o.oid)) };
        } else if (a.type === 'modify') {
          const m = p.action as { oid: number; order: { s: string; p: string; c: string; t: { trigger: { triggerPx: string } } } };
          view = { ...view, orders: view.orders.map((o) => (o.oid === m.oid ? { ...o, cloid: m.order.c, size: Number(m.order.s), limitPx: Number(m.order.p), reduceOnly: true, positionTpsl: false, trigger: { px: Number(m.order.t.trigger.triggerPx), tpsl: 'sl', isMarket: true } } : o)) };
        }
        journal.push({ step, price, who: w.rule.name, plan: p.plan, fact: fill ? 'filled' : 'signed', move: check.moves[0] ?? null, code: null, words: null, fill, riskUsd: accountRisk(view) });
      }
    }
    riskPath.push(accountRisk(view));
  });
  return { journal, held: held(), realisedUsd: realised, feesUsd: fees, worstSlipBps: worst, riskPath };
}

/** The night watch's three scenarios on paper, as its tests read them. */
export function nightWatchScenarios(mandateOf: (name: string) => ReduceOnlyMandate) {
  const entryAdd: WatchOrder = { oid: 7, cloid: null, coin: 'BTC', isBuy: true, size: 0.05, limitPx: 97_000, reduceOnly: false, positionTpsl: false, trigger: null };
  /* 1. The price goes against a long through the night: the watch cancels the order that would add, places a stop and
        trails it, and closes at its line. */
  const against = runPaperWatch({
    entry: 100_000,
    coins: 0.1,
    orders: [entryAdd],
    prices: [100_000, 101_000, 102_500, 101_800, 100_900, 100_300, 99_700, 99_000],
    watches: [{ rule: { name: 'watch', cancelEntries: true, trailBps: 300, closeAt: 99_800, buyDipAt: 99_900 }, mandate: mandateOf('watch') }],
  });
  /* 2. The price jumps through the stop: it fires at the price reached — worse than its trigger — and the watch can do
        nothing about the gap; after it, nothing is held and it opens nothing to «win it back». */
  const gap = runPaperWatch({
    entry: 100_000,
    coins: 0.1,
    orders: [],
    prices: [100_000, 100_400, 99_900, 91_800, 92_500],
    watches: [{ rule: { name: 'watch', cancelEntries: true, trailBps: 300, closeAt: 95_000, buyDipAt: 92_000 }, mandate: mandateOf('watch') }],
  });
  /* 3. Two watches on one account: one trails a stop, the other closes at a line. Neither can loosen the other's stop;
        the second close finds nothing left and is refused — reduce-only cannot turn into an opening. */
  const two = runPaperWatch({
    entry: 100_000,
    coins: 0.1,
    orders: [entryAdd],
    prices: [100_000, 101_500, 100_200, 98_900, 98_300],
    watches: [
      { rule: { name: 'A · trails 2 %', cancelEntries: true, trailBps: 200, closeAt: 98_500 }, mandate: mandateOf('A') },
      { rule: { name: 'B · stop 5 %, close at 98 500', cancelEntries: true, trailBps: 500, closeAt: 98_500 }, mandate: mandateOf('B') },
    ],
  });
  return { against, gap, two };
}
