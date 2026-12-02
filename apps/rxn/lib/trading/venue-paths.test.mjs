/**
 * Hyperliquid's own rules on every path an order takes from the terminal (`RXN_VENUE_RULES`): the Pro ticket
 * and the phone's, Simple, a price picked on the book, the chart and the Scalp desk's keys, closing and turning a
 * position, a scale, a trailing stop, a move, the grid — each driven through the request its own page builds and the
 * trade tools underneath (`createTradeTools`), on a made-up Hyperliquid with a dex that keeps a list («ignp», testnet).
 * With the flag the rule acts: a way out on a dex closed to the account goes reduce-only, an order that only opens there
 * is refused before it is signed. Without it, every action and its signature are byte for byte what they were.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { signL1Action } from '../../engine/signing.ts';
import { rulesInfo, STAR } from '../../engine/fixtures/venue-rules-kit.mjs';
import { sentLegs } from '../../engine/venue-order.ts';
import { createTradeTools } from './tools/tools.ts';
import { requestOf, scaleRequestOf, trailingRequestOf } from './form.ts';
import { simpleForm } from './simple.ts';
import { actionOf } from './chart-layer.ts';
import { leftOutWords, withRulesWords } from './words.ts';
import { DICTIONARIES, en } from '../../i18n/messages/index.ts';
import { translator } from '../../i18n/t.ts';
import { LIVE_LOCALES } from '../../i18n/config.ts';

const USER = '0x00000000000000000000000000000000000000aa';
const KEY = '0x0123456789012345678901234567890123456789012345678901234567890123';
const COIN = 'ignp:BTC';
const MID = 100_000;

/** A made-up Hyperliquid: the rules' reads from the kit, a book, and every action signed with a real key and kept. */
function venue({ star = STAR.removed, held = 0 } = {}) {
  const sent = [];
  const rules = rulesInfo({ star, held: { [COIN]: held }, other: (body) => other(body) });
  const other = (body) => {
    switch (body.type) {
      case 'l2Book': {
        const level = (px) => ({ px: String(px), sz: '5', n: 3 });
        return { coin: body.coin, time: 1, levels: [Array.from({ length: 20 }, (_, i) => level(MID - (i + 1))), Array.from({ length: 20 }, (_, i) => level(MID + (i + 1)))] };
      }
      case 'frontendOpenOrders':
        return [];
      case 'userAbstraction':
        return 'default';
      case 'twapHistory':
        return [];
      case 'orderStatus':
        return { status: 'unknownOid' };
      default:
        return null;
    }
  };
  let nonce = 1_800_000_000_000;
  let clock = 1_800_000_000_000;
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      nonce += 1;
      const signature = await signL1Action(KEY, action, nonce, 'Testnet', expiresAfter);
      sent.push(JSON.stringify({ action, signature, nonce }));
      return { nonce, signature };
    },
    async post(body) {
      const a = body.action;
      if (a.type === 'trailingStop') return { status: 'ok', response: { type: 'trailingStop', data: { oid: 8 } } };
      if (a.type === 'order') return { status: 'ok', response: { type: 'order', data: { statuses: a.orders.map((o) => ('trigger' in o.t ? 'waitingForTrigger' : o.t.limit.tif === 'Ioc' ? { filled: { oid: 7, totalSz: o.s, avgPx: String(MID), cloid: o.c } } : { resting: { oid: 7, cloid: o.c } })) } } };
      return { status: 'ok', response: { type: 'default' } };
    },
    info: rules.info,
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  return { io, sent, asked: rules.asked };
}

const toolsOn = (v, venueRules) => createTradeTools({ io: v.io, dexes: () => ['ignp'], builder: () => ({ address: '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2', approvedTenths: 50 }), rates: () => ({ taker: 0.00045, maker: 0.00015 }), ...(venueRules ? { venueRules } : {}) });

/** The ticket's form as a person leaves it: a market order of 0.5 coins at 3×, isolated. */
const FORM = { ...simpleForm('0.5'), kind: 'market', unit: 'coins', amount: '0.5', leverage: '3', margin: 'isolated', tif: 'Gtc', price: '', tp: '', sl: '' };

/** The chart's draft as the chart hands it (`actionOf`): a sell of 0.5 on ignp:BTC — a limit drawn, or at the market from a key. */
function chart(t, kind) {
  const draft = { instrument: COIN, action: 'perp_order', kind, params: { side: 'sell', price: MID + 5 }, size: { units: '5', decimals: 1 }, legs: [] };
  const action = actionOf(draft, { coin: COIN, orders: [], position: { coin: COIN, size: 0.5 }, leverage: 3, margin: 'isolated', form: FORM, px: String });
  assert.equal(action.kind, 'place', JSON.stringify(action));
  return t.placeOrder(action.request);
}

