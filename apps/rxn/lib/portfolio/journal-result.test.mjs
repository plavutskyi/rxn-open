// A closed trade's result in parts reads right in every case and every language — a perp or a HIP-3 market,
// its funding read or not — and the week's plan verdict is not shown before the funding it stands on is read.
import assert from 'node:assert/strict';
import test from 'node:test';

import { LOCALES } from '../../i18n/config.ts';
import { messagesOf } from '../../i18n/messages/index.ts';
import { translator } from '../../i18n/t.ts';
import { planEntry } from '../../engine/plan.ts';
import { parseUserFunding } from '../../engine/funding.ts';
import { fundingWhole, planVerdictSettled, resultLine, resultWords, verdictWaits } from './journal-result.ts';
import { journalAccountOf, marketShelf, mirrorOf, rowsOf } from './trader-journal.ts';

const OWNER = '0x00000000000000000000000000000000000e4a01';
const HOUR = 3_600_000;
/** Thursday 12 Nov 2026, 14:20 UTC. */
const NOW = Date.UTC(2026, 10, 12, 14, 20);
const en = translator('en', messagesOf('en'), 'journal');
const known = (coin) => !coin.includes(':');
const everyKnown = () => true;

const perp = { id: 'BTC:1', coin: 'BTC', openedAt: NOW - 3 * HOUR, closedAt: NOW - 2 * HOUR, closedPnl: 12, feeHyperliquid: 0.3, feeRyntra: 0.1, funding: -0.12 };
const hip3 = { id: 'newdex:CL:1', coin: 'newdex:CL', openedAt: NOW - 3 * HOUR, closedAt: NOW - 2 * HOUR, closedPnl: 12, feeHyperliquid: 0.3, feeRyntra: 0.1, funding: -0.12 };
/** The trades whose every hour was read: one of them, or none. */
const read = (trade) => new Set([trade.id]);
const none = new Set();

test('the result line: a perp and a HIP-3 market, each with its funding read and without — every sentence whole', () => {
  /* A perp, its funding read. */
  assert.equal(resultLine(en, perp, read(perp), 'read', known), 'PnL +$12.00 · fees −$0.40 · funding −$0.12');
  /* A perp, its funding not read this visit: no number under the word, and the word once. */
  assert.equal(resultLine(en, perp, none, 'partial', known), 'PnL +$12.00 · fees −$0.40 · funding not loaded');
  /* A HIP-3 market, once its funding is known and read: the same sentence as any perp. */
  assert.equal(resultLine(en, hip3, read(hip3), 'read', everyKnown), 'PnL +$12.00 · fees −$0.40 · funding −$0.12');
  /* A HIP-3 market, its hours not read: why, not «funding before funding». */
  assert.equal(resultLine(en, hip3, none, 'read', known), 'PnL +$12.00 · fees −$0.40 · funding of this market not given in full by Hyperliquid');
  /* While the funding is still being read: a perp says so; a HIP-3 market is never waited for. */
  assert.equal(resultLine(en, perp, none, 'reading', known), 'PnL +$12.00 · fees −$0.40 · funding loading');
  assert.equal(resultLine(en, hip3, none, 'reading', known), 'PnL +$12.00 · fees −$0.40 · funding of this market not given in full by Hyperliquid');
  /* The app's own rule: a HIP-3 market of a dex shown to give its hours whole is read and counted like a perp; another dex's says why not. */
  assert.equal(resultWords(hip3, none, 'read'), 'hip3');
  const xyz = { ...hip3, id: 'xyz:CL:1', coin: 'xyz:CL' };
  assert.equal(resultWords(xyz, none, 'read'), 'unread');
  assert.equal(resultLine(en, xyz, read(xyz), 'read'), 'PnL +$12.00 · fees −$0.40 · funding −$0.12');
  assert.equal(resultWords(perp, none, 'read'), 'unread');
  assert.equal(resultWords(perp, read(perp), 'reading'), 'funded');
});

