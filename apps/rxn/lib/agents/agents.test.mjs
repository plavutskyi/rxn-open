import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { creatorOf, headlineOf, returnOf, usdOf } from './format.ts';
import { HOUSE, FIRST_CREATOR_N } from './house.ts';
import { digestOf, LEAGUE_WAIT_MS, READ_WAIT_MS, readRoute, signRoute, WORD_MS } from './http.ts';
import { demoLeagueReader, keepBoard, selfWithdrawal, STALE_MS } from './demo.ts';
import { DEMO_LEAGUE } from '../../engine/demo-league.ts';
import { agentLines, earningLines, rankOf, recordsOf } from './ledger.ts';
import { draftOf, listingOf, wordsProblem } from './listing.ts';
import { AGENT } from './rules.ts';
import { askOf, messageOf } from './sign.ts';
import { readOnlyConnectOf, startOf } from './start.ts';
import { memoryAgentStore, redisAgentStore, selfFieldOf } from './store.ts';
import { memoryRedis } from './test-redis.mjs';
import { agentExitId, agentOfCloid, agentOperationId } from './tag.ts';
import { guardId } from '../trading/tools/guard.ts';
import { exitId, isExitCloid } from '../trading/tools/exits.ts';
import { newOperationId } from '../../engine/intent.ts';
import { booksOf, parseStatement } from '../partners/books.ts';
import { memoryPartnerStore } from '../partners/store.ts';
import { checksum, recoverSigner } from '../partners/recover.ts';

const M = 1_000_000;
const DAY = 86_400_000;
const WEEK = { fromMs: Date.parse('2026-11-09T00:00:00Z'), toMs: Date.parse('2026-11-16T00:00:00Z') };
const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const C = '0x' + 'c'.repeat(40);

const DRAFT = { id: 'basis-sniper', name: 'Basis Sniper', pitch: 'Shorts the perp when it runs rich to spot.', strategy: 'Every 15 minutes read get_spot_basis for BTC; short the perp above 20 bps with a stop 1.5% away.', markets: ['BTC', 'ETH'], maxLeverage: 3, lossUsd: 50, days: 7 };
const listing = (over = {}) => ({ ...DRAFT, n: 100, creator: C, at: WEEK.fromMs - DAY, ...over });

describe('the tag an agent’s orders carry', () => {
  it('names the agent alone and in a bracket, which still reads as the position’s exits', () => {
    for (const n of [1, 100, 0xffffff]) {
      const op = agentOperationId(n);
      assert.match(op, /^0x72786e6100[0-9a-f]{20}00$/);
      assert.equal(agentOfCloid(op), n);
      assert.equal(agentOfCloid(op.toUpperCase().replace('0X', '0x')), n);
      const exit = agentExitId(n);
      assert.equal(isExitCloid(exit), true, 'the terminal and the MCP find it as an exit');
      assert.equal(agentOfCloid(exit), n);
      assert.equal(agentOfCloid(`${exit.slice(0, 32)}03`), n, 'every leg of it');
    }
    assert.throws(() => agentOperationId(0));
    assert.throws(() => agentOperationId(0x1000000));
  });

  it('nothing else names one: the person’s own operation, the Guard, a plain exit, junk', () => {
    assert.equal(agentOfCloid(newOperationId()), null);
    assert.equal(agentOfCloid(guardId()), null);
    const plain = exitId((b) => b.fill(0x11));
    assert.equal(agentOfCloid(plain), null);
    for (const junk of [null, undefined, 42, '', '0x72786e61', `0x72786e6100000000${'0'.repeat(14)}00`]) assert.equal(agentOfCloid(junk), null);
  });
});

describe('an agent’s words', () => {
  it('takes a clean draft, trimmed; markets as a list, a comma line or *', () => {
    const { draft } = draftOf({ ...DRAFT, id: ' Basis-Sniper ', name: '  Basis   Sniper ', markets: 'BTC, ETH' });
    assert.deepEqual(draft, DRAFT);
    assert.equal(draftOf({ ...DRAFT, markets: '*' }).draft.markets, '*');
  });

  it('refuses links, handles, promises of profit and what passes for RXN', () => {
    for (const bad of ['Join t.me/alpha', 'see https://x.com', 'visit alpha.xyz now', 'ping @alpha', 'Guaranteed profit', 'risk-free yield', '100x your money', '300% a month']) assert.ok(wordsProblem(bad), bad);
    assert.equal(wordsProblem('Short above 20 bps, stop 1.5% away, 3x leverage at most'), null);
    // A refusal is a code and its numbers: the page says it in its own language (`agents.errors`).
    assert.deepEqual(draftOf({ ...DRAFT, name: 'RXN Official Bot' }).problem, { code: 'nameOfficial' });
    assert.deepEqual(draftOf({ ...DRAFT, id: 'rxn-bot' }).problem, { code: 'address' });
    assert.deepEqual(draftOf({ ...DRAFT, markets: ['BTC', 'BTC'] }).problem, { code: 'markets', values: { max: 12 } });
    assert.deepEqual(draftOf({ ...DRAFT, maxLeverage: 51 }).problem, { code: 'leverage', values: { max: 50 } });
    assert.deepEqual(draftOf({ ...DRAFT, lossUsd: 5 }).problem, { code: 'budget', values: { min: 10, max: 100_000 } });
    assert.deepEqual(draftOf({ ...DRAFT, days: 31 }).problem, { code: 'days', values: { max: 30 } });
    assert.deepEqual(draftOf({ ...DRAFT, strategy: 'too short' }).problem, { code: 'strategyLength', values: { min: 40, max: 1200 } });
    assert.deepEqual(['link', 'handle', 'promise'].map((code) => draftOf({ ...DRAFT, pitch: { link: 'Visit alpha.xyz for more', handle: 'Follow @alpha for more', promise: 'Guaranteed profit every day' }[code] }).problem.code), ['link', 'handle', 'promise']);
  });

  it('the store’s listing is a creator’s, checked again on the way back', () => {
    assert.deepEqual(listingOf(listing()), listing());
    assert.equal(listingOf(listing({ creator: null })), null);
    assert.equal(listingOf(listing({ n: 0 })), null);
    assert.equal(listingOf(listing({ strategy: 'see https://evil.example for more, every hour' })), null);
  });

  it('the house shelf: numbers under the creators’, words that pass their own rules', () => {
    assert.ok(HOUSE.length >= 3);
    assert.equal(new Set(HOUSE.map((l) => l.n)).size, HOUSE.length);
    for (const l of HOUSE) {
      assert.ok(l.n < FIRST_CREATOR_N && l.creator === null, l.id);
      const { problem } = draftOf(l);
      assert.equal(problem, undefined, `${l.id}: ${JSON.stringify(problem)}`);
    }
  });
});

