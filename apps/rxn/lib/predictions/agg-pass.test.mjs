// The fill sent by the person's browser (`agg-pass.ts`): what a pass is, how long its token lasts, and how AGG's
// answer is read — taken, refused in AGG's own code and words, or lost. Made-up tokens, ids and answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGG_API, FILL_PATH, isExpired, isRegionRefusal, passCall, readPass, signaturesPath, tokenLasts } from './agg-pass.ts';

const WALLET = '0x7E57000000000000000000000000000000000A11';
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const jwt = (exp) => `${b64({ alg: 'none' })}.${b64(exp === undefined ? {} : { exp })}.signature-of-no-one`;
const NOW = 1_800_000_000_000;

test('a token: good while its own expiry is a minute away; one that does not say counts as good', () => {
  assert.equal(tokenLasts(jwt(NOW / 1000 + 600), NOW), true);
  assert.equal(tokenLasts(jwt(NOW / 1000 + 61), NOW), true);
  assert.equal(tokenLasts(jwt(NOW / 1000 + 59), NOW), false, 'under a minute left: renewed before the page is handed it');
  assert.equal(tokenLasts(jwt(NOW / 1000 - 5), NOW), false, 'already over');
  assert.equal(tokenLasts(jwt(undefined), NOW), true, 'no expiry said: AGG is the judge');
  assert.equal(tokenLasts('acc-1', NOW), true, 'not a JWT at all');
  assert.equal(tokenLasts('a.%%%.c', NOW), true, 'unreadable');
});

test('a pass: AGG’s own address, the app’s id, a token, and for a fill its whole body — anything else is no pass', () => {
  const fill = { quoteId: 'q_live_1', mode: 'live', signingAddress: WALLET, approveMode: 'user_broadcast' };
  const good = { pass: { url: AGG_API, appId: 'app_made_up_1', token: jwt(NOW / 1000 + 600), fill } };
  assert.deepEqual(readPass(good), good.pass);
  assert.deepEqual(readPass({ pass: { ...good.pass, fill: null } }), { ...good.pass, fill: null }, 'a pass for signatures carries no fill');
  assert.equal(readPass({ pass: { ...good.pass, url: 'https://api.agg.market.evil.example' } }), null, 'another address is never called');
  assert.equal(readPass({ pass: { ...good.pass, url: 'http://api.agg.market' } }), null);
  assert.equal(readPass({ pass: { ...good.pass, token: '' } }), null);
  assert.equal(readPass({ pass: { ...good.pass, token: 'has a space in it, so not a token' } }), null);
  assert.equal(readPass({ pass: { ...good.pass, fill: { ...fill, mode: 'paper' } } }), null, 'never a paper fill');
  assert.equal(readPass({ pass: { ...good.pass, fill: { ...fill, signingAddress: '0xabc' } } }), null);
  assert.equal(readPass({ error: { code: 'QUOTE_EXPIRED' } }), null);
  assert.equal(readPass(null), null);
});

test('a call with a pass: to AGG alone, with the person’s token and no cookie; taken, refused, or lost', async () => {
  const pass = { url: AGG_API, appId: 'app_made_up_1', token: jwt(NOW / 1000 + 600), fill: { quoteId: 'q_live_1', mode: 'live', signingAddress: WALLET, approveMode: 'user_broadcast' } };
  const calls = [];
  const answering = (status, body) => async (url, init) => {
    calls.push({ url, init });
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };

  const taken = await passCall(pass, FILL_PATH, pass.fill, answering(200, { quoteId: 'q_live_1', pendingSignatures: [{ stepId: 's1' }] }));
  assert.deepEqual(taken, { kind: 'ok', body: { quoteId: 'q_live_1', pendingSignatures: [{ stepId: 's1' }] } });
  assert.equal(calls[0].url, 'https://api.agg.market/execution/fill');
  assert.deepEqual(calls[0].init.headers, { 'Content-Type': 'application/json', 'x-app-id': 'app_made_up_1', authorization: `Bearer ${pass.token}` });
  assert.equal(calls[0].init.credentials, 'omit', 'no cookie of this site goes to AGG');
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer');
  assert.deepEqual(JSON.parse(calls[0].init.body), pass.fill, 'the fill is the server’s, whole');

  const region = await passCall(pass, FILL_PATH, pass.fill, answering(403, { message: 'Venue polymarket is not available in your region (US).', code: 'geo_blocked' }));
  assert.deepEqual(region, { kind: 'refused', status: 403, code: 'geo_blocked', message: 'Venue polymarket is not available in your region (US).' });
  assert.equal(isRegionRefusal(region), true);
  assert.equal(isExpired(region), false);

  const other = await passCall(pass, FILL_PATH, pass.fill, answering(403, { message: 'Forbidden' }));
  assert.equal(isRegionRefusal(other), false, 'another refusal is not the country’s');

  const old = await passCall(pass, signaturesPath('q live/1'), { signatures: [] }, answering(401, null));
  assert.equal(calls.at(-1).url, 'https://api.agg.market/execution/fill/q%20live%2F1/signatures');
  assert.deepEqual(old, { kind: 'refused', status: 401, code: null, message: null });
  assert.equal(isExpired(old), true, 'a token AGG no longer takes: a renewed pass is asked for');

  const lost = await passCall(pass, FILL_PATH, pass.fill, async () => {
    throw new TypeError('network');
  });
  assert.deepEqual(lost, { kind: 'lost' }, 'no answer says nothing about whether the call arrived');
  assert.equal(isRegionRefusal(lost) || isExpired(lost), false);

  const long = await passCall(pass, FILL_PATH, pass.fill, answering(400, { message: 'x'.repeat(5000), code: 'y'.repeat(500) }));
  assert.equal(long.message.length, 300);
  assert.equal(long.code.length, 64);
});
