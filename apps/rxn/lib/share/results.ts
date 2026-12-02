/**
 * A results card: what an account — or one of RXN's algorithms in it, or an agent of the agents' market — did
 * over a period, counted from Hyperliquid's own record and nothing else: the fills (with Hyperliquid's fee and RXN's on
 * each, as the engine reads them, `engine/dexes.ts` `parseDexFills`) and the hourly funding (`engine/funding.ts`
 * `parseUserFunding`). The practice journal gives the same two for a practice account.
 *
 * - **Every fee is in it, as charged.** Fees are Hyperliquid's and RXN's together — RXN's are real (0.02 %; 0.005 % on a
 *   HIP-3 market in growth mode; 0.01 % on an algorithm's passive orders; none on a hand-placed post-only order) and the
 *   card never says a fee it did not see. «Net PnL» is the closed PnL of the period's fills, less every fee, plus the
 *   funding received (less paid). What is still open is not in it, and the card says so.
 * - **Never rounded the kind way.** A figure is cut toward the worse side of it: a gain and a volume down, a loss, a fee
 *   and a drawdown up (`worse`). A percent says what it is of.
 * - **Dollars only when the person shows them**: without, the card has a return on what the account held (its average
 *   value over the period, as Hyperliquid's `portfolio` says it; a practice account's balance when the period began),
 *   the fees as a share of the volume, the drawdown on the same base — sizes stay off the card.
 * - **An algorithm's card** counts its own orders' fills (by their `cloid`, `lib/algo-tags.ts`; a TWAP's slices by
 *   Hyperliquid's own list). Funding is paid on a whole position, not on one bot's orders, so it is not split: the card
 *   says «before funding».
 * - **Trades** are flat-to-flat (`trades.ts`): a trade closed in the period and read whole from its first fill. One that
 *   opened before the fills read reach is not counted — and not guessed. An algorithm's orders rarely make whole trades
 *   alone, so its card counts its closes: fills that took a position down, «won» when their closed PnL beat their fee.
 *
 * Pure; tested by `results.test.mjs`. Relative imports only: `node --test` imports this module directly.
 */

