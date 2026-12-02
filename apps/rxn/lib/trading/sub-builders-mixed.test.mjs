/**
 * Of one action that closes and opens, the closes go and the entries are held; a sale of what is held
 * is a way out. With sub-builders on and shares past the ceiling, the page's own trade tools over the page's own wrapper:
 * a grid's step `[sell r:true, buy r:false]` is cut in two — the sell alone is signed and sent, whole; the buy is never
 * sent, its leg refused in words — and the page's journal (`noteShares`) knows which leg was held, so the page says so in
 * its language. A «close» that reduces nothing beside a buy is no pass for the buy. A sale of an outcome's shares or of a
 * spot coin goes whole like any way out; a buy is held. A made-up Hyperliquid; every address is made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createTradeTools } from './tools/tools.ts';
import { gridOperation } from './algo/grid.ts';
import { legCloid } from '../../engine/intent.ts';
import { OUTCOME_ASSET_BASE } from '../../engine/sub-builders.ts';
import { OUTCOME_ASSET_BASE as HIP4_BASE, outcomeAsset } from '../predictions/hip4.ts';
import { noteWords, shareSource, splitIo } from './sub-builders.ts';
import { heldLegRefusal, heldLegWords, noteShares } from './shares-words.ts';

const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
const AUTHOR = `0x${'a1'.repeat(20)}`;
const CEILING = 5_000;
const MARK = 65_615;
const UBTC = { asset: 10_142, coin: '@142', base: 'UBTC', quote: 'USDC', szDecimals: 5 };

const meta = [{ universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }] }, [{ markPx: String(MARK), midPx: '65610', oraclePx: '65620', funding: '0', openInterest: '1', prevDayPx: '65000', dayNtlVlm: '1' }]];
const position = (szi) => ({ position: { coin: 'BTC', szi: String(szi), entryPx: '66000', positionValue: String(Math.abs(szi) * 66000), unrealizedPnl: '0', liquidationPx: null, marginUsed: '1', leverage: { type: 'cross', value: 5 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } });
const level = (px, sz = '50') => ({ px: String(px), sz, n: 1 });

/* Signatures as a key gives them: never the same twice, whichever test signs (the signer finds what it signed by them). */
let signatures = 0;

/**
 * Hyperliquid that rests a post-only, fills what takes, refuses a reduce-only with nothing to reduce, and keeps every
 * action it was sent and every one the key signed.
 */
function venue({ held = 0.002 } = {}) {
  const sent = [];
  const signed = [];
  let oid = 7_000;
  let positions = held ? [position(held)] : [];
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      signed.push(action);
      signatures += 1;
      return { nonce: signatures, signature: { r: `0x${signatures.toString(16)}`, s: '0x2', v: 27 }, expiresAfter };
    },
    async post(body) {
      const a = body.action;
      sent.push(a);
      if (a.type !== 'order') return { status: 'ok', response: { type: 'default' } };
      const statuses = a.orders.map((o) => {
        if (o.r && positions.length === 0) return { error: 'Reduce only order would increase position.' };
        if (o.t.trigger) return 'waitingForTrigger';
        if (o.t.limit?.tif === 'Ioc') return { filled: { oid: ++oid, totalSz: o.s, avgPx: o.a >= 10_000 ? o.p : String(MARK), cloid: o.c } };
        return { resting: { oid: ++oid, cloid: o.c } };
      });
      return { status: 'ok', response: { type: 'order', data: { statuses } } };
    },
    async info(body) {
      switch (body.type) {
        case 'metaAndAssetCtxs':
          return meta;
        case 'clearinghouseState':
          return { marginSummary: { accountValue: '1000' }, crossMarginSummary: { accountValue: '1000' }, crossMaintenanceMarginUsed: '0', withdrawable: '1000', assetPositions: positions, time: 1_763_100_000_000 };
        case 'spotClearinghouseState':
          return { balances: [{ coin: 'USDC', token: 0, total: '400.0', hold: '0.0', entryNtl: '0.0' }, { coin: 'UBTC', token: 1, total: '0.5', hold: '0.0', entryNtl: '0.0' }, { coin: '+14731', total: '60.0', hold: '0.0', entryNtl: '24.9' }] };
        case 'frontendOpenOrders':
          return [];
        case 'l2Book':
          if (body.coin === '#14731') return { coin: body.coin, time: 1, levels: [[level('0.41503', '286.0')], [level('0.41505', '147.0'), level('0.42', '500.0')]] };
          if (body.coin === '@142') return { coin: body.coin, time: 1, levels: [[1, 2, 3].map((n) => level(100_000 - n, '1')), [1, 2, 3].map((n) => level(100_000 + n, '1'))] };
          return { coin: 'BTC', time: 1, levels: [[level('65600', '5')], [level('65620', '5')]] };
        case 'userAbstraction':
          return 'default';
        case 'orderStatus':
          return { status: 'unknownOid' };
        default:
          return null;
      }
    },
    now: () => 1_763_100_000_000,
    async sleep() {},
  };
  return { io, sent, signed, flatten: () => (positions = []) };
}

