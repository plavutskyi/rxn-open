/**
 * What a side's button and an outcome's name say, as rules the tests read:
 *
 * - **A side** (`sideOf`) — each side by its own ask against the other's, as the ticket's merged book gives them
 *   (`asksOf`). A side anyone sells keeps its price: always, thin book or not.
 *   - `price` — Yes and No together cost at most a dollar and the spread of the one rule (`THIN_SPREAD`, 10
 *     points): its price over its payout («46.1¢ · 2.2x»).
 *   - `thin` — wider than that, or the other side offered by no one: its price, and «Thin» where the payout stands
 *     («12.3¢ · Thin»).
 *   - `far` — thin, and this side at 97¢ or more (`FAR_ASK`): a price no one means to pay, «Up 99.9¢ / Down 99.9¢»
 *     reads as a fault — «Thin» in place of the price; the event's book shows every order.
 *   - `none` — no one sells it: a dash.
 *   Where the same row says «Thin» already — its chance reads a thin market (`chance.ts`, the same merged book) — a
 *   button does not say it again (`said`): a thin side shows its payout, a far one a dash. One word, once a row.
 * - **A level** (`levelOf`) — an outcome a venue titles with an arrow or a sign — Polymarket's «What price will Bitcoin
 *   hit?» names them «↑ 120,000», «↓ 70,000» — read as the way and the price, so the tab says it in words. An arrow, or
 *   a question that asks what a price will hit or reach, is a touch: «Reaches $120,000», «Dips to $70,000»
 *   (`side.reaches` / `side.dips`); a sign of a question asked at one moment is a side of the line: «Above $120,000»,
 *   «Below $70,000» (`side.above` / `side.below`). Any other name is no level: null.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */
import { THIN_SPREAD } from './chart/river.ts';

/** A side's ask at or past this, in a thin book, is no price to show (`sideOf`, `far`). */
export const FAR_ASK = 0.97;

export type SideState = 'price' | 'thin' | 'far' | 'none';

export function sideOf(ask: number | null, other: number | null): SideState {
  if (ask === null) return 'none';
  if (other !== null && ask + other - 1 <= THIN_SPREAD + 1e-9) return 'price';
  return ask >= FAR_ASK - 1e-9 ? 'far' : 'thin';
}

/** Both sides of an outcome by `sideOf`, each by its own ask. */
export const sidesOf = (asks: Readonly<{ yes: number | null; no: number | null }>): Readonly<{ yes: SideState; no: SideState }> => ({ yes: sideOf(asks.yes, asks.no), no: sideOf(asks.no, asks.yes) });

/**
 * What a button shows in its two places — beside its name, and under it — by its side's state and whether its row
 * says «Thin» already (`said`): the price or nothing; the payout, «Thin», or a dash.
 */
export function sideFigure(state: SideState, said = false): Readonly<{ price: boolean; under: 'times' | 'thin' | 'dash' }> {
  if (state === 'price') return { price: true, under: 'times' };
  if (state === 'thin') return { price: true, under: said ? 'times' : 'thin' };
  if (state === 'far') return { price: false, under: said ? 'dash' : 'thin' };
  return { price: false, under: 'dash' };
}

export type Level = Readonly<{ way: 'above' | 'below' | 'reaches' | 'dips'; price: string }>;

const LEVEL = /^\s*([↑↓<>≥≤])\s*\$?\s*(\d[\d,.]*\s*[kKmMbB]?)\s*$/;
/** A question that asks what a price will touch, not where it will stand: «What price will Bitcoin hit in November?». */
const TOUCH = /\b(hit|hits|reach|reaches|touch|touches)\b/i;

export function levelOf(label: string, question = ''): Level | null {
  const m = LEVEL.exec(label);
  if (!m) return null;
  const up = m[1] === '↑' || m[1] === '>' || m[1] === '≥';
  const touch = m[1] === '↑' || m[1] === '↓' || TOUCH.test(question);
  const way = touch ? (up ? 'reaches' : 'dips') : up ? 'above' : 'below';
  return { way, price: `$${m[2]!.replace(/\s+/g, '').replace(/[kmb]$/, (c) => c.toUpperCase())}` };
}