describe('the words a wallet signs', () => {
  const at = '2026-11-03T10:00:00.000Z';
  it('a publish carries the digest of what it says; a run its budget and end', () => {
    const publish = messageOf({ kind: 'publish', agent: 'basis-sniper', address: checksum(A), digest: digestOf(DRAFT), host: 'rxn.gg', nonce: 'a'.repeat(16), issuedAt: at });
    assert.match(publish, /Publish the agent rxn\.gg\/agents\/basis-sniper \(content [0-9a-f]{16}\)/);
    assert.match(publish, /earns 30% of the RXN fee/);
    assert.match(publish, /No transaction, no approval, no gas\./);
    const run = messageOf({ kind: 'run', agent: 'basis-sniper', address: checksum(A), lossUsd: 50, days: 7, host: 'rxn.gg', nonce: 'a'.repeat(16), issuedAt: at });
    assert.match(run, /at most \$50 at risk, until 2026-11-10\. My own agent trades with a key that cannot withdraw\./);
    assert.notEqual(digestOf(DRAFT), digestOf({ ...DRAFT, strategy: DRAFT.strategy + ' More.' }));
  });

  it('a run’s budget and days stay inside the market’s', () => {
    assert.ok(askOf({ kind: 'run', agent: 'basis-sniper', address: A, lossUsd: 50, days: 7 }));
    for (const bad of [{ lossUsd: 5 }, { lossUsd: 50.5 }, { days: 0 }, { days: 31 }, { agent: 'rxn' }]) assert.equal(askOf({ kind: 'run', agent: 'basis-sniper', address: A, lossUsd: 50, days: 7, ...bad }), null, JSON.stringify(bad));
    assert.equal(askOf({ kind: 'publish', agent: 'basis-sniper', address: A }), null, 'a publish without its digest');
  });
});

/** A fill as `userFillsByTime` gives it, in micro-USDC. */
const fill = (user, iso, cloid, { builder = 0.02, fee = 0.1, pnl = 0, notional = 100 } = {}) => ({ user, at: Date.parse(iso), coin: 'BTC', px: 100_000, sz: notional / 100_000, cloid, notionalMicro: notional * M, feeMicro: Math.round(fee * M), builderFeeMicro: Math.round(builder * M), closedPnlMicro: Math.round(pnl * M) });