/** The page's tools over the page's own wrapper, its journal the page's own (`noteShares`) — and every note kept here too. */
function page(state) {
  const v = venue(state);
  const notes = [];
  const io = splitIo(v.io, {
    ceiling: CEILING,
    note: (note) => {
      notes.push(note);
      noteShares(note);
    },
  });
  return { ...v, notes, t: createTradeTools({ io, builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: 0.00045, maker: 0.00015 }), outcomes: true, spot: true }) };
}

const pastCeiling = () => shareSource('author', () => ({ address: AUTHOR, units: CEILING + 1, user: true }));
const HELD_WORDS = 'Not signed: shares of RXN’s builder fee for the author total 5.001%, over this deployment’s 5% ceiling. Sent without them, the author would lose the share unseen.';
const orders = (sent) => sent.filter((a) => a.type === 'order');

test('a grid step past the ceiling, [sell r:true, buy r:false]: the sell goes alone and whole, the buy is held — said at its leg and in the journal', async () => {
  const off = pastCeiling();
  try {
    const { t, sent, signed, notes } = page();
    const operation = gridOperation('c0ffee');
    const out = await t.placeGridOrders({ coin: 'BTC', orders: [{ side: 'sell', price: 66_900, size: 0.001, reduceOnly: true }, { side: 'buy', price: 64_300, size: 0.001, reduceOnly: false }] }, operation);
    /* What went: one action, the sell alone — no sub-builder, the whole fee the builder's. */
    const [step, ...more] = orders(sent);
    assert.equal(more.length, 0, 'one action went');
    assert.deepEqual(step.orders.map((o) => [o.b, o.r, o.c]), [[false, true, legCloid(operation, 0)]], 'the sell alone, under its own id');
    assert.equal('s' in step.builder, false);
    assert.ok(step.builder.f > 0, 'RXN’s fee rides on it, all of it the builder’s');
    assert.equal(orders(signed).some((a) => a.orders.some((o) => o.r === false)), false, 'the key never saw the buy');
    /* What the caller reads: the whole step, leg by leg — the sell rests, the buy is refused in words. */
    assert.equal(out.state, 'confirmed', JSON.stringify(out));
    assert.equal(out.legs.length, 2);
    assert.equal(out.legs[0].kind, 'resting');
    assert.deepEqual(out.legs[1], { kind: 'error', detail: HELD_WORDS });
    /* The journal: the release, and the entry it held — by its leg and its id. */
    assert.equal(notes.length, 1);
    const [note] = notes;
    assert.equal(note.refused.code, 'EXIT');
    assert.equal(note.refused.words, 'Sent apart: a way out never waits on shares. 1 order that closes went whole, without them; 1 order that opens was held: shares of RXN’s builder fee for the author total 5.001%, over this deployment’s 5% ceiling.');
    assert.equal(noteWords(note), note.refused.words, 'an agent and the keeper read the same words');
    assert.deepEqual(note.held.legs, [1]);
    assert.deepEqual(note.held.cloids, [legCloid(operation, 1)]);
    assert.equal(note.held.total, 2);
    assert.equal(note.held.refusal.words, HELD_WORDS);
    /* The page says it in its language, by the leg's id. */
    assert.equal(heldLegRefusal(legCloid(operation, 0)), null, 'the sell was not held');
    assert.equal(heldLegWords([legCloid(operation, 0)]), null);
    assert.equal(heldLegWords([legCloid(operation, 0), legCloid(operation, 1)]), 'The orders that close went, without the shares; the orders that open were held. Not sent: shares of RXN’s fee for the author come to 5.001%, over the 5% ceiling set for this site. Sent without them, the shares would be lost unseen. Closing a position and selling what you hold still work.');
  } finally {
    off();
  }
});

