import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { HL_REFERRAL_KEY, keepAsked, loadAsked, parseAsked, shouldAsk, withAnswer } from './ask.ts';
import { REFERRAL_CODE } from '../../engine/hl-referral.ts';
import { CODE, hlReferralCodeOf, hlReferralModeOf, hlReferrerOf } from './flag.ts';
import { forgetFund, FUND_KEEP_MS, fundNow, fundReadersOf, readFund } from './fund.ts';
import { fundRoute } from './http.ts';
import { FUND_PAYOUTS } from './payouts.ts';

const OWNER_ANSWER = JSON.parse(readFileSync(new URL('../../engine/fixtures/hl-referral-owner.json', import.meta.url), 'utf8'));
const REFERRER = '0x4444444444444444444444444444444444444444';

test('the flag: on with a code that could be one, else no step and no counter', () => {
  assert.equal(hlReferralCodeOf({}), null);
  assert.equal(hlReferralCodeOf({ RXN_HL_REFERRAL_CODE: 'RXN' }), null, 'a code alone does not switch it on');
  assert.equal(hlReferralCodeOf({ RXN_HL_REFERRAL: 'on' }), null, 'on with no code is off');
  assert.equal(hlReferralCodeOf({ RXN_HL_REFERRAL: 'on', RXN_HL_REFERRAL_CODE: 'RX N' }), null);
  assert.equal(hlReferralCodeOf({ RXN_HL_REFERRAL: 'yes', RXN_HL_REFERRAL_CODE: 'RXN' }), null);
  assert.equal(hlReferralCodeOf({ RXN_HL_REFERRAL: ' ON ', RXN_HL_REFERRAL_CODE: ' RXN ' }), 'RXN');
  assert.equal(hlReferrerOf({ RXN_HL_REFERRAL: 'on', RXN_HL_REFERRAL_CODE: 'RXN' }), null, 'no address, no fund');
  assert.equal(hlReferrerOf({ RXN_HL_REFERRAL: 'on', RXN_HL_REFERRAL_CODE: 'RXN', RXN_HL_REFERRER: '0x12' }), null);
  assert.equal(hlReferrerOf({ RXN_HL_REFERRAL: 'off', RXN_HL_REFERRAL_CODE: 'RXN', RXN_HL_REFERRER: REFERRER }), null);
  assert.equal(hlReferrerOf({ RXN_HL_REFERRAL: 'on', RXN_HL_REFERRAL_CODE: 'RXN', RXN_HL_REFERRER: REFERRER.toUpperCase().replace('0X', '0x') }), REFERRER);
});

test('fixtures: a made-up code and code owner on a machine of one\'s own, never on a deployment', async () => {
  const local = { RXN_HL_REFERRAL: 'fixtures' };
  assert.equal(hlReferralModeOf(local), 'fixtures');
  assert.equal(hlReferralCodeOf(local), 'RXNDEMO');
  assert.equal(hlReferralCodeOf({ ...local, RXN_HL_REFERRAL_CODE: 'MINE' }), 'MINE');
  assert.equal(hlReferrerOf(local), '0x4444444444444444444444444444444444444444');
  for (const VERCEL_ENV of ['production', 'preview']) {
    assert.equal(hlReferralModeOf({ ...local, VERCEL_ENV }), 'off', VERCEL_ENV);
    assert.equal(hlReferralCodeOf({ ...local, VERCEL_ENV }), null, VERCEL_ENV);
  }
  const readers = fundReadersOf(local, 'https://hl.test/info');
  forgetFund();
  assert.equal((await fundNow({ ...readers, payouts: [], now: 1 }))?.inUsd, 21, 'the recorded answer, never a request to Hyperliquid');
  forgetFund();
  const mine = fundReadersOf({ ...local, RXN_HL_REFERRAL_CODE: 'MINE' }, 'https://hl.test/info');
  assert.equal((await fundNow({ ...mine, payouts: [], now: 1 }))?.code, 'MINE', 'the recorded answer under the code set beside fixtures');
  forgetFund();
  assert.equal(fundReadersOf({ RXN_HL_REFERRAL: 'on', RXN_HL_REFERRAL_CODE: 'RXN' }, 'https://hl.test/info').fetch, undefined);
  assert.equal(fundReadersOf({ RXN_HL_REFERRAL: 'on', RXN_HL_REFERRAL_CODE: 'RXN' }, 'https://hl.test/info').code, 'RXN');
});