/** The operation ids are random: seeded here, so two runs of a path sign the very same bytes. */
function seeded() {
  let n = 0;
  const own = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
  Object.defineProperty(globalThis.crypto, 'getRandomValues', { configurable: true, writable: true, value: (bytes) => (bytes.forEach((_, i) => (bytes[i] = (n * 31 + i * 7 + 1) & 0xff)), (n += 1), bytes) });
  return () => Object.defineProperty(globalThis.crypto, 'getRandomValues', { configurable: true, writable: true, value: own });
}

/** Each path an order takes from the page — its own request builder, then the tool it calls. */
const PATHS = {
  'ticket (Pro, phone)': (t) => t.placeOrder(requestOf(FORM, COIN, 'short', 3, 'isolated')),
  'ticket Simple': (t) => t.placeOrder(requestOf({ ...simpleForm('0.5'), unit: 'coins', amount: '0.5', leverage: '3', margin: 'isolated' }, COIN, 'short', 3, 'isolated')),
  'book click': (t) => t.placeOrder(requestOf({ ...FORM, kind: 'limit', price: String(MID + 5) }, COIN, 'short', 3, 'isolated')),
  'chart (a limit drawn)': (t) => chart(t, 'limit'),
  'Scalp desk keys (at the market)': (t) => chart(t, 'market'),
  'close button, chart close, hotkey close': (t) => t.closePosition({ coin: COIN, share: 1 }),
  'flip (positions, hotkey)': (t) => t.flipPosition({ coin: COIN }),
  'scale': (t) => t.placeScale(scaleRequestOf({ ...FORM, kind: 'scale', amount: '0.4', scaleFrom: String(MID + 10), scaleTo: String(MID + 50), scaleCount: 2, scaleShape: 'even' }, COIN, 'short', 3, 'isolated')),
  'trailing stop': (t) => t.placeTrailing(trailingRequestOf({ ...FORM, kind: 'trailing', trailPct: '1', trailFrom: '' }, COIN)),
  'TWAP': (t) => t.placeTwap({ coin: COIN, side: 'short', size: { coins: 0.5 }, minutes: 5 }),
  'grid': (t) => t.placeGridOrders({ coin: COIN, orders: [{ side: 'sell', price: MID + 10, size: 0.25, reduceOnly: false }, { side: 'sell', price: MID + 20, size: 0.25, reduceOnly: false }] }, '0x72786e67726964000000000000000a00'),
};

test('every path, flag off and on where the rules touch nothing (approved): the same actions, the same signatures', async () => {
  for (const [path, run] of Object.entries(PATHS)) {
    const off = venue({ star: STAR.approved, held: 0.5 });
    const on = venue({ star: STAR.approved, held: 0.5 });
    let back = seeded();
    await run(toolsOn(off, false));
    back();
    back = seeded();
    await run(toolsOn(on, true));
    back();
    assert.ok(off.sent.length > 0, `${path}: something was signed`);
    assert.deepEqual(on.sent, off.sent, path);
  }
});

test('every path on a dex whose approval was removed, a long of 0.5 held: without the flag as before; with it, what goes against the long goes reduce-only — said', async () => {
  const words = (o) => withRulesWords(o, 'Done.', translator('en', DICTIONARIES.en, 'venueRules', en));
  const said = [];
  for (const [path, run] of Object.entries(PATHS)) {
    const off = venue({ held: 0.5 });
    const plain = await run(toolsOn(off, false));
    const on = venue({ held: 0.5 });
    const ruled = await run(toolsOn(on, true));
    const orders = (v) => v.sent.map((s) => JSON.parse(s).action).filter((a) => a.type === 'order' || a.type === 'trailingStop' || a.type === 'twapOrder').flatMap((a) => a.orders ?? (a.twap ? [a.twap] : [a]));
    const sellsOff = orders(off).filter((o) => o.b === false || o.isBuy === false);
    const sellsOn = orders(on).filter((o) => o.b === false || o.isBuy === false);
    assert.ok(sellsOn.length > 0, `${path}: an order went`);
    assert.ok(sellsOn.every((o) => (o.r ?? o.reduceOnly) === true), `${path}: reduce-only on the wire ${JSON.stringify(sellsOn)}`);
    assert.equal(ruled.state === 'refused', false, path);
    if (sellsOff.some((o) => (o.r ?? o.reduceOnly) === false)) {
      assert.ok(ruled.rules?.some((n) => n.send === 'reduceOnly'), `${path}: the rules said what they did`);
      assert.match(words(ruled), /^Done\. Goes as reduce-only/, path);
    }
    assert.equal(plain.rules, undefined, `${path}: without the flag nothing is said`);
    if (sellsOff.some((o) => (o.r ?? o.reduceOnly) === false)) said.push(path);
  }
  /* Every path whose order went without the flag: each sent reduce-only with it, and said so. */
  assert.deepEqual(said, ['ticket (Pro, phone)', 'ticket Simple', 'book click', 'chart (a limit drawn)', 'Scalp desk keys (at the market)', 'flip (positions, hotkey)', 'scale', 'TWAP', 'grid']);
});

