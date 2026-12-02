import type { BookBar, BookFill, BookFunding, BookLevel } from '../../engine/journal-book.ts';
import type { DrawnLine, JournalKept } from './journal-kept.ts';

/**
 * A trade's card on the terminal's own chart: what of the kept trade the chart is handed — the bars it serves
 * for the moment of the trade (`barsFor`), the fills as the chart's own trade marks, the funding payments as its event
 * marks, and the trade's lines as drawings the person did not make: the average entry, the stop and the take-profit each
 * from the moment it stood to the moment it went, the span the trade was open. The lines the person drew on that market
 * stand beside them, and the levels they add on the card are kept with the trade. Pure: the chart's own types are
 * mirrored here so the tests import nothing of the chart. Relative imports only.
 */

export type CardFrame = 's1' | 's5' | 's15' | 'm1' | 'm5' | 'm15' | 'h1' | 'h4' | 'd1';
export const FRAME_MS: Readonly<Record<CardFrame, number>> = { s1: 1_000, s5: 5_000, s15: 15_000, m1: 60_000, m5: 300_000, m15: 900_000, h1: 3_600_000, h4: 14_400_000, d1: 86_400_000 };
export const SECOND_FRAMES: readonly CardFrame[] = ['s1', 's5', 's15'];
export const MINUTE_FRAMES: readonly CardFrame[] = ['m1', 'm5', 'm15', 'h1', 'h4', 'd1'];

/** The chart's resolution of a frame. */
export const resolutionOf = (frame: CardFrame): Readonly<{ kind: 'time'; unit: 'second' | 'minute' | 'hour' | 'day'; span: number }> => {
  const ms = FRAME_MS[frame];
  if (ms < 60_000) return { kind: 'time', unit: 'second', span: ms / 1_000 };
  if (ms < 3_600_000) return { kind: 'time', unit: 'minute', span: ms / 60_000 };
  if (ms < 86_400_000) return { kind: 'time', unit: 'hour', span: ms / 3_600_000 };
  return { kind: 'time', unit: 'day', span: 1 };
};

/** A frame of a resolution the chart asks for; null — one the card does not keep. */
export function frameOf(r: Readonly<{ kind: string; unit?: string; span?: number }>): CardFrame | null {
  if (r.kind !== 'time' || !r.span) return null;
  const ms = r.span * ({ second: 1_000, minute: 60_000, hour: 3_600_000, day: 86_400_000 } as Record<string, number>)[r.unit ?? ''];
  return (Object.entries(FRAME_MS).find(([, v]) => v === ms)?.[0] as CardFrame | undefined) ?? null;
}

/** The frames a card offers: seconds when they were heard for the trade, then the minutes. */
export const framesOf = (kept: Pick<JournalKept, 'seconds'>): readonly CardFrame[] => (kept.seconds?.bars.length ? [...SECOND_FRAMES, ...MINUTE_FRAMES] : MINUTE_FRAMES);

/**
 * The frame a card opens on: the finest that holds the whole trade with room on both sides in about a screen of bars —
 * seconds for a short trade the terminal heard, else the kept minutes' own.
 */
export function openingFrame(kept: Pick<JournalKept, 'openedAt' | 'closedAt' | 'seconds' | 'minutes'>, most = 150): CardFrame {
  const took = Math.max(1, kept.closedAt - kept.openedAt);
  /* What the frame must hold: the history before the entry — the trade's own length, and a few dozen bars at least —
     the trade, and a quarter of it after the close. */
  const fits = (f: CardFrame) => {
    const ms = FRAME_MS[f];
    return (Math.max(took, HISTORY_BARS(most) * ms) + took + Math.max(3 * ms, took * 0.25)) / ms <= most;
  };
  if (kept.seconds?.bars.length) for (const f of SECOND_FRAMES) if (fits(f)) return f;
  const kept1 = kept.minutes ? (Object.entries(FRAME_MS).find(([, v]) => v === kept.minutes!.grain)?.[0] as CardFrame | undefined) : undefined;
  for (const f of MINUTE_FRAMES) if (fits(f)) return kept1 && FRAME_MS[kept1] > FRAME_MS[f] ? kept1 : f;
  return 'd1';
}

/** Bars of history a card shows before the entry at least: thirty on a desk, fewer on a phone's narrower chart. */
export const HISTORY_BARS = (most: number): number => Math.min(30, Math.floor(most / 4));

