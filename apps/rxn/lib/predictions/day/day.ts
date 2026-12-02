/**
 * The day's board of the Predictions tab: the biggest win of the last 24 hours and, beside it, the biggest
 * loss in the same markets, read from what a venue publishes about everyone — never a promise, never a pick.
 *
 * What is open, and so what is read:
 *
 * - **Polymarket** publishes its settled positions (Data API v2, no key). `/v2/biggest-winners?time_period=day` ranks the
 *   biggest single winning positions by when their market settled. A loss is not ranked anywhere, so it is looked for in
 *   the markets the day's biggest wins settled in: their holders, lowest result first (`/v2/positions?condition=…&
 *   sort_by=TOTAL_PNL&sort_direction=ASC`) — a side held to the end and settled at nothing.
 * - Those are positions, one side each. A wallet may have held both sides of a market (a market maker, a hedge), so
 *   neither ranking is the board: the few wallets it found are each asked for everything they held in that market,
 *   open and closed (`/v2/positions?condition=…&user=…`, and again with `status=CLOSED`), and the board shows the
 *   wallet's whole result in the market. A hedge that lost one side and made more on the other is no loss.
 * - **Hyperliquid's outcome markets (HIP-4)** publish no holders of a settled side: the side drops out of the list and its
 *   trades are no longer answered. They have no place on the board until they do.
 *
 * Only a market that settled within the last day counts; a result under `LEAST_USD`, a combination of several markets, a
 * market some row of which is not settled, or a wallet that is not one are left out. Nothing found — no board: the page
 * shows no empty band. Wallets travel to the page only shortened (`0x1234…abcd`).
 *
 * Pure. No imports: `node --test` imports this module directly.
 */

export const DAY_MS = 86_400_000;
/** A win or a loss smaller than this is not the day's news. */
export const LEAST_USD = 100;
/** How many of the day's settled markets are searched for a loss: the ones the biggest wins settled in. */
export const LOSS_MARKETS = 6;
/** How many of the biggest single wins, and of the biggest single losses found, have their wallet's market read whole. */
export const CANDIDATES = 3;

export type DayVenue = 'polymarket';

/** One wallet's result in one market of the day, as the band shows it. */
export type DayPlay = Readonly<{
  venue: DayVenue;
  /** The wallet's whole result in the market, dollars: above zero a win, below a loss. */
  usd: number;
  /** What went in, dollars, every side together. */
  stake: number;
  /** What came back, dollars (nothing for a side settled at nothing). */
  paid: number;
  /** The side the result came from, as the venue names it («Yes», «Chargers»). */
  side: string;
  /** The market's question or title. */
  market: string;
  /** The wallet, shortened. */
  who: string;
  /** When the market settled, ms. */
  at: number;
}>;

export type Day = Readonly<{ win: DayPlay | null; loss: DayPlay | null; readAt: number }>;

/** A single position a ranking found: where to look for its wallet's whole result. */
type Found = Readonly<{ usd: number; condition: string; wallet: string; at: number }>;
export type Winner = Found;
export type Loser = Found;
/** A wallet in a market whose whole result is to be read. */
export type Candidate = Readonly<{ condition: string; wallet: string; at: number }>;

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
/** A venue's words, as one clean line: no control characters, no run of spaces, at most `most` characters. */
export function plain(v: unknown, most = 140): string | null {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const line = v.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!line) return null;
  return line.length > most ? `${line.slice(0, most - 1).trimEnd()}…` : line;
}
/** The rows of an answer; null when the answer is not one (unanswered, refused, another shape). */
const rowsOrNull = (body: unknown): readonly unknown[] | null => {
  const data = record(body)?.data;
  return Array.isArray(data) ? data : null;
};
const rows = (body: unknown): readonly unknown[] => rowsOrNull(body) ?? [];
const CONDITION = /^0x[0-9a-f]{64}$/;
const WALLET = /^0x[0-9a-f]{40}$/;
const conditionOf = (v: unknown): string | null => (typeof v === 'string' && CONDITION.test(v.toLowerCase()) ? v.toLowerCase() : null);
const walletOf = (v: unknown): string | null => (typeof v === 'string' && WALLET.test(v.toLowerCase()) ? v.toLowerCase() : null);

