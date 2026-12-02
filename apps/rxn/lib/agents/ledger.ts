/**
 * What an agent did in a week, and what its creator earned — from real fills on Hyperliquid only.
 *
 * - **An agent's fill** is a fill of an account that ran it (a signed run, `sign.ts`) within that run's days, whose `cloid`
 *   names the agent (`tag.ts`): the orders the person's own agent opened for it. The person's own trades by hand carry
 *   no such tag and count for nobody.
 * - **Results** — fills, volume, PnL after every fee (Hyperliquid's `closedPnl` less its `fee`, which holds the builder's
 *   part) and the budgets at work — count every such fill: they rank the agent, and nothing is paid from them.
 * - **The creator's share** — of the RXN fee those fills paid, and **only fills RXN was paid for certain**: those in
 *   Hyperliquid's builder file (the partners' rule, `../partners/ledger.ts`); a tagged fill the file does not show is
 *   listed as uncredited. Never from the creator's own account: running one's own agent is no rebate. RXN's own (house)
 *   agents earn nobody.
 *
 * The week's lines go into the partners' statement (`../partners/books.ts`): one ledger, one minimum, one «Mark as paid».
 *
 * **The passport** (`passport.ts`) reads more of the same fills, and changes none of the above: the fills that
 * closed the agent's positions without its tag (a close by hand or by the person's agent, a stop, the Guard, a
 * liquidation) in the share of the position the agent held, the funding on that share, the run of its net PnL fill by
 * fill (its deepest fall), its stops and liquidations, and how far each taker order walked the book. What it counts
 * ranks the agent and pays nobody: the creator's share stays the tagged fills' RXN fee, from the builder file only.
 *
 * Nothing here pays. Pure. Relative imports only: `node --test` and `apps/rxn-partners` import this module directly.
 */

import type { WeekLine, Window } from '../partners/ledger.ts';
import { AGENT } from './rules.ts';
import type { Listing } from './listing.ts';
import { agentOfCloid, protectiveOf } from './tag.ts';
import { closeShare, notionalOf, ownFill, type Lot } from '../../engine/agent-position.ts';

const MICRO = 1_000_000;

/** A person's run of an agent, as signed. */
export type Run = Readonly<{ agent: string; account: string; lossUsd: number; from: number; until: number }>;

/** One of the account's own fills, in whole micro-USDC — as `userFillsByTime` answers it. */
export type AgentFill = Readonly<{
  user: string;
  at: number;
  coin: string;
  px: number;
  sz: number;
  cloid: string | null;
  notionalMicro: number;
  /** Everything the fill paid, the builder's part with it. */
  feeMicro: number;
  builderFeeMicro: number;
  /** Signed. */
  closedPnlMicro: number;
  /**
   * What the passport reads too, as Hyperliquid writes it on the fill; absent on a fill read before it, which
   * then counts as before — its own fill only.
   */
  oid?: number | null;
  /** «B» bought, «A» sold. */
  side?: 'B' | 'A' | null;
  /** The account's position on the market before this fill, signed, in coins. */
  startPosition?: number | null;
  /** It took the book's liquidity. */
  crossed?: boolean | null;
  /** A fill of this account's own liquidation. */
  liquidation?: boolean | null;
  /** The trade's id — both sides of a match carry it (the arena). */
  tid?: number | null;
}>;

/** An hour's funding of an account on a market, as `userFunding` answers it, in whole micro-USDC: received above zero. */
export type AgentFunding = Readonly<{ user: string; at: number; coin: string; usdcMicro: number; /** The account's position then, signed, in coins. */ szi: number }>;

