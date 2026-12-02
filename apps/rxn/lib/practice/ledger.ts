import type { BookSnapshot, SavedOrder } from './book.ts';
import { PRACTICE_START } from './rules.ts';

/**
 * The practice account: one balance across every market, its journal, and what this browser keeps of it — the journal,
 * each market's open position and orders (`BookSnapshot`), whether practice is on. Kept in the person's browser
 * (`localStorage`), nowhere else; read back defensively — a damaged or foreign record is dropped, never trusted.
 *
 * Also the league's figures from the person's own journal (a mock of the data: no server, no other players, no
 * prizes — the league opens later, on a server that cannot be faked from a browser).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const PRACTICE_STORE_KEY = 'rxn.practice.v1';
/** The journal keeps the newest this many lines; the totals count all of them before they are cut. */
export const LEDGER_KEPT = 1_000;

export type LedgerWhat = 'market' | 'limit' | 'stop' | 'stop_limit' | 'take_profit' | 'stop_loss' | 'close' | 'liquidation' | 'funding' | 'rejected';

/** One line of the account's journal. */
export type LedgerEntry = Readonly<{
  id: string;
  coin: string;
  /** ms on the market's clock. */
  t: number;
  what: LedgerWhat;
  side: 'buy' | 'sell' | null;
  price: string | null;
  size: string | null;
  fee: string;
  /** P/L realised before the fee; for funding, minus what was paid. */
  realised: string;
  /** Counted the worse way: the order inside its bar was not known. */
  worst: boolean;
  /** The position after it, signed. */
  after: string;
  /** The leverage of the order behind it, where it opened or added. */
  leverage: number | null;
  /** The order behind it, by its practice key (`engine.ts` `orderKey`): what its receipt finds its promise by. */
  order?: string | null;
  /**
   * A limit whose fill took from the book — the paper fills one its price already went past at the market, at the taker's
   * rate (`engine/paper-maker.ts`): the journal and its receipt say taker. Absent — it rested, or it is no limit.
   */
  took?: true;
}>;

/**
 * A journal line with the key of the order behind it, where the trade is that order's first leg (`paper-3`, never a TP or
 * SL leg `paper-3:1`): its receipt's promise is kept under that key. `keyOf` — the practice order's key.
 */
export function withOrder(line: LedgerEntry, order: string | null, keyOf: (paper: string) => string): LedgerEntry {
  return order && /^paper-\d+$/.test(order) ? { ...line, order: keyOf(order) } : line;
}

/** What earlier lines summed to, once they were cut from the journal. */
export type Carried = Readonly<{ realised: number; fees: number; funding: number; liquidations: number; trades: number }>;

export const NOTHING_CARRIED: Carried = { realised: 0, fees: 0, funding: 0, liquidations: 0, trades: 0 };

export type Stored = Readonly<{
  v: 1;
  start: number;
  /** Practice was on when the page was left. */
  on: boolean;
  /** ms: when this account began (or was last reset). */
  since: number;
  ledger: readonly LedgerEntry[];
  carried: Carried;
  books: Readonly<Record<string, BookSnapshot>>;
  /** The tab that practises now writes it; a tab that finds another's here no longer writes (`engine.ts`). */
  epoch?: string;
}>;

export function emptyStored(now: number, on = false): Stored {
  return { v: 1, start: PRACTICE_START, on, since: now, ledger: [], carried: NOTHING_CARRIED, books: {} };
}

/** The account's figures from its journal: cash is the start with what was realised, less fees; funding is in it. */
export type Totals = Readonly<{ cash: number; realised: number; fees: number; funding: number; liquidations: number; trades: number }>;

const fills = (e: LedgerEntry) => e.what !== 'funding' && e.what !== 'rejected';

export function totalsOf(start: number, ledger: readonly LedgerEntry[], carried: Carried = NOTHING_CARRIED): Totals {
  let realised = carried.realised;
  let fees = carried.fees;
  let funding = carried.funding;
  let liquidations = carried.liquidations;
  let trades = carried.trades;
  for (const e of ledger) {
    const r = Number(e.realised);
    const f = Number(e.fee);
    if (e.what === 'funding') funding -= r;
    else realised += r;
    fees += f;
    if (e.what === 'liquidation') liquidations += 1;
    if (fills(e)) trades += 1;
  }
  const round = (n: number) => Math.round(n * 1e8) / 1e8;
  return { cash: round(start + realised - funding - fees), realised: round(realised), fees: round(fees), funding: round(funding), liquidations, trades };
}

