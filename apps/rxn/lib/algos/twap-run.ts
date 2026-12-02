/**
 * One step of RXN's own TWAP (`engine/slices.ts`): the child on its way first — answered, or found by its id — then the
 * engine's word on what comes next: wait for its time, send it, pass it over, or end. Each child is an ordinary order
 * through the venue's door (`AlgoPort.sendChild`): on Hyperliquid, immediate-or-cancel within its band, RXN's builder on
 * it at the rate of an order that takes — the same check and the same «never sent twice» as any order of the page.
 *
 * - **Its id is written before it goes** (`note`): a tab reloaded meanwhile finds the child by its id and asks what became
 *   of it before anything else is sent.
 * - **Every child carries an expiry** on Hyperliquid's clock (`AlgoPort.clock`, read where the engine has none — a tab in
 *   the background reads nothing else): without one nothing is signed, and the run waits for the venue (`NO_VENUE`).
 * - **An answer lost is never a child that filled nothing, and a «never heard of» is never a child that did not go.** The
 *   venue did not answer (a 5xx, a 429, a timeout): the child is asked about by its id, every `ASK_EVERY_MS`, and the
 *   venue's fills are read beside it. It is known once its status says what it filled, or once the fills show its coins
 *   (an immediate-or-cancel fills whole in the block it lands in). A node behind the venue says «never heard of» of an
 *   order it has not seen yet, whatever any clock reads — so that answer settles nothing. Until the child is known
 *   nothing more is sent; not known after `UNSURE_MS` and `UNSURE_READS` asks of this tab's own (a reload starts them
 *   again), the run stops with what is known (`UNSURE`) — never «filled», never a child sent beside one that may have.
 * - **A run stopped with a child on its way** (the person's Stop, «Panic», the tab away a while) sends nothing more but
 *   still learns that child, within the same patience: the run says what it bought.
 * - **What filled is counted by the engine** (`engine/run-fills.ts`): each child's answer, and the venue's own fills read
 *   over them by the children's ids — on every perp dex, HIP-3 too — whatever the run counted so far, zero included.
 * - **What stops a child** right before it goes: RXN's switch closed (`AlgoPort.mayOpen` — a reduce-only run always
 *   may), the run stopped meanwhile by the person, «Panic» or another tab (`gate.go` — asked here, and again by the engine
 *   before it signs and right before the signed action leaves, with nothing awaited between), or a step that slept on its
 *   way (`STALE_STEP_MS` — a computer put to sleep): nothing is sent on figures that old.
 * - **No price for a due child** for `BLIND_MS`: the run stops and says so. A child refused before it went — the day
 *   limit, the Guard, the budget, the key — stops the run with the venue's words: nothing is sent around a refusal.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { childrenFilled } from '../../engine/run-fills.ts';
import { sliceNext } from '../../engine/slices.ts';
import { answered, asked, patienceOver, UNSURE_MS, UNSURE_READS } from './patience.ts';
import { sliceId } from './tags.ts';
import type { AlgoPlace, AlgoPort, ChildAnswer, OwnChild, OwnEnd, OwnTwap } from './types.ts';

/** How long a due child may wait for a price, or for RXN's word that it may open, before the run stops. */
export const BLIND_MS = 60_000;
/** A child the day held waits this long, twice as long each time in a row, `WAIT_MAX_MS` at most. */
export const WAIT_MS = 2_000;
export const WAIT_MAX_MS = 30_000;
/** How often the venue's fills are read while children fill: Hyperliquid's read weighs 20. */
export const FILLS_EVERY_MS: Readonly<Record<AlgoPlace, number>> = { live: 15_000, practice: 1_000 };
/** How often they are read while a child's coins or price are in doubt. */
export const CHECK_EVERY_MS: Readonly<Record<AlgoPlace, number>> = { live: 5_000, practice: 1_000 };
/** How often the venue is asked about the child on its way. */
export const ASK_EVERY_MS: Readonly<Record<AlgoPlace, number>> = { live: 2_000, practice: 0 };
/** A step longer than this from its start to its order slept on the way: it sends nothing on its old figures. */
export const STALE_STEP_MS = 10_000;

/** What a step asks of the loop that drives it: its clock, and whether the run may still send — not stopped meanwhile. */
export type StepGate = Readonly<{ clock?: () => number; go?: () => boolean }>;

export { UNSURE_MS, UNSURE_READS };

