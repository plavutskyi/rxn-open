/**
 * Predictions that ended: sides of Hyperliquid's outcome markets (HIP-4) that settled while the person held
 * them — a winning side paid a dollar a share, a losing one nothing, by itself, in the account — each with its result
 * over the whole position: what selling and settling brought, less what buying cost. «Mine» lists them apart, quietly,
 * under what is still held.
 *
 * Read off the account's own fills (Hyperliquid's public reads): a side settled where a fill of its coin is the
 * settlement (`dir` names it) and none of its shares are held now. A settled outcome may be gone from the list the tab
 * reads: its name is the one the page last showed for it on this device (`names`), else none — said as the event's
 * number, never made up.
 *
 * **A result only from every fill of the side.** `userFills` answers an account's latest 2,000 fills of every market
 * together: an active trader's buy of a side may be out of it, and a side whose buys are missing would read as a loss of
 * nothing or a win of the whole payout. Every share that left — sold or settled — came in by a buy, so a side whose buys
 * are fewer than the shares that left is short of fills, and so is one whose buys exceed them by more than a fee could
 * take (a sale out of sight). Such a side is won or lost by its settlement, its result unknown: no figure. Where the
 * window is full and a side is short, its buys are looked for before the window (`readSettledFills`: `userFillsByTime`,
 * a few pages at most, once).
 *
 * Fees: Hyperliquid's `fee` holds the builder's (never added twice); in dollars where it is taken in the quote token, in
 * shares where it is taken in the side's own (then fewer shares came in, and the dollars paid were the fill's).
 *
 * `settledViews` is pure; `readSettledFills` asks through the `info` it is handed. Relative imports only: `node --test`
 * imports this module directly.
 */

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** A name the page showed for a side: the event's title, the side's own name, and the event's id on the tab. */
export type HeldName = Readonly<{ title: string; side: string; eventId: string | null }>;

export type SettledView = Readonly<{
  coin: string;
  /** The outcome's number (`#358930` → 35893). */
  outcome: number;
  /** The event's title as last shown here; null when this device never showed it. */
  title: string | null;
  side: string | null;
  eventId: string | null;
  /** The shares the settlement paid on. */
  shares: number;
  /** Won (a dollar a share) or lost (nothing): the settlement's own word. */
  won: boolean;
  /** Whether every fill of the side is in sight: else the figures below are null — the result is not known. */
  known: boolean;
  /** What buying cost, fees in; null when not known. */
  cost: number | null;
  /** What selling before the end and the settlement brought, fees out; null when not known. */
  brought: number | null;
  /** `brought − cost`: the whole position's result; null when not known. */
  result: number | null;
  resultPct: number | null;
  /** When it settled, ms. */
  at: number;
}>;

type Sum = { cost: number; brought: number; bought: number; sold: number; shares: number; won: boolean; at: number; settled: boolean };

/** Hyperliquid's answer to `userFills`: at most this many, the newest. */
export const FILLS_WINDOW = 2_000;
/** Buys a fee taken in shares could leave unaccounted: a part of what was bought. */
const SHARE_FEE_ROOM = 0.01;

const isOutcome = (coin: unknown): coin is string => typeof coin === 'string' && /^#\d{1,15}$/.test(coin);
const isQuote = (token: unknown): boolean => token === undefined || token === null || token === 'USDC' || token === 'USDH' || token === 'USDT0' || token === 'USDE';

function sums(fills: readonly unknown[]): Map<string, Sum> {
  const by = new Map<string, Sum>();
  for (const raw of fills) {
    const f = raw as { coin?: unknown; px?: unknown; sz?: unknown; side?: unknown; dir?: unknown; fee?: unknown; feeToken?: unknown; time?: unknown } | null;
    const coin = isOutcome(f?.coin) ? f.coin : null;
    const px = num(f?.px);
    const sz = num(f?.sz);
    if (!coin || px === null || px < 0 || sz === null || sz <= 0) continue;
    /* Hyperliquid's `fee` is the whole fee, the builder's in it. */
    const fee = num(f?.fee) ?? 0;
    const inShares = !isQuote(f?.feeToken);
    const at = num(f?.time) ?? 0;
    const sum = by.get(coin) ?? { cost: 0, brought: 0, bought: 0, sold: 0, shares: 0, won: false, at: 0, settled: false };
    if (typeof f?.dir === 'string' && /settle/i.test(f.dir)) {
      sum.settled = true;
      sum.shares += sz;
      sum.brought += sz * px - (inShares ? 0 : fee);
      sum.won ||= px >= 0.5;
      sum.at = Math.max(sum.at, at);
    } else if (f?.side === 'B') {
      sum.cost += sz * px + (inShares ? 0 : fee);
      sum.bought += sz - (inShares ? fee : 0);
    } else if (f?.side === 'A') {
      sum.brought += sz * px - (inShares ? fee * px : fee);
      sum.sold += sz;
    }
    by.set(coin, sum);
  }
  return by;
}

