/**
 * A bot's public record, counted from its account's fills, checked against its account, and the shelf of the best of them.
 *
 * - **The record** (`botRecord`): what the bot made after every fee, from the fills on its account and their funding —
 *   never a test on history. A bot's market on its account is the bot's alone, so every fill there moves its position:
 *   its grid's own orders (`fills`) and any other (`outside`) — a liquidation, a stop of the Guard, a close at the
 *   market, a close by hand, a grid started again under a key not listed. Both are counted, so a loss that came from
 *   outside the grid is on the page as large as it was; a record with any outside fill is not whole. What it closed is
 *   counted by the average price of its entries (`realised`); what it still holds at the mark (`open`).
 * - **From the account's first fill** (`from`): the record begins at the earliest fill the account has — on any market —
 *   or at the day it was listed, whichever is earlier. A loss before the listing is never left out.
 * - **The account's other markets** (`elsewhere`): the account is the bot's. A fill on any other market is counted as
 *   well — what it closed less its fees, its funding, and what it still holds at that market's mark — into the same
 *   result, and the record is not whole (`MARKETS`): a loss on a second market is on the page, never beside it.
 * - **Checked against its account** (`account`): the positions its account holds now must be the ones the fills add up
 *   to. A difference means fills the record never saw, and the record is not whole: its figures are not shown at all
 *   (`shown`).
 * - **What else makes a record not whole** (`gaps`): fills, funding or prices read only part of the way, or still being
 *   read, a fee in a token that is not a dollar, a mark not read while something is held, the account or the prices not
 *   read, a listing whose leverage is not the account's. A record that is not whole never stands on the shelf.
 * - **The deepest drop** (`drop`): the largest fall of the result from its own best — at every fill and funding, at every
 *   candle's close, and at the best and the worst price of every candle with what was held through it (`candles`): a
 *   price that rose and fell, or fell and came back, between two fills is in it. Within a candle the record does not know
 *   which came first, so it counts the candle's best before its worst: the drop is never smaller than it was. Said in
 *   dollars and as a share of the bot's money, the same size as the result.
 * - **The money it is said on** (`base`), from the venue alone — never from what the listing says: the most margin its
 *   position ever tied up (its largest position at its price, over its leverage), or, larger, what its grid ties up now
 *   (its position at the mark and its resting orders that open, over its leverage). The leverage is the smaller of the
 *   listing's and the one Hyperliquid holds for the account on its market (`accountLeverage`); the two differ — the
 *   record is not whole (`LEVERAGE`); the account's not read — 1×, the most money its position could have needed.
 * - **Trades and days**: the orders behind its grid's fills (a fill in parts is one trade), whole days since the record
 *   began, its last fill, and whether its grid has an order resting on the venue now (`running`).
 * - **The fees a month on $1 000** (`monthFees`): what a copy of $1 000 would pay in a month at the bot's own pace — its
 *   fees over its money, brought to 30 days (never fewer than one day of record counted).
 * - **The shelf** (`shelfOf`): whole records of running bots with at least `SHELF.minFills` fills of their own grid,
 *   best first by the result after fees less the deepest drop, both as shares of the bot's money; then by more fills,
 *   then by id. A bot under the floor is not on it at all — never a row of zeros.
 *
 * Every sum in dollars (USDC). Pure, no words, no imports: `node --test` imports this module directly.
 */

const DAY_MS = 86_400_000;
/** A month in the fees: 30 days. */
export const RECORD_MONTH_DAYS = 30;
/** The money the fees a month are said on: $1 000. */
export const RECORD_FEES_ON_USD = 1_000;
/** Coins closer than this are no position: sizes come from strings of at most 8 decimals. */
const EPS = 1e-9;
/** How far the account's position may stand from the fills' sum before they differ: sums of decimals drift a little. */
const HELD_EPS = 1e-6;

export const SHELF = {
  /** Fills of its own grid a bot needs before it stands on the shelf. */
  minFills: 10,
  /** Bots the shelf shows at most. */
  size: 6,
  /** Points a curve is drawn with at most, its two ends among them. */
  points: 96,
} as const;

