/**
 * A way out never waits on shares. With sub-builders on and shares past the ceiling, the page's own trade tools
 * still close: the row's Close, TP and SL on a position and a reduce-only limit go whole, and a grid's step that closes
 * beside what it opens sends its closes alone, whole — no sub-builder, the whole fee the builder's — and the journal is
 * told why (`EXIT`); only an order that opens is held, in words the page can say again in its language. A made-up Hyperliquid; every address is made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createTradeTools } from './tools/tools.ts';
import { gridOperation } from './algo/grid.ts';
import { heldRefusalOf, shareSource, splitIo, SHARES_HELD } from './sub-builders.ts';

const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
const AUTHOR = `0x${'a1'.repeat(20)}`;
/** The deployment's ceiling: 5 % of the builder fee (500 bps would be «500» in `RXN_SUB_BUILDER_CEILING`). */
const CEILING = 5_000;
const MARK = 65_615;

const meta = [{ universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }] }, [{ markPx: String(MARK), midPx: '65610', oraclePx: '65620', funding: '0', openInterest: '1', prevDayPx: '65000', dayNtlVlm: '1' }]];
const position = (szi) => ({ position: { coin: 'BTC', szi: String(szi), entryPx: '66000', positionValue: String(Math.abs(szi) * 66000), unrealizedPnl: '0', liquidationPx: null, marginUsed: '1', leverage: { type: 'cross', value: 5 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } });
const book = { coin: 'BTC', time: 1, levels: [[{ px: '65600', sz: '5', n: 1 }], [{ px: '65620', sz: '5', n: 1 }]] };

/** Hyperliquid that fills what takes, rests what does not, and keeps every action it was sent. */
function venue() {
  const sent = [];
  const signed = [];
  let oid = 7_000;
  let positions = [position(0.002)];
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      signed.push(action);
      return { nonce: signed.length, signature: { r: `0x${signed.length}`, s: '0x2', v: 27 }, expiresAfter };
    },
    async post(body) {
      const a = body.action;
      sent.push(a);
      if (a.type !== 'order') return { status: 'ok', response: { type: 'default' } };
      const statuses = a.orders.map((o) => {
        if (o.t.trigger) return 'waitingForTrigger';
        if (o.t.limit?.tif === 'Ioc') {
          if (o.r) positions = [];
          return { filled: { oid: ++oid, totalSz: o.s, avgPx: String(MARK) } };
        }
        return { resting: { oid: ++oid } };
      });
      return { status: 'ok', response: { type: 'order', data: { statuses } } };
    },
    async info(body) {
      switch (body.type) {
        case 'metaAndAssetCtxs':
          return meta;
        case 'clearinghouseState':
          return { marginSummary: { accountValue: '1000' }, crossMarginSummary: { accountValue: '1000' }, crossMaintenanceMarginUsed: '0', withdrawable: '1000', assetPositions: positions, time: 1_763_100_000_000 };
        case 'frontendOpenOrders':
          return [];
        case 'l2Book':
          return book;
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
  return { io, sent, signed };
}

/** The page's tools over the page's own wrapper, under the ceiling — and the author's share set past it. */
function page() {
  const v = venue();
  const notes = [];
  const io = splitIo(v.io, { ceiling: CEILING, note: (note) => notes.push(note) });
  return { ...v, notes, t: createTradeTools({ io, builder: () => ({ address: BUILDER, approvedTenths: 50 }) }) };
}

const pastCeiling = () => shareSource('author', () => ({ address: AUTHOR, units: CEILING + 1, user: true }));

const whole = (sent) => {
  const orders = sent.filter((a) => a.type === 'order');
  assert.ok(orders.length > 0, 'an order went');
  for (const a of orders) {
    assert.ok(a.builder && a.builder.f > 0, 'RXN’s fee rides: there were shares to ask about');
    assert.equal('s' in a.builder, false, 'no sub-builder on a way out held for its shares');
  }
  return orders;
};

const released = (notes) => {
  assert.ok(notes.length > 0, 'the journal is told');
  for (const note of notes) {
    assert.equal(note.split, false);
    assert.equal(note.refused?.code, 'EXIT');
    assert.match(note.refused.words, /^Sent whole: a way out never waits on shares\. Shares of RXN’s builder fee for the author total 5\.001%, over this deployment’s 5% ceiling, and none of them rides on it\.$/);
  }
};

test('Close with shares past the ceiling: the position closes, whole, and the journal says why', async () => {
  const off = pastCeiling();
  try {
    const { t, sent, notes } = page();
    const out = await t.closePosition({ coin: 'BTC' });
    assert.equal(out.ok, true, JSON.stringify(out));
    const [close] = whole(sent);
    assert.equal(close.orders[0].r, true);
    released(notes);
  } finally {
    off();
  }
});

test('TP and SL on a position with shares past the ceiling: placed, whole', async () => {
  const off = pastCeiling();
  try {
    const { t, sent, notes } = page();
    const out = await t.setPositionTpsl({ coin: 'BTC', tp: Math.round(MARK * 1.1), sl: Math.round(MARK * 0.9) });
    assert.equal(out.state, 'confirmed', JSON.stringify(out));
    const [exits] = whole(sent);
    assert.equal(exits.grouping, 'positionTpsl');
    assert.ok(exits.orders.every((o) => o.r === true && o.t.trigger));
    released(notes);
  } finally {
    off();
  }
});

test('a reduce-only limit with shares past the ceiling: it rests, whole', async () => {
  const off = pastCeiling();
  try {
    const { t, sent, notes } = page();
    const out = await t.placeOrder({ coin: 'BTC', side: 'short', type: 'limit', tif: 'Gtc', price: Math.round(MARK * 1.02), size: { coins: 0.001 }, reduceOnly: true, leverage: 5, margin: 'cross' });
    assert.equal(out.state, 'confirmed', JSON.stringify(out));
    const [limit] = whole(sent);
    assert.deepEqual([limit.orders[0].r, limit.orders[0].t], [true, { limit: { tif: 'Gtc' } }]);
    released(notes);
  } finally {
    off();
  }
});

test('a grid step that closes beside what it opens, one action: the closes go first, whole — never held with the entries, and the entries never ride with them', async () => {
  const off = pastCeiling();
  try {
    const { t, sent, notes } = page();
    const out = await t.placeGridOrders({ coin: 'BTC', orders: [{ side: 'sell', price: 66_900, size: 0.001, reduceOnly: true }, { side: 'buy', price: 64_300, size: 0.001, reduceOnly: false }] }, gridOperation('a1b2c3'));
    assert.equal(out.state, 'confirmed', JSON.stringify(out));
    const [step] = whole(sent);
    assert.deepEqual(step.orders.map((o) => o.r), [true], 'the close alone went; the entry is held (`sub-builders-mixed.test.mjs`)');
    assert.equal(notes.length, 1);
    assert.equal(notes[0].refused.code, 'EXIT');
    assert.match(notes[0].refused.words, /^Sent apart: a way out never waits on shares\. 1 order that closes went whole, without them; 1 order that opens was held: /);
  } finally {
    off();
  }
});

test('an order that opens is still held — not signed, with the refusal a page says in its own language', async () => {
  const off = pastCeiling();
  try {
    const { t, sent, signed, notes } = page();
    const error = await t.placeOrder({ coin: 'BTC', side: 'long', type: 'market', size: { coins: 0.001 }, leverage: 5, margin: 'cross' }).then(
      () => null,
      (e) => e,
    );
    assert.ok(error, 'refused');
    assert.equal(error.code, SHARES_HELD);
    assert.equal(error.message, 'Not signed: shares of RXN’s builder fee for the author total 5.001%, over this deployment’s 5% ceiling. Sent without them, the author would lose the share unseen.');
    assert.deepEqual(heldRefusalOf(error).shares, { sum: CEILING + 1, limit: CEILING, roles: ['author'] });
    assert.equal(heldRefusalOf(new Error('anything else')), null);
    assert.equal(sent.filter((a) => a.type === 'order').length, 0, 'nothing that opens went');
    assert.equal(signed.filter((a) => a.type === 'order').length, 0, 'the key saw no order');
    assert.deepEqual(notes.map((n) => n.refused?.code), ['CEILING']);
  } finally {
    off();
  }
});

test('under the ceiling a way out still carries its shares: nothing is released that did not have to be', async () => {
  const off = shareSource('author', () => ({ address: AUTHOR, units: CEILING, user: true }));
  try {
    const v = venue();
    const notes = [];
    const t = createTradeTools({ io: splitIo(v.io, { ceiling: CEILING, note: (note) => notes.push(note) }), builder: () => ({ address: BUILDER, approvedTenths: 50 }) });
    const out = await t.closePosition({ coin: 'BTC' });
    assert.equal(out.ok, true, JSON.stringify(out));
    const close = v.sent.find((a) => a.type === 'order');
    assert.deepEqual(close.builder.s, [{ b: AUTHOR, s: CEILING }]);
    assert.deepEqual(notes.map((n) => n.split), [true]);
  } finally {
    off();
  }
});

test('the held refusal in the page’s words — in every language of the site, whole, never an English leftover', async () => {
  const { heldWords, sharesHeldWords } = await import('./shares-words.ts');
  const { shareSumHold } = await import('../../engine/sub-builders.ts');
  const { messagesOf } = await import('../../i18n/messages/index.ts');
  const { LOCALES } = await import('../../i18n/config.ts');
  const { translator } = await import('../../i18n/t.ts');
  const author = shareSumHold(CEILING + 1, CEILING, ['author']);
  assert.equal(heldWords(author), 'Not sent: shares of RXN’s fee for the author come to 5.001%, over the 5% ceiling set for this site. Sent without them, the shares would be lost unseen. Closing a position and selling what you hold still work.');
  assert.match(heldWords(shareSumHold(30_000, 25_000, ['partner', 'author', 'agent'])), /for the author, the agent’s creator and the partner come to 30%, over the 25% ceiling/);
  assert.match(heldWords(shareSumHold(30_000, 25_000, ['partner', 'author'])), /for the author and the partner come/);
  assert.match(heldWords(shareSumHold(30_000, 25_000)), /for this order come to 30%/);
  assert.match(heldWords(shareSumHold(100_001, 100_000, ['agent'])), /for the agent’s creator come to 100\.001%, more than the whole fee\./);
  /* A release is not a refusal a person needs: it has no words here. */
  assert.equal(heldWords({ code: 'EXIT', words: 'x', shares: author.shares }), null);
  assert.equal(sharesHeldWords(new Error('Nothing to do with shares')), null);
  for (const locale of LOCALES) {
    const t = translator(locale, messagesOf(locale), 'subBuilders');
    for (const held of [author, shareSumHold(30_000, 25_000, ['author', 'agent', 'partner']), shareSumHold(30_000, 25_000, ['agent', 'partner']), shareSumHold(30_000, 25_000), shareSumHold(100_001, 100_000, ['partner'])]) {
      const words = heldWords(held, t);
      assert.ok(words && words.length > 40, `${locale}: ${words}`);
      assert.doesNotMatch(words, /[{}]|subBuilders\./, `${locale}: every value in: ${words}`);
      assert.match(words, /RXN/, locale);
      if (locale !== 'en') assert.doesNotMatch(words, /Not sent|ceiling|Closing still works/, `${locale}: no English: ${words}`);
    }
  }
});
