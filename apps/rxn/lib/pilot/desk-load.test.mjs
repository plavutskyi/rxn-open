// A build with the autopilot (`RXN_PILOT`) but without the bots with the terminal closed (`RXN_BOTS_AWAY`)
// loads on its autopilot pages exactly what it loaded before them — the corner's executor (`components/pilot/Runner.tsx`,
// mounted on rxn.gg/autopilot, /agents/connect, /bridge in every language) and rxn.gg/autopilot itself
// (`components/pilot/Pilot.tsx`). Their modules run here for real, as the bundle runs them in a browser
// (`tests/page-modules.mjs`), and the chases' store (`lib/trading/algo/store.ts`) never runs: no `rxn.chases` channel,
// no `rxn.chases.<account>` lock, and a chase another tab kept running stays running in this browser's record.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test, { mock } from 'node:test';

/* The stores' own clocks never tick here: the test ends when its own work does. */
mock.timers.enable({ apis: ['setInterval'] });

process.env.NEXT_PUBLIC_RXN_PILOT = 'on';
process.env.NEXT_PUBLIC_RXN_TRADING = 'on';
delete process.env.NEXT_PUBLIC_RXN_BOTS_AWAY;

const { loaded } = await import('../../tests/page-modules.mjs');

const OWNER = '0x4444444444444444444444444444444444444444';
/* A chase the trading screen of another tab drives, as that tab wrote it down (`rxn.chases.v3`). */
const KEPT = JSON.stringify({ [OWNER]: { c1: { id: 'c1', owner: OWNER, plan: { coin: 'BTC', isBuy: true, total: 0.01, cap: 70_000, takeAfterMs: null }, filled: 0, resting: 0, cloid: '0x00000000000000000000000000000001', price: 65_000, sending: null, placedAt: 1, moves: 0, refusals: 0, lastMoveAt: 1, startedAt: 1, state: 'running', words: null } } });
const storage = new Map([['rxn.chases.v3', KEPT]]);
const channels = [];
const locks = [];
globalThis.BroadcastChannel = class {
  constructor(name) {
    channels.push(name);
  }
  addEventListener() {}
  postMessage() {}
  close() {}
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
const pilot = { first: true, lease: async () => ({ held: true, token: 1 }), release: async () => {}, live: async () => {}, onStopAll: () => () => {} };
const win = { name: '', localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: 'https://rxn.gg/autopilot', pathname: '/autopilot' }, __RXN_DESKTOP__: { v: 1, role: 'desk', pilot } };
win.top = win;
win.self = win;
globalThis.window = win;

const ran = (path) => loaded.includes(path);
/* The pages' modules read the chart core (`@ryntra/core`) where the tree has it; a tree without it skips them. */
const NO_CORE = existsSync(new URL('../../node_modules/@ryntra/core/package.json', import.meta.url)) ? false : 'the pages’ modules read the chart core (@ryntra/core), which is not in this tree';

test('without RXN_BOTS_AWAY the autopilot’s corner and rxn.gg/autopilot never run the chases’ store', { skip: NO_CORE }, async () => {
  await import('../../components/pilot/Runner.tsx');
  await import('../../components/pilot/Pilot.tsx');
  assert.ok(ran('components/pilot/Runner.tsx') && ran('components/pilot/Pilot.tsx'), 'both pages’ modules ran');
  assert.ok(ran('lib/pilot/store.ts'), 'the autopilot’s own store runs, as before');
  assert.equal(ran('lib/trading/algo/store.ts'), false, 'the chases’ store never runs');
  assert.deepEqual(channels.filter((n) => n === 'rxn.chases'), [], 'no chases’ channel opened');
  assert.equal(ran('lib/pilot/desktop-wire.ts'), false, 'the wire to the desktop app is not loaded');
  assert.equal(ran('lib/pilot/desktop.ts'), false, 'nor what it says to the app');
  const { deskWire } = await import('./desk-state.ts');
  assert.equal(deskWire, null, 'nor even asked for');
});

test('without RXN_BOTS_AWAY a chase another tab kept running stays running: this page takes no chases’ lock', { skip: NO_CORE }, async () => {
  const { useTrading } = await import('../trading/store.ts');
  /* The account connected with its key and its profile: the moment the chases’ store would take the account’s chases. */
  useTrading.setState({ owner: OWNER, agent: { address: '0x5555555555555555555555555555555555555555' }, profile: { mode: 'standard' }, tools: () => ({ orderByCloid: async () => undefined }) });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(locks.filter((n) => n.startsWith('rxn.chases.')), [], 'no chases’ lock asked for');
  assert.equal(storage.get('rxn.chases.v3'), KEPT, 'the chase kept as the other tab wrote it — running, not paused');
  assert.equal(ran('lib/trading/algo/store.ts'), false);
});