/** One fill on the bot's market as Hyperliquid wrote it on its account. */
export type RecordFill = Readonly<{
  time: number;
  isBuy: boolean;
  price: number;
  /** Coins, above zero. */
  size: number;
  /** Everything the fill paid — Hyperliquid's fee and the builder's (below zero: a maker rebate larger than the builder's part). */
  fee: number;
  /** The builder's part of `fee`: RXN's fee on the fill, never below zero. */
  builderFee: number;
  /** The order it filled: the parts of one order are one trade. Null or absent — the fill is a trade of its own. */
  order?: number | string | null;
  /** The venue closed it: a liquidation. */
  liquidation?: boolean;
}>;

/** One hour's funding on the bot's market: received above zero, paid below. */
export type RecordFunding = Readonly<{ time: number; usdc: number }>;

/** A fill or an hour's funding on another market of the account: the same, with its market. */
export type ElsewhereFill = RecordFill & Readonly<{ coin: string }>;
export type ElsewhereFunding = RecordFunding & Readonly<{ coin: string }>;

/** One order of its grid resting on the venue now: its side, price and coins. */
export type RestingOrder = Readonly<{ isBuy: boolean; price: number; size: number }>;

/** One candle of the bot's market: from `time` to `end`, its lowest, highest and last price. */
export type RecordCandle = Readonly<{ time: number; end: number; low: number; high: number; close: number }>;

/**
 * Why a record is not whole.
 * - `OUTSIDE` — a fill on its market that is not its grid's (counted).
 * - `MARKETS` — fills on other markets of its account (counted).
 * - `LEVERAGE` — the listing's leverage is not the one its account holds on its market, or that was not read (its
 *   money is counted at the smaller, or at 1×).
 * - `ACCOUNT` — its account holds other positions than its fills add up to, or was not read.
 * - `FILLS`, `FUNDING`, `PRICES` — read only part of the way, or not at all.
 * - `READING` — its history is still being read from the venue.
 * - `FEE` — a fee in a token that is not a dollar: not counted.
 * - `MARK` — something is held and its mark is not read.
 */
export type RecordGap = "OUTSIDE" | "MARKETS" | "LEVERAGE" | "ACCOUNT" | "FILLS" | "FUNDING" | "PRICES" | "READING" | "FEE" | "MARK";
/** The gaps a read of the account reports itself: the rest the record finds. */
export type ReadGap = "FILLS" | "FUNDING" | "PRICES" | "READING" | "FEE";

const GAP_ORDER: readonly RecordGap[] = ["OUTSIDE", "MARKETS", "LEVERAGE", "ACCOUNT", "FILLS", "FUNDING", "PRICES", "READING", "FEE", "MARK"];

/** Gaps a record's figures stand with: counted, or counted on less than they may have been — said beside them, off the shelf. */
const SHOWN_WITH: ReadonlySet<RecordGap> = new Set(["OUTSIDE", "MARKETS", "LEVERAGE"]);

export type BotRecordInput = Readonly<{
  /** Fills of its grid's own orders. */
  fills: readonly RecordFill[];
  /** Every other fill on its market on the account. */
  outside?: readonly RecordFill[];
  /** The funding of its market. */
  funding: readonly RecordFunding[];
  /** The market's mark now; null — not read. */
  mark: number | null;
  /** Fills on every other market of the account, their funding, and those markets' marks now (absent or null — not read). */
  elsewhere?: readonly ElsewhereFill[];
  elsewhereFunding?: readonly ElsewhereFunding[];
  elsewhereMarks?: Readonly<Record<string, number | null | undefined>>;
  /** The market's candles over the record; null or absent — not read. */
  candles?: readonly RecordCandle[] | null;
  /** The position the account holds on the market now, signed coins; null or absent — not read. */
  account?: number | null;
  /** What the account holds on its other markets now, by market, where read (a market not named is not checked). */
  accountElsewhere?: Readonly<Record<string, number>> | null;
  /** Orders of its grid resting on the venue now; null or absent — not read. */
  orders?: number | null;
  /** Those orders themselves, for what its grid ties up now; null or absent — not read. */
  resting?: readonly RestingOrder[] | null;
  /** The rule's side: which of its resting orders open. */
  side?: "long" | "short";
  /** What the read of the account itself reports as read only in part. */
  readGaps?: readonly ReadGap[];
  /** The listing's leverage. */
  leverage?: number;
  /** The leverage Hyperliquid holds for the account on its market; null or absent — not read. */
  accountLeverage?: number | null;
  /** The day it was listed: the record begins there, or at the account's first fill if that is earlier. */
  since: number;
  now: number;
  /** Points of the curve at most (`SHELF.points`). */
  points?: number;
}>;

