import assert from 'node:assert/strict';
import test from 'node:test';

import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

import { forgetSealedAgent, loadSealedAgent, openAgent, sealAgent, sealingKey, VaultReadError } from '../../engine/key-vault.ts';
import { desktopVaultOf, osVault, recordOf, recordText } from './desktop-vault.ts';

/** IndexedDB in memory: values structured-cloned in and out, as the browser does. */
function browserStore() {
  const data = new Map();
  return {
    data,
    async get(id) {
      return data.has(id) ? structuredClone(data.get(id)) : undefined;
    },
    async put(id, value) {
      data.set(id, structuredClone(value));
    },
    async putIfAbsent(id, value) {
      if (!data.has(id)) data.set(id, structuredClone(value));
      return structuredClone(data.get(id));
    },
    async delete(id) {
      data.delete(id);
    },
  };
}

/** The desktop app's vault (`__RXN_DESKTOP__.vault`): text by id, as the shell keeps it in the system's store. */
function systemStore({ failGet = false, failPut = false } = {}) {
  const data = new Map();
  return {
    data,
    async get(id) {
      if (failGet) throw new Error('the system store did not answer');
      return data.get(id) ?? null;
    },
    async put(id, value) {
      if (failPut) throw new Error('refused');
      assert.equal(typeof value, 'string');
      data.set(id, value);
    },
    async putIfAbsent(id, value) {
      if (failPut) throw new Error('refused');
      if (!data.has(id)) data.set(id, value);
      return data.get(id);
    },
    async delete(id) {
      data.delete(id);
    },
  };
}

const OWNER = '0x1111111111111111111111111111111111111111';
const ID = `agent:${OWNER}`;

function agent(validUntil = 1_800_000_000_000) {
  const key = generatePrivateKey();
  return { owner: OWNER, key, address: privateKeyToAccount(key).address.toLowerCase(), validUntil };
}

test('the engine seals and opens the key through the OS vault: the record in the system store, the sealing key in the browser', async () => {
  const browser = browserStore();
  const system = systemStore();
  const vault = osVault(system, browser);
  const key = agent();
  assert.equal(await sealAgent(vault, key), true);
  assert.ok(browser.data.get('seal') instanceof CryptoKey, 'the sealing key stays a non-extractable browser key');
  assert.equal(browser.data.has(ID), false, 'no copy of the record in IndexedDB');
  const text = system.data.get(ID);
  assert.equal(typeof text, 'string');
  assert.doesNotMatch(text, new RegExp(key.key.slice(2)), 'the key never reaches the system store in the open');
  const record = JSON.parse(text);
  assert.deepEqual(Object.keys(record).sort(), ['address', 'data', 'iv', 'owner', 'v', 'validUntil']);
  const opened = await openAgent(vault, OWNER);
  assert.equal(opened.key, key.key);
  assert.equal(opened.address, key.address);
});

test('the system store alone does not open the key: the sealing key in the browser is needed too', async () => {
  const system = systemStore();
  await sealAgent(osVault(system, browserStore()), agent());
  assert.equal(await openAgent(osVault(system, browserStore()), OWNER), null, 'another browser profile cannot open it');
});

test('a record kept in IndexedDB before the OS vault was on moves over at its first reading, with no new signature', async () => {
  const browser = browserStore();
  const key = agent();
  assert.equal(await sealAgent(browser, key), true, 'sealed as in a browser');
  const system = systemStore();
  const loaded = await loadSealedAgent(osVault(system, browser), null, OWNER);
  assert.equal(loaded.key, key.key);
  assert.ok(system.data.has(ID), 'moved into the system store');
  assert.equal(browser.data.has(ID), false, 'and gone from IndexedDB');
  assert.equal((await openAgent(osVault(system, browser), OWNER)).key, key.key);
});

test('a move the system store refuses leaves the record where it is, still usable', async () => {
  const browser = browserStore();
  const key = agent();
  await sealAgent(browser, key);
  const loaded = await openAgent(osVault(systemStore({ failPut: true }), browser), OWNER);
  assert.equal(loaded.key, key.key);
  assert.ok(browser.data.has(ID), 'kept in IndexedDB for the next reading');
});