test('a trade opened and closed in the same moment held no hour: its funding is whole, never «not loaded»', () => {
  /* Its span is empty, so the journal never asks for it (`ownFundingSpans` drops it) and it is never among `funded`. */
  const instant = { ...perp, id: 'BTC:2', openedAt: NOW - HOUR, closedAt: NOW - HOUR, funding: 0 };
  assert.equal(fundingWhole(instant, none), true);
  for (const state of ['read', 'partial', 'reading']) assert.equal(resultWords(instant, none, state, known), 'funded', state);
  assert.equal(resultLine(en, instant, none, 'read', known), 'PnL +$12.00 · fees −$0.40 · funding $0.00');
  /* On a HIP-3 market as well: no hour held, nothing left uncounted. */
  assert.equal(resultWords({ ...instant, coin: 'xyz:CL' }, none, 'read', known), 'funded');
  /* A second apart is a span: still waited for and said as it stands. */
  assert.equal(resultWords({ ...instant, closedAt: instant.openedAt + 1_000 }, none, 'read', known), 'unread');
  /* Still open: never whole by this rule. */
  assert.equal(fundingWhole({ ...instant, closedAt: null }, none), false);
});

/** The funding's own word in a language: what its funded line puts before the number, its first few letters. */
function fundingStem(locale) {
  const funded = messagesOf(locale).journal.resultLine.funded;
  const label = funded.split('·').at(-1).replace('{funding}', '').trim();
  assert.ok(label.length > 0, `${locale}: the funded line names the funding`);
  return label.slice(0, 5).toLowerCase();
}
const timesIn = (text, stem) => text.toLowerCase().split(stem).length - 1;

test('the guard: no language says «funding» twice in a result, in any case — and it would have caught the old line', () => {
  const cases = [
    [perp, read(perp), 'read', known],
    [perp, none, 'partial', known],
    [perp, none, 'reading', known],
    [hip3, read(hip3), 'read', everyKnown],
    [hip3, none, 'read', known],
    [hip3, none, 'reading', known],
  ];
  for (const locale of LOCALES) {
    const t = translator(locale, messagesOf(locale), 'journal');
    const stem = fundingStem(locale);
    const seen = new Set();
    for (const [trade, funded, state, rule] of cases) {
      const line = resultLine(t, trade, funded, state, rule);
      seen.add(line);
      assert.equal(timesIn(line, stem), 1, `${locale}: «${line}» names the funding once`);
      assert.doesNotMatch(line, /journal\.|\{|\}/, `${locale}: «${line}» — a key or a value left unfilled`);
      const words = line.split(/\s+/);
      assert.ok(words.every((w, i) => i === 0 || w !== words[i - 1] || w === '·'), `${locale}: «${line}» — a word twice in a row`);
    }
    assert.equal(seen.size, 4, `${locale}: four sentences — funded, loading, not loaded, HIP-3`);
    /* The line before the fix: the funded sentence with «before funding» in the number's place. The guard sees it. */
    const old = messagesOf(locale).journal.resultLine.funded.replace('{funding}', messagesOf(locale).journal.beforeFunding);
    assert.ok(timesIn(old, stem) >= 2, `${locale}: the guard would have caught «${old}»`);
  }
});

/* ---------------------------------------------------- the plan's verdict -- */