/** New lines into the journal: the newest kept, what is cut carried in the sums. */
export function appendLedger(ledger: readonly LedgerEntry[], carried: Carried, added: readonly LedgerEntry[]): { ledger: LedgerEntry[]; carried: Carried } {
  const seen = new Set(ledger.map((e) => e.id));
  const all = [...ledger, ...added.filter((e) => !seen.has(e.id))];
  if (all.length <= LEDGER_KEPT) return { ledger: all, carried };
  const cut = all.slice(0, all.length - LEDGER_KEPT);
  const sums = totalsOf(0, cut);
  return {
    ledger: all.slice(-LEDGER_KEPT),
    carried: {
      realised: carried.realised + sums.realised,
      fees: carried.fees + sums.fees,
      funding: carried.funding + sums.funding,
      liquidations: carried.liquidations + sums.liquidations,
      trades: carried.trades + sums.trades,
    },
  };
}

// ---------- Reading back what the browser kept ----------

const DECIMAL = /^-?\d{1,15}(\.\d{1,18})?$/;
const isDec = (v: unknown): v is string => typeof v === 'string' && DECIMAL.test(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A price, a size of an order, a margin: a decimal above zero. */
const isPositive = (v: unknown): v is string => isDec(v) && Number(v) > 0;
const isSide = (v: unknown): v is 'buy' | 'sell' => v === 'buy' || v === 'sell';
const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,23}$/;
/** A practice order's key: the tab, the market, the book's generation and the paper order (`engine.ts` `orderKey`). */
const ORDER_KEY = /^p\|[a-z0-9]{1,16}\|[A-Za-z0-9._:-]{1,24}\|\d{1,6}\|paper-\d{1,9}$/;
const WHATS: readonly LedgerWhat[] = ['market', 'limit', 'stop', 'stop_limit', 'take_profit', 'stop_loss', 'close', 'liquidation', 'funding', 'rejected'];
const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function entryOf(raw: unknown): LedgerEntry | null {
  const r = record(raw);
  if (!r) return null;
  if (typeof r.id !== 'string' || r.id.length > 80 || typeof r.coin !== 'string' || !COIN.test(r.coin) || !isNum(r.t)) return null;
  if (!WHATS.includes(r.what as LedgerWhat)) return null;
  if (!(r.side === null || isSide(r.side)) || !(r.price === null || isDec(r.price)) || !(r.size === null || isDec(r.size))) return null;
  if (!isDec(r.fee) || !isDec(r.realised) || !isDec(r.after) || typeof r.worst !== 'boolean') return null;
  if (!(r.leverage === null || (isNum(r.leverage) && r.leverage > 0 && r.leverage <= 100))) return null;
  const order = typeof r.order === 'string' && ORDER_KEY.test(r.order) ? r.order : null;
  return {
    id: r.id,
    coin: r.coin,
    t: r.t,
    what: r.what as LedgerWhat,
    side: r.side,
    price: r.price,
    size: r.size,
    fee: r.fee,
    realised: r.realised,
    worst: r.worst,
    after: r.after,
    leverage: r.leverage,
    ...(order ? { order } : {}),
    ...(r.what === 'limit' && r.took === true ? { took: true as const } : {}),
  };
}

function orderOf(coin: string, raw: unknown): SavedOrder | null {
  const r = record(raw);
  if (!r || !isSide(r.side)) return null;
  const tp = r.tp === null || isPositive(r.tp) ? (r.tp as string | null) : undefined;
  const sl = r.sl === null || isPositive(r.sl) ? (r.sl as string | null) : undefined;
  const triggerKind = r.triggerKind === 'mark' || r.triggerKind === 'last' ? r.triggerKind : null;
  if (tp === undefined || sl === undefined || !triggerKind) return null;
  /* The order's key for its life (`PracticeBook.keyOf`), a practice key of its own market: back, it is the same order —
     its receipt and the algorithm that placed it still know it. A key of another shape or market is dropped, never trusted. */
  const key = typeof r.key === 'string' && ORDER_KEY.test(r.key) && r.key.split('|')[2] === coin ? { key: r.key } : {};
  if (r.type === 'exits') return tp || sl ? { type: 'exits', side: r.side, tp, sl, triggerKind, ...key } : null;
  if (r.type !== 'entry' || (r.kind !== 'limit' && r.kind !== 'stop' && r.kind !== 'stop_limit')) return null;
  if (!isPositive(r.size) || !isPositive(r.leverage) || !(r.price === null || isPositive(r.price)) || !(r.trigger === null || isPositive(r.trigger))) return null;
  if (r.kind === 'limit' && !r.price) return null;
  if (r.kind !== 'limit' && !r.trigger) return null;
  /* A post-only limit's own maker rate: a plain fraction under 1 %, on a limit without TP or SL — else none,
     and the order pays the book's rate. */
  const maker = r.kind === 'limit' && !tp && !sl && typeof r.maker === 'string' && /^\d+(\.\d+)?$/.test(r.maker) && Number(r.maker) < 0.01 ? { maker: r.maker } : {};
  return { type: 'entry', kind: r.kind, side: r.side, size: r.size, price: r.price as string | null, trigger: r.trigger as string | null, triggerKind, tp, sl, leverage: r.leverage, ...key, ...maker };
}

