// The trader journal's reads and keeping — the account's own trades from one `userFills`, the market then read
// once a span, the news archive's headlines, the person's own line on the device — and every figure the engine's.
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

import { planEntry, weekBounds } from '../../engine/plan.ts';
import { ENTRY, journalOf, journalMirror } from '../../engine/trade-journal.ts';
import { TREND_FRAME_MS } from '../../engine/trend.ts';
import { folderStore, REPO_DIR } from '../news/store.ts';
import { SOURCE_HOSTS, sourceHref } from '../news/source-hosts.ts';
import { headlinesOf, HEADLINES_DAYS, serveHeadlines } from './headlines.ts';
import { ENTRIES_KEPT, entriesOf, parseEntries, withEntry } from './journal-entries.ts';
import { NOTES_KEPT, notesOf, parseNotes, withNote } from './journal-notes.ts';
import { FILLS_SERVED, FUNDING_SETTLE_MS, fundingKeptText, gapOf, headlineHref, JOURNAL_DAYS, JOURNAL_STEP, journalAccountOf, MARKET_KEPT_CHARS, marketOf, marketShelf, mirrorOf, parseFundingKept, parseHeadlines, parseShelf, readJournalAccount, readMarketFor, readOwnFunding, rowsOf, shelfText, wantedTrades, weekUnfunded } from './trader-journal.ts';
import { BUDGET } from '../market/info.ts';

const OWNER = '0x00000000000000000000000000000000000e4a01';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Thursday 12 Nov 2026, 14:20 UTC. */
const NOW = Date.UTC(2026, 10, 12, 14, 20);
/** The Guard's stops: each its own order, its own cloid. */
const GUARD = (n) => '0x72786e6775617264' + '00'.repeat(7) + String(n).padStart(2, '0');
const CHASE = '0x72786e6368617365' + '22'.repeat(7) + '00';

let tid = 1;
const raw = (o) => ({ coin: o.coin ?? 'BTC', px: String(o.px), sz: String(o.sz), side: o.side, time: o.time, startPosition: String(o.start ?? 0), dir: o.dir, closedPnl: String(o.pnl ?? 0), hash: `0x${'2'.repeat(64)}`, oid: o.oid ?? tid, tid: tid++, crossed: true, fee: '0.5', builderFee: '0', feeToken: 'USDC', ...(o.cloid ? { cloid: o.cloid } : {}) });
const open = (coin, side, px, sz, time, cloid) => raw({ coin, px, sz, side: side === 'long' ? 'B' : 'A', time, start: 0, dir: side === 'long' ? 'Open Long' : 'Open Short', cloid });
const close = (coin, side, px, sz, time, pnl, cloid) => raw({ coin, px, sz, side: side === 'long' ? 'A' : 'B', time, start: side === 'long' ? sz : -sz, dir: side === 'long' ? 'Close Long' : 'Close Short', pnl, cloid });

const FILLS = [
  open('BTC', 'long', 96_000, 0.1, NOW - 5 * HOUR),
  close('BTC', 'long', 95_000, 0.1, NOW - 4.5 * HOUR, -100, GUARD(1)),
  open('BTC', 'long', 95_500, 0.1, NOW - 4 * HOUR),
  close('BTC', 'long', 94_500, 0.1, NOW - 3.5 * HOUR, -100, GUARD(2)),
  open('BTC', 'long', 94_800, 0.1, NOW - 3 * HOUR),
  close('BTC', 'long', 94_300, 0.1, NOW - 2 * HOUR, -50),
  /* A chase's: an algorithm's trade, not the person's hands. */
  open('ETH', 'long', 3_600, 1, NOW - 6 * HOUR, CHASE),
  close('ETH', 'long', 3_650, 1, NOW - 5 * HOUR, 50),
  /* Older than the journal reaches. */
  open('SOL', 'short', 190, 10, NOW - 40 * DAY),
  close('SOL', 'short', 180, 10, NOW - 39 * DAY, 100),
  /* Still open. */
  open('HYPE', 'short', 41, 10, NOW - HOUR),
];

test('the account: its own trades of the last 30 days, newest first; the Guard\'s closes; a replay for each closed one', () => {
  const account = journalAccountOf(FILLS, OWNER.toUpperCase().replace('0X', '0x'), NOW);
  assert.equal(JOURNAL_DAYS, 30);
  assert.deepEqual(
    account.own.map((o) => [o.trade.coin, o.trade.side, o.trade.openedAt]),
    [
      ['HYPE', 'short', NOW - HOUR],
      ['BTC', 'long', NOW - 3 * HOUR],
      ['BTC', 'long', NOW - 4 * HOUR],
      ['BTC', 'long', NOW - 5 * HOUR],
    ],
  );
  assert.equal(account.exits.length, 2);
  assert.deepEqual(account.exits.map((e) => [e.coin, e.side]), [['BTC', 'long'], ['BTC', 'long']]);
  /* Every closed trade of its own has its replay, the one still open none (replays are for closed trades). */
  assert.deepEqual(
    account.own.map((o) => account.replays.get(o.trade.id)?.closedAt ?? null),
    [null, NOW - 2 * HOUR, NOW - 3.5 * HOUR, NOW - 4.5 * HOUR],
  );
  assert.equal(account.capped, false);
  assert.equal(journalAccountOf({ error: 'x' }, OWNER, NOW), null, 'an answer that is not a list: unread');
});

