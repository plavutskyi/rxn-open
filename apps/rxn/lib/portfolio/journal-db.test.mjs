import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DEMO_BARS_KEPT, FUNDING_ACCOUNTS_KEPT, journalDbOn, READ_WAIT_MS, ROWS_ACCOUNTS_KEPT } from './journal-db.ts';
import { HEARD_BYTES, HEARD_MOST } from './journal-heard.ts';

/*
 * The journal's store in this browser's IndexedDB (`journal-db.ts`), on a stand-in IndexedDB that answers as a browser's
 * does: requests that settle a moment later, a transaction that completes once its requests are done.
 */

function fakeIndexedDb() {
  const dbs = new Map();
  const counts = { puts: 0, opens: 0 };
  const request = (run) => {
    const req = { result: undefined, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      try {
        req.result = run();
        req.onsuccess?.();
      } catch {
        req.onerror?.();
      }
    });
    return req;
  };
  const database = (stores = new Map()) => {
    return {
      version: 0,
      closed: false,
      onversionchange: null,
      stores,
      close() {
        this.closed = true;
      },
      objectStoreNames: { contains: (name) => stores.has(name) },
      createObjectStore(name, { keyPath }) {
        stores.set(name, { keyPath, rows: new Map() });
      },
      transaction(name) {
        if (this.closed) throw new Error('InvalidStateError');
        const st = stores.get(name);
        const tx = { oncomplete: null, onerror: null, onabort: null };
        let timer = null;
        const touch = () => {
          clearTimeout(timer);
          timer = setTimeout(() => tx.oncomplete?.(), 2);
        };
        touch();
        const store = {
          getAll: () => (touch(), request(() => [...st.rows.values()].map((v) => structuredClone(v)))),
          get: (key) => (touch(), request(() => structuredClone(st.rows.get(key)))),
          put: (value) => (touch(), (counts.puts += 1), request(() => void st.rows.set(value[st.keyPath], structuredClone(value)))),
          delete: (key) => (touch(), request(() => void st.rows.delete(key))),
        };
        tx.objectStore = () => store;
        return tx;
      },
    };
  };
  return {
    counts,
    dbs,
    open(name, version) {
      counts.opens += 1;
      const req = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        let db = dbs.get(name);
        /* A store one page let go of is the same store when opened again: a new connection on it. */
        if (db?.closed) {
          const was = db;
          dbs.set(name, (db = database(was.stores)));
          db.version = was.version;
        }
        if (!db) dbs.set(name, (db = database()));
        req.result = db;
        if (db.version < version) {
          db.version = version;
          req.onupgradeneeded?.();
        }
        req.onsuccess?.();
      });
      return req;
    },
  };
}

const T = Date.UTC(2026, 10, 27, 10, 0);
const window = (i, bars = 60) => ({ coin: 'SOL', place: 'demo', account: null, openAt: T + i * 600_000, flatAt: T + i * 600_000 + 120_000, bars: Array.from({ length: bars }, (_, k) => [T + i * 600_000 + k * 1_000, 100, 101, 99, 100, 2]), levels: [] });

test('heard windows: past HEARD_MOST the oldest go; never past HEARD_BYTES in all', async () => {
  const db = journalDbOn(() => fakeIndexedDb());
  for (let i = 0; i < HEARD_MOST + 6; i += 1) await db.keepHeard(window(i));
  const kept = await db.readHeard();
  assert.equal(kept.length, HEARD_MOST);
  assert.equal(Math.min(...kept.map((w) => w.openAt)), T + 6 * 600_000, 'the oldest six went');
  /* Long windows of seconds: the size keeps them under the ceiling, whatever their count. */
  const big = journalDbOn(() => fakeIndexedDb());
  for (let i = 0; i < 30; i += 1) await big.keepHeard({ ...window(i, 900), flatAt: T + i * 600_000 + 600_000 });
  const bytes = (await big.readHeard()).reduce((a, w) => a + JSON.stringify(w).length, 0);
  assert.ok(bytes <= HEARD_BYTES, `${bytes} characters`);
});

