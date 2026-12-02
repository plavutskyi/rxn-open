/**
 * One step of RXN's own trailing stop (`engine/trail.ts`): the position read, the best price carried, then the engine's
 * word — place the first stop, move it, wait, or end. The stop is an ordinary reduce-only stop at the market through the
 * venue's door (`AlgoPort.placeStop`): on Hyperliquid it carries RXN's builder at the rate of a stop placed by hand, and
 * an expiry on Hyperliquid's clock (`AlgoPort.clock`) — without the clock nothing is placed, and the run waits for it.
 *
 * - **A move places the new stop first** and takes the old one off after: the position is never without a stop. An old
 *   stop that would not come off is tried again every `OLD_EVERY_MS`, within the minute's weight, and nothing else moves
 *   until it is gone — while the position is still read: gone meanwhile, the run ends tidying both, within `TIDY_MS`.
 * - **The new stop's id is written before it goes** (`note`): a tab reloaded meanwhile finds it standing, or not. A stop
 *   whose answer was lost is asked about by its id; a «never heard of» settles nothing (a node behind the venue says it of
 *   an order it has not seen yet, whatever any clock reads). Once Hyperliquid's clock reads past the moment the stop could
 *   land (`stopLandsBy`: its expiry), a cancel by its id settles it: the venue's own answer to an action executed after
 *   that moment — off, it stood and is off now; «never placed», it never went and can no longer. «Never placed» is
 *   cancelled once more a minute later (`STOP_RECHECK_MS`): were the chain that checks expiries behind the clock, a held
 *   request that still landed comes off then. A second stop is never placed beside one still on its way. Not settled within this tab's patience (`UNSURE_MS`), the run ends tidying, said.
 * - **Ending tidies its own stops first** (`finish`): the old stop of a move is taken off and one on its way is settled
 *   before the run is over — the person's Stop, a tab come back after more than `RESUME_MS`, a stop not learned — so it
 *   never leaves two unsaid. The position gone — read so twice, `FLAT_CONFIRM_MS` apart, or its stop fired — its stop
 *   still standing is taken off before the run says the position is closed: a cancel that fails (a 502) is tried again at
 *   its pace, and after `TIDY_MS` the run stops saying its stop still stands (`STOP_LEFT`), or that what became of one on
 *   its way could not be learned (`UNSURE`) — never «closed» with a stop of its own left on the market.
 * - **Its stop taken off while the position stands** (cancelled elsewhere, «Panic») stops the run and says so: it never
 *   places a stop the person took away. A stop that fired is not one taken away.
 * - **Why it waits is said**: the price too near to place it, the activation not reached, the minute's weight, no price,
 *   no answer from the venue, its own stops being tidied.
 * - **With the tab closed** the last stop stays on the venue where it stood: it still protects, it no longer follows.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { EXPIRY_MS } from '../../engine/intent.ts';
import { trailBest, trailNext, trailWeight, TRAIL_WEIGHT_PER_MINUTE } from '../../engine/trail.ts';
import { trailId } from './tags.ts';
import { answered, asked, patienceOver } from './patience.ts';
import { ASK_EVERY_MS, STALE_STEP_MS, type StepGate } from './twap-run.ts';
import type { AlgoPlace, AlgoPort, OwnEnd, OwnTrail, TrailWait } from './types.ts';

/** How long a run may go without a read of its position or a price before it stops. */
export const TRAIL_BLIND_MS = 60_000;
/** How often the venue is asked whether the run's stop still stands. */
export const STANDS_EVERY_MS = 10_000;
/** How often taking an old stop off is tried again. */
export const OLD_EVERY_MS = 5_000;
/** The position is gone once read so on two reads at least this far apart. */
export const FLAT_CONFIRM_MS = 2_000;
/** Before this long after a stop went its action surely can still land: Hyperliquid's clock is not asked about it sooner. */
export const STOP_GONE_MS = 25_000;
/** How long an ending run tries to take its own stops off before it stops saying one still stands. */
export const TIDY_MS = 60_000;
/**
 * How far past the moment a stop could land Hyperliquid's clock must read before a cancel settles it: room for the clocks
 * of the venue's servers to differ — whether that clock is the state a node holds or the time its server keeps, either
 * is at most the venue's own time plus that room.
 */