test('what a step asks the market for: this week\'s trades, whatever their place, and the newest shown', () => {
  const account = journalAccountOf(FILLS, OWNER, NOW);
  assert.equal(JOURNAL_STEP, 10);
  assert.equal(wantedTrades(account.own, 1, NOW, 0).length, 4, 'every trade is this week\'s');
  const lastWeek = weekBounds(NOW, 0).since - DAY;
  const old = journalAccountOf([open('BTC', 'long', 90_000, 0.1, lastWeek - HOUR), close('BTC', 'long', 91_000, 0.1, lastWeek, 100), ...FILLS], OWNER, NOW);
  assert.equal(old.own.length, 5);
  assert.deepEqual(wantedTrades(old.own, 1, NOW, 0).map((o) => o.trade.openedAt), [NOW - HOUR, NOW - 3 * HOUR, NOW - 4 * HOUR, NOW - 5 * HOUR], 'last week\'s waits for «More»');
  assert.equal(wantedTrades(old.own, 5, NOW, 0).length, 5);
});

/** A trending series of closed candles before `at`, Hyperliquid's shape. */
function candleBody(frame, from, to, end, step) {
  const ms = TREND_FRAME_MS[frame];
  const out = [];
  for (let t = Math.ceil(from / ms) * ms; t <= to; t += ms) {
    const k = (to - t) / ms;
    const o = end - step * k;
    const c = o + step;
    out.push({ t, T: t + ms - 1, s: 'BTC', i: frame, o: String(o), c: String(c), h: String(Math.max(o, c) + 5), l: String(Math.min(o, c) - 5), v: '1', n: 1 });
  }
  return out;
}

test('the market then: each span read once a visit, whoever asks; a read that fails is not kept and is asked again', async () => {
  const account = journalAccountOf(FILLS, OWNER, NOW);
  const asked = [];
  let fail = false;
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body.type === 'candleSnapshot' ? `${body.type} ${body.req.coin} ${body.req.interval}` : `${body.type} ${body.coin}`);
    if (fail) return new Response('{}', { status: 500 });
    if (body.type === 'candleSnapshot') return Response.json(candleBody(body.req.interval, body.req.startTime, body.req.endTime, 90_000, -40));
    return Response.json([{ coin: body.coin, time: Math.floor(NOW / HOUR) * HOUR - 2 * HOUR, fundingRate: '0.0000125', premium: '0' }]);
  };
  const shelf = marketShelf();
  assert.equal(await readMarketFor(account.own, shelf, fetchImpl), true);
  /* Two markets: three frames each — the BTC trades hours apart read as one span — and one span of funding each. */
  assert.deepEqual(asked.sort(), ['candleSnapshot BTC 1d', 'candleSnapshot BTC 1h', 'candleSnapshot BTC 4h', 'candleSnapshot HYPE 1d', 'candleSnapshot HYPE 1h', 'candleSnapshot HYPE 4h', 'fundingHistory BTC', 'fundingHistory HYPE']);
  asked.length = 0;
  assert.equal(await readMarketFor(account.own.slice(1), shelf, fetchImpl), true);
  assert.deepEqual(asked, [], 'read once a visit');
  const market = marketOf(shelf, ['BTC', 'HYPE'], [{ id: 'hl-news', at: NOW - 3 * HOUR - 60_000, market: 'BTC', title: 'A', href: '/news/hl-news', sources: [] }]);
  assert.ok(market.candles.BTC['1h'].length > ENTRY.trendBars);
  const rows = journalOf({ trades: account.own, market, exits: account.exits });
  const last = rows[1].entry;
  assert.deepEqual([last.trend['1h']?.way, last.trend['4h']?.way, last.trend['1d']?.way], ['down', 'down', 'down']);
  assert.deepEqual(last.checks, ['AGAINST_TREND', 'REENTRY_AFTER_GUARD']);
  assert.deepEqual(last.news, ['hl-news']);
  const mirror = journalMirror(rows, account.exits, NOW, 0);
  assert.deepEqual([mirror.closed.count, mirror.open, mirror.trend.against.count, mirror.afterGuard.count], [3, 1, 3, 1]);
  /* A market that does not answer: not kept, said, asked again next time. */
  fail = true;
  const other = marketShelf();
  assert.equal(await readMarketFor(account.own, other, fetchImpl), false);
  assert.equal(marketOf(other, ['BTC'], []).candles.BTC['1h'].length, 0);
  const blank = journalOf({ trades: account.own, market: marketOf(other, ['BTC', 'HYPE'], []) });
  assert.deepEqual(blank[1].entry.trend, { '1h': null, '4h': null, '1d': null }, 'not read — never flat');
  fail = false;
  asked.length = 0;
  assert.equal(await readMarketFor(account.own, other, fetchImpl), true);
  assert.equal(asked.length, 8);
});

test('the market read is kept for the tab: read back whole, it asks nothing again — an hour not settled yet is asked again', async () => {
  const account = journalAccountOf(FILLS, OWNER, NOW);
  const asked = [];
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body.type);
    if (body.type === 'candleSnapshot') return Response.json(candleBody(body.req.interval, body.req.startTime, body.req.endTime, 90_000, -40));
    return Response.json([]);
  };
  /* Read at the moment of the last entry: its hour's funding is not settled. */
  const shelf = marketShelf();
  assert.equal(await readMarketFor(account.own, shelf, fetchImpl, NOW - HOUR), true);
  const text = shelfText(shelf);
  assert.ok(text && text.length < MARKET_KEPT_CHARS);
  const back = parseShelf(text);
  assert.deepEqual([...back.candles.keys()].sort(), [...shelf.candles.keys()].sort());
  assert.deepEqual(back.candles.get('BTC|1h'), shelf.candles.get('BTC|1h'));
  asked.length = 0;
  assert.equal(await readMarketFor(account.own, back, fetchImpl, NOW), true);
  assert.deepEqual(asked, ['fundingHistory'], 'the candles never again; the funding of the hour not settled then, once more');
  asked.length = 0;
  await readMarketFor(account.own, back, fetchImpl, NOW);
  assert.deepEqual(asked, [], 'settled now: kept');
  /* What the tab kept, read back defensively. */
  for (const bad of [null, '', 'nope', '{"v":2}', JSON.stringify({ v: 1, candles: { 'BTC|5m': { rows: [], read: [] } } })]) assert.equal(parseShelf(bad).candles.size, 0);
  const damaged = parseShelf(JSON.stringify({ v: 1, candles: { 'BTC|1h': { rows: [{ t: 1, o: 1, h: 2, l: 0.5, c: 1 }, { t: 'x' }], read: [{ from: 0, to: 1 }, { from: 'a' }] } }, funding: { BTC: { rows: [{ t: 1, rate: 0.0001 }, { t: 2 }], read: [] } } }));
  assert.deepEqual(damaged.candles.get('BTC|1h'), { rows: [{ t: 1, o: 1, h: 2, l: 0.5, c: 1 }], read: [{ from: 0, to: 1 }] });
  assert.deepEqual(damaged.funding.get('BTC').rows, [{ t: 1, rate: 0.0001 }]);
  assert.equal(parseShelf('x'.repeat(MARKET_KEPT_CHARS + 1)).candles.size, 0);
});

