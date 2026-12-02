// The page that drives the person's bots, wired to the RXN desktop app (`desktop-wire.ts`) — on the stores as
// the page runs them, in a build with the autopilot (`RXN_PILOT`) and the bots with the terminal closed (`RXN_BOTS_AWAY`),
// in a desk window of an app with the tray.
//
// - «Stop all and close bot positions» closes the grid's position too: the grids stop themselves first, so their lines
//   are gone from Hyperliquid's list before the autopilot's «Stop all» reads it — the grids' markets are handed to it.
// - The bridge is wired once for the whole document, not by a component: with no component mounted, or one mounted
//   twice, the page still hears the tray's «Stop all bots» once and still says how many bots it drives. (Leaving the
//   trading screen by a link is a new document: the shell counts it from nothing — `page_started` in `pilot.rs`.)
// - A «Stop all» on its way counts as a bot: the app does not close in the middle of it.
// - A chase another tab drives is stopped by that tab: «Stop all» asks it (`stopId`), as the chase's own «Stop» does —
//   from a page without the chases' store too (rxn.gg/autopilot): it reads the chases as their tab wrote them down and
//   asks on the tabs' channel, opened for the ask and closed after it, then reads the record again for what is left.
// - What «Stop all» could not stop — a chase or a grid still running at its end, a TWAP whose cancel was refused, the
//   TWAPs not read — is kept for the page to say (`useDesk.left`), not only written in the journal.
//
// The store's world is stood in for: a window with this browser's storage, the tabs' channel, the desk's bridge — and
// no network at all.
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

/* The stores' own clocks never tick here; the page's short waits do. */
mock.timers.enable({ apis: ['setInterval'] });

process.env.NEXT_PUBLIC_RXN_PILOT = 'on';
process.env.NEXT_PUBLIC_RXN_BOTS_AWAY = 'on';

const storage = new Map();
const localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) };
/* The desk's bridge as `apps/rxn-desktop/bridge/bridge.js` gives it to the first desk of an app with the tray. */
const told = [];
const stopListeners = [];
const pilot = {
  first: true,
  lease: async () => ({ held: true, token: 1 }),
  release: async () => {},
  live: async (count) => void told.push(count),
  onStopAll: (listener) => {
    stopListeners.push(listener);
    return () => {
      const at = stopListeners.indexOf(listener);
      if (at >= 0) stopListeners.splice(at, 1);
    };
  },
};
const win = { name: '', localStorage, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: 'https://rxn.gg/trade', pathname: '/trade' }, __RXN_DESKTOP__: { v: 1, role: 'desk', pilot } };
win.top = win;
win.self = win;
globalThis.window = win;
/* The tabs' channels: what this page says to the other tabs of the browser, by channel — and another tab that hears it. */
const posted = [];
const channels = new Map();
const opened = [];
const closed = [];
const otherTab = new Map();
globalThis.BroadcastChannel = class {
  constructor(name) {
    this.name = name;
    /* The first of a name is the store's own; one opened for an ask is only counted. */
    if (!channels.has(name)) channels.set(name, this);
    opened.push(name);
  }
  addEventListener() {}
  postMessage(message) {
    posted.push({ channel: this.name, message });
    this.onposted?.(message);
    otherTab.get(this.name)?.(message);
  }
  close() {
    closed.push(this.name);
  }
};
const reached = [];
globalThis.fetch = async (input) => {
  reached.push(String(input?.url ?? input));
  throw new TypeError('no network in this test');
};
globalThis.WebSocket = class {
  constructor(url) {
    reached.push(String(url));
    this.readyState = 3;
  }
  send() {}
  close() {}
};

const { GRID_TAG } = await import('../trading/algo/grid.ts');
const { chaseHandle, setChaseHandle, setGridHandle } = await import('../bots-where.ts');
const { usePilot } = await import('./store.ts');
const { useTrading } = await import('../trading/store.ts');
const wire = await import('./desktop-wire.ts');