/**
 * What the passport counts of an agent's week — every figure from fills and funding on Hyperliquid:
 *
 * - **fills** — its own orders' fills and the fills that closed its positions (`closes` of them);
 * - **netMicro** — PnL after every fee and funding: the closed PnL of those fills (a close's, in the agent's share of
 *   the position), less what they paid, plus the funding on its share; `feesMicro` and `fundingMicro` of it apart;
 * - **highMicro**, **lowMicro**, **drawdownMicro** — the week's run of that net PnL from zero, fill by fill: its top, its
 *   bottom, its deepest fall from a top — so weeks add up to the whole record's (`passport.ts`);
 * - **stops** and **liquidations** — orders that closed its position: a protective exit at a loss or the Guard; the
 *   venue's liquidation of the account;
 * - **slip** — taker orders by how far their average price walked past their best fill, `[tenths of a bp, orders]`;
 * - **accounts** at work in the week, and of them **unread** — not read from Hyperliquid, so not counted;
 * - **firstAt**, **lastAt** — its first and last fill counted.
 */
export type PassportWeek = Readonly<{
  fills: number;
  closes: number;
  netMicro: number;
  feesMicro: number;
  fundingMicro: number;
  highMicro: number;
  lowMicro: number;
  drawdownMicro: number;
  stops: number;
  liquidations: number;
  slip: readonly (readonly [number, number])[];
  accounts: number;
  unread: number;
  firstAt: number | null;
  lastAt: number | null;
}>;

/** The most a taker order's slippage is kept at, in tenths of a basis point: 1 000 bps. */
export const SLIP_MAX_TENTHS = 10_000;

/** An agent's week. */
export type AgentLine = Readonly<{
  agent: string;
  /** The creator's wallet; null for a house agent. */
  creator: string | null;
  shareBps: number;
  /** Runs at work in the week, and the accounts that filled. */
  runs: number;
  runners: number;
  trades: number;
  volumeMicro: number;
  /** RXN fees of credited fills from runners other than the creator. */
  feesMicro: number;
  earnedMicro: number;
  uncreditedMicro: number;
  /** Signed: PnL after every fee, of every fill of the agent's runs. */
  pnlMicro: number;
  /** The budgets of the runs at work, summed. */
  budgetMicro: number;
  /** What the passport counts of the week; absent on a week made before it. */
  passport?: PassportWeek;
}>;

const whole = (n: number) => Number.isSafeInteger(n);

/**
 * Every agent's week. `inFile` says whether a fill is in the builder file — the job matches each against the file's
 * fills of the week, once.
 */