test('the archive\'s answer, checked: a headline not whole is dropped; a link goes only to its page or to a source on the list', () => {
  const good = { id: 'what-a-trade-costs-on-rxn', at: NOW, market: null, title: 'What a trade costs', href: '/news/what-a-trade-costs-on-rxn', sources: [{ name: 'Hyperliquid docs', url: 'https://hyperliquid.gitbook.io/x' }, { name: 'bad', url: 'javascript:alert(1)' }] };
  const text = { ...good, href: null };
  assert.deepEqual(parseHeadlines({ headlines: [good, { ...good, id: 'Bad Id' }, { ...good, href: 'https://elsewhere.example' }, { ...good, at: 'now' }, { ...good, title: '' }] }), [
    { ...good, sources: [good.sources[0], { name: 'bad', url: null }] },
    { ...text, sources: [good.sources[0], { name: 'bad', url: null }] },
  ]);
  for (const bad of [null, {}, { headlines: 'x' }]) assert.equal(parseHeadlines(bad), null);
  /* The title: its own page on the site only, in any language — never another host, however it is written. */
  for (const href of ['/news/x-1', '/uk/news/x-1']) assert.equal(headlineHref(href), href);
  for (const href of ['//evil.example/news/x', '///evil.example', '/\\evil.example', 'https://rxn.gg/news/x', 'http://rxn.gg/news/x', 'javascript:alert(1)', '/news/x?y', '/news/', '/blog/x', '/news/x/../../evil', ' /news/x', null, 7]) assert.equal(headlineHref(href), null, String(href));
  /* A source: https on RXN News's own list, nothing else; off the list it is its name alone. */
  assert.equal(sourceHref('https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany'), 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany');
  assert.equal(sourceHref('https://rxn.gg/news/x'), 'https://rxn.gg/news/x');
  for (const url of ['//www.sec.gov/x', 'http://www.sec.gov/x', 'https://evil.example/x', 'https://www.sec.gov.evil.example/x', 'https://evil.example/https://www.sec.gov', 'https://user:pw@www.sec.gov/x', 'https://www.sec.gov:8443/x', 'javascript:alert(1)', 'data:text/html,x', 'HTTPS://evil.example', 'https://www.sec.gov/a b', '', null, {}]) assert.equal(sourceHref(url), null, String(url));
  const parsed = parseHeadlines({ headlines: [{ ...good, href: '//evil.example/news/x', sources: [{ name: 'Elsewhere', url: '//evil.example' }, { name: 'Plain http', url: 'http://www.bls.gov/x' }, { name: 'SEC EDGAR', url: 'https://www.sec.gov/x' }] }] });
  assert.deepEqual(parsed[0].href, null, 'a protocol-relative page is no link: the title as text');
  assert.deepEqual(parsed[0].sources, [{ name: 'Elsewhere', url: null }, { name: 'Plain http', url: null }, { name: 'SEC EDGAR', url: 'https://www.sec.gov/x' }]);
});

test('the list of sources holds every host the archive and the editor cite: no real source loses its link', async () => {
  const articles = await folderStore(REPO_DIR).articles();
  assert.ok(articles.length > 0);
  for (const a of articles) for (const src of a.sources) assert.ok(sourceHref(src.url) !== null, `${a.slug}: ${src.url}`);
  /* The editor writes its sources' addresses in its own code: each of their hosts is on the list. */
  const editor = new URL('../editor/', import.meta.url);
  if (existsSync(editor)) {
    for (const name of readdirSync(editor).filter((n) => n.endsWith('.ts'))) {
      for (const [, host] of readFileSync(new URL(name, editor), 'utf8').matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/g)) assert.ok(SOURCE_HOSTS.has(host), `lib/editor/${name}: ${host}`);
    }
  }
});

/** A plan as the ticket's engine makes it (`makePlan`), for a long on BTC. */
const planOf = (at, riskUsd) => ({ version: 1, coin: 'BTC', side: 'long', why: 'level', note: 'the retest held', price: 94_800, stop: 94_000, stopFrom: 'own', target: null, size: 0.1, lot: 0.00001, notionalUsd: 9_480, riskUsd, rewardUsd: null, budgetUsd: null, budgetLeftUsd: null, madeAt: at - 30_000 });
const pressed = (at, riskUsd) => planEntry({ coin: 'BTC', side: 'long', at, plan: planOf(at, riskUsd), price: 94_800, fundingHourly: 0.0000125, board: { '1h': null, '4h': null, '1d': null }, checks: [] });