import { dayWord, SITE_URL, SITE_WORD, type CardTone } from './card.ts';
import { tradesOf, type ShareFill } from './trades.ts';
import { volumeOf, type Period as HistoryPeriod } from '../../engine/account-history.ts';
import { LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import results from '../../i18n/messages/en/results.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import type { AlgoKind } from '../algo-tags.ts';

export const DAY_MS = 86_400_000;

/** The periods a card covers, as the dialog offers them. An agent's card covers its statements' weeks instead. */
export type Period = '24h' | '7d' | '30d' | 'all';
export const PERIODS: readonly Period[] = ['24h', '7d', '30d', 'all'];
export const PERIOD_MS: Readonly<Record<Period, number | null>> = { '24h': DAY_MS, '7d': 7 * DAY_MS, '30d': 30 * DAY_MS, all: null };

/** Whose results: the whole account, one of RXN's algorithms in it, or an agent of the agents' market. */
export type Scope = 'account' | AlgoKind | 'agent';
export const SCOPES: readonly Scope[] = ['account', 'grid', 'twap', 'chase', 'scale', 'agent'];

/** The words of the card in a language, English without one. */
export type ResultsLang = Readonly<{ t: T<'results'>; locale: Locale }>;
export const ENGLISH: ResultsLang = { t: translator('en', { results } as unknown as Messages, 'results'), locale: 'en' };

/** The `ref` mark of a results card's link: which card, never whose. */
export const RESULTS_REF = { live: 'results', practice: 'results-practice' } as const;

/** One hour's funding of a market, in dollars: received above zero. */
export type FundingRow = Readonly<{ time: number; coin: string; usd: number }>;

/** What a base for a percent is: the account's average value, a practice balance, an agent's budget at work. */
export type BaseKind = 'account' | 'balance' | 'budget';

/** A results card's figures, as counted — before any rounding. */
export type ResultsView = Readonly<{
  scope: Scope;
  /** A period of the dialog, or `weeks` — an agent's statements (`weeks` of them). */
  period: Period | 'weeks';
  weeks: number | null;
  practice: boolean;
  /** The agent's name, on an agent's card. */
  name: string | null;
  /** The span the figures cover, ms: from the period's start (or the first record read) to the moment it was read. */
  from: number;
  to: number;
  /** The span starts later than the period asked: the record read reaches no further (the card says «since»). */
  since: number | null;
  /** Fills in the span. */
  fills: number;
  /** Dollars traded: Σ price × size of the span's fills; null when the record does not say (an older agent week). */
  volume: number | null;
  /**
   * Hyperliquid's own volume of the period (`portfolio`, perps and spot) — the one figure rxn.gg/portfolio says. A live
   * account's card that covers its whole period says it in dollars instead of the fills' sum (`withVenueVolume`); the fee
   * rate stays on the fills whose fees it counts. Absent — not read, or not this card's.
   */
  venueVolume?: number | null;
  /** Every fee of the span's fills — Hyperliquid's and RXN's together — and RXN's of it. */
  fees: number;
  feesRxn: number | null;
  /** Funding in the span, signed (received above zero); null — not counted on this card (an algorithm's). */
  funding: number | null;
  /** Funding was read only in part: the venue's pages ran out before the span's end. */
  fundingPartial: boolean;
  /** Closed PnL of the span's fills, before fees. */
  realised: number;
  /** After every fee and the funding counted. */
  net: number;
  /** Whole trades closed in the span, and of them the ones that gained after their fees (`unit: 'trades'`); or closes. */
  unit: 'trades' | 'closes';
  count: number | null;
  wins: number | null;
  /** The deepest fall of the running net from a high, fill by fill (and hour by hour of funding): zero or more. */
  drawdown: number;
  /** Positions open when it was read and their PnL at the mark — not in the result; null when none (or not known). */
  open: Readonly<{ count: number; unrealised: number }> | null;
  /** What a percent is of; null when unknown (then the card has no percent of it). */
  base: number | null;
  baseKind: BaseKind | null;
  /** The running net, from zero at `from`: at most `CURVE_MOST` points, the last one the net. */
  curve: readonly Readonly<{ t: number; v: number }>[];
}>;

/** A card's line needs no more points than it has pixels across. */
export const CURVE_MOST = 600;

/* ------------------------------------------------------------ figures -- */

/**
 * A fill of the record with what placed it: an algorithm of RXN's, or null — the person's own, or an agent's. A live
 * fill also says whether it took from the book (`taker`, Hyperliquid's `crossed`), whether RXN's Guard placed it and its
 * order: the fee meter's facts (`engine/fee-meter.ts`), none of the card's.
 */
export type ResultsFill = ShareFill & Readonly<{ algo?: AlgoKind | null; taker?: boolean | null; guard?: boolean; order?: number | null }>;

export type ResultsInput = Readonly<{
  scope: Exclude<Scope, 'agent'>;
  period: Period;
  practice: boolean;
  /** Every fill read, older ones too (they rebuild the trades closed in the span); oldest first or not. */
  fills: readonly ResultsFill[];
  /** The funding read since the span's start; null when not read (then there is no card). */
  funding: readonly FundingRow[];
  fundingPartial?: boolean;
  /** When it is read. */
  now: number;
  /** The funding of trades opened before the span was read only in part: their win rate is not said. */
  winsPartial?: boolean;
  /** Positions still open at the read, and their PnL at the mark: not in the result, said beside it. */
  open?: Readonly<{ count: number; unrealised: number }> | null;
  /** The marks of the markets held, for an algorithm's lots still open. */
  marks?: Readonly<Record<string, number>>;
  /** The first moment the fills read reach back to: a span cannot start before the record does. */
  readFrom: number;
  base: number | null;
  baseKind: BaseKind | null;
}>;

/** The span of a period read at `now`; «all» starts at the record's first fill. */
export function spanOf(period: Period, now: number, firstAt: number | null): Readonly<{ from: number; to: number }> {
  const ms = PERIOD_MS[period];
  return { from: ms === null ? (firstAt ?? now) : now - ms, to: now };
}

/**
 * The card of an account, or of one of RXN's algorithms in it, over `period`. Null when the record holds nothing in it
 * — a card is never drawn of nothing.
 */
export function resultsOf(input: ResultsInput): ResultsView | null {
  const algo = input.scope === 'account' ? null : input.scope;
  const own = algo ? input.fills.filter((f) => f.algo === algo) : input.fills;
  const sorted = [...own].sort((a, b) => a.time - b.time);
  const firstAt = sorted.length ? sorted[0]!.time : null;
  const wanted = spanOf(input.period, input.now, firstAt);
  // The record read reaches back only so far: the span starts no earlier than it, and the card then says from when.
  const from = Math.max(wanted.from, input.readFrom);
  const cut = PERIOD_MS[input.period] === null ? input.readFrom > 0 : from > wanted.from + 3_600_000;
  const to = wanted.to;
  const inSpan = sorted.filter((f) => f.time >= from && f.time <= to);
  if (inSpan.length === 0) return null;
  const funding = algo ? null : input.funding.filter((r) => r.time >= from && r.time <= to);

  // An algorithm's PnL is only on the lots its own orders opened (`ownLots`): a close of a position opened by hand is
  // not its gain. The account's is what Hyperliquid booked on each fill.
  const lots = algo ? ownLots(input.fills, algo) : null;
  const pnlOf = (f: ResultsFill) => (lots ? (lots.get(f.id)?.realised ?? 0) : (f.closedPnl ?? 0));
  // Another's fills that closed the algorithm's lots in the span: their gain or loss and their fee on it are the algorithm's.
  const foreign = lots ? input.fills.filter((f) => f.time >= from && f.time <= to && lots.get(f.id)?.foreign) : [];
  let volume = 0;
  let fees = 0;
  let realised = 0;
  for (const f of inSpan) {
    volume += f.price * f.size;
    fees += f.fee;
    realised += pnlOf(f);
  }
  for (const f of foreign) {
    // Its part of another's fill — the size that closed the algorithm's lots — with its fee on that much: fees over volume stay true.
    const l = lots!.get(f.id)!;
    volume += f.price * l.closed;
    fees += l.exitFee;
    realised += l.realised;
  }
  const fundingSum = funding ? funding.reduce((a, r) => a + r.usd, 0) : null;
  const net = realised - fees + (fundingSum ?? 0);

  // The running net, fill by fill and hour by hour, from zero at the span's start.
  const steps = [...inSpan.map((f) => ({ t: f.time, v: pnlOf(f) - f.fee })), ...foreign.map((f) => ({ t: f.time, v: lots!.get(f.id)!.realised - lots!.get(f.id)!.exitFee })), ...(funding ?? []).map((r) => ({ t: r.time, v: r.usd }))].sort((a, b) => a.t - b.t);
  let run = 0;
  let peak = 0;
  let drawdown = 0;
  const line: { t: number; v: number }[] = [];
  for (const s of steps) {
    run += s.v;
    peak = Math.max(peak, run);
    drawdown = Math.max(drawdown, peak - run);
    line.push({ t: s.t, v: run });
  }
  // Thinned evenly, the last point kept: the line ends at the net.
  const every = Math.ceil(line.length / CURVE_MOST);
  const curve = every <= 1 ? line : line.filter((_, i) => i % every === 0 || i === line.length - 1);

  let unit: ResultsView['unit'];
  let count: number;
  let wins: number;
  if (lots) {
    // A close of its own lots, won when it beat both its fees — the exit's and its lots' share of the entries'.
    unit = 'closes';
    const closing = [...inSpan, ...foreign].map((f) => lots.get(f.id)).filter((l): l is OwnLot => !!l && l.closed > 0);
    count = closing.length;
    wins = closing.filter((l) => l.realised - l.exitFee - l.entryFee > 0).length;
  } else {
    // A trade won when it gained after its own fees and the funding it paid or got: a coin holds one trade at a time.
    unit = 'trades';
    const done = tradesOf(own).filter((t) => !t.open && t.lastAt >= from && t.lastAt <= to);
    const fundingOf = (coin: string, a: number, b: number) => input.funding.reduce((sum, r) => (r.coin === coin && r.time > a && r.time <= b ? sum + r.usd : sum), 0);
    count = done.length;
    wins = done.filter((t) => t.realised - t.fees + fundingOf(t.coin, t.openedAt, t.lastAt) > 0).length;
  }
  // The funding of trades opened before the span was not read whole: their wins are not known, so none is said.
  const winsKnown = !input.winsPartial;
  // What is still open: the account's positions at the mark — or, on an algorithm's card, its own lots still open, at
  // the mark of their market (a lot whose market's mark was not read is counted, its PnL not).
  let open: ResultsView['open'] = null;
  if (lots?.open && lots.open.size > 0) {
    let unrealised = 0;
    let priced = true;
    for (const [coin, lot] of lots.open) {
      const mark = input.marks?.[coin];
      if (mark === undefined) priced = false;
      else unrealised += (mark - lot.avg) * lot.size;
    }
    open = { count: lots.open.size, unrealised: priced ? unrealised : Number.NaN };
  } else if (!algo && input.open && input.open.count > 0) open = input.open;
  return {
    scope: input.scope,
    period: input.period,
    weeks: null,
    practice: input.practice,
    name: null,
    from,
    to,
    since: cut ? from : null,
    fills: inSpan.length,
    volume,
    fees,
    feesRxn: null,
    funding: fundingSum,
    fundingPartial: Boolean(input.fundingPartial) && funding !== null,
    realised,
    net,
    unit,
    count,
    wins: winsKnown ? wins : null,
    drawdown,
    open,
    base: input.base !== null && input.base > 0 ? input.base : null,
    baseKind: input.base !== null && input.base > 0 ? input.baseKind : null,
    curve,
  };
}

/** The windows of Hyperliquid's `portfolio` that are a card's periods. */
const HISTORY_OF: Readonly<Record<Period, HistoryPeriod>> = { '24h': 'day', '7d': 'week', '30d': 'month', all: 'allTime' };

/**
 * A live account's card with Hyperliquid's own volume of its period — the figure every page says — read from the same
 * `portfolio` answer the base is. Only the whole account, only live, only when the span is the whole period (a card
 * «since» a later day covers less than Hyperliquid's window); otherwise the card as it was.
 */
export function withVenueVolume(view: ResultsView, portfolio: unknown): ResultsView {
  if (view.scope !== 'account' || view.practice || view.since !== null || view.period === 'weeks') return view;
  const venue = volumeOf(portfolio, HISTORY_OF[view.period]);
  return venue === null ? view : { ...view, venueVolume: venue };
}

/** What an algorithm's fill did to the lots its own orders opened. */
export type OwnLot = Readonly<{ realised: number; closed: number; exitFee: number; entryFee: number; foreign?: boolean }>;

/**
 * An algorithm's own lots among the account's, coin by coin, every fill of the account oldest first — the algorithm's own
 * orders and everyone else's (the person's hand, an agent, a liquidation):
 *
 * - a fill that opens or adds the account's position opens a lot of whoever placed it, at its price (its fee per coin kept);
 * - a fill that takes the position down closes its placer's own lots first, then the other's; only what the algorithm's
 *   order closes of the algorithm's lots is its gain or loss: (price − that lot's average) on that much alone. What a hand
 *   closes of the algorithm's lots is no result of the algorithm's; what the algorithm closes of a hand's lots, neither;
 * - the account flat, every lot is gone; a flip closes, then opens;
 * - a position larger than the lots known (its first fills older than the record read) is the hand's.
 *
 * Another's fill that closes the algorithm's lots (the hand's, a liquidation) closes them at its price, for the algorithm:
 * its lot, its gain or loss, and that fill's fee on that much.
 *
 * Returns each fill's part of the algorithm's lots (`foreign` — another's fill), and its lots still open at the end.
 */
export function ownLots(fills: readonly ResultsFill[], kind: AlgoKind | null = null): Map<string, OwnLot> & { open?: Map<string, Readonly<{ size: number; avg: number }>> } {
  const out: Map<string, OwnLot> & { open?: Map<string, Readonly<{ size: number; avg: number }>> } = new Map();
  type Lot = { size: number; avg: number; feePer: number };
  const books = new Map<string, { algo: Lot; hand: Lot }>();
  const mine = (f: ResultsFill) => (kind === null ? true : f.algo === kind);
  const take = (lot: Lot, q: number) => {
    lot.size -= Math.sign(lot.size) * q;
    if (Math.abs(lot.size) < 1e-12) lot.size = 0;
  };
  const add = (lot: Lot, signed: number, price: number, feePer: number) => {
    const q = Math.abs(signed);
    const total = Math.abs(lot.size) + q;
    lot.avg = (lot.avg * Math.abs(lot.size) + price * q) / total;
    lot.feePer = (lot.feePer * Math.abs(lot.size) + feePer * q) / total;
    lot.size += signed;
  };
  for (const f of [...fills].sort((a, b) => a.time - b.time)) {
    const d = f.side === 'buy' ? f.size : -f.size;
    const s = f.start ?? 0;
    const book = books.get(f.coin) ?? { algo: { size: 0, avg: 0, feePer: 0 }, hand: { size: 0, avg: 0, feePer: 0 } };
    // The lots known must make the account's position: what is missing is the hand's; what is past it goes, the hand's first.
    for (const lot of [book.algo, book.hand]) if (lot.size !== 0 && Math.sign(lot.size) !== Math.sign(s)) lot.size = 0;
    const known = Math.abs(book.algo.size) + Math.abs(book.hand.size);
    if (known < Math.abs(s) - 1e-12) add(book.hand, Math.sign(s) * (Math.abs(s) - known), f.price, 0);
    else if (known > Math.abs(s) + 1e-12) {
      let extra = known - Math.abs(s);
      for (const lot of [book.hand, book.algo]) {
        const q = Math.min(extra, Math.abs(lot.size));
        take(lot, q);
        extra -= q;
      }
    }
    const closing = s !== 0 && Math.sign(d) !== Math.sign(s) ? Math.min(Math.abs(d), Math.abs(s)) : 0;
    const opening = Math.abs(d) - closing;
    const feePer = f.size > 0 ? f.fee / f.size : 0;
    const own = mine(f);
    let realised = 0;
    let closed = 0;
    let entryFee = 0;
    let foreign = false;
    if (closing > 0) {
      const first = own ? book.algo : book.hand;
      const second = own ? book.hand : book.algo;
      const q1 = Math.min(closing, Math.abs(first.size));
      const q2 = Math.min(closing - q1, Math.abs(second.size));
      if (own && q1 > 0) {
        closed = q1;
        realised = (f.price - first.avg) * q1 * Math.sign(first.size);
        entryFee = first.feePer * q1;
      }
      // Another's fill (the hand's, a liquidation) that closes the algorithm's lots closes them at its price: the lot's
      // gain or loss is the algorithm's, who opened it — never dropped by dumping its inventory by hand.
      if (!own && q2 > 0) {
        foreign = true;
        closed = q2;
        realised = (f.price - second.avg) * q2 * Math.sign(second.size);
        entryFee = second.feePer * q2;
      }
      take(first, q1);
      take(second, q2);
    }
    if (Math.abs(s + d) < 1e-12) {
      book.algo.size = 0;
      book.hand.size = 0;
    } else if (opening > 0) add(own ? book.algo : book.hand, Math.sign(d) * opening, f.price, feePer);
    books.set(f.coin, book);
    if (own) out.set(f.id, { realised, closed, exitFee: feePer * closed, entryFee });
    else if (foreign) out.set(f.id, { realised, closed, exitFee: feePer * closed, entryFee, foreign: true });
  }
  out.open = new Map([...books].filter(([, b]) => b.algo.size !== 0).map(([coin, b]) => [coin, { size: b.algo.size, avg: b.algo.avg }]));
  return out;
}

/** Which of RXN's algorithms have fills in a period: the scopes the dialog offers beside the whole account. */
export function algosIn(fills: readonly ResultsFill[], period: Period, now: number, readFrom: number): AlgoKind[] {
  const { from } = spanOf(period, now, null);
  const start = PERIOD_MS[period] === null ? readFrom : Math.max(from, readFrom);
  const seen = new Set<AlgoKind>();
  for (const f of fills) if (f.algo && f.time >= start && f.time <= now) seen.add(f.algo);
  return (['grid', 'twap', 'chase', 'scale'] as const).filter((k) => seen.has(k));
}

/**
 * The time-weighted average of an account's value over a span, from Hyperliquid's `portfolio` points (`[ms, value]`):
 * each value holds until the next point. Null with fewer than one point in it, or an average of nothing.
 */
export function averageValue(points: readonly (readonly [number, number])[], from: number, to: number): number | null {
  const sorted = [...points].filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v)).sort((a, b) => a[0] - b[0]);
  if (sorted.length === 0 || to <= from) return null;
  let area = 0;
  let span = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const [t, v] = sorted[i]!;
    const next = i + 1 < sorted.length ? sorted[i + 1]![0] : to;
    const a = Math.max(t, from);
    const b = Math.min(next, to);
    if (b <= a) continue;
    area += v * (b - a);
    span += b - a;
  }
  // Before the first point, the first point's value: the window starts with it.
  const head = sorted[0]![0] > from ? Math.min(sorted[0]![0], to) - from : 0;
  if (head > 0) {
    area += sorted[0]![1] * head;
    span += head;
  }
  return span > 0 && area / span > 0 ? area / span : null;
}

