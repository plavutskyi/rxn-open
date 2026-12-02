/**
 * Hyperliquid's own rules (`RXN_VENUE_RULES`) where the quote and a way out meet them, on the recorded answers
 * (`engine/fixtures/venue-rules-kit.mjs`): a dex that keeps a list («ignp», testnet) where the account is not on it.
 *
 * - **The quote says the rule first**, beside a problem of its own: an account with no money there, an order under the
 *   minimum, a leverage past the ceiling — the rule is what refuses it whatever is changed; the quote keeps its own word
 *   too. A form with nothing to build reads nothing for the rules.
 * - **A way out reads its own market alone**: a close, TP and SL, the breakeven stop, a trailing stop and a cancel on
 *   Hyperliquid's own perps read no list of dexes and no other dex, with HIP-3 dexes traded beside them; on a HIP-3 dex, that
 *   dex alone. Hyperliquid's own rules read nothing for any of them — through their own reader, as the page gives them one
 *   (`gateInfo`) — and the flag changes no read of theirs.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { signL1Action } from '../../engine/signing.ts';
import { IGNP_ASSET, rulesInfo, STAR } from '../../engine/fixtures/venue-rules-kit.mjs';
import { createTradeTools } from './tools/tools.ts';

const USER = '0x00000000000000000000000000000000000000aa';
const KEY = '0x0123456789012345678901234567890123456789012345678901234567890123';
const COIN = 'ignp:BTC';
const MID = 100_000;

/** A resting buy on BTC, as `frontendOpenOrders` lists it. */
const RESTING = { coin: 'BTC', side: 'B', limitPx: '60000', sz: '0.001', origSz: '0.001', oid: 41, timestamp: 1, orderType: 'Limit', tif: 'Gtc', reduceOnly: false, isTrigger: false, cloid: null };

/**
 * A made-up Hyperliquid from the kit's recorded answers: the tools read through one reader, Hyperliquid's own rules through
 * another (`gate`), each keeping what it was asked; every action signed with a real key and kept.
 */
