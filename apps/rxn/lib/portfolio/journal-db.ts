import { mergeOwnFunding, type OwnFunding } from '../../engine/funding.ts';
import type { Span } from '../../engine/trade-journal.ts';
import { HEARD_BYTES, HEARD_MOST, heardRoom, heardToKeep, windowOf, type HeardWindow } from './journal-heard.ts';
import { lightKept, parseKept, type JournalKept } from './journal-kept.ts';
import { fundingToKeep } from './journal-funding.ts';
import { withFunding, type KeptFunding } from './own-funding.ts';

/**
 * What the trader journal keeps in this browser's IndexedDB — a store of its own, never the page storage the
 * terminal keeps its own state in (its grids, chases, an agent's nonce), so a full journal never stops the terminal from
 * keeping its own:
 *
 * - `heard` — the seconds the trading pages heard over a short trade, one window a record; past `HEARD_MOST` windows or
 *   `HEARD_BYTES` of them the oldest go (`heardRoom`);
 * - `demo` — the Demo trades kept with their bars, by id; past `DEMO_BARS_KEPT` the older ones keep no bars;
 * - `funding` — an account's funding read and the spans it covers, by account, for the next visit; what a visit read is
 *   laid on what was kept, never over it, and past `FUNDING_ACCOUNTS_KEPT` accounts the one looked at longest ago goes;
 * - `rows` — an account's list as the last visit left it, light (no fills, no payments), by account: the next visit shows
 *   it at once and puts the fresh one in its place once read; past `ROWS_ACCOUNTS_KEPT` the oldest goes.
 *
 * Every read and write is the browser's own, off the page's thread; a read that does not come within `READ_WAIT_MS`
 * counts as none, so a page never waits on it. A browser without IndexedDB keeps nothing, and the journal says so where
 * it matters (no seconds heard, funding read again). A store another tab holds at an older version opens once that tab
 * lets go — every page lets go of its own the moment a newer one asks (`versionchange`).
 *
 * Relative imports only: `node --test` imports this module directly (`journalDbOn` takes a stand-in factory).
 */

const DB = 'rxn-journal';
const VERSION = 3;
const HEARD = 'heard';
const DEMO = 'demo';
const FUNDING = 'funding';
const ROWS = 'rows';

/** The Demo trades whose bars are kept: the newest. */
export const DEMO_BARS_KEPT = 30;
/** How long a page waits for a read before it goes on without it. */
export const READ_WAIT_MS = 1_500;
/** The accounts whose funding is kept: the person's own and the few looked up last. */
export const FUNDING_ACCOUNTS_KEPT = 6;
/** The accounts whose list is kept for the next visit. */
export const ROWS_ACCOUNTS_KEPT = 4;

/** An account's list as a visit left it: its rows (light), how far back its fills went, and when. */
export type KeptRows = Readonly<{ rows: readonly unknown[]; reach: number | null; at: number }>;

type Row = HeardWindow & Readonly<{ id: string; bytes: number }>;

const idOf = (w: HeardWindow) => `${w.place}:${w.account ?? ''}:${w.coin}:${w.openAt}`;

const done = (req: IDBRequest): Promise<unknown> =>
  new Promise((resolve) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });

/** A transaction done: whether it was written. */
const finished = (tx: IDBTransaction): Promise<boolean> =>
  new Promise((resolve) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
    tx.onabort = () => resolve(false);
  });

/** At most `ms`: past it, `fallback`. */
export const within = <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> => Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);

export type JournalDb = Readonly<{
  readHeard(): Promise<readonly HeardWindow[]>;
  keepHeard(seen: HeardWindow): Promise<void>;
  readDemo(): Promise<Readonly<Record<string, JournalKept>>>;
  /** Whether it was written: a page storage given up for it waits on that. */
  keepDemo(kept: JournalKept): Promise<boolean>;
  readFunding(account: string): Promise<KeptFunding>;
  keepFunding(account: string, kept: KeptFunding): Promise<void>;
  /** Whether this browser keeps what the page reads for the next visit. */
  keeps(): Promise<boolean>;
  /** The list the last visit left for this account, or none. */
  readRows(account: string): Promise<KeptRows | null>;
  keepRows(account: string, rows: readonly unknown[], reach: number | null, at: number): Promise<void>;
}>;