export function agentLines(
  input: Readonly<{
    week: Window;
    listings: readonly Listing[];
    runs: readonly Run[];
    /** The run accounts' fills: tagged, and (for the passport) the ones on the markets their agents traded — from before the week too, so a position opened earlier is known. */
    fills: readonly AgentFill[];
    inFile: (fill: AgentFill) => boolean;
    /** The run accounts' funding. */
    funding?: readonly AgentFunding[];
    /** Run accounts not read this week: their fills are not counted, and the passport says how many. */
    unread?: readonly string[];
    /**
     * Each fill the passport counts for an agent (the arena's feed): its own order's (`close: false`, all of
     * it) or a close of its part (`close: true`, in `share`). Told only; nothing it does changes a line.
     */
    taken?: (agent: string, fill: AgentFill, share: number, close: boolean) => void;
    /** The passport's basis (`attribute`): the venue's, unless said. */
    basis?: 'venue' | 'own';
  }>,
): readonly AgentLine[] {
  const { week } = input;
  const byN = new Map(input.listings.map((l) => [l.n, l]));
  const acc = new Map<string, { listing: Listing; runs: number; runners: Set<string>; trades: number; volume: number; fees: number; uncredited: number; pnl: number; budget: number }>();
  const lineOf = (listing: Listing) => {
    const had = acc.get(listing.id);
    if (had) return had;
    const made = { listing, runs: 0, runners: new Set<string>(), trades: 0, volume: 0, fees: 0, uncredited: 0, pnl: 0, budget: 0 };
    acc.set(listing.id, made);
    return made;
  };
  const known = new Set(input.listings.map((l) => l.id));
  for (const r of input.runs) {
    if (!known.has(r.agent) || r.from >= week.toMs || r.until <= week.fromMs) continue;
    const a = lineOf(input.listings.find((l) => l.id === r.agent)!);
    a.runs += 1;
    a.budget += Math.round(r.lossUsd * MICRO);
  }
  for (const f of input.fills) {
    if (f.at < week.fromMs || f.at >= week.toMs) continue;
    const n = agentOfCloid(f.cloid);
    const listing = n === null ? undefined : byN.get(n);
    if (!listing) continue;
    const user = f.user.toLowerCase();
    if (!input.runs.some((r) => r.agent === listing.id && r.account.toLowerCase() === user && r.from <= f.at && f.at < r.until)) continue;
    if (![f.notionalMicro, f.feeMicro, f.builderFeeMicro, f.closedPnlMicro].every(whole) || f.builderFeeMicro < 0 || f.notionalMicro < 0) continue;
    const a = lineOf(listing);
    a.runners.add(user);
    a.trades += 1;
    a.volume += f.notionalMicro;
    a.pnl += f.closedPnlMicro - f.feeMicro;
    if (listing.creator === null || listing.creator === user || f.builderFeeMicro === 0) continue;
    if (input.inFile(f)) a.fees += f.builderFeeMicro;
    else a.uncredited += f.builderFeeMicro;
  }
  const passports = passportsOf(input, byN);
  return [...acc.values()]
    .sort((x, y) => (x.listing.id < y.listing.id ? -1 : 1))
    .map((a) => {
      const shareBps = a.listing.creator === null ? 0 : AGENT.creatorShareBps;
      return {
        agent: a.listing.id,
        creator: a.listing.creator,
        shareBps,
        runs: a.runs,
        runners: a.runners.size,
        trades: a.trades,
        volumeMicro: a.volume,
        feesMicro: a.fees,
        earnedMicro: Math.floor((a.fees * shareBps) / 10_000),
        uncreditedMicro: a.uncredited,
        pnlMicro: a.pnl,
        budgetMicro: a.budget,
        passport: passports(a.listing.id),
      };
    });
}

type Tally = {
  fills: number;
  closes: number;
  net: number;
  fees: number;
  funding: number;
  high: number;
  low: number;
  drawdown: number;
  stops: Set<string>;
  liquidations: Set<string>;
  orders: Map<string, { side: 1 | -1; best: number; value: number; size: number }>;
  firstAt: number | null;
  lastAt: number | null;
};

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);
/** A position so small it is gone: what floating point leaves of a whole close. */
const gone = (q: number, of: number) => Math.abs(q) <= 1e-9 * Math.max(1, Math.abs(of));

/**
 * Each account's position per market, agent by agent (`user|coin` → agent → its part): what its own fills opened, at
 * its own entry on the `own` basis. What is not an agent's is the person's own.
 */
export type Book = Map<string, Map<string, Lot>>;

/**
 * The agents' positions an account holds on one market, and how the account's own position bounds them: never more
 * than it, never the other way. What is left over is the person's own.
 */
function bound(held: Map<string, Lot>, after: number): void {
  let total = 0;
  for (const [id, lot] of held) {
    if (sign(lot.q) !== sign(after) || gone(lot.q, after)) held.delete(id);
    else total += Math.abs(lot.q);
  }
  if (total > Math.abs(after)) for (const [id, lot] of held) held.set(id, { ...lot, q: (lot.q * Math.abs(after)) / total });
}

/** The agents holding a position of the account's side, each with its share of it. */
function sharesOf(held: Map<string, Lot> | undefined, position: number): readonly (readonly [string, number])[] {
  if (!held || position === 0) return [];
  const same = [...held].filter(([, lot]) => sign(lot.q) === sign(position));
  const total = same.reduce((a, [, lot]) => a + Math.abs(lot.q), 0);
  const scale = total > Math.abs(position) ? Math.abs(position) / total : 1;
  return same.map(([id, lot]) => [id, (Math.abs(lot.q) * scale) / Math.abs(position)] as const);
}

