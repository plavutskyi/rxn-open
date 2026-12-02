/**
 * The trail of one answer: every question an answer asked Hyperliquid's `/info`, when it was answered and
 * whether it came from what the server keeps — written down where the read is made (`hl.ts`), where a list is kept
 * (`market.ts`) and where the public REST asks its fixed questions (`lib/v1/fixed.ts`), so the answer's receipt says
 * where each of its numbers came from (`receipt.ts`). Outside a trail nothing is written: the terminal, the bots and
 * the webhooks read as they always did.
 *
 * Server only (it holds the trail in the call's async context). Relative imports only: `node --test` imports this
 * module directly.
 */

import { AsyncLocalStorage } from 'node:async_hooks';

/** One question to Hyperliquid's `/info` as an answer used it. */
export type ReadNote = {
  /** The body sent to `/info`, as the read asked it. */
  readonly request: unknown;
  /** When Hyperliquid answered it (ms): now for a read made, the keeping's own time for one kept. */
  readonly readAt: number;
  /** Answered from what the server keeps, not asked of Hyperliquid for this answer. */
  readonly cached: boolean;
  /**
   * Hyperliquid's answer, for the questions whose answers do not change once given (`FIXED_TYPES`: candles, funding's
   * history, an account's fills) — the receipt names one record of it to check later; for any other, never kept.
   */
  answer?: unknown;
};

/** The questions whose answers hold records that never change once given: a closed candle, a funding payment, a fill. */
export const FIXED_TYPES: ReadonlySet<string> = new Set(['candleSnapshot', 'fundingHistory', 'userFills', 'userFillsByTime']);

type Sink = Readonly<{ notes: ReadNote[]; parent: Sink | null }>;

const trail = new AsyncLocalStorage<Sink>();

/**
 * Writes a read into the running trail — and every trail around it; nothing outside one. `answer` — what Hyperliquid
 * answered, or the promise of it — is kept beside it only for the questions of `FIXED_TYPES`.
 */
export function noteRead(request: unknown, readAt: number, cached: boolean, answer?: unknown): void {
  const sink0 = trail.getStore();
  if (!sink0) return;
  const note: ReadNote = { request, readAt, cached };
  const type = (request as { type?: unknown } | null)?.type;
  if (answer !== undefined && typeof type === 'string' && FIXED_TYPES.has(type)) {
    if (answer instanceof Promise) answer.then((value: unknown) => void (note.answer = value), () => undefined);
    else note.answer = answer;
  }
  for (let sink: Sink | null = sink0; sink; sink = sink.parent) sink.notes.push(note);
}

/** Runs `work` in a trail of its own: its reads are written into `notes` — and into the trail it runs inside, if any. */
export function traced<T>(notes: ReadNote[], work: () => Promise<T>): Promise<T> {
  return trail.run({ notes, parent: trail.getStore() ?? null }, work);
}

/** Runs `work` writing nothing: a reader below another one that writes the question as it was asked (`lib/v1/fixed.ts`). */
export function untraced<T>(work: () => Promise<T>): Promise<T> {
  return trail.exit(work);
}

/** Writes reads made for an answer kept earlier into the running trail again, as kept. */
export function replay(notes: readonly ReadNote[]): void {
  for (const n of notes) noteRead(n.request, n.readAt, true, n.answer);
}

/** Whether a trail is running: a reader writes nothing, and keeps nothing for one, outside it. */
export const tracing = (): boolean => trail.getStore() !== undefined;