/** Bars rolled up to a longer frame: each from its first bar's open to its last's close. */
export function rollUp(bars: readonly BookBar[], ms: number): readonly BookBar[] {
  const out: [number, number, number, number, number, number?][] = [];
  for (const [t, o, h, l, c, v] of bars) {
    const start = t - (((t % ms) + ms) % ms);
    const last = out[out.length - 1];
    if (!last || last[0] !== start) out.push(v === undefined ? [start, o, h, l, c] : [start, o, h, l, c, v]);
    else {
      last[2] = Math.max(last[2], h);
      last[3] = Math.min(last[3], l);
      last[4] = c;
      /* The volumes add up; a bar without one leaves the sum without one. */
      last[5] = last[5] === undefined || v === undefined ? undefined : last[5] + v;
      if (last[5] === undefined) last.length = 5;
    }
  }
  return out;
}

/** The kept bars for a frame: the seconds for a second frame, the minutes rolled up for a longer one; null — none kept for it. */
export function barsFor(kept: Pick<JournalKept, 'seconds' | 'minutes'>, frame: CardFrame): readonly BookBar[] | null {
  const ms = FRAME_MS[frame];
  if (ms < 60_000) return kept.seconds?.bars.length ? rollUp(kept.seconds.bars, ms) : null;
  if (!kept.minutes?.bars.length || kept.minutes.grain > ms || ms % kept.minutes.grain !== 0) return null;
  return ms === kept.minutes.grain ? kept.minutes.bars : rollUp(kept.minutes.bars, ms);
}

/** A page of bars as the chart asks for it: the newest `limit` for `init`, older than `timestamp` for `forward`, newer for `backward`. */
export function pageOf(bars: readonly BookBar[], load: 'init' | 'forward' | 'backward', timestamp: number | null, limit: number): Readonly<{ bars: readonly BookBar[]; older: boolean; newer: boolean }> {
  if (load === 'init' || timestamp === null) return { bars: bars.slice(-limit), older: bars.length > limit, newer: false };
  if (load === 'forward') {
    const before = bars.filter(([t]) => t < timestamp);
    return { bars: before.slice(-limit), older: before.length > limit, newer: true };
  }
  const after = bars.filter(([t]) => t > timestamp);
  return { bars: after.slice(0, limit), older: true, newer: after.length > limit };
}

/* ------------------------------------------------------------ marks -- */

export type CardMark = Readonly<{ id: string; kind: 'trade' | 'event'; t: number; price: string | null; side: 'buy' | 'sell' | null; label: string; own: boolean }>;

const sizeText = (sz: number) => Number(sz.toPrecision(6)).toString();

/** Each fill as the chart's own trade mark: B or S and its size, at its moment and price. */
export const fillMarks = (fills: readonly BookFill[], word?: (f: BookFill) => string): readonly CardMark[] => fills.map((f, i) => ({ id: `rxn-fill-${i}-${f.t}`, kind: 'trade', t: f.t, price: String(f.px), side: f.side, label: word ? word(f) : `${f.side === 'buy' ? 'B' : 'S'} ${sizeText(f.sz)}`, own: true }));

/** Each funding payment as an event mark on time alone: its dollars. */
export const fundingMarks = (funding: readonly BookFunding[], word: (usdc: number) => string): readonly CardMark[] => funding.map((f, i) => ({ id: `rxn-funding-${i}-${f.t}`, kind: 'event', t: f.t, price: null, side: null, label: word(f.usdc), own: true }));

/* --------------------------------------------------------- drawings -- */

/** A drawing as the chart keeps it (`@ryntra/core/chart` `Drawing`), the fields the card writes. */
export type CardDrawing = Readonly<{
  schema: 1;
  id: string;
  tool: 'trend' | 'hline' | 'rect' | 'text';
  points: readonly Readonly<{ t: number; price: string }>[];
  style: Readonly<{ color: 'muted' | 'up' | 'down' | 'warn' | null; width: 1 | 2 | 3; dash: 'solid' | 'dashed' | 'dotted' }>;
  props: Readonly<{ text?: string }>;
  locked: boolean;
  hidden: boolean;
  createdAt: number;
  updatedAt: number;
}>;