/* ------------------------------------------------------------ an agent -- */

/** An agent's span as its passport counts it (`lib/agents/passport.ts` `Span`), in micro-USDC. */
export type AgentSpan = Readonly<{
  from: string | null;
  through: string | null;
  weeks: number;
  fills: number;
  closes: number;
  netMicro: number;
  feesMicro: number;
  fundingMicro: number;
  drawdownMicro: number;
  returnBps: number | null;
  drawdownBps: number | null;
}>;

/** An agent's card from its passport's span: what the statements counted, the volume of its own orders beside it. */
export function agentResultsOf(span: AgentSpan, f: Readonly<{ name: string; weeks: number | null; volumeMicro: number | null; curve?: readonly Readonly<{ t: number; v: number }>[] }>): ResultsView | null {
  if (!span.from || !span.through || span.weeks === 0 || span.fills === 0) return null;
  const net = span.netMicro / 1e6;
  // The passport's return is the net over the average budget at work: the base it is of, back from it.
  const base = span.returnBps !== null && span.returnBps !== 0 && span.netMicro !== 0 ? net / (span.returnBps / 10_000) : null;
  return {
    scope: 'agent',
    period: f.weeks === null ? 'all' : 'weeks',
    weeks: f.weeks,
    practice: false,
    name: f.name,
    from: Date.parse(`${span.from}T00:00:00Z`),
    to: Date.parse(`${span.through}T00:00:00Z`) + DAY_MS - 1,
    since: null,
    fills: span.fills,
    volume: f.volumeMicro === null ? null : f.volumeMicro / 1e6,
    fees: span.feesMicro / 1e6,
    feesRxn: null,
    funding: span.fundingMicro / 1e6,
    fundingPartial: false,
    realised: net + span.feesMicro / 1e6 - span.fundingMicro / 1e6,
    net,
    unit: 'closes',
    count: span.closes,
    wins: null,
    drawdown: span.drawdownMicro / 1e6,
    open: null,
    base: base !== null && base > 0 ? base : null,
    baseKind: base !== null && base > 0 ? 'budget' : null,
    curve: f.curve ?? [],
  };
}