test('the plans: what the ticket kept at the press, by wallet, read back whole — a damaged one never', () => {
  const entry = pressed(NOW - 3 * HOUR + 1_500, 100);
  const kept = withEntry({}, OWNER.toUpperCase().replace('0X', '0x'), entry);
  assert.deepEqual(entriesOf(kept, OWNER), [entry]);
  assert.deepEqual(entriesOf(kept, '0x' + '1'.repeat(40)), [], 'another wallet\'s: none');
  assert.deepEqual(entriesOf(kept, null), []);
  assert.deepEqual(parseEntries(JSON.stringify({ v: 1, wallets: kept })), kept, 'read back whole');
  assert.deepEqual(withEntry(kept, OWNER, entry), kept, 'the same entry once');
  assert.deepEqual(withEntry(kept, 'not a wallet', entry), kept);
  assert.deepEqual(withEntry(kept, OWNER, { ...entry, coin: 'BTC<script>' }), kept, 'an entry the engine would not read back is not kept');
  for (const bad of [null, '', 'nope', '{"v":2,"wallets":{}}', JSON.stringify({ v: 1, wallets: [] })]) assert.deepEqual(parseEntries(bad), {}, String(bad));
  const damaged = parseEntries(JSON.stringify({ v: 1, wallets: { [OWNER]: [entry, { ...entry, at: 'now' }, { ...entry, plan: { version: 9 } }], 'not-a-wallet': [entry] } }));
  assert.deepEqual(damaged, { [OWNER]: [entry] });
  let many = {};
  for (let i = 0; i < ENTRIES_KEPT + 3; i += 1) many = withEntry(many, OWNER, pressed(NOW - (ENTRIES_KEPT + 3 - i) * HOUR, 100));
  assert.equal(entriesOf(many, OWNER).length, ENTRIES_KEPT, 'past the most, the oldest goes');
  assert.equal(entriesOf(many, OWNER)[0].at, NOW - (ENTRIES_KEPT) * HOUR);
});

test('the journal takes each trade\'s plan from what the ticket kept at the press: kept and broken alike, a loss as a gain', () => {
  const account = journalAccountOf(FILLS, OWNER, NOW);
  const ready = new Set(account.own.map((o) => o.trade.id));
  /* The third BTC long, closed by hand at a loss within its risk; the second, closed by the Guard past what it risked. */
  const entries = [pressed(NOW - 3 * HOUR + 1_500, 100), pressed(NOW - 4 * HOUR - 2_000, 20)];
  const rows = rowsOf(account, ready, [], {}, marketShelf(), entries);
  assert.deepEqual(
    rows.map((r) => [r.trade.openedAt, r.entry.plan?.riskUsd ?? null, r.entry.at]),
    [
      [NOW - HOUR, null, NOW - HOUR],
      [NOW - 3 * HOUR, 100, entries[0].at],
      [NOW - 4 * HOUR, 20, entries[1].at],
      [NOW - 5 * HOUR, null, NOW - 5 * HOUR],
    ],
  );
  assert.equal(rows[1].entry.plan.why, 'level');
  assert.ok(rows.every((r) => r.trade.net < 0 || r.trade.closedAt === null), 'every closed trade here lost: each is shown all the same');
  const mirror = mirrorOf(account, ready, [], marketShelf(), NOW, () => 0, entries);
  assert.equal(mirror.kept.count, 1);
  assert.equal(mirror.broken.count, 1);
  assert.ok(mirror.kept.netUsd < 0 && mirror.broken.netUsd < 0, 'a plan kept may still lose: its net as it is');
  const none = mirrorOf(account, ready, [], marketShelf(), NOW, () => 0);
  assert.equal(none.kept.count + none.broken.count, 0, 'no plans kept on the device: no plan counted');
  /* Without the entries, the same rows rebuilt from the fills: no plan anywhere. */
  assert.ok(rowsOf(account, ready, [], {}, marketShelf()).every((r) => r.entry.plan === null));
});

test('the archive: rxn.gg/news\'s live articles of the last weeks, each with its sources — fixtures and drafts never; off — 404', async () => {
  const store = folderStore(REPO_DIR);
  const articles = await store.articles();
  const at = new Date(Date.parse('2026-11-13T12:00:00Z'));
  const headlines = headlinesOf(articles, at);
  assert.ok(headlines.length > 0);
  for (const h of headlines) {
    assert.match(h.id, /^[a-z0-9-]+$/);
    assert.ok(h.sources.length > 0, `${h.id}: a headline stands on its sources`);
    assert.ok(h.at <= at.getTime() && h.at >= at.getTime() - HEADLINES_DAYS * DAY);
    assert.equal(h.href, `/news/${h.id}`);
  }
  assert.deepEqual(headlinesOf(articles, new Date(Date.parse('2027-03-01T00:00:00Z'))), [], 'older than the journal reaches: none');
  assert.deepEqual(headlinesOf(articles.map((a) => ({ ...a, fixture: true })), at), []);
  assert.deepEqual(headlinesOf(articles.map((a) => ({ ...a, status: 'draft' })), at), []);
  const deps = { store: () => store, now: () => at, drafts: false, dev: false };
  const off = await serveHeadlines(deps, false, null);
  assert.equal(off.status, 404);
  const on = await serveHeadlines(deps, true, 'uk');
  assert.equal(on.status, 200);
  const body = await on.json();
  assert.equal(body.headlines.length, headlines.length);
  assert.deepEqual(parseHeadlines(body).map((h) => h.id), headlines.map((h) => h.id), 'what the route says, the page reads whole');
  const down = await serveHeadlines({ ...deps, store: () => { throw new Error('down'); } }, true, null);
  assert.equal(down.status, 503);
});