const OWNER = '0x3333333333333333333333333333333333333333';
const gridCloid = (n) => `0x${GRID_TAG}${String(n).padStart(32 - GRID_TAG.length, '0')}`;
const answer = { ok: true, cancelled: 0, kept: 0, closed: 0, asked: 0, unclosed: [], grids: 0, rounds: 1, left: 0, detail: null };

/** Hyperliquid's list of the account's open orders, as the autopilot's «Stop all» would read it. */
const venue = { orders: [] };
/** A live BTC grid this page drives, handed by its panel (`components/trading/LiveGrid.tsx`): its stop takes its lines off. */
function liveGrid(coin = 'BTC') {
  const grid = { coin, state: 'running', orders: { [gridCloid(1)]: {}, [gridCloid(2)]: {} } };
  venue.orders = Object.keys(grid.orders).map((cloid) => ({ coin, cloid }));
  const listeners = new Set();
  setGridHandle({
    grids: () => [grid],
    stop: async (c) => {
      if (c !== coin) return;
      /* The grid's own `finish`: every line it placed off by its id, the grid over. */
      venue.orders = venue.orders.filter((o) => o.coin !== coin);
      grid.state = 'stopped';
      grid.orders = {};
      for (const l of listeners) l();
    },
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  });
  return grid;
}
/** The autopilot's «Stop all» stood in for: what it was asked, what Hyperliquid's list held then, how many bots the page said. */
const asked = [];
usePilot.setState({
  owner: OWNER,
  stopAll: async (close, alsoClose) => {
    asked.push({ close, alsoClose: [...(alsoClose ?? [])], gridLines: venue.orders.filter((o) => o.cloid.startsWith(`0x${GRID_TAG}`)).length, bots: wire.botsNow(), stopping: wire.useDesk.getState().stopping });
    return answer;
  },
});

test('the wire never loads the chases’ store itself: a page without the trading screen has no chase handle, no chases’ channel', () => {
  assert.equal(chaseHandle(), null);
  assert.equal(channels.has('rxn.chases'), false);
});

test('the bridge is wired once for the whole document: the tray is heard with no component mounted, and a second wire adds nothing', () => {
  assert.equal(stopListeners.length, 1, 'wired as the module loads: the trading screen need not be mounted');
  const off = wire.wireDesktop();
  assert.equal(stopListeners.length, 1, 'a component mounted again does not wire it twice');
  assert.equal(typeof off, 'function');
  assert.deepEqual(reached, [], 'nothing reached a network');
});

test('«Stop all and close bot positions» closes the grid’s market: its lines are gone from the list, so the market is handed over', async () => {
  asked.length = 0;
  liveGrid('BTC');
  await wire.stopEverything(true, 'button');
  assert.equal(asked.length, 1);
  assert.equal(asked[0].close, true);
  assert.equal(asked[0].gridLines, 0, 'the grid stopped itself first: Hyperliquid’s list no longer names its market');
  assert.deepEqual(asked[0].alsoClose, ['BTC'], 'the grid’s market is closed with the bots’ positions');
  setGridHandle(null);
});

test('«Stop all» without closing hands no market to close', async () => {
  asked.length = 0;
  liveGrid('ETH');
  await wire.stopEverything(false, 'tray');
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].alsoClose, []);
  setGridHandle(null);
});

test('a «Stop all» on its way is a bot: the app does not close in the middle of it, and the buttons wait for it', async () => {
  asked.length = 0;
  liveGrid('SOL');
  assert.equal(wire.botsNow(), 1, 'the live grid');
  assert.equal(wire.useDesk.getState().stopping, false);
  const going = wire.stopEverything(false, 'tray');
  assert.equal(wire.useDesk.getState().stopping, true, 'from the press: the grids and the chases stopping are already «Stop all»');
  const again = await wire.stopEverything(false, 'button');
  assert.equal(again.detail, 'busy', 'a second press while one is on its way does nothing');
  await going;
  assert.equal(asked.length, 1);
  assert.equal(asked[0].bots, 1, 'the grid stopped, nothing else live — the stop on its way still keeps the app');
  assert.equal(asked[0].stopping, true);
  assert.equal(wire.useDesk.getState().stopping, false, 'done: the buttons come back');
  assert.equal(wire.botsNow(), 0, 'and nothing keeps the app now');
  setGridHandle(null);
});