describe('an agent’s week', () => {
  const runs = [
    { agent: 'basis-sniper', account: A, lossUsd: 50, from: WEEK.fromMs - DAY, until: WEEK.fromMs + 3 * DAY },
    { agent: 'basis-sniper', account: C, lossUsd: 100, from: WEEK.fromMs, until: WEEK.toMs },
    { agent: 'trend-rider', account: B, lossUsd: 100, from: WEEK.fromMs, until: WEEK.toMs },
  ];
  const tag = agentOperationId(100);
  const fills = [
    fill(A, '2026-11-09T10:00:00Z', tag, { builder: 0.04, fee: 0.2, pnl: 5 }),
    fill(A, '2026-11-10T10:00:00Z', agentExitId(100), { builder: 0.02, fee: 0.1, pnl: -1 }),
    fill(A, '2026-11-11T10:00:00Z', tag, { builder: 0.03 }), // in the run, not in the file
    fill(A, '2026-11-13T10:00:00Z', tag, { builder: 1 }), // after A's run ended
    fill(A, '2026-11-09T11:00:00Z', null, { builder: 1 }), // A's own trade by hand
    fill(B, '2026-11-09T12:00:00Z', tag, { builder: 1 }), // B never ran this agent
    fill(C, '2026-11-09T13:00:00Z', tag, { builder: 2, pnl: 10 }), // the creator's own run
    fill(B, '2026-11-09T14:00:00Z', agentOperationId(2), { builder: 0.5, pnl: 3 }), // a house agent
  ];
  const inFile = (f) => f.at !== Date.parse('2026-11-11T10:00:00Z');
  const lines = agentLines({ week: WEEK, listings: [listing(), ...HOUSE], runs, fills, inFile });

  it('counts only tagged fills of a run, in its days; the creator is paid only from the others’, from the file', () => {
    const sniper = lines.find((l) => l.agent === 'basis-sniper');
    assert.equal(sniper.trades, 4, 'A’s three in the run, and C’s own');
    assert.equal(sniper.runners, 2);
    assert.equal(sniper.runs, 2);
    assert.equal(sniper.feesMicro, 0.06 * M, 'A’s two fills in the file');
    assert.equal(sniper.uncreditedMicro, 0.03 * M);
    assert.equal(sniper.earnedMicro, Math.floor(0.06 * M * 0.3));
    assert.equal(sniper.shareBps, AGENT.creatorShareBps);
    assert.equal(sniper.pnlMicro, (5 - 0.2 + -1 - 0.1 + 0 - 0.1 + 10 - 0.1) * M);
    assert.equal(sniper.budgetMicro, 150 * M);
  });

  it('a house agent ranks and earns nobody', () => {
    const house = lines.find((l) => l.agent === 'trend-rider');
    assert.deepEqual([house.creator, house.shareBps, house.feesMicro, house.earnedMicro, house.trades], [null, 0, 0, 0, 1]);
    assert.deepEqual(earningLines(lines).map((l) => [l.partner, l.code, l.earnedMicro]), [[C, 'basis-sniper', 18_000]]);
  });

  it('records rank by the last weeks, earn over all; fewer fills than the floor say New', () => {
    const many = { agent: 'basis-sniper', creator: C, shareBps: 3000, runs: 3, runners: 3, trades: 12, volumeMicro: 0, feesMicro: 10 * M, earnedMicro: 3 * M, uncreditedMicro: 0, pnlMicro: 15 * M, budgetMicro: 150 * M };
    const few = { ...many, agent: 'gold-hours', trades: 2, pnlMicro: 90 * M, earnedMicro: M };
    const records = recordsOf([
      { end: '2026-10-11', lines: [many] },
      ...['2026-10-18', '2026-10-25', '2026-11-01', '2026-11-08'].map((end) => ({ end, lines: [many, few] })),
    ]);
    const r = records.get('basis-sniper');
    assert.equal(r.weeks, AGENT.rankWeeks);
    assert.equal(r.trades, 48);
    assert.equal(r.returnBps, 4_000, '$60 on an average $150 at work');
    assert.equal(r.earnedMicro, 15 * M, 'earned counts every week kept');
    assert.equal(r.through, '2026-11-08');
    assert.equal(records.get('gold-hours').ranked, false, 'eight fills in four weeks: under the floor, whatever its return');
  });

  it('ranked first by return; the rest by runs, then the house shelf', () => {
    const recs = new Map([
      ['a', { ranked: true, returnBps: 100, pnlMicro: 1 }],
      ['b', { ranked: true, returnBps: 900, pnlMicro: 1 }],
      ['c', { ranked: false, returnBps: 5000, pnlMicro: 1 }],
    ]);
    const order = rankOf([{ id: 'a', at: 1 }, { id: 'b', at: 2 }, { id: 'c', at: 3 }, { id: 'd', at: 0 }, { id: 'e', at: 5 }], recs, new Map([['e', 4]])).map((l) => l.id);
    assert.deepEqual(order, ['b', 'a', 'e', 'd', 'c']);
  });
});

describe('the books: creators paid from the partners’ ledger', () => {
  const statement = (agents) => ({
    v: 1,
    kind: 'rxn.partners-statement',
    week: { label: '2026-W46', start: '2026-11-09', end: '2026-11-15' },
    readAt: WEEK.toMs + 2 * DAY,
    complete: true,
    rules: { shareBps: 2500, months: 12, payoutMinMicro: 10 * M },
    lines: [{ partner: C, code: 'night-desk', shareBps: 2500, referees: 3, traders: 2, volumeMicro: 0, feesMicro: 20 * M, earnedMicro: 5 * M, uncreditedMicro: 0 }],
    standings: [],
    due: [],
    dueMicro: 0,
    voided: [],
    voidedBy: { self: 0, before: 0, linked: 0, ring: 0, unchecked: 0 },
    bindings: 3,
    totals: [],
    stray: [],
    notes: [],
    ...(agents ? { agents } : {}),
  });
  const line = { agent: 'basis-sniper', creator: C, shareBps: 3000, runs: 2, runners: 2, trades: 9, volumeMicro: 0, feesMicro: 30 * M, earnedMicro: 9 * M, uncreditedMicro: 0, pnlMicro: -4 * M, budgetMicro: 150 * M };

  it('a statement with the agents’ week is read; one that pays a creator more than its fees, or twice, is not', () => {
    assert.ok(parseStatement(statement()), 'a statement before the market');
    assert.ok(parseStatement(statement([line, { ...line, agent: 'trend-rider', creator: null, shareBps: 0, feesMicro: 0, earnedMicro: 0 }])));
    assert.equal(parseStatement(statement([{ ...line, earnedMicro: 31 * M }])), null);
    assert.equal(parseStatement(statement([{ ...line, shareBps: 9000 }])), null);
    assert.equal(parseStatement(statement([line, line])), null);
    assert.equal(parseStatement(statement([{ ...line, creator: null }])), null, 'a house line earns nothing');
  });

  it('one wallet, one debt: its partner share and its agent’s share add up, one «Mark as paid»', () => {
    const books = booksOf([parseStatement(statement([line]))], [{ partner: C, micro: 4 * M, at: WEEK.toMs + 3 * DAY, tx: '0x' + 'e'.repeat(64) }], WEEK.toMs + 4 * DAY);
    const row = books.rows.find((r) => r.partner === C);
    assert.deepEqual([row.earnedMicro, row.paidMicro, row.owedMicro, row.dueMicro], [14 * M, 4 * M, 10 * M, 10 * M]);
  });
});