export const STOP_PAST_MS = 5_000;
/**
 * How long after a cancel settled a stop «never placed» it is cancelled once more by its id. The first cancel is sent once
 * Hyperliquid's clock reads past the moment the stop could land, plus `STOP_PAST_MS`; were the chain that checks expiries
 * behind that clock by more, the held request could still land after it. The second cancel, this much later, takes off a
 * stop that landed so — unless the chain is behind by more than this as well.
 */
export const STOP_RECHECK_MS = 60_000;
/** Room past the engine's span for a stop written down by a tab that is gone: its signing may have come a moment after it was noted. */
export const RELOAD_ROOM_MS = 10_000;

const SAID: ReadonlySet<string> = new Set<TrailWait>(['ACTIVATION', 'NEAR', 'WEIGHT', 'NO_PRICE', 'BUDGET_UNREAD', 'NO_VENUE', 'TIDY']);

export function trailEnded(run: OwnTrail, state: 'done' | 'stopped', end: OwnEnd, now: number, detail: string | null = null): OwnTrail {
  return { ...run, state, end, detail, aliveAt: now, wait: null, finish: null };
}

/** The second cancels still due. */
const rechecksOf = (run: OwnTrail): readonly Readonly<{ key: string; at: number }>[] => run.rechecks ?? [];

/** A running run ending: over now — or, with a second cancel of a stop still due, ending once they are sent (`finish`). */
function endNow(run: OwnTrail, state: 'done' | 'stopped', end: OwnEnd, now: number, detail: string | null = null): OwnTrail {
  return rechecksOf(run).length ? pending(trailFinishing(run, end, state, now, detail), now) : trailEnded(run, state, end, now, detail);
}

/** The run ending with `end` once its own stops are tidied: no move and no new stop from now on. One already ending keeps its word. */
export function trailFinishing(run: OwnTrail, end: OwnEnd, state: 'done' | 'stopped', now: number, detail: string | null = null): OwnTrail {
  return run.finish ? run : { ...run, finish: { end, state, at: now, detail }, wait: 'TIDY' };
}

/** Whether a run has stops of its own to tidy before it may end: an old one of a move, one on its way, or one to cancel once more. */
export const trailUntidy = (run: OwnTrail): boolean => run.old !== null || run.placing !== null || rechecksOf(run).length > 0;

/** The requests sent in the last minute, with the ones sent now. */
const sentNow = (run: OwnTrail, now: number, n: number): readonly number[] => [...run.sent.filter((at) => now - at < 60_000), ...Array.from({ length: n }, () => now)];

/** Waiting with no price, or no word from the venue: past `TRAIL_BLIND_MS`, the run stops and says which. */
function blind(r: OwnTrail, now: number, why: 'NO_PRICE' | 'NO_VENUE' = 'NO_PRICE'): OwnTrail {
  const since = r.blindSince ?? now;
  if (now - since >= TRAIL_BLIND_MS) return endNow(r, 'stopped', why, now);
  return { ...r, aliveAt: now, blindSince: since, wait: why };
}

/**
 * Its own stops not tidied yet: an ending run waits — past `TIDY_MS`, it stops saying one still stands (`STOP_LEFT`), or,
 * one on its way still not settled, that what became of it could not be learned (`UNSURE`).
 */
function pending(r: OwnTrail, now: number): OwnTrail {
  /* The second cancels still due are waited for: `TIDY_MS` counts from when the last of them is due. */
  const rechecks = rechecksOf(r);
  const from = Math.max(r.finish?.at ?? 0, ...rechecks.map((x) => x.at));
  if (r.finish && now - from >= TIDY_MS) return trailEnded(r, 'stopped', r.placing || rechecks.length ? 'UNSURE' : 'STOP_LEFT', now);
  return { ...r, aliveAt: now, ...(r.finish ? { wait: 'TIDY' as const } : {}) };
}

/**
 * On Hyperliquid's clock, the moment past which a stop on its way can no longer land: the one it keeps; its expiry, once
 * said; for a live stop whose expiry was never said (a tab gone before its answer came, an answer that never came), the
 * venue's clock read now — after it went — past the engine's span: it was signed before, and every stop carries an
 * expiry. Null — not known: never settled.
 */
export function stopLandsBy(place: AlgoPlace, placing: OwnTrail['placing'], venueAt: number | null): number | null {
  if (!placing) return null;
  if (typeof placing.landsBy === 'number') return placing.landsBy;
  if (typeof placing.expiresAfter === 'number') return placing.expiresAfter;
  if (place === 'live' && venueAt !== null) return venueAt + EXPIRY_MS + RELOAD_ROOM_MS;
  return null;
}

