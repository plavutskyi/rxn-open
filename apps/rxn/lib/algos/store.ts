import { create } from 'zustand';
import { CHASES_CHANNEL, OWN_ALGOS_CHANNEL, type ChaseWord, type OwnAlgosWord } from '../bots-where.ts';
import { slicePlan, type SliceProblem, type SliceSide } from '../../engine/slices.ts';
import { trailProblem } from '../../engine/trail.ts';
import { afterGap, trailRun, twapRun } from './runs.ts';
import { trailEnded, trailFinishing, trailStep, trailUntidy } from './trail-run.ts';
import { askAgain } from './patience.ts';
import { ended, twapStep } from './twap-run.ts';
import type { AlgoPlace, AlgoPort, OwnEnd, OwnRun, OwnTrail, OwnTwap } from './types.ts';
import { partsAhead, tellOwnAhead } from '../prodom/own-ahead.ts';
import { gatePass } from '../order-gate.ts';

/**
 * RXN's own TWAP and trailing stop as this tab drives them: the same loop as the bots and the chase of the page — a tick
 * every half second, one step of each run at a time, every order through the venue's door (`AlgoPort`) — and a record
 * kept in the tab's own storage (`sessionStorage`), so a reload finds its runs.
 *
 * - **The beat keeps time in the background too.** A tab out of sight has its own timers slowed by the browser, down to
 *   once a minute; the loop's half-second beat comes from a worker of this site's own (`tick-worker.ts`), whose timer the
 *   browser does not slow so — a TWAP's parts go at their own times and sizes whether the tab is in sight or not. Where
 *   no worker starts, the tab's own timer beats, and a part that fell behind goes with the next (`engine/slices.ts`).
 *
 * - **While this tab drives it.** The record lives with the tab: reloaded within `RESUME_MS`, a run goes on; not driven
 *   for longer — reloaded later, or the tab open and its timers frozen (a computer asleep, its lid closed) — it says it
 *   stopped and sends nothing more. Closed, nothing of it runs anywhere. A trailing run's last stop stays on Hyperliquid.
 * - **One tab drives a run** (Web Locks, `rxn.algos.own.<id>`): a tab the browser copied with its storage shows the run
 *   and never drives it — nor a stopped TWAP still learning a child it sent: that stays the driving tab's.
 * - **One start a market** — taken the moment it is asked, before anything is awaited: a second press finds it taken.
 * - **The stops reach every tab** (`BroadcastChannel`, `rxn.algos.own`): «Panic» in any tab of this browser — said on
 *   this channel or on the chases' own — stops every live run of the account here and, for `PANIC_QUIET_MS` after it,
 *   none starts or sends; «Stop all» from the bots' pages stops them too; «Stop» of a run another tab drives is asked of
 *   that tab. RXN's switch is asked before a start and before every child that opens (`AlgoPort.mayOpen`).
 * - **A door of its own for each place**: the page registers Hyperliquid's (`live.ts`) and Demo's (`practice.ts`) when it
 *   shows them; a run whose door is not here waits for it — at most `RESUME_MS`, like any run not driven.
 * - **Stop** ends a run at once: no new order goes — a step already on its way checks before it sends, and the engine
 *   asks once more before it signs and again right before the signed action leaves. A TWAP's child on its way is still
 *   learned after the stop (found by its id, its coins read in the fills): the run says what it bought. A trailing run's
 *   stop stays where it stands — the person takes it off in Orders if they wish; one caught in a move tidies first (its
 *   old stop off, one on its way settled), places nothing more, and is over within a minute, said.
 */

const KEPT = 'rxn.algos.own.v1';
const TICK_MS = 500;
/** Ended runs shown, newest first. */
const ENDED_KEPT = 6;
/** How long after a «Panic» in any tab no run of this browser starts or sends an order with real money. */
export const PANIC_QUIET_MS = 15_000;

/** `LIMIT` — a page's own limits (the pro desk's) stopped the TWAP whole: its parts would pass them. */
export type StartProblem = SliceProblem | 'PCT' | 'NO_KEY' | 'RUNNING' | 'NO_POSITION' | 'NO_PRICE' | 'MARKET' | 'NO_BOOK' | 'SETTLING' | 'LEVERAGE' | 'PAUSED' | 'PANIC' | 'BUSY' | 'LIMIT';

export type TwapStart = Readonly<{
  place: AlgoPlace;
  owner: string | null;
  coin: string;
  szDecimals: number;
  side: SliceSide;
  coins: number;
  durationMs: number;
  stepMs: number;
  bandBps: number;
  maxLossUsd: number | null;
  reduceOnly: boolean;
}>;