/** Whether a side's fills add up: the shares bought are those that left — sold or settled — give or take a fee taken in shares. */
function whole(sum: Sum): boolean {
  const left = sum.sold + sum.shares;
  if (sum.bought + 1e-9 < left) return false;
  return sum.bought - left <= SHARE_FEE_ROOM * sum.bought + 1e-9;
}

/** The settled sides among an account's fills, newest first; those still held (`heldCoins`) are not ended. */
export function settledViews(fills: unknown, heldCoins: ReadonlySet<string>, names: Readonly<Record<string, HeldName>> = {}, most = 20): readonly SettledView[] {
  if (!Array.isArray(fills)) return [];
  const out: SettledView[] = [];
  for (const [coin, sum] of sums(fills as unknown[])) {
    if (!sum.settled || heldCoins.has(coin)) continue;
    const name = names[coin];
    const known = whole(sum);
    const result = known ? sum.brought - sum.cost : null;
    out.push({
      coin,
      outcome: Math.floor(Number(coin.slice(1)) / 10),
      title: name?.title ?? null,
      side: name?.side ?? null,
      eventId: name?.eventId ?? null,
      shares: sum.shares,
      won: sum.won,
      known,
      cost: known ? sum.cost : null,
      brought: known ? sum.brought : null,
      result,
      resultPct: result !== null && sum.cost > 0 ? result / sum.cost : null,
      at: sum.at,
    });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, most);
}

/** The settled sides whose buys are not all in `fills`. */
export function shortSides(fills: readonly unknown[]): readonly string[] {
  return [...sums(fills)].filter(([, s]) => s.settled && !whole(s)).map(([coin]) => coin);
}

type Info = (body: unknown) => Promise<unknown>;

const DAY_MS = 86_400_000;
/** How far back a side's buys are looked for before the window, nearest first: a day, a week, a month. */
const BACK_SPANS_MS = [DAY_MS, 6 * DAY_MS, 23 * DAY_MS] as const;
/**
 * Pages of `userFillsByTime` read at most, once for an address: each weighs 20 and one more for every 20 fills it brings
 * (120 for a full page), so three stay under a third of the page's budget a minute (`lib/market/info.ts`).
 */
export const BACK_PAGES = 3;

const fillId = (f: unknown): string => {
  const r = f as { tid?: unknown; time?: unknown; coin?: unknown; side?: unknown; dir?: unknown } | null;
  return `${String(r?.tid)}|${String(r?.time)}|${String(r?.coin)}|${String(r?.side)}|${String(r?.dir)}`;
};

/** Two reads of an account's fills as one: fills are history — each kept once, whichever read brought it. */
export function mergeFills(kept: readonly unknown[], fresh: readonly unknown[]): readonly unknown[] {
  if (kept.length === 0) return fresh;
  const seen = new Set(fresh.map(fillId));
  return [...fresh, ...kept.filter((f) => !seen.has(fillId(f)))];
}

/**
 * An account's fills to read what ended from: `userFills` — and, where its answer is full and a settled side's buys are
 * not all in it, the fills before it (`userFillsByTime`), nearest first, a page after another, until every such side adds
 * up or `pages` are read. A side still short stays short: its result is said to be unknown, never guessed. Throws where
 * `userFills` is not read.
 */
export async function readSettledFills(user: string, info: Info, pages = BACK_PAGES): Promise<readonly unknown[]> {
  const window = await info({ type: 'userFills', user });
  if (!Array.isArray(window)) throw new Error('userFills');
  if (window.length < FILLS_WINDOW || pages <= 0) return window;
  let short = new Set(shortSides(window));
  if (short.size === 0) return window;
  const seen = new Set(window.map(fillId));
  const all: unknown[] = [...window];
  const times = window.map((f) => num((f as { time?: unknown } | null)?.time)).filter((t): t is number => t !== null);
  if (times.length === 0) return window;
  /* The window's oldest millisecond is read again: the window may end inside it. */
  let end = Math.min(...times);
  let read = 0;
  for (const span of BACK_SPANS_MS) {
    if (read >= pages || short.size === 0 || end <= 0) break;
    const start = Math.max(0, end - span);
    let from = start;
    while (read < pages) {
      const rows = await info({ type: 'userFillsByTime', user, startTime: from, endTime: end, aggregateByTime: false }).catch(() => null);
      read += 1;
      if (!Array.isArray(rows)) break;
      let fresh = 0;
      for (const r of rows) {
        const id = fillId(r);
        if (seen.has(id)) continue;
        seen.add(id);
        all.push(r);
        fresh += 1;
      }
      short = new Set(shortSides(all).filter((c) => short.has(c)));
      if (short.size === 0 || rows.length < FILLS_WINDOW) break;
      /* The next page starts at this one's last millisecond: one order fills many times in one, and a page may end inside it. */
      const last = Math.max(...rows.map((r) => num((r as { time?: unknown } | null)?.time) ?? from));
      from = fresh > 0 ? last : last + 1;
      if (from > end) break;
    }
    end = start;
  }
  return all;
}
