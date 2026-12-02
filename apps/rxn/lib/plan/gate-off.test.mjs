// Without `RXN_PLAN` (rxn.gg's build): every order goes as on main — a pick on the book, the chart's «+», a flip,
// the ticket's button — the gate is never asked, nothing is said, even with «Plan only» kept on this device and a keeper
// standing by. The modules run here for real (`tests/page-modules.mjs`); only the trade tools are stood in for.
import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NEXT_PUBLIC_RXN_TRADING = 'on';
delete process.env.NEXT_PUBLIC_RXN_PLAN;
process.env.NEXT_PUBLIC_RXN_NETWORK = 'testnet';

/* The page's own clocks and its channel between tabs — the TWAP and chase watches look again every few seconds — never
   hold this test's process open once its tests are done: in a browser the page closes, here nothing would. */
const everyFew = globalThis.setInterval;
globalThis.setInterval = (...args) => {
  const id = everyFew(...args);
  id.unref?.();
  return id;
};
const Channel = globalThis.BroadcastChannel;
globalThis.BroadcastChannel = class extends Channel {
  constructor(name) {
    super(name);
    this.unref?.();
  }
};

const storage = new Map();
const win = { name: '', localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: globalThis.setInterval, clearInterval, setTimeout, clearTimeout, location: { href: 'https://rxn.gg/trade', pathname: '/trade', search: '', hostname: 'rxn.gg' } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.fetch = async () => {
  throw new TypeError('no network in this test');
};
globalThis.WebSocket = class {
  constructor() {
    this.readyState = 3;
  }
  addEventListener() {}
  send() {}
  close() {}
};

await import('../../tests/page-modules.mjs');
const { takePick } = await import('../../components/trading/book-pick.ts');
const { runAction } = await import('../../components/trading/chart-run.ts');
const { planFlip, planHeld, planLets, usePlanGate } = await import('../../components/trading/ticket/plan-gate.ts');
const { PLAN } = await import('../network.ts');
const { useTrading } = await import('../trading/store.ts');
const { useMarket } = await import('../market/store.ts');
const { useForm } = await import('../trading/form-store.ts');
const { FORM_DEFAULT } = await import('../trading/form.ts');
const { AGENT_NAME } = await import('../trading/key.ts');

const OWNER = '0x4444444444444444444444444444444444444444';
const KEY = '0x5555555555555555555555555555555555555555';
const MID = 100_000;
const MARKET = { asset: 0, coin: 'BTC', szDecimals: 5, maxLeverage: 40, tiers: null, isolatedOnly: false, mark: MID, mid: MID, oracle: MID, change24h: null, volume24h: null, openInterestUsd: null, fundingHourly: 0.0000125 };
const placed = [];
const told = [];
let asked = 0;
const account = { accountValue: 1_000, withdrawable: 1_000, positions: [{ coin: 'BTC', size: 0.01, entry: MID, value: 1_000, pnl: 0, liquidation: 60_000, margin: 500, leverage: { type: 'isolated', value: 2 }, roe: 0, fundingPaid: 0 }], crossValue: 1_000, crossMaintenance: 0 };

test('without the flag the rules are never asked: the book, the chart, a flip and the button go as on main', async () => {
  assert.equal(PLAN, false);
  useMarket.setState({ coin: 'BTC', known: { BTC: { szDecimals: 5 } }, mids: { BTC: MID }, ctx: { BTC: { markPx: MID, midPx: MID, oraclePx: MID, funding: 0 } } });
  useTrading.setState({ owner: OWNER, armed: true, listed: false, config: { open: true, builder: null }, profile: { exists: true, agents: [{ name: `${AGENT_NAME} test`, address: KEY, validUntil: Date.now() + 86_400_000 }] }, agent: { address: KEY, validUntil: Date.now() + 86_400_000 }, markets: [MARKET], accounts: { '': account }, account, tell: (text) => void told.push(text), place: (request) => (placed.push(request), Promise.resolve({ ok: true })) });
  useForm.getState().set({ ...FORM_DEFAULT, unit: 'coins', amount: '0.05', leverage: 2, margin: 'isolated' });
  /* «Plan only» kept on this device, and a keeper that would refuse: a build without the flag hears neither. */
  storage.set('rxn.rules.v1', JSON.stringify({ [OWNER]: { version: 1, rules: { planOnly: true }, next: null, from: null } }));
  usePlanGate.setState({ gate: null, keeper: { ask: () => ((asked += 1), { ok: false, why: 'no' }), sent: () => {} } });
  takePick(MID + 10, 'bid');
  await runAction({ kind: 'place', request: { coin: 'BTC', side: 'long', type: 'market', size: { coins: 0.05 }, leverage: 2, margin: 'isolated' }, what: '' }, null);
  assert.equal(placed.length, 2, 'both went');
  assert.equal(typeof planFlip('BTC'), 'function', 'a flip goes');
  assert.equal(planLets('BTC', 'long', { opens: true, size: 1, valueUsd: 100_000, leverage: 2 }), true, 'the ticket’s button goes');
  assert.equal(planHeld(null, 'BTC', 'long'), false, 'and never waits');
  assert.equal(asked, 0, 'the keeper was never asked');
  assert.deepEqual(told, [], 'nothing said');
});