/**
 * A stop on its way when the tab went away, or not answered: standing or fired, it is the run's stop now; gone, it never
 * went. Never heard of, or not read: settled only by a cancel by its id, sent once Hyperliquid's clock reads past the
 * moment it could land — the venue's own answer, in its order of actions, to an action that comes after that moment:
 * off (it stood, and is off now) or «never placed» (it never went, and can no longer). Otherwise not known yet: `known`
 * false, and nothing else of the run moves. Asked at its pace (`ASK_EVERY_MS`).
 */
async function findPlacing(r: OwnTrail, port: AlgoPort, now: number): Promise<Readonly<{ run: OwnTrail; known: boolean }>> {
  const placing = r.placing!;
  if (now - (r.askedAt ?? 0) < ASK_EVERY_MS[r.place]) return { run: r, known: false };
  const status = await port.stopStatus(r.coin, placing.key).catch(() => null);
  let run: OwnTrail = asked({ ...r, askedAt: now }, now);
  const stop = { key: placing.key, trigger: placing.trigger, size: placing.size };
  if (status === 'open' || status === 'fired') return { run: answered({ ...run, old: run.stop ? { key: run.stop.key, trigger: run.stop.trigger } : run.old, stop, placing: null, checkedAt: now }), known: true };
  if (status === 'gone') return { run: answered({ ...run, placing: null }), known: true };
  const sentAt = placing.at ?? r.aliveAt;
  if (!port.cancelStopSaid || !port.venueTime || now - sentAt < STOP_GONE_MS) return { run, known: false };
  if (now - (run.oldTriedAt ?? 0) < OLD_EVERY_MS || trailWeight(run.sent, now) + 1 > TRAIL_WEIGHT_PER_MINUTE) return { run, known: false };
  /* Hyperliquid's clock first: the cancel goes only once it reads past the moment the stop could land. */
  const venueAt = await port.venueTime().catch(() => null);
  const landsBy = stopLandsBy(r.place, placing, venueAt);
  if (landsBy !== (placing.landsBy ?? null)) run = { ...run, placing: { ...placing, landsBy } };
  if (landsBy === null || venueAt === null || venueAt <= landsBy + STOP_PAST_MS) return { run, known: false };
  const said = await port.cancelStopSaid(r.coin, placing.key).catch(() => null);
  run = { ...run, sent: sentNow(run, now, 1), oldTriedAt: now };
  if (said === 'off') return { run: answered({ ...run, placing: null }), known: true };
  /* «Never placed»: known not to stand now — and cancelled once more later, should the chain have been behind the clock. */
  if (said === 'none') return { run: answered({ ...run, placing: null, rechecks: [...rechecksOf(run), { key: placing.key, at: now + STOP_RECHECK_MS }] }), known: true };
  return { run, known: false };
}

/**
 * The second cancel of a stop settled «never placed» — the first one due, one a step, at a pace and within the minute's
 * weight: answered either way — off (it landed after all, and is off now) or «never placed» — it is done; not answered,
 * it is tried again.
 */
async function recheckStop(r: OwnTrail, port: AlgoPort, now: number): Promise<OwnTrail> {
  const recheck = rechecksOf(r).find((x) => now >= x.at);
  if (!recheck || !port.cancelStopSaid) return r;
  if (now - (r.oldTriedAt ?? 0) < OLD_EVERY_MS || trailWeight(r.sent, now) + 1 > TRAIL_WEIGHT_PER_MINUTE) return r;
  const said = await port.cancelStopSaid(r.coin, recheck.key).catch(() => null);
  const run = { ...r, sent: sentNow(r, now, 1), oldTriedAt: now };
  return said === 'off' || said === 'none' ? { ...run, rechecks: rechecksOf(run).filter((x) => x !== recheck) } : run;
}

/**
 * Whether what the run protects is gone: no position, or one the other way — once its stop fired, or read so twice,
 * `FLAT_CONFIRM_MS` apart (read afresh while it is being confirmed: a read kept a moment is not a second read). `position`
 * — the signed coins read (null — not read); `fired` — its stop fired.
 */