/* -------------------------------------------------------------- words -- */

const MINUS = '−';

/**
 * `value` cut to `step` toward the worse side: with `higher` better (a gain, a volume, a win rate) down, else (a loss, a
 * fee, a drawdown) up. A float that already stands on a step stays on it.
 */
export function worse(value: number, step: number, higher = true): number {
  const k = value / step;
  const near = Math.round(k);
  const q = Math.abs(k - near) < 1e-9 ? near : higher ? Math.floor(k) : Math.ceil(k);
  return q * step;
}

/** Decimals of a dollar figure: cents to $10,000, whole dollars above; four places under a cent (a fee of a few fills). */
const usdDigits = (abs: number, small: boolean) => (abs >= 10_000 ? 0 : abs >= 0.01 || !small ? 2 : 4);

/**
 * A signed dollar figure cut toward the worse side: «+$890.08», «−$12.41», «+$12,403», «+$1.26M». `sign`: whether a sign
 * is written; `higher`: whether more is better (a gain is; a fee is not).
 */
export function dollars(value: number, { sign = true, higher = true, small = false }: { sign?: boolean; higher?: boolean; small?: boolean } = {}, minus = MINUS): string {
  const abs = Math.abs(value);
  // A gain is cut down, a loss up — whatever the sign, the worse side.
  const better = value >= 0 ? higher : !higher;
  if (abs >= 1_000_000) {
    const m = worse(abs / 1_000_000, abs >= 100_000_000 ? 1 : abs >= 10_000_000 ? 0.1 : 0.01, better);
    const text = m.toLocaleString('en-US', { minimumFractionDigits: abs >= 100_000_000 ? 0 : abs >= 10_000_000 ? 1 : 2, maximumFractionDigits: 2 });
    return `${sign ? (value < 0 ? minus : '+') : ''}$${text}M`;
  }
  const digits = usdDigits(abs, small);
  const cut = worse(abs, 10 ** -digits, better);
  const text = cut.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const zero = cut === 0;
  return `${sign && !zero ? (value < 0 ? minus : '+') : ''}$${text}`;
}