/** The run's sums, the engine's: each child's coins and price, the venue's fills over them where read. */
function summed(run: OwnTwap, children: readonly OwnChild[], venue: Parameters<typeof childrenFilled>[1]): OwnTwap {
  const sent = children.map((c) => ({ key: c.state === 'skipped' ? null : c.key, filled: c.filled, price: c.price, limit: c.limit }));
  const sum = childrenFilled(sent, venue, run.szDecimals);
  const next = children.map((c, i): OwnChild => {
    if (c.state === 'skipped') return c;
    const counted = sum.children[i]!;
    const state = c.state === 'sending' || c.state === 'unknown' ? c.state : counted.filled > 0 ? 'filled' : c.state;
    return { ...c, filled: counted.filled, price: counted.price, state };
  });
  return { ...run, children: next, filled: sum.coins, averagePrice: sum.averagePrice };
}

/** The run with a child's answer counted: never fewer coins than counted before, and the run's sums by the engine. */
export function settled(run: OwnTwap, key: string, answer: Extract<ChildAnswer, { kind: 'settled' }>): OwnTwap {
  const priced = (v: number | null) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  const children = run.children.map((c): OwnChild => {
    if (c.key !== key) return c;
    const filled = Math.max(c.filled, answer.filled > 0 ? answer.filled : 0);
    return { ...c, filled, price: priced(answer.price) ?? c.price, state: filled > 0 ? 'filled' : 'missed' };
  });
  /* Coins without their price are counted all the same: the venue's fills, read sooner while they lack it, price them. */
  return summed({ ...run, sending: run.sending === key ? null : run.sending }, children, null);
}

/**
 * The run over: its state, its code, the venue's words when there are some. A child still on its way stays so — a run
 * stopped meanwhile still learns what became of it (`twapStep`); every end the run reaches itself comes with none.
 */
export function ended(run: OwnTwap, state: 'done' | 'stopped', end: OwnEnd, now: number, detail: string | null = null): OwnTwap {
  return { ...run, state, end, detail, aliveAt: now };
}

/**
 * The venue's fills of the run read over its own count: coins, average, fees, RXN's part. Unread — the run as it was, but
 * the try noted: fills weigh 20, and are asked for again only at their pace.
 */
async function counted(run: OwnTwap, port: AlgoPort, now: number): Promise<OwnTwap> {
  const keys = run.children.flatMap((c) => (c.key && c.state !== 'skipped' ? [c.key] : []));
  if (keys.length === 0) return { ...run, fillsAt: now, fillsTriedAt: now, check: null };
  const read = await port.fills(run.coin, keys, run.startedAt - 5_000).catch(() => null);
  if (!read) return { ...run, fillsTriedAt: now };
  return { ...summed(run, run.children, read.byKey), feesUsd: read.feesUsd, builderUsd: read.builderUsd, fillsAt: now, fillsTriedAt: now, check: null };
}

/** When the venue's fills were last asked for, read or not. */
const triedAt = (run: OwnTwap): number => Math.max(run.fillsTriedAt ?? 0, run.fillsAt ?? 0);

/** Waiting on a fate not known yet: the run goes on waiting, or — its patience over — stops with what it knows. */
async function unsure(run: OwnTwap, port: AlgoPort, now: number): Promise<OwnTwap> {
  if (patienceOver(run, now)) return counted(ended(answered({ ...run, sending: null, check: null }), 'stopped', 'UNSURE', now), port, now);
  return { ...run, aliveAt: now };
}

/**
 * The child on its way, asked about at its pace: `known` — answered or found (its coins counted, its state said); not —
 * nothing tells yet what it did. `asked` — the venue was asked this time. A «never heard of», or no answer, tells nothing:
 * the venue's fills are read beside it, and coins of its own there mean it went — an immediate-or-cancel fills whole in
 * the block it lands in.
 */
async function learn(run: OwnTwap, port: AlgoPort, now: number): Promise<Readonly<{ run: OwnTwap; known: boolean; asked: boolean }>> {
  const key = run.sending!;
  if (now - (run.askedAt ?? 0) < ASK_EVERY_MS[run.place]) return { run, known: false, asked: false };
  const answer = await port.childStatus(run.coin, key).catch(() => null);
  let r: OwnTwap = asked({ ...run, askedAt: now }, now);
  if (answer?.kind === 'settled') return { run: settled(r, key, answer), known: true, asked: true };
  if (answer?.kind === 'refused') return { run: { ...r, sending: null, children: r.children.map((c): OwnChild => (c.key === key ? { ...c, state: c.filled > 0 ? 'filled' : 'missed' } : c)) }, known: true, asked: true };
  /* Its coins in the venue's fills, read at their pace — the check a lost answer waits for stays until its fate is known. */
  if (now - triedAt(r) >= CHECK_EVERY_MS[r.place]) r = { ...(await counted(r, port, now)), check: r.check ?? null };
  const child = r.children.find((c) => c.key === key);
  if (child && child.filled > 0) return { run: { ...r, sending: null, children: r.children.map((c): OwnChild => (c.key === key ? { ...c, state: 'filled' } : c)) }, known: true, asked: true };
  return { run: r, known: false, asked: true };
}

