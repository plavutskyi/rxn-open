import assert from 'node:assert/strict';
import test from 'node:test';

import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

import { setReferrerSigner } from '../../engine/hl-referral-sign.ts';

// The build's code, as `lib/network.ts` reads it when the module loads: set before the key module is imported.
process.env.NEXT_PUBLIC_RXN_HL_REFERRAL = 'RXN';
const { setReferrerWithKey } = await import('./hl-referral.ts');
const { signReferrerAction } = await import('./key.ts');

/** A key as the browser keeps it, in the main window, with its own counter. */
function keyHere() {
  const key = generatePrivateKey();
  const address = privateKeyToAccount(key).address.toLowerCase();
  const memory = new Map();
  const local = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) };
  const win = { name: '' };
  win.top = win;
  win.self = win;
  const agent = { owner: '0x5555555555555555555555555555555555555555', key, address, validUntil: Date.now() + 86_400_000 };
  return { agent, address, home: { vault: null, local, window: win } };
}

test('on the press, the trading key signs the build’s code and exactly setReferrer goes to /exchange', async () => {
  const { agent, address, home } = keyHere();
  const sent = [];
  const outcome = await setReferrerWithKey({ pressed: true, code: 'RXN', sign: (code) => signReferrerAction(agent, code, home), send: async (body) => (sent.push(body), { status: 'ok', response: { type: 'default' } }) });
  assert.deepEqual(outcome, { ok: true });
  assert.equal(sent.length, 1);
  assert.deepEqual(Object.keys(sent[0]), ['action', 'nonce', 'signature', 'vaultAddress']);
  assert.deepEqual(sent[0].action, { type: 'setReferrer', code: 'RXN' });
  assert.equal(sent[0].vaultAddress, null);
  assert.equal(await setReferrerSigner('RXN', sent[0].nonce, sent[0].signature, 'Mainnet'), address, 'signed by the key, on the build’s network');
});

test('without the person’s own press nothing is signed and nothing is sent', async () => {
  for (const pressed of [false, undefined, null, 'yes', 1]) {
    const outcome = await setReferrerWithKey({ pressed, code: 'RXN', sign: async () => assert.fail('nothing is signed'), send: async () => assert.fail('nothing is sent') });
    assert.deepEqual(outcome, { ok: false, reason: 'PRESS' }, String(pressed));
  }
});

test('the key refuses any code but the build’s: someone else’s code is never signed, never sent', async () => {
  const { agent, home } = keyHere();
  await assert.rejects(signReferrerAction(agent, 'THEIRS', home), /only the deployment's own referral code/);
  await assert.rejects(signReferrerAction(agent, 'rxn', home), /only the deployment's own referral code/);
  const outcome = await setReferrerWithKey({ pressed: true, code: 'THEIRS', sign: (code) => signReferrerAction(agent, code, home), send: async () => assert.fail('nothing is sent') });
  assert.deepEqual(outcome, { ok: false, reason: 'KEY' });
});

test('no key here, or a window that never signs: nothing is sent', async () => {
  assert.deepEqual(await setReferrerWithKey({ pressed: true, code: 'RXN', sign: null, send: async () => assert.fail('nothing is sent') }), { ok: false, reason: 'KEY' });
  const { agent, home } = keyHere();
  const frame = { ...home, window: { name: '', top: {}, self: {} } };
  await assert.rejects(signReferrerAction(agent, 'RXN', frame), /main window/);
  const block = { ...home, window: (() => { const w = { name: 'rxn-window-book' }; w.top = w; w.self = w; return w; })() };
  assert.deepEqual(await setReferrerWithKey({ pressed: true, code: 'RXN', sign: (code) => signReferrerAction(agent, code, block), send: async () => assert.fail('nothing is sent') }), { ok: false, reason: 'KEY' });
});

test("Hyperliquid's answer: refused with its words, or silent", async () => {
  const { agent, home } = keyHere();
  const sign = (code) => signReferrerAction(agent, code, home);
  assert.deepEqual(await setReferrerWithKey({ pressed: true, code: 'RXN', sign, send: async () => ({ status: 'err', response: 'Referrer already set' }) }), { ok: false, reason: 'REFUSED', detail: 'Referrer already set' });
  const quiet = new Error('no answer');
  assert.deepEqual(await setReferrerWithKey({ pressed: true, code: 'RXN', sign, send: async () => Promise.reject(quiet), silent: (e) => e === quiet }), { ok: false, reason: 'SILENT' });
});