/** A fill or an hour of funding as counted for an agent: what it gave it, in micro-USDC. */
export type Attributed = Readonly<{
  agent: string;
  user: string;
  fill?: AgentFill;
  funding?: AgentFunding;
  /** A fill: the PnL of what it closed of the agent's part (or the venue's closedPnl in its share); an hour: the funding. */
  pnlMicro: number;
  /** A fill: what it paid, in the agent's share. */
  feeMicro: number;
  /** The agent's share of the fill (or of the position the hour was paid on). */
  share: number;
  /** A fill without its tag that closed its part. */
  close: boolean;
}>;

export type AttributeInput = Readonly<{
  week: Window;
  listings: readonly Listing[];
  runs: readonly Run[];
  fills: readonly AgentFill[];
  funding?: readonly AgentFunding[];
  /**
   * `venue` (the passport's): an agent's own fill takes Hyperliquid's closed PnL whole, a close without its tag
   * its share of it — only inside its runs. `own` (the arena's): the PnL from the agent's own entry, never more
   * than its part (`engine/agent-position.ts`), and the closes of a part a run opened count after the run too.
   */
  basis?: 'venue' | 'own';
  /** The positions to start from (a read that goes on from where it stopped), changed in place; a fresh one otherwise. */
  book?: Book;
  on: (a: Attributed) => void;
  /** On the `own` basis, inside a run: after each change of an agent's parts on an account, what they hold now, dollars. */
  exposed?: (agent: string, user: string, at: number, notional: number) => void;
  /**
   * On the `own` basis: an order of the agent that closed more of the account's position than the agent's own part held
   * — the rest was the person's, or a part of the agent's this read never saw opened.
   */
  beyond?: (agent: string, user: string, fill: AgentFill) => void;
}>;

/**
 * The run accounts' fills and funding in time order, each account's positions per market followed agent by agent —
 * what an agent's own fills opened, what any fill closed of it — each counted fill and hour handed to `on`. Returns the
 * positions it ended with.
 *
 * A fill without the agent's tag that shrinks the account's position closes each agent's part of it in its share
 * (`startPosition` says the whole); of its fee the agent pays the share of the fill that closed its part. Funding goes
 * by the same share, hour by hour. A fill that adds to the account's position without a tag is the person's own.
 */
