import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The open position's strip over Long and Short has a Close of its own, and it always asks first, whatever the
 * gear's «Confirm before a close» says — it stands under the thumb on the first screen. Live closes the way the position
 * card's Close does: a chase there stops first, then the whole position at the market.
 *
 * Driven here as the page drives it: the strip's close (`components/trading/close-flow.ts`) through the trading store,
 * the trade tools and the RXN key's signature, to a made-up Hyperliquid that writes down every action it is sent and
 * answers as it is told — filled, refused, or with the position already gone. Nothing here reads the code's text.
 */

// The trading code is built in only where the build trades: the switch is read once, as the modules load.
process.env.NEXT_PUBLIC_RXN_TRADING = "on";
process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const { privateKeyToAccount } = await import("viem/accounts");
const { closeFlow, stripEnd, CLOSE_FAILED_MS } = await import("../components/trading/close-flow.ts");
const { useTrading } = await import("../lib/trading/store.ts");
const { useAlgos } = await import("../lib/trading/algo/store.ts");
const { PAPER_CLOSE_MS, PAPER_SAID_MS, openCount, openFirst, paperRejections, practiceFirst, practiceHeld, practiceOpen } = await import("../components/phone/strip.ts");
const { openTab, PANEL_START, sizeOf } = await import("../components/phone/panel.ts");
const { DICTIONARIES, en } = await import("../i18n/messages/index.ts");
const { LIVE_LOCALES } = await import("../i18n/config.ts");

/* A made-up wallet and its RXN key, from their own words: nobody's money. */
const OWNER = privateKeyToAccount(`0x${"1d".repeat(32)}`).address.toLowerCase();
const KEY = `0x${"42".repeat(32)}`;
const AGENT = privateKeyToAccount(KEY).address.toLowerCase();
const DAY = 86_400_000;

const MARKS = { BTC: 100_000, ETH: 4_000 };
const META = [
  { universe: [{ name: "BTC", szDecimals: 5, maxLeverage: 40 }, { name: "ETH", szDecimals: 4, maxLeverage: 25 }] },
  Object.values(MARKS).map((mark) => ({ markPx: String(mark), midPx: String(mark), oraclePx: String(mark), funding: "0.0000125", openInterest: "100", prevDayPx: String(mark), dayNtlVlm: "1000000000" })),
];
const json = (value) => new Response(JSON.stringify(value), { status: 200, headers: { "content-type": "application/json" } });
const bookOf = (coin) => {
  const mid = MARKS[coin];
  const step = mid / 100_000;
  const level = (px) => ({ px: String(px), sz: "5", n: 3 });
  return { coin, time: Date.now(), levels: [Array.from({ length: 20 }, (_, i) => level(mid - step * (i + 1))), Array.from({ length: 20 }, (_, i) => level(mid + step * (i + 1)))] };
};
const positionOf = (coin, szi) => ({ type: "oneWay", position: { coin, szi: String(szi), entryPx: String(MARKS[coin] * 0.99), positionValue: String(Math.abs(szi) * MARKS[coin]), unrealizedPnl: "0", liquidationPx: null, marginUsed: String((Math.abs(szi) * MARKS[coin]) / 20), leverage: { type: "isolated", value: 20 }, returnOnEquity: "0", cumFunding: { sinceOpen: "0" } } });

/**
 * Hyperliquid, made up: the account holds `held`; every signed action is written down (`sent`); an order is filled and
 * takes the position — or refused (`refuse`). `afterOrder` runs once, at the first read of the account after an order.
 */