test('the person\'s line: one a trade, by wallet, on the device — read back whole or not at all; empty takes it away', () => {
  const id = `BTC:long:${NOW}`;
  let kept = withNote({}, OWNER.toUpperCase().replace('0X', '0x'), id, '  waited for the retest\nthen went in  ', NOW);
  assert.deepEqual(notesOf(kept, OWNER), { [id]: 'waited for the retest then went in' });
  assert.deepEqual(notesOf(kept, '0x' + '1'.repeat(40)), {}, 'another wallet\'s lines are not this one\'s');
  assert.deepEqual(notesOf(kept, null), {});
  kept = withNote(kept, OWNER, `xyz:GOLD:short:${NOW}`, 'gold at the top', NOW + 1);
  assert.equal(Object.keys(notesOf(kept, OWNER)).length, 2);
  assert.deepEqual(parseNotes(JSON.stringify({ v: 1, wallets: kept })), kept);
  kept = withNote(kept, OWNER, id, '   ', NOW + 2);
  assert.deepEqual(Object.keys(notesOf(kept, OWNER)), [`xyz:GOLD:short:${NOW}`]);
  assert.deepEqual(withNote(kept, 'not a wallet', id, 'x', NOW), kept);
  assert.deepEqual(withNote(kept, OWNER, 'not an id', 'x', NOW), kept);
  for (const bad of [null, '', 'nope', '{"v":2}', '[]', JSON.stringify({ v: 1, wallets: { [OWNER]: { [id]: { note: 7, at: 1 } } } })]) assert.deepEqual(parseNotes(bad), {});
  /* The oldest go past the most kept. */
  let many = {};
  for (let i = 0; i <= NOTES_KEPT; i += 1) many = withNote(many, OWNER, `BTC:long:${i}`, `line ${i}`, i);
  const ids = Object.keys(notesOf(many, OWNER));
  assert.equal(ids.length, NOTES_KEPT);
  assert.ok(!ids.includes('BTC:long:0'));
});

test('the person\'s line moves to its trade\'s key when rewritten: the old key of the press goes with it, never left to come back', () => {
  const press = `BTC:long:${NOW + 1_500}`;
  const trade = `BTC:long:${NOW}`;
  let kept = withNote({}, OWNER, press, 'kept to the plan', NOW);
  kept = withNote(kept, OWNER, trade, 'kept to the plan, then added', NOW + 1, press);
  assert.deepEqual(notesOf(kept, OWNER), { [trade]: 'kept to the plan, then added' });
  /* Taken away: both keys gone, so the old line is not found again for the trade. */
  kept = withNote(withNote({}, OWNER, press, 'old', NOW), OWNER, trade, '', NOW + 1, press);
  assert.deepEqual(notesOf(kept, OWNER), {});
  const rows = rowsOf(journalAccountOf(FILLS, OWNER, NOW), new Set(), [], notesOf(kept, OWNER), marketShelf());
  assert.ok(rows.every((r) => r.entry.note === null));
});

/** `userFunding` rows, an hour apart from `from`, `n` of them: paid on a long of 0.1 BTC. */
const fundingRows = (from, n, coin = 'BTC') => Array.from({ length: n }, (_, i) => ({ time: from + i * HOUR, hash: '0x0', delta: { type: 'funding', coin, usdc: '-0.5', szi: '0.1', fundingRate: '0.0000125', nSamples: null } }));

/**
 * Hyperliquid's `userFunding` for an account that held `held` — each `{ coin, from, to, usdc, szi }` — as the venue
 * answers it: a payment at every hour mark a position was open, the oldest first from `startTime` to `endTime`, 500 at
 * most a page. Counts each read's weight as the page's reader does: 20, and one more each 20 rows.
 */
function venue(held, fills) {
  const all = held
    .flatMap((p) => {
      const out = [];
      for (let h = Math.ceil(p.from / HOUR) * HOUR; h <= p.to; h += HOUR) if (h > p.from) out.push({ time: h, hash: '0x0', delta: { type: 'funding', coin: p.coin, usdc: String(p.usdc ?? -0.5), szi: String(p.szi ?? 0.1), fundingRate: '0.0000125', nSamples: null } });
      return out;
    })
    .sort((x, y) => x.time - y.time);
  const log = { reads: [], weight: 0 };
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    if (body.type === 'userFills') return Response.json(fills);
    if (body.type !== 'userFunding') return new Response('{}', { status: 404 });
    const page = all.filter((r) => r.time >= body.startTime && (body.endTime === undefined || r.time <= body.endTime)).slice(0, 500);
    log.reads.push({ startTime: body.startTime, endTime: body.endTime ?? null, rows: page.length });
    log.weight += 20 + Math.floor(page.length / 20);
    return Response.json(page);
  };
  return { fetchImpl, log, all };
}