export function attribute(input: AttributeInput): Book {
  const { week } = input;
  const own = input.basis === 'own';
  const byN = new Map(input.listings.map((l) => [l.n, l]));
  const runsOf = new Map<string, Run[]>();
  for (const r of input.runs) {
    const key = `${r.agent}|${r.account.toLowerCase()}`;
    runsOf.set(key, [...(runsOf.get(key) ?? []), { ...r, account: r.account.toLowerCase() }]);
  }
  const inWeek = (at: number) => at >= week.fromMs && at < week.toMs;
  const inRun = (agent: string, user: string, at: number) => inWeek(at) && (runsOf.get(`${agent}|${user}`) ?? []).some((r) => r.from <= at && at < r.until);
  /** What counts for an agent's part: inside its run — or, on the own basis, a part a counted run opened, in the week. */
  const counts = (agent: string, user: string, at: number, lot: Lot | undefined) => inRun(agent, user, at) || (own && inWeek(at) && lot?.counted === true);
  const positions: Book = input.book ?? new Map();
  const lastPx = new Map<string, number>();
  const expose = (agent: string, user: string, at: number) => {
    if (!own || !input.exposed || !inRun(agent, user, at)) return;
    let notional = 0;
    for (const [key, held] of positions) {
      if (!key.startsWith(`${user}|`)) continue;
      const lot = held.get(agent);
      if (lot) notional += notionalOf(lot, lastPx.get(key) ?? lot.entry);
    }
    input.exposed(agent, user, at, notional);
  };

  type Event = Readonly<{ at: number; order: number; fill?: AgentFill; funding?: AgentFunding }>;
  const events: Event[] = [
    ...(input.funding ?? []).map((funding, i) => ({ at: funding.at, order: i, funding })),
    ...input.fills.map((fill, i) => ({ at: fill.at, order: 1e9 + i, fill })),
  ];
  // Funding of an hour is paid on the position held then: before a fill of the same instant.
  events.sort((a, b) => a.at - b.at || a.order - b.order);

  for (const e of events) {
    if (e.at >= week.toMs) continue;
    if (e.funding) {
      const f = e.funding;
      const user = f.user.toLowerCase();
      if (!whole(f.usdcMicro) || !Number.isFinite(f.szi)) continue;
      const held = positions.get(`${user}|${f.coin}`);
      for (const [agent, share] of sharesOf(held, f.szi)) {
        if (!counts(agent, user, f.at, held?.get(agent))) continue;
        input.on({ agent, user, funding: f, pnlMicro: Math.round(f.usdcMicro * share), feeMicro: 0, share, close: false });
      }
      continue;
    }
    const f = e.fill!;
    if (![f.notionalMicro, f.feeMicro, f.builderFeeMicro, f.closedPnlMicro].every(whole) || f.builderFeeMicro < 0 || f.notionalMicro < 0) continue;
    const user = f.user.toLowerCase();
    const key = `${user}|${f.coin}`;
    const held = positions.get(key) ?? new Map<string, Lot>();
    positions.set(key, held);
    lastPx.set(key, f.px);
    const d = f.side === 'B' ? f.sz : f.side === 'A' ? -f.sz : 0;
    const before = typeof f.startPosition === 'number' && Number.isFinite(f.startPosition) ? f.startPosition : null;
    const n = agentOfCloid(f.cloid);
    const mine = n === null ? undefined : byN.get(n);
    if (mine && (!own || d === 0)) {
      // The venue's basis — or a fill read before the passport, with no side: its own, whole.
      const lot = held.get(mine.id);
      held.set(mine.id, { q: (lot?.q ?? 0) + d, entry: lot?.entry ?? f.px, counted: lot?.counted ?? false });
      if (inRun(mine.id, user, f.at)) input.on({ agent: mine.id, user, fill: f, pnlMicro: f.closedPnlMicro, feeMicro: f.feeMicro, share: 1, close: false });
    } else if (mine) {
      const lot = held.get(mine.id);
      const run = inRun(mine.id, user, f.at);
      if (before !== null && before !== 0 && sign(d) !== sign(before) && Math.abs(d) > Math.abs(lot?.q ?? 0) * (1 + 1e-9)) input.beyond?.(mine.id, user, f);
      const res = ownFill(lot, before, d, f.px, run);
      if (res.lot) held.set(mine.id, res.lot);
      else held.delete(mine.id);
      if (run) input.on({ agent: mine.id, user, fill: f, pnlMicro: Math.round(res.pnl * MICRO), feeMicro: f.feeMicro, share: 1, close: false });
      else if (res.closed > 0 && lot?.counted && inWeek(f.at)) {
        const part = res.closed / Math.abs(d);
        input.on({ agent: mine.id, user, fill: f, pnlMicro: Math.round(res.pnl * MICRO), feeMicro: Math.round(f.feeMicro * part), share: part, close: false });
      }
      expose(mine.id, user, f.at);
    } else if (before !== null && d !== 0 && before !== 0 && sign(d) !== sign(before)) {
      const closed = Math.min(Math.abs(d), Math.abs(before));
      for (const [agent, share] of sharesOf(held, before)) {
        const lot = held.get(agent)!;
        if (!own) {
          held.set(agent, { ...lot, q: sign(before) * Math.max(0, share * Math.abs(before) - closed * share) });
          if (inRun(agent, user, f.at)) input.on({ agent, user, fill: f, pnlMicro: Math.round(f.closedPnlMicro * share), feeMicro: Math.round(f.feeMicro * ((closed * share) / Math.abs(d))), share, close: true });
          continue;
        }
        const qty = closed * share;
        const res = closeShare(lot, qty, f.px);
        if (res.lot) held.set(agent, res.lot);
        else held.delete(agent);
        if (counts(agent, user, f.at, lot)) input.on({ agent, user, fill: f, pnlMicro: Math.round(res.pnl * MICRO), feeMicro: Math.round(f.feeMicro * (qty / Math.abs(d))), share: qty / Math.abs(d), close: true });
        expose(agent, user, f.at);
      }
    }
    if (before !== null && d !== 0) bound(held, before + d);
  }
  return positions;
}