const venue = { held: {}, sent: [], refuse: false, afterOrder: null, onRead: null };
globalThis.fetch = async (input, init) => {
  const url = String(input);
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  if (url.endsWith("/info")) {
    if (body.type === "metaAndAssetCtxs") return json(META);
    if (body.type === "l2Book") return json(bookOf(body.coin));
    if (body.type === "userAbstraction") return json("default");
    if (body.type === "spotClearinghouseState") return json({ balances: [] });
    if (body.type === "clearinghouseState") {
      const read = venue.onRead;
      venue.onRead = null;
      read?.();
      const held = body.dex ? [] : Object.entries(venue.held).filter(([, szi]) => szi !== 0);
      return json({ marginSummary: { accountValue: "500" }, crossMarginSummary: { accountValue: "500" }, crossMaintenanceMarginUsed: "0", withdrawable: "100", assetPositions: held.map(([coin, szi]) => positionOf(coin, szi)), time: Date.now() });
    }
    return json([]);
  }
  if (url.endsWith("/exchange")) {
    const action = body.action;
    venue.sent.push(action);
    if (action.type !== "order") return json({ status: "ok", response: { type: "default" } });
    venue.onRead = venue.afterOrder;
    venue.afterOrder = null;
    if (venue.refuse) return json({ status: "ok", response: { type: "order", data: { statuses: action.orders.map(() => ({ error: "Order could not immediately match against any resting orders. asset=0" })) } } });
    return json({
      status: "ok",
      response: {
        type: "order",
        data: {
          statuses: action.orders.map((o, i) => {
            const coin = META[0].universe[o.a].name;
            venue.held[coin] = 0;
            return { filled: { oid: 700 + i, totalSz: o.s, avgPx: String(MARKS[coin]) } };
          }),
        },
      },
    });
  }
  throw new Error(`no made-up answer for ${url}`);
};

/* The RXN key signs in the page's main window only; the counter of its signatures lives in the page's storage. */
const kept = new Map();
globalThis.window = { name: "", top: null, self: null, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) } };

/** The account as the page holds it once trading is on here: a BTC long and an ETH short, the key ready for a day. */
function account({ profile = true } = {}) {
  const now = Date.now();
  venue.held = { BTC: 0.00123, ETH: -0.02 };
  venue.sent = [];
  venue.refuse = false;
  venue.afterOrder = null;
  venue.onRead = null;
  useTrading.setState({
    owner: OWNER,
    config: { open: true, builder: null, builderState: "NONE", at: now },
    profile: profile ? { exists: true, mode: "default", agents: [{ name: "RXN", address: AGENT, validUntil: now + DAY }], builderApproved: null, takerRate: 0.00045, makerRate: 0.00015 } : null,
    agent: { owner: OWNER, key: KEY, address: AGENT, validUntil: now + DAY },
    note: null,
    working: {},
    busy: null,
  });
}

/** A strip's close as the phone asks it: always first. Its words stay a moment here, not six seconds. */
const strip = (deps = {}) => closeFlow({ asks: () => true, saidMs: 60, ...deps });
/** Until every close the strip sent is answered and the account read after it. */
const settled = (flow) =>
  new Promise((resolve) => {
    const check = () => {
      if (flow.state().going > 0) return;
      stop();
      resolve(flow.state());
    };
    const stop = flow.subscribe(check);
    check();
  });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const orders = () => venue.sent.filter((a) => a.type === "order");

test("a question first: tapping Close sends nothing; «Back» sends nothing; only «Close» in the question sends the close", async () => {
  account();
  const flow = strip();
  flow.ask("BTC");
  assert.deepEqual(flow.state().asked, { coin: "BTC", share: 1 }, "the question names the market and the whole position");
  assert.equal(flow.state().going, 0);
  await pause(30);
  assert.equal(venue.sent.length, 0, "nothing reaches Hyperliquid while the question is open");
  flow.back();
  assert.equal(flow.state().asked, null);
  await pause(30);
  assert.equal(venue.sent.length, 0, "«Back» sends nothing");
  flow.ask("BTC");
  flow.act();
  assert.equal(flow.state().asked, null, "the question goes as the close does");
  assert.equal(flow.state().going, 1);
  await settled(flow);
  assert.equal(orders().length, 1);
  // A row's Close where the gear does not ask goes at once, as it always did on the desk.
  account();
  const row = closeFlow({ asks: () => false, saidMs: 60 });
  row.ask("BTC");
  assert.equal(row.state().asked, null);
  await settled(row);
  assert.equal(orders().length, 1);
});