test('the funding: userFunding only over the hours the own trades were open, with its end — each trade after fees and funding', async () => {
  /* Hours paid: BTC at 12:00 on the 11:20–12:20 long; HYPE at 14:00 on the short open since 13:20; and a SOL position
     held ten days ago, out of every trade's hours — never asked for. */
  const { fetchImpl, log } = venue(
    [
      { coin: 'BTC', from: NOW - 3 * HOUR, to: NOW - 2 * HOUR, usdc: -4 },
      { coin: 'HYPE', from: NOW - HOUR, to: NOW, usdc: 0.5, szi: -10 },
      { coin: 'SOL', from: NOW - 11 * DAY, to: NOW - 10 * DAY },
    ],
    FILLS,
  );
  const { account, kept } = await readJournalAccount(OWNER, fetchImpl, NOW);
  assert.equal(account.funding, 'read');
  assert.deepEqual(log.reads, [{ startTime: NOW - 5 * HOUR, endTime: NOW - FUNDING_SETTLE_MS, rows: 2 }], 'one read: the own trades\' hours, joined — from the first opening to the hours settled');
  assert.deepEqual(account.own.map((o) => account.funded.has(o.trade.id)), [true, true, true, true]);
  const btc = account.own.find((o) => o.trade.coin === 'BTC' && o.trade.openedAt === NOW - 3 * HOUR).trade;
  assert.equal(btc.funding, -4);
  assert.ok(Math.abs(btc.net - (-50 - 1 - 4)) < 1e-9, 'its result after both fees and the hour it was open');
  assert.deepEqual(kept.read, [{ from: NOW - 5 * HOUR, to: NOW - FUNDING_SETTLE_MS }]);
  /* A long span, page by page while full: 600 hours, a full page then the rest from its newest (read again — once). */
  const long = venue([{ coin: 'BTC', from: NOW - 600 * HOUR - 1, to: NOW }], FILLS);
  const got = await readOwnFunding(OWNER, [{ from: NOW - 700 * HOUR, to: NOW }], long.fetchImpl);
  assert.equal(long.log.reads.length, 2, 'a full page, then the rest');
  assert.equal(got.rows.length, 600, 'a row read twice where pages meet: once');
  assert.equal(got.whole, true);
});

test('the weight: a month of 40 trades reads in a small share of the browser\'s budget; the next visit asks nothing it read', async () => {
  /* 40 trades over 30 days, BTC, ETH and SOL in turn, each held 2 to 9 hours, one every 18 hours. */
  const fills = [];
  const held = [];
  for (let i = 0; i < 40; i += 1) {
    const coin = ['BTC', 'ETH', 'SOL'][i % 3];
    const from = NOW - 30 * DAY + i * 18 * HOUR + 7 * 60_000;
    const to = from + (2 + (i % 8)) * HOUR;
    fills.push(open(coin, 'long', 100, 1, from), close(coin, 'long', 101, 1, to, 1));
    held.push({ coin, from, to });
  }
  const { fetchImpl, log } = venue(held, fills);
  const first = await readJournalAccount(OWNER, fetchImpl, NOW);
  assert.equal(first.account.own.length, 40);
  assert.equal(first.account.funded.size, 40, 'every trade after fees and funding');
  assert.ok(log.weight <= BUDGET / 10, `a tenth of the budget at most: ${log.weight} of ${BUDGET}`);
  /* The same tab again — a reload: nothing it read is asked for again. */
  log.reads.length = 0;
  const again = await readJournalAccount(OWNER, fetchImpl, NOW + 60_000, first.kept);
  assert.deepEqual(log.reads, [], 'every hour read before');
  assert.equal(again.account.funded.size, 40);
  assert.deepEqual(again.account.own.map((o) => o.trade.net), first.account.own.map((o) => o.trade.net));
  /* A trade still open: the next visit an hour on asks only for the hours since the last read. */
  const openFills = [...fills, open('BTC', 'long', 100, 1, NOW - 3 * HOUR)];
  const withOpen = venue([...held, { coin: 'BTC', from: NOW - 3 * HOUR, to: NOW + HOUR }], openFills);
  const before = await readJournalAccount(OWNER, withOpen.fetchImpl, NOW);
  withOpen.log.reads.length = 0;
  await readJournalAccount(OWNER, withOpen.fetchImpl, NOW + HOUR, before.kept);
  assert.deepEqual(withOpen.log.reads.map((r) => [r.startTime, r.endTime]), [[NOW - FUNDING_SETTLE_MS, NOW + HOUR - FUNDING_SETTLE_MS]]);
  /* A minute later: no hour mark in the minute since — nothing asked at all, and the open trade still funded. */
  const later = await readJournalAccount(OWNER, withOpen.fetchImpl, NOW, before.kept);
  withOpen.log.reads.length = 0;
  const minute = await readJournalAccount(OWNER, withOpen.fetchImpl, NOW + 60_000, later.kept);
  assert.deepEqual(withOpen.log.reads, []);
  assert.equal(minute.account.funded.size, 41);
  /* Positions an algorithm held all month beside the trades: their hours far from any trade are not read. */
  const algo = (coin, i) => [open(coin, 'long', 10, 1, NOW - 30 * DAY - HOUR - i, CHASE)];
  const lonely = [open('BTC', 'long', 100, 1, NOW - 20 * DAY), close('BTC', 'long', 101, 1, NOW - 20 * DAY + 2 * HOUR, 1), open('BTC', 'long', 100, 1, NOW - 2 * DAY), close('BTC', 'long', 101, 1, NOW - 2 * DAY + 2 * HOUR, 1)];
  const heavy = venue([...['ETH', 'SOL', 'AVAX'].map((coin) => ({ coin, from: NOW - 30 * DAY - HOUR, to: NOW + DAY })), { coin: 'BTC', from: NOW - 20 * DAY, to: NOW - 20 * DAY + 2 * HOUR }, { coin: 'BTC', from: NOW - 2 * DAY, to: NOW - 2 * DAY + 2 * HOUR }], [...['ETH', 'SOL', 'AVAX'].flatMap(algo), ...lonely]);
  const h = await readJournalAccount(OWNER, heavy.fetchImpl, NOW);
  assert.equal(h.account.funded.size, 2);
  assert.deepEqual(heavy.log.reads.map((r) => [r.startTime, r.endTime]), [[NOW - 2 * DAY, NOW - 2 * DAY + 2 * HOUR], [NOW - 20 * DAY, NOW - 20 * DAY + 2 * HOUR]], 'the two trades\' hours alone, the newest first');
  assert.ok(heavy.log.weight <= 2 * 21, `${heavy.log.weight}`);
});