/**
 * The passport's week of every agent, on the venue's basis: what `attribute` counts, added up agent by agent —
 * its fills and closes, the run of its net PnL fill by fill (its deepest fall), its stops and liquidations, and how far
 * each taker order walked the book. What a fill counts only inside a run of that agent on that account, in the week.
 */
function passportsOf(input: Parameters<typeof agentLines>[0], byN: ReadonlyMap<number, Listing>): (agent: string) => PassportWeek {
  const { week } = input;
  const tallies = new Map<string, Tally>();
  const tally = (agent: string): Tally => {
    const had = tallies.get(agent);
    if (had) return had;
    const made: Tally = { fills: 0, closes: 0, net: 0, fees: 0, funding: 0, high: 0, low: 0, drawdown: 0, stops: new Set(), liquidations: new Set(), orders: new Map(), firstAt: null, lastAt: null };
    tallies.set(agent, made);
    return made;
  };
  const step = (t: Tally, delta: number) => {
    t.net += delta;
    t.high = Math.max(t.high, t.net);
    t.low = Math.min(t.low, t.net);
    t.drawdown = Math.max(t.drawdown, t.high - t.net);
  };
  attribute({
    week,
    listings: [...byN.values()],
    runs: input.runs,
    fills: input.fills,
    funding: input.funding,
    basis: input.basis,
    on: (a) => {
      const t = tally(a.agent);
      if (a.funding) {
        t.funding += a.pnlMicro;
        step(t, a.pnlMicro);
        return;
      }
      const f = a.fill!;
      t.fills += 1;
      if (a.close) t.closes += 1;
      t.fees += a.feeMicro;
      step(t, a.pnlMicro - a.feeMicro);
      const order = `${a.user}|${typeof f.oid === 'number' ? f.oid : `${f.coin}@${f.at}`}`;
      if (f.liquidation === true) t.liquidations.add(order);
      else {
        const kind = protectiveOf(f.cloid);
        if (kind === 'guard' || (kind === 'exit' && f.closedPnlMicro < 0)) t.stops.add(order);
      }
      const side = f.side === 'B' ? 1 : f.side === 'A' ? -1 : 0;
      if (f.crossed === true && typeof f.oid === 'number' && side !== 0) {
        const o = t.orders.get(order);
        if (o) {
          o.best = side > 0 ? Math.min(o.best, f.px) : Math.max(o.best, f.px);
          o.value += f.px * f.sz;
          o.size += f.sz;
        } else t.orders.set(order, { side, best: f.px, value: f.px * f.sz, size: f.sz });
      }
      t.firstAt = t.firstAt === null ? f.at : Math.min(t.firstAt, f.at);
      t.lastAt = t.lastAt === null ? f.at : Math.max(t.lastAt, f.at);
      input.taken?.(a.agent, f, a.share, a.close);
    },
  });

  const runs = input.runs.map((r) => ({ ...r, account: r.account.toLowerCase() }));
  const accounts = new Map<string, Set<string>>();
  for (const r of runs) {
    if (r.from >= week.toMs || r.until <= week.fromMs) continue;
    const set = accounts.get(r.agent) ?? new Set<string>();
    set.add(r.account);
    accounts.set(r.agent, set);
  }
  const unread = new Set((input.unread ?? []).map((a) => a.toLowerCase()));

  return (agent) => {
    const t = tallies.get(agent);
    const at = accounts.get(agent) ?? new Set<string>();
    const slip = new Map<number, number>();
    for (const o of t?.orders.values() ?? []) {
      const average = o.value / o.size;
      const bps = ((o.side > 0 ? average - o.best : o.best - average) / o.best) * 10_000;
      const tenths = Math.min(SLIP_MAX_TENTHS, Math.max(0, Math.round(bps * 10)));
      slip.set(tenths, (slip.get(tenths) ?? 0) + 1);
    }
    return {
      fills: t?.fills ?? 0,
      closes: t?.closes ?? 0,
      netMicro: t?.net ?? 0,
      feesMicro: t?.fees ?? 0,
      fundingMicro: t?.funding ?? 0,
      highMicro: t?.high ?? 0,
      lowMicro: t?.low ?? 0,
      drawdownMicro: t?.drawdown ?? 0,
      stops: t?.stops.size ?? 0,
      liquidations: t?.liquidations.size ?? 0,
      slip: [...slip].sort((a, b) => a[0] - b[0]),
      accounts: at.size,
      unread: [...at].filter((a) => unread.has(a)).length,
      firstAt: t?.firstAt ?? null,
      lastAt: t?.lastAt ?? null,
    };
  };
}