export type TrailStart = Readonly<{ place: AlgoPlace; owner: string | null; coin: string; szDecimals: number; pct: number; activation: number | null }>;

type State = {
  runs: readonly OwnRun[];
  /** Start a TWAP of RXN's own: its plan checked whole first — nothing is sent for a plan the engine refuses. */
  startTwap(input: TwapStart, before?: () => Promise<StartProblem | null>): Promise<StartProblem | null>;
  /** Start RXN's own trailing stop on the position held. */
  startTrail(input: TrailStart): Promise<StartProblem | null>;
  stop(id: string, end?: OwnEnd): void;
  /** Stop every running run of a place: «Panic», a reset of Demo, the key gone, «Stop all». */
  stopAll(place: AlgoPlace, end: OwnEnd): void;
  dismiss(id: string): void;
};

/* ------------------------------------------------------------ the doors -- */

const ports = new Map<AlgoPlace, AlgoPort>();
/** What holds a market's book while a run is there, by place: the door's own. */
const holders = new Map<AlgoPlace, (coin: string) => () => void>();
const held = new Map<string, () => void>();

/** A place's door, registered by the page that shows it; `hold` keeps a market's book read while a run trades there. */
export function registerPort(port: AlgoPort, hold?: (coin: string) => () => void): void {
  ports.set(port.place, port);
  if (hold) holders.set(port.place, hold);
  run();
}

function holdFor(r: OwnRun): void {
  if (held.has(r.id) || r.state !== 'running' || r.away) return;
  const hold = holders.get(r.place);
  if (hold) held.set(r.id, hold(r.coin));
}

function letGo(id: string): void {
  held.get(id)?.();
  held.delete(id);
}

/* ------------------------------------------------------------ the record -- */

function readKept(): readonly OwnRun[] {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(KEPT) ?? '[]') as unknown;
    return Array.isArray(raw) ? (raw as OwnRun[]).filter((r) => r && typeof r.id === 'string' && (r.kind === 'twap' || r.kind === 'trail') && typeof r.coin === 'string') : [];
  } catch {
    return [];
  }
}

function keep(runs: readonly OwnRun[]): void {
  try {
    window.sessionStorage.setItem(KEPT, JSON.stringify(runs.filter((r) => !r.away)));
  } catch {
    /* Kept for this visit only. */
  }
}

/** Running runs and the newest ended ones. */
function trimmed(runs: readonly OwnRun[]): readonly OwnRun[] {
  const live = runs.filter((r) => r.state === 'running');
  const over = runs.filter((r) => r.state !== 'running').sort((a, b) => b.aliveAt - a.aliveAt).slice(0, ENDED_KEPT);
  return [...live, ...over];
}

/* ------------------------------------------------------------ the locks -- */

const locks = new Map<string, () => void>();

/** This tab drives the run from now on, or another tab of this browser does. */
function lockRun(id: string): Promise<boolean> {
  const api = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!api) return Promise.resolve(true);
  return new Promise((done) => {
    void api
      .request(`rxn.algos.own.${id}`, { ifAvailable: true }, (lock) => {
        if (!lock) {
          done(false);
          return undefined;
        }
        return new Promise<void>((release) => {
          locks.set(id, release);
          done(true);
        });
      })
      .catch(() => done(false));
  });
}

function unlock(id: string): void {
  locks.get(id)?.();
  locks.delete(id);
}

/* ------------------------------------------------------------ the stops -- */

/** When a «Panic» was last heard in any tab of this browser. */
let panicAt = -Infinity;
const quiet = () => Date.now() - panicAt < PANIC_QUIET_MS;
/** The starts under way, by place, kind and market: taken before anything is awaited. */
const starting = new Set<string>();
const startKey = (place: AlgoPlace, kind: OwnRun['kind'], coin: string) => `${place}|${kind}|${coin}`;

const channel: BroadcastChannel | null = typeof BroadcastChannel !== 'undefined' && typeof window !== 'undefined' ? new BroadcastChannel(OWN_ALGOS_CHANNEL) : null;
/* The chases' channel too: «Panic» in a tab that shows a chase is said there. Heard, never spoken on. */
const chases: BroadcastChannel | null = typeof BroadcastChannel !== 'undefined' && typeof window !== 'undefined' ? new BroadcastChannel(CHASES_CHANNEL) : null;