test('the ceiling cannot be got round with a «close» that reduces nothing: with no position, the reduce-only goes alone and is refused — the buy beside it never goes', async () => {
  const off = pastCeiling();
  try {
    const { t, sent, signed } = page({ held: 0 });
    const operation = gridOperation('bada55');
    const out = await t.placeGridOrders({ coin: 'BTC', orders: [{ side: 'sell', price: 66_900, size: 0.001, reduceOnly: true }, { side: 'buy', price: 64_300, size: 0.001, reduceOnly: false }] }, operation);
    const went = orders(sent).flatMap((a) => a.orders);
    assert.deepEqual(went.map((o) => o.r), [true], 'only the reduce-only reached Hyperliquid');
    assert.equal(orders(signed).flatMap((a) => a.orders).some((o) => o.b === true), false, 'the buy was never signed, with or without the share');
    assert.equal(out.state, 'rejected', 'nothing of it stands');
    assert.deepEqual(out.legs.map((leg) => leg.detail), ['Reduce only order would increase position.', HELD_WORDS]);
  } finally {
    off();
  }
});

test('under the ceiling a step that closes and opens is not cut: one action, both orders, the share on it', async () => {
  const off = shareSource('author', () => ({ address: AUTHOR, units: CEILING, user: true }));
  try {
    const { t, sent, notes } = page();
    const out = await t.placeGridOrders({ coin: 'BTC', orders: [{ side: 'sell', price: 66_900, size: 0.001, reduceOnly: true }, { side: 'buy', price: 64_300, size: 0.001, reduceOnly: false }] }, gridOperation('feed01'));
    assert.equal(out.state, 'confirmed');
    const [step] = orders(sent);
    assert.deepEqual(step.orders.map((o) => o.r), [true, false]);
    assert.deepEqual(step.builder.s, [{ b: AUTHOR, s: CEILING }]);
    assert.deepEqual(notes.map((n) => n.split), [true]);
  } finally {
    off();
  }
});

test('the outcome side id is the same number in the engine and in HIP-4’s reading', () => {
  assert.equal(OUTCOME_ASSET_BASE, HIP4_BASE);
  assert.ok(outcomeAsset(1473, 1) >= OUTCOME_ASSET_BASE);
});