test("exactly one order however often «Close» in the question is pressed: reduce-only, immediate-or-cancel, the whole position, the other side", async () => {
  account();
  const flow = strip();
  flow.ask("BTC");
  flow.act();
  flow.act();
  flow.act();
  await settled(flow);
  assert.equal(venue.sent.length, 1, "one action reached Hyperliquid");
  const [action] = venue.sent;
  assert.equal(action.type, "order");
  assert.equal(action.orders.length, 1);
  const [order] = action.orders;
  assert.equal(order.a, 0, "BTC");
  assert.equal(order.b, false, "a long closes by selling");
  assert.equal(order.s, "0.00123", "the whole position, every figure of it");
  assert.equal(order.r, true, "reduce-only: it can never open the other way");
  assert.deepEqual(order.t, { limit: { tif: "Ioc" } }, "at the market: what does not fill now is cancelled");
  assert.equal(flow.state().closed, "Closed 0.00123 BTC at 100000", "the close's own line, for a screen reader");
  assert.equal(venue.held.BTC, 0);
  // A short closes by buying, as reduce-only.
  account();
  const eth = strip();
  eth.ask("ETH");
  eth.act();
  await settled(eth);
  assert.equal(orders().length, 1);
  assert.deepEqual(
    (({ a, b, s, r }) => ({ a, b, s, r }))(orders()[0].orders[0]),
    { a: 1, b: true, s: "0.02", r: true },
  );
  // The strip's close and the row's at the same moment: the store sends one close of a market at a time.
  account();
  const one = strip();
  const two = strip();
  one.ask("BTC");
  two.ask("BTC");
  one.act();
  two.act();
  await Promise.all([settled(one), settled(two)]);
  assert.equal(orders().length, 1);
});

test("another market: the question closes the market it asked about, and one market's close never speaks on another's strip", async () => {
  account();
  // The question names its market: «Close» in it closes BTC, whatever the screen shows by then.
  const btc = strip();
  btc.ask("BTC");
  btc.act();
  await settled(btc);
  assert.equal(orders().length, 1);
  assert.equal(orders()[0].orders[0].a, 0);
  // Each market's strip is its own (`key`): ETH's comes with no question and no words of BTC's.
  account();
  venue.refuse = true;
  const before = strip();
  before.ask("BTC");
  before.act();
  await settled(before);
  assert.equal(before.state().failed, "The price moved. Try again.");
  const eth = strip();
  assert.deepEqual(eth.state(), { asked: null, going: 0, failed: null, closed: null });
  // A line of another market said while this close is out is never its words — its own line stands.
  account();
  venue.refuse = true;
  venue.afterOrder = () => useTrading.getState().tell("ETH: something else entirely.", false, "ETH");
  const flow = strip();
  flow.ask("BTC");
  flow.act();
  await settled(flow);
  assert.equal(useTrading.getState().note.coin, "ETH", "the page's last line is ETH's by now");
  assert.equal(flow.state().failed, "The price moved. Try again.", "BTC's strip says BTC's refusal");
  // …and a line left from before the close is never taken for its own.
  account();
  useTrading.getState().tell("An older refusal.", false, "BTC");
  const quiet = closeFlow({ asks: () => true, saidMs: 60, close: async () => null });
  quiet.ask("BTC");
  quiet.act();
  await settled(quiet);
  assert.equal(quiet.state().failed, null);
});

test("a refusal: one order, Hyperliquid's reason in the strip for a few seconds, then the position and Close as they were — and Close goes again", async () => {
  account();
  venue.refuse = true;
  const flow = strip();
  flow.ask("BTC");
  flow.act();
  const after = await settled(flow);
  assert.equal(orders().length, 1);
  assert.equal(after.failed, "The price moved. Try again.");
  assert.equal(after.closed, null);
  assert.equal(after.going, 0, "Close is back at once");
  assert.equal(venue.held.BTC, 0.00123, "the position stays");
  await pause(90);
  assert.equal(flow.state().failed, null, "the words go after a few seconds");
  venue.refuse = false;
  flow.ask("BTC");
  flow.act();
  await settled(flow);
  assert.equal(orders().length, 2);
  assert.equal(venue.held.BTC, 0);
  assert.ok(CLOSE_FAILED_MS >= 3_000 && CLOSE_FAILED_MS <= 10_000, "a few seconds on the page");
});

