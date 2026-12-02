// In a build with the bots with the terminal closed (`RXN_BOTS_AWAY`, beside `RXN_PILOT`) the wire to the desktop
// app loads with the autopilot's pages — and still never runs the chases' store there: the wire reaches the chases by the
// handle their store gives (`lib/bots-where.ts`) as it loads, and only the trading screen loads it. The modules of the
// corner's executor and of rxn.gg/autopilot run here for real (`tests/page-modules.mjs`): no `rxn.chases` channel, no
// `rxn.chases.<account>` lock, a chase another tab kept running stays running — until the trading screen's own code loads.
// Its «Stop all» still stops that chase: it reads the chase's record, asks the tab that drives it on a `rxn.chases`
// channel opened for the ask and closed after it, and says the chase as not stopped when that tab does not answer.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test, { mock } from 'node:test';

/* The stores' own clocks never tick here: the test ends when its own work does. */
mock.timers.enable({ apis: ['setInterval'] });

process.env.NEXT_PUBLIC_RXN_PILOT = 'on';
process.env.NEXT_PUBLIC_RXN_TRADING = 'on';
process.env.NEXT_PUBLIC_RXN_BOTS_AWAY = 'on';

const { loaded } = await import('../../tests/page-modules.mjs');

const OWNER = '0x4444444444444444444444444444444444444444';
/* A chase the trading screen of another tab drives, as that tab wrote it down (`rxn.chases.v3`). */
const KEPT = JSON.stringify({ [OWNER]: { c1: { id: 'c1', owner: OWNER, plan: { coin: 'BTC', isBuy: true, total: 0.01, cap: 70_000, takeAfterMs: null }, filled: 0, resting: 0, cloid: '0x00000000000000000000000000000001', price: 65_000, sending: null, placedAt: 1, moves: 0, refusals: 0, lastMoveAt: 1, startedAt: 1, state: 'running', words: null } } });
const storage = new Map([['rxn.chases.v3', KEPT]]);
const channels = [];
const posted = [];
const closed = [];
/** Another tab of this browser, hearing the channel: none until a test gives one. */
let otherTab = null;
const locks = [];
globalThis.BroadcastChannel = class {
  constructor(name) {
    this.name = name;
    channels.push(name);
  }
  addEventListener() {}
  postMessage(message) {
    posted.push({ channel: this.name, message });
    otherTab?.(this.name, message);
  }
  close() {
    closed.push(this.name);
  }
};
Object.defineProperty(globalThis.navigator, 'locks', {
  configurable: true,
  value: {
    request: async (name, options, callback) => {
      locks.push(name);
      return callback({ name });
    },
  },
});
globalThis.fetch = async () => {
  throw new TypeError('no network in this test');
};
globalThis.WebSocket = class {
  constructor() {
    this.readyState = 3;
  }
  send() {}
  close() {}
};
const told = [];
const pilot = { first: true, lease: async () => ({ held: true, token: 1 }), release: async () => {}, live: async (n) => void told.push(n), onStopAll: () => () => {} };
const win = { name: '', localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: 'https://rxn.gg/autopilot', pathname: '/autopilot' }, __RXN_DESKTOP__: { v: 1, role: 'desk', pilot } };
win.top = win;
win.self = win;
globalThis.window = win;

const ran = (path) => loaded.includes(path);
/* The pages' modules read the chart core (`@ryntra/core`) where the tree has it; a tree without it skips them. */
const NO_CORE = existsSync(new URL('../../node_modules/@ryntra/core/package.json', import.meta.url)) ? false : 'the pages’ modules read the chart core (@ryntra/core), which is not in this tree';