/**
 * The creators' lines as the partners' ledger counts them — one per agent that earned, the agent's id for its code — so
 * one wallet's partner share and agent shares add up to one debt, paid by one transfer.
 */
export function earningLines(lines: readonly AgentLine[]): readonly WeekLine[] {
  return lines
    .filter((l): l is AgentLine & { creator: string } => l.creator !== null && (l.earnedMicro > 0 || l.feesMicro > 0 || l.uncreditedMicro > 0))
    .map((l) => ({ partner: l.creator, code: l.agent, shareBps: l.shareBps, referees: l.runs, traders: l.runners, volumeMicro: l.volumeMicro, feesMicro: l.feesMicro, earnedMicro: l.earnedMicro, uncreditedMicro: l.uncreditedMicro }));
}

/** An agent's record over the weeks counted: what a card and a page show. */
export type AgentRecord = Readonly<{
  agent: string;
  /** The last day counted, `YYYY-MM-DD`; null before the first statement with the agent. */
  through: string | null;
  weeks: number;
  /** Its fills: its own orders' and the closes of its positions (a week before it, its own only). */
  trades: number;
  runners: number;
  volumeMicro: number;
  /** PnL after every fee and funding (a week before it, after every fee of its own fills). */
  pnlMicro: number;
  /** PnL over the average budget at work, in basis points; null with no budget. */
  returnBps: number | null;
  /** Its creator's share to date, every week kept. */
  earnedMicro: number;
  ranked: boolean;
  /** The same over every week kept: nothing leaves the record — a stopped or losing agent keeps its own. */
  allTrades: number;
  allPnlMicro: number;
  allReturnBps: number | null;
  /** It had `AGENT.rankMinTrades` fills once: never «New» again, ranked now or not. */
  proven: boolean;
}>;

/** A week's fills of the agent, as the passport counts them (its own fills only on a week made before it). */
export const fillsOfLine = (l: AgentLine): number => l.passport?.fills ?? l.trades;
/** A week's PnL of the agent: after every fee and funding (after every fee of its own fills on a week made before it). */
export const netOfLine = (l: AgentLine): number => l.passport?.netMicro ?? l.pnlMicro;