async function goneNow(r: OwnTrail, port: AlgoPort, now: number): Promise<Readonly<{ run: OwnTrail; gone: boolean; fired: boolean; position: number | null }>> {
  const position = await port.position(r.coin, r.flatAt != null).catch(() => null);
  if (position === null) return { run: r, gone: false, fired: false, position };
  const side = position > 0 ? 'long' : position < 0 ? 'short' : null;
  if (side === r.side) return { run: r.flatAt == null ? r : { ...r, flatAt: null }, gone: false, fired: false, position };
  const status = r.stop ? await port.stopStatus(r.coin, r.stop.key).catch(() => null) : null;
  if (status === 'fired') return { run: r, gone: true, fired: true, position };
  if (r.flatAt == null) return { run: { ...r, flatAt: now }, gone: false, fired: false, position };
  if (now - r.flatAt < FLAT_CONFIRM_MS) return { run: r, gone: false, fired: false, position };
  return { run: r, gone: true, fired: false, position };
}

/**
 * One try to take a stop of its own off, at a pace and within the minute's weight: `off` — gone (taken off, fired, or
 * cancelled before); `kept` — it stands, or what became of it is not read (a «never heard of» from a node behind is no
 * proof it went); `later` — not tried now.
 */
async function tryOff(r: OwnTrail, port: AlgoPort, now: number, key: string): Promise<Readonly<{ run: OwnTrail; off: 'off' | 'kept' | 'later' }>> {
  if (now - (r.oldTriedAt ?? 0) < OLD_EVERY_MS || trailWeight(r.sent, now) + 1 > TRAIL_WEIGHT_PER_MINUTE) return { run: r, off: 'later' };
  const ok = await port.cancelStop(r.coin, key).catch(() => false);
  const run = { ...r, sent: sentNow(r, now, 1), oldTriedAt: now };
  if (ok) return { run, off: 'off' };
  const status = await port.stopStatus(r.coin, key).catch(() => null);
  return { run, off: status === 'gone' || status === 'fired' ? 'off' : 'kept' };
}

/** An ending run: its stop taken off too where the position is gone, then over with its word. */
async function tidy(r: OwnTrail, port: AlgoPort, now: number): Promise<OwnTrail> {
  const finish = r.finish!;
  if (finish.end === 'FLAT' && r.stop) {
    const t = await tryOff(r, port, now, r.stop.key);
    if (t.off !== 'off') return pending(t.run, now);
    r = { ...t.run, stop: null };
  }
  /* A second cancel still due: the run ends only once it is sent and answered. */
  if (rechecksOf(r).length) return pending(r, now);
  return trailEnded(r, finish.state, finish.end, now, finish.detail ?? null);
}