/** A word to the other tabs of this browser; this tab acts on its own as well. */
export function sayOwnAlgos(word: OwnAlgosWord): void {
  try {
    channel?.postMessage({ ...word, owner: word.owner.toLowerCase() });
  } catch {
    /* No other tab hears it. */
  }
}

/** «Panic» in this tab or another: every live run of the account stops here, and none starts or sends for a while. */
export function panicHeard(owner: string | null): void {
  panicAt = Date.now();
  const st = useOwnAlgos.getState();
  for (const r of st.runs) if (r.place === 'live' && r.state === 'running' && !r.away && (owner === null || r.owner?.toLowerCase() === owner.toLowerCase())) st.stop(r.id, 'PANIC');
}

function hear(word: OwnAlgosWord | ChaseWord): void {
  if (!word || typeof word.owner !== 'string') return;
  const owner = word.owner.toLowerCase();
  const st = useOwnAlgos.getState();
  const mine = (r: OwnRun) => r.place === 'live' && r.state === 'running' && !r.away && r.owner?.toLowerCase() === owner;
  if (word.kind === 'panic') return panicHeard(owner);
  if (word.kind === 'stopAll') for (const r of st.runs) if (mine(r)) st.stop(r.id, 'HAND');
  if (word.kind === 'stopId') for (const r of st.runs) if (mine(r) && r.id === word.id) st.stop(r.id, 'HAND');
}

if (channel) channel.onmessage = (event: MessageEvent<OwnAlgosWord>) => hear(event.data);
if (chases) chases.onmessage = (event: MessageEvent<ChaseWord>) => void (event.data?.kind === 'panic' && hear(event.data));
/* Where the runtime lets a channel hold the process open (Node), it does not: a page's channels live as long as the page. */
for (const c of [channel, chases]) (c as (BroadcastChannel & { unref?: () => void }) | null)?.unref?.();

/* ------------------------------------------------------------ the loop -- */

/** The loop's beat while runs live: stopped once none does. */
let beat: { stop(): void } | null = null;
let woken = false;
const stepping = new Set<string>();
let loaded = false;
const runId = () => `own-${Math.random().toString(36).slice(2, 10)}`;

/**
 * The half-second beat: a worker of this site's own, where the browser starts one (the page's policy allows workers from
 * its own files only — `worker-src 'self'`), else the tab's own timer.
 */