test('Demo trades: the newest DEMO_BARS_KEPT keep their bars, the older keep their facts without them', async () => {
  const db = journalDbOn(() => fakeIndexedDb());
  const kept = (i) => ({ v: 1, id: `SOL:long:${T + i * 600_000}`, coin: 'SOL', side: 'long', openedAt: T + i * 600_000, closedAt: T + i * 600_000 + 60_000, demo: true, fills: [{ t: T + i * 600_000, px: 100, sz: 1, side: 'buy', fee: 0.05 }, { t: T + i * 600_000 + 60_000, px: 101, sz: 1, side: 'sell', fee: 0.05 }], feeRxn: 0, funding: [], fundingRead: true, sums: null, end: 'close', levels: [], levelsKnown: false, minutes: { interval: '1m', grain: 60_000, bars: [[T + i * 600_000, 100, 101, 99, 100]] }, seconds: null, drawn: null, plan: null, market: null, slippageUsd: null, way: null, savedAt: T });
  for (let i = 0; i < DEMO_BARS_KEPT + 5; i += 1) assert.equal(await db.keepDemo(kept(i)), true, 'written');
  assert.equal(await journalDbOn(() => null).keepDemo(kept(0)), false, 'no IndexedDB: not written, and the caller knows');
  const all = Object.values(await db.readDemo());
  assert.equal(all.length, DEMO_BARS_KEPT + 5, 'every trade stays');
  assert.equal(all.filter((k) => k.minutes).length, DEMO_BARS_KEPT, 'only the newest keep their bars');
  assert.ok(all.filter((k) => !k.minutes).every((k) => k.openedAt < T + 5 * 600_000), 'the oldest gave theirs up');
});

test('funding read: kept for the next visit by account, read back as kept', async () => {
  const db = journalDbOn(() => fakeIndexedDb());
  const me = '0x' + '7a'.repeat(20);
  await db.keepFunding(me, { rows: [{ time: T, coin: 'BTC', usdc: -0.01, size: 1, rate: 0.00001 }], read: [{ from: T - 3_600_000, to: T + 60_000 }] });
  const back = await db.readFunding(me.toUpperCase().replace('0X', '0x'));
  assert.deepEqual(back.rows, [{ time: T, coin: 'BTC', usdc: -0.01, size: 1, rate: 0.00001 }]);
  assert.deepEqual(back.read, [{ from: T - 3_600_000, to: T + 60_000 }]);
  assert.deepEqual(await db.readFunding('0x' + '5c'.repeat(20)), { rows: [], read: [] }, 'another account: nothing');
});

test('a store that never opens: the page reads none within READ_WAIT_MS and goes on; none at all — none, at once', async () => {
  const stuck = journalDbOn(() => ({ open: () => ({}) }));
  const at = Date.now();
  assert.deepEqual(await stuck.readHeard(), []);
  assert.deepEqual(await stuck.readDemo(), {});
  assert.deepEqual(await stuck.readFunding('0x' + '7a'.repeat(20)), { rows: [], read: [] }, 'the list never waits on the store');
  assert.ok(Date.now() - at < 3 * READ_WAIT_MS + 500);
  const none = journalDbOn(() => null);
  assert.deepEqual(await none.readHeard(), []);
  assert.deepEqual(await none.readDemo(), {});
  await none.keepHeard(window(1));
});

test('funding kept: a visit lays its read on what was kept — a read of the store that came too late never takes it away', async () => {
  const db = journalDbOn(() => fakeIndexedDb());
  const me = '0x' + '7a'.repeat(20);
  const row = (time, coin = 'BTC') => ({ time, coin, usdc: -0.01, size: 1, rate: null });
  await db.keepFunding(me, { rows: [row(T - 3_600_000), row(T)], read: [{ from: T - 7_200_000, to: T + 60_000 }] });
  /* The next visit read the store too late (none), read only the newest hour, and keeps that. */
  await db.keepFunding(me, { rows: [row(T + 3_600_000)], read: [{ from: T + 3_000_000, to: T + 3_660_000 }] });
  const back = await db.readFunding(me);
  assert.deepEqual(back.rows.map((r) => r.time), [T - 3_600_000, T, T + 3_600_000], 'both visits: rows');
  assert.deepEqual(back.read, [{ from: T - 7_200_000, to: T + 60_000 }, { from: T + 3_000_000, to: T + 3_660_000 }], 'both visits: spans');
});

test('funding kept for the last FUNDING_ACCOUNTS_KEPT accounts looked at: the one looked at longest ago goes', async () => {
  const fake = fakeIndexedDb();
  const db = journalDbOn(() => fake);
  const who = (i) => '0x' + String(i).padStart(2, '0').repeat(20);
  for (let i = 0; i < FUNDING_ACCOUNTS_KEPT + 3; i += 1) {
    await db.keepFunding(who(i), { rows: [{ time: T, coin: 'BTC', usdc: -0.01, size: 1, rate: null }], read: [{ from: T - 1, to: T + 1 }] });
    await new Promise((r) => setTimeout(r, 3));
  }
  const kept = [];
  for (let i = 0; i < FUNDING_ACCOUNTS_KEPT + 3; i += 1) if ((await db.readFunding(who(i))).rows.length) kept.push(i);
  assert.deepEqual(kept, Array.from({ length: FUNDING_ACCOUNTS_KEPT }, (_, k) => k + 3), 'the newest kept, the first three gone');
});

