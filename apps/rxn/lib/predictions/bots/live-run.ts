import { create } from 'zustand';
import { liveLoop } from './live-loop.ts';
import { emptyLive, liveChecking, LIVE_STORE_KEY, readLive, startLive, stopLive, type LiveRecord, type LiveRun, type LiveStartInput, type LiveStartProblem } from './live.ts';
import { clockSkew } from '../radar.ts';
import { accountOf, balanceOf, executionOf, lookOf, orderAnswerOf, quoteOf, timedCall } from './wire.ts';

/**
 * The live run of the ladder bot as the page holds it: read from this browser when the bot's board opens, moved
 * by its loop while the page is open (`live-loop.ts`) — and only then: a page shut is a run paused, and nothing is bought
 * after its end, whenever the page opens again. Each buy is the ticket's own: RXN's AGG routes, the person's AGG session
 * in their own cookie. Nothing here holds a key or signs.
 *
 * The loop starts only once the deployment's switch has answered on (`GET /api/predictions/bots`), and the switch is asked
 * again while the board is open — every minute and whenever the page comes back into sight — and by the loop itself
 * before every look and every order. Off, a run that is on stops and stays on the board with what it bought and Stop.
 */

const API = '/api/predictions/agg';
/** How often an open board asks the switch again. */
const SWITCH_EVERY_MS = 60_000;

/** The Predictions balance free to spend for the wallet signed in: a number, not read yet, or not read. */
export type LiveBalance = Readonly<{ wallet: string; usd: number | null; state: 'read' | 'reading' | 'error' }>;

type State = {
  record: LiveRecord;
  read: boolean;
  /** This deployment offers live runs (`RXN_PREDICT_BOTS_LIVE`); null until asked. */
  on: boolean | null;
  /** This browser can keep two tabs apart (it has Web Locks); a live run moves only where it can. */
  lockable: boolean;
  /** A run that was on when this page opened: it carries on from here — said on the board, with the time. */
  resumedAt: number | null;
  balance: LiveBalance | null;
  load(): void;
  /** Asks the deployment's switch again; off, a run that is on stops. */
  ask(): Promise<boolean | null>;
  readBalance(wallet: string): Promise<void>;
  start(input: Omit<LiveStartInput, 'id' | 'now'>): Promise<LiveStartProblem | 'OFF' | null>;
  stop(): void;
  /** Puts a run that ended away, for a new one. */
  clear(): void;
};

const tab = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

function stored(): LiveRecord {
  try {
    return readLive(localStorage.getItem(LIVE_STORE_KEY));
  } catch {
    return emptyLive();
  }
}

function keep(record: LiveRecord): void {
  try {
    localStorage.setItem(LIVE_STORE_KEY, JSON.stringify(record));
  } catch {
    /* A browser that keeps nothing: the run lasts while this page does. */
  }
}

/** A run that may still move or still has a result to learn: on, an order out, or an unknown result still asked after. */
export const liveActive = (run: LiveRun | null, now: number): boolean => !!run && (!run.stopped || run.rungs.some((r) => r.state === 'sending' || liveChecking(r, now)));

/** A call to the routes that gives up after a while (`timedCall`): an order whose answer never comes is asked after. */
const call = (path: string, init?: RequestInit) => timedCall(`${API}/${path}`, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });

const post = (path: string, body: unknown) => call(path, { method: 'POST', body: JSON.stringify(body) });
const fine = (status: number) => status >= 200 && status < 300;

/** The deployment's switch, asked now: on, off, or null — no answer. */
async function switchNow(): Promise<boolean | null> {
  try {
    const r = await timedCall('/api/predictions/bots', { cache: 'no-store' });
    if (!fine(r.status)) return null;
    const b = r.body as { live?: unknown } | null;
    return typeof b?.live === 'boolean' ? b.live : null;
  } catch {
    return null;
  }
}