let tid = 1;
const raw = (o) => ({ coin: o.coin, px: String(o.px), sz: String(o.sz), side: o.side, time: o.time, startPosition: String(o.start), dir: o.dir, closedPnl: String(o.pnl ?? 0), hash: `0x${'2'.repeat(64)}`, oid: tid, tid: tid++, crossed: true, fee: '0.5', builderFee: '0', feeToken: 'USDC' });
/** A BTC long of the person's: opened at 11:20, closed at 12:20 by hand, 50 down before fees. */
const FILLS = [
  raw({ coin: 'BTC', px: 95_000, sz: 0.1, side: 'B', time: NOW - 3 * HOUR, start: 0, dir: 'Open Long' }),
  raw({ coin: 'BTC', px: 94_500, sz: 0.1, side: 'A', time: NOW - 2 * HOUR, start: 0.1, dir: 'Close Long', pnl: -50 }),
];
/** The plan pressed a second before: 35 at risk — broken past 52.5 lost. After fees the trade lost 51; with its hour's funding, 55. */
const PLAN = { version: 1, coin: 'BTC', side: 'long', why: 'level', note: '', price: 95_000, stop: 94_650, stopFrom: 'own', target: null, size: 0.1, lot: 0.00001, notionalUsd: 9_500, riskUsd: 35, rewardUsd: null, budgetUsd: null, budgetLeftUsd: null, madeAt: NOW - 3 * HOUR - 30_000 };
const ENTRIES = [planEntry({ coin: 'BTC', side: 'long', at: NOW - 3 * HOUR - 1_000, plan: PLAN, price: 95_000, fundingHourly: 0.0000125, board: { '1h': null, '4h': null, '1d': null }, checks: [] })];
const PAID = parseUserFunding([{ time: NOW - 2.5 * HOUR, hash: '0x0', delta: { type: 'funding', coin: 'BTC', usdc: '-4', szi: '0.1', fundingRate: '0.0000125', nSamples: null } }]);

const verdictOf = (account) => {
  const ready = new Set(account.own.map((o) => o.trade.id));
  const mirror = mirrorOf(account, ready, [], marketShelf(), NOW, 0, ENTRIES);
  const rows = rowsOf(account, ready, [], {}, marketShelf(), ENTRIES);
  return { kept: mirror.kept.count, broken: mirror.broken.count, settled: planVerdictSettled(rows, account.funded, account.funding, NOW, 0) };
};

test('the plan\'s verdict is not shown before the funding is read: the verdict it would show then turns once it is', () => {
  /* The fills read, the funding still being read: after fees the plan looks kept — not a verdict yet. */
  const reading = verdictOf(journalAccountOf(FILLS, OWNER, NOW, undefined, 'reading'));
  assert.deepEqual(reading, { kept: 1, broken: 0, settled: false }, 'the plan waits for its funding');
  /* Read: with its hour's funding the trade lost past 1.5× its risk — broken, and now a verdict. */
  const read = verdictOf(journalAccountOf(FILLS, OWNER, NOW, { rows: PAID, read: [{ from: NOW - 4 * HOUR, to: NOW - HOUR }] }, 'read'));
  assert.deepEqual(read, { kept: 0, broken: 1, settled: true }, 'the verdict that would have turned');
  /* Still reading, but this trade's hours were read before (kept for the tab): its verdict stands already. */
  const already = verdictOf(journalAccountOf(FILLS, OWNER, NOW, { rows: PAID, read: [{ from: NOW - 4 * HOUR, to: NOW - HOUR }] }, 'reading'));
  assert.deepEqual(already, { kept: 0, broken: 1, settled: true });
  /* Not all read this visit: the verdict on what was read, with the page's «before funding» beside it — not withheld forever. */
  assert.equal(verdictOf(journalAccountOf(FILLS, OWNER, NOW, undefined, 'partial')).settled, true);
});

test('the plan\'s verdict waits only for planned trades of this week whose funding can be read', () => {
  const account = journalAccountOf(FILLS, OWNER, NOW, undefined, 'reading');
  const ready = new Set(account.own.map((o) => o.trade.id));
  const planned = rowsOf(account, ready, [], {}, marketShelf(), ENTRIES);
  const unplanned = rowsOf(account, ready, [], {}, marketShelf());
  assert.equal(planVerdictSettled(planned, account.funded, 'reading', NOW, 0), false);
  assert.equal(planVerdictSettled(unplanned, account.funded, 'reading', NOW, 0), true, 'no plan: no verdict to wait for');
  assert.equal(planVerdictSettled(planned, account.funded, 'reading', NOW + 8 * 24 * HOUR, 0), true, 'a week later: not this week\'s');
  assert.equal(planVerdictSettled(planned, account.funded, 'reading', NOW, 0, () => false), true, 'a market whose hours are never read: not waited for');
  assert.equal(planVerdictSettled(planned, new Set(planned.map((r) => r.trade.id)), 'reading', NOW, 0), true, 'its funding read');
});