test("nothing silent: the account not read yet, a chase still stopping, a throw on the way — each is a line in the strip, and nothing is sent", async () => {
  // The account's profile not read yet: the store says so of the close's market.
  account({ profile: false });
  const early = strip();
  early.ask("BTC");
  early.act();
  assert.equal((await settled(early)).failed, "Nothing was sent. Try again.");
  assert.deepEqual(useTrading.getState().note, { text: "Nothing was sent. Try again.", ok: false, coin: "BTC" });
  assert.equal(venue.sent.length, 0);
  const stopMarket = useAlgos.getState().stopMarket;
  try {
    // A chase on the market that has not stopped yet holds the close back, and says why.
    account();
    useAlgos.setState({ stopMarket: async () => false });
    const chase = strip();
    chase.ask("BTC");
    chase.act();
    assert.equal((await settled(chase)).failed, "The chase there is still stopping: close once it has.");
    assert.equal(useTrading.getState().note.coin, "BTC");
    // Stopping the chase threw: the strip says nothing went — never an error nobody hears.
    account();
    useAlgos.setState({ stopMarket: async () => Promise.reject(new Error("the channel closed")) });
    const thrown = strip();
    thrown.ask("BTC");
    thrown.act();
    assert.equal((await settled(thrown)).failed, "Nothing was sent. Try again.");
    assert.equal(venue.sent.length, 0);
  } finally {
    useAlgos.setState({ stopMarket });
  }
});

test("the position gone: an open question goes with it, and a close of what Hyperliquid no longer holds signs nothing", async () => {
  // Gone while the question is open (its TP, the Guard, another device): the strip takes the question back (`offered`).
  account();
  const flow = strip();
  flow.ask("BTC");
  venue.held.BTC = 0;
  flow.back();
  flow.act();
  await pause(30);
  assert.equal(flow.state().going, 0);
  assert.equal(venue.sent.length, 0);
  // Gone on Hyperliquid before the page read it: the tools read the account first, and nothing is signed.
  account();
  venue.held.BTC = 0;
  const late = strip();
  late.ask("BTC");
  late.act();
  assert.equal((await settled(late)).failed, "No position to reduce.");
  assert.equal(venue.sent.length, 0);
});

test("the strip's end: Close while the RXN key here works; «Turn on trading» where a kept key ran out or was replaced; nothing before trading is turned on", () => {
  const now = Date.now();
  const key = { owner: OWNER, key: KEY, address: AGENT, validUntil: now + DAY };
  const approved = (validUntil, address = AGENT) => ({ agents: [{ name: "RXN", address, validUntil }] });
  assert.equal(stripEnd(key, approved(now + DAY), now), "close");
  assert.equal(stripEnd(key, approved(now - 1), now), "turnOn", "ran out");
  assert.equal(stripEnd(key, approved(now + 60_000), now), "turnOn", "its last two minutes: no close is signed with it");
  assert.equal(stripEnd(key, approved(now + DAY, "0x0000000000000000000000000000000000000abc"), now), "turnOn", "another browser's key took its place");
  assert.equal(stripEnd(key, { agents: [] }, now), "turnOn", "turned off on Hyperliquid");
  assert.equal(stripEnd(null, approved(now + DAY), now), null, "trading never turned on in this browser");
  assert.equal(stripEnd(key, null, now), null, "the account is still read");
});

test("Demo: the count is its account's, and its Close stops waiting the moment the paper account turns the close away", () => {
  const book = (size) => ({ position: size === null ? null : { size: String(size) } });
  assert.equal(practiceHeld({ books: {}, replay: null, replayState: null }), 0);
  assert.equal(practiceHeld({ books: { BTC: book(0.1), ETH: book(null), SOL: book(-2) }, replay: null, replayState: null }), 2, "a short counts as a long does");
  // A replay runs: its own account, whatever the live books hold.
  assert.equal(practiceHeld({ books: { BTC: book(0.1), SOL: book(-2) }, replay: { coin: "BTC" }, replayState: book(null) }), 0);
  assert.equal(practiceHeld({ books: {}, replay: { coin: "BTC" }, replayState: book(1) }), 1);
  // A replay asked for whose account is not drawn yet: the books, as Demo's own Positions tab counts.
  assert.equal(practiceHeld({ books: { BTC: book(0.1) }, replay: { coin: "BTC" }, replayState: null }), 1);
  // Turned away at its price after it went: one more rejection of the market than when the close was sent.
  const ledger = [
    { coin: "BTC", what: "market" },
    { coin: "ETH", what: "rejected" },
    { coin: "BTC", what: "rejected" },
  ];
  assert.equal(paperRejections(ledger, "BTC"), 1);
  assert.equal(paperRejections([...ledger, { coin: "ETH", what: "rejected" }], "BTC"), 1, "another market's does not stop BTC's wait");
  assert.equal(paperRejections([...ledger, { coin: "BTC", what: "rejected" }], "BTC"), 2);
  assert.equal(paperRejections([], "BTC"), 0);
  assert.ok(PAPER_CLOSE_MS >= 1_000 && PAPER_CLOSE_MS <= 5_000, "a moment, not a lock");
  assert.equal(PAPER_SAID_MS, CLOSE_FAILED_MS, "Demo's words stay as long as Live's");
});