test('a system store that cannot be read is an unread vault — never a reason to make a new key', async () => {
  const browser = browserStore();
  await sealingKey(browser);
  await assert.rejects(loadSealedAgent(osVault(systemStore({ failGet: true }), browser), null, OWNER), VaultReadError);
});

test('forgetting the key forgets it everywhere this app kept it', async () => {
  const browser = browserStore();
  const system = systemStore();
  await sealAgent(browser, agent());
  const vault = osVault(system, browser);
  await sealAgent(vault, agent());
  await forgetSealedAgent(vault, null, OWNER);
  assert.equal(system.data.has(ID), false);
  assert.equal(browser.data.has(ID), false);
  assert.equal(await openAgent(vault, OWNER), null);
});

test('two windows sealing at once keep one record', async () => {
  const browser = browserStore();
  const system = systemStore();
  const vault = osVault(system, browser);
  const first = await recordText({ v: 1, owner: OWNER, address: '0xa', validUntil: 1, iv: new Uint8Array([1, 2]), data: new Uint8Array([3, 4]).buffer });
  const second = first.replace('"0xa"', '"0xb"');
  assert.equal(recordText(await vault.putIfAbsent(ID, recordOf(first))), first);
  assert.equal(recordText(await vault.putIfAbsent(ID, recordOf(second))), first);
});

test('the record’s text round-trips to the shape the engine opens; anything else is none', () => {
  const record = { v: 1, owner: OWNER, address: '0xabc', validUntil: 1_800_000_000_000, iv: new Uint8Array([0, 1, 255]), data: new Uint8Array([9, 8, 7, 6]).buffer };
  const back = recordOf(recordText(record));
  assert.ok(back.iv instanceof Uint8Array && back.data instanceof ArrayBuffer);
  assert.deepEqual([...back.iv], [0, 1, 255]);
  assert.deepEqual([...new Uint8Array(back.data)], [9, 8, 7, 6]);
  assert.equal(recordText({ key: '0x01' }), null, 'a key in the open is not a record');
  assert.equal(recordText(null), null);
  for (const text of [null, '', 'nope', '{}', '{"v":1,"owner":"x","address":"y","validUntil":1,"iv":3,"data":"AA=="}']) assert.equal(recordOf(text), undefined, String(text));
});

test('the vault exists only in a desk window of the desktop app with the flag on — never in a browser', () => {
  const vault = { get() {}, put() {}, putIfAbsent() {}, delete() {} };
  assert.equal(desktopVaultOf({}), null, 'a browser');
  assert.equal(desktopVaultOf(null), null);
  assert.equal(desktopVaultOf({ __RXN_DESKTOP__: { v: 1, role: 'desk' } }), null, 'the app without the flag');
  assert.equal(desktopVaultOf({ __RXN_DESKTOP__: { v: 1, role: 'block', vault } }), null, 'a block’s window');
  assert.equal(desktopVaultOf({ __RXN_DESKTOP__: { v: 2, role: 'desk', vault } }), null, 'a bridge it does not know');
  assert.equal(desktopVaultOf({ __RXN_DESKTOP__: { v: 1, role: 'desk', vault: { get() {} } } }), null);
  assert.equal(desktopVaultOf({ __RXN_DESKTOP__: { v: 1, role: 'desk', vault } }), vault);
  const hostile = {};
  Object.defineProperty(hostile, '__RXN_DESKTOP__', {
    get() {
      throw new Error('no');
    },
  });
  assert.equal(desktopVaultOf(hostile), null);
});

test('the sealing key never leaves the browser, and with no browser storage there is none to keep', async () => {
  const system = systemStore();
  const vault = osVault(system, null);
  await assert.rejects(sealingKey(vault));
  assert.equal(await sealAgent(vault, agent()), false, 'nothing is sealed where it could not be opened again');
  assert.equal(system.data.size, 0);
});
