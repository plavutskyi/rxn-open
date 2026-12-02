/**
 * The Demo league's own history. Hyperliquid gives only the last 5 000 candles of a market and frame, and the
 * league replays from a start that never moves: read from Hyperliquid alone, its hourly agents would lose their first
 * candles about five months in, its four-hour one in about two years. So every candle and funding row the league reads is
 * kept from its start on (`lib/agents/league-history.ts`), and the replay reads what was kept first and asks Hyperliquid
 * only for what was not kept yet — the same rows either way, so the same board.
 *
 * What is kept of one series — a market and frame, or a market's funding — is a span (`Span`): from its first time
 * asked to the time every row before was asked of Hyperliquid and its answer kept (`to`, exclusive). A span ends just
 * past the last row Hyperliquid gave, unless that row is the last one the ask could have: an answer that stops short is
 * asked again from there, so a late answer never leaves a hole for good. A row missing inside a span is Hyperliquid's own
 * hole: a replay on Hyperliquid's answer alone has it too. Where an ask started before what Hyperliquid still gives
 * (`LEAGUE_HISTORY.horizon`) and its answer begins later, the rows between are lost for good: `lost` is where they end,
 * and nothing before it makes a record — a replay needs every candle from its warm-up on, and one with a hole would be
 * another agent's.
 *
 * Only a row that closed `LEAGUE_HISTORY.settleMs` ago is kept: a candle still open moves, and a moment's grace keeps a
 * candle that just closed from being kept before its last trade is in.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const LEAGUE_HISTORY = {
  /** How long after a candle closes, or a funding hour settles, it may be kept. */
  settleMs: 2 * 60_000,
  /** The most rows Hyperliquid gives of a market and frame: its last 5 000 candles. */
  horizon: 5_000,
} as const;

/** One row of a series: a candle (its open time) or a funding settlement (its time). */
export type Row = Readonly<{ t: number }>;

/** A stretch of time, `from` included, `to` not. */
export type Stretch = Readonly<{ from: number; to: number }>;

/**
 * What is kept of one series: `from` — its first time asked; `to` — every time before it was asked of Hyperliquid and
 * its answer kept; `lost` — where the latest stretch Hyperliquid could no longer give ends, or null.
 */
export type Span = Readonly<{ from: number; to: number; lost: number | null }>;

/**
 * The end of what may be kept by `now`: every row of a series of `step` (a candle's frame; an hour for funding) whose
 * time is before it has closed, and settled for `settleMs`.
 */
export const closedBefore = (now: number, step: number): number => Math.floor((now - LEAGUE_HISTORY.settleMs) / step) * step;

/**
 * What to ask Hyperliquid for so that what is kept of a series covers `window`: its head before the span, its tail after
 * it — each touching the span, so the span stays one stretch — or the whole window when nothing is kept.
 */
export function asksOf(window: Stretch, span: Span | null): readonly Stretch[] {
  if (window.to <= window.from) return [];
  if (!span) return [window];
  const out: Stretch[] = [];
  if (window.from < span.from) out.push({ from: window.from, to: span.from });
  if (span.to < window.to) out.push({ from: span.to, to: window.to });
  return out;
}

/** The rows of an answer inside `stretch`: once each (the first of a time), oldest first. */
export function rowsIn<T extends Row>(got: readonly T[], stretch: Stretch): T[] {
  const seen = new Set<number>();
  const out: T[] = [];
  for (const r of [...got].sort((a, b) => a.t - b.t)) {
    if (r.t < stretch.from || r.t >= stretch.to || seen.has(r.t)) continue;
    seen.add(r.t);
    out.push(r);
  }
  return out;
}

/**
 * Where a stretch Hyperliquid can no longer give ends, or null: an ask that started before its last `horizon` rows of
 * `step` at `now` and whose answer (`got`, inside the ask) begins later — or never. Null for a series with no horizon
 * (funding) and for an ask Hyperliquid still has whole: a row missing there is its own hole.
 */
export function lostOf(ask: Stretch, got: readonly Row[], now: number, step: number, horizon: number | null = LEAGUE_HISTORY.horizon): number | null {
  if (horizon === null) return null;
  const oldest = Math.floor(now / step) * step - horizon * step;
  if (ask.from >= oldest) return null;
  const first = got.find((r) => r.t >= ask.from && r.t < ask.to)?.t ?? ask.to;
  return first > ask.from ? first : null;
}

/**
 * What one answer lets a span claim: from the ask's start to its end when the answer reaches the ask's last `step`,
 * else just past its last row — what came after is asked again; nothing at all, unless the whole ask was lost. Null:
 * nothing to claim.
 */
export function coveredOf(ask: Stretch, got: readonly Row[], step: number, lost: number | null): Stretch | null {
  const inside = got.filter((r) => r.t >= ask.from && r.t < ask.to);
  const last = inside.reduce<number | null>((t, r) => Math.max(t ?? r.t, r.t), null);
  const to = last === null ? lost : last >= ask.to - step ? ask.to : last + 1;
  return to === null || to <= ask.from ? null : { from: ask.from, to };
}

/**
 * The span after `covered` was kept, or the span as it was when `covered` does not touch it (a head that stopped short
 * of it; it is asked again): its start only earlier, its end only later, a lost stretch only later. The store widens it
 * the same way on its own side, so two runs at once never narrow it.
 */
export function widened(span: Span | null, covered: Stretch, lost: number | null): Span | null {
  const latest = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b));
  if (!span) return { from: covered.from, to: covered.to, lost };
  if (covered.to < span.from || covered.from > span.to) return span;
  return { from: Math.min(span.from, covered.from), to: Math.max(span.to, covered.to), lost: latest(span.lost, lost) };
}

/** Rows kept and rows Hyperliquid gave as one series, oldest first: a time kept stands, whatever a later answer says. */
export function mergeRows<T extends Row>(kept: readonly T[], got: readonly T[]): T[] {
  const byTime = new Map<number, T>();
  for (const r of kept) if (!byTime.has(r.t)) byTime.set(r.t, r);
  for (const r of got) if (!byTime.has(r.t)) byTime.set(r.t, r);
  return [...byTime.values()].sort((a, b) => a.t - b.t);
}

/**
 * How a replay reads a series whose rows it uses up to `window.to` (exclusive): `kept` — what to take from the store,
 * `ask` — what to ask Hyperliquid for after it, or null when nothing after the span can be used yet. With nothing kept
 * that reaches back to the window's start, Hyperliquid alone, as before anything was kept (`kept` null).
 */
export function readOf(window: Stretch, span: Span | null): Readonly<{ kept: Stretch | null; ask: Stretch | null }> {
  if (!span || span.from > window.from) return { kept: null, ask: window };
  return { kept: { from: window.from, to: span.to }, ask: span.to < window.to ? { from: span.to, to: window.to } : null };
}

/** A series with nothing before its latest lost stretch: no record reaches across it. */
export const afterLost = <T extends Row>(rows: readonly T[], lost: number | null): readonly T[] => (lost === null ? rows : rows.filter((r) => r.t >= lost));