test("what is open, for the positions' tab to open raised: positions, orders and running TWAPs — Live's and Demo's", () => {
  // Live: no position, but an order resting or a TWAP running — something to show: the tab opens raised.
  assert.equal(openCount({ positions: 0, orders: 2, twaps: 0 }), 2, "orders and no position");
  assert.equal(openCount({ positions: 0, orders: 0, twaps: 1 }), 1, "a running TWAP and nothing else");
  assert.equal(openCount({ positions: 1, orders: 3, twaps: 1 }), 5);
  assert.equal(openCount({ positions: 0, orders: 0, twaps: 0 }), 0, "nothing open: the one line under the chart");
  // Not read yet: nothing is told, and the panel opens as it did before a count stood.
  assert.equal(openCount({ positions: null, orders: null, twaps: null }), null, "the account not read");
  assert.equal(openCount({ positions: 0, orders: null, twaps: 0 }), null, "the orders not read, nothing else open: not known");
  assert.equal(openCount({ positions: 2, orders: null, twaps: null }), 2, "a position is enough to know, whatever the orders");
  assert.equal(openCount({ positions: 0, orders: 0, twaps: null }), 0, "TWAPs not read count as none: the panel is not raised for good on a missing read");

  // Demo: its paper orders as its Orders tab counts them, beside its positions.
  const book = (size, lines = 0) => ({ position: size === null ? null : { size: String(size) }, lines: Array.from({ length: lines }, (_, i) => ({ id: String(i) })) });
  assert.equal(practiceOpen({ books: {}, replay: null, replayState: null }), 0);
  assert.equal(practiceOpen({ books: { BTC: book(null, 1) }, replay: null, replayState: null }), 1, "a limit resting and no position");
  assert.equal(practiceOpen({ books: { BTC: book(0.1, 2), ETH: book(null, 1), SOL: book(null) }, replay: null, replayState: null }), 4);
  assert.equal(practiceHeld({ books: { BTC: book(null, 3) }, replay: null, replayState: null }), 0, "the tab's count beside its word stays the positions'");
  assert.equal(practiceOpen({ books: { BTC: book(null, 3) }, replay: { coin: "ETH" }, replayState: book(null) }), 0, "a replay: its own account alone");

  // The panel on top of it: the positions' tab opens raised where anything is open, at rest where nothing is.
  const raisedFor = (open, account = true) => sizeOf(openTab(PANEL_START, "positions", account && open !== 0), "positions");
  assert.equal(raisedFor(openCount({ positions: 0, orders: 1, twaps: 0 })), "full", "orders and no position: raised, the orders in sight");
  assert.equal(raisedFor(openCount({ positions: 0, orders: 0, twaps: 1 })), "full", "a TWAP and no position: raised");
  assert.equal(raisedFor(practiceOpen({ books: { BTC: book(null, 1) }, replay: null, replayState: null })), "full", "Demo's limit and no position: raised");
  assert.equal(raisedFor(openCount({ positions: 0, orders: 0, twaps: 0 })), "rest", "nothing open: under the chart");
  assert.equal(raisedFor(openCount({ positions: null, orders: null, twaps: null })), "full", "not read yet: as before a count stood");
  assert.equal(raisedFor(0, false), "rest", "no account at all");
});