function venue({ star = STAR.none, held = {}, free = {}, orders = [] } = {}) {
  const other = (body) => {
    switch (body.type) {
      case 'l2Book': {
        const level = (px) => ({ px: String(px), sz: '5', n: 3 });
        return { coin: body.coin, time: 1, levels: [Array.from({ length: 20 }, (_, i) => level(MID - (i + 1))), Array.from({ length: 20 }, (_, i) => level(MID + (i + 1)))] };
      }
      case 'frontendOpenOrders':
        return (body.dex ?? '') === '' ? orders : [];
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
  const tools = rulesInfo({ star, held, free, other });
  const gate = rulesInfo({ star, held, free, other });
  const sent = [];
  let nonce = 1_800_000_000_000;
  let clock = 1_800_000_000_000;
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      nonce += 1;
      const signature = await signL1Action(KEY, action, nonce, 'Testnet', expiresAfter);
      sent.push(action);
      return { nonce, signature };
    },
    async post(body) {
      const a = body.action;
      if (a.type === 'trailingStop') return { status: 'ok', response: { type: 'trailingStop', data: { oid: 8 } } };
      if (a.type === 'cancel') return { status: 'ok', response: { type: 'cancel', data: { statuses: a.cancels.map(() => 'success') } } };
      if (a.type === 'order') return { status: 'ok', response: { type: 'order', data: { statuses: a.orders.map((o) => ('trigger' in o.t ? 'waitingForTrigger' : o.t.limit.tif === 'Ioc' ? { filled: { oid: 7, totalSz: o.s, avgPx: String(MID), cloid: o.c } } : { resting: { oid: 7, cloid: o.c } })) } } };
      return { status: 'ok', response: { type: 'default' } };
    },
    info: tools.info,
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  return { io, sent, asked: tools.asked, gateAsked: gate.asked, gateInfo: gate.info };
}

/** The tools as a page makes them: «ignp» traded beside Hyperliquid's own perps; with the flag, the rules on their own reader. */
const toolsOn = (v, venueRules) => createTradeTools({ io: v.io, dexes: () => ['ignp'], builder: () => ({ address: '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2', approvedTenths: 50 }), rates: () => ({ taker: 0.00045, maker: 0.00015 }), ...(venueRules ? { venueRules, gateInfo: v.gateInfo } : {}) });

/** A read as a line: its type, and the dex it names. */
const line = (body) => (body.dex ? `${body.type}:${body.dex}` : body.type);

/* ------------------------------------------------- the quote says the rule first */

test('the quote on a dex that takes nothing from this account says the rule first, beside its own problem — and keeps that problem too', async () => {
  const long = (coin, coins, leverage = 3) => ({ coin, side: 'long', type: 'market', size: { coins }, leverage, margin: 'isolated' });
  for (const [own, request, free] of [
    /* The account holds nothing on ignp: money moved there would not open the order. */
    ['NOT_ENOUGH', long(COIN, 0.5), { ignp: 0 }],
    ['BELOW_MINIMUM', long('ignp:SOL', 0.05), {}],
    ['ABOVE_CEILING', long(COIN, 0.5, 20), {}],
  ]) {
    const v = venue({ free });
    const quoted = await toolsOn(v, true).quote(request);
    assert.equal(quoted.quote.problem, own, `${own}: the quote's own word`);
    assert.deepEqual(quoted.problems, ['VENUE_RULE', own], own);
    assert.deepEqual(
      quoted.rules?.map((n) => [n.coin, n.send, n.refusal?.code, n.permit]),
      [[request.coin, 'refuse', 'NOT_PERMITTED', 'notApproved']],
      own,
    );
    assert.equal(quoted.quote.orders, null, `${own}: still nothing the button would send`);
    assert.equal(v.sent.length, 0, `${own}: nothing signed`);
    /* Without the flag: the quote's own word alone, as before. */
    const off = await toolsOn(venue({ free }), false).quote(request);
    assert.deepEqual(off.problems, [own], own);
    assert.equal('rules' in off, false, own);
  }
});

test('the quote of an order against a long on a dex closed to the account, past what it holds and with no money there: its own word, and the rest said to go reduce-only', async () => {
  const v = venue({ star: STAR.removed, held: { [COIN]: 0.5 }, free: { ignp: 0 } });
  const quoted = await toolsOn(v, true).quote({ coin: COIN, side: 'short', type: 'market', size: { coins: 2 }, leverage: 3, margin: 'isolated' });
  assert.equal(quoted.quote.problem, 'NOT_ENOUGH', 'what opens past the long needs money there');
  assert.deepEqual(quoted.problems, ['NOT_ENOUGH'], 'not refused: what closes always goes');
  assert.deepEqual(quoted.rules?.map((n) => [n.send, n.reach]), [['reduceOnly', 'flips']]);
});

test('a quote with nothing to build reads nothing for the rules: no size, no rule asked', async () => {
  const v = venue({ free: { ignp: 0 } });
  const quoted = await toolsOn(v, true).quote({ coin: COIN, side: 'long', type: 'market', size: { coins: 0 }, leverage: 3, margin: 'isolated' });
  assert.deepEqual(quoted.problems, ['NO_AMOUNT']);
  assert.equal('rules' in quoted, false);
  assert.deepEqual(v.gateAsked, [], 'the rules read nothing');
});

/* ------------------------------------------------- a way out reads its own market alone */

/** Each way out of a short on a market marked at `mark`, as the page's buttons, keys and the chart call them. */
const WAYS_OUT = {
  close: (t, coin) => t.closePosition({ coin }),
  'TP and SL': (t, coin, mark) => t.setPositionTpsl({ coin, tp: Math.round(mark * 0.9), sl: Math.round(mark * 1.1) }),
  'breakeven stop': (t, coin) => t.breakeven({ coin }),
  'trailing stop': (t, coin) => t.placeTrailing({ coin, percent: 1 }),
  cancel: (t, coin) => t.cancelOrder({ coin, oid: RESTING.oid }),
};
/** Hyperliquid's own BTC as recorded (`meta-main.json`), and ignp's (`META_IGNP`). */
const MARK = { BTC: 68_323, [COIN]: 100_000 };

test('a way out on Hyperliquid’s own perps, with a HIP-3 dex traded: no list of dexes, no other dex read — the rules asked nothing, with the flag as without it', async () => {
  /* A short of 0.002 BTC opened at 100 000, the mark at 68 323 — in profit, so its breakeven stop stands. */
  const state = { held: { BTC: -0.002 }, orders: [RESTING] };
  for (const [way, run] of Object.entries(WAYS_OUT)) {
    const on = venue(state);
    await run(toolsOn(on, true), 'BTC', MARK.BTC);
    const reads = on.asked.map(line);
    assert.ok(on.sent.length > 0, `${way}: it went`);
    assert.deepEqual(
      reads.filter((r) => r === 'perpDexs' || r === 'userStarState' || r.endsWith(':ignp')),
      [],
      `${way}: ${reads.join(', ')}`,
    );
    assert.deepEqual(on.gateAsked, [], `${way}: Hyperliquid’s own rules read nothing for a way out`);
    const off = venue(state);
    await run(toolsOn(off, false), 'BTC', MARK.BTC);
    assert.deepEqual(reads, off.asked.map(line), `${way}: the flag changes no read`);
  }
});

test('a close with the tools and the rules on one reader, ignp traded: not one read of the rules', async () => {
  const v = venue({ held: { BTC: 0.002 } });
  const tools = createTradeTools({ io: v.io, dexes: () => ['ignp'], venueRules: true });
  const closed = await tools.closePosition({ coin: 'BTC' });
  assert.equal(closed.state, 'confirmed');
  const reads = v.asked.map((b) => b.type);
  assert.equal(reads.includes('perpDexs'), false, reads.join(', '));
  assert.equal(reads.includes('userStarState'), false, reads.join(', '));
});

test('a way out on a HIP-3 dex reads that dex alone — its markets numbered by the list of dexes, nothing of Hyperliquid’s own markets — and goes under its own id', async () => {
  /* A short opened at the mark: no breakeven stop stands yet, and ignp's resting orders are none — those two are left out. */
  const state = { star: STAR.removed, held: { [COIN]: -0.5 }, orders: [] };
  for (const [way, run] of Object.entries(WAYS_OUT).filter(([way]) => way !== 'cancel' && way !== 'breakeven stop')) {
    const on = venue(state);
    await run(toolsOn(on, true), COIN, MARK[COIN]);
    const reads = on.asked.map(line);
    assert.equal(reads.includes('metaAndAssetCtxs'), false, `${way}: ${reads.join(', ')}`);
    assert.ok(reads.includes('metaAndAssetCtxs:ignp'), `${way}: ${reads.join(', ')}`);
    assert.deepEqual(on.gateAsked, [], `${way}: the rules read nothing`);
    const action = on.sent.find((a) => a.type === 'order' || a.type === 'trailingStop');
    assert.equal(action?.orders?.[0]?.a ?? action?.asset, IGNP_ASSET[COIN], `${way}: ${JSON.stringify(action)}`);
  }
});