type Sum = { through: string | null; weeks: number; trades: number; runners: number; volume: number; pnl: number; budget: number; budgetWeeks: number };
const sumOf = (): Sum => ({ through: null, weeks: 0, trades: 0, runners: 0, volume: 0, pnl: 0, budget: 0, budgetWeeks: 0 });
const add = (r: Sum, end: string, l: AgentLine) => {
  r.through = end;
  r.weeks += 1;
  r.trades += fillsOfLine(l);
  r.runners = Math.max(r.runners, l.runners);
  r.volume += l.volumeMicro;
  r.pnl += netOfLine(l);
  if (l.budgetMicro > 0) {
    r.budget += l.budgetMicro;
    r.budgetWeeks += 1;
  }
};
/** PnL over the average budget at work, in basis points — never a rate a year. */
export const onBudgetBps = (pnlMicro: number, budgetMicro: number, budgetWeeks: number): number | null => {
  const average = budgetWeeks > 0 ? budgetMicro / budgetWeeks : 0;
  return average > 0 ? Math.round((pnlMicro / average) * 10_000) : null;
};

/**
 * Records from the statements' agent lines, newest week last: rank by the last `AGENT.rankWeeks`, earned over all.
 * Runners are the most of any week counted — the same account in two weeks is one.
 */
export function recordsOf(weeks: readonly Readonly<{ end: string; lines: readonly AgentLine[] }>[]): ReadonlyMap<string, AgentRecord> {
  const recent = weeks.slice(-AGENT.rankWeeks);
  const out = new Map<string, { recent: Sum; all: Sum; earned: number }>();
  const get = (agent: string) => {
    const had = out.get(agent);
    if (had) return had;
    const made = { recent: sumOf(), all: sumOf(), earned: 0 };
    out.set(agent, made);
    return made;
  };
  for (const w of weeks) {
    for (const l of w.lines) {
      const r = get(l.agent);
      r.earned += l.earnedMicro;
      add(r.all, w.end, l);
    }
  }
  for (const w of recent) for (const l of w.lines) add(get(l.agent).recent, w.end, l);
  const records = new Map<string, AgentRecord>();
  for (const [agent, { recent: r, all, earned }] of out) {
    records.set(agent, {
      agent,
      through: r.through,
      weeks: r.weeks,
      trades: r.trades,
      runners: r.runners,
      volumeMicro: r.volume,
      pnlMicro: r.pnl,
      returnBps: onBudgetBps(r.pnl, r.budget, r.budgetWeeks),
      earnedMicro: earned,
      ranked: r.trades >= AGENT.rankMinTrades,
      allTrades: all.trades,
      allPnlMicro: all.pnl,
      allReturnBps: onBudgetBps(all.pnl, all.budget, all.budgetWeeks),
      proven: all.trades >= AGENT.rankMinTrades,
    });
  }
  return records;
}

/**
 * Ranked first, by return, then PnL — losses with them, never only the winners; then the agents with a record but too
 * few fills of late, by their return over every week kept; then the rest by runs, then the oldest (the house shelf first).
 */
export function rankOf<T extends Readonly<{ id: string; at: number }>>(listings: readonly T[], records: ReadonlyMap<string, AgentRecord>, runs: ReadonlyMap<string, number>): readonly T[] {
  const score = (l: T) => records.get(l.id);
  const group = (r: AgentRecord | undefined) => (r?.ranked ? 2 : r?.proven ? 1 : 0);
  return [...listings].sort((a, b) => {
    const ra = score(a);
    const rb = score(b);
    const ka = group(ra);
    const kb = group(rb);
    if (ka !== kb) return kb - ka;
    if (ka === 2) return (rb!.returnBps ?? 0) - (ra!.returnBps ?? 0) || rb!.pnlMicro - ra!.pnlMicro;
    if (ka === 1) return (rb!.allReturnBps ?? 0) - (ra!.allReturnBps ?? 0) || rb!.allPnlMicro - ra!.allPnlMicro;
    return (runs.get(b.id) ?? 0) - (runs.get(a.id) ?? 0) || a.at - b.at || (a.id < b.id ? -1 : 1);
  });
}