test('with RXN_BOTS_AWAY the autopilot’s pages load the wire to the app, and still never the chases’ store', { skip: NO_CORE }, async () => {
  await import('../../components/pilot/Runner.tsx');
  await import('../../components/pilot/Pilot.tsx');
  const { deskWire } = await import('./desk-state.ts');
  assert.notEqual(deskWire, null, 'the wire asked for as the page loads');
  const wire = await deskWire;
  assert.ok(ran('lib/pilot/desktop-wire.ts'));
  assert.equal(ran('lib/trading/algo/store.ts'), false, 'the chases’ store never runs');
  assert.equal(ran('lib/trading/algo/grid-store.ts'), false, 'nor the grids’');
  assert.deepEqual(channels.filter((n) => n === 'rxn.chases'), [], 'no chases’ channel opened');
  assert.equal(typeof wire.stopEverything, 'function');
});

test('with RXN_BOTS_AWAY a page without the trading screen takes no chases’ lock: a chase another tab kept running stays running', { skip: NO_CORE }, async () => {
  const { useTrading } = await import('../trading/store.ts');
  useTrading.setState({ owner: OWNER, agent: { address: '0x5555555555555555555555555555555555555555' }, profile: { mode: 'standard' }, tools: () => ({ orderByCloid: async () => undefined }) });
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.deepEqual(locks.filter((n) => n.startsWith('rxn.chases.')), [], 'no chases’ lock asked for');
  assert.equal(storage.get('rxn.chases.v3'), KEPT, 'the chase kept as the other tab wrote it');
  assert.ok(told.length > 0, 'the page told the app its count');
  assert.equal(told.at(-1), 0, 'and no bot of this page: the other tab’s chase is not counted here');
});

test('with RXN_BOTS_AWAY «Stop all» on rxn.gg/autopilot stops a chase another tab drives — still no chases’ store, no lock', { skip: NO_CORE }, async () => {
  const wire = await (await import('./desk-state.ts')).deskWire;
  /* The tab that drives the chase does not answer: the chase is said as not stopped, its record left as that tab wrote it. */
  await wire.stopEverything(false, 'button', 300);
  assert.deepEqual(posted, [{ channel: 'rxn.chases', message: { owner: OWNER, kind: 'stopId', id: 'c1' } }, { channel: 'rxn.algos.own', message: { owner: OWNER, kind: 'stopAll' } }], 'that tab asked, by the chase’s id; RXN’s own TWAPs told to stop');
  assert.deepEqual(closed, ['rxn.algos.own', 'rxn.chases'], 'on channels opened for the ask and closed after it');
  assert.deepEqual(wire.useDesk.getState().left, { grids: [], chases: ['BTC'], twaps: 0, twapsUnread: false });
  assert.equal(storage.get('rxn.chases.v3'), KEPT, 'read, never written');
  /* It answers: its store takes the order off and writes the chase off the record. */
  posted.length = 0;
  otherTab = (name, word) => {
    if (name === 'rxn.chases' && word.kind === 'stopId' && word.id === 'c1') setTimeout(() => storage.set('rxn.chases.v3', '{}'), 30);
  };
  await wire.stopEverything(false, 'tray', 2_000);
  otherTab = null;
  assert.equal(posted.filter((p) => p.channel === 'rxn.chases').length, 1);
  assert.equal(wire.useDesk.getState().left, null, 'stopped: nothing to say');
  assert.equal(ran('lib/trading/algo/store.ts'), false, 'the chases’ store never ran');
  assert.deepEqual(locks.filter((n) => n.startsWith('rxn.chases.')), [], 'no chases’ lock asked for');
  storage.set('rxn.chases.v3', KEPT);
});

test('the trading screen’s own code loads the chases’ store: then, and only then, its handle reaches the wire', { skip: NO_CORE }, async () => {
  const { chaseHandle } = await import('../bots-where.ts');
  assert.equal(chaseHandle(), null);
  const asks = channels.filter((n) => n === 'rxn.chases').length;
  closed.length = 0;
  await import('../trading/algo/store.ts');
  assert.notEqual(chaseHandle(), null, 'handed as it loads, in a build with the flag');
  assert.equal(channels.filter((n) => n === 'rxn.chases').length, asks + 1, 'the channel kept open is the trading screen’s');
  assert.deepEqual(closed, []);
});
