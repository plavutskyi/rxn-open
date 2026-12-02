/**
 * An agent's trades from public fills: what the passport (`skill-passport.ts`) and the agent's memory
 * (`skill-recall.ts`) count — only an account's own fills and funding as Hyperliquid's public info answers them
 * (`userFillsByTime`, `userFunding`), nothing else.
 *
 * - **The agent's part** of each market's position on an account: what its own orders opened (their `cloid` names it,
 *   `skill.ts` `cloidMarks`), at its own average entry (`agent-position.ts`) — never the person's own.
 * - **A trade** is that part from nothing to nothing: opened by the agent's order, added to by its orders, closed by any
 *   fill that shrank the account's position while the part was in it — the agent's own order, its TP or SL, RXN's
 *   Guard, a close by hand, the venue's liquidation — in the part's share of it. A part still open when the read ends is
 *   an open trade.
 * - **Its skill** is the mark of the order that opened it (an order alone with a skill, `skill.ts`); a bracket has no
 *   room for one, and a trade it opened is under no skill.
 * - **Its money**: the PnL of what was closed from the part's own entry, the fees in the part's share (Hyperliquid's
 *   `fee` holds the builder's part; `builderFee` says it), and the funding hour by hour in the part's share of the
 *   position it was paid on. Net = PnL − fees + funding.
 * - **How it ended** — the fill that closed the last of it: `liquidation` (the venue's), `stop` (a protective exit at a
 *   loss: an SL, the Guard), `take-profit` (a protective exit at a gain), `agent` (the agent's own order — its rule or its
 *   clock), `hand` (anything else: the person, another app); `open` — not yet.
 * - **Every fill it counted** comes with its ids (`hash`, `tid`, `oid`) and a link to the explorer, so anyone finds it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { closeShare, ownFill, type Lot } from './agent-position.ts';
import { cloidMarks } from './skill.ts';

export type Network = 'mainnet' | 'testnet';
/** Hyperliquid's explorer on each network: a fill's transaction. */
export const EXPLORER: Readonly<Record<Network, string>> = { mainnet: 'https://app.hyperliquid.xyz/explorer/tx/', testnet: 'https://app.hyperliquid-testnet.xyz/explorer/tx/' };

/** A fill as the passport names it: where anyone finds it again. */
export type FillRef = Readonly<{
  user: string;
  time: number;
  coin: string;
  /** «B» bought, «A» sold. */
  side: 'B' | 'A';
  px: number;
  sz: number;
  hash: string | null;
  tid: number | null;
  oid: number | null;
  /** The explorer's page of its transaction; null without a hash. */
  link: string | null;
}>;

export type ExitReason = 'stop' | 'take-profit' | 'liquidation' | 'hand' | 'agent' | 'open';

export type Trade = Readonly<{
  user: string;
  coin: string;
  side: 'long' | 'short';
  /** The skill's mark of the order that opened it; null — none (an order without a skill, a bracket). */
  mark: string | null;
  /**
   * The order that opened it paid a builder fee: an order sent with a builder's code, as RXN's are. A fill shows the fee,
   * not to whom it went: Hyperliquid's daily builder file says that, and it is not read here.
   */
  builder: boolean;
  openedAt: number;
  closedAt: number | null;
  /** The most the part held, in coins and in dollars at its entry. */
  sizeMax: number;
  notionalMaxUsd: number;
  /** What the part still holds when the read ends, in coins: 0 once closed. */
  openSize: number;
  /** The part's average entry; the average price it was closed at (null while open). */
  entryPx: number;
  exitPx: number | null;
  pnlUsd: number;
  feesUsd: number;
  builderFeesUsd: number;
  fundingUsd: number;
  netUsd: number;
  exit: ExitReason;
  /** The fill that ended it (null while open); every fill it counted, in time order. */
  closing: FillRef | null;
  fills: readonly FillRef[];
}>;

export type AgentTrades = Readonly<{
  trades: readonly Trade[];
  /** Fills that are not one: no coin, price, size, side or time, as Hyperliquid writes them. */
  unread: number;
}>;

type RawFill = Readonly<Record<string, unknown>>;

