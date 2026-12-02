/**
 * «Stop all and close» for the copies of «Follow»: each closes what it holds by its own count, with its
 * own order — the person's own coins on the same market are not asked — then one more look takes its stops off where it
 * now holds nothing.
 *
 * - **The look already on its way first** (`idle`): a copy's close Hyperliquid refused at the market for its oracle may be
 *   going on the book in it right now. Nothing here is sent until that look ends, so its limit is known — a line of the
 *   copy's — before the close is drawn up, and no close at the market goes beside a limit still in flight.
 * - **Hyperliquid's list read fresh** (`look`): a close of the copy's resting on the book is that close and stays
 *   (`ON_BOOK`, by the list just read — never by what the page remembers); one gone from the book whose fill is not read
 *   keeps its coins aside (`UNREAD`); only the rest goes at the market (`followCloseAll`).
 * - **What each market came to**, in the autopilot's words (`Unclosed`): closed; still open at the market's refusal; or —
 *   refused for its oracle — what its close on the book did.
 *
 * The reads, the sends and the copies come in from the page: this module holds no fetch of its own. Relative imports only:
 * `node --test` imports this module directly.
 */

import { closeOutcome, type OpenOrderLite, type Unclosed } from '../../engine/pilot.ts';
import { followCloseAll, type FollowRun, type FollowSend, type FollowView } from './follow.ts';

/** What a close of a copy's left on the book did: Hyperliquid's answer to it, or why none went. */
export type CopyBooked = Readonly<{ state: string; legs: readonly Readonly<{ kind: string; size?: number }>[]; detail: string | null }> | Readonly<{ refused: unknown }> | Readonly<{ none: 'unread' | 'band' | 'held' | 'SEQ' | 'stuck' }> | null;

/** What a copy's send came to, as the page's signer answers it: Hyperliquid's answer, its refusal — or null, nothing went. */
export type CopySentWord = Readonly<{ state: string; legs: readonly Readonly<{ kind: string; size?: number; detail?: string }>[]; detail: string | null }> | Readonly<{ refused: unknown }> | null;

export type CopiesCloseIo = Readonly<{
  /** The look of the copies already on its way, if any: done — or given up on after a bound the page sets. */
  idle: () => Promise<void>;
  /** One look at every copy now — Hyperliquid's list read fresh, and the copies' money read where due: the orders it read; null — not read. */
  look: () => Promise<readonly OpenOrderLite[] | null>;
  runIds: () => readonly string[];
  find: (runId: string) => FollowRun | null;
  put: (run: FollowRun) => void;
  /** Hyperliquid's word for a look of a copy that reads nothing of the leader, with these orders. */
  view: (run: FollowRun, orders: readonly OpenOrderLite[] | null) => FollowView;
  send: (runId: string, send: FollowSend) => Promise<CopySentWord>;
  /** What the close on the book of a close refused for its oracle did, by that close's operation id — and forgotten. */
  booked: (op: string) => CopyBooked | undefined;
}>;

export type CopiesClosed = Readonly<{ asked: number; closed: number; unclosed: readonly Unclosed[] }>;

/** «Stop all and close» for the copies, once the autopilot holds every opening. */
export async function copiesCloseAll(io: CopiesCloseIo): Promise<CopiesClosed> {
  let asked = 0;
  let closed = 0;
  const unclosed: Unclosed[] = [];
  /* A look sending a copy's close on the book right now: its limit is known first. */
  await io.idle();
  const orders = await io.look().catch(() => null);
  for (const runId of io.runIds()) {
    const run = io.find(runId);
    if (!run) continue;
    const step = followCloseAll(run, io.view(run, orders));
    io.put(step.run);
    /* A market where a stop of the copy's left the list unexplained: nothing went there until its fill is read. */
    for (const coin of step.waits) unclosed.push({ coin, why: 'UNREAD' });
    const going = new Set(step.sends.filter((s) => s.kind === 'place').map((s) => s.coin));
    /* A close of the copy's on the book there stands for all it holds: that is its close — nothing at the market beside it. */
    for (const [coin, why] of Object.entries(step.aside)) {
      if (going.has(coin)) continue;
      asked += 1;
      unclosed.push({ coin, why });
    }
    for (const s of step.sends) {
      if (s.kind !== 'place') continue;
      asked += 1;
      const sent = await io.send(runId, s);
      const lot = 10 ** -(run.markets.find((m) => m.coin === s.coin)?.szDecimals ?? 0);
      let why = closeOutcome({ asked: Number(s.place.orders[0]!.size), lot, said: sent && !('refused' in sent) ? { legs: sent.legs, detail: sent.detail } : null });
      /* Refused at the market for its oracle: what its close on the book did — filled whole, or waiting there. */
      const book = io.booked(s.op);
      const leg = book && 'legs' in book && book.state === 'confirmed' ? book.legs[0] : undefined;
      const none = book && 'none' in book ? book.none : null;
      if (why === 'ORACLE' && leg?.kind === 'filled' && typeof leg.size === 'number' && leg.size >= Number(s.place.orders[0]!.size) - lot / 2) why = null;
      else if (why === 'ORACLE' && (leg?.kind === 'resting' || leg?.kind === 'filled')) why = 'ON_BOOK';
      /* No limit on the book: why, in the market's own words — nothing left to close there is closed, not «still open». */
      else if (why === 'ORACLE' && none === 'held') why = null;
      else if (why === 'ORACLE' && none === 'band') why = 'BAND';
      else if (why === 'ORACLE' && none === 'unread') why = 'BOOK_UNREAD';
      else if (why === 'ORACLE' && none === 'stuck') why = 'BOOK_STUCK';
      /* The rest of the count closed, and a part kept aside for a close of its own on the book: the market is still open for that. */
      if (why === null && step.aside[s.coin]) why = step.aside[s.coin]!;
      if (why) unclosed.push({ coin: s.coin, why });
      else closed += 1;
    }
  }
  /* One more look: the copies' stops off where they now hold nothing. */
  await io.look().catch(() => null);
  return { asked, closed, unclosed };
}