test("the build's rule of a code is the engine's", () => {
  assert.equal(CODE.source, REFERRAL_CODE.source);
  assert.equal(CODE.flags, REFERRAL_CODE.flags);
});

test('the payouts list starts empty: nothing was paid out of the fund', () => {
  assert.deepEqual(FUND_PAYOUTS, []);
});

const FRESH = { referredBy: null, cumVlm: '0.0' };

test('the first entry asks once: the trading key approved here, no code set, no volume, nothing kept for the wallet', () => {
  assert.equal(shouldAsk({ code: 'RXN', access: 'ready', answer: FRESH, answered: null }), true);
  assert.equal(shouldAsk({ code: 'RXN', access: 'fee', answer: FRESH, answered: null }), true, 'the key is approved, RXN’s fee not yet');
  assert.equal(shouldAsk({ code: null, access: 'ready', answer: FRESH, answered: null }), false, 'no code');
  for (const access of ['loading', 'unfunded', 'listed', 'paused', 'off', 'replaced']) assert.equal(shouldAsk({ code: 'RXN', access, answer: FRESH, answered: null }), false, `${access}: no key here to sign it`);
  for (const answered of ['later', 'set', 'refused']) assert.equal(shouldAsk({ code: 'RXN', access: 'ready', answer: FRESH, answered }), false, answered);
  assert.equal(shouldAsk({ code: 'RXN', access: 'ready', answer: undefined, answered: null }), false, 'not read');
  assert.equal(shouldAsk({ code: 'RXN', access: 'ready', answer: { referredBy: { referrer: null, code: 'X' }, cumVlm: '0.0' }, answered: null }), false);
  assert.equal(shouldAsk({ code: 'RXN', access: 'ready', answer: { referredBy: null, cumVlm: '3.5' }, answered: null }), false);
});