test("the tab the positions open on: the orders where there are orders and no position, the TWAPs where only they run", () => {
  assert.equal(openFirst({ positions: 0, orders: 1, twaps: 0 }), "orders", "an order and no position: the order in sight");
  assert.equal(openFirst({ positions: 0, orders: 2, twaps: 1 }), "orders", "orders before TWAPs, as the tabs stand");
  assert.equal(openFirst({ positions: 0, orders: 0, twaps: 1 }), "twap", "a running TWAP alone");
  assert.equal(openFirst({ positions: 1, orders: 3, twaps: 1 }), "positions", "a position: the positions, as always");
  assert.equal(openFirst({ positions: 0, orders: 0, twaps: 0 }), "positions", "nothing open: the positions' own empty line");
  assert.equal(openFirst({ positions: null, orders: null, twaps: null }), "positions", "not read yet");
  assert.equal(openFirst({ positions: 0, orders: null, twaps: null }), "positions", "the orders not read");
  // Demo: its paper limit and no position — its Orders tab.
  const book = (size, lines = 0) => ({ position: size === null ? null : { size: String(size) }, lines: Array.from({ length: lines }, (_, i) => ({ id: String(i) })) });
  assert.equal(practiceFirst({ books: { BTC: book(null, 1) }, replay: null, replayState: null }), "orders");
  assert.equal(practiceFirst({ books: { BTC: book(null, 1), ETH: book(0.2) }, replay: null, replayState: null }), "positions", "a position on another market");
  assert.equal(practiceFirst({ books: {}, replay: null, replayState: null }), "positions");
  assert.equal(practiceFirst({ books: { BTC: book(null, 2) }, replay: { coin: "ETH" }, replayState: book(null) }), "positions", "a replay: its own account alone");
});

test("the strip and its question speak every live language — in the words the positions' own close and the ticket's step say", () => {
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].phone.position;
    const trade = DICTIONARIES[locale].trade;
    assert.equal(words.close, trade.positions.close, locale);
    assert.equal(words.closing, trade.positions.closing, locale);
    assert.equal(words.ask, trade.positions.closeAsk.all, locale);
    assert.equal(words.askNote, trade.positions.closeAsk.note, locale);
    assert.equal(words.back, trade.confirm.back, locale);
    assert.equal(words.closed, trade.outcome.closed, locale);
    assert.match(words.closeLabel, /\{coin\}/, locale);
    // The way back to trading is named as the product names that step: the ticket's button, or the start page's step.
    assert.ok([trade.panel.enable, DICTIONARIES[locale].landing.start.enable.title].includes(words.turnOn), `${locale}: ${words.turnOn}`);
  }
  assert.equal(en.phone.position.close, "Close");
  assert.equal(en.phone.position.closeLabel, "Close the {coin} position");
  assert.equal(en.phone.position.turnOn, "Turn on trading");
});

/** A rule of a style sheet, by its selector at the start of a line. */
const rule = (css, selector) => {
  const at = css.indexOf(`\n${selector} {`);
  assert.ok(at >= 0, `no rule ${selector}`);
  return css.slice(at, css.indexOf("\n}", at) + 2);
};

test("the strip's look the eyes check too: one line of 44 px, a thumb's Close in a quiet outline, never red beside Short", () => {
  const css = readFileSync(join(ROOT, "components/phone/phone.module.css"), "utf8");
  assert.match(rule(css, ".held"), /height: 44px;/);
  const close = rule(css, ".heldClose");
  assert.match(close, /flex: none;/, "Close never shrinks out of reach");
  assert.match(close, /min-width: 64px;/);
  assert.match(close, /height: 44px;/);
  for (const part of [close, rule(css, ".heldClose::before"), rule(css, ".heldClose[aria-disabled='true']"), rule(css, ".heldTurnOn")]) assert.doesNotMatch(part, /--short|--long|--action|#ff|rgba\(255,/, "neutral");
  assert.doesNotMatch(css, /\.heldClose:disabled/, "off is said, never `disabled`: the focus stays on it");
  assert.match(rule(css, ".heldFailed"), /-webkit-line-clamp: 2;/);
  assert.match(rule(css, ".heldTurnOn"), /white-space: normal;/, "a long language's words take two lines, not the size's room");
});