test('an order that only opens on that dex — the long added to, or nothing held: refused before it is signed, the rule in every language', async () => {
  for (const held of [0, 0.5]) {
    const v = venue({ held });
    const out = await toolsOn(v, true).placeOrder(requestOf(FORM, COIN, 'long', 3, 'isolated'));
    assert.deepEqual([out.state, out.problems, out.detail], ['refused', ['VENUE_RULE'], 'NOT_PERMITTED'], `held ${held}`);
    assert.equal(v.sent.filter((s) => JSON.parse(s).action.type === 'order').length, 0, 'no order signed');
    for (const locale of LIVE_LOCALES) {
      const line = withRulesWords(out, 'ignored', translator(locale, DICTIONARIES[locale], 'venueRules', en));
      assert.ok(line.includes('ignp') && !/[{}]/.test(line) && line !== 'ignored', `${locale}: ${line}`);
    }
  }
});

/* ---------------------------------------------- a way out first, the reads short */

test('a TWAP on its own side of a dex closed to the account is refused before it is signed; without the flag it goes as before', async () => {
  for (const held of [0, 0.5]) {
    const v = venue({ held });
    const out = await toolsOn(v, true).placeTwap({ coin: COIN, side: 'long', size: { coins: 0.5 }, minutes: 5 });
    assert.deepEqual([out.state, out.problems, out.rules?.[0]?.refusal?.code], ['refused', ['VENUE_RULE'], 'NOT_PERMITTED'], `held ${held}`);
    assert.equal(v.sent.length, 0, 'nothing signed');
    const plain = venue({ held });
    await toolsOn(plain, false).placeTwap({ coin: COIN, side: 'long', size: { coins: 0.5 }, minutes: 5 });
    assert.equal(JSON.parse(plain.sent[0]).action.type, 'twapOrder', 'without the flag Hyperliquid is the one to answer');
  }
});

test('a grid action of several sells against the long the action began with goes whole, reduce-only — never refused with its closing part', async () => {
  const v = venue({ held: 0.5 });
  const sells = [0, 1, 2].map((i) => ({ side: 'sell', price: MID + 10 * (i + 1), size: 0.25, reduceOnly: false }));
  const out = await toolsOn(v, true).placeGridOrders({ coin: COIN, orders: sells }, '0x72786e67726964000000000000000b00');
  assert.notEqual(out.state, 'refused', JSON.stringify(out));
  const sent = JSON.parse(v.sent.at(-1)).action.orders;
  assert.deepEqual(sent.map((o) => o.r), [true, true, true]);
});

test('a way out reads nothing of the rules: a close, TP and SL, Panic go without a standing or a position read for them', async () => {
  for (const run of [(t) => t.closePosition({ coin: COIN }), (t) => t.setPositionTpsl({ coin: COIN, sl: MID * 0.9 }), (t) => t.panic()]) {
    const v = venue({ held: 0.5 });
    await run(toolsOn(v, true));
    assert.equal(v.asked.filter((b) => b.type === 'userStarState').length, 0, JSON.stringify(v.asked.map((b) => b.type)));
    assert.ok(v.sent.length > 0);
  }
});