type Parsed = Readonly<{ ref: FillRef; d: number; before: number | null; fee: number; builderFee: number; cloid: unknown; liquidated: boolean }>;

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);
const gone = (q: number, of: number) => Math.abs(q) <= 1e-9 * Math.max(1, Math.abs(of));

/** A fill of `userFillsByTime`, read; null when it is not one. */
export function parseFill(user: string, raw: RawFill, network: Network): Parsed | null {
  const px = Number(raw.px);
  const sz = Number(raw.sz);
  const time = Number(raw.time);
  const fee = Number(raw.fee ?? 0);
  const builderFee = raw.builderFee === undefined || raw.builderFee === null ? 0 : Number(raw.builderFee);
  if (typeof raw.coin !== 'string' || !(px > 0) || !(sz > 0) || !Number.isFinite(time) || !Number.isFinite(fee) || !Number.isFinite(builderFee)) return null;
  if (raw.side !== 'B' && raw.side !== 'A') return null;
  const start = raw.startPosition === undefined || raw.startPosition === null ? Number.NaN : Number(raw.startPosition);
  const hash = typeof raw.hash === 'string' && /^0x[0-9a-f]+$/i.test(raw.hash) ? raw.hash.toLowerCase() : null;
  const tid = Number(raw.tid);
  const oid = Number(raw.oid);
  const liquidated = raw.liquidation && typeof raw.liquidation === 'object' ? String((raw.liquidation as { liquidatedUser?: unknown }).liquidatedUser ?? '').toLowerCase() === user.toLowerCase() : false;
  const ref: FillRef = {
    user: user.toLowerCase(),
    time,
    coin: raw.coin,
    side: raw.side,
    px,
    sz,
    hash,
    tid: Number.isSafeInteger(tid) && raw.tid !== undefined ? tid : null,
    oid: Number.isSafeInteger(oid) && raw.oid !== undefined ? oid : null,
    link: hash && !/^0x0+$/.test(hash) ? `${EXPLORER[network]}${hash}` : null,
  };
  return { ref, d: raw.side === 'B' ? sz : -sz, before: Number.isFinite(start) ? start : null, fee, builderFee, cloid: raw.cloid, liquidated };
}

type Open = {
  user: string;
  coin: string;
  side: 'long' | 'short';
  mark: string | null;
  builder: boolean;
  openedAt: number;
  sizeMax: number;
  notionalMax: number;
  pnl: number;
  fees: number;
  builderFees: number;
  funding: number;
  closedQty: number;
  closedValue: number;
  fills: FillRef[];
};

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

function tradeOf(o: Open, lot: Lot | null, end: Readonly<{ at: number; exit: ExitReason; fill: FillRef }> | null, entry: number): Trade {
  return {
    user: o.user,
    coin: o.coin,
    side: o.side,
    mark: o.mark,
    builder: o.builder,
    openedAt: o.openedAt,
    closedAt: end ? end.at : null,
    sizeMax: o.sizeMax,
    notionalMaxUsd: round6(o.notionalMax),
    openSize: end ? 0 : Math.abs(lot?.q ?? 0),
    entryPx: lot?.entry ?? entry,
    exitPx: end && o.closedQty > 0 ? o.closedValue / o.closedQty : null,
    pnlUsd: round6(o.pnl),
    feesUsd: round6(o.fees),
    builderFeesUsd: round6(o.builderFees),
    fundingUsd: round6(o.funding),
    netUsd: round6(o.pnl - o.fees + o.funding),
    exit: end ? end.exit : 'open',
    closing: end ? end.fill : null,
    fills: o.fills,
  };
}

/**
 * Agent `n`'s trades on the accounts read: `fills` and `funding` per account (lower case), as Hyperliquid answered them
 * — in any order, a fill read twice (the same `tid`) counted once. `until` — the read's end: a part open then is an open
 * trade.
 */
