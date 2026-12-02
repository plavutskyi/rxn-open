import type { Bus } from './bus.ts';
import { apply, parseWorkspace, type Action, type Workspace } from './model.ts';

/**
 * The desk and its windows out on other monitors, one state. The desk's page owns it: every change — from the
 * desk itself or from a window out there — is applied there (`apply`), kept, and sent to every window out there whole.
 * A window out there draws what it last heard and sends its changes as they are asked for; it never changes the state
 * by itself, so two pages never disagree. Over the site's channel (`bus.ts`). Tested by `sync.test.mjs` with two pages.
 *
 * Both sides say they are alive every two seconds. A window out there that falls silent — closed, crashed — gives its
 * windows back to the desk where they stood; a desk that falls silent — closed — closes the windows out there, whose
 * windows the desk puts back in place the next time it opens.
 */

export const SYNC_CHANNEL = 'rxn.desk.sync.v1';
export const ALIVE_MS = 2_000;
/** A window out there not heard from this long is gone. Longer than a reload of either page. */
export const GONE_MS = 10_000;

type Wire =
  | { s: 'state'; by: string; rev: number; ws: Workspace }
  | { s: 'beat' }
  | { s: 'hello'; pop: string }
  | { s: 'alive'; pop: string }
  | { s: 'gone'; pop: string }
  | { s: 'act'; action: Action };

export type SyncTimers = Readonly<{ setTimer?: (run: () => void, ms: number) => unknown; clearTimer?: (timer: unknown) => void; now?: () => number }>;

const timersOf = (t: SyncTimers) => ({
  setTimer: t.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms)),
  clearTimer: t.clearTimer ?? ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>)),
  now: t.now ?? (() => Date.now()),
});

/** The desk's page: the state, applied and handed out. `changed` hears every new state (to draw it and keep it). */
export class DeskOwner {
  private ws: Workspace;
  private rev = 0;
  private readonly seen = new Map<string, number>();
  private readonly started: number;
  private readonly timers: ReturnType<typeof timersOf>;
  private readonly off: () => void;
  private timer: unknown = null;
  private sendSoon = false;
  private readonly bus: Bus | null;
  private readonly changed: (ws: Workspace) => void;
  /** This opening of the desk: a window out there takes the first state of a desk opened again as the newest. */
  private readonly by = Math.random().toString(36).slice(2, 10);

  constructor(bus: Bus | null, initial: Workspace, changed: (ws: Workspace) => void, timers: SyncTimers = {}) {
    this.bus = bus;
    this.changed = changed;
    this.ws = initial;
    this.timers = timersOf(timers);
    this.started = this.timers.now();
    this.off = bus ? bus.listen((m) => this.hear(m as Wire)) : () => undefined;
    this.tick();
    this.broadcast();
  }

  get state(): Workspace {
    return this.ws;
  }

  /** A change, from the desk or from a window out there. */
  dispatch(action: Action): void {
    const next = apply(this.ws, action);
    if (next === this.ws) return;
    this.ws = next;
    if (action.t === 'popout') for (const id of Object.keys(next.popouts)) if (!this.seen.has(id)) this.seen.set(id, this.timers.now());
    this.changed(next);
    this.broadcast();
  }

  /** The state in place of this one, whole (a desk read again, a reset). */
  replace(ws: Workspace): void {
    this.ws = ws;
    this.changed(ws);
    this.broadcast();
  }

  /** The windows out there this page has heard from lately. */
  alive(pop: string): boolean {
    const at = this.seen.get(pop);
    return at !== undefined && this.timers.now() - at <= GONE_MS;
  }

  dispose(): void {
    this.off();
    if (this.timer !== null) this.timers.clearTimer(this.timer);
  }

