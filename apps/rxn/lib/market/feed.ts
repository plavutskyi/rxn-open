import { parseNotes } from './classes.ts';
import {
  dexOf,
  INFO_URL,
  newDexesOf,
  parseDexes,
  parseDexAnswer,
  parseSocketMessage,
  PING,
  SOCKET_URL,
  SUBSCRIBE_MIDS,
  subscribeCtx,
  subscribeDexMids,
  unsubscribeCtx,
  type Snapshot,
} from './hyperliquid.ts';
import { HL, ONE_FEED } from '../network.ts';
import { useSpot } from '../spot/store.ts';
import { useMarket } from './store.ts';
import { answeredAt, hlFetch, hlFetchFresh } from './info.ts';
import { accountsIn, accountWant, onAccountWant, setAccountStream, twapsIn } from './account-stream.ts';
import { runOneFeed, runWithSpare, spareState, type GiveUp, type SocketLike, type SpareState } from './one-feed.ts';
import { ALL_METAS_BODY } from './streams.ts';
import { openWebSocket } from './early.ts';

/**
 * The live market, read from Hyperliquid's public API and socket — nothing signed, nothing sent but the asks for data.
 * Every dex the venue lists (`perpDexs`) and each one's markets with their day; the venue's notes on its HIP-3 markets
 * (`perpConciseAnnotations`) — their classes; the chosen perp's day and every mid as they move. The lists that trade
 * are read again once a minute, the list of dexes, the empty dexes and the notes every ten. The socket comes back by
 * itself after a drop, a little later each time.
 *
 * Where the build names it (`RXN_ONE_FEED`) and the venue's dexes are read whole, the reading is the one-feed
 * path's (`one-feed.ts`): Hyperliquid's streams of every dex at once. This reading stays in the build as its spare — a
 * page whose one-feed path gives up goes on here, and tries the one-feed path again after a pause (`runWithSpare`).
 */

const SNAPSHOT_EVERY_MS = 60_000;
const DEXES_EVERY_MS = 10 * 60_000;
/** How many dexes are read at once: each read weighs 20 of the 1200 a minute Hyperliquid allows. */
const DEX_READS_AT_ONCE = 3;
const PING_EVERY_MS = 50_000;
const RETRY_FIRST_MS = 1_000;
const RETRY_MOST_MS = 30_000;

/**
 * How the page opens its market socket: a WebSocket — the one the page's first script already opened, when it did
 * (`early.ts`) — or a socket of the desk's hub where the page shares one.
 */
let openSocket = (url: string): WebSocket => openWebSocket(url);

/** A page whose windows share one socket among pages (the desk, `lib/workspace/hub.ts`) hands the feed its way to open one, before it starts. */
export function openMarketSocketWith(open: (url: string) => unknown): void {
  openSocket = (url) => open(url) as WebSocket;
}

/** Reads of a dex's list in flight: everyone who asks while one is on its way shares it (`''` — Hyperliquid's own). */
const reading = new Map<string, Promise<Snapshot | null>>();

/** A dex's markets and their day, read once for every asker of the moment; no asker's signal ends the shared read. */
export function readMeta(dex: string): Promise<Snapshot | null> {
  let read = reading.get(dex);
  if (!read) {
    read = hlFetch(INFO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }),
      cache: 'no-store',
    })
      .then(async (res) => {
        // A busy or failing venue (429, 5xx) is no answer: the asker tries again rather than taking it as an empty list.
        if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
        /* A dex whose every market is delisted answers a list of none: the page drops that list, never keeps its last figures. */
        const snap = parseDexAnswer(await res.json());
        /* The reader may hand a list it kept — its last answer through a pause is minutes old: the store is told when the venue said it. */
        return snap ? { ...snap, at: answeredAt(res) } : snap;
      })
      .finally(() => reading.delete(dex));
    reading.set(dex, read);
  }
  return read;
}

export async function readSnapshot(signal?: AbortSignal): Promise<boolean> {
  try {
    const snap = await readMeta('');
    if (!snap?.assets.length || signal?.aborted) return false;
    useMarket.getState().snapshot(snap);
    const dex = dexOf(useMarket.getState().coin);
    if (dex) await readDex(dex);
    return true;
  } catch {
    return false;
  }
}