/** A wallet as the band shows it: `0x1234…abcd`; null for anything that is not one. */
export function shortAddress(address: unknown): string | null {
  const a = walletOf(address);
  return a === null ? null : `${a.slice(0, 6)}…${a.slice(-4)}`;
}

/** Whether a moment (seconds) falls within the day that ends at `now` (ms); a minute ahead is the clocks' difference. */
const inDay = (sec: number | null, now: number): sec is number => sec !== null && sec * 1000 > now - DAY_MS && sec * 1000 <= now + 60_000;

/** The day's biggest single wins on Polymarket (`/v2/biggest-winners`), biggest first: one market each, settled within the day. */
export function winnersOf(body: unknown, now: number): readonly Winner[] {
  const out: Winner[] = [];
  for (const raw of rows(body)) {
    const r = record(raw);
    if (!r || r.kind !== 'market') continue;
    const usd = num(r.pnl);
    const at = num(r.resolved_at);
    const condition = conditionOf(r.condition_id);
    const wallet = walletOf(r.user_id);
    if (usd === null || usd < LEAST_USD || !inDay(at, now) || condition === null || wallet === null) continue;
    out.push({ usd, condition, wallet, at: at * 1000 });
  }
  return out.sort((a, b) => b.usd - a.usd);
}

/** The markets the day's biggest wins settled in, each once, in their order; at most `most`. */
export function conditionsOf(winners: readonly Winner[], most = LOSS_MARKETS): readonly string[] {
  return [...new Set(winners.map((w) => w.condition))].slice(0, most);
}

/** When each of those markets settled, ms — what a loss in it is dated by. */
export function settledAt(winners: readonly Winner[]): ReadonlyMap<string, number> {
  const at = new Map<string, number>();
  for (const w of winners) if (!at.has(w.condition)) at.set(w.condition, w.at);
  return at;
}

/**
 * The sides held to the end and lost, in one market's holders (`/v2/positions?condition=`): settled at nothing, still
 * held (`redeemable`). Dated by when the market settled; a market not among the day's is not read. Lowest first.
 */
export function losersOf(body: unknown, settled: ReadonlyMap<string, number>): readonly Loser[] {
  const out: Loser[] = [];
  for (const raw of rows(body)) {
    const r = record(raw);
    if (!r || r.redeemable !== true || num(r.current_price) !== 0) continue;
    const condition = conditionOf(r.condition_id);
    const at = condition === null ? undefined : settled.get(condition);
    const usd = num(r.total_pnl);
    const wallet = walletOf(r.proxy_wallet);
    if (condition === null || at === undefined || usd === null || usd > -LEAST_USD || wallet === null) continue;
    out.push({ usd, condition, wallet, at });
  }
  return out.sort((a, b) => a.usd - b.usd);
}

