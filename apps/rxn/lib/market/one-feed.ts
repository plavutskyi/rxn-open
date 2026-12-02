/**
 * The market's socket on the streams of every dex at once — the one-feed path, in place of the old one
 * (`feed.ts`) where the build names it and the venue lists few enough dexes to read whole:
 *
 * - **Every mark and mid, every second** — one subscription (`fastAssetCtxs`) for the perps of every dex and the spot
 *   pairs, in place of `allMids` for Hyperliquid's own perps and one more for each HIP-3 dex, each sent about every 12 s.
 * - **Every market's day, once a minute** — `allDexsAssetCtxs` asked for a moment: Hyperliquid answers a subscription
 *   at once with every dex's days, and the path lets go of it again. Held, the stream repeats its 125 kB every 15–30 s —
 *   more than the whole old path sent — and a day's volume, funding and open interest are read once a minute as before;
 *   the chosen market's own day still comes every second (`activeAssetCtx`, as before).
 * - **One read of `/info`** — every dex's list of markets (`allPerpMetas`, weight 20), again every ten minutes or when a
 *   message has a market the lists do not — in place of a read of each dex's list every minute (weight 20 each). The
 *   lists alone make every market known, so the chosen market's price is on screen with its own day's first message
 *   — asked for first — and does not wait for the days of every dex.
 * - **The account** — where the page follows one (`account-stream.ts`): its margin and positions on every dex in one
 *   stream, and its running TWAPs on the dexes that have one.
 *
 * **The chosen market first.** The path begins as the old one does — with the read of the chosen market's own dex
 * (`first`), which the chart shares — and asks for everything of every dex once that read is over (or a moment later,
 * if it is slow): the lists, the fast stream and the days. Meanwhile the socket opens and follows the chosen market's
 * own day alone. On a phone's narrow link and slow processor the chosen market's price is not kept waiting by every
 * other market's.
 *
 * **The old path is the spare.** A stream the venue refuses, one that stays silent, a message that cannot be read, lists
 * that cannot be read, a socket that never opens at all: the socket is opened anew once, and if it fails again the path
 * gives up (`giveUp`) — the old one reads in its place, and the path is tried again a while later, each time a little
 * later (`runWithSpare`): a venue that refused a stream for a moment does not keep the page on the old path until it is
 * loaded anew. A socket that worked and dropped is no failure: it comes back by itself, as on the old path.
 *
 * No DOM, no socket, no clock of its own: all come in from the caller, so the same code runs in the page and under
 * `node --test`. Relative imports only.
 */

import { PING, subscribeCtx, unsubscribeCtx, type Asset, type Ctx, type Snapshot } from './hyperliquid.ts';
import {
  assetsOf,
  parseAllMetas,
  parseStreamMessage,
  readFast,
  snapshotsOf,
  spotMids,
  SUBSCRIBE_DAYS,
  SUBSCRIBE_FAST,
  subscribeAccounts,
  subscribeTwaps,
  UNSUBSCRIBE_DAYS,
  unsubscribeAccounts,
  unsubscribeTwaps,
  type DexMeta,
  type FastMove,
} from './streams.ts';

/** Every market's day is asked for this often, while the page is in sight — as often as the old path read each dex's list. */
export const DAYS_EVERY_MS = 60_000;
/** The dexes' lists of markets are read again this often: a new market shows within it, or at once when a day comes for it. */
export const METAS_EVERY_MS = 10 * 60_000;
/** After lists that did not match a message, the next read for that reason waits this long. */
export const METAS_AGAIN_MS = 60_000;
/** How long an open socket may say nothing of the fast stream, or of days it was asked for, before it is opened anew. */
export const FAST_SILENT_MS = 15_000;
export const DAYS_SILENT_MS = 20_000;
/** How long everything of every dex waits for the chosen market's own read before it is asked for beside it. */
export const FIRST_WAIT_MS = 1_500;
/** A socket that has never opened this long after the path began is taken for one that cannot: the old path at least reads its lists. */
export const NEVER_OPEN_MS = 20_000;
/** How often the path looks at its own clock. */
export const LOOK_EVERY_MS = 5_000;
/** How many times in a row a socket may fail the path before the path gives up. */
export const STRIKES = 2;
const PING_EVERY_MS = 50_000;
const RETRY_FIRST_MS = 1_000;
const RETRY_MOST_MS = 30_000;
/** The waits before the lists are read again after a failed read; after the last, the path gives up. */
const METAS_RETRY_MS: readonly number[] = [2_000, 6_000];

/** `WebSocket.OPEN`. */
const OPEN = 1;