test('a sale of outcome shares held, past the ceiling: a way out — it goes whole, said so; a buy carries no fee to share and goes as it always has', async () => {
  const off = pastCeiling();
  try {
    const { t, sent, notes } = page();
    const sold = await t.placeOutcome({ outcome: 1473, side: 1, action: 'sell', type: 'limit', price: 0.41504, amount: { shares: 30 } }, { quote: 'USDC', feeScale: 1 });
    assert.equal(sold.ok, true, JSON.stringify(sold));
    const [sale] = orders(sent);
    assert.deepEqual([sale.orders[0].a, sale.orders[0].b, sale.orders[0].r], [outcomeAsset(1473, 1), false, false], 'a sale, never reduce-only: outcomes have none');
    assert.ok(sale.builder.f > 0);
    assert.equal('s' in sale.builder, false, 'whole: no sub-builder');
    assert.deepEqual(notes.map((n) => n.refused?.code), ['EXIT']);

    /* Hyperliquid pays builders on outcome sales only: a buy carries RXN's builder at 0 — no fee, so none to share. */
    const bought = await t.placeOutcome({ outcome: 1473, side: 1, action: 'buy', type: 'market', amount: { usd: 25 } }, { quote: 'USDC', feeScale: 1 });
    assert.equal(bought.ok, true, JSON.stringify(bought));
    const buy = orders(sent)[1];
    assert.equal(buy.orders[0].b, true);
    assert.equal(buy.builder === undefined || buy.builder.f === 0, true, 'an outcome buy: no fee of the builder’s, so none to share and nothing held');
    assert.equal('s' in (buy.builder ?? {}), false);
    assert.equal(notes.length, 1, 'nothing asked of a buy that shares nothing');
  } finally {
    off();
  }
});

test('a spot sale past the ceiling: a way out — it goes whole; a spot buy carries no fee to share and goes as it always has', async () => {
  const off = pastCeiling();
  try {
    const { t, sent, notes } = page();
    const live = { pair: UBTC, mid: 100_000 };
    const sold = await t.placeSpot({ side: 'sell', type: 'market', amount: { coins: 0.001 } }, live);
    assert.equal(sold.ok, true, JSON.stringify(sold));
    const [sale] = orders(sent);
    assert.deepEqual([sale.orders[0].a, sale.orders[0].b], [UBTC.asset, false]);
    assert.ok(sale.builder.f > 0, 'RXN’s fee rides on a spot sale');
    assert.equal('s' in sale.builder, false, 'whole: no sub-builder');
    assert.deepEqual(notes.map((n) => n.refused?.code), ['EXIT']);

    const bought = await t.placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, live);
    assert.equal(bought.ok, true, JSON.stringify(bought));
    const buy = orders(sent)[1];
    assert.equal(buy.orders[0].b, true);
    assert.equal(buy.builder === undefined || buy.builder.f === 0, true, 'a spot buy: no fee of the builder’s, so none to share and nothing held');
    assert.equal(notes.length, 1, 'nothing asked of a buy that shares nothing');
  } finally {
    off();
  }
});

test('the split’s words in every language of the site: whole, every value in, never an English leftover', async () => {
  const { heldWords } = await import('./shares-words.ts');
  const { shareSumHold } = await import('../../engine/sub-builders.ts');
  const { messagesOf } = await import('../../i18n/messages/index.ts');
  const { LOCALES } = await import('../../i18n/config.ts');
  const { translator } = await import('../../i18n/t.ts');
  const held = shareSumHold(CEILING + 1, CEILING, ['author']);
  const cloid = `0x${'d4'.repeat(16)}`;
  noteShares({ split: false, refused: { code: 'EXIT', words: 'x' }, answer: null, held: { refusal: held, legs: [1], cloids: [cloid.toUpperCase().replace('0X', '0x')], total: 2 } });
  assert.equal(heldLegRefusal(cloid), held, 'ids are read in lower case');
  assert.equal(LOCALES.length, 12);
  for (const locale of LOCALES) {
    const t = translator(locale, messagesOf(locale), 'subBuilders');
    const words = heldLegWords([cloid], t);
    assert.ok(words && words.includes(heldWords(held, t)), `${locale}: ${words}`);
    assert.doesNotMatch(words, /[{}]|subBuilders\./, `${locale}: every value in: ${words}`);
    if (locale !== 'en') assert.doesNotMatch(words, /orders that close|were held|Closing/, `${locale}: no English: ${words}`);
  }
});

