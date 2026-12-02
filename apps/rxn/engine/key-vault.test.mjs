import assert from "node:assert/strict";
import test from "node:test";

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { LEGACY_AGENT_STORE, VaultReadError, forgetSealedAgent, legacyAgent, loadSealedAgent, openAgent, sealAgent, sealingKey } from "./key-vault.ts";

/** IndexedDB in memory: values are structured-cloned in and out, as the browser does. */
function vault({ failPut = false, failGet = false } = {}) {
  const data = new Map();
  return {
    data,
    async get(id) {
      if (failGet) throw new Error("UnknownError");
      return data.has(id) ? structuredClone(data.get(id)) : undefined;
    },
    async put(id, value) {
      if (failPut) throw new Error("QuotaExceededError");
      data.set(id, structuredClone(value));
    },
    async putIfAbsent(id, value) {
      if (failPut) throw new Error("QuotaExceededError");
      if (!data.has(id)) data.set(id, structuredClone(value));
      return structuredClone(data.get(id));
    },
    async delete(id) {
      data.delete(id);
    },
  };
}

/** A browser's localStorage, in memory. */
function memory(seed = {}) {
  const data = new Map(Object.entries(seed));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}

const OWNER = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";

function agent(owner = OWNER, validUntil = 1_800_000_000_000) {
  const key = generatePrivateKey();
  return { owner, key, address: privateKeyToAccount(key).address.toLowerCase(), validUntil };
}

const bytesOf = (hex) => Buffer.from(hex.slice(2), "hex");

test("the sealing key is AES-GCM 256 and can never be exported", async () => {
  const store = vault();
  const seal = await sealingKey(store);
  assert.equal(seal.extractable, false);
  assert.equal(seal.algorithm.name, "AES-GCM");
  assert.equal(seal.algorithm.length, 256);
  assert.deepEqual([...seal.usages].sort(), ["decrypt", "encrypt"]);
  await assert.rejects(globalThis.crypto.subtle.exportKey("raw", seal));
  await assert.rejects(globalThis.crypto.subtle.exportKey("jwk", seal));
  /* Two tabs asking at once keep one key. */
  const fresh = vault();
  const [a, b] = await Promise.all([sealingKey(fresh), sealingKey(fresh)]);
  const probe = await globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv: new Uint8Array(12) }, a, new Uint8Array([1, 2, 3]));
  assert.deepEqual(new Uint8Array(await globalThis.crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(12) }, b, probe)), new Uint8Array([1, 2, 3]));
});

test("a key sealed opens back to itself, and the record never holds it in the open", async () => {
  const store = vault();
  const key = agent();
  assert.equal(await sealAgent(store, key), true);
  assert.deepEqual(await openAgent(store, OWNER.toUpperCase().replace("0X", "0x")), key);
  const record = store.data.get(`agent:${OWNER}`);
  assert.deepEqual(Object.keys(record), ["v", "owner", "address", "validUntil", "iv", "data"]);
  assert.equal(record.iv.byteLength, 12);
  /* 32 bytes of key + 16 of tag; neither the key's bytes nor its hex anywhere in the record. */
  assert.equal(record.data.byteLength, 48);
  assert.equal(Buffer.from(record.data).includes(bytesOf(key.key)), false);
  assert.equal(JSON.stringify(record).includes(key.key.slice(2)), false);
  /* A fresh nonce on every seal. */
  await sealAgent(store, key);
  assert.notDeepEqual(store.data.get(`agent:${OWNER}`).iv, record.iv);
});

test("a sealed record moved, edited or kept under a lost key does not open", async () => {
  const key = agent();
  for (const edit of [
    (record) => ({ ...record, address: "0x3333333333333333333333333333333333333333" }),
    (record) => ({ ...record, validUntil: record.validUntil + 86_400_000 }),
    (record) => ({ ...record, owner: OTHER }),
    (record) => ({ ...record, v: 2 }),
    (record) => ({ ...record, data: new Uint8Array(record.data).map((byte, i) => (i === 0 ? byte ^ 1 : byte)).buffer }),
  ]) {
    const store = vault();
    await sealAgent(store, key);
    store.data.set(`agent:${OWNER}`, edit(store.data.get(`agent:${OWNER}`)));
    assert.equal(await openAgent(store, OWNER), null);
  }
  /* Moved whole to another wallet's place: bound to its own wallet, it does not open there. */
  const moved = vault();
  await sealAgent(moved, key);
  moved.data.set(`agent:${OTHER}`, moved.data.get(`agent:${OWNER}`));
  assert.equal(await openAgent(moved, OTHER), null);
  /* The sealing key replaced (site data half cleared): the record is unreadable, never misread. */
  const lost = vault();
  await sealAgent(lost, key);
  lost.data.delete("seal");
  await sealingKey(lost);
  assert.equal(await openAgent(lost, OWNER), null);
  /* A key that is not a key is never sealed. */
  assert.equal(await sealAgent(vault(), { ...key, address: OTHER }), false);
});

const NOW = 1_700_000_000_000;

test("every v7-3 key in the open moves into the vault with no signature, and the open list is erased", async () => {
  const key = agent();
  const other = agent(OTHER);
  const expired = agent("0x4444444444444444444444444444444444444444", NOW - 1);
  const legacy = memory({
    [LEGACY_AGENT_STORE]: JSON.stringify({
      [OWNER]: key,
      [OTHER]: other,
      [expired.owner]: expired,
      /* Not a key on the curve at all: erased, never thrown on. */
      "0x5555555555555555555555555555555555555555": { key: `0x${"00".repeat(32)}`, address: OTHER, validUntil: NOW + 1 },
    }),
  });
  const store = vault();
  assert.deepEqual(await loadSealedAgent(store, legacy, OWNER, NOW), key);
  /* Every wallet's key is sealed, not only the one connected; nothing stays in the open. */
  assert.equal(legacy.getItem(LEGACY_AGENT_STORE), null);
  assert.equal(legacyAgent(legacy, OTHER), null);
  assert.deepEqual(await openAgent(store, OWNER), key);
  assert.deepEqual(await openAgent(store, OTHER), other);
  assert.equal(await openAgent(store, expired.owner), null);
  /* The next opening reads the vault alone. */
  assert.deepEqual(await loadSealedAgent(store, legacy, OTHER, NOW), other);
});