test("this browser keeps each wallet's answer, whole or not at all", () => {
  assert.deepEqual(parseAsked(null), {});
  assert.deepEqual(parseAsked('not json'), {});
  assert.deepEqual(parseAsked('[1]'), {});
  assert.deepEqual(parseAsked(JSON.stringify({ '0x1111111111111111111111111111111111111111': 'later', bad: 'set', '0x2222222222222222222222222222222222222222': 'maybe' })), { '0x1111111111111111111111111111111111111111': 'later' });
  let kept = {};
  for (let i = 0; i < 20; i += 1) kept = withAnswer(kept, `0x${String(i).padStart(40, '0')}`, 'later');
  assert.equal(Object.keys(kept).length, 16);
  const memory = new Map();
  const store = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  assert.equal(loadAsked('0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', store), null);
  keepAsked('0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'set', store);
  assert.equal(loadAsked('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', store), 'set');
  assert.ok(memory.has(HL_REFERRAL_KEY));
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.equal(loadAsked('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', broken), null);
  assert.doesNotThrow(() => keepAsked('0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'set', broken));
});

const answerOf = (body, status = 200) => async (_url, init) => {
  assert.deepEqual(JSON.parse(init.body), { type: 'referral', user: REFERRER });
  return new Response(JSON.stringify(body), { status });
};

test('the fund: read from the operator\'s referral answer, less the payouts — nothing under a whole dollar', async () => {
  const fund = await readFund({ referrer: REFERRER, code: 'RXNDEMO', infoUrl: 'https://hl.test/info', fetch: answerOf(OWNER_ANSWER), payouts: [{ at: 1, micro: 1_500_000, tx: '0xaa', why: 'prize' }], now: 100 });
  assert.deepEqual(fund, { v: 1, code: 'RXNDEMO', inUsd: 21, paidUsd: 1, leftUsd: 20, traders: 3, atLeast: false, asOf: 100 });
  const small = structuredClone(OWNER_ANSWER);
  small.referrerState.data.referralStates = [{ ...small.referrerState.data.referralStates[2] }];
  small.referrerState.data.nReferrals = 1;
  assert.equal(await readFund({ referrer: REFERRER, code: 'RXNDEMO', infoUrl: 'https://hl.test/info', fetch: answerOf(small), now: 100 }), null, '$0.125 in: no counter');
  assert.equal(await readFund({ referrer: null, code: 'RXNDEMO', infoUrl: 'https://hl.test/info', fetch: () => assert.fail('not read') }), null);
  assert.equal(await readFund({ referrer: REFERRER, code: null, infoUrl: 'https://hl.test/info', fetch: () => assert.fail('not read') }), null);
  await assert.rejects(readFund({ referrer: REFERRER, code: 'RXNDEMO', infoUrl: 'https://hl.test/info', fetch: answerOf({}, 500) }), /500/);
  await assert.rejects(readFund({ referrer: REFERRER, code: 'RXNDEMO', infoUrl: 'https://hl.test/info', fetch: answerOf({ referredBy: null }) }), /not an answer/);
});

test("the fund counts only the deployment's own code: an address that owns another shows nothing", async () => {
  const read = (code, answer = OWNER_ANSWER) => readFund({ referrer: REFERRER, code, infoUrl: 'https://hl.test/info', fetch: answerOf(answer), payouts: [], now: 100 });
  assert.equal((await read('RXNDEMO'))?.code, 'RXNDEMO');
  await assert.rejects(read('RXN'), /another code/, 'the address owns RXNDEMO, the deployment names RXN');
  await assert.rejects(read('rxndemo'), /another code/, 'the code is compared as written');
  const none = { ...OWNER_ANSWER, referrerState: { stage: 'needToCreateCode' } };
  assert.equal(await read('RXN', none), null, 'no code made yet: an empty fund, nothing shown');
  forgetFund();
  assert.equal(await fundNow({ referrer: REFERRER, code: 'RXN', infoUrl: 'https://hl.test/info', fetch: answerOf(OWNER_ANSWER), payouts: [], now: 7 }), null, 'shown as nothing, never as the other code’s income');
  forgetFund();
});

test('one read serves everyone for a while; a failed read shows nothing and is not kept', async () => {
  forgetFund();
  let reads = 0;
  const counting = async (url, init) => {
    reads += 1;
    return answerOf(OWNER_ANSWER)(url, init);
  };
  const readers = { referrer: REFERRER, code: 'RXNDEMO', infoUrl: 'https://hl.test/info', fetch: counting, payouts: [] };
  assert.equal((await fundNow({ ...readers, now: 1_000 }))?.inUsd, 21);
  assert.equal((await fundNow({ ...readers, now: 1_000 + FUND_KEEP_MS - 1 }))?.inUsd, 21);
  assert.equal(reads, 1);
  await fundNow({ ...readers, now: 1_000 + FUND_KEEP_MS });
  assert.equal(reads, 2);
  forgetFund();
  const failing = { ...readers, fetch: async () => new Response('', { status: 502 }) };
  assert.equal(await fundNow({ ...failing, now: 5 }), null);
  assert.equal((await fundNow({ ...readers, now: 6 }))?.inUsd, 21, 'the failure was not kept');
  forgetFund();
});

test("the JSON: the site's 404 while off; the code, the terms and the fund — or null — while on", async () => {
  const off = await fundRoute({ code: null, fund: () => assert.fail('not read while off') });
  assert.equal(off.status, 404);
  const on = await fundRoute({ code: 'RXN', fund: async () => ({ v: 1, code: 'RXN', inUsd: 21, paidUsd: 0, leftUsd: 21, traders: 3, atLeast: false, asOf: 5 }) });
  assert.equal(on.status, 200);
  const body = await on.json();
  assert.equal(body.code, 'RXN');
  assert.equal(body.terms.discountBps, 400);
  assert.equal(body.fund.inUsd, 21);
  const empty = await (await fundRoute({ code: 'RXN', fund: async () => null })).json();
  assert.equal(empty.fund, null);
  const failed = await (await fundRoute({ code: 'RXN', fund: async () => Promise.reject(new Error('down')) })).json();
  assert.equal(failed.fund, null, 'a failed read is no fund, never an error page');
});