test('the tray’s «Stop all bots» reaches the page’s own «Stop all»', async () => {
  asked.length = 0;
  for (const listener of stopListeners.slice()) listener();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(asked.length, 1);
  assert.equal(asked[0].close, false, 'the tray stops; it closes nothing');
  /* Let go, so the test's process ends: the page's own wiring lives as long as its document. */
  wire.wireDesktop()();
  assert.equal(stopListeners.length, 0);
});

// ---------- A chase in another tab; what «Stop all» could not stop ----------

/* The trading screen of this page loads the chases' store: it hands its handle to the wire as it loads. */
const { useAlgos } = await import('../trading/algo/store.ts');
const PLAN = { coin: 'ETH', isBuy: true, total: 0.5, cap: 4_000, takeAfterMs: null };
/** A chase another tab of this browser drives, as this tab shows it. */
const awayChase = (id, coin = 'ETH') => ({ id, owner: OWNER, plan: { ...PLAN, coin }, filled: 0, resting: 0, cloid: null, price: 3_000, sending: null, placedAt: 1, moves: 0, refusals: 0, lastMoveAt: 1, startedAt: 1, state: 'running', away: true, words: null });

test('the chases’ store hands its handle as it loads, and the wire counts a chase this page drives through it', () => {
  assert.notEqual(chaseHandle(), null);
  useAlgos.setState({ chases: [{ ...awayChase('here', 'BTC'), away: undefined }] });
  assert.equal(wire.botsNow(), 1);
  useAlgos.setState({ chases: [] });
  assert.equal(wire.botsNow(), 0);
});

test('a chase another tab drives stops too: «Stop all» asks that tab, waits for it, and says nothing is left', async () => {
  asked.length = 0;
  posted.length = 0;
  useAlgos.setState({ chases: [awayChase('c1')] });
  /* The other tab hears «stopId», takes its order off and writes the chase down as stopped: this tab reads it a moment later. */
  channels.get('rxn.chases').onposted = (word) => {
    if (word.kind === 'stopId') setTimeout(() => useAlgos.setState({ chases: [{ ...awayChase(word.id), state: 'stopped' }] }), 30);
  };
  await wire.stopEverything(false, 'button', 2_000);
  channels.get('rxn.chases').onposted = undefined;
  assert.deepEqual(posted.filter((p) => p.channel === 'rxn.chases').map((p) => p.message), [{ owner: OWNER, kind: 'stopId', id: 'c1' }], 'the tab that drives it is asked to stop it');
  assert.equal(useAlgos.getState().chases[0].state, 'stopped');
  assert.equal(asked.length, 1, 'then the autopilot’s sweep');
  assert.equal(wire.useDesk.getState().left, null, 'everything stopped: nothing to say');
  useAlgos.setState({ chases: [] });
});

test('a chase or a grid still running when «Stop all» is done is said to the person, not only written in the journal', async () => {
  asked.length = 0;
  useAlgos.setState({ chases: [awayChase('c2', 'xyz:TSLA')] });
  /* A grid whose stop never comes back: its step waits on Hyperliquid. */
  setGridHandle({ grids: () => [{ coin: 'SOL', state: 'running', orders: {} }], stop: () => new Promise(() => {}), subscribe: () => () => {} });
  const started = Date.now();
  await wire.stopEverything(false, 'tray', 300);
  assert.ok(Date.now() - started < 2_000, 'the wait is bounded');
  assert.equal(asked.length, 1, 'the sweep goes on all the same');
  assert.deepEqual(wire.useDesk.getState().left, { grids: ['SOL'], chases: ['xyz:TSLA'], twaps: 0, twapsUnread: false });
  const line = wire.deskJournal(OWNER).journal.at(-1);
  assert.equal(line.what, 'stop_all');
  assert.equal(line.detail.ok, 0);
  assert.equal(line.detail.gridsLeft, 1);
  assert.equal(line.detail.chasesLeft, 1);
  setGridHandle(null);
  useAlgos.setState({ chases: [] });
  /* The next press starts from nothing: what it leaves is said again, or nothing. */
  await wire.stopEverything(false, 'button', 50);
  assert.equal(wire.useDesk.getState().left, null);
});

