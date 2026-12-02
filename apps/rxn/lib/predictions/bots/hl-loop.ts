/**
 * What moves a live run of the ladder bot on Hyperliquid while the page is open: a look every five seconds at
 * the account's orders and the book, then what the engine says — orders off, orders placed. Every order is sent through
 * the trading tools of the page (`place`, `cancel`: the event ticket's own `placeOutcome` and the «Panic»'s own cancel by
 * Hyperliquid's id), signed by RXN's key in this browser; nothing here holds a key.
 *
 * Each look, in order:
 *
 * 1. **RXN's key** for the run's account, trading open — or nothing is sent: the run waits and says why. A way out (its
 *    orders off) needs only the key.
 * 2. **Hyperliquid's word on its orders**: the account's resting outcome orders, and each order of the run not among them
 *    asked for by its id (`seenHl`). Not read — nothing new goes this look.
 * 3. **The deployment's switch** (`RXN_PREDICT_BOTS_HL`) asked afresh: off — the run stops; not answered — nothing new.
 * 4. **The clock**: from a minute before the market ends, the run stops — every order off, what was bought held.
 * 5. **Stopped** (Stop, the clock, the switch, an order taken off outside it, a refusal waiting will not mend): every
 *    order of it off by Hyperliquid's id in one action, asked again while one is still seen on the book; with none left,
 *    the loop ends.
 * 6. **Running**: the engine's plan on a fresh book (`hlLadderPlan`) — what it wants off goes in one action, then up to
 *    `HL_LADDER.placesPerLook` orders, each written down before it goes (`claimHl`). Nothing new while an order's fate is
 *    not known, while the request budget is at RXN's reserve, or while the venue held the run back.
 *
 * Two tabs never move one run: the loop runs only under a Web Lock, and a browser without locks runs none (`ensure`
 * answers false and the page says so). A start takes a lock of its own for its check and its write (`hl-run.ts`).
 *
 * Everything it touches is handed in, so it runs under `node --test` with a clock, a book, Hyperliquid's answers and a
 * lock of the test's own. Relative imports only.
 */

import { HL_LADDER, hlLadderPlan, type LadderTop } from '../../../engine/predict-ladder-hl.ts';
import { answeredHl, claimHl, hlBook, hlLive, hlOperation, hlParams, hlToCancel, hlUnknown, HL_UNSEEN_MS, isLiveOrder, offHl, recoverHl, seenHl, stopHl, type HlOpen, type HlPlaceAnswer, type HlRecord, type HlRun, type HlStatus } from './hl.ts';

export const HL_LOCK = 'rxn-predict-bots-hl';
/** Requests of the address no bot spends: the Guard's moves and a «Panic», with room to spare (the algorithms' own reserve). */
export const HL_RESERVE = 200;

export type HlLocks = Readonly<{ request(name: string, hold: () => Promise<void> | undefined): Promise<unknown> }>;

/** Whether RXN's key can act for the account now: place and cancel, cancel only (trading closed), or nothing. */
export type HlReady = Readonly<{ place: boolean; cancel: boolean }>;

export type HlLoopDeps = Readonly<{
  /** The record as the page holds it, and as this browser keeps it now (another tab may have written since). */
  get(): HlRecord;
  stored(): HlRecord;
  put(record: HlRecord, keep: boolean): void;
  switchOn(): Promise<boolean | null>;
  ready(run: HlRun): HlReady;
  /** Both sides' tops from a book read in the last moments; null — none fresh. */
  tops(run: HlRun): Readonly<{ yes: LadderTop | null; no: LadderTop | null }> | null;
  /** The account's resting outcome orders; null — not read. */
  openOrders(run: HlRun): Promise<readonly HlOpen[] | null>;
  /** Hyperliquid's word on one order by its id: null — never heard of it; undefined — not read. */
  status(run: HlRun, cloid: string): Promise<HlStatus | null | undefined>;
  place(run: HlRun, order: Readonly<{ cloid: `0x${string}`; side: 'yes' | 'no'; price: number; shares: number; usd: number }>): Promise<HlPlaceAnswer>;
  /** Orders off by Hyperliquid's id, in one action: true — Hyperliquid took it. */
  cancel(run: HlRun, orders: readonly Readonly<{ side: 'yes' | 'no'; oid: number }>[]): Promise<boolean>;
  /** Requests the address may still send; null — not read. */
  requestsLeft(run: HlRun): Promise<number | null>;
  now(): number;
  every(ms: number, fn: () => void): () => void;
  locks(): HlLocks | undefined;
  random?: (n: number) => Uint8Array;
}>;

type Loop = Readonly<{ end(): void; kick(): void }>;