export type BotRecord = Readonly<{
  /** Fills of its grid's own orders, and the trades behind them. */
  fills: number;
  trades: number;
  /** Fills on its market that were not its grid's, and of them the venue's liquidations. */
  outsideFills: number;
  liquidations: number;
  /** When the record begins: the account's first fill, or the day it was listed if earlier. */
  from: number;
  /** Whole days since the record began. */
  days: number;
  firstAt: number | null;
  /** Its last fill on the market, its own or not. */
  lastAt: number | null;
  /** What its closes made before fees, by the average price of its entries. */
  realised: number;
  /** Every fee its fills paid, and RXN's part of them. */
  fees: number;
  rxnFees: number;
  funding: number;
  /** What it holds by its fills: signed coins, and their average entry (null — nothing held). */
  held: number;
  entry: number | null;
  /** What its account holds on the market now; null — not read. */
  accountHeld: number | null;
  /** What it holds makes or loses at the mark; null — something is held and the mark is not read. */
  open: number | null;
  /** The result: realised less every fee, with funding and what is held at the mark. */
  net: number;
  netShare: number;
  /** The deepest fall from its best, dollars (0 or more) and as a share of its money. */
  drop: number;
  dropShare: number;
  /** The money its shares are of, and where that figure comes from: its largest position, or its grid now (larger). */
  base: number;
  baseFrom: "position" | "grid";
  /** The leverage its money is counted at, the listing's, and the account's (null — not read). */
  leverageUsed: number;
  leverageListed: number;
  leverageAccount: number | null;
  /** The account's other markets: their names, their fills, and what they came to after fees and funding (null — what is held there is not priced). */
  elsewhere: Readonly<{ markets: readonly string[]; fills: number; net: number | null }>;
  /** Why it is not whole, each once; empty — whole. */
  gaps: readonly RecordGap[];
  whole: boolean;
  /** Whether its figures may be shown: every gap is one they are counted with. */
  shown: boolean;
  /** Its grid has an order resting on the venue now; null — not read. */
  running: boolean | null;
  /** The result along time, from the start at nothing: `[t, dollars]`, the last point now. */
  curve: readonly (readonly [t: number, value: number])[];
  /** What $1 000 run this way pays in fees a month at this pace — every fee and RXN's part; null — no fill, or no money. */
  monthFees: Readonly<{ total: number; rxn: number }> | null;
}>;

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const positive = (n: unknown): n is number => finite(n) && n > 0;
const sign = (n: number): -1 | 0 | 1 => (n > EPS ? 1 : n < -EPS ? -1 : 0);
const shareOf = (value: number, of: number): number => (of > 0 && finite(value) ? value / of : 0);

/** A position kept by the average price of its entries: what a fill closes is realised against it. */
type Book = { held: number; entry: number | null; realised: number };

function applyFill(book: Book, isBuy: boolean, price: number, size: number): void {
  const way = isBuy ? 1 : -1;
  const held = book.held;
  if (sign(held) === 0 || sign(held) === way) {
    const after = held + way * size;
    book.entry = sign(held) === 0 ? price : ((Math.abs(held) * (book.entry ?? price)) + size * price) / Math.abs(after);
    book.held = after;
    return;
  }
  const closes = Math.min(size, Math.abs(held));
  book.realised += closes * (price - (book.entry ?? price)) * sign(held);
  const after = held + way * size;
  if (sign(after) === 0) {
    book.held = 0;
    book.entry = null;
  } else if (sign(after) !== sign(held)) {
    /* Past flat: what is left opens at this price. */
    book.held = after;
    book.entry = price;
  } else {
    book.held = after;
  }
}

/**
 * At most `count` points of a curve, its first and last always kept: the rest in even buckets, each giving its lowest
 * and its highest point in their order — a dip or a peak between two chosen points is never drawn away.
 */
export function curvePoints(curve: readonly (readonly [number, number])[], count: number = SHELF.points): readonly (readonly [number, number])[] {
  const n = Math.max(2, Math.floor(count));
  if (curve.length <= n) return curve;
  const inner = curve.slice(1, -1);
  const buckets = Math.floor((n - 2) / 2);
  const out: (readonly [number, number])[] = [curve[0]!];
  if (buckets === 0) {
    /* One point between the ends: the lowest, the one a drop is about. */
    if (n - 2 >= 1) out.push(inner.reduce((a, b) => (b[1] < a[1] ? b : a)));
  } else {
    for (let b = 0; b < buckets; b += 1) {
      const part = inner.slice(Math.floor((b * inner.length) / buckets), Math.floor(((b + 1) * inner.length) / buckets));
      if (part.length === 0) continue;
      let low = 0;
      let high = 0;
      part.forEach((p, i) => {
        if (p[1] < part[low]![1]) low = i;
        if (p[1] > part[high]![1]) high = i;
      });
      for (const i of low === high ? [low] : low < high ? [low, high] : [high, low]) out.push(part[i]!);
    }
  }
  out.push(curve[curve.length - 1]!);
  return out;
}