test('the funding not read whole: those trades are after fees only and say so; what was read stands, and the next visit goes on', async () => {
  for (const funding of [
    async () => new Response('{}', { status: 500 }),
    async () => Response.json({ error: 'x' }),
    /* Full pages that never move on. */
    async (body) => Response.json(fundingRows(body.startTime, 500).map((r) => ({ ...r, time: body.startTime }))),
  ]) {
    const fetchImpl = async (_url, init) => {
      const body = JSON.parse(init.body);
      if (body.type === 'userFills') return Response.json(FILLS);
      return funding(body);
    };
    const { account, kept } = await readJournalAccount(OWNER, fetchImpl, NOW);
    assert.equal(account.funding, 'partial');
    assert.equal(account.own.length, 4, 'the trades all the same');
    /* The two half-hour trades held no hour mark: nothing paid, known without a read. The two over an hour mark are not. */
    assert.deepEqual([...account.funded].sort(), account.own.filter((o) => o.trade.closedAt !== null && o.trade.closedAt - o.trade.openedAt === HOUR / 2).map((o) => o.trade.id).sort());
    assert.equal(account.funded.size, 2);
    assert.ok(account.own.every((o) => o.trade.funding === 0), 'after fees only — and said so');
    assert.deepEqual(kept.read, []);
  }
  /* Out of reads in a long span: the hours wholly read are kept, the rest read next time from there. */
  const long = venue([{ coin: 'BTC', from: NOW - 2_000 * HOUR, to: NOW }], FILLS);
  const cut = await readOwnFunding(OWNER, [{ from: NOW - 2_000 * HOUR, to: NOW }], long.fetchImpl, 2);
  assert.equal(cut.whole, false);
  assert.equal(cut.read.length, 1);
  const upTo = cut.read[0].to;
  assert.ok(cut.rows.every((r) => r.time <= upTo) && cut.rows.length === 998, `${cut.rows.length}`);
  long.log.reads.length = 0;
  await readOwnFunding(OWNER, [{ from: upTo, to: NOW }], long.fetchImpl);
  assert.equal(long.log.reads[0].startTime, upTo, 'on from where it stopped');
  /* No trade of one's own: no funding to read, nothing missing. */
  let asked = 0;
  const empty = await readJournalAccount(OWNER, async (_url, init) => (JSON.parse(init.body).type === 'userFills' ? Response.json([]) : (asked += 1, Response.json([]))), NOW);
  assert.deepEqual([empty.account.own.length, empty.account.funding, asked], [0, 'read', 0]);
  assert.equal(await readJournalAccount(OWNER, async () => new Response('{}', { status: 500 }), NOW).catch(() => 'threw'), 'threw', 'the fills unread: the page says «unread»');
});

test('HIP-3: a trade of a dex shown to give its hours whole carries its funding like a perp; another dex is before funding, never a result without its funding under «after funding»', async () => {
  const coins = ['xyz:TSLA', 'io:NVDA', 'newdex:TSLA'];
  const fills = [...coins.flatMap((coin) => [open(coin, 'long', 400, 1, NOW - 6 * HOUR), close(coin, 'long', 410, 1, NOW - 2 * HOUR, 10)]), ...FILLS];
  /* Four hour marks each was held (10:20 → 14:20 less a moment), a payment of −3 each — all served in the same list. */
  const { fetchImpl, log } = venue(coins.map((coin) => ({ coin, from: NOW - 6 * HOUR, to: NOW - 2 * HOUR - 1, usdc: -3 })), fills);
  const { account } = await readJournalAccount(OWNER, fetchImpl, NOW);
  const of = (coin) => account.own.find((o) => o.trade.coin === coin).trade;
  for (const coin of ['xyz:TSLA', 'io:NVDA']) {
    assert.equal(account.funded.has(of(coin).id), true, `${coin}: every hour read`);
    assert.equal(of(coin).funding, -12, coin);
    assert.equal(of(coin).net, 10 - 1 - 12, coin);
  }
  assert.equal(account.funded.has(of('newdex:TSLA').id), false);
  assert.equal(of('newdex:TSLA').funding, 0, 'an unknown dex: its hours, though served, not laid on it');
  assert.equal(of('newdex:TSLA').net, 10 - 1);
  assert.ok(log.reads.some((r) => r.startTime <= NOW - 6 * HOUR), 'the known dexes\u2019 hours are asked for');
  assert.deepEqual(weekUnfunded(account, NOW, 0), { hip3: 1, unread: 0 });
});

test('the funding kept for the tab: read back whole, a damaged or foreign record dropped; past its size only the account on screen', () => {
  const kept = new Map([
    [OWNER, { rows: [{ time: NOW - HOUR, coin: 'BTC', usdc: -0.5, size: 0.1, rate: 0.0000125 }], read: [{ from: NOW - 2 * HOUR, to: NOW }] }],
  ]);
  const back = parseFundingKept(fundingKeptText(kept, OWNER));
  assert.deepEqual(back.get(OWNER), kept.get(OWNER));
  const damaged = parseFundingKept(JSON.stringify({ v: 1, by: { [OWNER]: { rows: [[NOW, 'BTC', -0.5, 0.1, null], [NOW, 'BTC', 'x', 0.1, null], ['a']], read: [{ from: 0, to: 1 }, { from: 'a' }] }, '0xNOTANADDRESS': { rows: [], read: [] } } }));
  assert.deepEqual([...damaged.keys()], [OWNER]);
  assert.deepEqual(damaged.get(OWNER), { rows: [{ time: NOW, coin: 'BTC', usdc: -0.5, size: 0.1, rate: null }], read: [{ from: 0, to: 1 }] });
  assert.equal(parseFundingKept('{"v":2}').size, 0);
  const big = new Map(kept);
  const other = '0x00000000000000000000000000000000000e4a02';
  big.set(other, { rows: Array.from({ length: 30_000 }, (_, i) => ({ time: i * HOUR, coin: 'BTC', usdc: -0.5, size: 0.1, rate: 0.0000125 })), read: [] });
  assert.deepEqual([...parseFundingKept(fundingKeptText(big, OWNER)).keys()], [OWNER], 'past its size: the account on screen alone');
});