function run(deps: HlLoopDeps, onEnd: () => void): Loop {
  let over = false;
  let busy = false;
  let again = false;
  let first = true;
  let clear: () => void = () => undefined;
  const end = () => {
    if (over) return;
    over = true;
    clear();
    onEnd();
  };
  const current = (id: string): HlRun | null => {
    const r = deps.stored().run;
    return r && r.id === id ? r : null;
  };
  const write = (next: HlRun) => deps.put({ ...deps.stored(), run: next }, true);

  /** Orders off by Hyperliquid's id, each marked before the cancel goes; asked again at a later look if it did not go. */
  const takeOff = async (base: HlRun, wanted: ReadonlySet<string> | 'all') => {
    const going = hlToCancel(base, wanted, deps.now());
    if (going.length === 0) return;
    write(offHl(base, going.map((o) => o.cloid), deps.now()));
    await deps.cancel(base, going.map((o) => ({ side: o.side, oid: o.oid! }))).catch(() => false);
  };

  const look = async () => {
    let r = deps.stored().run;
    if (!r) return end();
    const id = r.id;
    if (first) {
      /* Having just taken the lock: an order still «sending» is from a page that is gone — asked for, never sent again. */
      first = false;
      const recovered = recoverHl(r);
      if (recovered !== r) write((r = recovered));
    }
    const ready = deps.ready(r);
    if (!ready.cancel) return;
    /* Hyperliquid's word on the run's orders. */
    const open = await deps.openOrders(r).catch(() => null);
    r = current(id);
    if (!r) return end();
    if (open) {
      const seen = new Set(open.map((o) => o.cloid?.toLowerCase()).filter(Boolean));
      const asking = r.orders.filter((o) => isLiveOrder(o) && o.state !== 'sending' && !seen.has(o.cloid) && (o.state !== 'resting' || deps.now() - o.at >= HL_UNSEEN_MS));
      const statuses = new Map<string, HlStatus | null>();
      for (const o of asking) {
        const word = await deps.status(r, o.cloid).catch(() => undefined);
        if (word !== undefined) statuses.set(o.cloid, word);
      }
      r = current(id);
      if (!r) return end();
      const out = seenHl(r, open, statuses, deps.now());
      r = out.outside.length > 0 && !out.run.stopped ? stopHl(out.run, deps.now(), 'outside', out.outside[0]!.status) : out.run;
      write(r);
    }
    /* The switch, asked afresh. */
    const on = await deps.switchOn().catch(() => null);
    r = current(id);
    if (!r) return end();
    if (on === false && !r.stopped) write((r = stopHl(r, deps.now(), 'switchOff')));
    /* The market's last minute: everything off, nothing new; what was bought is held to the result. */
    const now = deps.now();
    if (!r.stopped && now >= r.closesAt - HL_LADDER.stopBeforeMs) write((r = stopHl(r, now, now >= r.closesAt ? 'closed' : 'closing')));
    if (r.stopped) {
      await takeOff(r, 'all');
      r = current(id);
      if (!r) return end();
      if (!hlLive(r)) end();
      return;
    }
    /* Running: a plan only on this look's read of the orders, the switch on, every order's fate known, and RXN's key ready to trade. */
    if (!open || on !== true || hlUnknown(r) || !ready.place) return;
    const tops = deps.tops(r);
    if (!tops) return;
    const { resting, fills } = hlBook(r);
    const plan = hlLadderPlan(hlParams(r), { tops, resting, fills, dayElsewhereUsd: 0, msToClose: r.closesAt - now, settled: false });
    if (r.wait !== plan.wait) write((r = { ...r, wait: plan.wait }));
    if (plan.cancel.length > 0) {
      await takeOff(r, new Set(plan.cancel.map((c) => c.id)));
      r = current(id);
      if (!r || r.stopped) return;
    }
    if (plan.place.length === 0) return;
    if (r.hold && deps.now() < r.hold.until) return;
    if (r.hold) write((r = { ...r, hold: null }));
    const left = await deps.requestsLeft(r).catch(() => null);
    r = current(id);
    if (!r || r.stopped) return;
    if (left === null) return;
    if (left <= HL_RESERVE) return write(stopHl(r, deps.now(), 'budget'));
    const most = Math.min(HL_LADDER.placesPerLook, left - HL_RESERVE);
    for (const o of plan.place.slice(0, most)) {
      r = current(id);
      if (!r || r.stopped || over) return;
      const cloid = hlOperation(r.key, deps.random);
      write(claimHl(r, { cloid, side: o.side, price: o.price, shares: o.shares }, deps.now()));
      const answer = await deps.place(r, { cloid, side: o.side, price: o.price, shares: o.shares, usd: o.usd }).catch((): HlPlaceAnswer => ({ kind: 'unknown' }));
      r = current(id);
      if (!r) return;
      write((r = answeredHl(r, cloid, answer, deps.now())));
      if (answer.kind !== 'resting' && answer.kind !== 'filled') return;
    }
  };

  const tick = async () => {
    if (over) return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      await look();
    } finally {
      busy = false;
    }
    if (again && !over) {
      again = false;
      void tick();
    }
  };
  clear = deps.every(HL_LADDER.everyMs, () => void tick());
  void tick();
  return { end, kick: () => void tick() };
}

/**
 * The page's loop for a live run: `ensure` starts it where a run has something to do and none moves it yet — under the
 * browser's lock — and answers whether this browser can run one at all; `kick` looks now (a Stop pressed takes the orders
 * off at once, not at the next look); `stop` ends it here and lets the lock go.
 */
export function hlLoop(deps: HlLoopDeps): Readonly<{ ensure(): boolean; kick(): void; stop(): void }> {
  let loop: { stop: () => void; kick: () => void } | null = null;
  function ensure(): boolean {
    const locks = deps.locks();
    if (!locks) return false;
    const active = deps.get().run;
    if (loop || !active || (active.stopped && !hlLive(active))) return true;
    let inner: Loop | null = null;
    let over = false;
    const handle = {
      stop: () => {
        over = true;
        inner?.end();
      },
      kick: () => inner?.kick(),
    };
    loop = handle;
    void locks
      .request(HL_LOCK, () => {
        if (over) return undefined;
        return new Promise<void>((free) => {
          inner = run(deps, free);
        });
      })
      .then(() => {
        if (loop === handle) loop = null;
        if (!over) ensure();
      })
      .catch(() => {
        if (loop === handle) loop = null;
      });
    return true;
  }
  return {
    ensure,
    kick: () => {
      if (loop) loop.kick();
      else ensure();
    },
    stop: () => {
      const handle = loop;
      loop = null;
      handle?.stop();
    },
  };
}