/** The card's own lines start with this: the person's are the rest. */
export const CARD_PREFIX = 'rxn-';

const price = (n: number) => String(Number(n.toPrecision(10)));

function line(id: string, t0: number, p0: number, t1: number, p1: number, color: CardDrawing['style']['color'], dash: CardDrawing['style']['dash'], width: 1 | 2 = 1, at = t0): CardDrawing {
  return { schema: 1, id, tool: 'trend', points: [{ t: t0, price: price(p0) }, { t: t1, price: price(p1) }], style: { color, width, dash }, props: {}, locked: true, hidden: false, createdAt: at, updatedAt: at };
}

/** The words a card's lines are named with, in the page's language; `outside` — a line past the chart's prices. */
export type LineWords = Readonly<{ entry: (px: string) => string; exit: (px: string) => string; stop: (px: string) => string; stopMoved: (from: string, px: string) => string; target: (px: string) => string; price: (px: number) => string; below?: (label: string) => string; above?: (label: string) => string }>;

const label = (id: string, t: number, px: number, text: string, color: CardDrawing['style']['color']): CardDrawing => ({ schema: 1, id, tool: 'text', points: [{ t, price: price(px) }], style: { color, width: 1, dash: 'solid' }, props: { text }, locked: true, hidden: false, createdAt: t, updatedAt: t });

/** Bars a card's chart stops after the close: a quarter of the trade, three bars at least (`JournalChart.tsx`). */
export const tailOf = (openedAt: number, closedAt: number, frameMs: number): number => Math.max(3 * frameMs, (closedAt - openedAt) * 0.25);

/** Where a card's chart stops: a little after the close — a quarter of the trade, three bars at least — on a bar's edge, never past now. */
export const chartEndOf = (openedAt: number, closedAt: number, frameMs: number, now: number): number => Math.min(now, Math.ceil((closedAt + tailOf(openedAt, closedAt, frameMs)) / frameMs) * frameMs);

/* The chart opens at 10 px a bar with 36 px of room right of the newest, beside a price axis of about 60 px. */
const OPEN_BAR_PX = 10;
const OPEN_ROOM_PX = 36;
const AXIS_PX = 60;

/** How many bars a chart this many pixels wide opens on. */
export const barsInView = (widthPx: number): number => Math.max(12, Math.floor((widthPx - AXIS_PX - OPEN_ROOM_PX) / OPEN_BAR_PX));

/**
 * The prices a card's chart opens on: the lowest and the highest of the `count` bars up to where it stops, with the room
 * the chart leaves under its candles (a tenth of their span) and over them (a fifth). A line between them is on the chart.
 * Null — the kept bars start later than the chart does: its older bars are the venue's, and their prices are not known here.
 */
export function viewRange(bars: readonly BookBar[], end: number, count: number, frameMs: number): Readonly<{ lo: number; hi: number }> | null {
  const from = end - count * frameMs;
  if (!bars.length || bars[0]![0] > from + frameMs) return null;
  const seen = bars.filter(([t]) => t > from && t <= end);
  if (!seen.length) return null;
  const lo = Math.min(...seen.map((x) => x[3]));
  const hi = Math.max(...seen.map((x) => x[2]));
  return { lo: lo - (hi - lo) * 0.1, hi: hi + (hi - lo) * 0.2 };
}

/** A line's name as it stands against the chart's prices: past them, it says which way. */
export function outsideWord(text: string, px: number, range: Readonly<{ lo: number; hi: number }> | null, words: LineWords): string {
  if (!range) return text;
  if (px < range.lo && words.below) return words.below(text);
  if (px > range.hi && words.above) return words.above(text);
  return text;
}

/** How many bars a name takes on the chart: one standing near the chart's right edge moves left by as much. */
const NAME_BARS = 18;

/**
 * The trade's own lines: the span the trade was open, as a box from its highest to its lowest bar; the average entry
 * from the first fill to the close; each stop (down) and take-profit (up) from the moment it stood to the moment it went.
 * On a wide chart each is named on it — the entry a quarter into the trade, a stop or a take-profit where it starts, the
 * exit before the close — never closer to the chart's right edge than a name is long, so none is cut; a line past the
 * chart's prices (`range`, `viewRange`) says so. A narrow chart names them above it only: there the names would cover the fills' own labels.
 */
