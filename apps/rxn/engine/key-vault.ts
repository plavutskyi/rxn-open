/**
 * Where the trading key lives in the browser.
 *
 * The key is a Hyperliquid agent — a secp256k1 key WebCrypto cannot sign
 * with — so it is kept sealed: AES-GCM under a 256-bit WebCrypto key made
 * here with `extractable: false`, both in IndexedDB. The sealing key never
 * reaches page code as bytes; the sealed record is bound to its wallet, its
 * address and its end date, so a record moved to another wallet or edited does
 * not open. The key's address is derived again from the opened key, never
 * trusted from the record.
 *
 * What this protects against, said plainly: reading `localStorage` or a copy
 * of it, and tools that dump a site's stored records without the browser's key
 * object. It does not protect against a copy of the whole browser profile (the
 * browser keeps the sealing key's bytes on the same disk), a script running on
 * this page or an extension with access to the site — they can ask the page to
 * open the key just as the page does. Against those: the page's CSP and the
 * key's own limits (it trades, it never withdraws; a day, seven at most;
 * «Turn off» always shown).
 *
 * The keys v7-3 kept in `localStorage` in the open move here at the first
 * opening, with no new signature — every wallet's, not only the one connected
 * — and each open copy is erased once the vault holds it or a newer key for
 * its wallet. An open copy stays only while sealing it fails (no IndexedDB,
 * storage full, an error), is used as it is meanwhile, and moves at the next
 * opening that can. Expired or broken entries are erased.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { bytesToHex, hexToBytes, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

/** A trading key in memory: the wallet it trades for, the key, its address and when Hyperliquid stops taking it. */
export type AgentKey = Readonly<{ owner: string; key: Hex; address: string; validUntil: number }>;

/** The few things the vault needs from IndexedDB; in tests, a map. */
export type VaultStore = Readonly<{
  get(id: string): Promise<unknown>;
  put(id: string, value: unknown): Promise<void>;
  /** Keep `value` under `id` unless something is already there; return what is kept. One transaction, so two tabs agree. */
  putIfAbsent(id: string, value: unknown): Promise<unknown>;
  delete(id: string): Promise<void>;
}>;

/** The v7-3 key list in `localStorage`: wallet → key in the open. Read only to move it here. */
export const LEGACY_AGENT_STORE = "ryntra.arc.perps.agent.v1";

export type LegacyStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The vault could not be read: not the same as «no key» — a new key is never made on it. */
export class VaultReadError extends Error {
  readonly code = "VAULT_READ";
  constructor() {
    super("The browser did not read the trading key.");
  }
}

const SEAL_ID = "seal";
const RECORD_VERSION = 1;

const agentId = (owner: string) => `agent:${owner.toLowerCase()}`;

type SealedRecord = Readonly<{ v: number; owner: string; address: string; validUntil: number; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }>;

function subtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("This browser has no WebCrypto.");
  return subtle;
}

/** What the sealed bytes are bound to: a record moved to another wallet or edited fails to open. */
function boundTo(owner: string, address: string, validUntil: number): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(`ryntra.arc.perps.agent/${RECORD_VERSION}|${owner}|${address}|${validUntil}`);
}

function isCryptoKey(value: unknown): value is CryptoKey {
  return typeof CryptoKey !== "undefined" && value instanceof CryptoKey;
}

async function read(store: VaultStore, id: string): Promise<unknown> {
  try {
    return await store.get(id);
  } catch {
    throw new VaultReadError();
  }
}

/**
 * The sealing key: made once per browser profile, never extractable, kept in
 * IndexedDB as the browser's own key object. Two tabs making it at once keep
 * the same one.
 */
export async function sealingKey(store: VaultStore): Promise<CryptoKey> {
  const kept = await store.get(SEAL_ID);
  if (isCryptoKey(kept)) return kept;
  const made = await subtle().generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const winner = await store.putIfAbsent(SEAL_ID, made);
  if (!isCryptoKey(winner)) throw new Error("The browser did not keep the sealing key.");
  return winner;
}

function validKey(agent: AgentKey): boolean {
  try {
    if (typeof agent.key !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(agent.key) || !Number.isSafeInteger(agent.validUntil)) return false;
    return privateKeyToAccount(agent.key).address.toLowerCase() === String(agent.address).toLowerCase();
  } catch {
    /* A number outside the curve's order is no key. */
    return false;
  }
}

/**
 * Seal a key and return the key the vault holds for its wallet afterwards:
 * `replace` writes over whatever is there; `ifAbsent` keeps a key another tab
 * sealed meanwhile. Null when the browser cannot keep it.
 */