test('what the week cannot count is said: trades closed this week that opened past the reach, and a week cut by the 2,000 fills', () => {
  const week = weekBounds(NOW, 0);
  /* Opened 40 days ago, closed this week. */
  const old = [open('SOL', 'short', 190, 10, NOW - 40 * DAY), close('SOL', 'short', 180, 10, week.since + HOUR, 100)];
  const account = journalAccountOf([...old, ...FILLS], OWNER, NOW);
  assert.deepEqual(gapOf(account, NOW, 0), { trades: 1, before: null });
  assert.ok(!account.own.some((o) => o.trade.coin === 'SOL'), 'not in the journal');
  assert.deepEqual(gapOf(journalAccountOf(FILLS, OWNER, NOW), NOW, 0), { trades: 0, before: null }, 'the SOL trade of 39 days ago closed long before this week');
  /* 2,000 fills served, the oldest inside the week: the week before it is not read. */
  const many = Array.from({ length: FILLS_SERVED }, (_, i) => (i % 2 ? close('ETH', 'long', 3_600, 0.01, NOW - 2 * HOUR - (FILLS_SERVED - i) * 60_000, 0) : open('ETH', 'long', 3_600, 0.01, NOW - 2 * HOUR - (FILLS_SERVED - i) * 60_000)));
  const capped = journalAccountOf(many, OWNER, NOW);
  assert.equal(capped.capped, true);
  assert.deepEqual(gapOf(capped, NOW, 0), { trades: 0, before: capped.readFrom });
  assert.ok(capped.readFrom > week.since);
});

test('an account not read is read again a minute later, as the page says — while it is still the one on screen', async (t) => {
  const { useTraderJournal, UNREAD_RETRY_MS } = await import('./trader-journal.ts');
  const realFetch = globalThis.fetch;
  let answer = false;
  const asked = [];
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('/api/journal/news')) return Response.json({ headlines: [] });
    const body = JSON.parse(init.body);
    asked.push(body.type);
    if (body.type === 'userFills') return answer ? Response.json(FILLS) : Response.json({ error: 'busy' });
    if (body.type === 'userFunding') return Response.json([]);
    return Response.json([]);
  };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const until = async (fn) => {
      for (let i = 0; i < 200 && !fn(); i += 1) await new Promise((r) => setImmediate(r));
      return fn();
    };
    useTraderJournal.getState().load(OWNER, 'en');
    assert.ok(await until(() => useTraderJournal.getState().account === 'unread'), 'not read: said so');
    answer = true;
    t.mock.timers.tick(UNREAD_RETRY_MS - 1);
    await new Promise((r) => setImmediate(r));
    assert.equal(useTraderJournal.getState().account, 'unread', 'not before the minute');
    t.mock.timers.tick(1);
    assert.ok(await until(() => typeof useTraderJournal.getState().account === 'object' && useTraderJournal.getState().account !== null), 'read again');
    assert.equal(useTraderJournal.getState().account.own.length, 4);
    assert.equal(asked.filter((x) => x === 'userFills').length, 2);
  } finally {
    t.mock.timers.reset();
    globalThis.fetch = realFetch;
  }
});

test('the trades show as soon as the fills are read: the funding follows, «reading» till then, and is not asked again in the tab', async () => {
  const { useTraderJournal } = await import('./trader-journal.ts');
  const realFetch = globalThis.fetch;
  const who = '0x00000000000000000000000000000000000e4a03';
  let release = () => {};
  const held = new Promise((r) => (release = r));
  const asked = [];
  const now = Date.now();
  const fills = [open('BTC', 'long', 96_000, 0.1, now - 5 * HOUR), close('BTC', 'long', 95_000, 0.1, now - 4 * HOUR, -100)];
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('/api/journal/news')) return Response.json({ headlines: [] });
    const body = JSON.parse(init.body);
    asked.push(body.type);
    if (body.type === 'userFills') return Response.json(fills);
    if (body.type === 'userFunding') {
      await held;
      return Response.json([{ time: Math.ceil((now - 5 * HOUR) / HOUR) * HOUR, hash: '0x0', delta: { type: 'funding', coin: 'BTC', usdc: '-2', szi: '0.1', fundingRate: '0.0001', nSamples: null } }]);
    }
    return Response.json([]);
  };
  const until = async (fn) => {
    for (let i = 0; i < 400 && !fn(); i += 1) await new Promise((r) => setImmediate(r));
    return fn();
  };
  const account = () => useTraderJournal.getState().account;
  try {
    useTraderJournal.getState().load(who, 'en');
    assert.ok(await until(() => account()?.funding === 'reading'), 'the list before the funding');
    assert.equal(account().own.length, 1);
    assert.equal(account().own[0].trade.net, -100 - 1, 'after fees, till the funding is read');
    release();
    assert.ok(await until(() => account()?.funding === 'read'));
    assert.equal(account().own[0].trade.net, -100 - 1 - 2);
    /* Another account, then this one again in the same tab: its funding is not asked for again. */
    useTraderJournal.getState().load(OWNER, 'en');
    await until(() => account()?.funding === 'read' || account()?.funding === 'partial');
    asked.length = 0;
    useTraderJournal.getState().load(who, 'en');
    assert.ok(await until(() => account()?.funding === 'read' && account().own.length === 1));
    assert.deepEqual(asked.filter((x) => x === 'userFunding'), []);
    assert.equal(account().own[0].trade.net, -100 - 1 - 2);
  } finally {
    globalThis.fetch = realFetch;
  }
});