/**
 * A run stopped with a child's fate not known — the person's Stop, «Panic», the tab away a while: nothing more is sent,
 * but the child is still learned (found by its id, its coins read in the fills) so the run says what it bought. Not
 * learned within this tab's patience, it is left not known.
 */
async function afterStop(run: OwnTwap, port: AlgoPort, now: number): Promise<OwnTwap> {
  if (!run.sending && run.check == null) return run;
  let r = run;
  if (r.sending) {
    const learnt = await learn(r, port, now);
    r = learnt.run;
    if (!learnt.known) return patienceOver(r, now) ? counted(answered({ ...r, sending: null, check: null }), port, now) : r;
  }
  if (r.check != null && now - triedAt(r) >= CHECK_EVERY_MS[r.place]) r = asked(await counted(r, port, now), now);
  if (r.check != null && patienceOver(r, now)) r = { ...r, check: null };
  return r.check == null ? answered(r) : r;
}

/** Since when a run has had no price, or no word that it may open: past `BLIND_MS`, it stops with `end`. */
async function blind(run: OwnTwap, port: AlgoPort, now: number, end: OwnEnd): Promise<OwnTwap> {
  const since = run.blindSince ?? now;
  if (now - since >= BLIND_MS) return counted(ended(run, 'stopped', end, now), port, now);
  return { ...run, aliveAt: now, blindSince: since };
}

/**
 * One step of a run. `note` is told the run as it stands just before a child goes — its id written down — so a page that
 * closes on the way still finds it.
 */