/* ------------------------------------------- the signer's own edges: a signature it cannot find again, an odd answer */

const { UNKEPT_WORDS } = await import('./sub-builders.ts');
const { shareSumHold, unreadWords } = await import('../../engine/sub-builders.ts');

/** A grid's step, as the signer is given it: a sell to close beside a buy, each with its id. */
const stepAction = () => ({
  type: 'order',
  orders: [
    { a: 0, b: false, p: '66000', s: '0.001', r: true, t: { limit: { tif: 'Alo' } }, c: `0x${'0'.repeat(31)}1` },
    { a: 0, b: true, p: '65000', s: '0.001', r: false, t: { limit: { tif: 'Alo' } }, c: `0x${'0'.repeat(31)}2` },
  ],
  grouping: 'na',
  builder: { b: BUILDER, f: 50 },
});
/** A key that signs as told, and a Hyperliquid that answers what the test says. */
const bareIo = (signature, answer = null) => {
  const posted = [];
  return {
    posted,
    io: { user: USER, sign: async () => ({ nonce: 1, signature }), post: async (body) => (posted.push(body.action), answer ?? { status: 'ok', response: { type: 'order', data: { statuses: body.action.orders.map(() => ({ resting: { oid: 9 } })) } } }), now: () => 1, sleep: async () => {} },
  };
};
const heldShares = () => {
  const held = shareSumHold(CEILING + 1, CEILING, ['author']);
  return { list: [{ b: AUTHOR, s: CEILING + 1 }], paid: [], skipped: [], refused: held, builderUnits: 0, held };
};

test('a key that signs without r and s: the signer throws, in words — never lets the caller’s copy go under a signature it cannot find again', async () => {
  for (const signature of [{}, { r: '0x1' }, { s: '0x2', v: 27 }, null, '0xdead']) {
    /* Past the ceiling: the ways out alone are what the key signed. */
    const cut = bareIo(signature);
    await assert.rejects(splitIo(cut.io, { ceiling: CEILING, shares: heldShares }).sign(stepAction(), null), { message: UNKEPT_WORDS }, JSON.stringify(signature));
    /* Under the ceiling: the order with its list is what the key signed. */
    const listed = bareIo(signature);
    const under = () => ({ list: [{ b: AUTHOR, s: CEILING }], paid: [], skipped: [], refused: null, builderUnits: 100_000 - CEILING, held: null });
    await assert.rejects(splitIo(listed.io, { ceiling: CEILING, shares: under }).sign(stepAction(), null), { message: UNKEPT_WORDS }, JSON.stringify(signature));
    assert.deepEqual([cut.posted, listed.posted], [[], []], 'nothing went');
  }
  /* An order with nobody to share with is the plain signer's, whatever its signature: nothing is kept for it. */
  const plain = bareIo({});
  const nobody = () => ({ list: [], paid: [], skipped: [], refused: null, builderUnits: 100_000, held: null });
  assert.deepEqual((await splitIo(plain.io, { ceiling: CEILING, shares: nobody }).sign(stepAction(), null)).signature, {});
});

test('an answer to the ways out with a status count other than the orders sent: nothing read at another order’s place — the sell is still to be known, the buy held', async () => {
  const two = { status: 'ok', response: { type: 'order', data: { statuses: [{ resting: { oid: 9 } }, { resting: { oid: 10 } }] } } };
  const v = bareIo({ r: '0x1', s: '0x2', v: 27 }, two);
  const split = splitIo(v.io, { ceiling: CEILING, shares: heldShares });
  const action = stepAction();
  const signed = await split.sign(action, null);
  const answer = await split.post({ action, nonce: signed.nonce, signature: signed.signature, vaultAddress: null });
  assert.equal(v.posted[0].orders.length, 1, 'the sell alone went');
  assert.deepEqual(answer.response.data.statuses, [{ waitingForFill: { unread: unreadWords(2, 1) } }, { error: HELD_WORDS }]);
});