const fillOk = (f: RecordFill) => positive(f.price) && positive(f.size) && finite(f.fee) && finite(f.builderFee) && f.builderFee >= 0;

/**
 * The bot's record from its account's fills and funding from its first fill (or the day it was listed) to `now`, with
 * what it holds at the marks, its market's candles, and its account read now. A fill that is not one — no price, no
 * size, a time outside — is left out; nothing is invented in its place.
 */
export function botRecord(input: BotRecordInput): BotRecord {
  const { now } = input;
  const own0 = input.fills.filter((f) => finite(f.time) && f.time <= now && fillOk(f));
  const outside0 = (input.outside ?? []).filter((f) => finite(f.time) && f.time <= now && fillOk(f));
  const elsewhere0 = (input.elsewhere ?? []).filter((f) => typeof f.coin === "string" && finite(f.time) && f.time <= now && fillOk(f));
  const firstFill = [...own0, ...outside0, ...elsewhere0].reduce((m, f) => Math.min(m, f.time), Number.POSITIVE_INFINITY);
  /* The record begins at the account's first fill, or the day it was listed if that is earlier: nothing before is left out. */
  const since = Math.min(finite(input.since) ? input.since : now, firstFill);
  const inTime = (t: number) => finite(t) && t >= since && t <= now;
  const own = own0.filter((f) => inTime(f.time));
  const outside = outside0.filter((f) => inTime(f.time));
  const elsewhere = elsewhere0.filter((f) => inTime(f.time));
  const funding = input.funding.filter((r) => inTime(r.time) && finite(r.usdc));
  const elsewhereFunding = (input.elsewhereFunding ?? []).filter((r) => typeof r.coin === "string" && inTime(r.time) && finite(r.usdc));
  const candles = (input.candles ?? [])
    .filter((c) => finite(c.time) && finite(c.end) && c.end > c.time && c.end > since && c.time <= now && positive(c.low) && positive(c.high) && positive(c.close) && c.low <= c.high)
    .slice()
    .sort((a, b) => a.time - b.time);
  type Step = Readonly<{ time: number; fill: RecordFill | null; coin: string | null; funding: number }>;
  const steps: Step[] = [...own, ...outside].map((fill) => ({ time: fill.time, fill, coin: null, funding: 0 }));
  for (const f of elsewhere) steps.push({ time: f.time, fill: f, coin: f.coin, funding: 0 });
  for (const r of funding) steps.push({ time: r.time, fill: null, coin: null, funding: r.usdc });
  for (const r of elsewhereFunding) steps.push({ time: r.time, fill: null, coin: r.coin, funding: r.usdc });
  /* Funding at the same moment as a fill comes after it: an hour's funding is paid on what was held through the hour. */
  steps.sort((a, b) => a.time - b.time || (a.fill ? 0 : 1) - (b.fill ? 0 : 1));

  const book: Book = { held: 0, entry: null, realised: 0 };
  /* The account's other markets, each kept by the average price of its entries, at the last price it traded. */
  const others = new Map<string, Book & { price: number; fees: number; paid: number; fills: number }>();
  const otherOf = (coin: string) => {
    let o = others.get(coin);
    if (!o) others.set(coin, (o = { held: 0, entry: null, realised: 0, price: 0, fees: 0, paid: 0, fills: 0 }));
    return o;
  };
  const listedLeverage = positive(input.leverage) ? input.leverage : 1;
  const accountLeverage = positive(input.accountLeverage) ? input.accountLeverage : null;
  /* Its money at the smaller of the listing's leverage and the account's; the account's not read — at 1×. */
  const leverage = accountLeverage === null ? 1 : Math.min(listedLeverage, accountLeverage);
  let fees = 0;
  let rxnFees = 0;
  let paid = 0;
  let price: number | null = null;
  let best = 0;
  let drop = 0;
  let margin = 0;
  const curve: (readonly [number, number])[] = [[since, 0]];
  const othersValue = () => {
    let v = 0;
    for (const o of others.values()) v += o.realised - o.fees + o.paid + (sign(o.held) === 0 ? 0 : o.held * (o.price - (o.entry ?? o.price)));
    return v;
  };
  const valueAt = (at: number | null) => book.realised - fees + paid + othersValue() + (sign(book.held) === 0 || at === null ? 0 : book.held * (at - (book.entry ?? at)));
  const mark = (value: number) => {
    best = Math.max(best, value);
    drop = Math.max(drop, best - value);
  };
  /* The margin its position tied up, at the price it traded: the most of it is the least its money can have been. */
  const tieUp = (at: number) => {
    margin = Math.max(margin, (Math.abs(book.held) * at) / leverage);
  };

  /* The candle the steps are in now; each position held in it is marked at its best price, then at its worst — the
     drop is never smaller than it was — the worst drawn once at its middle. */
  let ci = 0;
  let open: RecordCandle | null = null;
  let worst = Number.POSITIVE_INFINITY;
  const probe = (c: RecordCandle) => {
    if (sign(book.held) === 0) return;
    const low = valueAt(c.low);
    const high = valueAt(c.high);
    best = Math.max(best, low, high);
    const value = Math.min(low, high);
    drop = Math.max(drop, best - value);
    worst = Math.min(worst, value);
  };
  const drawWorst = (c: RecordCandle) => {
    if (Number.isFinite(worst)) curve.push([Math.min(now, Math.max(since, c.time + (c.end - c.time) / 2)), worst]);
    worst = Number.POSITIVE_INFINITY;
  };
  const advance = (to: number) => {
    for (;;) {
      if (open && open.end <= to) {
        drawWorst(open);
        price = open.close;
        const value = valueAt(price);
        mark(value);
        curve.push([open.end, value]);
        open = null;
        continue;
      }
      if (open) return;
      if (ci < candles.length && candles[ci]!.time <= to) {
        open = candles[ci]!;
        ci += 1;
        probe(open);
        continue;
      }
      return;
    }
  };

  for (const step of steps) {
    advance(step.time);
    if (step.coin !== null) {
      const o = otherOf(step.coin);
      if (step.fill) {
        applyFill(o, step.fill.isBuy, step.fill.price, step.fill.size);
        o.price = step.fill.price;
        o.fees += step.fill.fee;
        o.fills += 1;
      } else o.paid += step.funding;
    } else if (step.fill) {
      applyFill(book, step.fill.isBuy, step.fill.price, step.fill.size);
      fees += step.fill.fee;
      rxnFees += step.fill.builderFee;
      price = step.fill.price;
      tieUp(step.fill.price);
    } else paid += step.funding;
    const value = valueAt(price);
    mark(value);
    curve.push([step.time, value]);
    const inside = open as RecordCandle | null;
    if (inside) probe(inside);
  }
  advance(now);
  const unclosed = open as RecordCandle | null;
  if (unclosed) drawWorst(unclosed);

  const heldNow = sign(book.held) !== 0;
  const markNow = positive(input.mark) ? input.mark : null;
  const open$ = !heldNow ? 0 : markNow === null ? null : book.held * (markNow - (book.entry ?? markNow));
  /* The other markets now: what each still holds at its own mark — one not priced leaves the whole unpriced. */
  let elsewhereNet: number | null = 0;
  let elsewhereFills = 0;
  for (const [coin, o] of others) {
    elsewhereFills += o.fills;
    const m = input.elsewhereMarks?.[coin];
    const held = sign(o.held) === 0 ? 0 : positive(m) ? o.held * (m - (o.entry ?? m)) : null;
    if (held === null || elsewhereNet === null) elsewhereNet = null;
    else elsewhereNet += o.realised - o.fees + o.paid + held;
  }
  const net = book.realised - fees + paid + (open$ ?? 0) + (elsewhereNet ?? othersValue());
  /* The last point is now, at the marks — or, unread, at the last prices known, which the record says is not whole. */
  const last = open$ === null || elsewhereNet === null ? valueAt(price) : net;
  mark(last);
  curve.push([Math.max(since, now), last]);
  curve.sort((a, b) => a[0] - b[0]);

  const account = finite(input.account) ? input.account : null;
  const gaps = new Set<RecordGap>(input.readGaps ?? []);
  if (outside.length > 0) gaps.add("OUTSIDE");
  if (others.size > 0) gaps.add("MARKETS");
  if (accountLeverage === null || accountLeverage !== listedLeverage) gaps.add("LEVERAGE");
  const differs = (has: number, fills: number) => Math.abs(has - fills) > HELD_EPS * Math.max(1, Math.abs(has));
  if (account === null || differs(account, heldNow ? book.held : 0)) gaps.add("ACCOUNT");
  for (const [coin, has] of Object.entries(input.accountElsewhere ?? {})) {
    const o = others.get(coin);
    if (finite(has) && differs(has, o && sign(o.held) !== 0 ? o.held : 0)) gaps.add("ACCOUNT");
  }
  if (open$ === null || elsewhereNet === null) gaps.add("MARK");
  if (input.candles === null || input.candles === undefined) gaps.add("PRICES");
  const gapList = GAP_ORDER.filter((g) => gaps.has(g));

  /* What its grid ties up now: its position at the mark and its resting orders that open, over its leverage. */
  const opening = (input.resting ?? []).filter((o) => o && positive(o.price) && positive(o.size) && (input.side === "short" ? !o.isBuy : o.isBuy));
  const gridNow = ((heldNow && markNow !== null ? Math.abs(book.held) * markNow : 0) + opening.reduce((sum, o) => sum + o.price * o.size, 0)) / leverage;
  const base = Math.max(margin, gridNow);
  const orders = new Set<string>();
  own.forEach((f, i) => orders.add(f.order === null || f.order === undefined ? `f${i}` : `o${String(f.order)}`));
  const all = [...own, ...outside];
  const every = [...all, ...elsewhere];
  const paceDays = Math.max(1, (now - since) / DAY_MS);
  const monthFees =
    all.length === 0 || base === 0
      ? null
      : {
          total: (fees / base) * RECORD_FEES_ON_USD * (RECORD_MONTH_DAYS / paceDays),
          rxn: (rxnFees / base) * RECORD_FEES_ON_USD * (RECORD_MONTH_DAYS / paceDays),
        };
  return {
    fills: own.length,
    trades: orders.size,
    outsideFills: outside.length,
    liquidations: outside.filter((f) => f.liquidation === true).length,
    from: since,
    days: Math.max(0, Math.floor((now - since) / DAY_MS)),
    firstAt: every.length ? Math.min(...every.map((f) => f.time)) : null,
    lastAt: all.length ? Math.max(...all.map((f) => f.time)) : null,
    realised: book.realised,
    fees,
    rxnFees,
    funding: paid,
    held: heldNow ? book.held : 0,
    entry: heldNow ? book.entry : null,
    accountHeld: account,
    open: open$,
    net,
    netShare: shareOf(net, base),
    drop,
    dropShare: shareOf(drop, base),
    base,
    baseFrom: gridNow > margin ? "grid" : "position",
    leverageUsed: leverage,
    leverageListed: listedLeverage,
    leverageAccount: accountLeverage,
    elsewhere: { markets: [...others.keys()].sort(), fills: elsewhereFills, net: elsewhereNet },
    gaps: gapList,
    whole: gapList.length === 0,
    shown: gapList.every((g) => SHOWN_WITH.has(g)),
    running: finite(input.orders) ? input.orders > 0 : null,
    curve: curvePoints(curve, input.points ?? SHELF.points),
    monthFees,
  };
}

/** How a bot stands against the others: its result after fees less its deepest drop, both as shares of its money. */
export const shelfScore = (record: Pick<BotRecord, "netShare" | "dropShare">): number => record.netShare - record.dropShare;

/** Whether a bot may stand on the shelf: enough fills of its own grid, a whole record, and its grid resting orders now. */
export const onShelf = (record: Pick<BotRecord, "fills" | "whole" | "running">): boolean => record.fills >= SHELF.minFills && record.whole && record.running === true;

/**
 * The shelf: the bots that may stand on it (`onShelf`), best first (`shelfScore`), then by more fills, then by id; at
 * most `size`. Empty when none may — the page then shows one example, never zeros.
 */
export function shelfOf<T extends Readonly<{ id: string; record: BotRecord }>>(entries: readonly T[], size: number = SHELF.size): readonly T[] {
  return entries
    .filter((e) => onShelf(e.record))
    .sort((a, b) => shelfScore(b.record) - shelfScore(a.record) || b.record.fills - a.record.fills || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, Math.floor(size)));
}