/** How long a dex's read waits before each try again; after the last, the dex counts as read with no markets. */
const DEX_RETRY_MS = [1_500, 4_000];

/**
 * A HIP-3 dex's markets and their day. Hyperliquid answers 500 both for a dex it does not list and when it is busy, so
 * a failed read is tried again twice before the dex is remembered as read with no markets.
 */
export async function readDex(dex: string): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      useMarket.getState().dexSnapshot(dex, await readMeta(dex));
      return;
    } catch {
      const wait = DEX_RETRY_MS[attempt];
      if (wait === undefined) return useMarket.getState().dexSnapshot(dex, null);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** A read of the info API that answers JSON, or throws on a busy or failing venue. */
async function info(body: unknown): Promise<unknown> {
  const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
  return res.json();
}

/** Reads each of these dexes, a few at once. */
async function readDexes(names: readonly string[]): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < names.length) await readDex(names[next++]!);
  };
  await Promise.all(Array.from({ length: Math.min(DEX_READS_AT_ONCE, names.length) }, worker));
}

/** The venue's list of dexes, then every dex's markets — on a network whose list the page reads whole (`HL.allDexes`). */
export async function readAllDexes(): Promise<void> {
  if (!HL.allDexes) return;
  try {
    const dexes = parseDexes(await info({ type: 'perpDexs' }));
    if (!dexes) return;
    useMarket.getState().setDexList(dexes);
    await readDexes(dexes.map((d) => d.name));
  } catch {
    // The next round asks again.
  }
}

/** The dexes that trade, read again: their day moves; an empty dex waits for the round of the list. */
async function readTradingDexes(): Promise<void> {
  const { lists } = useMarket.getState();
  await readDexes(Object.keys(lists).filter((dex) => dex !== '' && (lists[dex]?.length ?? 0) > 0));
}

/**
 * The venue's list of dexes read again, and each dex on it this page has not read yet: a dex the venue starts shows its
 * markets within a minute, not at the ten-minute round. One light read a minute; the dexes already read are left to
 * their own rounds.
 */
export async function readNewDexes(): Promise<void> {
  if (!HL.allDexes) return;
  try {
    const dexes = parseDexes(await info({ type: 'perpDexs' }));
    if (!dexes) return;
    const store = useMarket.getState();
    if (dexes.map((d) => `${d.name}:${d.fullName}`).join() !== store.dexList.map((d) => `${d.name}:${d.fullName}`).join()) store.setDexList(dexes);
    await readDexes(newDexesOf(dexes, store.lists));
  } catch {
    // The next minute asks again.
  }
}

/** What the venue tells of its HIP-3 markets: their classes, display names and keywords. */
export async function readNotes(): Promise<void> {
  try {
    const notes = parseNotes(await info({ type: 'perpConciseAnnotations' }));
    if (notes) useMarket.getState().setNotes(notes);
  } catch {
    // The next round asks again.
  }
}

/** The page's one reading of the market, shared: the landing's tape and the terminal live on it read one socket. */
let shared: { stop: () => void; users: number; idle: ReturnType<typeof setTimeout> | null } | null = null;

/**
 * How long the reading outlives its last reader: going from the landing to the terminal, the old page lets go before
 * the new one takes hold, and the socket and the lists' reads stay open across the step instead of starting over.
 */
const LINGER_MS = 3000;

/** Starts reading the market, or joins the reading already running; returns this caller's stop — the last one out stops it. */
export function startFeed(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!shared) shared = { stop: runFeed(), users: 0, idle: null };
  const run = shared;
  run.users += 1;
  if (run.idle) clearTimeout(run.idle);
  run.idle = null;
  let left = false;
  return () => {
    if (left) return;
    left = true;
    run.users -= 1;
    if (run.users > 0 || shared !== run) return;
    run.idle = setTimeout(() => {
      if (run.users > 0 || shared !== run) return;
      shared = null;
      run.stop();
    }, LINGER_MS);
  };
}

/** How this page's one-feed path fared: why it last gave up while the old path reads in its place, and when it is tried again. */
const spare: SpareState = spareState();