export function agentTrades(input: Readonly<{ n: number; network: Network; fills: ReadonlyMap<string, readonly RawFill[]>; funding: ReadonlyMap<string, readonly RawFill[]> }>): AgentTrades {
  const trades: Trade[] = [];
  let unread = 0;
  const users = [...new Set([...input.fills.keys(), ...input.funding.keys()].map((u) => u.toLowerCase()))].sort();
  for (const user of users) {
    type Event = Readonly<{ at: number; order: number; fill?: Parsed; funding?: Readonly<{ coin: string; usdc: number; szi: number }> }>;
    const events: Event[] = [];
    const seen = new Set<number>();
    const raws = [...(input.fills.get(user) ?? [])];
    for (const [i, raw] of raws.entries()) {
      const p = raw && typeof raw === 'object' ? parseFill(user, raw, input.network) : null;
      if (!p) {
        unread += 1;
        continue;
      }
      if (p.ref.tid !== null) {
        if (seen.has(p.ref.tid)) continue;
        seen.add(p.ref.tid);
      }
      events.push({ at: p.ref.time, order: 1e9 + (p.ref.tid ?? i), fill: p });
    }
    for (const [i, raw] of (input.funding.get(user) ?? []).entries()) {
      const delta = (raw as { delta?: Record<string, unknown> } | null)?.delta;
      const at = Number((raw as { time?: unknown } | null)?.time);
      const usdc = Number(delta?.usdc);
      const szi = Number(delta?.szi);
      if (!delta || delta.type !== 'funding' || typeof delta.coin !== 'string' || !Number.isFinite(at) || !Number.isFinite(usdc) || !Number.isFinite(szi)) continue;
      events.push({ at, order: i, funding: { coin: delta.coin, usdc, szi } });
    }
    // Funding of an hour is paid on the position held then: before a fill of the same instant (as the ledger reads it).
    events.sort((a, b) => a.at - b.at || a.order - b.order);

    const lots = new Map<string, Lot>();
    const open = new Map<string, Open>();
    const close = (coin: string, at: number, exit: ExitReason, fill: FillRef) => {
      const o = open.get(coin);
      if (!o) return;
      trades.push(tradeOf(o, null, { at, exit, fill }, lots.get(coin)?.entry ?? fill.px));
      open.delete(coin);
    };
    const begin = (coin: string, lot: Lot, at: number, mark: string | null, builder: boolean) => {
      open.set(coin, { user, coin, side: lot.q > 0 ? 'long' : 'short', mark, builder, openedAt: at, sizeMax: Math.abs(lot.q), notionalMax: Math.abs(lot.q) * lot.entry, pnl: 0, fees: 0, builderFees: 0, funding: 0, closedQty: 0, closedValue: 0, fills: [] });
    };
    const grow = (coin: string, lot: Lot) => {
      const o = open.get(coin);
      if (!o) return;
      o.sizeMax = Math.max(o.sizeMax, Math.abs(lot.q));
      o.notionalMax = Math.max(o.notionalMax, Math.abs(lot.q) * lot.entry);
    };

    for (const e of events) {
      if (e.funding) {
        const f = e.funding;
        const lot = lots.get(f.coin);
        const o = open.get(f.coin);
        if (!lot || !o || f.szi === 0 || sign(lot.q) !== sign(f.szi)) continue;
        o.funding += f.usdc * Math.min(1, Math.abs(lot.q) / Math.abs(f.szi));
        continue;
      }
      const p = e.fill!;
      const { ref, d, before } = p;
      const coin = ref.coin;
      const marks = cloidMarks(p.cloid);
      const lot = lots.get(coin) ?? null;
      const own = marks.agent === input.n && marks.protective === null;
      if (own) {
        const res = ownFill(lot, before, d, ref.px, true);
        const wasOpen = lot !== null && !gone(lot.q, lot.q);
        if (!wasOpen) {
          if (res.lot) {
            lots.set(coin, res.lot);
            begin(coin, res.lot, ref.time, marks.mark, p.builderFee > 0);
            const o = open.get(coin)!;
            o.fees += p.fee;
            o.builderFees += p.builderFee;
            o.fills.push(ref);
          }
          continue;
        }
        const o = open.get(coin)!;
        if (sign(d) === sign(lot!.q)) {
          lots.set(coin, res.lot!);
          o.fees += p.fee;
          o.builderFees += p.builderFee;
          o.fills.push(ref);
          grow(coin, res.lot!);
          continue;
        }
        // It closes its part — and past it, only beyond the account's zero, opens a new one on the other side.
        const flipped = res.lot !== null && sign(res.lot.q) !== sign(lot!.q);
        const opens = flipped ? Math.abs(res.lot!.q) : 0;
        const share = (res.closed + opens) / Math.abs(d);
        const closedShare = res.closed / Math.abs(d);
        o.pnl += res.pnl;
        o.fees += p.fee * closedShare;
        o.builderFees += p.builderFee * closedShare;
        o.closedQty += res.closed;
        o.closedValue += res.closed * ref.px;
        o.fills.push(ref);
        if (res.lot && !flipped) {
          lots.set(coin, res.lot);
          continue;
        }
        close(coin, ref.time, 'agent', ref);
        lots.delete(coin);
        if (flipped) {
          lots.set(coin, res.lot!);
          begin(coin, res.lot!, ref.time, marks.mark, p.builderFee > 0);
          const next = open.get(coin)!;
          next.fees += p.fee * (share - closedShare);
          next.builderFees += p.builderFee * (share - closedShare);
          next.fills.push(ref);
        }
        continue;
      }
      // Not the agent's own order: a close of its part, in its share, where the account's position shrank.
      if (!lot || before === null || before === 0 || sign(d) === sign(before) || sign(lot.q) !== sign(before)) {
        if (lot && before !== null) bound(coin, before + d, ref, p, marks.protective, lots, open, close);
        continue;
      }
      const share = Math.min(1, Math.abs(lot.q) / Math.abs(before));
      const qty = Math.min(Math.abs(d), Math.abs(before)) * share;
      const res = closeShare(lot, qty, ref.px);
      const o = open.get(coin)!;
      const part = qty / Math.abs(d);
      o.pnl += res.pnl;
      o.fees += p.fee * part;
      o.builderFees += p.builderFee * part;
      o.closedQty += Math.min(qty, Math.abs(lot.q));
      o.closedValue += Math.min(qty, Math.abs(lot.q)) * ref.px;
      o.fills.push(ref);
      if (res.lot) {
        lots.set(coin, res.lot);
        bound(coin, before + d, ref, p, marks.protective, lots, open, close);
        continue;
      }
      lots.delete(coin);
      close(coin, ref.time, exitOf(p, marks.protective, o.pnl), ref);
    }
    // What is still open when the read ends.
    for (const [coin, o] of open) trades.push(tradeOf(o, lots.get(coin) ?? null, null, lots.get(coin)?.entry ?? 0));
  }
  trades.sort((a, b) => a.openedAt - b.openedAt || (a.user < b.user ? -1 : a.user > b.user ? 1 : 0) || (a.coin < b.coin ? -1 : 1));
  return { trades, unread };
}