export async function twapStep(run: OwnTwap, port: AlgoPort, now: number, note: (run: OwnTwap) => void = () => {}, gate: StepGate = {}): Promise<OwnTwap> {
  if (run.away) return run;
  if (run.state !== 'running') return afterStop(run, port, now);
  const clock = gate.clock ?? (() => Date.now());
  let r: OwnTwap = run;

  /* The child on its way: answered, or found by its id. Nothing else goes until its fate is known. */
  if (r.sending) {
    const learnt = await learn(r, port, now);
    if (!learnt.known) return learnt.asked ? unsure(learnt.run, port, now) : { ...learnt.run, aliveAt: now };
    r = learnt.run;
  }

  /* The venue's fills over the run's count: at a pace, sooner while a child's coins or price are in doubt — zero counted too. */
  const doubt = r.check != null || r.children.some((c) => c.filled > 0 && c.price === null);
  const anySent = r.children.some((c) => c.key && c.state !== 'skipped');
  if (anySent && now - (doubt ? triedAt(r) : (r.fillsAt ?? 0)) >= (doubt ? CHECK_EVERY_MS : FILLS_EVERY_MS)[r.place]) {
    r = await counted(r, port, now);
    if (r.check != null) r = asked(r, now);
  }
  /* A lost answer still unread in the fills: nothing more goes until it is. */
  if (r.check != null) return unsure(r, port, now);
  r = answered(r);

  const mid = port.mid(r.coin);
  /* The plan's clock stands while the run waits out the day, and runs on from where it stood. */
  const planNow = (typeof r.waitSince === 'number' ? Math.min(now, r.waitSince) : now) - (r.pausedMs ?? 0);
  const step = sliceNext({ plan: r.plan, filled: r.filled, made: r.made, averagePrice: r.averagePrice, feesUsd: r.feesUsd, mid, now: planNow });
  if (step.kind === 'wait') return { ...r, aliveAt: now, blindSince: null };
  if (step.kind === 'hold') return blind(r, port, now, 'NO_PRICE');
  if (step.kind === 'done') return counted(ended(r, 'done', 'FILLED', now), port, now);
  if (step.kind === 'end') return counted(ended(r, 'done', step.code, now), port, now);
  if (step.kind === 'stop') return counted(ended(r, 'stopped', 'LOSS', now), port, now);
  if (step.kind === 'skip') {
    const skipped: OwnChild = { index: step.index, key: null, at: now, size: 0, limit: null, filled: 0, price: null, state: 'skipped' };
    return { ...r, made: step.index + 1, children: [...r.children, skipped], aliveAt: now, blindSince: null };
  }

  /* RXN's switch: an order that opens goes only while it is open. Closed — the run stops; unread — it waits. */
  if (!r.reduceOnly) {
    const open = await port.mayOpen().catch(() => null);
    if (open === false) return counted(ended(r, 'stopped', 'PAUSED', now), port, now);
    if (open === null) return blind(r, port, now, 'PAUSED');
  }
  /* Hyperliquid's clock, for the child's expiry: unread, nothing goes — the run waits for the venue, then says so. */
  if (port.clock && !(await port.clock().catch(() => false))) return blind(r, port, now, 'NO_VENUE');
  /* The step slept on its way (a computer asleep): the loop weighs the gap before anything goes. */
  if (clock() - now > STALE_STEP_MS) return r;
  /* Stopped meanwhile — by the person, «Panic», another tab: nothing goes. */
  if (gate.go && !gate.go()) return r;
  /* A child out the day held a moment ago: the next waits its turn. */
  if (typeof r.waitUntil === 'number' && now < r.waitUntil) return { ...r, aliveAt: now };

  /* The child's id written down before it goes. */
  const before = r;
  const key = sliceId();
  const going: OwnChild = { index: step.index, key, at: now, size: Number(step.size), limit: Number(step.limit), filled: 0, price: null, state: 'sending' };
  r = { ...r, made: step.index + 1, children: [...r.children, going], sending: key, askedAt: now, aliveAt: now, blindSince: null, waits: 0, waitUntil: null, waitSince: null, pausedMs: (r.pausedMs ?? 0) + (typeof r.waitSince === 'number' ? Math.max(0, now - r.waitSince) : 0) };
  note(r);
  const answer = await port.sendChild({ coin: r.coin, side: r.side, size: step.size, limit: step.limit, reduceOnly: r.reduceOnly, key, ...(gate.go ? { go: gate.go } : {}) }).catch((): ChildAnswer => ({ kind: 'unknown', expiresAfter: null }));
  /* Nothing was signed: the child never went — the run as it was before it, waiting for the venue. */
  if (answer.kind === 'unsent') {
    const back = { ...before, aliveAt: now };
    note(back);
    /* Orders standing on its side, or the account not read, on a run out while the day is stopped: a wait — twice as long
       each time, a half-minute at most — never the end of a run out. */
    if (answer.detail === 'WAIT') {
      const waits = (back.waits ?? 0) + 1;
      return { ...back, waits, waitUntil: now + Math.min(WAIT_MAX_MS, WAIT_MS * 2 ** (waits - 1)), waitSince: back.waitSince ?? now };
    }
    /* The day not read for a moment (the page's limits): a wait of its own — paced as a wait — ended after a minute with its own word. */
    if (answer.detail === 'UNREAD') {
      const waits = (back.waits ?? 0) + 1;
      return blind({ ...back, waits, waitUntil: now + Math.min(WAIT_MAX_MS, WAIT_MS * 2 ** (waits - 1)) }, port, now, 'UNREAD');
    }
    return blind(back, port, now, 'NO_VENUE');
  }
  /* The paper names its order by a key of its own: the child is known by it from now on. */
  const own = 'key' in answer && typeof answer.key === 'string' ? answer.key : key;
  if (own !== key) r = { ...r, sending: own, children: r.children.map((c) => (c.key === key ? { ...c, key: own } : c)) };
  if (answer.kind === 'pending') return r;
  if (answer.kind === 'unknown' || answer.kind === 'unheard') {
    const expiresAfter = answer.kind === 'unknown' ? (answer.expiresAfter ?? null) : null;
    return { ...r, check: now, children: r.children.map((c): OwnChild => (c.key === own ? { ...c, state: 'unknown', expiresAfter } : c)) };
  }
  /* Refused because the run was stopped meanwhile (the engine asked it right before signing): nothing went, and the run
     keeps the end it was stopped with. */
  if (answer.kind === 'refused' && gate.go && !gate.go()) return { ...r, sending: null, children: r.children.map((c): OwnChild => (c.key === own ? { ...c, state: 'missed' } : c)) };
  if (answer.kind === 'refused') {
    const refused = { ...r, children: r.children.map((c): OwnChild => (c.key === own ? { ...c, state: 'missed' } : c)), sending: null };
    return counted(ended(refused, 'stopped', 'REFUSED', now, answer.detail ?? (answer.problems[0] ?? null)), port, now);
  }
  return settled(r, own, answer);
}