/** Which reading the page is on, for a check from outside: the one-feed path, or the old one — and why, when it is the spare. */
export function feedPath(): Readonly<{ path: 'one' | 'old'; gaveUp: GiveUp | null }> {
  return { path: ONE_FEED && HL.allDexes && spare.gaveUp === null ? 'one' : 'old', gaveUp: spare.gaveUp };
}

/** The venue's list of dexes alone — their names over the lists of markets; the one-feed path reads the markets itself. */
async function readDexNames(): Promise<void> {
  try {
    const dexes = parseDexes(await info({ type: 'perpDexs' }));
    if (dexes) useMarket.getState().setDexList(dexes);
  } catch {
    // The next round asks again.
  }
}

/** Every dex's list of markets in one read (`allPerpMetas`); `fresh` — the venue's own word now, never an answer kept. */
async function readAllMetas(fresh: boolean): Promise<unknown> {
  const res = await (fresh ? hlFetchFresh : hlFetch)(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ALL_METAS_BODY), cache: 'no-store' });
  if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
  return res.json();
}

/**
 * One reading of the market: the one-feed path where the build names it; the old path otherwise — and from the moment
 * the one-feed path gives up, in its place until the path is tried again.
 */
function runFeed(): () => void {
  if (!ONE_FEED || !HL.allDexes) return runOldFeed();
  return runWithSpare({ one: runOne, old: runOldFeed, state: spare });
}

/** The one-feed path on the page's own socket, stores and clock; the dexes' names and the notes every ten minutes, as before. */
function runOne(giveUp: (why: GiveUp) => void): () => void {
  const readNames = () => {
    void readDexNames();
    void readNotes();
  };
  let namesAt = Date.now();
  const again = () => {
    if (document.hidden || Date.now() - namesAt < DEXES_EVERY_MS) return;
    namesAt = Date.now();
    readNames();
  };
  const namesTimer = setInterval(again, DEXES_EVERY_MS);
  document.addEventListener('visibilitychange', again);
  const stop = runOneFeed({
    open: () => openSocket(SOCKET_URL) as unknown as SocketLike,
    /* The chosen market's own dex first, as the old path reads it — the read the chart shares: its price waits for nothing more. */
    first: () => readSnapshot(),
    metas: readAllMetas,
    market: {
      followed: () => {
        const { coin, held } = useMarket.getState();
        return [coin, ...held];
      },
      onFollowed: (listener) => useMarket.subscribe((now, before) => (now.coin !== before.coin || now.held !== before.held) && listener()),
      known: (assets) => useMarket.getState().knownIn(assets),
      snapshot: (dex, snap) => {
        const store = useMarket.getState();
        if (dex !== '') store.dexSnapshot(dex, snap);
        else if (snap?.assets.length) store.snapshot(snap);
      },
      day: (coin, ctx) => {
        const store = useMarket.getState();
        store.day(coin, ctx);
        if (coin === store.coin) store.setStatus('live');
      },
      fast: (moves) => useMarket.getState().fastIn(moves),
      spot: (mids) => useSpot.getState().midsIn(mids),
      status: (status) => useMarket.getState().setStatus(status),
    },
    account: { want: accountWant, onWant: onAccountWant, accounts: accountsIn, twaps: twapsIn, up: setAccountStream },
    hidden: () => document.hidden,
    onVisible: (listener) => {
      const seen = () => !document.hidden && listener();
      document.addEventListener('visibilitychange', seen);
      return () => document.removeEventListener('visibilitychange', seen);
    },
    giveUp: (why) => {
      clearInterval(namesTimer);
      document.removeEventListener('visibilitychange', again);
      giveUp(why);
    },
  });
  /* The dexes' names and the notes after the chosen market's read has gone, in the old path's own order. */
  readNames();
  return () => {
    clearInterval(namesTimer);
    document.removeEventListener('visibilitychange', again);
    stop();
  };
}

