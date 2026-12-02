// What a trade sent from the ticket opened with lands in the trader journal's entries, by the wallet
// that sent it, and the journal shows its plan — with `RXN_JOURNAL` only. The ticket's store and the journal's run here
// for real (`tests/page-modules.mjs`); the device's storage is a map.
import assert from 'node:assert/strict';
import test from 'node:test';

import { planEntry } from '../../engine/plan.ts';

const OWNER = '0x00000000000000000000000000000000000e4a01';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Thursday 12 Nov 2026, 14:20 UTC. */
const NOW = Date.UTC(2026, 10, 12, 14, 20);
let tid = 1;
const fill = (coin, side, px, sz, time, start, dir, pnl = 0) => ({ coin, px: String(px), sz: String(sz), side, time, startPosition: String(start), dir, closedPnl: String(pnl), hash: `0x${'3'.repeat(64)}`, oid: tid, tid: tid++, crossed: true, fee: '0.5', builderFee: '0', feeToken: 'USDC' });
const FILLS = [
  fill('BTC', 'B', 96_000, 0.1, NOW - 5 * HOUR, 0, 'Open Long'),
  fill('BTC', 'A', 95_000, 0.1, NOW - 4.5 * HOUR, 0.1, 'Close Long', -100),
  fill('BTC', 'B', 94_800, 0.1, NOW - 3 * HOUR, 0, 'Open Long'),
  fill('BTC', 'A', 94_300, 0.1, NOW - 2 * HOUR, 0.1, 'Close Long', -50),
  fill('HYPE', 'A', 41, 10, NOW - HOUR, 0, 'Open Short'),
];

/** A browser's `localStorage`, in memory. */
function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k), clear: () => map.clear(), key: (i) => [...map.keys()][i] ?? null, get length() { return map.size; } };
}

test('a trade sent from the ticket lands in the journal by its wallet, beside another tab\'s, and the journal shows its plan — nothing kept without the flag', async () => {
  const store = memoryStorage();
  const was = { env: process.env.NEXT_PUBLIC_RXN_JOURNAL, storage: globalThis.localStorage };
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true, writable: true });
  try {
    const plan = { version: 1, coin: 'BTC', side: 'long', why: 'level', note: 'the retest held', price: 94_800, stop: 94_000, stopFrom: 'own', target: null, size: 0.1, lot: 0.00001, notionalUsd: 9_480, riskUsd: 100, rewardUsd: null, budgetUsd: null, budgetLeftUsd: null, madeAt: NOW - 3 * HOUR - 30_000 };
    const entry = planEntry({ coin: 'BTC', side: 'long', at: NOW - 3 * HOUR + 1_500, plan, price: 94_800, fundingHourly: 0.0000125, board: { '1h': null, '4h': null, '1d': null } });
    /* Without the flag nothing is written, nothing is read. */
    delete process.env.NEXT_PUBLIC_RXN_JOURNAL;
    const off = await import('../portfolio/journal-entries.ts?flag=off');
    off.useJournalEntries.getState().keep(OWNER, entry);
    assert.equal(store.getItem(off.ENTRIES_STORE), null, 'off: the device keeps nothing');
    assert.deepEqual(off.useJournalEntries.getState().kept, {});
    /* With it: the ticket's «sent» hands the entry on; another tab's entry already kept stays beside it. */
    process.env.NEXT_PUBLIC_RXN_JOURNAL = 'on';
    await import('../../tests/page-modules.mjs');
    const other = planEntry({ coin: 'ETH', side: 'short', at: NOW - DAY, plan: null, price: 3_600, fundingHourly: null, board: { '1h': null, '4h': null, '1d': null } });
    store.setItem(off.ENTRIES_STORE, JSON.stringify({ v: 1, wallets: { [OWNER]: [other] } }));
    const { usePlanTicket } = await import('../../components/plan/usePlanTicket.ts');
    const { entriesOf, useJournalEntries } = await import('../portfolio/journal-entries.ts');
    const { journalAccountOf, marketShelf, rowsOf } = await import('../portfolio/trader-journal.ts');
    usePlanTicket.getState().entered(entry, OWNER.toUpperCase().replace('0X', '0x'));
    const kept = useJournalEntries.getState().kept;
    assert.deepEqual(entriesOf(kept, OWNER).map((e) => e.id), [other.id, entry.id], 'by the wallet, oldest first, the other tab\'s kept');
    assert.equal(JSON.parse(store.getItem(off.ENTRIES_STORE)).wallets[OWNER].length, 2, 'on the device');
    /* The journal matches it to the trade its fills rebuild, and shows the plan it was opened with. */
    const account = journalAccountOf(FILLS, OWNER, NOW, []);
    const ready = new Set(account.own.map((o) => o.trade.id));
    const rows = rowsOf(account, ready, [], {}, marketShelf(), entriesOf(kept, OWNER));
    assert.deepEqual(rows.map((r) => [r.trade.coin, r.entry.plan?.why ?? null]), [['HYPE', null], ['BTC', 'level'], ['BTC', null]]);
  } finally {
    if (was.env === undefined) delete process.env.NEXT_PUBLIC_RXN_JOURNAL;
    else process.env.NEXT_PUBLIC_RXN_JOURNAL = was.env;
    Object.defineProperty(globalThis, 'localStorage', { value: was.storage, configurable: true, writable: true });
  }
});