export function tradeDrawings(input: Readonly<{ openedAt: number; closedAt: number; entry: number | null; exit?: number | null; levels: readonly BookLevel[]; bars: readonly BookBar[]; words?: LineWords; frameMs?: number; narrow?: boolean; range?: Readonly<{ lo: number; hi: number }> | null }>): readonly CardDrawing[] {
  const ms = input.frameMs ?? 60_000;
  const took = Math.max(0, input.closedAt - input.openedAt);
  const end = input.closedAt + tailOf(input.openedAt, input.closedAt, ms);
  const at = (t: number) => Math.max(input.openedAt - 30 * ms, Math.min(t, end - NAME_BARS * ms));
  const range = input.range ?? null;
  const out: CardDrawing[] = [];
  const w = input.narrow ? undefined : input.words;
  const inside = input.bars.filter(([t]) => t >= input.openedAt - 60_000 && t <= input.closedAt);
  if (inside.length) {
    const hi = Math.max(...inside.map((b) => b[2]));
    const lo = Math.min(...inside.map((b) => b[3]));
    out.push({ schema: 1, id: `${CARD_PREFIX}span`, tool: 'rect', points: [{ t: input.openedAt, price: price(hi) }, { t: input.closedAt, price: price(lo) }], style: { color: 'muted', width: 1, dash: 'dotted' }, props: {}, locked: true, hidden: false, createdAt: input.openedAt, updatedAt: input.openedAt });
  }
  if (input.entry !== null) {
    out.push(line(`${CARD_PREFIX}entry`, input.openedAt, input.entry, input.closedAt, input.entry, null, 'dashed'));
    if (w) out.push(label(`${CARD_PREFIX}entry-label`, at(input.openedAt + took * 0.25), input.entry, w.entry(w.price(input.entry)), null));
  }
  input.levels.forEach((l, i) => {
    out.push(line(`${CARD_PREFIX}${l.kind}-${i}`, l.from, l.px, Math.max(l.to, l.from + 1_000), l.px, l.kind === 'stop' ? 'down' : 'up', 'dashed', 2));
    if (!w) return;
    const text = l.kind === 'take-profit' ? w.target(w.price(l.px)) : w.stop(w.price(l.px));
    out.push(label(`${CARD_PREFIX}${l.kind}-label-${i}`, at(l.from), l.px, outsideWord(text, l.px, range, w), l.kind === 'stop' ? 'down' : 'up'));
  });
  if (w && input.exit !== undefined && input.exit !== null) out.push(label(`${CARD_PREFIX}exit-label`, at(input.closedAt - Math.max(4 * ms, took * 0.35)), input.exit, w.exit(w.price(input.exit)), null));
  return out;
}

/* A name on the chart is about 7 px a character with 12 px of room, at 10 px a bar as the chart opens; a line of it is
   about a fourteenth of the candles' price span tall. */
const labelBars = (text: string): number => Math.ceil((text.length * 7 + 12) / OPEN_BAR_PX);
const LABEL_TALL = 0.07;

/**
 * The chart's names kept off one another, in the order given — the earlier stay: a name that would stand on one placed
 * before it (the bars each takes, a line of the chart's price span `span`) moves a line off it, and a little more — a
 * green one up, a red one down, another away from what it met; one with no room within three lines is not written.
 * The fills' marks (`marks`) stand in the way too, each on its bar — but for the bar a name starts on, its own mark's.
 * Anything but a name passes as it is; with no span known, so does every name.
 */
export function keepApart(drawings: readonly CardDrawing[], span: number | null, frameMs: number, marks: readonly Readonly<{ t: number; px: number }>[] = []): readonly CardDrawing[] {
  const tall = span !== null && span > 0 ? span * LABEL_TALL : null;
  if (tall === null) return drawings;
  const placed: { px: number; from: number; to: number }[] = [];
  const bar = (t: number) => Math.floor(t / frameMs) * frameMs;
  const arrows = marks.map((m) => ({ px: m.px, at: bar(m.t) }));
  const out: CardDrawing[] = [];
  for (const d of drawings) {
    if (d.tool !== 'text') {
      out.push(d);
      continue;
    }
    const text = d.props.text ?? '';
    const from = bar(d.points[0]!.t);
    const to = from + labelBars(text) * frameMs;
    const met = (px: number) => placed.find((q) => from < q.to && q.from < to && Math.abs(q.px - px) < tall) ?? arrows.find((m) => m.at > from && m.at < to && Math.abs(m.px - px) < tall);
    let px = Number(d.points[0]!.price);
    const first = met(px);
    if (first) {
      const step = (d.style.color === 'up' ? 1 : d.style.color === 'down' ? -1 : px >= first.px ? 1 : -1) * tall * 1.05;
      let k = 1;
      while (k < 3 && met(px + step * k)) k += 1;
      if (met(px + step * k)) continue;
      px += step * k;
    }
    placed.push({ px, from, to });
    out.push(px === Number(d.points[0]!.price) ? d : { ...d, points: [{ ...d.points[0]!, price: price(px) }] });
  }
  return out;
}

