/**
 * Fast (the operator's «Degen»): the short price questions Hyperliquid lists — «BTC above $76,637 at 06:00» — one
 * strip per market they follow: the soonest one first, the others of that market as its strikes and times. Hyperliquid
 * has no endless «5 minutes up or down» series: what it lists is what the strips show, and where nothing is due soon a
 * strip shows the next one, never an empty row.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { PredictionEvent } from './hip4.ts';
import { ENGLISH, type Words } from './words.ts';

/** Hyperliquid's own coins first, in this order; then each HIP-3 market by its day's volume. */
const FIRST: readonly string[] = ['BTC', 'ETH', 'SOL', 'HYPE'];

/** How far off a question may be due and still be a fast one. */
export const FAST_HORIZON_MS = 7 * 86_400_000;

export type Strip = Readonly<{
  /** The market the questions follow, as the list names it: «BTC», «xyz:CL». */
  coin: string;
  /** The soonest question due, with a book where one has one. */
  lead: PredictionEvent;
  /** Every question of the market by when it is due, then its level: the lead among them. */
  all: readonly PredictionEvent[];
}>;

/** Whether an event is a short price question: «above a level at a time», due within the horizon. */
export function isFast(event: PredictionEvent, now: number): boolean {
  return event.kind === 'binary' && event.subject.price === 'above' && event.subject.underlying !== null && event.subject.target !== null && event.closesAt !== null && event.closesAt > now && event.closesAt - now <= FAST_HORIZON_MS;
}

/** The strips: one a market, its soonest question due first — one with a book before one without, at the same time. */
export function stripsOf(events: readonly PredictionEvent[], now: number, booked: (e: PredictionEvent) => boolean = () => true): readonly Strip[] {
  const by = new Map<string, PredictionEvent[]>();
  for (const e of events) if (isFast(e, now)) by.set(e.subject.underlying!, [...(by.get(e.subject.underlying!) ?? []), e]);
  const strips: Strip[] = [];
  for (const [coin, list] of by) {
    const all = [...list].sort((a, b) => a.closesAt! - b.closesAt! || a.subject.target! - b.subject.target!);
    /* The soonest due with a book; none has one — the soonest due. */
    const lead = all.find(booked) ?? all[0]!;
    strips.push({ coin, lead, all });
  }
  const volume = (s: Strip) => s.all.reduce((a, e) => a + (e.volume ?? 0), 0);
  const rank = (s: Strip) => (FIRST.includes(s.coin) ? FIRST.indexOf(s.coin) : FIRST.length);
  return strips.sort((a, b) => rank(a) - rank(b) || volume(b) - volume(a) || a.coin.localeCompare(b.coin));
}

/** The time left as a clock: «04:07», from an hour «1:04:07», from a day «2d 4h». */
export function clockWords(ms: number, { t }: Words = ENGLISH): string {
  if (!(ms > 0)) return '0:00';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return t('fast.clockDays', { d: String(d), h: String(h) });
  const mm = String(m).padStart(h > 0 ? 2 : 1, '0');
  return h > 0 ? `${h}:${mm}:${String(sec).padStart(2, '0')}` : `${mm}:${String(sec).padStart(2, '0')}`;
}

/**
 * A price as a strip says it: the digits a price of its size needs — «76,993», «2,247.6», «83.25», «0.4312»; `like` —
 * the digits of another price, so a difference reads as its market does («+$11», «−$2.1»).
 */
export function priceWords(price: number, like: number = price): string {
  if (!Number.isFinite(price)) return '—';
  const size = Math.abs(like);
  const digits = size >= 10_000 ? 0 : size >= 1_000 ? 1 : size >= 10 ? 2 : 4;
  return price.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