test('a plan broken by its size is a verdict at once — only a verdict that stands on the loss waits for the funding', () => {
  /* The same trade, the plan pressed for half its size: the position grew past the plan — broken whatever the funding. */
  const half = [planEntry({ coin: 'BTC', side: 'long', at: NOW - 3 * HOUR - 1_000, plan: { ...PLAN, size: 0.05, riskUsd: 100 }, price: 95_000, fundingHourly: 0.0000125, board: { '1h': null, '4h': null, '1d': null }, checks: [] })];
  const verdictWith = (account, entries) => {
    const ready = new Set(account.own.map((o) => o.trade.id));
    const mirror = mirrorOf(account, ready, [], marketShelf(), NOW, 0, entries);
    const rows = rowsOf(account, ready, [], {}, marketShelf(), entries);
    return { kept: mirror.kept.count, broken: mirror.broken.count, added: mirror.breaks.ADDED, settled: planVerdictSettled(rows, account.funded, account.funding, NOW, 0), waits: rows.map((r) => verdictWaits(r, account.funded)) };
  };
  /* The funding still being read: broken by the size, shown — not «after funding loads». The risk is wide (100), so the
     loss alone would not break it: the verdict is the size's, and no funding turns it. */
  const reading = verdictWith(journalAccountOf(FILLS, OWNER, NOW, undefined, 'reading'), half);
  assert.deepEqual(reading, { kept: 0, broken: 1, added: 1, settled: true, waits: [false] });
  /* Read: the same verdict. */
  const read = verdictWith(journalAccountOf(FILLS, OWNER, NOW, { rows: PAID, read: [{ from: NOW - 4 * HOUR, to: NOW - HOUR }] }, 'read'), half);
  assert.deepEqual({ kept: read.kept, broken: read.broken, added: read.added, settled: read.settled }, { kept: 0, broken: 1, added: 1, settled: true });
  /* The plan of the trade's own size, judged by its loss: that one still waits while the funding is read. */
  const byLoss = verdictWith(journalAccountOf(FILLS, OWNER, NOW, undefined, 'reading'), ENTRIES);
  assert.deepEqual({ settled: byLoss.settled, waits: byLoss.waits }, { settled: false, waits: [true] });
  /* Both in one week: the one that waits holds the verdict back — a verdict shown never turns. */
  const both = journalAccountOf([...FILLS, raw({ coin: 'ETH', px: 3_000, sz: 1, side: 'B', time: NOW - 5 * HOUR, start: 0, dir: 'Open Long' }), raw({ coin: 'ETH', px: 2_990, sz: 1, side: 'A', time: NOW - 4.5 * HOUR, start: 1, dir: 'Close Long', pnl: -10 })], OWNER, NOW, undefined, 'reading');
  const ethHalf = planEntry({ coin: 'ETH', side: 'long', at: NOW - 5 * HOUR - 1_000, plan: { ...PLAN, coin: 'ETH', price: 3_000, stop: 2_970, size: 0.5, riskUsd: 100 }, price: 3_000, fundingHourly: 0.00001, board: { '1h': null, '4h': null, '1d': null }, checks: [] });
  assert.equal(verdictWith(both, [...ENTRIES, ethHalf]).settled, false);
  assert.equal(verdictWith(both, [...half, ethHalf]).settled, true, 'both broken by size: nothing waits');
});