/**
 * The size of each fill beside it on the chart — «+8», «−6» — the fills of one side within `bars` bars of the frame as
 * one label with their sum, so a scalp of many fills does not cover its own candles; kept off one another (`keepApart`,
 * a buy up, a sell down) where the chart's price span `span` is known.
 */
export function fillLabels(fills: readonly BookFill[], frameMs: number, bars = 1, span: number | null = null): readonly CardDrawing[] {
  const groups: { t: number; side: 'buy' | 'sell'; sz: number; value: number }[] = [];
  for (const f of [...fills].sort((a, b) => a.t - b.t)) {
    const last = groups[groups.length - 1];
    /* Fills of one side within `bars` bars of the group's first stand as one label: on a narrow chart, a few bars apart
       is the same place. */
    if (last && last.side === f.side && Math.floor(f.t / frameMs) - Math.floor(last.t / frameMs) < bars) {
      last.sz += f.sz;
      last.value += f.sz * f.px;
    } else groups.push({ t: f.t, side: f.side, sz: f.sz, value: f.sz * f.px });
  }
  return keepApart(
    groups.map((g, i) => label(`${CARD_PREFIX}fill-${i}`, g.t, g.value / g.sz, `${g.side === 'buy' ? '+' : '−'}${Number(g.sz.toPrecision(6))}`, g.side === 'buy' ? 'up' : 'down')),
    span,
    frameMs,
    fills.map((f) => ({ t: f.t, px: f.px })),
  );
}

/** The person's own lines as drawings: across the chart at a price, or a segment. */
export const drawnDrawings = (lines: readonly DrawnLine[], locked: boolean): readonly CardDrawing[] =>
  lines.map((l) =>
    l.kind === 'hline'
      ? { schema: 1, id: l.id, tool: 'hline', points: [{ t: l.t0, price: price(l.p0) }], style: { color: 'warn', width: 1, dash: 'solid' }, props: {}, locked, hidden: false, createdAt: l.t0, updatedAt: l.t0 }
      : line(l.id, l.t0, l.p0, l.t1 ?? l.t0, l.p1 ?? l.p0, 'warn', 'solid', 1, l.t0),
  );

/** A drawing the person made, as the journal keeps it: a level across the chart or a segment; any other tool is not kept. */
export function lineOfDrawing(d: Readonly<{ id: string; tool: string; points: readonly Readonly<{ t: number; price: string }>[]; hidden?: boolean; createdAt?: number }>): DrawnLine | null {
  if (d.hidden || d.id.startsWith(CARD_PREFIX) || !/^[A-Za-z0-9_-]{1,40}$/.test(d.id)) return null;
  const [a, b] = d.points;
  const p0 = Number(a?.price);
  if (!a || !(p0 > 0)) return null;
  if (d.tool === 'hline') return { id: d.id, kind: 'hline', t0: a.t, p0, t1: null, p1: null };
  const p1 = Number(b?.price);
  if ((d.tool === 'trend' || d.tool === 'ray') && b && p1 > 0) return { id: d.id, kind: 'segment', t0: a.t, p0, t1: b.t, p1 };
  return null;
}

/** The lines the person had drawn on that market by the trade's close: what stood then. */
export const drawnBy = (drawings: readonly Parameters<typeof lineOfDrawing>[0][], closedAt: number): readonly DrawnLine[] =>
  drawings
    .filter((d) => (d.createdAt ?? 0) <= closedAt)
    .map(lineOfDrawing)
    .filter((l): l is DrawnLine => l !== null)
    .slice(0, 40);