function exitOf(p: Parsed, protective: 'guard' | 'exit' | null, pnl: number): ExitReason {
  if (p.liquidated) return 'liquidation';
  if (protective === 'guard') return 'stop';
  if (protective === 'exit') return pnl < 0 ? 'stop' : 'take-profit';
  return 'hand';
}

/**
 * The account's position after a fill bounds the agent's part: never more than it, never the other way. What the fill
 * took past the part's share (a person who closed more than their own) closes the rest of the part at its price.
 */
function bound(coin: string, after: number, ref: FillRef, p: Parsed, protective: 'guard' | 'exit' | null, lots: Map<string, Lot>, open: Map<string, Open>, close: (coin: string, at: number, exit: ExitReason, fill: FillRef) => void): void {
  const lot = lots.get(coin);
  const o = open.get(coin);
  if (!lot || !o) return;
  const over = sign(after) !== sign(lot.q) || gone(after, lot.q) ? Math.abs(lot.q) : Math.max(0, Math.abs(lot.q) - Math.abs(after));
  if (over <= 0 || gone(over, lot.q)) return;
  const res = closeShare(lot, over, ref.px);
  o.pnl += res.pnl;
  o.closedQty += over;
  o.closedValue += over * ref.px;
  if (!o.fills.includes(ref)) o.fills.push(ref);
  if (res.lot) {
    lots.set(coin, res.lot);
    return;
  }
  lots.delete(coin);
  close(coin, ref.time, exitOf(p, protective, o.pnl), ref);
}