function bookOf(coin: string, raw: unknown): BookSnapshot | null {
  const r = record(raw);
  if (!r || r.v !== 1 || r.coin !== coin || !isNum(r.at) || !isPositive(r.last) || !Array.isArray(r.orders)) return null;
  if (r.margin !== 'isolated' && r.margin !== 'cross') return null;
  const p = record(r.position);
  const position = p && isDec(p.size) && Number(p.size) !== 0 && isPositive(p.entry) && isPositive(p.margin) ? { size: p.size, entry: p.entry, margin: p.margin } : null;
  if (r.position !== null && !position) return null;
  const orders = r.orders.map((o) => orderOf(coin, o));
  if (orders.some((o) => o === null)) return null;
  if (!position && orders.length === 0) return null;
  return { v: 1, coin, at: r.at, last: r.last, ...(isPositive(r.mark) ? { mark: r.mark } : {}), margin: r.margin, position, orders: orders as SavedOrder[] };
}

/** What the browser kept, read back: a damaged or foreign record is dropped, never trusted. */
export function parseStored(text: string | null, now: number): Stored {
  if (!text) return emptyStored(now);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return emptyStored(now);
  }
  const r = record(raw);
  if (!r || r.v !== 1 || !isNum(r.start) || r.start <= 0 || r.start > 1e9) return emptyStored(now);
  const ledger = Array.isArray(r.ledger)
    ? r.ledger
        .map(entryOf)
        .filter((e): e is LedgerEntry => e !== null)
        .slice(-LEDGER_KEPT)
    : [];
  const c = record(r.carried);
  const carried: Carried =
    c && isNum(c.realised) && isNum(c.fees) && isNum(c.funding) && isNum(c.liquidations) && isNum(c.trades)
      ? { realised: c.realised, fees: c.fees, funding: c.funding, liquidations: c.liquidations, trades: c.trades }
      : NOTHING_CARRIED;
  const books: Record<string, BookSnapshot> = {};
  const b = record(r.books);
  if (b)
    for (const [coin, value] of Object.entries(b))
      if (COIN.test(coin)) {
        const book = bookOf(coin, value);
        if (book) books[coin] = book;
      }
  return { v: 1, start: r.start, on: r.on === true, since: isNum(r.since) ? r.since : now, ledger, carried, books, ...(typeof r.epoch === 'string' && r.epoch.length <= 64 ? { epoch: r.epoch } : {}) };
}

// ---------- The league (a mock of its data: no server, no rivals, no prizes) ----------

/** What a week of the practice league will ask: enough trades, a leverage ceiling, the same start for everyone. */
export const LEAGUE_RULES = { minTrades: 10, maxLeverage: 10, start: PRACTICE_START } as const;

export type LeagueScore = Readonly<{
  /** The account against its start, in percent. */
  returnPct: number;
  /** The deepest fall of the balance from a high, in percent. */
  drawdownPct: number;
  /** Sortino of the trades that closed something: mean over the downside deviation; null under two such trades. */
  sortino: number | null;
  trades: number;
  maxLeverage: number | null;
  /** Counted in the league's table: enough trades, never above its leverage. */
  counts: boolean;
}>;

export function leagueScore(start: number, ledger: readonly LedgerEntry[], equity: number): LeagueScore {
  let balance = start;
  let peak = start;
  let drawdown = 0;
  const outcomes: number[] = [];
  let maxLeverage: number | null = null;
  for (const e of ledger) {
    const net = Number(e.realised) - Number(e.fee);
    balance += e.what === 'funding' ? Number(e.realised) : net;
    peak = Math.max(peak, balance);
    if (peak > 0) drawdown = Math.max(drawdown, (peak - balance) / peak);
    if (fills(e) && Number(e.realised) !== 0) outcomes.push(net / start);
    if (e.leverage !== null) maxLeverage = Math.max(maxLeverage ?? 0, e.leverage);
  }
  let sortino: number | null = null;
  if (outcomes.length >= 2) {
    const mean = outcomes.reduce((a, b) => a + b, 0) / outcomes.length;
    const down = Math.sqrt(outcomes.reduce((a, r) => a + Math.min(0, r) ** 2, 0) / outcomes.length);
    sortino = down > 0 ? mean / down : null;
  }
  const trades = ledger.filter(fills).length;
  return {
    returnPct: start > 0 ? ((equity - start) / start) * 100 : 0,
    drawdownPct: drawdown * 100,
    sortino,
    trades,
    maxLeverage,
    counts: trades >= LEAGUE_RULES.minTrades && (maxLeverage === null || maxLeverage <= LEAGUE_RULES.maxLeverage),
  };
}