describe('the market over HTTP', () => {
  const owner = privateKeyToAccount(generatePrivateKey());
  const runner = privateKeyToAccount(generatePrivateKey());
  const NOW = Date.parse('2026-11-03T12:00:00Z');
  const deps = (over = {}) => ({ store: memoryAgentStore(), partners: memoryPartnerStore(), open: true, recover: recoverSigner, checksum, now: NOW, onVercel: false, ...over });
  const post = (body) => new Request('https://rxn.gg/api/agents', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(JSON.stringify(body).length), 'sec-fetch-site': 'same-origin' }, body: JSON.stringify(body) });
  const signed = async (d, account, ask) => {
    const prepared = await (await signRoute(d, post({ step: 'prepare', ...ask, address: account.address }))).json();
    assert.ok(prepared.message, JSON.stringify(prepared));
    const signature = await account.signMessage({ message: prepared.message });
    return signRoute(d, post({ ...ask, address: prepared.address, nonce: prepared.nonce, issuedAt: prepared.issuedAt, signature }));
  };

  it('publish → the MCP reads it with its number → a run signed by another wallet is kept', async () => {
    const d = deps();
    const published = await signed(d, owner, { kind: 'publish', draft: DRAFT });
    assert.equal(published.status, 200, await published.clone().text());
    const { agent } = await published.json();
    assert.equal(agent.n, FIRST_CREATOR_N);

    const read = await (await readRoute(d, new Request('https://rxn.gg/api/agents?id=basis-sniper'))).json();
    assert.deepEqual([read.agent.n, read.agent.strategy, read.agent.house], [FIRST_CREATOR_N, DRAFT.strategy, false]);
    assert.equal((await readRoute(d, new Request('https://rxn.gg/api/agents?id=trend-rider'))).status, 200, 'the house shelf too');
    assert.equal((await readRoute(d, new Request('https://rxn.gg/api/agents?id=nobody'))).status, 404);

    const ran = await signed(d, runner, { kind: 'run', agent: 'basis-sniper', lossUsd: 100, days: 7 });
    assert.equal(ran.status, 200, await ran.clone().text());
    const [run] = await d.store.runs();
    assert.deepEqual([run.account, run.lossUsd, run.until - run.from], [runner.address.toLowerCase(), 100, 7 * DAY]);
    assert.equal((await d.store.runCounts()).get('basis-sniper'), 1);
  });

  const H = 3_600_000;
  const HOUR = Math.floor(NOW / H) * H;
  /** The league's word at a board's hour: withdrawn at `withdrawnAt`, or trading on. */
  const word = (withdrawnAt = null, at = HOUR) => ({ at, withdrawnAt });
  const prepareRun = (d) => signRoute(d, post({ step: 'prepare', kind: 'run', agent: 'trend-rider', lossUsd: 50, days: 7, address: runner.address }));
  const readAgent = (d) => readRoute(d, new Request('https://rxn.gg/api/agents?id=trend-rider'));

  it('one of RXN’s own agents that withdrew itself in the Demo league starts no new run; a creator’s is never asked', async () => {
    const asked = [];
    const AT = Date.parse('2026-11-20T08:00:00Z');
    let league = word();
    const d = deps({ selfWithdrawal: async (id) => (asked.push(id), id === 'trend-rider' ? league : null) });
    // The words were prepared while it traded on; by the signature the league shows it withdrawn.
    const prepared = await (await prepareRun(d)).json();
    assert.ok(prepared.message, JSON.stringify(prepared));
    league = word(AT);
    const signature = await runner.signMessage({ message: prepared.message });
    const refused = await signRoute(d, post({ kind: 'run', agent: 'trend-rider', lossUsd: 50, days: 7, address: prepared.address, nonce: prepared.nonce, issuedAt: prepared.issuedAt, signature }));
    assert.deepEqual([refused.status, (await refused.json()).code], [409, 'withdrawn']);
    assert.equal((await d.store.runs()).length, 0);
    await signed(d, owner, { kind: 'publish', draft: DRAFT });
    assert.equal((await signed(d, runner, { kind: 'run', agent: 'basis-sniper', lossUsd: 100, days: 7 })).status, 200);
    assert.ok(asked.every((id) => id === 'trend-rider'), 'only RXN’s own agents are read in the league');
  });

  it('a self-withdrawal is kept in the store the first time it is seen, and read from there — whatever the league says later', async () => {
    const AT = Date.parse('2026-11-20T08:00:00Z');
    const store = memoryAgentStore();
    const seen = deps({ store, selfWithdrawal: async (id) => (id === 'trend-rider' ? word(AT) : null) });
    const read = await (await readAgent(seen)).json();
    assert.equal(read.agent.withdrawnAt, AT, 'the API and the MCP say it withdrew itself, and when');
    assert.equal(await store.selfWithdrawn('trend-rider'), AT, 'kept the first time it is seen');
    // Later the league cannot be read, or reads it again from a later start: the store still says it withdrew.
    for (const later of [async () => Promise.reject(new Error('league not read')), async () => word(), async () => word(AT + 86_400_000)]) {
      const d = deps({ store, selfWithdrawal: later });
      const again = await (await readAgent(d)).json();
      assert.equal(again.agent.withdrawnAt, AT, 'from the store, never moved');
      const prepare = await prepareRun(d);
      const body = await prepare.json();
      assert.deepEqual([prepare.status, body.code, body.message], [409, 'withdrawn', undefined], 'no words to sign');
    }
    assert.equal(await store.keepSelfWithdrawn('trend-rider', AT + 1), AT, 'the first moment stays');
    assert.equal((await store.runs()).length, 0);
  });

  it('a league that cannot be read and no word of it kept take no new run of RXN’s own agents — a refusal, never a run let through', async () => {
    const d = deps({ selfWithdrawal: async () => Promise.reject(new Error('league not read')) });
    const prepare = await prepareRun(d);
    const body = await prepare.json();
    assert.deepEqual([prepare.status, body.code, body.message], [503, 'league', undefined], 'nothing to sign');
    assert.match(body.error, /could not check/);
    // Words prepared on a board three hours old, at 11:55; at the signature, past noon, the league cannot be read and the
    // word kept is four hours old by then.
    let fails = false;
    const later = deps({ store: d.store, now: HOUR - 5 * 60_000, selfWithdrawal: async () => (fails ? Promise.reject(new Error('league not read')) : word(null, HOUR - 4 * H)) });
    const prepared = await (await prepareRun(later)).json();
    assert.ok(prepared.message, JSON.stringify(prepared));
    fails = true;
    const signature = await runner.signMessage({ message: prepared.message });
    const run = await signRoute({ ...later, now: HOUR + 60_000 }, post({ kind: 'run', agent: 'trend-rider', lossUsd: 50, days: 7, address: prepared.address, nonce: prepared.nonce, issuedAt: prepared.issuedAt, signature }));
    assert.deepEqual([run.status, (await run.json()).code], [503, 'league']);
    assert.equal((await d.store.runs()).length, 0);
    // Runs already signed go on: the MCP still loads it, not said withdrawn.
    const read = await readAgent(d);
    assert.deepEqual([read.status, (await read.json()).agent.withdrawnAt], [200, null]);
    // A build without the league: nothing withdraws itself, nothing is asked.
    assert.equal((await signed(deps(), runner, { kind: 'run', agent: 'trend-rider', lossUsd: 50, days: 7 })).status, 200);
  });

  it('a cold instance with Hyperliquid down takes the word another kept — an hour old, a run; four hours old, a refusal', async () => {
    const store = memoryAgentStore();
    // Another instance read the board an hour ago: Trend Rider traded on.
    await keepBoard(store, { at: HOUR - H, from: DEMO_LEAGUE.start, replays: [{ agent: 'trend-rider', ended: null, endedAt: null, through: HOUR - H }] });
    assert.equal(await store.selfChecked('trend-rider'), HOUR - H);
    // This one starts cold: its reader has no board, and every ask of Hyperliquid fails.
    const venueDown = demoLeagueReader(async () => Promise.reject(new Error('Hyperliquid answered 429')));
    const cold = (now) => deps({ store, now, selfWithdrawal: (id) => selfWithdrawal(id, () => venueDown(now, true), true) });
    const prepare = await prepareRun(cold(NOW));
    assert.equal(prepare.status, 200, await prepare.clone().text());
    assert.ok((await prepare.json()).message, 'words to sign');
    assert.equal((await signed(cold(NOW + 60_000), runner, { kind: 'run', agent: 'trend-rider', lossUsd: 50, days: 7 })).status, 200, 'a minute later, the venue still resting: the same word');
    assert.equal((await store.runs()).length, 1);
    // The same word, four hours old: nothing fresh can tell — no run.
    const late = await prepareRun(cold(HOUR - H + 4 * H));
    assert.deepEqual([late.status, (await late.json()).code], [503, 'league']);
    // Three hours is the same limit a warm instance's last board stands in for (`STALE_MS`).
    assert.equal(WORD_MS, STALE_MS);
    assert.equal((await prepareRun(cold(HOUR - H + 3 * H + 59 * 60_000))).status, 200, 'three hours after its board: still its word');
  });

  it('a cold instance whose read of the league is slower than the wait takes the word kept — never a refusal for the wait alone', async () => {
    const store = memoryAgentStore();
    await store.keepSelfChecked('trend-rider', HOUR - H);
    const slow = deps({ store, leagueWaitMs: 20, selfWithdrawal: () => new Promise(() => {}) });
    assert.equal((await prepareRun(slow)).status, 200);
    // With no word kept, the wait ends in a refusal: the league could not say in time.
    const none = deps({ leagueWaitMs: 20, selfWithdrawal: () => new Promise(() => {}) });
    assert.deepEqual([(await prepareRun(none)).status, LEAGUE_WAIT_MS], [503, 5_000]);
  });

  it('a warm instance whose standing-in board shows the withdrawal refuses the run and keeps it at once — every instance refuses after', async () => {
    const AT = HOUR - 3 * H;
    const store = memoryAgentStore();
    // Hyperliquid is down; the last board this instance read, two hours old, stands in — and shows Trend Rider withdrawn.
    const standIn = { at: HOUR - 2 * H, from: DEMO_LEAGUE.start, replays: [{ agent: 'trend-rider', ended: 'CEILING', endedAt: AT, through: AT }] };
    const warm = deps({ store, selfWithdrawal: (id) => selfWithdrawal(id, async () => standIn, true) });
    const prepare = await prepareRun(warm);
    assert.deepEqual([prepare.status, (await prepare.json()).code], [409, 'withdrawn']);
    assert.equal(await store.selfWithdrawn('trend-rider'), AT, 'kept in the store at once');
    // A cold instance, Hyperliquid down, a fresh «trades on» kept from before: the withdrawal stands over it.
    await store.keepSelfChecked('trend-rider', HOUR);
    const venueDown = demoLeagueReader(async () => Promise.reject(new Error('down')));
    const cold = deps({ store, selfWithdrawal: (id) => selfWithdrawal(id, () => venueDown(NOW, true), true) });
    assert.deepEqual([(await prepareRun(cold)).status, (await (await readAgent(cold)).json()).agent.withdrawnAt], [409, AT]);
    // A withdrawal any page's read of the league sees is kept the same way, before anyone asks for a run.
    const other = memoryAgentStore();
    await keepBoard(other, standIn);
    assert.deepEqual([await other.selfWithdrawn('trend-rider'), await other.selfChecked('trend-rider')], [AT, null]);
  });

  it('RXN’s MCP never waits on a cold read of the league — it loads the agent at once, with what the store keeps', async () => {
    const AT = Date.parse('2026-11-20T08:00:00Z');
    const never = () => new Promise(() => {});
    const started = Date.now();
    const read = await readAgent(deps({ selfWithdrawal: never }));
    assert.deepEqual([read.status, (await read.json()).agent.withdrawnAt], [200, null]);
    const store = memoryAgentStore();
    await store.keepSelfWithdrawn('trend-rider', AT);
    assert.equal((await (await readAgent(deps({ store, selfWithdrawal: never }))).json()).agent.withdrawnAt, AT);
    assert.ok(Date.now() - started < 1_000, `${Date.now() - started} ms, not the ${LEAGUE_WAIT_MS} ms a run waits`);
    assert.equal(READ_WAIT_MS, 0);
    // A board in hand is read at once.
    assert.equal((await (await readAgent(deps({ selfWithdrawal: async () => word(AT) }))).json()).agent.withdrawnAt, AT);
  });

  it('Redis keeps a self-withdrawal once, under the agent and the league’s start — the first moment, never moved', async () => {
    const { call, hash, sent } = memoryRedis();
    const store = redisAgentStore(call, 'rxn:agents:test:');
    assert.equal(await store.selfWithdrawn('trend-rider'), null);
    assert.equal(await store.keepSelfWithdrawn('trend-rider', 1_795_000_000_000), 1_795_000_000_000);
    assert.equal(await store.keepSelfWithdrawn('trend-rider', 1_796_000_000_000), 1_795_000_000_000);
    assert.equal(await store.selfWithdrawn('trend-rider'), 1_795_000_000_000);
    assert.equal(await store.selfWithdrawn('breakout-scout'), null);
    assert.deepEqual([...(await store.selfWithdrawals(['trend-rider', 'breakout-scout']))], [['trend-rider', 1_795_000_000_000]]);
    // Under `<id>@<league start>`: a league that starts again on another day reads nothing of this one — no field to clear.
    assert.deepEqual([...hash('rxn:agents:test:self-withdrawn').keys()], [`trend-rider@${DEMO_LEAGUE.start}`]);
    assert.equal(selfFieldOf('trend-rider', DEMO_LEAGUE.start + 86_400_000), `trend-rider@${DEMO_LEAGUE.start + 86_400_000}`);
    const next = redisAgentStore(async (cmd) => (cmd[0] === 'HGET' ? hash(cmd[1]).get(`trend-rider@${DEMO_LEAGUE.start + 86_400_000}`) ?? null : call(cmd)), 'rxn:agents:test:');
    assert.equal(await next.selfWithdrawn('trend-rider'), null, 'the next league’s field is empty');
    // «Trades on» with its hour: sent once an hour by an instance, and never an older hour over the one kept.
    const before = sent.length;
    await store.keepSelfChecked('trend-rider', 1_795_003_600_000);
    await store.keepSelfChecked('trend-rider', 1_795_003_600_000);
    await store.keepSelfChecked('trend-rider', 1_795_000_000_000);
    assert.deepEqual(sent.slice(before).map((cmd) => cmd[0]), ['EVAL'], 'one write for the hour, only past the hour kept');
    assert.equal(await store.selfChecked('trend-rider'), 1_795_003_600_000);
    assert.equal(hash('rxn:agents:test:self-checked').get(`trend-rider@${DEMO_LEAGUE.start}`), '1795003600000');
    assert.ok(sent.every((cmd) => ['HGET', 'HSETNX', 'EVAL', 'HMGET'].includes(cmd[0])));
  });

  it('the id is the first creator’s; another wallet cannot take it, nor the house shelf’s', async () => {
    const d = deps();
    await signed(d, owner, { kind: 'publish', draft: DRAFT });
    assert.equal((await signed(d, runner, { kind: 'publish', draft: DRAFT })).status, 409);
    assert.equal((await signed(d, runner, { kind: 'publish', draft: { ...DRAFT, id: 'trend-rider' } })).status, 409);
  });

  it('a signature over other words is refused: the draft changed after the wallet saw it', async () => {
    const d = deps();
    const prepared = await (await signRoute(d, post({ step: 'prepare', kind: 'publish', draft: DRAFT, address: owner.address }))).json();
    const signature = await owner.signMessage({ message: prepared.message });
    const swapped = await signRoute(d, post({ kind: 'publish', draft: { ...DRAFT, maxLeverage: 20 }, address: prepared.address, nonce: prepared.nonce, issuedAt: prepared.issuedAt, signature }));
    assert.equal(swapped.status, 400);
    assert.match((await swapped.json()).error, /not from this wallet/);
    assert.equal((await d.store.listings()).length, 0);
  });

  it('a closed market takes no publish and no run, but a creator still sees their own; another site’s page is refused', async () => {
    const d = deps({ open: false });
    assert.equal((await signRoute(d, post({ step: 'prepare', kind: 'run', agent: 'trend-rider', lossUsd: 50, days: 7, address: runner.address }))).status, 404);
    const mine = await signed(d, owner, { kind: 'view' });
    assert.equal(mine.status, 200);
    assert.deepEqual((await mine.json()).agents, []);
    const foreign = new Request('https://rxn.gg/api/agents', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': '2', 'sec-fetch-site': 'cross-site' }, body: '{}' });
    assert.equal((await signRoute(deps(), foreign)).status, 403);
  });

  it('a creator’s own page: their agents, and what the wallet is owed from the books', async () => {
    const d = deps();
    await signed(d, owner, { kind: 'publish', draft: DRAFT });
    const me = owner.address.toLowerCase();
    await d.partners.keep([
      parseStatement({
        v: 1,
        kind: 'rxn.partners-statement',
        week: { label: '2026-W45', start: '2026-11-02', end: '2026-11-08' },
        readAt: NOW,
        complete: true,
        rules: { shareBps: 2500, months: 12, payoutMinMicro: 10 * M },
        lines: [],
        standings: [],
        due: [],
        dueMicro: 0,
        voided: [],
        voidedBy: { self: 0, before: 0, linked: 0, ring: 0, unchecked: 0 },
        bindings: 0,
        totals: [],
        stray: [],
        notes: [],
        agents: [{ agent: 'basis-sniper', creator: me, shareBps: 3000, runs: 1, runners: 1, trades: 11, volumeMicro: 0, feesMicro: 40 * M, earnedMicro: 12 * M, uncreditedMicro: 0, pnlMicro: 6 * M, budgetMicro: 100 * M }],
      }),
    ]);
    const mine = await (await signed(d, owner, { kind: 'view' })).json();
    assert.equal(mine.earnedMicro, 12 * M);
    assert.deepEqual(mine.wallet, { earnedMicro: 12 * M, paidMicro: 0, owedMicro: 12 * M });
    assert.equal(mine.agents[0].record.ranked, true);
  });
});