/** A socket as the path uses it: the browser's own, or a test's. */
export type SocketLike = {
  readonly readyState: number;
  send(text: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
};

/** Why the path gave up: a stream the venue refused, a stream that stayed silent, a message or lists that could not be read. */
export type GiveUp = 'refused' | 'silent' | 'unreadable' | 'lists';

/** The account the page follows on the socket: its address, and the dexes whose running TWAPs it follows. */
export type AccountWant = Readonly<{ user: string; twapDexes: readonly string[] }>;

export type OneFeedDeps = Readonly<{
  open: () => SocketLike;
  /**
   * What the page reads before the lists: the chosen market's own dex, as the old path reads it first — so its price is on
   * screen no later than it was. It settles when that read is over, however it ended.
   */
  first?: () => Promise<unknown>;
  /** The answer to `allPerpMetas`; `fresh` — the venue's own word now, never an answer kept. Throws when it cannot be read. */
  metas: (fresh: boolean) => Promise<unknown>;
  market: Readonly<{
    /** The markets whose own day is followed every second: the chosen one and the ones held. */
    followed(): readonly string[];
    onFollowed(listener: () => void): () => void;
    /** The markets the lists name, before their day: each one's lot and leverage. */
    known(assets: readonly Asset[]): void;
    /** A dex's markets and their day (`''` — Hyperliquid's own): no assets — every market of it is delisted; null — not read. */
    snapshot(dex: string, snapshot: Snapshot | null): void;
    day(coin: string, ctx: Ctx): void;
    fast(moves: Readonly<Record<string, FastMove>>): void;
    spot(mids: Readonly<Record<string, number>>): void;
    status(status: 'live' | 'offline'): void;
  }>;
  account: Readonly<{
    want(): AccountWant | null;
    onWant(listener: () => void): () => void;
    accounts(user: string, states: readonly Readonly<{ dex: string; state: unknown }>[], at: number): void;
    twaps(user: string, dex: string, states: readonly unknown[], at: number): void;
    /** The socket is open and was asked for the account, or is not. */
    up(on: boolean): void;
  }>;
  hidden: () => boolean;
  onVisible: (listener: () => void) => () => void;
  giveUp: (why: GiveUp) => void;
  now?: () => number;
  timers?: Readonly<{ set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void; every: (run: () => void, ms: number) => unknown; stop: (handle: unknown) => void }>;
}>;

const TIMERS: NonNullable<OneFeedDeps['timers']> = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  every: (run, ms) => setInterval(run, ms),
  stop: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

/** Starts the one-feed path; returns its stop. */
export function runOneFeed(deps: OneFeedDeps): () => void {
  const now = deps.now ?? Date.now;
  const timers = deps.timers ?? TIMERS;
  let stopped = false;
  let socket: SocketLike | null = null;
  let retry = RETRY_FIRST_MS;
  let retryTimer: unknown = null;
  let pingTimer: unknown = null;
  let strikes = 0;

  /** When the path began, and whether any socket of it has ever opened. */
  const beganAt = now();
  let everOpen = false;
  /** This socket: when it opened, whether it has said anything of the fast stream and of the days yet. */
  let openedAt = 0;
  let fastAt = 0;
  let saidDays = false;
  /** When every market's day was last asked for and not answered yet; when it last came. */
  let daysAsked: number | null = null;
  let daysAt = 0;
  /** The last message of days: read again once the lists are, when it came before them or did not match them. */
  let lastDays: readonly Readonly<{ dex: string; ctxs: readonly unknown[] }>[] | null = null;

  let metas: readonly DexMeta[] | null = null;
  let metasAt = 0;
  let metasReading = false;
  let metasFailed = 0;
  let metasTimer: unknown = null;
  let staleAt = 0;

  /** The chosen market's own read is over (or was waited for long enough): everything of every dex may be asked for. */
  let listsBegun = false;
  let followed = new Set<string>();
  /** What this socket was asked of the account. */
  let asked: AccountWant | null = null;

  const isOpen = () => socket !== null && socket.readyState === OPEN;
  const send = (text: string) => {
    if (isOpen()) socket!.send(text);
  };

  const giveUp = (why: GiveUp) => {
    if (stopped) return;
    stop();
    deps.giveUp(why);
  };

  /** This socket failed the path: opened anew — or, the second time in a row, the path gives up. */
  const strike = (why: GiveUp) => {
    strikes += 1;
    if (strikes >= STRIKES) return giveUp(why);
    socket?.close();
  };

  const apply = () => {
    if (!metas || !lastDays) return;
    const { dexes, stale } = snapshotsOf(metas, lastDays);
    for (const { dex, snapshot } of dexes) deps.market.snapshot(dex, snapshot);
    if (stale && now() - staleAt >= METAS_AGAIN_MS) {
      staleAt = now();
      void readMetas(true);
    }
  };

  const readMetas = async (fresh: boolean): Promise<void> => {
    if (metasReading || stopped) return;
    metasReading = true;
    try {
      const parsed = parseAllMetas(await deps.metas(fresh));
      if (!parsed) throw new Error('not the lists');
      if (stopped) return;
      metas = parsed;
      metasAt = now();
      metasFailed = 0;
      deps.market.known(assetsOf(parsed));
      apply();
    } catch {
      if (stopped) return;
      const wait = METAS_RETRY_MS[metasFailed];
      metasFailed += 1;
      /* Lists read before stand while a later read fails: only a page that never read them cannot go on. */
      if (wait === undefined) {
        if (!metas) return giveUp('lists');
        metasFailed = 0;
        metasAt = now();
        return;
      }
      metasTimer = timers.set(() => void readMetas(fresh), wait);
    } finally {
      metasReading = false;
    }
  };

  /** Whether this socket was asked for the streams of every dex yet: they wait for the chosen market's own read. */
  let wide = false;
  let wideAt = 0;
  const askWide = () => {
    if (!isOpen() || wide || !listsBegun) return;
    wide = true;
    wideAt = now();
    send(SUBSCRIBE_FAST);
    askDays();
  };

  const askDays = () => {
    if (!isOpen() || daysAsked !== null) return;
    daysAsked = now();
    send(SUBSCRIBE_DAYS);
  };

  const follow = () => {
    if (!isOpen()) return;
    const want = new Set(deps.market.followed());
    for (const coin of followed) if (!want.has(coin)) send(unsubscribeCtx(coin));
    for (const coin of want) if (!followed.has(coin)) send(subscribeCtx(coin));
    followed = want;
  };

  const followAccount = () => {
    if (!isOpen()) return;
    const want = deps.account.want();
    const user = want?.user.toLowerCase() ?? null;
    if (asked && asked.user !== user) {
      send(unsubscribeAccounts(asked.user));
      for (const dex of asked.twapDexes) send(unsubscribeTwaps(asked.user, dex));
      asked = null;
    }
    if (!want || user === null) return deps.account.up(false);
    if (!asked) send(subscribeAccounts(user));
    const had = new Set(asked?.twapDexes ?? []);
    const wanted = new Set(want.twapDexes);
    for (const dex of had) if (!wanted.has(dex)) send(unsubscribeTwaps(user, dex));
    for (const dex of wanted) if (!had.has(dex)) send(subscribeTwaps(user, dex));
    asked = { user, twapDexes: [...wanted] };
    deps.account.up(true);
  };

  /** The path's own clock: silence, the minute's days, the lists' ten minutes. */
  const look = () => {
    if (stopped) return;
    const at = now();
    if (!isOpen()) {
      /* No socket has ever opened: this network has none for the page, and the lists' days come by the socket alone. */
      if (!everOpen && at - beganAt > NEVER_OPEN_MS) giveUp('silent');
      return;
    }
    /* The fast stream is not asked for before the chosen market's own read is over: silence is counted from the asking. */
    if (!wide) return;
    if (at - Math.max(openedAt, wideAt, fastAt) > FAST_SILENT_MS) return fastAt >= openedAt && fastAt > 0 ? void socket?.close() : strike('silent');
    if (daysAsked !== null && at - daysAsked > DAYS_SILENT_MS) {
      daysAsked = null;
      return strike('silent');
    }
    if (deps.hidden()) return;
    if (at - daysAt >= DAYS_EVERY_MS) askDays();
    if (metas && at - metasAt >= METAS_EVERY_MS) void readMetas(false);
  };

  const connect = () => {
    if (stopped) return;
    const ws = deps.open();
    socket = ws;
    ws.onopen = () => {
      retry = RETRY_FIRST_MS;
      everOpen = true;
      openedAt = now();
      fastAt = 0;
      saidDays = false;
      followed = new Set();
      asked = null;
      daysAsked = null;
      /* The chosen market's own day first: a few hundred bytes that put its price on screen, ahead of every market's. */
      follow();
      wide = false;
      askWide();
      followAccount();
      pingTimer = timers.every(() => send(PING), PING_EVERY_MS);
    };
    ws.onmessage = (event) => {
      if (stopped || socket !== ws) return;
      const message = parseStreamMessage(event.data);
      if (!message) return;
      const at = now();
      if (message.t === 'fast') {
        const fast = readFast(message.payload);
        if (!fast) return strike('unreadable');
        fastAt = at;
        deps.market.fast(fast.perps);
        const spot = spotMids(fast.spot);
        if (Object.keys(spot).length > 0) deps.market.spot(spot);
        deps.market.status('live');
      } else if (message.t === 'days') {
        daysAt = at;
        saidDays = true;
        if (daysAsked !== null) {
          daysAsked = null;
          send(UNSUBSCRIBE_DAYS);
        }
        lastDays = message.dexes;
        apply();
      } else if (message.t === 'ctx') {
        deps.market.day(message.coin, message.ctx);
      } else if (message.t === 'accounts') {
        if (asked && message.user === asked.user) deps.account.accounts(message.user, message.states, at);
      } else if (message.t === 'twaps') {
        if (asked && message.user === asked.user) deps.account.twaps(message.user, message.dex, message.states, at);
      } else if (message.t === 'error') {
        /* The venue quotes what it refused («Error parsing JSON into valid websocket request: {…}»). «Already
           subscribed» is no refusal: that stream runs. The market's own streams end the path; the account's only its account. */
        if (/^already subscribed/i.test(message.text)) return;
        if (/allDexsAssetCtxs|fastAssetCtxs/.test(message.text)) return giveUp('refused');
        if (/allDexsClearinghouseState|twapStates/.test(message.text)) deps.account.up(false);
      }
      /* A socket that has told of both is a working one: an earlier failure is forgotten. */
      if (fastAt >= openedAt && fastAt > 0 && saidDays) strikes = 0;
    };
    ws.onclose = () => {
      if (pingTimer !== null) timers.stop(pingTimer);
      pingTimer = null;
      if (socket === ws) socket = null;
      if (stopped) return;
      deps.account.up(false);
      deps.market.status('offline');
      retryTimer = timers.set(connect, retry);
      retry = Math.min(retry * 2, RETRY_MOST_MS);
    };
    /* An error is followed by a close, which tries again. */
    ws.onerror = () => {};
  };

  const offFollowed = deps.market.onFollowed(follow);
  const offWant = deps.account.onWant(followAccount);
  const offVisible = deps.onVisible(look);
  const lookTimer = timers.every(look, LOOK_EVERY_MS);

  function stop() {
    if (stopped) return;
    stopped = true;
    offFollowed();
    offWant();
    offVisible();
    timers.stop(lookTimer);
    if (retryTimer !== null) timers.clear(retryTimer);
    if (metasTimer !== null) timers.clear(metasTimer);
    timers.clear(firstTimer);
    if (pingTimer !== null) timers.stop(pingTimer);
    deps.account.up(false);
    socket?.close();
    socket = null;
  }

  /* Everything of every dex waits for the chosen market's own read — a moment, no longer. */
  const beginLists = () => {
    if (listsBegun || stopped) return;
    listsBegun = true;
    void readMetas(false);
    askWide();
  };
  const firstTimer = timers.set(beginLists, FIRST_WAIT_MS);
  if (deps.first) deps.first().then(beginLists, beginLists);
  else beginLists();
  connect();
  return stop;
}

/** After the path gives up, it is tried again this much later — each time it gives up again, the next wait. */
export const AGAIN_MS: readonly number[] = [5 * 60_000, 15 * 60_000, 30 * 60_000];
/** A path that ran this long before it gave up worked: the next wait is the first one again. */
export const WORKED_MS = 30 * 60_000;

/** How the path fared on this page, kept across a reading that stops and starts again (a step from page to page). */
export type SpareState = { tries: number; againAt: number; gaveUp: GiveUp | null };

export const spareState = (): SpareState => ({ tries: 0, againAt: 0, gaveUp: null });

/**
 * The one-feed path with the old one as its spare: the path runs; when it gives up the old one runs in its place, and
 * after a pause (`AGAIN_MS`) the old one stops and the path is tried again. A reading started while a pause is still
 * running starts on the old path and waits out the rest of it. Returns the stop of whichever runs.
 */
export function runWithSpare(deps: Readonly<{
  one: (giveUp: (why: GiveUp) => void) => () => void;
  old: () => () => void;
  state: SpareState;
  now?: () => number;
  timers?: Readonly<{ set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void }>;
}>): () => void {
  const now = deps.now ?? Date.now;
  const timers = deps.timers ?? TIMERS;
  const state = deps.state;
  let stopped = false;
  let current: (() => void) | null = null;
  let timer: unknown = null;

  const spare = (wait: number) => {
    current = deps.old();
    timer = timers.set(() => {
      timer = null;
      if (stopped) return;
      current?.();
      current = null;
      one();
    }, Math.max(0, wait));
  };

  const one = () => {
    const began = now();
    state.gaveUp = null;
    current = deps.one((why) => {
      if (stopped) return;
      if (now() - began >= WORKED_MS) state.tries = 0;
      const wait = AGAIN_MS[Math.min(state.tries, AGAIN_MS.length - 1)]!;
      state.tries += 1;
      state.gaveUp = why;
      state.againAt = now() + wait;
      spare(wait);
    });
  };

  if (state.gaveUp !== null && now() < state.againAt) spare(state.againAt - now());
  else one();

  return () => {
    if (stopped) return;
    stopped = true;
    if (timer !== null) timers.clear(timer);
    current?.();
    current = null;
  };
}