  private broadcast(): void {
    if (!this.bus || this.sendSoon) return;
    // Several changes in one turn go out as one state.
    this.sendSoon = true;
    queueMicrotask(() => {
      this.sendSoon = false;
      this.rev += 1;
      this.bus!.post({ s: 'state', by: this.by, rev: this.rev, ws: this.ws });
    });
  }

  private hear(m: Wire): void {
    if (!m || typeof m !== 'object') return;
    switch (m.s) {
      case 'hello':
      case 'alive':
        if (typeof m.pop !== 'string') return;
        this.seen.set(m.pop, this.timers.now());
        if (m.s === 'hello') this.bus!.post({ s: 'state', by: this.by, rev: this.rev, ws: this.ws });
        return;
      case 'gone':
        if (typeof m.pop === 'string' && this.ws.popouts[m.pop]) this.dispatch({ t: 'popin', pop: m.pop });
        return;
      case 'act':
        if (m.action && typeof m.action === 'object') this.dispatch(m.action);
        return;
    }
  }

  private tick(): void {
    this.bus?.post({ s: 'beat' });
    const now = this.timers.now();
    // A window out there gone silent — or never heard since this page opened — gives its windows back.
    for (const id of Object.keys(this.ws.popouts)) {
      const at = this.seen.get(id) ?? this.started;
      if (now - at > GONE_MS) {
        this.seen.delete(id);
        this.dispatch({ t: 'popin', pop: id });
      }
    }
    this.timer = this.timers.setTimer(() => this.tick(), ALIVE_MS);
  }
}

/**
 * A window out on another monitor: the state as the desk last said it, and its own changes sent to the desk. `heard`
 * hears each state; `orphaned` hears that the desk is gone.
 */
export class DeskFollower {
  private ws: Workspace | null = null;
  private rev = -1;
  private by = '';
  private lastBeat: number;
  private readonly timers: ReturnType<typeof timersOf>;
  private readonly off: () => void;
  private timer: unknown = null;
  private readonly bus: Bus;
  readonly pop: string;
  private readonly heard: (ws: Workspace) => void;
  private readonly orphaned: () => void;

  constructor(bus: Bus, pop: string, heard: (ws: Workspace) => void, orphaned: () => void, timers: SyncTimers = {}) {
    this.bus = bus;
    this.pop = pop;
    this.heard = heard;
    this.orphaned = orphaned;
    this.timers = timersOf(timers);
    this.lastBeat = this.timers.now();
    this.off = bus.listen((m) => this.hear(m as Wire));
    bus.post({ s: 'hello', pop });
    this.tick();
  }

  get state(): Workspace | null {
    return this.ws;
  }

  /** A change asked for here: the desk applies it and says the new state to every page. */
  dispatch(action: Action): void {
    this.bus.post({ s: 'act', action });
  }

  /** The window out there is closing: its windows go back to the desk. */
  leave(): void {
    this.bus.post({ s: 'gone', pop: this.pop });
    this.dispose();
  }

  dispose(): void {
    this.off();
    if (this.timer !== null) this.timers.clearTimer(this.timer);
  }

  private hear(m: Wire): void {
    if (!m || typeof m !== 'object') return;
    if (m.s === 'beat') {
      this.lastBeat = this.timers.now();
      return;
    }
    if (m.s !== 'state' || typeof m.rev !== 'number' || typeof m.by !== 'string') return;
    this.lastBeat = this.timers.now();
    // A desk that opened again counts from the start: its first state is the newest there is.
    if (m.by === this.by && m.rev < this.rev) return;
    const ws = parseWorkspace(m.ws);
    if (!ws) return;
    this.by = m.by;
    this.rev = m.rev;
    this.ws = ws;
    this.heard(ws);
  }

  private tick(): void {
    this.bus.post({ s: 'alive', pop: this.pop });
    if (this.timers.now() - this.lastBeat > GONE_MS) {
      this.dispose();
      this.orphaned();
      return;
    }
    this.timer = this.timers.setTimer(() => this.tick(), ALIVE_MS);
  }
}