describe('the pages’ words', () => {
  it('every word in the dictionary, namespace «agents»: plurals and values in, no promise anywhere', async () => {
    const { default: en } = await import('../../i18n/messages/en/index.ts');
    const { getT } = await import('../../i18n/server.ts');
    const t = getT('en', 'agents');
    assert.equal(t('card.runs', { n: 1 }), '1 run');
    assert.equal(t('card.runs', { n: 1200 }), '1,200 runs');
    assert.equal(t('run.go', { usd: '$50' }), 'Run with $50');
    for (const code of ['notAgent', 'address', 'nameLength', 'nameOfficial', 'pitchLength', 'strategyLength', 'link', 'handle', 'promise', 'plain', 'markets', 'leverage', 'budget', 'days', 'closed', 'bad', 'stale', 'signer', 'taken', 'tooMany', 'unknown', 'runs', 'busy']) assert.ok(en.agents.errors[code], `a refusal «${code}» has words`);
    assert.equal(t('errors.budget', { min: 10, max: 100_000 }), 'The budget is 10 to 100,000 US dollars, in whole dollars.');
    for (const l of HOUSE) assert.equal(t(`house.${l.id}.strategy`), l.strategy, 'the MCP and the page say the same strategy');
    assert.equal(t('creator.row', { head: 'New', n: 0, earned: '$0' }), 'New · 0 runs · earned $0, win or lose');
    assert.equal(t('card.returnLine', { weeks: 1 }), 'on budget · 1 week');
    const leaves = (o) => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : leaves(v)));
    for (const text of leaves(en.agents)) assert.equal(wordsProblem(text.replace(/rxn\.gg\/agents/g, '')), null, `the market says no promise: ${text}`);
    assert.equal(en.meta.agents.title, 'RXN Agents | Pick an agent. It trades for you.');
  });

  it('a return, dollars, who made it, the one number', async () => {
    const { getFormat } = await import('../../i18n/server.ts');
    const f = getFormat('en');
    assert.deepEqual([returnOf(1240, f), returnOf(-310, f), returnOf(0, f), returnOf(123_456, f)], ['+12.4%', '-3.1%', '0%', '+1,235%']);
    assert.deepEqual([usdOf(0, f), usdOf(12.4 * M, f), usdOf(-18.5 * M, f), usdOf(1_284.4 * M, f)], ['$0', '$12.40', '-$18.50', '$1,284']);
    // Another language's own separators, never a format written by hand; the dollar sign as exchanges write it.
    assert.equal(usdOf(1_284.4 * M, getFormat('uk')).replace(/\s/g, ' '), '$1 284');
    assert.deepEqual([creatorOf(C), creatorOf(null)], ['0xcccc…cccc', 'RXN']);
    const { getT } = await import('../../i18n/server.ts');
    const t = getT('en', 'agents');
    assert.equal(headlineOf(null, t, f).value, 'New');
    assert.deepEqual(headlineOf({ ranked: true, returnBps: 1240, weeks: 4 }, t, f), { value: '+12.4%', tone: 'up', label: 'on budget · 4 weeks' });
  });

  it('a run starts with the mandate the MCP server reads, filled in, and the MCP with the agent’s address — from the package, never a repository path', () => {
    const start = startOf(listing(), { account: A, agentKey: B, lossUsd: 100, days: 7 }, 'rxn-pkg');
    assert.equal(start.mandate, `npx -y rxn-pkg mandate --account ${A} --agent ${B} --max-loss 100 --max-leverage 3 --markets BTC,ETH --days 7 --sign --out rxn-mandate.json`);
    assert.match(start.connect, /-e RXN_MCP_AGENT=basis-sniper -- npx -y rxn-pkg$/);
    assert.match(start.connect, /-e RXN_AGENT_KEY_FILE=\$HOME\/\.rxn\/agent-key /, 'the config holds a path, where `connect` keeps the key');
    assert.doesNotMatch(start.connect, /RXN_AGENT_KEY=/, 'never the key itself');
    assert.match(startOf({ ...listing(), markets: '*' }, { account: A, lossUsd: 50, days: 1 }, 'rxn-pkg').mandate, /--agent 0xYOUR_AGENT_KEY_ADDRESS .* --markets '\*'/);
    assert.deepEqual(Object.keys(start), ['mandate', 'connect'], 'the sentence to say is the words’ (`run.say`)');
    assert.equal(readOnlyConnectOf('rxn-pkg'), 'claude mcp add rxn --scope user -- npx -y rxn-pkg --read-only', 'the server itself refuses a trade tool');
    for (const command of [start.mandate, start.connect, readOnlyConnectOf('rxn-pkg')]) assert.doesNotMatch(command, /apps\/rxn-mcp|src\/cli\.ts|\$PWD\/apps/, 'no path into this repository');
  });

  it('without a published package the run card gives no command and says so, in every language', () => {
    const card = readFileSync(new URL('../../components/agents/RunAgent.tsx', import.meta.url), 'utf8');
    assert.match(card, /AGENTS\.package/);
    assert.match(card, /run\.packageSoon/);
    assert.doesNotMatch(card, /detailsRepo/);
    for (const lang of readdirSync(new URL('../../i18n/messages/', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
      const words = readFileSync(new URL(`../../i18n/messages/${lang}/agents.ts`, import.meta.url), 'utf8');
      assert.doesNotMatch(words, /github\.com|detailsRepo/, `${lang}: no repository named on the site`);
      assert.match(words, /packageSoon: '/, `${lang}: the honest line`);
    }
  });
});

describe('withdrawals and modes over HTTP', () => {
  const owner = privateKeyToAccount(generatePrivateKey());
  const runner = privateKeyToAccount(generatePrivateKey());
  const NOW = Date.parse('2026-11-03T12:00:00Z');
  const deps = (over = {}) => ({ store: memoryAgentStore(), partners: memoryPartnerStore(), open: true, recover: recoverSigner, checksum, now: NOW, onVercel: false, ...over });
  const post = (body) => new Request('https://rxn.gg/api/agents', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(JSON.stringify(body).length), 'sec-fetch-site': 'same-origin' }, body: JSON.stringify(body) });
  const signed = async (d, account, ask) => {
    const prepared = await (await signRoute(d, post({ step: 'prepare', ...ask, address: account.address }))).json();
    if (!prepared.message) return { status: 'refused', body: prepared };
    const signature = await account.signMessage({ message: prepared.message });
    const r = await signRoute(d, post({ ...ask, address: prepared.address, nonce: prepared.nonce, issuedAt: prepared.issuedAt, signature }));
    return { status: r.status, body: await r.json() };
  };

  it('its creator withdraws it — market open or not: no new run; the MCP still loads it for the runs signed; its record stays', async () => {
    const d = deps();
    await signed(d, owner, { kind: 'publish', draft: DRAFT });
    assert.equal((await signed(d, runner, { kind: 'run', agent: DRAFT.id, lossUsd: 50, days: 7 })).status, 200);
    const foreign = await signed(d, runner, { kind: 'withdraw', agent: DRAFT.id });
    assert.deepEqual([foreign.status, foreign.body.code], ['refused', 'notYours']);
    const gone = await signed({ ...d, open: false }, owner, { kind: 'withdraw', agent: DRAFT.id });
    assert.equal(gone.status, 200, JSON.stringify(gone.body));
    assert.equal(gone.body.agent.withdrawnAt, NOW);
    const again = await signed(d, runner, { kind: 'run', agent: DRAFT.id, lossUsd: 50, days: 7 });
    assert.deepEqual([again.status, again.body.code], ['refused', 'withdrawn']);
    const read = await (await readRoute(d, new Request(`https://rxn.gg/api/agents?id=${DRAFT.id}`))).json();
    assert.equal(read.agent.withdrawnAt, NOW);
    assert.equal((await d.store.runs()).length, 1, 'the run signed before stays');
    assert.equal((await d.store.listing(DRAFT.id)).name, DRAFT.name, 'its words stay');
    assert.equal((await signed(d, owner, { kind: 'withdraw', agent: 'trend-rider' })).body.code, 'notYours', 'the house shelf is RXN’s');
  });

  it('one that places no orders takes no run, and an agent key has nothing to load', async () => {
    const d = deps();
    await signed(d, owner, { kind: 'publish', draft: { ...DRAFT, mode: 'research' } });
    const ran = await signed(d, runner, { kind: 'run', agent: DRAFT.id, lossUsd: 50, days: 7 });
    assert.deepEqual([ran.status, ran.body.code], ['refused', 'mode']);
    const read = await readRoute(d, new Request(`https://rxn.gg/api/agents?id=${DRAFT.id}`));
    assert.equal(read.status, 409);
    assert.equal((await read.json()).code, 'mode');
  });
});