test('said before it goes: the quote carries what the rules will do — reduce-only or refused; without the flag, nothing', async () => {
  const short = requestOf(FORM, COIN, 'short', 3, 'isolated');
  const long = requestOf(FORM, COIN, 'long', 3, 'isolated');
  const on = toolsOn(venue({ held: 0.5 }), true);
  const goes = await on.quote(short);
  assert.deepEqual(goes.rules?.map((n) => n.send), ['reduceOnly']);
  const stops = await on.quote(long);
  assert.deepEqual([stops.problems.includes('VENUE_RULE'), stops.rules?.[0]?.send], [true, 'refuse']);
  const notes = await on.venueNotes((await on.quote(short)).quote.orders, 'na');
  assert.equal(notes.ok, true);
  const off = await toolsOn(venue({ held: 0.5 }), false).quote(short);
  assert.equal('rules' in off, false);
  assert.equal(await toolsOn(venue({ held: 0.5 }), false).venueNotes(goes.quote.orders, 'na'), null);
});

test("the grid's batch through the tools, a buy that opens beside a sell that closes: with the flag only the sell is signed and rests, the buy is said in one sentence in every language; without it both go", async () => {
  const OP = '0x72786e67726964000000000000000b00';
  const batch = { coin: COIN, orders: [{ side: 'sell', price: MID + 10, size: 0.25, reduceOnly: true }, { side: 'buy', price: MID - 10, size: 0.25, reduceOnly: false }] };
  const on = venue({ held: 0.5 });
  const out = await toolsOn(on, true).placeGridOrders(batch, OP);
  const orders = on.sent.map((s) => JSON.parse(s).action).filter((a) => a.type === 'order');
  assert.equal(orders.length, 1, 'one action');
  assert.deepEqual(orders[0].orders.map((o) => [o.b, o.r, o.c]), [[false, true, OP]], 'the sell alone, under leg 0 — its own');
  assert.deepEqual([out.state, out.legs.length, out.rules.map((n) => [n.send, n.leg, n.refusal.code])], ['confirmed', 1, [['refuse', 1, 'NOT_PERMITTED']]]);
  for (const locale of LIVE_LOCALES) {
    const t = translator(locale, DICTIONARIES[locale], 'venueRules', en);
    const line = withRulesWords(out, 'Done.', t);
    const told = leftOutWords(out, t);
    assert.ok(told && line === `Done. ${told}`, `${locale}: ${line}`);
    assert.ok(told.includes('BTC') && told.includes('ignp') && !told.includes('ignp:') && !/[{}]/.test(told), `${locale}: ${told}`);
  }
  /* Without the flag: both orders, as asked. */
  const off = venue({ held: 0.5 });
  const plain = await toolsOn(off, false).placeGridOrders(batch, OP);
  assert.deepEqual(off.sent.map((s) => JSON.parse(s).action).filter((a) => a.type === 'order')[0].orders.map((o) => [o.b, o.r]), [[false, true], [true, false]]);
  assert.equal('rules' in plain, false);
});

test("the grid hears what the rules did once its action is signed and before it goes (`signing`) — the legs it went with; without the flag, nothing changed — and the action is the same with an ear or without", async () => {
  const OP = '0x72786e67726964000000000000000c00';
  /* The buy first, the sell after it: the buy left out moves the sell to leg 0. */
  const batch = { coin: COIN, orders: [{ side: 'buy', price: MID - 10, size: 0.25, reduceOnly: false }, { side: 'sell', price: MID + 10, size: 0.25, reduceOnly: true }] };
  const on = venue({ held: 0.5 });
  let posted = 0;
  const post = on.io.post;
  on.io.post = async (body) => ((posted += body.action.type === 'order' ? 1 : 0), post(body));
  const heard = [];
  await toolsOn(on, true).placeGridOrders(batch, OP, (rules) => heard.push({ legs: sentLegs(2, rules), signed: on.sent.filter((s) => JSON.parse(s).action.type === 'order').length, posted }));
  assert.deepEqual(heard, [{ legs: [1], signed: 1, posted: 0 }], 'once, signed and before it went: leg 0 is the order asked at 1');
  assert.equal(posted, 1);
  const sentOn = on.sent.map((s) => JSON.parse(s).action).filter((a) => a.type === 'order');
  assert.deepEqual(sentOn[0].orders.map((o) => [o.b, o.r, o.c]), [[false, true, OP]]);
  /* Without the flag: told nothing changed — every leg as asked — and the very bytes of a run without an ear. */
  const off = venue({ held: 0.5 });
  const quiet = venue({ held: 0.5 });
  const told = [];
  await toolsOn(off, false).placeGridOrders(batch, OP, (rules) => told.push(sentLegs(2, rules)));
  await toolsOn(quiet, false).placeGridOrders(batch, OP);
  assert.deepEqual(told, [[0, 1]]);
  assert.deepEqual(off.sent, quiet.sent, 'signed and sent byte for byte the same');
});