async function seal(store: VaultStore, agent: AgentKey, mode: "replace" | "ifAbsent"): Promise<AgentKey | null> {
  try {
    if (!validKey(agent)) return null;
    const owner = agent.owner.toLowerCase();
    const address = agent.address.toLowerCase();
    const sealKey = await sealingKey(store);
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const plain = new Uint8Array(hexToBytes(agent.key));
    const data = await subtle().encrypt({ name: "AES-GCM", iv, additionalData: boundTo(owner, address, agent.validUntil) }, sealKey, plain);
    plain.fill(0);
    const record: SealedRecord = { v: RECORD_VERSION, owner, address, validUntil: agent.validUntil, iv, data };
    if (mode === "replace") await store.put(agentId(owner), record);
    else await store.putIfAbsent(agentId(owner), record);
    return await openAgent(store, owner);
  } catch {
    return null;
  }
}

/** Seal a key into the vault and prove it opens back to the same address. False when the browser cannot keep it. */
export async function sealAgent(store: VaultStore, agent: AgentKey): Promise<boolean> {
  return (await seal(store, agent, "replace"))?.address === agent.address.toLowerCase();
}

/**
 * The key sealed for this wallet, opened — or null: none, another wallet's,
 * edited, or sealed under a key this browser lost. A vault that cannot be read
 * throws `VaultReadError`.
 */
export async function openAgent(store: VaultStore, owner: string): Promise<AgentKey | null> {
  const wallet = owner.toLowerCase();
  const record = (await read(store, agentId(wallet))) as SealedRecord | undefined;
  if (!record || typeof record !== "object" || record.v !== RECORD_VERSION || record.owner !== wallet) return null;
  if (!(record.iv instanceof Uint8Array) || !(record.data instanceof ArrayBuffer)) return null;
  const sealKey = await read(store, SEAL_ID);
  if (!isCryptoKey(sealKey)) return null;
  try {
    const plain = new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv: record.iv, additionalData: boundTo(wallet, record.address, record.validUntil) }, sealKey, record.data));
    const key = bytesToHex(plain);
    plain.fill(0);
    const agent: AgentKey = { owner: wallet, key, address: record.address, validUntil: record.validUntil };
    return validKey(agent) ? { ...agent, address: privateKeyToAccount(key).address.toLowerCase() } : null;
  } catch {
    return null;
  }
}

export async function dropAgent(store: VaultStore, owner: string): Promise<void> {
  try {
    await store.delete(agentId(owner));
  } catch {
    /* Nothing kept, nothing to drop. */
  }
}

/* ------------------------------------------------- the key in the open -- */