const spansOf = (v: unknown): Span[] => (Array.isArray(v) ? v.filter((s): s is Span => !!s && Number.isFinite((s as Span).from) && Number.isFinite((s as Span).to)) : []);
const fundingRowsOf = (v: unknown): OwnFunding[] =>
  Array.isArray(v)
    ? v.filter((r): r is OwnFunding => !!r && Number.isFinite((r as OwnFunding).time) && typeof (r as OwnFunding).coin === 'string' && Number.isFinite((r as OwnFunding).usdc) && Number.isFinite((r as OwnFunding).size)).map((r) => ({ time: r.time, coin: r.coin, usdc: r.usdc, size: r.size, rate: Number.isFinite(r.rate) ? r.rate : null }))
    : [];

/** The journal's store on a factory: the browser's own, or a stand-in in a test. */
export function journalDbOn(factory: () => IDBFactory | null): JournalDb {
  let opened: Promise<IDBDatabase | null> | null = null;
  const db = (): Promise<IDBDatabase | null> =>
    (opened ??= new Promise((resolve) => {
      try {
        const f = factory();
        if (!f) return resolve(null);
        const req = f.open(DB, VERSION);
        req.onupgradeneeded = () => {
          for (const [name, keyPath] of [[HEARD, 'id'], [DEMO, 'id'], [FUNDING, 'account'], [ROWS, 'account']] as const) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath });
        };
        req.onsuccess = () => {
          const d = req.result;
          /* A newer page asks for the store at a later version: this one lets go, and opens it again when next asked. */
          d.onversionchange = () => {
            d.close();
            opened = null;
          };
          resolve(d);
        };
        req.onerror = () => resolve(null);
        /* Another tab holds it at an older version: the open goes on once that tab lets go; reads give way meanwhile. */
        req.onblocked = () => {};
      } catch {
        resolve(null);
      }
    }));
  const all = async (store: string): Promise<readonly unknown[]> => {
    const d = await db();
    if (!d) return [];
    try {
      const got = await done(d.transaction(store, 'readonly').objectStore(store).getAll());
      return Array.isArray(got) ? got : [];
    } catch {
      return [];
    }
  };
  return {
    async readHeard() {
      return within((async () => (await all(HEARD)).map(windowOf).filter((w): w is HeardWindow => w !== null))(), READ_WAIT_MS, []);
    },
    async keepHeard(seen) {
      const w = heardToKeep(seen);
      if (!w) return;
      const d = await db();
      if (!d) return;
      try {
        const tx = d.transaction(HEARD, 'readwrite');
        const store = tx.objectStore(HEARD);
        const row: Row = { ...w, id: idOf(w), bytes: JSON.stringify(w).length };
        const rows = ((await done(store.getAll())) as Row[] | null) ?? [];
        const others = rows.filter((r) => r.id !== row.id).map((r) => ({ id: r.id, flatAt: r.flatAt, bytes: r.bytes }));
        const drop = new Set(heardRoom([...others, { id: row.id, flatAt: row.flatAt, bytes: row.bytes }], HEARD_MOST, HEARD_BYTES));
        for (const id of drop) if (id !== row.id) store.delete(id);
        if (!drop.has(row.id)) store.put(row);
        await finished(tx);
      } catch {
        /* Kept nothing: the journal says the seconds were not heard. */
      }
    },
    async readDemo() {
      const rows = await within(all(DEMO), READ_WAIT_MS, []);
      const out: Record<string, JournalKept> = {};
      for (const raw of rows) {
        const kept = parseKept(raw);
        if (kept?.demo) out[kept.id] = kept;
      }
      return out;
    },
    async keepDemo(kept) {
      const d = await db();
      if (!d || !kept.demo) return false;
      try {
        const tx = d.transaction(DEMO, 'readwrite');
        const store = tx.objectStore(DEMO);
        store.put(kept);
        /* The newest keep their bars; an older one keeps its facts without them. */
        const rows = (((await done(store.getAll())) as JournalKept[] | null) ?? []).filter((r) => r.id !== kept.id);
        const newer = [kept, ...rows].sort((a, b) => b.closedAt - a.closedAt);
        for (const old of newer.slice(DEMO_BARS_KEPT)) if (old.minutes?.bars.length || old.seconds?.bars.length) store.put(lightKept(old));
        return await finished(tx);
      } catch {
        /* nothing kept */
        return false;
      }
    },
    async readFunding(account) {
      const read = async (): Promise<KeptFunding> => {
        const d = await db();
        if (!d) return { rows: [], read: [] };
        try {
          const got = (await done(d.transaction(FUNDING, 'readonly').objectStore(FUNDING).get(account.toLowerCase()))) as { rows?: unknown; read?: unknown } | null;
          return got ? { rows: mergeOwnFunding([], fundingRowsOf(got.rows)), read: spansOf(got.read) } : { rows: [], read: [] };
        } catch {
          return { rows: [], read: [] };
        }
      };
      return within(read(), READ_WAIT_MS, { rows: [], read: [] });
    },
    async keepFunding(account, kept) {
      const d = await db();
      if (!d) return;
      try {
        const tx = d.transaction(FUNDING, 'readwrite');
        const store = tx.objectStore(FUNDING);
        const who = account.toLowerCase();
        /* Laid on what was kept: a visit whose read of the store came too late never takes away what an earlier one read. */
        const was = (await done(store.get(who))) as { rows?: unknown; read?: unknown } | null;
        const merged = fundingToKeep(was ? withFunding({ rows: fundingRowsOf(was.rows), read: spansOf(was.read) }, kept) : kept);
        store.put({ account: who, rows: merged.rows, read: merged.read, at: Date.now() });
        const all = (((await done(store.getAll())) as { account: string; at?: number }[] | null) ?? []).filter((r) => r.account !== who);
        for (const old of all.sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(FUNDING_ACCOUNTS_KEPT - 1)) store.delete(old.account);
        await finished(tx);
      } catch {
        /* the next visit reads it again */
      }
    },
    async readRows(account) {
      const read = async (): Promise<KeptRows | null> => {
        const d = await db();
        if (!d) return null;
        try {
          const got = (await done(d.transaction(ROWS, 'readonly').objectStore(ROWS).get(account.toLowerCase()))) as { rows?: unknown; reach?: unknown; at?: unknown } | null;
          if (!got || !Array.isArray(got.rows) || typeof got.at !== 'number') return null;
          return { rows: got.rows, reach: typeof got.reach === 'number' ? got.reach : null, at: got.at };
        } catch {
          return null;
        }
      };
      return within(read(), READ_WAIT_MS, null);
    },
    async keepRows(account, rows, reach, at) {
      const d = await db();
      if (!d) return;
      try {
        const tx = d.transaction(ROWS, 'readwrite');
        const store = tx.objectStore(ROWS);
        const who = account.toLowerCase();
        store.put({ account: who, rows, reach, at });
        const all = (((await done(store.getAll())) as { account: string; at?: number }[] | null) ?? []).filter((r) => r.account !== who);
        for (const old of all.sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(ROWS_ACCOUNTS_KEPT - 1)) store.delete(old.account);
        await finished(tx);
      } catch {
        /* the next visit waits for the fills, as before */
      }
    },
    async keeps() {
      return within(db().then((d) => d !== null), READ_WAIT_MS, false);
    },
  };
}

/** The browser's own. */
export const journalDb: JournalDb = journalDbOn(() => (typeof indexedDB === 'undefined' ? null : indexedDB));
export const readHeard = () => journalDb.readHeard();
export const keepHeard = (seen: HeardWindow) => journalDb.keepHeard(seen);