test("an open key newer than the sealed one replaces it; an older one never does", async () => {
  /* An old tab approved a new key after the move: that one is the key Hyperliquid knows now. */
  const sealed = agent(OWNER, NOW + 86_400_000);
  const newer = agent(OWNER, NOW + 2 * 86_400_000);
  const store = vault();
  await sealAgent(store, sealed);
  const legacy = memory({ [LEGACY_AGENT_STORE]: JSON.stringify({ [OWNER]: newer }) });
  assert.deepEqual(await loadSealedAgent(store, legacy, OWNER, NOW), newer);
  assert.equal(legacy.getItem(LEGACY_AGENT_STORE), null);
  /* Another tab sealed a newer key while this one was moving an older open copy: the sealed one stays. */
  const older = agent(OWNER, NOW + 3_600_000);
  const again = memory({ [LEGACY_AGENT_STORE]: JSON.stringify({ [OWNER]: older }) });
  assert.deepEqual(await loadSealedAgent(store, again, OWNER, NOW), newer);
  assert.equal(again.getItem(LEGACY_AGENT_STORE), null);
});

test("a vault that cannot be read is said so, never answered as «no key» — unless an open key is still there to use", async () => {
  await assert.rejects(loadSealedAgent(vault({ failGet: true }), memory(), OWNER, NOW), VaultReadError);
  await assert.rejects(openAgent(vault({ failGet: true }), OWNER), (error) => error.code === "VAULT_READ");
  /* A broken vault is no worse than none: the v7-3 key is used as it was, and kept. */
  const key = agent();
  const legacy = memory({ [LEGACY_AGENT_STORE]: JSON.stringify({ [OWNER]: key }) });
  assert.deepEqual(await loadSealedAgent(vault({ failGet: true }), legacy, OWNER, NOW), key);
  assert.deepEqual(legacyAgent(legacy, OWNER), key);
});

test("one wallet's unreadable record holds back only its own move", async () => {
  const key = agent();
  const other = agent(OTHER);
  const store = vault();
  const get = store.get;
  store.get = async (id) => {
    if (id === `agent:${OTHER}`) throw new Error("UnknownError");
    return get(id);
  };
  const legacy = memory({ [LEGACY_AGENT_STORE]: JSON.stringify({ [OWNER]: key, [OTHER]: other }) });
  assert.deepEqual(await loadSealedAgent(store, legacy, OWNER, NOW), key);
  assert.equal(legacyAgent(legacy, OWNER), null);
  assert.deepEqual(legacyAgent(legacy, OTHER), other);
});

test("an open key an old tab writes during the move is never erased unsealed", async () => {
  const key = agent();
  const rewritten = agent();
  const legacy = memory({ [LEGACY_AGENT_STORE]: JSON.stringify({ [OWNER]: key }) });
  const store = vault();
  const putIfAbsent = store.putIfAbsent;
  store.putIfAbsent = async (id, value) => {
    /* While this tab seals, a v7-3 tab approves a new key and keeps it in the open. */
    if (id === `agent:${OWNER}`) legacy.setItem(LEGACY_AGENT_STORE, JSON.stringify({ [OWNER]: rewritten }));
    return putIfAbsent(id, value);
  };
  await loadSealedAgent(store, legacy, OWNER, NOW);
  assert.deepEqual(legacyAgent(legacy, OWNER), rewritten);
});

test("an open copy left behind is erased whenever the sealed key opens", async () => {
  const key = agent();
  const store = vault();
  await sealAgent(store, key);
  const legacy = memory({ [LEGACY_AGENT_STORE]: JSON.stringify({ [OWNER]: key }) });
  assert.deepEqual(await loadSealedAgent(store, legacy, OWNER), key);
  assert.equal(legacy.getItem(LEGACY_AGENT_STORE), null);
});

test("with no vault, or a vault that refuses, the open key is used as it was and stays to be moved later", async () => {
  const key = agent();
  const legacy = memory({ [LEGACY_AGENT_STORE]: JSON.stringify({ [OWNER]: key }) });
  assert.deepEqual(await loadSealedAgent(null, legacy, OWNER, NOW), key);
  assert.deepEqual(await loadSealedAgent(vault({ failPut: true }), legacy, OWNER, NOW), key);
  assert.deepEqual(legacyAgent(legacy, OWNER), key);
  /* A tampered open entry is no key at all. */
  const tampered = memory({ [LEGACY_AGENT_STORE]: JSON.stringify({ [OWNER]: { ...key, address: OTHER } }) });
  assert.equal(await loadSealedAgent(vault(), tampered, OWNER, NOW), null);
  assert.equal(await loadSealedAgent(vault(), memory(), OWNER, NOW), null);
});

test("forgetting a key forgets it sealed and in the open", async () => {
  const key = agent();
  const store = vault();
  await sealAgent(store, key);
  const legacy = memory({ [LEGACY_AGENT_STORE]: JSON.stringify({ [OWNER]: key }) });
  await forgetSealedAgent(store, legacy, OWNER);
  assert.equal(await openAgent(store, OWNER), null);
  assert.equal(legacy.getItem(LEGACY_AGENT_STORE), null);
  assert.equal(await loadSealedAgent(store, legacy, OWNER), null);
});