/** The old reading of the market: the lists and days on a clock, the mids and the chosen market's day on the socket. */
function runOldFeed(): () => void {
  let stopped = false;
  let socket: WebSocket | null = null;
  /** The markets whose live context this socket follows: the chosen one and the ones practice holds (`held`). */
  let followed = new Set<string>();
  /** The HIP-3 dexes whose mids this socket asked for: only dexes the venue answered with markets, so none it does not know. */
  let dexMids = new Set<string>();
  let retry = RETRY_FIRST_MS;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  const aborts = new AbortController();

  const send = (text: string) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(text);
  };

  const follow = () => {
    if (socket?.readyState !== WebSocket.OPEN) return;
    const { coin, held } = useMarket.getState();
    const want = new Set([coin, ...held]);
    for (const c of followed) if (!want.has(c)) send(unsubscribeCtx(c));
    for (const c of want) if (!followed.has(c)) send(subscribeCtx(c));
    followed = want;
  };

  const followDexes = () => {
    if (socket?.readyState !== WebSocket.OPEN) return;
    const { lists } = useMarket.getState();
    for (const [dex, list] of Object.entries(lists)) {
      if (dex === '' || !list.length || dexMids.has(dex)) continue;
      dexMids.add(dex);
      send(subscribeDexMids(dex));
    }
  };

  const open = () => {
    if (stopped) return;
    const ws = openSocket(SOCKET_URL);
    socket = ws;
    ws.onopen = () => {
      retry = RETRY_FIRST_MS;
      followed = new Set();
      dexMids = new Set();
      send(SUBSCRIBE_MIDS);
      follow();
      followDexes();
      pingTimer = setInterval(() => send(PING), PING_EVERY_MS);
    };
    ws.onmessage = (event) => {
      const message = parseSocketMessage(event.data);
      if (!message) return;
      const store = useMarket.getState();
      if (message.t === 'ctx') {
        store.day(message.coin, message.ctx);
        if (message.coin === store.coin) store.setStatus('live');
      } else if (message.t === 'mids') {
        store.midsIn(message.mids);
        // The spot pairs' middles ride along: the ones beside a perp go to the spot beside it.
        if (message.spot) useSpot.getState().midsIn(message.spot);
        store.setStatus('live');
      }
    };
    ws.onclose = () => {
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = null;
      if (socket === ws) socket = null;
      if (stopped) return;
      useMarket.getState().setStatus('offline');
      retryTimer = setTimeout(open, retry);
      retry = Math.min(retry * 2, RETRY_MOST_MS);
    };
    // An error is followed by a close, which tries again.
    ws.onerror = () => {};
  };

  void readSnapshot(aborts.signal);
  void readAllDexes();
  void readNotes();
  open();
  // A hidden page reads nothing on the clock: several tabs on one address would spend Hyperliquid's weight for no one.
  // Coming back into sight, it reads at once what the clock skipped.
  let lastRead = Date.now();
  let lastDexes = Date.now();
  const readDay = () => {
    lastRead = Date.now();
    void readSnapshot(aborts.signal);
    void readTradingDexes();
    void readNewDexes();
  };
  const readLists = () => {
    lastDexes = Date.now();
    void readAllDexes();
    void readNotes();
  };
  const snapshotTimer = setInterval(() => !document.hidden && readDay(), SNAPSHOT_EVERY_MS);
  const dexesTimer = setInterval(() => !document.hidden && readLists(), DEXES_EVERY_MS);
  const onVisible = () => {
    if (document.hidden) return;
    if (Date.now() - lastDexes >= DEXES_EVERY_MS) readLists();
    if (Date.now() - lastRead >= SNAPSHOT_EVERY_MS) readDay();
  };
  document.addEventListener('visibilitychange', onVisible);
  const unfollow = useMarket.subscribe((now, before) => {
    if (now.lists !== before.lists) followDexes();
    if (now.held !== before.held) follow();
    if (now.coin === before.coin) return;
    follow();
    const dex = dexOf(now.coin);
    if (dex && !now.dexes.includes(dex)) void readDex(dex);
  });
  const firstDex = dexOf(useMarket.getState().coin);
  if (firstDex) void readDex(firstDex);

  return () => {
    stopped = true;
    aborts.abort();
    unfollow();
    clearInterval(snapshotTimer);
    clearInterval(dexesTimer);
    document.removeEventListener('visibilitychange', onVisible);
    if (retryTimer) clearTimeout(retryTimer);
    if (pingTimer) clearInterval(pingTimer);
    socket?.close();
    socket = null;
  };
}