/** Which wallets have their market read whole: the first few found by each ranking, each wallet-and-market once. */
export function candidatesOf(found: readonly (readonly Found[])[], most = CANDIDATES): readonly Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const list of found) {
    let taken = 0;
    for (const f of list) {
      if (taken >= most) break;
      const key = `${f.wallet}:${f.condition}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ condition: f.condition, wallet: f.wallet, at: f.at });
      taken += 1;
    }
  }
  return out;
}

/**
 * One wallet's whole result in one market: every position it held there, open (`/v2/positions?condition=…&user=…`) and
 * closed (the same with `status=CLOSED`), summed. The result is the venue's `total_pnl` of each; what went in, the
 * larger of what the venue counts as cost and what the shares were bought for (a closed position keeps only its fees as
 * cost); what came back, what went in plus the result. The side named is the one the result came from — the biggest
 * part of the same sign. Null when either answer is missing, when the market is not settled in every row (a price other
 * than 0 or 1), or when nothing is held there.
 */
export function walletResultOf(open: unknown, closed: unknown, c: Candidate): DayPlay | null {
  const a = rowsOrNull(open);
  const b = rowsOrNull(closed);
  const who = shortAddress(c.wallet);
  if (a === null || b === null || who === null) return null;
  const parts: { usd: number; stake: number; side: string | null; market: string | null }[] = [];
  for (const raw of [...a, ...b]) {
    const r = record(raw);
    if (!r || conditionOf(r.condition_id) !== c.condition || walletOf(r.proxy_wallet) !== c.wallet) continue;
    const price = num(r.current_price);
    const usd = num(r.total_pnl);
    if (price !== 0 && price !== 1) return null;
    if (usd === null) return null;
    const bought = (num(r.avg_price) ?? 0) * (num(r.total_size) ?? 0);
    const stake = Math.max(num(r.total_cost_usdc) ?? 0, Number.isFinite(bought) ? bought : 0);
    parts.push({ usd, stake, side: plain(r.outcome, 60), market: plain(r.title) });
  }
  if (parts.length === 0) return null;
  const usd = parts.reduce((sum, p) => sum + p.usd, 0);
  const stake = parts.reduce((sum, p) => sum + p.stake, 0);
  const lead = [...parts].filter((p) => Math.sign(p.usd) === Math.sign(usd)).sort((x, y) => Math.abs(y.usd) - Math.abs(x.usd))[0];
  if (!lead?.side || !lead.market || stake <= 0) return null;
  return { venue: 'polymarket', usd, stake, paid: Math.max(0, Math.round((stake + usd) * 100) / 100), side: lead.side, market: lead.market, who, at: c.at };
}

/**
 * The day: the biggest whole result above `LEAST_USD` and the lowest below minus it, among the wallets read whole.
 * Either may be missing; with neither the day is null — the page shows nothing.
 */
export function pickDay(results: readonly (DayPlay | null)[], now: number): Day | null {
  let win: DayPlay | null = null;
  let loss: DayPlay | null = null;
  for (const p of results) {
    if (!p) continue;
    if (p.usd >= LEAST_USD && (!win || p.usd > win.usd)) win = p;
    if (p.usd <= -LEAST_USD && (!loss || p.usd < loss.usd)) loss = p;
  }
  return win || loss ? { win, loss, readAt: now } : null;
}

/** What the stake became, as a multiple («×2.4»); null under a tenth more or without a stake. */
export function multipleOf(play: DayPlay): number | null {
  if (play.stake <= 0 || play.paid <= 0) return null;
  const x = play.paid / play.stake;
  return x >= 1.1 ? Math.round(x * 10) / 10 : null;
}

/** A day as the route hands it to the page: checked again, so the page draws only what it can. */
export function dayOf(body: unknown): Day | null {
  const r = record(body);
  if (!r || r.on !== true) return null;
  const d = record(r.day);
  if (!d) return null;
  const play = (v: unknown, sign: 1 | -1): DayPlay | null => {
    const p = record(v);
    if (!p || p.venue !== 'polymarket') return null;
    const usd = num(p.usd);
    const stake = num(p.stake);
    const paid = num(p.paid);
    const at = num(p.at);
    const side = plain(p.side, 60);
    const market = plain(p.market);
    const who = typeof p.who === 'string' && /^0x[0-9a-f]{4}…[0-9a-f]{4}$/.test(p.who) ? p.who : null;
    if (usd === null || stake === null || paid === null || at === null || !side || !market || !who || Math.sign(usd) !== sign) return null;
    return { venue: 'polymarket', usd, stake, paid, side, market, who, at };
  };
  const win = play(d.win, 1);
  const loss = play(d.loss, -1);
  return win || loss ? { win, loss, readAt: num(d.readAt) ?? 0 } : null;
}