test('Demo: an older trade that gave up its bars is not written again on every save', async () => {
  const fake = fakeIndexedDb();
  const db = journalDbOn(() => fake);
  const kept = (i) => ({ v: 1, id: `SOL:long:${T + i * 600_000}`, coin: 'SOL', side: 'long', openedAt: T + i * 600_000, closedAt: T + i * 600_000 + 60_000, demo: true, fills: [{ t: T + i * 600_000, px: 100, sz: 1, side: 'buy', fee: 0.05 }, { t: T + i * 600_000 + 60_000, px: 101, sz: 1, side: 'sell', fee: 0.05 }], feeRxn: 0, funding: [], fundingRead: true, sums: null, end: 'close', levels: [], levelsKnown: false, minutes: { interval: '1m', grain: 60_000, bars: [[T + i * 600_000, 100, 101, 99, 100]] }, seconds: null, drawn: null, plan: null, market: null, slippageUsd: null, way: null, savedAt: T });
  for (let i = 0; i < DEMO_BARS_KEPT + 10; i += 1) await db.keepDemo(kept(i));
  const before = fake.counts.puts;
  await db.keepDemo(kept(DEMO_BARS_KEPT + 10));
  assert.equal(fake.counts.puts - before, 2, 'the new trade and the one that just fell past the newest; none of the ten already light');
});

test('a newer page asks for the store: this one lets go at once and opens it again when next asked; a store another tab blocks opens once it lets go', async () => {
  const fake = fakeIndexedDb();
  const db = journalDbOn(() => fake);
  const me = '0x' + '7a'.repeat(20);
  assert.equal(await db.keeps(), true);
  const open = fake.dbs.get('rxn-journal');
  assert.equal(typeof open.onversionchange, 'function');
  open.onversionchange();
  assert.equal(open.closed, true, 'let go of at once');
  await db.keepFunding(me, { rows: [], read: [{ from: T, to: T + 1 }] });
  assert.equal(fake.counts.opens, 2, 'opened again when next asked');
  assert.deepEqual((await db.readFunding(me)).read, [{ from: T, to: T + 1 }]);
  /* Blocked first, then let go: the open goes on, never «no store» until the page is reloaded. */
  const blocked = fakeIndexedDb();
  const late = journalDbOn(() => ({
    open(name, version) {
      const req = blocked.open(name, version);
      const real = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      req.onupgradeneeded = () => {
        real.result = req.result;
        real.onupgradeneeded?.();
      };
      req.onsuccess = () => {
        real.result = req.result;
        real.onblocked?.();
        setTimeout(() => real.onsuccess?.(), 30);
      };
      return real;
    },
  }));
  await late.keepFunding(me, { rows: [], read: [{ from: T, to: T + 2 }] });
  assert.deepEqual((await late.readFunding(me)).read, [{ from: T, to: T + 2 }]);
  assert.equal(await journalDbOn(() => null).keeps(), false, 'no IndexedDB: nothing kept, and the page says so');
});

test('the list a visit left: read back for the next one at once, by account; the last ROWS_ACCOUNTS_KEPT looked at', async () => {
  const db = journalDbOn(() => fakeIndexedDb());
  const who = (i) => '0x' + String(i).padStart(2, '0').repeat(20);
  const rows = [{ id: 'SOL:long:1', closedAt: T, net: 1.5 }];
  assert.equal(await db.readRows(who(0)), null, 'nothing kept yet');
  await db.keepRows(who(0).toUpperCase().replace('0X', '0x'), rows, T - 86_400_000, T);
  assert.deepEqual(await db.readRows(who(0)), { rows, reach: T - 86_400_000, at: T });
  for (let i = 1; i <= ROWS_ACCOUNTS_KEPT + 1; i += 1) {
    await db.keepRows(who(i), rows, null, T + i);
    await new Promise((r) => setTimeout(r, 3));
  }
  assert.equal(await db.readRows(who(0)), null, 'the one looked at longest ago went');
  assert.equal(await db.readRows(who(1)), null);
  assert.ok(await db.readRows(who(ROWS_ACCOUNTS_KEPT + 1)));
  assert.equal(await journalDbOn(() => null).readRows(who(1)), null, 'no IndexedDB: none, at once');
});