function readLegacy(storage: LegacyStore | null): Record<string, AgentKey> {
  try {
    const raw = storage?.getItem(LEGACY_AGENT_STORE);
    const parsed = raw ? (JSON.parse(raw) as Record<string, AgentKey>) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeLegacy(storage: LegacyStore | null, entries: Record<string, AgentKey>): void {
  try {
    if (!storage || storage.getItem(LEGACY_AGENT_STORE) === null) return;
    if (Object.keys(entries).length === 0) storage.removeItem(LEGACY_AGENT_STORE);
    else storage.setItem(LEGACY_AGENT_STORE, JSON.stringify(entries));
  } catch {
    /* Storage refused: the next opening tries again. */
  }
}

function asAgent(wallet: string, entry: AgentKey | undefined): AgentKey | null {
  if (!entry || typeof entry !== "object") return null;
  const agent: AgentKey = { owner: wallet.toLowerCase(), key: entry.key, address: String(entry.address).toLowerCase(), validUntil: entry.validUntil };
  return validKey(agent) ? agent : null;
}

/** The key v7-3 kept in the open for this wallet, if it is still a key for its own address. */
export function legacyAgent(storage: LegacyStore | null, owner: string): AgentKey | null {
  return asAgent(owner, readLegacy(storage)[owner.toLowerCase()]);
}

/** Erase this wallet's open copy; the list goes when it is empty. */
export function eraseLegacy(storage: LegacyStore | null, owner: string): void {
  const all = readLegacy(storage);
  delete all[owner.toLowerCase()];
  writeLegacy(storage, all);
}

/**
 * Move every key v7-3 kept in the open into the vault, whichever wallet it is
 * for. An entry goes once the vault holds it or a newer key for its wallet; a
 * newer open key (one an old tab approved after the move) replaces the sealed
 * one; one that cannot be sealed stays for next time; an expired or broken one
 * is erased.
 */
async function moveLegacy(store: VaultStore, legacy: LegacyStore | null, now: number): Promise<void> {
  const all = readLegacy(legacy);
  const wallets = Object.keys(all);
  if (wallets.length === 0) return;
  /* What is done with, by the key it held when read: an entry an old tab rewrites meanwhile is left for the next opening. */
  const gone = new Map<string, unknown>();
  for (const wallet of wallets) {
    const open = asAgent(wallet, all[wallet]);
    if (!open || open.validUntil <= now) {
      gone.set(wallet, all[wallet]?.key);
      continue;
    }
    try {
      const sealed = await openAgent(store, wallet);
      let kept: AgentKey | null = sealed;
      if (!sealed) kept = await seal(store, open, "ifAbsent");
      else if (sealed.address !== open.address && open.validUntil > sealed.validUntil) kept = await seal(store, open, "replace");
      if (kept !== null && (kept.address === open.address || kept.validUntil >= open.validUntil)) gone.set(wallet, open.key);
    } catch {
      /* One wallet's record unread: its open copy stays, the others move. */
    }
  }
  const current = readLegacy(legacy);
  for (const [wallet, key] of gone) if (current[wallet]?.key === key) delete current[wallet];
  writeLegacy(legacy, current);
}

/**
 * This wallet's trading key: the sealed one, the open v7-3 keys moved into the
 * vault first. With no vault, the open key is used as it is and stays for the
 * next opening to move. A vault that cannot be read throws `VaultReadError`.
 */
export async function loadSealedAgent(store: VaultStore | null, legacy: LegacyStore | null, owner: string, now: number = Date.now()): Promise<AgentKey | null> {
  if (!store) return legacyAgent(legacy, owner);
  await moveLegacy(store, legacy, now);
  try {
    return (await openAgent(store, owner)) ?? legacyAgent(legacy, owner);
  } catch (error) {
    /* A vault that will not read is no worse than none: an open key still there is used as it is. */
    const open = legacyAgent(legacy, owner);
    if (open) return open;
    throw error;
  }
}

/** Forget this wallet's key everywhere this browser kept it. */
export async function forgetSealedAgent(store: VaultStore | null, legacy: LegacyStore | null, owner: string): Promise<void> {
  if (store) await dropAgent(store, owner);
  eraseLegacy(legacy, owner);
}

/* ---------------------------------------------------------- IndexedDB -- */

const DB_NAME = "ryntra.arc.perps";
const DB_STORE = "vault";
/* A vault that does not answer (an upgrade blocked by another tab, a stuck disk) is no vault: the page says so and never waits forever. */
const VAULT_TIMEOUT_MS = 5_000;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("aborted"));
  });
}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The browser's storage did not answer.")), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

let opened: Promise<IDBDatabase> | null = null;

function database(idb: IDBFactory): Promise<IDBDatabase> {
  opened ??= within(new Promise<IDBDatabase>((resolve, reject) => {
    const req = idb.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DB_STORE)) req.result.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      /* Another tab upgrading, or the browser closing the base (site data cleared): the next call opens again. */
      db.onversionchange = () => {
        db.close();
        opened = null;
      };
      db.onclose = () => {
        opened = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("blocked"));
  }), VAULT_TIMEOUT_MS).catch((error) => {
    /* Failed or never answered: the next call opens again. */
    opened = null;
    throw error;
  });
  return opened;
}

/** The vault in this browser's IndexedDB, or null where there is none (a server, a very old browser). */
export function indexedDbVault(idb: IDBFactory | undefined = typeof indexedDB === "undefined" ? undefined : indexedDB): VaultStore | null {
  if (!idb) return null;
  const run = <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => Promise<T>): Promise<T> =>
    within(
      (async () => {
        const tx = (await database(idb)).transaction(DB_STORE, mode);
        const finished = done(tx);
        /* Awaited below; a failed request rejects first, and the transaction's own failure must not go unheard. */
        finished.catch(() => undefined);
        const result = await work(tx.objectStore(DB_STORE));
        await finished;
        return result;
      })(),
      VAULT_TIMEOUT_MS,
    );
  return {
    get: (id) => run("readonly", (store) => request(store.get(id))),
    put: (id, value) => run("readwrite", async (store) => void (await request(store.put(value, id)))),
    putIfAbsent: (id, value) =>
      run("readwrite", async (store) => {
        const kept = await request(store.get(id));
        if (kept !== undefined) return kept;
        await request(store.put(value, id));
        return value;
      }),
    delete: (id) => run("readwrite", async (store) => void (await request(store.delete(id)))),
  };
}