export async function trailStep(run: OwnTrail, port: AlgoPort, now: number, note: (run: OwnTrail) => void = () => {}, gate: StepGate = {}): Promise<OwnTrail> {
  if (run.state !== 'running' || run.away) return run;
  const clock = gate.clock ?? (() => Date.now());
  /* A stop settled «never placed» is cancelled once more when due; nothing else waits on it while the run goes on. */
  let r: OwnTrail = await recheckStop(run, port, now);
  /* A stop on its way: found, or known never to have gone, before anything else moves. Not known within this tab's
     patience, the run ends not knowing — still tidying: nothing more is placed, and that stop is still settled if it can
     be, so the run never leaves a second stop unsaid. */
  if (r.placing) {
    const found = await findPlacing(r, port, now);
    r = found.run;
    if (!found.known) {
      if (!r.finish && patienceOver(r, now)) r = trailFinishing(r, 'UNSURE', 'stopped', now);
      return pending(r, now);
    }
  }
  /* The stop a move replaced: taken off before anything else moves — at a pace, within the minute's weight. Meanwhile the
     position is still read: gone, the run ends tidying both its stops — within `TIDY_MS`, never «running» for good. */
  if (r.old) {
    const t = await tryOff(r, port, now, r.old.key);
    r = t.run;
    if (t.off !== 'off') {
      if (!r.finish) {
        const gone = await goneNow(r, port, now);
        r = gone.gone ? trailFinishing(gone.run, 'FLAT', 'done', now) : gone.run;
      }
      return pending(r, now);
    }
    r = { ...r, old: null };
  }
  /* Ending: nothing moves or is placed any more — its stops tidied, then over. */
  if (r.finish) return tidy(r, port, now);
  const gone = await goneNow(r, port, now);
  r = gone.run;
  if (gone.position === null) return blind(r, now);
  const held = Math.abs(gone.position);
  const side = gone.position > 0 ? 'long' : gone.position < 0 ? 'short' : null;
  /* No position, or one the other way: what the run protected is gone — once its stop fired, or read so twice. */
  if (side === null || side !== r.side) {
    if (!gone.gone) return { ...r, aliveAt: now };
    /* Its stop fired: nothing of its own stands. Otherwise its stop comes off before the run says the position is closed. */
    if (gone.fired || !r.stop) return endNow(r, 'done', 'FLAT', now);
    return tidy(trailFinishing(r, 'FLAT', 'done', now), port, now);
  }
  if (r.stop && now - (r.checkedAt ?? 0) >= STANDS_EVERY_MS) {
    const status = await port.stopStatus(r.coin, r.stop.key).catch(() => null);
    r = { ...r, checkedAt: now };
    if (status === 'gone') return endNow(r, 'stopped', 'STOP_GONE', now);
    /* Fired while the position still reads: the next reads say it is gone. */
    if (status === 'fired') return { ...r, aliveAt: now };
  }
  const mark = port.mark(r.coin);
  const mid = port.mid(r.coin);
  const best = trailBest(r.side, trailBest(r.side, r.best, mark), mid);
  r = { ...r, best };
  const step = trailNext({
    side,
    held,
    stopSize: r.stop?.size ?? null,
    pct: r.pct,
    best,
    mark,
    mid,
    stop: r.stop?.trigger ?? null,
    activation: r.activation,
    lastMoveAt: r.lastMoveAt,
    sent: r.sent,
    now,
    szDecimals: r.szDecimals,
    requestsLeft: await port.requestsLeft().catch(() => null),
  });
  if (step.kind === 'wait') {
    if (step.why === 'NO_PRICE') return blind(r, now);
    return { ...r, aliveAt: now, blindSince: null, wait: SAID.has(step.why) ? (step.why as TrailWait) : null };
  }
  if (step.kind === 'done') return endNow(r, 'done', 'FLAT', now);
  if (step.kind === 'stop') return endNow(r, 'stopped', step.code === 'BUDGET' ? 'BUDGET' : 'REFUSED', now);
  /* Hyperliquid's clock, for the stop's expiry: unread, nothing is placed — the run waits for the venue, then says so. */
  if (port.clock && !(await port.clock().catch(() => false))) return blind(r, now, 'NO_VENUE');
  /* The step slept on its way, or the run was stopped meanwhile: nothing goes. */
  if (clock() - now > STALE_STEP_MS) return r;
  if (gate.go && !gate.go()) return r;
  /* Place the new stop — its id written down first — then take the old one off. */
  const placing = { key: trailId(), trigger: step.trigger, size: held, at: now };
  r = { ...r, placing, aliveAt: now, blindSince: null, wait: null };
  note(r);
  const placed = await port.placeStop({ coin: r.coin, side: r.side, size: held, trigger: step.trigger, key: placing.key }).catch(() => null);
  r = { ...r, sent: sentNow(r, now, 1), lastMoveAt: now };
  /* Not answered: found by its id on the next steps — by its expiry, where it said one. */
  if (!placed) return { ...r, placing: { ...placing, expiresAfter: null, landsBy: null } };
  if (placed.unknown) return { ...r, placing: { ...placing, expiresAfter: placed.expiresAfter ?? null, landsBy: placed.expiresAfter ?? null } };
  /* Nothing was signed — Hyperliquid's clock not known, or a read before it failed: the run waits for the venue. */
  if (!placed.ok && (placed.problems.includes('NO_CLOCK') || placed.problems.includes('UNSENT'))) return blind({ ...r, placing: null }, now, 'NO_VENUE');
  if (!placed.ok) return endNow({ ...r, placing: null }, 'stopped', 'REFUSED', now, placed.detail ?? placed.problems[0] ?? null);
  const before = r.stop;
  r = { ...r, stop: { key: placing.key, trigger: placing.trigger, size: placing.size }, placing: null, checkedAt: now, moves: before ? r.moves + 1 : r.moves, old: before ? { key: before.key, trigger: before.trigger } : null };
  if (!r.old) return r;
  const off = await port.cancelStop(r.coin, r.old.key).catch(() => false);
  r = { ...r, sent: sentNow(r, now, 1), oldTriedAt: now };
  return off ? { ...r, old: null } : r;
}