test('a TWAP whose cancel Hyperliquid refused, or a list of TWAPs not read, is said to the person', async () => {
  storage.set('rxn.twaps.v1', JSON.stringify({ [OWNER]: [{ twapId: 7, coin: 'BTC', side: 'buy', size: 1, minutes: 30, at: Date.now() }] }));
  const before = useTrading.getState();
  const refused = { reads: { twaps: async () => [{ coin: 'BTC', twapId: 7, running: true }] }, cancelTwap: async () => ({ ok: false }) };
  useTrading.setState({ owner: OWNER, tools: () => refused });
  await wire.stopEverything(false, 'button', 50);
  assert.deepEqual(wire.useDesk.getState().left, { grids: [], chases: [], twaps: 1, twapsUnread: false });
  useTrading.setState({ tools: () => ({ reads: { twaps: async () => Promise.reject(new TypeError('no answer')) }, cancelTwap: async () => ({ ok: true }) }) });
  await wire.stopEverything(false, 'button', 50);
  assert.deepEqual(wire.useDesk.getState().left, { grids: [], chases: [], twaps: 0, twapsUnread: true });
  useTrading.setState({ tools: () => ({ reads: { twaps: async () => [{ coin: 'BTC', twapId: 7, running: true }] }, cancelTwap: async () => ({ ok: true }) }) });
  await wire.stopEverything(false, 'button', 50);
  assert.equal(wire.useDesk.getState().left, null, 'cancelled: nothing left');
  useTrading.setState({ owner: before.owner, tools: before.tools });
  storage.delete('rxn.twaps.v1');
});

// ---------- A chase in another tab, from a page without the chases' store ----------

const OTHER = '0x6666666666666666666666666666666666666666';
/** A chase as the tab that drives it writes it down (`rxn.chases.v3`, the chases' store's `remember`). */
const keptChase = (id, owner, coin, state = 'running') => ({ id, owner, plan: { coin, isBuy: true, total: 0.5, cap: 4_000, takeAfterMs: null }, filled: 0, resting: 0, cloid: '0x00000000000000000000000000000009', price: 3_000, sending: null, placedAt: 1, moves: 0, refusals: 0, lastMoveAt: 1, startedAt: 1, state, words: null });
const kept = (byOwner) => JSON.stringify(Object.fromEntries(Object.entries(byOwner).map(([owner, chases]) => [owner, Object.fromEntries(chases.map((c) => [c.id, c]))])));
/** The word «Stop all» said without the chases' store, for the store's own ear below. */
let saidWithoutStore = null;

test('a page without the chases’ store stops a chase another tab drives: asks that tab, and reads its record until it says stopped', async () => {
  /* rxn.gg/autopilot: no trading screen, so no chase store handed its handle. */
  const handle = chaseHandle();
  setChaseHandle(null);
  asked.length = 0;
  posted.length = 0;
  opened.length = 0;
  closed.length = 0;
  storage.set('rxn.chases.v3', kept({ [OWNER]: [keptChase('c9', OWNER, 'ETH')] }));
  /* The other tab hears «stopId», takes its order off and writes the chase off its record, as its store does once one ends. */
  otherTab.set('rxn.chases', (word) => {
    if (word.kind === 'stopId' && word.owner === OWNER && word.id === 'c9') setTimeout(() => storage.set('rxn.chases.v3', '{}'), 30);
  });
  const started = Date.now();
  await wire.stopEverything(false, 'button', 2_000);
  otherTab.delete('rxn.chases');
  const words = posted.filter((p) => p.channel === 'rxn.chases').map((p) => p.message);
  assert.deepEqual(words, [{ owner: OWNER, kind: 'stopId', id: 'c9' }], 'the tab that drives it is asked, by the chase’s id');
  saidWithoutStore = words[0];
  assert.deepEqual(opened, ['rxn.chases', 'rxn.algos.own'], 'one channel for the ask, and one for the word to RXN’s own TWAPs');
  assert.deepEqual(closed, ['rxn.algos.own', 'rxn.chases'], 'each closed once its word is said');
  assert.deepEqual(posted.filter((p) => p.channel === 'rxn.algos.own').map((p) => p.message), [{ owner: OWNER, kind: 'stopAll' }], 'RXN’s own TWAPs and trailing stops told to stop');
  assert.ok(Date.now() - started < 1_500, 'no longer than it took that tab to say it');
  assert.equal(asked.length, 1, 'then the autopilot’s sweep');
  assert.equal(wire.useDesk.getState().left, null, 'stopped: nothing to say');
  const line = wire.deskJournal(OWNER).journal.at(-1);
  assert.equal(line.what, 'stop_all');
  assert.equal(line.detail.chases, 1);
  assert.equal(line.detail.chasesLeft, 0);
  storage.delete('rxn.chases.v3');
  setChaseHandle(handle);
});

