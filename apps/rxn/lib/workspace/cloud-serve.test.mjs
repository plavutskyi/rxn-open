import assert from 'node:assert/strict';
import test from 'node:test';
import { deskHashOf, deskKeyRoute, deskSyncGetRoute, deskSyncPutRoute, newDeskDeviceKey } from './cloud-serve.ts';
import { memoryDeskStore } from './cloud-store.ts';
import { deskKeyMessageOf } from './cloud-wire.ts';

const OWNER = '0x000000000000000000000000000000000000cafe';
const FAKE_SIG = `0x${'ab'.repeat(65)}`;
const NOW = Date.parse('2026-11-29T20:00:00.000Z');

function makeDeps(store = memoryDeskStore(), recoverAddr = OWNER) {
  return {
    on: true,
    store,
    recover: async (_msg, sig) => (sig === FAKE_SIG ? recoverAddr : null),
    host: 'rxn.gg',
    caller: 'test-caller',
    now: NOW,
  };
}

test('POST /api/desk/key authenticates wallet, rejects bad signatures, and GET/PUT /api/desk/sync merges across two devices', async () => {
  const store = memoryDeskStore();
  const deps = makeDeps(store);
  const desktopKey = newDeskDeviceKey();
  const phoneKey = newDeskDeviceKey();

  const badRes = await deskKeyRoute(
    makeDeps(store, '0x000000000000000000000000000000000000dead'),
    new Request('https://rxn.gg/api/desk/key', {
      method: 'POST',
      body: JSON.stringify({ address: OWNER, key: desktopKey, signedAt: '2026-11-29T20:00:00.000Z', signature: FAKE_SIG }),
    }),
  );
  assert.equal(badRes.status, 401);

  for (const key of [desktopKey, phoneKey]) {
    const ok = await deskKeyRoute(
      deps,
      new Request('https://rxn.gg/api/desk/key', {
        method: 'POST',
        body: JSON.stringify({ address: OWNER, key, signedAt: '2026-11-29T20:00:00.000Z', signature: FAKE_SIG }),
      }),
    );
    assert.equal(ok.status, 201);
  }
  assert.equal(await store.owner(deskHashOf(desktopKey)), OWNER);

  const putDesktop = await deskSyncPutRoute(
    deps,
    new Request('https://rxn.gg/api/desk/sync', {
      method: 'PUT',
      headers: { 'x-desk-key': desktopKey },
      body: JSON.stringify({
        state: {
          v: 1,
          levels: { BTC: [{ id: 'btc-1', coin: 'BTC', price: 68_200, color: '#ff9f1c', push: true, createdAt: 100, updatedAt: 100 }] },
          deletedLevels: {},
          globalDom: { theme: 'cobalt', cancelOnClose: true },
          globalDomAt: 500,
          savedLayouts: null,
          savedLayoutsAt: 0,
          updatedAt: 500,
        },
      }),
    }),
  );
  assert.equal(putDesktop.status, 200);

  const getPhone = await deskSyncGetRoute(deps, new Request('https://rxn.gg/api/desk/sync', { headers: { 'x-desk-key': phoneKey } }));
  assert.equal(getPhone.status, 200);
  const phoneRead = await getPhone.json();
  assert.equal(phoneRead.state.levels.BTC?.[0]?.price, 68_200);

  const putPhone = await deskSyncPutRoute(
    deps,
    new Request('https://rxn.gg/api/desk/sync', {
      method: 'PUT',
      headers: { 'x-desk-key': phoneKey },
      body: JSON.stringify({
        state: {
          v: 1,
          levels: {
            BTC: [{ id: 'btc-1', coin: 'BTC', price: 68_500, color: '#f43f5e', push: true, createdAt: 100, updatedAt: 900 }],
            SOL: [{ id: 'sol-1', coin: 'SOL', price: 185, label: 'Breakout', push: true, createdAt: 850, updatedAt: 850 }],
          },
          deletedLevels: {},
          globalDom: null,
          globalDomAt: 0,
          savedLayouts: null,
          savedLayoutsAt: 0,
          updatedAt: 900,
        },
      }),
    }),
  );
  assert.equal(putPhone.status, 200);
  const merged = await putPhone.json();
  assert.equal(merged.state.levels.BTC?.[0]?.price, 68_500);
  assert.equal(merged.state.levels.SOL?.[0]?.price, 185);
  assert.equal(merged.state.globalDom.theme, 'cobalt');
  assert.match(deskKeyMessageOf({ host: 'rxn.gg', address: OWNER, keyId: 'abcd', signedAt: '2026-11-29T20:00:00.000Z' }), /RXN Scalp Desk Cloud Sync/);

  // Desktop pushes Day Plan + Strategy Tag; Phone reads them seamlessly on GET.
  const putPlan = await deskSyncPutRoute(
    deps,
    new Request('https://rxn.gg/api/desk/sync', {
      method: 'PUT',
      headers: { 'x-desk-key': desktopKey },
      body: JSON.stringify({
        state: {
          v: 1,
          levels: {},
          deletedLevels: {},
          focusPlan: [{ coin: 'HYPE', bias: 'long', setup: 'breakout', note: 'Break 32', addedAt: 1100, refPrice: 31.8 }],
          focusPlanAt: 1100,
          strategyTags: { 'tr-9': { strategyId: 'builtin-scalp-breakout', version: 'v1.0', adherence: 'on' } },
          strategyTagsAt: 1100,
          updatedAt: 1100,
        },
      }),
    }),
  );
  assert.equal(putPlan.status, 200);
  const phoneAfter = await (await deskSyncGetRoute(deps, new Request('https://rxn.gg/api/desk/sync', { headers: { 'x-desk-key': phoneKey } }))).json();
  assert.equal(phoneAfter.state.focusPlan?.[0]?.coin, 'HYPE');
  assert.equal(phoneAfter.state.strategyTags?.['tr-9']?.strategyId, 'builtin-scalp-breakout');
  // Existing levels and globalDom stay intact across partial updates:
  assert.equal(phoneAfter.state.levels.BTC?.[0]?.price, 68_500);
  assert.equal(phoneAfter.state.globalDom.theme, 'cobalt');
});
