import type { DomAnswer } from './dom-hand.ts';

/**
 * What a ladder says of a press once Hyperliquid answered: the line under the rows, its tone, and the mark the row keeps
 * for a moment. Pure, so the page (`Dom.tsx`) and `node --test` say the same.
 *
 * A press on its way hears two things, in either order: the latency meter's sample — the time from the press to
 * Hyperliquid's answer, taken where the order leaves — and the hand's answer, what the order became (`domVerdict`). The
 * time is said as soon as it comes; what the order became is said whenever it comes, with that time beside it. So a part
 * filled is never left green as a whole order because its time came first, and a silence is never said as «sent».
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export type DomTone = 'good' | 'bad' | 'info';
/** What a row's mark says: done, done in part, not known yet (it may have gone), or not done. */
export type DomRowMark = 'ok' | 'part' | 'maybe' | 'bad';
export type DomSaid = Readonly<{ text: string; tone: DomTone; mark: DomRowMark }>;

/** The ladder's words, as the page has them: the dictionary's `dom` namespace and its numbers. */
export type DomSaidWords = Readonly<{
  t: (key: string, values?: Readonly<Record<string, string | number>>) => string;
  /** A count of milliseconds as the line writes it. */
  number: (value: number) => string;
  /** A size in coins as the ladder writes it. */
  size: (coins: number) => string;
  /** The market's coin as the ladder writes it («BTC», «XYZ100»). */
  coin: string;
}>;

/**
 * What an answer says: `done` — the action in the line's words («Market buy 0.01 BTC ≈ $950»), `ms` — the time to
 * Hyperliquid's answer where it is known. A close's or a reverse's end once the account was read again; a silence —
 * «may have gone»; a 429 past its order's expiry — never placed; a part — how much, with the action and the time.
 */
export function domSaid(answer: DomAnswer, done: string, words: DomSaidWords, ms: number | null = answer.ms): DomSaid {
  const { t } = words;
  const took = ms !== null ? ` · ${t('speed', { ms: words.number(Math.round(ms)) })}` : '';
  if (answer.run) {
    const size = answer.run.size ?? 0;
    const text = t(`run.${answer.run.end}`, { size: words.size(Math.abs(size)), side: size > 0 ? 'long' : 'short', coin: words.coin });
    if (answer.run.done) return { text: `${text}${took}`, tone: 'good', mark: 'ok' };
    return { text, tone: answer.run.end === 'unknown' ? 'info' : 'bad', mark: answer.run.end === 'unknown' ? 'maybe' : answer.run.end === 'notClosed' ? 'bad' : 'part' };
  }
  if (answer.verdict === 'unknown') return { text: t('maybeSent'), tone: 'info', mark: 'maybe' };
  if (answer.verdict === 'notPlaced') return { text: t('notPlaced'), tone: 'bad', mark: 'bad' };
  if (answer.verdict === 'partial') return { text: `${t('partFilled', { filled: words.size(answer.filled ?? 0), coin: words.coin })} · ${done}${took}`, tone: 'info', mark: 'part' };
  if (answer.ok) return { text: `${done}${took}`, tone: 'good', mark: 'ok' };
  return { text: t('notSent', { why: answer.said ?? '' }), tone: 'bad', mark: 'bad' };
}

/** A press of the ladder's on its way: when it was pressed (the meter's clock), the time to its answer once sampled. */
export type DomFlight = { readonly stamp: number; readonly timed: boolean; ms: number | null; answered: boolean };

export function domFlight(stamp: number, timed: boolean): DomFlight {
  return { stamp, timed, ms: null, answered: false };
}

/** Whether a sample of the meter is this press's: it is timed, unanswered, and the sample's press is at or after its own. */
export function domSampleFits(flight: DomFlight, samplePress: number): boolean {
  return flight.timed && !flight.answered && flight.ms === null && samplePress >= flight.stamp - 1;
}

/**
 * The meter's sample came for a press before the hand's answer: the time is said at once, as the order's line — what the
 * order became follows with the answer (`domAnswered`), which may say it took only a part.
 */
export function domSampled(flight: DomFlight, ms: number, done: string, words: DomSaidWords): DomSaid {
  flight.ms = ms;
  return { text: `${done} · ${words.t('speed', { ms: words.number(Math.round(ms)) })}`, tone: 'good', mark: 'ok' };
}

/**
 * The hand's answer came for a press: what the order became, always — with the time the meter took, if it came first.
 * Null — nothing went (the confirmation closed): nothing to say.
 */
export function domAnswered(flight: DomFlight, answer: DomAnswer | null, done: string, words: DomSaidWords): (DomSaid & Readonly<{ ms: number | null }>) | null {
  flight.answered = true;
  if (!answer) return null;
  const ms = flight.ms ?? answer.ms;
  return { ...domSaid(answer, done, words, ms), ms };
}
