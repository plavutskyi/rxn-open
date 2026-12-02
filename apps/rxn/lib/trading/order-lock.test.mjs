// The page's one lock for a new order (`busy: 'order'`) is let go of only by the take that
// holds it. A Panic takes `busy` over an order in flight and frees it when done; Q or the ticket may take the lock after it —
// and the end of the order that was in flight before, or of a chase's start, must not free it under theirs: the next press
// would send a second order beside the one still on its way.
//
// The stores run here as in the page, their world stood in for by `fetch`: RXN's server answers its switch
// (`/api/trading?op=config`) when the test says — the first step every order that opens takes under the lock, so each read
// of it is one order on its way — and Hyperliquid does not answer (the Panic finds it silent; its lock is the same).
import assert from 'node:assert/strict';
import test from 'node:test';

process.env.NEXT_PUBLIC_RXN_NETWORK = 'testnet';
process.env.NEXT_PUBLIC_RXN_TRADING = 'on';

const { chartFeed } = await import('../chart/feed.ts');
const { useMarket } = await import('../market/store.ts');
const { useTrading } = await import('./store.ts');
const { useAlgos } = await import('./algo/store.ts');
const { say } = await import('./words.ts');

/* Node has a `navigator` of its own, with Web Locks on some versions: a browser without them stands in its place — the tab
   drives its account's chases at once, as the store does there, and holds no lock past the test. */
Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });

const OWNER = '0x3333333333333333333333333333333333333333';
const PROFILE = { exists: true, mode: 'standard', agents: [], builderApproved: null, takerRate: null, makerRate: null };
/** The ticket's order, Q's and B's alike: a long on BTC that opens. */
const ORDER = { coin: 'BTC', side: 'long', type: 'market', size: { margin: 10 }, leverage: 5, margin: 'cross' };

/** The orders on their way, each one's switch read held until the test answers it: `true` — open, `false` — paused. */
let switches = [];
const sent = [];

globalThis.fetch = async (url, init) => {
  if (String(url).includes('/api/trading?op=config')) {
    return new Promise((resolve) => switches.push((open) => resolve(new Response(JSON.stringify({ open, builder: null, builderState: 'OK' }), { status: 200 }))));
  }
  if (String(url).endsWith('/exchange')) sent.push(init?.body);
  throw new TypeError('fetch failed');
};

/** The page's socket: BTC's top at once, a live socket. */
const feed = chartFeed();
feed.holdBook = (_coin, _grouping, listen) => {
  listen({ top: { bid: { price: 99_990 }, ask: { price: 100_010 } }, book: { bids: [], asks: [] } });
  return () => {};
};
feed.socketUp = () => true;
useMarket.setState({ mids: { BTC: 100_000 }, known: { ...useMarket.getState().known, BTC: { szDecimals: 5 } } });

/** The page with a wallet and its key, trading open, nothing on its way. */
function stand() {
  switches = [];
  sent.length = 0;
  useTrading.setState({ owner: OWNER, agent: { owner: OWNER, address: '0x4444444444444444444444444444444444444444' }, profile: PROFILE, config: { open: true, builder: null, builderState: 'OK', at: Date.now() }, busy: null, signing: null, note: null });
}

const busy = () => useTrading.getState().busy;
const press = () => useTrading.getState().place(ORDER);
/** A moment for a press to get as far as it goes: an order let through reads the switch at once. */
const moment = () => new Promise((resolve) => setTimeout(resolve, 20));
const until = async (done) => {
  for (let i = 0; i < 200 && !done(); i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(done(), 'waited too long');
};

test("an order's end lets go of its own lock only: after a Panic, Q's order keeps the lock while it flies", async () => {
  stand();
  /* The ticket's order: the lock taken, the order on its way. */
  const first = press();
  await until(() => switches.length === 1);
  assert.equal(busy(), 'order');
  /* Panic over it: «panic», then free — the first order still flies. */
  await useTrading.getState().panic();
  assert.equal(busy(), null);
  /* Q takes the lock, its order on its way. */
  const q = press();
  await until(() => switches.length === 2);
  assert.equal(busy(), 'order');
  /* The first order ends — paused by the server's word. */
  switches[0](false);
  assert.equal(await first, null);
  /* The next press waits for Q's: no second order beside it. */
  const again = press();
  await moment();
  assert.equal(switches.length, 2, "no second order on its way beside Q's");
  assert.equal(await again, null);
  assert.equal(useTrading.getState().note?.text, say('store.waitOrder'));
  assert.equal(busy(), 'order', "Q's order still flies: the lock stays Q's");
  /* Q's order ends: its own take frees the lock, and the next press goes. */
  switches[1](false);
  assert.equal(await q, null);
  assert.equal(busy(), null);
  const next = press();
  await until(() => switches.length === 3);
  switches[2](false);
  await next;
  assert.equal(busy(), null);
  assert.equal(sent.length, 0, 'nothing reached Hyperliquid');
});

test("a chase's start a Panic cancelled lets go of its own lock only: Q's order, sent after the Panic, keeps it", async () => {
  stand();
  /* The chase's world: its budget read is where its start waits now (it waits for the book's top, its tab's lock and what
     the device remembers the same way). */
  let budget = null;
  const tools = {
    rateLimit: () => new Promise((resolve) => (budget = () => resolve({ cap: 100_000, used: 0, surplus: 0, volume: 0 }))),
    orderByCloid: async () => null,
  };
  useTrading.setState({ tools: () => tools });
  /* B: the start holds the page's lock from the press. */
  const chase = useAlgos.getState().start(ORDER, { cap: 101_000, takeAfterMs: null });
  await until(() => budget !== null);
  assert.equal(busy(), 'order');
  /* Panic: «panic», then free. In the page its listener cancels every start under way (`cancelled`); with no window here,
     «Stop» on the market sets the same flag. */
  const panic = useTrading.getState().panic();
  const stopped = useAlgos.getState().stopMarket('BTC');
  await panic;
  assert.equal(busy(), null);
  /* Q takes the lock, its order on its way. */
  const q = press();
  await until(() => switches.length === 1);
  assert.equal(busy(), 'order');
  /* The start reads its budget, finds itself cancelled and ends, its first order never made. */
  budget();
  assert.equal(await chase, false);
  assert.equal(useTrading.getState().note?.text, say('chase.cancelledBefore'), 'the start saw itself cancelled');
  await stopped;
  assert.deepEqual(useAlgos.getState().chases, []);
  /* The ticket, pressed now, waits for Q's order: no second order beside it. */
  const again = press();
  await moment();
  assert.equal(switches.length, 1, "no second order on its way beside Q's");
  assert.equal(await again, null);
  assert.equal(useTrading.getState().note?.text, say('store.waitOrder'));
  assert.equal(busy(), 'order', "Q's order still flies: the lock stays Q's");
  switches[0](false);
  assert.equal(await q, null);
  assert.equal(busy(), null, 'Q let go of its own lock');
  assert.equal(sent.length, 0, 'nothing reached Hyperliquid');
});