const loop = liveLoop({
  get: () => useLiveBot.getState().record,
  stored,
  put: (record, written) => {
    useLiveBot.setState({ record });
    if (written) keep(record);
  },
  look: async (run) => {
    const r = await call(`events/${encodeURIComponent(run.event)}`);
    if (!fine(r.status)) return { kind: 'error' };
    const look = lookOf(r.body, run.outcome, run.pick);
    /* The server's clock now, from the answer's own `Date` and `Age`: the price's age never rests on this device's clock. */
    return look.kind === 'read' ? { ...look, serverNow: Date.now() + clockSkew(r.date, r.age, r.at) } : look;
  },
  quote: async (outcome, spendUsd, wallet) => {
    const r = await post('quote', { outcomeId: outcome, side: 'buy', spendUsd, wallet });
    return quoteOf(r.body);
  },
  order: async (quoteId, wallet) => {
    const r = await post('orders', { quoteId, wallet });
    return orderAnswerOf(r.status, r.body);
  },
  status: async (quoteId, wallet) => {
    /* A live run buys only on real money: its fills are asked after there, even once the quote's record is gone. */
    const r = await call(`orders/${encodeURIComponent(quoteId)}?wallet=${encodeURIComponent(wallet)}&appMode=live`);
    return fine(r.status) ? executionOf(r.body) : null;
  },
  account: async () => {
    const r = await call('status');
    return fine(r.status) ? accountOf(r.body) : null;
  },
  switchOn: async () => {
    const on = await switchNow();
    if (on !== null && on !== useLiveBot.getState().on) useLiveBot.setState({ on });
    return on;
  },
  now: () => Date.now(),
  every: (ms, fn) => {
    const timer = setInterval(fn, ms);
    return () => clearInterval(timer);
  },
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
  locks: () => (typeof navigator !== 'undefined' ? navigator.locks : undefined),
  tab,
});

/** The run kept now stopped by the switch, if it is still on; written, so every tab shows it. */
function stopBySwitch(): void {
  const record = stored();
  if (!record.run || record.run.stopped) return;
  const next: LiveRecord = { ...record, run: stopLive(record.run, Date.now(), 'switchOff') };
  useLiveBot.setState({ record: next });
  keep(next);
}

export const useLiveBot = create<State>((set, get) => ({
  record: emptyLive(),
  read: false,
  on: null,
  lockable: true,
  resumedAt: null,
  balance: null,
  load: () => {
    if (get().read) return;
    const record = stored();
    const now = Date.now();
    set({ record, read: true, lockable: typeof navigator !== 'undefined' && !!navigator.locks, resumedAt: record.run && !record.run.stopped ? now : null });
    /* Nothing moves until the switch says on. */
    void get().ask();
    window.addEventListener('storage', (event) => {
      if (event.key !== LIVE_STORE_KEY) return;
      set({ record: readLive(event.newValue) });
      if (get().on === true) loop.ensure();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void get().ask();
    });
    setInterval(() => void get().ask(), SWITCH_EVERY_MS);
  },
  ask: async () => {
    const on = await switchNow();
    if (on === null) return null;
    set({ on });
    if (on) loop.ensure();
    else stopBySwitch();
    return on;
  },
  readBalance: async (wallet) => {
    const w = wallet.toLowerCase();
    set({ balance: { wallet: w, usd: get().balance?.wallet === w ? (get().balance?.usd ?? null) : null, state: 'reading' } });
    try {
      const r = await call(`account?wallet=${encodeURIComponent(w)}`);
      const usd = fine(r.status) ? balanceOf(r.body) : null;
      set({ balance: { wallet: w, usd, state: usd === null ? 'error' : 'read' } });
    } catch {
      set({ balance: { wallet: w, usd: null, state: 'error' } });
    }
  },
  start: async (input) => {
    /* Another tab's run, as this browser keeps it now: one live run at a time. */
    if (liveActive(stored().run, Date.now())) {
      set({ record: stored() });
      return 'BUSY';
    }
    /* The switch asked once more at the start: an open tab may hold an old answer. */
    if ((await get().ask()) !== true) return 'OFF';
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `run-${Date.now().toString(36)}`;
    const out = startLive({ ...input, id, now: Date.now() });
    if (out.problem) return out.problem;
    if (liveActive(stored().run, Date.now())) return 'BUSY';
    const record: LiveRecord = { v: 2, run: out.run };
    set({ record, resumedAt: null });
    keep(record);
    loop.ensure();
    return null;
  },
  stop: () => {
    /* The record as kept now: the loop may have written since this page last drew it. */
    const record = stored();
    if (!record.run) return;
    const next: LiveRecord = { ...record, run: stopLive(record.run, Date.now(), 'person') };
    set({ record: next });
    keep(next);
  },
  clear: () => {
    /* An order still out, or one whose result is still asked after, keeps the run on screen until it is known. */
    if (liveActive(get().record.run, Date.now())) return;
    loop.stop();
    set({ record: emptyLive(), resumedAt: null });
    keep(emptyLive());
  },
}));