test('a chase whose tab does not answer is said as not stopped — paused ones too — and its record is left as that tab wrote it', async () => {
  const handle = chaseHandle();
  setChaseHandle(null);
  asked.length = 0;
  posted.length = 0;
  opened.length = 0;
  closed.length = 0;
  const record = kept({
    [OWNER]: [keptChase('c10', OWNER, 'xyz:TSLA'), keptChase('c11', OWNER, 'BTC', 'paused'), keptChase('c12', OWNER, 'SOL', 'stopped')],
    [OTHER]: [keptChase('d1', OTHER, 'ETH')],
  });
  storage.set('rxn.chases.v3', record);
  const started = Date.now();
  await wire.stopEverything(false, 'tray', 300);
  assert.ok(Date.now() - started < 2_000, 'the wait is bounded');
  const words = posted.filter((p) => p.channel === 'rxn.chases').map((p) => p.message);
  assert.deepEqual(words, [{ owner: OWNER, kind: 'stopId', id: 'c10' }, { owner: OWNER, kind: 'stopId', id: 'c11' }], 'the account’s live chases asked: not one already over, not another account’s');
  assert.deepEqual(closed, ['rxn.algos.own', 'rxn.chases'], 'the channels closed all the same');
  assert.equal(asked.length, 1, 'the sweep goes on all the same');
  assert.deepEqual(wire.useDesk.getState().left, { grids: [], chases: ['BTC', 'xyz:TSLA'], twaps: 0, twapsUnread: false });
  assert.equal(storage.get('rxn.chases.v3'), record, 'read, never written: the record is the other tab’s');
  assert.equal(wire.botsNow(), 0, 'another tab’s chases are not this page’s bots');
  const line = wire.deskJournal(OWNER).journal.at(-1);
  assert.equal(line.detail.ok, 0);
  assert.equal(line.detail.chasesLeft, 2);
  storage.delete('rxn.chases.v3');
  /* Nothing written down: no chase asked, no chases' channel opened — only the word to RXN's own TWAPs, said and closed. */
  opened.length = 0;
  await wire.stopEverything(false, 'button', 50);
  assert.deepEqual(opened, ['rxn.algos.own']);
  assert.equal(wire.useDesk.getState().left, null);
  setChaseHandle(handle);
});

test('the word a page without the chases’ store says is the one the chases’ store obeys: the chase it names stops', async () => {
  assert.ok(saidWithoutStore, 'said above');
  const before = useTrading.getState().owner;
  useTrading.setState({ owner: OWNER });
  const stop = useAlgos.getState().stop;
  const stopped = [];
  useAlgos.setState({ chases: [{ ...awayChase('c9'), away: undefined }, { ...awayChase('c13', 'BTC'), away: undefined }], stop: async (id) => void stopped.push(id) });
  channels.get('rxn.chases').onmessage({ data: saidWithoutStore });
  assert.deepEqual(stopped, ['c9'], 'that chase, and only it');
  useAlgos.setState({ chases: [], stop });
  useTrading.setState({ owner: before });
});