function startBeat(): { stop(): void } {
  if (typeof Worker === 'function') {
    try {
      const worker = new Worker(new URL('./tick-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = () => void tickOwnAlgos();
      worker.onerror = () => {
        /* The worker would not run: the tab's own timer takes its place. */
        worker.terminate();
        if (beat?.stop === stopWorker) beat = timerBeat();
      };
      const stopWorker = () => worker.terminate();
      worker.postMessage({ every: TICK_MS });
      return { stop: stopWorker };
    } catch {
      /* No worker here: the tab's own timer beats. */
    }
  }
  return timerBeat();
}

function timerBeat(): { stop(): void } {
  const timer = setInterval(() => void tickOwnAlgos(), TICK_MS);
  return { stop: () => clearInterval(timer) };
}

function run(): void {
  if (typeof window === 'undefined') return;
  beat ??= startBeat();
  /* A tab back in sight steps at once: in the background its timer may have run once a minute. */
  if (!woken && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    woken = true;
    document.addEventListener('visibilitychange', () => void (document.visibilityState === 'visible' && tickOwnAlgos()));
  }
}

const over = (r: OwnRun, end: OwnEnd, now: number): OwnRun => (r.kind === 'twap' ? ended(r, 'stopped', end, now) : trailEnded(r, 'stopped', end, now));

/** Whether a run may still send: running here, not ending, and — with real money — no «Panic» meanwhile. */
function mayGo(id: string, port: AlgoPort): boolean {
  const r = useOwnAlgos.getState().runs.find((x) => x.id === id);
  if (!r || r.state !== 'running' || r.away || (r.kind === 'trail' && r.finish)) return false;
  return r.place !== 'live' || (!quiet() && !(port.halted?.() ?? false));
}

/**
 * One tick of the loop: every live run of this tab, one step each. A run not driven for longer than `RESUME_MS` — its
 * tab frozen or asleep — stops before anything else. Resolves once the steps it began are over.
 */
export async function tickOwnAlgos(): Promise<void> {
  const st = useOwnAlgos.getState();
  const live = st.runs.filter((r) => (r.state === 'running' || learning(r)) && !r.away);
  if (live.length === 0 && stepping.size === 0) {
    beat?.stop();
    beat = null;
    return;
  }
  const steps: Promise<unknown>[] = [];
  for (const kept of live) {
    if (stepping.has(kept.id)) continue;
    const now = Date.now();
    const back = afterGap(kept, now);
    if (back !== kept) put(back);
    if (back.state !== 'running' && !learning(back)) continue;
    const port = ports.get(kept.place);
    if (!port || !port.ready() || port.owner() !== kept.owner) continue;
    holdFor(kept);
    stepping.add(kept.id);
    const gate = { go: () => mayGo(kept.id, port) };
    const step = back.kind === 'twap' ? twapStep(back, port, now, merge, gate) : trailStep(back, port, now, merge, gate);
    steps.push(
      (step as Promise<OwnRun>)
        .then(merge)
        .catch(() => {})
        .finally(() => stepping.delete(kept.id)),
    );
  }
  await Promise.all(steps);
}

/** A TWAP stopped with a child's fate not known: stepped on, sending nothing, until that child is learned. */
const learning = (r: OwnRun): boolean => r.kind === 'twap' && r.state !== 'running' && (r.sending !== null || r.check != null);

/**
 * What a step learned, written down — but a run stopped meanwhile stays stopped with the end it was stopped with (a
 * TWAP's child on its way still to be learned, as the step left it), and a trailing run told to end meanwhile keeps that
 * word: the step's next one tidies its stops and ends it.
 */
function merge(next: OwnRun): void {
  const now = useOwnAlgos.getState().runs.find((x) => x.id === next.id);
  if (now && now.state !== 'running') put({ ...next, state: now.state, end: now.end, detail: now.detail, aliveAt: now.aliveAt, ...(next.kind === 'twap' ? {} : { finish: null }) } as OwnRun);
  else if (now?.kind === 'trail' && now.finish && next.kind === 'trail' && next.state === 'running' && !next.finish) put({ ...next, finish: now.finish, wait: 'TIDY' });
  else put(next);
}

/**
 * A run as it stands now, written down; one that ended lets its book go, and its lock once nothing of it is left to learn:
 * a stopped TWAP still learning a child stays this tab's alone.
 */
function put(next: OwnRun): void {
  const runs = useOwnAlgos.getState().runs;
  const list = trimmed(runs.some((r) => r.id === next.id) ? runs.map((r) => (r.id === next.id ? next : r)) : [...runs, next]);
  useOwnAlgos.setState({ runs: list });
  keep(list);
  if (next.state !== 'running') {
    letGo(next.id);
    if (!learning(next)) unlock(next.id);
  }
}

/** Once a tab: the runs its storage kept, each locked to this tab or shown as another's, and the gap since said. */
function load(): void {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  const kept = readKept();
  if (kept.length === 0) return;
  const now = Date.now();
  /* This tab's patience with an order whose fate is not known starts from its own asking. */
  const runs = kept.map((r) => afterGap(askAgain({ ...r, away: undefined }), now));
  useOwnAlgos.setState({ runs: trimmed(runs) });
  keep(useOwnAlgos.getState().runs);
  for (const r of runs) {
    if (r.state !== 'running' && !learning(r)) continue;
    void lockRun(r.id).then((mine) => {
      if (!mine) useOwnAlgos.setState({ runs: useOwnAlgos.getState().runs.map((x) => (x.id === r.id ? { ...x, away: true } : x)) });
      run();
    });
  }
}

/** A start under its market's key, taken before anything is awaited and let go after: a second press meanwhile is refused. */
async function exclusive(key: string, start: () => Promise<StartProblem | null>): Promise<StartProblem | null> {
  if (starting.has(key)) return 'RUNNING';
  starting.add(key);
  try {
    return await start();
  } finally {
    starting.delete(key);
  }
}

export const useOwnAlgos = create<State>((set, get) => ({
  runs: [],

  startTwap(input, before) {
    load();
    if (input.place === 'live' && quiet()) return Promise.resolve('PANIC');
    const port = ports.get(input.place);
    if (!port || !port.ready() || port.owner() !== input.owner) return Promise.resolve('NO_KEY');
    if (get().runs.some((r) => r.state === 'running' && r.kind === 'twap' && r.coin === input.coin && r.place === input.place)) return Promise.resolve('RUNNING');
    return exclusive(startKey(input.place, 'twap', input.coin), async () => {
      const now = Date.now();
      const plan = slicePlan({ side: input.side, total: input.coins, durationMs: input.durationMs, stepMs: input.stepMs, bandBps: input.bandBps, mid: port.mid(input.coin), szDecimals: input.szDecimals, startAt: now, maxLossUsd: input.maxLossUsd, reduceOnly: input.reduceOnly });
      if (plan.problem) return plan.problem;
      /* RXN's switch, before anything is set or sent: a run that opens starts only while it is open. */
      if (!input.reduceOnly && (await port.mayOpen().catch(() => null)) !== true) return 'PAUSED';
      /* A page's own limits (the pro desk's) weigh the TWAP whole — every part a trade it may come to — before anything is
         set or sent; each part then goes as the run's own (`moved`). Stopped after this, the hold is let go. */
      const gate = input.reduceOnly ? null : gatePass(input.place === 'live' ? 'live' : 'paper', [{ kind: 'perp', coin: input.coin, side: input.side === 'long' ? 'buy' : 'sell', size: input.coins, price: port.mid(input.coin) ?? 0, count: plan.children.length }]);
      if (gate?.problem) return 'LIMIT';
      const stopped = (problem: StartProblem): StartProblem => {
        gate?.release();
        return problem;
      };
      const asked = before ? await before() : null;
      if (asked) return stopped(asked);
      if (input.place === 'live' && quiet()) return stopped('PANIC');
      const id = runId();
      if (!(await lockRun(id))) return stopped('RUNNING');
      const at = Date.now();
      put(twapRun({ id, place: input.place, owner: input.owner, coin: input.coin, szDecimals: input.szDecimals, side: input.side, reduceOnly: input.reduceOnly, plan: { ...plan, startAt: at, lastAt: plan.lastAt - now + at, children: plan.children.map((c) => ({ ...c, at: c.at - now + at })) }, now: at }));
      run();
      void tickOwnAlgos();
      return null;
    });
  },

  startTrail(input) {
    load();
    if (input.place === 'live' && quiet()) return Promise.resolve('PANIC');
    const port = ports.get(input.place);
    if (!port || !port.ready() || port.owner() !== input.owner) return Promise.resolve('NO_KEY');
    if (trailProblem(input.pct)) return Promise.resolve('PCT');
    if (get().runs.some((r) => r.state === 'running' && r.kind === 'trail' && r.coin === input.coin && r.place === input.place)) return Promise.resolve('RUNNING');
    return exclusive(startKey(input.place, 'trail', input.coin), async () => {
      const position = await port.position(input.coin, true).catch(() => null);
      if (position === null) return 'NO_PRICE';
      if (position === 0) return 'NO_POSITION';
      const best = port.mark(input.coin) ?? port.mid(input.coin);
      if (best === null) return 'NO_PRICE';
      if (input.place === 'live' && quiet()) return 'PANIC';
      const id = runId();
      if (!(await lockRun(id))) return 'RUNNING';
      put(trailRun({ id, place: input.place, owner: input.owner, coin: input.coin, szDecimals: input.szDecimals, side: position > 0 ? 'long' : 'short', pct: input.pct, activation: input.activation, best, now: Date.now() }));
      run();
      void tickOwnAlgos();
      return null;
    });
  },

  stop(id, end = 'HAND') {
    const r = get().runs.find((x) => x.id === id);
    if (!r || r.state !== 'running') return;
    /* Driven by another tab: that tab stops it. */
    if (r.away) return void (r.owner && sayOwnAlgos({ owner: r.owner, kind: 'stopId', id }));
    /* A trailing run caught in a move — its old stop still on, or a new one on its way — tidies first, then ends with this
       word: never two stops left. Already ending, a second press changes nothing. The key gone, Demo reset or «Panic»
       (which takes every order off itself) end it at once. */
    const atOnce = end === 'KEY' || end === 'RESET' || end === 'PANIC';
    if (r.kind === 'trail' && !atOnce && (r.finish || trailUntidy(r))) {
      if (!r.finish) put(trailFinishing(r, end, 'stopped', Date.now()));
      run();
      return;
    }
    put(over(r as OwnTwap | OwnTrail, end, Date.now()));
  },

  stopAll(place, end) {
    for (const r of get().runs) if (r.place === place && r.state === 'running') get().stop(r.id, end);
  },

  dismiss(id) {
    const runs = get().runs.filter((r) => r.id !== id || r.state === 'running');
    set({ runs });
    keep(runs);
  },
}));

/** The runs of this tab, read once the page is in a browser: a reload finds them. */
export function loadOwnAlgos(): void {
  load();
  run();
}

/* The desk's trades limit counts the parts its runs have still to send (`own-ahead.ts`). */
tellOwnAhead((place) => partsAhead(useOwnAlgos.getState().runs, place));