/** «+4.21%», «−0.38%», «+24.4%»: as finely as a result needs, cut toward the worse side. */
export function percent(pct: number, { higher = true, sign = true }: { higher?: boolean; sign?: boolean } = {}, minus = MINUS): string {
  const abs = Math.abs(pct);
  const digits = abs < 10 ? 2 : abs < 100 ? 1 : 0;
  const better = pct >= 0 ? higher : !higher;
  const cut = worse(abs, 10 ** -digits, better);
  const text = cut.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${sign && cut !== 0 ? (pct < 0 ? minus : '+') : ''}${text}%`;
}

/** A fee rate of the volume, «0.031%»: three places, cut up — a fee is never shown smaller than it was. */
export function feeRate(fees: number, volume: number): string | null {
  if (!(volume > 0)) return null;
  const pct = (fees / volume) * 100;
  const cut = worse(Math.abs(pct), 0.001, pct < 0);
  return `${pct < 0 ? MINUS : ''}${cut.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%`;
}

/** «63%»: a win rate in whole percent, cut down; null with nothing counted. */
export function winWord(wins: number | null, count: number | null): string | null {
  if (wins === null || count === null || count === 0) return null;
  return `${Math.floor((wins / count) * 100 + 1e-9)}%`;
}

/** «29 Oct – 5 Nov 2026», «5 Nov 2026»: the span's days, UTC — the year once when both days share it. */
export function spanWord(from: number, to: number, lang: Pick<ResultsLang, 'locale'> = ENGLISH): string {
  const a = dayWord(from, lang);
  const b = dayWord(to, lang);
  if (a === b) return b;
  if (new Date(from).getUTCFullYear() !== new Date(to).getUTCFullYear()) return `${a} – ${b}`;
  const d = new Date(from);
  return `${sinceWord(d.toISOString().slice(0, 10), lang)} – ${b}`;
}

/** Which figure is the card's large one: the net in dollars, or a percent of a base; with neither, the net over the volume. */
export type HeroKind = 'usd' | 'account' | 'balance' | 'budget' | 'volume';

/* -------------------------------------------------------------- facts -- */

/**
 * What a results card says, as the card writes it — every figure already cut toward its worse side, so the picture, the
 * page rxn.gg/s/<id> and the post read the very same numbers (`resultsWords`). Without «Show $» no dollar figure is in
 * it at all: not even the base, which with the return would give the dollars back.
 */
export type ResultFacts = Readonly<{
  v: 1;
  kind: 'results';
  scope: Scope;
  practice: boolean;
  period: Period | 'weeks';
  weeks: number | null;
  /** An agent's name and id, on an agent's card. */
  name: string | null;
  agent: string | null;
  /** `YYYY-MM-DD`, UTC: the days, never the time. */
  from: string;
  through: string;
  /** The span starts later than its period: the badge says «since» this day (the same as `from`), never the period. */
  since: string | null;
  hero: HeroKind;
  /** The large figure: dollars (`hero: 'usd'`) or a percent. */
  figure: number;
  /** What funding the result holds. */
  funding: 'yes' | 'part' | 'no';
  unit: 'trades' | 'closes';
  count: number | null;
  /** Whole percent of `count` that won; null with none counted, or none known. */
  win: number | null;
  /** Fees as a percent of the volume, three places; null without a volume. */
  feeRate: number | null;
  fills: number;
  /** Percents of the base, without dollars; null where there is no base. */
  baseKind: BaseKind | null;
  ret: number | null;
  fundingPct: number | null;
  drawdownPct: number | null;
  /** Positions still open, and their PnL at the mark as a percent of the base — not in the result, said beside it. */
  open: number | null;
  openPct: number | null;
  /** Dollars, only with «Show $». */
  usd: Readonly<{ volume: number | null; fees: number; funding: number | null; drawdown: number; open: number | null }> | null;
  /** A partner's code, when a partner shares their own card. */
  via: string | null;
}>;

/** A figure's step of cutting, as `dollars` writes it. */
const usdStep = (abs: number, small: boolean) => (abs >= 100_000_000 ? 1_000_000 : abs >= 10_000_000 ? 100_000 : abs >= 1_000_000 ? 10_000 : 10 ** -usdDigits(abs, small));
const pctStep = (abs: number) => 10 ** -(abs < 10 ? 2 : abs < 100 ? 1 : 0);

/** Dollars cut as the card writes them: toward the worse side. */
export function cutUsd(value: number, { higher = true, small = false }: { higher?: boolean; small?: boolean } = {}): number {
  const abs = Math.abs(value);
  const better = value >= 0 ? higher : !higher;
  const cut = worse(abs, usdStep(abs, small), better);
  return Number((value < 0 ? -cut : cut).toFixed(4));
}

/** A percent cut as the card writes it. */
export function cutPct(value: number, higher = true): number {
  const abs = Math.abs(value);
  const better = value >= 0 ? higher : !higher;
  const cut = worse(abs, pctStep(abs), better);
  return Number((value < 0 ? -cut : cut).toFixed(4));
}

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The card's facts from its figures: dollars only with `usd`, the partner's code only when there is one. Null — nothing to say. */
export function factsOf(view: ResultsView, { usd = false, via = null, agent = null }: { usd?: boolean; via?: string | null; agent?: string | null } = {}): ResultFacts | null {
  const base = view.base !== null && view.baseKind ? view.base : null;
  const hero: HeroKind | null = usd ? 'usd' : base !== null ? view.baseKind! : view.volume !== null && view.volume > 0 ? 'volume' : null;
  if (!hero) return null;
  const figure = hero === 'usd' ? cutUsd(view.net) : hero === 'volume' ? cutPct((view.net / view.volume!) * 100) : cutPct((view.net / base!) * 100);
  const rate = view.volume !== null && view.volume > 0 ? worse((view.fees / view.volume) * 100, 0.001, false) : null;
  const win = view.wins !== null && view.count !== null && view.count > 0 ? Math.floor((view.wins / view.count) * 100 + 1e-9) : null;
  return {
    v: 1,
    kind: 'results',
    scope: view.scope,
    practice: view.practice,
    period: view.period,
    weeks: view.weeks,
    name: view.scope === 'agent' ? view.name : null,
    agent: view.scope === 'agent' ? agent : null,
    from: dayOf(view.from),
    through: dayOf(view.to),
    since: view.since === null ? null : dayOf(view.since),
    hero,
    figure,
    funding: view.funding === null ? 'no' : view.fundingPartial ? 'part' : 'yes',
    unit: view.unit,
    count: view.count,
    win,
    feeRate: rate === null ? null : Number(rate.toFixed(3)),
    fills: view.fills,
    baseKind: base !== null ? view.baseKind : null,
    ret: base !== null ? cutPct((view.net / base) * 100) : null,
    fundingPct: base !== null && view.funding !== null ? cutPct((view.funding / base) * 100) : null,
    drawdownPct: base !== null ? cutPct((-view.drawdown / base) * 100) : null,
    open: view.open ? view.open.count : null,
    openPct: view.open && base !== null && Number.isFinite(view.open.unrealised) ? cutPct((view.open.unrealised / base) * 100) : null,
    usd: usd ? { volume: (view.venueVolume ?? view.volume) === null ? null : cutUsd((view.venueVolume ?? view.volume)!), fees: cutUsd(view.fees, { higher: false, small: true }), funding: view.funding === null ? null : cutUsd(view.funding), drawdown: cutUsd(-view.drawdown, { small: true }), open: view.open && Number.isFinite(view.open.unrealised) ? cutUsd(view.open.unrealised, { small: true }) : null } : null,
    via,
  };
}

/* -------------------------------------------------------------- words -- */

export type Stat = Readonly<{ key: string; label: string; value: string; tone?: CardTone }>;

/** Everything a results card writes. */
export type ResultsWords = Readonly<{
  practice: string | null;
  /** «ACCOUNT», «GRID BOT», «AGENT». */
  scope: string;
  /** The agent's name, beside its scope. */
  name: string | null;
  /** «7 DAYS». */
  period: string;
  figure: string;
  tone: CardTone;
  /** «Net PnL · after fees and funding». */
  caption: string;
  /** Under the caption, with dollars shown: the return on the base, when there is one. */
  second: string | null;
  stats: readonly Stat[];
  /** The foot: where the figures come from and the days; `sourceShort` — the days and what is left out, when room is short. */
  source: string;
  sourceShort: string;
  tagline: string;
  site: string;
  stamp: string;
  /** The language's tag, for its own capitals (a Turkish «i» is «İ»). */
  locale: string;
}>;

const toneOf = (value: number): CardTone => (value > 0 ? 'up' : value < 0 ? 'down' : 'flat');
const msOf = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The card's period in words: «7 DAYS», «LAST 4 WEEKS», «ALL TIME». */
export function periodWord(f: Pick<ResultFacts, 'period' | 'weeks'>, { t }: Pick<ResultsLang, 't'> = ENGLISH): string {
  return t('card.period', { period: f.period, weeks: f.weeks ?? 0 });
}

/** «29 Oct»: the day a cut span starts, without its year unless it is another year's. */
export function sinceWord(day: string, lang: Pick<ResultsLang, 'locale'> = ENGLISH): string {
  const d = new Date(`${day}T00:00:00Z`);
  return lang.locale === 'en' ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` : new Intl.DateTimeFormat(LOCALE_INFO[lang.locale].intl, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The source line's kind. */
export const sourceKind = (f: Pick<ResultFacts, 'practice' | 'scope'>) => (f.practice ? 'practice' : f.scope === 'agent' ? 'agent' : f.scope === 'account' ? 'account' : 'algo');

/** The large figure as written: «+$890.08», «+4.21%». */
export const figureWord = (f: Pick<ResultFacts, 'hero' | 'figure'>, minus = MINUS) => (f.hero === 'usd' ? dollars(f.figure, {}, minus) : percent(f.figure, {}, minus));

/** «Net PnL · after fees and funding». */
export function captionOf(f: Pick<ResultFacts, 'practice' | 'hero' | 'funding'>, { t }: Pick<ResultsLang, 't'> = ENGLISH): string {
  return t('card.caption', { practice: f.practice ? 'yes' : 'no', kind: f.hero, funding: f.funding });
}

/**
 * Every figure of the card in words, in the order the tiles stand: what is still open first (it is not in the result, so
 * it stands where no one misses it), then volume and fees — every fee is in the result. Six at most: past six, funding
 * goes first (it is in the result and the caption says so); a figure that is nothing (no trades, funding under a cent of
 * a percent) is left off.
 */
export function statsOf(f: ResultFacts, { t }: Pick<ResultsLang, 't'> = ENGLISH): Stat[] {
  const stats: Stat[] = [];
  const rate = f.feeRate === null ? null : `${f.feeRate.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}%`;
  const openValue = f.usd ? f.usd.open : f.openPct;
  if (f.open !== null && f.open > 0) stats.push({ key: 'open', label: t('card.open', { n: f.open }), value: openValue === null ? String(f.open) : f.usd ? dollars(openValue, { small: true }) : percent(openValue), tone: openValue === null ? 'flat' : toneOf(openValue) });
  if (f.usd) {
    if (f.usd.volume !== null) stats.push({ key: 'volume', label: t('card.volume'), value: dollars(f.usd.volume, { sign: false }) });
    stats.push({ key: 'fees', label: t('card.fees'), value: dollars(f.usd.fees, { sign: false, higher: false, small: true }) });
    if (f.usd.funding !== null && f.usd.funding !== 0) stats.push({ key: 'funding', label: t('card.funding'), value: dollars(f.usd.funding), tone: toneOf(f.usd.funding) });
  } else {
    if (rate !== null) stats.push({ key: 'feeRate', label: t('card.feeRate'), value: rate });
    if (f.fundingPct !== null && f.fundingPct !== 0) stats.push({ key: 'funding', label: t('card.funding'), value: percent(f.fundingPct), tone: toneOf(f.fundingPct) });
  }
  if (f.count !== null && f.count > 0) stats.push({ key: 'count', label: t('card.count', { unit: f.unit }), value: f.count.toLocaleString('en-US') });
  if (f.win !== null && f.count !== null && f.count > 0) stats.push({ key: 'win', label: t('card.winRate', { unit: f.unit }), value: `${f.win}%` });
  const dd = f.usd ? f.usd.drawdown : f.drawdownPct;
  if (dd !== null) stats.push({ key: 'drawdown', label: t('card.drawdown'), value: f.usd ? dollars(dd, { small: true }) : percent(dd), tone: dd < 0 ? 'down' : 'flat' });
  if (stats.length < 6) stats.push({ key: 'fills', label: t('card.fills'), value: f.fills.toLocaleString('en-US') });
  if (f.usd && rate !== null && stats.length < 6) stats.push({ key: 'feeRate', label: t('card.feeRate'), value: rate });
  const kept = stats.length > 6 ? stats.filter((x) => x.key !== 'funding') : stats;
  return kept.slice(0, 6);
}

export function resultsWords(f: ResultFacts, lang: ResultsLang = ENGLISH): ResultsWords {
  const { t } = lang;
  return {
    practice: f.practice ? t('card.practice') : null,
    scope: t('card.scope', { scope: f.scope }),
    name: f.name,
    period: f.since ? t('card.since', { day: sinceWord(f.since, lang) }) : periodWord(f, lang),
    figure: figureWord(f),
    tone: toneOf(f.figure),
    caption: captionOf(f, lang),
    second: f.usd && f.ret !== null && f.baseKind ? t('card.second', { pct: percent(f.ret), kind: f.baseKind }) : null,
    stats: statsOf(f, lang),
    // The result is what was closed: the foot says so beside the days, on every card.
    source: t('card.source', { kind: sourceKind(f), days: `${t('card.closedOnly')} · ${spanWord(msOf(f.from), msOf(f.through), lang)}` }),
    sourceShort: `${t('card.closedOnly')} · ${spanWord(msOf(f.from), msOf(f.through), lang)}`,
    locale: LOCALE_INFO[lang.locale].tag,
    tagline: t('card.tagline'),
    site: SITE_WORD,
    stamp: t('card.stamp'),
  };
}

/** Every word the card writes but the agent's own name: a name is its creator's, not RXN's words. */
export function resultsWordsOf(w: ResultsWords): string[] {
  return [w.practice, w.scope, w.period, w.figure, w.caption, w.second, ...w.stats.flatMap((s) => [s.label, s.value]), w.source, w.tagline, w.site, w.stamp].filter((x): x is string => x !== null);
}

/* --------------------------------------------------------------- post -- */

/** The site's link of a results card, with its `ref`: the fallback when no link of its own could be made. */
export function resultsLink(practice: boolean): string {
  return `${SITE_URL}/?ref=${practice ? RESULTS_REF.practice : RESULTS_REF.live}`;
}

/**
 * The post's words: English, what the period did and what each number is of — every fee in it, the period named, a
 * practice account and an algorithm's «before funding» said. No promise, no hashtag, no leverage. Dollars only with «Show $».
 */
export function resultsPost(f: ResultFacts, lang: ResultsLang = ENGLISH): string {
  const { t } = lang;
  const who = t('post.who', { scope: f.scope, name: f.name ?? '' });
  const period = f.since ? t('post.since', { day: sinceWord(f.since, lang) }) : t('post.period', { period: f.period, weeks: f.weeks ?? 0 });
  const head = t('post.head', { who, period, result: figureWord(f, '-'), kind: f.hero, funding: f.funding });
  const parts: string[] = [];
  if (f.usd && f.usd.volume !== null) parts.push(t('post.volume', { usd: dollars(f.usd.volume, { sign: false }, '-') }));
  if (f.usd) parts.push(t('post.feesUsd', { usd: dollars(f.usd.fees, { sign: false, higher: false, small: true }, '-') }));
  else if (f.feeRate !== null) parts.push(t('post.feeRate', { rate: `${f.feeRate.toFixed(3)}%` }));
  if (f.count !== null && f.count > 0) parts.push(t('post.count', { count: f.count, unit: f.unit, win: f.win === null ? '' : `${f.win}%`, has: f.win === null ? 'no' : 'yes' }));
  // The figures start a sentence of their own.
  const first = parts[0] ? `${parts[0].charAt(0).toLocaleUpperCase(lang.locale)}${parts[0].slice(1)}` : '';
  const body = parts.length ? ` ${[first, ...parts.slice(1)].join(' · ')}.` : '';
  return `${f.practice ? `${t('post.practice')} ` : ''}${head}${body} ${t('card.closedOnly')}.${f.open ? ` ${t('post.open', { n: f.open })}` : ''}${f.scope === 'agent' ? ` ${t('post.past')}` : ''}\n\n${t('card.tagline')}`;
}

/** The file a card is saved as: «rxn-results-account-7d-20261105-wide.png» — the day, never the time. */
export function resultsFile(f: ResultFacts, format: string, ext: 'png' | 'jpg' = 'png'): string {
  const period = f.period === 'weeks' ? `${f.weeks ?? 0}w` : f.period;
  return `rxn-results-${f.practice ? 'practice-' : ''}${f.scope}-${period}-${f.through.replace(/-/g, '')}-${format}.${ext}`;
}
