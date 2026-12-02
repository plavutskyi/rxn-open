import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';

import { askFreeOf, askStartOf, CREATE, createCapOf, createOpenOf, createProblemOf, exampleOf, figuresOf, hireOf, liveRecordOf, liveStandOf, newWhyOf, riskWordOf, setupOf, signLinkOf, tabOf, tabPathOf, tradedOf, usdOf, withCreate } from './hub.ts';
import { limitsOfQuery, limitsQueryOf } from './limits.ts';
import { AGENT } from './rules.ts';
import { agents2On, agents2SwitchOf, AGENTS2_SWITCH } from './switch.ts';

/**
 * The agents page apart from bots — its switch, its tabs, each card's figures from real fills or else its Demo
 * replay said as Demo, «Hire» only where hiring can start, and «Create agent»'s limits and the words handed to one's AI.
 */

const DAY = 86_400_000;
const START = Date.UTC(2026, 10, 13);

test('RXN_AGENTS2: on only by its word; off when unset; anything else reads as off', () => {
  assert.equal(AGENTS2_SWITCH, 'RXN_AGENTS2');
  for (const word of ['1', 'true', 'YES', ' on ']) assert.equal(agents2SwitchOf(word), true, word);
  for (const word of [undefined, '', '0', 'false', 'no', 'OFF']) assert.equal(agents2SwitchOf(word), false, String(word));
  assert.equal(agents2SwitchOf('maybe'), null);
  assert.equal(agents2On({}), false);
  assert.equal(agents2On({ RXN_AGENTS2: 'on' }), true);
  assert.equal(agents2On({ RXN_AGENTS2: 'maybe' }), false);
});

test('three tabs at their own addresses; anything else — the old On-chain too — is Top agents; the form beside Top agents and My agents', () => {
  assert.deepEqual(['top', 'versus', 'mine', 'onchain', 'VERSUS', 'nope', undefined, 3].map(tabOf), ['top', 'versus', 'mine', 'top', 'versus', 'top', 'top', 'top']);
  assert.equal(tabPathOf('top'), '/agents');
  assert.equal(tabPathOf('versus'), '/agents?tab=versus');
  assert.deepEqual(['top', 'versus', 'mine'].map(withCreate), [true, false, true]);
});

/** A Demo replay as the league gives it: net marks from zero, an order list, just holding beside it. */
function replay(over = {}) {
  return {
    agent: 'trend-rider',
    budgetUsd: 200,
    from: START,
    through: START + 4 * DAY,
    netUsd: -6,
    returnBps: -300,
    drawdownUsd: 10,
    drawdownBps: 500,
    feesUsd: 1,
    fundingUsd: 0,
    orders: 3,
    trades: 1,
    wins: 0,
    losses: 1,
    lastOrderAt: START + 3 * DAY,
    ended: null,
    endedAt: null,
    hold: { netUsd: 4, returnBps: 200, drawdownUsd: 2, drawdownBps: 100 },
    holdCurve: [[START, 0], [START + 2 * DAY, 2], [START + 4 * DAY, 4]],
    score: null,
    days: 4,
    open: [],
    curve: [[START, 0], [START + DAY, 4], [START + 2 * DAY, -6], [START + 4 * DAY, -6]],
    recent: [
      { at: START + 3 * DAY, coin: 'BTC', action: 'close', long: true, notionalUsd: 100, price: 1, pnlUsd: -6, feeUsd: 0.1 },
      { at: START + DAY, coin: 'BTC', action: 'open', long: true, notionalUsd: 100, price: 1, pnlUsd: null, feeUsd: 0.1 },
    ],
    ...over,
  };
}

test('the shelf holds only agents with a trade to show: real fills, or a replay that placed an order — never a card of zeros', () => {
  assert.equal(tradedOf(figuresOf({ live: null, replay: replay() }), replay()), true, 'a replay that traded');
  const still = replay({ orders: 0, trades: 0, wins: 0, losses: 0, lastOrderAt: null, netUsd: 0, returnBps: 0, drawdownUsd: 0, drawdownBps: 0, recent: [], curve: [[START, 0], [START + 4 * DAY, 0]] });
  const zeros = figuresOf({ live: null, replay: still });
  assert.equal(zeros.source, 'demo', 'the replay still has figures: «0%», «Trades 0»');
  assert.equal(tradedOf(zeros, still), false, '…so it is not on the shelf');
  assert.equal(tradedOf(null, null), false, 'no record at all');
  assert.equal(tradedOf({ source: 'new', period: { kind: 'weeks', n: 1 }, returnBps: null, drawdownBps: null, trades: 3, curve: [], hold: [] }, null), true, 'real fills under the ranking’s floor');
});

test('the example card leads where the head would: the form where creating is open, else one’s own AI', () => {
  assert.deepEqual(exampleOf(true), { path: '/agents#create', action: 'create' });
  assert.deepEqual(exampleOf(false), { path: '/agents?tab=mine#connect', action: 'connect' });
});

test('the page draws no «Soon»: no On-chain tab, Versus only in its build, the form only where creating is open, an example on an empty shelf', () => {
  const src = (path) => readFileSync(new URL(`../../components/agents/${path}`, import.meta.url), 'utf8');
  const hub = src('Hub.tsx');
  assert.doesNotMatch(hub, /onchain|tabs\.soon|versusSoon|h\.soon/);
  assert.match(hub, /const tabs = HUB_TABS\.filter\(\(key\) => key !== 'versus' \|\| VERSUS_ON\);/);
  assert.match(hub, /const create = formLeads \? \(/);
  // Agents with a trade first; after them RXN's own that wait for their market, each saying why.
  assert.match(hub, /const shown = \[\.\.\.all\.filter\(traded\), \.\.\.all\.filter\(waiting\)\];/);
  assert.match(hub, /const waiting = \(e: ReturnType<typeof entryOf>\) => !traded\(e\) && e\.card\.standing === 'open' && e\.wait !== null;/);
  assert.match(hub, /const away = withdrawn\.map\(entryOf\)\.filter\(traded\);/);
  assert.match(hub, /shown\.length \? shown\.map\(cardOf\) : <ExampleCard /);
  assert.doesNotMatch(src('HubCreate.tsx'), /w\.soon/);
  const demo = src('Demo.tsx');
  assert.match(demo, /const traded = league \? league\.replays\.filter\(\(r\) => r\.orders > 0\) : \[\];/);
  assert.match(demo, /\{traded\.length \|\| waiting\.length \? \(\s*<ol className=\{d\.board\}>/);
  assert.match(demo, /\) : \(\s*<div className=\{d\.example\}>/, 'with no agent at all, one example card');
  const arena = src('Arena.tsx');
  assert.match(arena, /\{say\.live === 'table' \|\| say\.live === 'unavailable' \? \(/, 'an untouched Live board is not drawn');
  assert.doesNotMatch(arena, /FirstRun|live\.first|live\.empty/);
});

const span = (over = {}) => ({ from: '2026-10-19', through: '2026-11-15', weeks: 4, fills: 0, closes: 0, netMicro: 0, feesMicro: 0, fundingMicro: 0, drawdownMicro: 0, returnBps: null, drawdownBps: null, stops: 0, liquidations: 0, slipBps: null, slipOrders: 0, runners: 0, accounts: 0, unread: 0, unreadWeeks: 0, older: 0, olderThrough: null, ...over });

test("a card's figures: a Demo replay shorter than 30 days says its start, its loss and its fall — marked Demo", () => {
  const f = figuresOf({ live: null, replay: replay() });
  assert.equal(f.source, 'demo');
  assert.deepEqual(f.period, { kind: 'since', at: START });
  assert.equal(f.returnBps, -300, 'a loss, as plainly as a gain');
  assert.equal(f.drawdownBps, 500, 'from the top of +4 to −6 on a budget of 200');
  assert.equal(f.trades, 1, 'the whole record: the window covers it');
  assert.equal(f.curve.length, 4);
  assert.deepEqual(f.hold.at(-1), [START + 4 * DAY, 4]);
});

test('a Demo replay longer than 30 days: the last 30 days, and its trades only when the kept orders reach back that far', () => {
  const long = replay({
    through: START + 40 * DAY,
    curve: [[START, 0], [START + 5 * DAY, 20], [START + 10 * DAY, 10], [START + 30 * DAY, 30], [START + 40 * DAY, 25]],
    holdCurve: [[START, 0], [START + 40 * DAY, 8]],
    orders: 90,
    trades: 30,
    recent: [{ at: START + 39 * DAY, coin: 'ETH', action: 'close', long: false, notionalUsd: 50, price: 1, pnlUsd: 2, feeUsd: 0.1 }],
  });
  const f = figuresOf({ live: null, replay: long });
  assert.deepEqual(f.period, { kind: 'days', n: 30 });
  assert.equal(f.returnBps, 750, '+10 → +25 since the window began, over 200');
  assert.equal(f.drawdownBps, 250, '30 → 25');
  assert.equal(f.trades, null, '90 orders, one kept: the 30 days cannot be counted from it');
});

const WEEKS = [[START - 70 * DAY, START - 63 * DAY, 9], [START - 14 * DAY, START - 7 * DAY, -1.5], [START - 7 * DAY, START, 0.25]];

test('real fills past the floor come first: a live record shows its last weeks, never its replay — figure and curve over the same weeks', () => {
  const live = { recent: span({ fills: 14, returnBps: -120, drawdownBps: 340 }), all: span({ fills: 20, returnBps: 500, drawdownBps: 900 }), weeks: WEEKS, recentWeeks: WEEKS.slice(1) };
  const f = figuresOf({ live, replay: replay() });
  assert.equal(f.source, 'live');
  assert.deepEqual(f.period, { kind: 'weeks', n: 4 });
  assert.deepEqual([f.returnBps, f.drawdownBps, f.trades], [-120, 340, 14]);
  assert.deepEqual(f.curve, [[START - 14 * DAY, 0], [START - 7 * DAY, -1.5], [START, -1.25]], 'the last weeks only — not the whole record');
  assert.equal(figuresOf({ live: { ...live, all: span() }, replay: null }), null, 'a statement line with no fill is no record');
  assert.equal(figuresOf({ live: null, replay: replay({ through: START }) }), null, 'a replay before its first candle closed');
  assert.equal(riskWordOf({ maxLeverage: 3, live, replay: null }), 'medium');
  assert.equal(riskWordOf({ maxLeverage: 2, live: null, replay: replay({ drawdownBps: 1_600 }) }), 'high');
  assert.equal(riskWordOf({ maxLeverage: 2, live: null, replay: null }), 'low');
});

test('the ranking’s floor: under it in the last weeks — the whole record once that has it; under it in all — «New», never a percent', () => {
  assert.equal(AGENT.rankMinTrades, 10);
  // 9 fills lately, 20 in all: its whole record, since its first week — figure, fall, trades and curve alike.
  const proven = { recent: span({ fills: 9, returnBps: 3_000, drawdownBps: 50 }), all: span({ from: '2026-09-01', weeks: 7, fills: 20, returnBps: 450, drawdownBps: 900 }), weeks: WEEKS, recentWeeks: WEEKS.slice(1) };
  assert.equal(liveStandOf(proven), 'all');
  const p = figuresOf({ live: proven, replay: null });
  assert.equal(p.source, 'live');
  assert.deepEqual(p.period, { kind: 'since', at: Date.UTC(2026, 8, 1) });
  assert.deepEqual([p.returnBps, p.drawdownBps, p.trades], [450, 900, 20]);
  assert.equal(p.curve.length, WEEKS.length + 1, 'its whole record');
  // 3 fills on a small budget: +300 % is no result — «New», the count, no curve.
  const thin = { recent: span({ fills: 3, returnBps: 30_000 }), all: span({ fills: 3, returnBps: 30_000, drawdownBps: 0 }), weeks: WEEKS.slice(2), recentWeeks: WEEKS.slice(2) };
  assert.equal(liveStandOf(thin), 'new');
  const n = figuresOf({ live: thin, replay: null });
  assert.equal(n.source, 'new');
  assert.deepEqual([n.returnBps, n.drawdownBps, n.trades, n.curve.length], [null, null, 3, 0]);
  // …and with a Demo replay, the replay — said as Demo — stands in its place, never mixed with the fills.
  assert.equal(figuresOf({ live: thin, replay: replay() }).source, 'demo');
  // A record with fills only before its last weeks: never «0 weeks · — · 0».
  const old = { recent: span({ weeks: 0, fills: 0, returnBps: null }), all: span({ fills: 4, returnBps: 100 }), weeks: WEEKS.slice(0, 1), recentWeeks: [] };
  assert.equal(figuresOf({ live: old, replay: null }).source, 'new');
  assert.deepEqual([newWhyOf(n), newWhyOf(p), newWhyOf(null)], ['trades', null, null], 'under the floor: too few trades; a result: nothing to say');
});

test('«New» with enough trades but no budget in its statements says so — never «a result shows from 10» to one with 12', () => {
  const unbudgeted = { recent: span({ fills: 12, returnBps: null }), all: span({ fills: 12, returnBps: null, drawdownBps: null }), weeks: WEEKS.slice(1), recentWeeks: WEEKS.slice(1) };
  assert.equal(liveStandOf(unbudgeted), 'new');
  const f = figuresOf({ live: unbudgeted, replay: null });
  assert.deepEqual([f.source, f.trades, f.returnBps], ['new', 12, null]);
  assert.equal(newWhyOf(f), 'budget');
  assert.equal(newWhyOf({ ...f, trades: AGENT.rankMinTrades - 1 }), 'trades');
  const card = readFileSync(new URL('../../components/agents/HubCard.tsx', import.meta.url), 'utf8');
  assert.match(card, /newWhy === 'budget'\s*\? t\('hub\.card\.noBudget'/, 'the card says its own line for it');
});

test('a live record comes from the statements: weeks with a fill of the agent, none before it was published', () => {
  const line = (agent, trades, pnl) => ({ agent, creator: null, shareBps: 0, runs: 1, runners: 1, trades, volumeMicro: 1_000_000_000, feesMicro: 0, earnedMicro: 0, uncreditedMicro: 0, pnlMicro: pnl, budgetMicro: 100_000_000 });
  const weeks = [
    { start: '2026-11-02', end: '2026-11-08', lines: [line('carry-desk', 6, 2_500_000)] },
    { start: '2026-10-26', end: '2026-11-01', lines: [line('carry-desk', 4, -1_000_000), line('other', 9, 1)] },
    { start: '2026-10-19', end: '2026-10-25', lines: [line('carry-desk', 3, 9_000_000)] },
  ];
  const live = liveRecordOf(weeks, 'carry-desk', Date.UTC(2026, 9, 26, 12));
  assert.equal(live.all.fills, 10, 'the week before it was published is not its record');
  assert.deepEqual(live.weeks.map((w) => w[2]), [-1, 2.5], 'oldest first, in dollars');
  assert.deepEqual(live.recentWeeks.map((w) => w[2]), [-1, 2.5], 'the ranking’s last weeks: all three here, none before it was published');
  assert.equal(live.weeks[0][1], Date.UTC(2026, 10, 2), 'a week ends at the close of its Sunday');
  assert.equal(liveRecordOf(weeks, 'nobody', 0), null);
});

test('Hire is the agent page’s own «Run», only where a run can start; otherwise the card opens the agent’s page', () => {
  const base = { id: 'trend-rider', runnable: true, trades: true, canRun: false, replay: true };
  assert.deepEqual(hireOf({ ...base, canRun: true }), { kind: 'hire', href: '/agents/trend-rider#run' });
  assert.deepEqual(hireOf(base), { kind: 'open', href: '/agents/trend-rider#demo' }, 'no run can start: never a dead end, never «Follow» of nobody');
  assert.deepEqual(hireOf({ ...base, canRun: true, trades: false, replay: false }), { kind: 'open', href: '/agents/trend-rider' }, 'one that places no orders is never hired');
  assert.deepEqual(hireOf({ ...base, canRun: true, runnable: false, replay: false }), { kind: 'open', href: '/agents/trend-rider' });
});

const draft = (over = {}) => ({ goal: 'Trade BTC and ETH trends on the 4-hour chart.', lossUsd: 50, leverage: 3, markets: ['BTC', 'ETH'], days: 7, ask: true, ...over });

test('Create agent offers only what a signed mandate keeps: loss, leverage, markets, days — no budget it cannot hold', () => {
  assert.equal(createProblemOf(draft()), null);
  assert.equal(createProblemOf(draft({ goal: '   ' })), 'GOAL');
  assert.equal(createProblemOf(draft({ goal: 'x'.repeat(CREATE.goalMax + 1) })), 'GOAL_LONG');
  assert.equal(createProblemOf(draft({ lossUsd: Number.NaN })), 'LOSS');
  assert.equal(createProblemOf(draft({ lossUsd: 9 })), 'LOSS');
  assert.equal(createProblemOf(draft({ lossUsd: 100_001 })), 'LOSS');
  assert.equal(createProblemOf(draft({ leverage: 4 })), 'LEVERAGE', 'only the signing page’s own choices');
  assert.equal(createProblemOf(draft({ leverage: 50 })), 'LEVERAGE');
  assert.equal(createProblemOf(draft({ markets: [] })), 'MARKETS');
  assert.equal(createProblemOf(draft({ markets: ['BTC', 'xyz:NVDA'] })), 'MARKETS');
  assert.equal(createProblemOf(draft({ days: 3 })), 'DAYS');
  assert.equal(createProblemOf(draft({ lossUsd: 10.5 })), null, 'cents are fine');
  assert.deepEqual([usdOf('500'), usdOf('$1,000'), usdOf('12.5'), usdOf('1.234'), usdOf('abc')].map((n) => (Number.isNaN(n) ? 'NaN' : n)), [500, 1000, 12.5, 'NaN', 'NaN']);
  // A phone's decimal key is a comma in uk, ru, fr, es, pt, id, tr, vi: «50,5» is $50.50 — never $505, a loss ten times over.
  assert.deepEqual(['50,5', '50,05', '1 000,5', '1,000', '1,000.5', '50,5.5', '1.000,5'].map((t) => (Number.isNaN(usdOf(t)) ? 'NaN' : usdOf(t))), [50.5, 50.05, 1000.5, 1000, 1000.5, 'NaN', 'NaN']);
  assert.equal(createProblemOf(draft({ lossUsd: usdOf('50,5') })), null);
  assert.equal(createCapOf(usdOf('50,5')), 1_010, 'the most it may hold follows the loss as read');
  assert.deepEqual(CREATE.start, { lossUsd: 50, leverage: 3, markets: ['BTC', 'ETH'], days: 7 }, 'the signing page’s own start');
  assert.equal('budgetUsd' in CREATE.start, false);
  // The most it may hold: the mandate's own rule, 20 × the loss — the figure the form shows beside the loss.
  assert.deepEqual([createCapOf(50), createCapOf(10.5), createCapOf(5), createCapOf(Number.NaN)], [1_000, 210, null, null]);
});

test('«Continue» on its own key carries every limit to rxn.gg/agents/connect — the page there reads back exactly them', () => {
  const d = draft({ ask: false, lossUsd: 120.5, leverage: 5, markets: ['SOL', 'BTC'], days: 14 });
  assert.equal(signLinkOf(d), '/agents/connect?loss=120.5&leverage=5&markets=BTC,SOL&days=14');
  assert.equal(signLinkOf(d, 'testnet'), '/agents/connect?loss=120.5&leverage=5&markets=BTC,SOL&days=14&network=testnet', 'a testnet site says its network, as the agent’s own link does');
  const read = limitsOfQuery(new URL(signLinkOf(d), 'https://rxn.gg').search);
  assert.deepEqual(read, { limits: { lossUsd: 120.5, leverage: 5, markets: ['BTC', 'SOL'], days: 14 }, refused: [] });
  // The agent's own link: its address first, these limits added after it.
  const agent = `https://rxn.gg/agents/connect?agent=0x${'ab'.repeat(20)}&${limitsQueryOf({ lossUsd: 50, leverage: 3, markets: ['BTC', 'ETH'], days: 7 })}`;
  assert.deepEqual(limitsOfQuery(new URL(agent).search).limits, { lossUsd: 50, leverage: 3, markets: ['BTC', 'ETH'], days: 7 });
});

test('which way the form trades: asking before each trade wherever that is open — the safer start; else its own key; none open — it waits', () => {
  assert.deepEqual([askStartOf({ ask: true, own: true }), askFreeOf({ ask: true, own: true })], [true, true]);
  assert.deepEqual([askStartOf({ ask: true, own: false }), askFreeOf({ ask: true, own: false })], [true, false]);
  assert.deepEqual([askStartOf({ ask: false, own: true }), askFreeOf({ ask: false, own: true })], [false, false]);
  assert.equal(createOpenOf({ ask: false, own: false }), false);
});

test('the words for the AI: the setup sentence, the goal, the limits, and how it trades — no key, no secret', () => {
  const sentence = 'Set up RXN for me: read https://rxn.gg/agents.md';
  const asked = setupOf(draft({ goal: '  Trade   BTC trends.\nStay out on weekends. ' }), sentence);
  assert.deepEqual(asked.split('\n'), [
    sentence,
    'Then trade for me toward this goal: Trade BTC trends. Stay out on weekends.',
    'Lose at most $50. Leverage up to 3x. Markets: BTC, ETH. For 7 days. Hold at most $1000 in positions.',
    'Ask me before each trade: send each order as a link to rxn.gg that I check and send myself. Never sign or send anything for me.',
  ]);
  const own = setupOf(draft({ ask: false, days: 1, markets: ['SOL', 'SOL'] }), sentence);
  assert.match(own, /Markets: SOL\. For 1 day\./);
  assert.match(own, /rxn\.gg\/agents\/connect with these limits added: &loss=50&leverage=3&markets=SOL&days=1 — I sign them there in my wallet\. The key can trade and can never withdraw\.$/);
  assert.doesNotMatch(own + asked, /0x[0-9a-f]{64}|private key|seed|[Bb]udget/i);
});

test('the words promise only what is kept: no «never past them»; on its own key a gap or an outage can lose more; asking, the limits are instructions', async () => {
  const { default: arena } = await import('../../i18n/messages/en/arena.ts');
  const { default: connect } = await import('../../i18n/messages/en/connect.ts');
  const w = arena.hub;
  assert.equal(w.sub, 'An AI trades for you, within the limits you set.');
  // The three promises over the page hold in both ways of running an agent: its own key can never withdraw, and asking gives it none.
  assert.deepEqual(w.promise, { goal: 'You set the goal and the max loss', own: 'It trades on your own account', safe: 'It can never withdraw your money' });
  assert.doesNotMatch(JSON.stringify(w), /never past|keep it there|of the budget on one trade/, 'no promise the mandate and the server do not hold');
  assert.match(w.create.ownStep2, /at most \{loss\} — more in a gap or an outage/);
  assert.match(connect.limits.summary, /more in a gap or an outage/, 'the signing page says the same');
  assert.match(w.create.capAskNone, /these limits as its instructions/);
  // The form's button signs and starts nothing: it shows the words for the AI.
  assert.equal(w.create.start, 'Continue');
  assert.equal('startAsk' in w.create, false);
  assert.doesNotMatch(JSON.stringify(w), /Sign limits and start/);
  // The loss as the form read it, in either way.
  for (const key of ['cap', 'capAsk']) assert.match(w.create[key], /\{loss\}/, key);
  const form = readFileSync(new URL('../../components/agents/HubCreate.tsx', import.meta.url), 'utf8');
  assert.match(form, /say\(w\.capAsk, \{ loss: money\(draft\.lossUsd\) \}\)/);
  assert.match(form, /say\(w\.cap, \{ loss: money\(draft\.lossUsd\), usd: money\(cap\), n: POSITION_PER_LOSS \}\)/);
});

test('one orange action: inside the hub, beside the open form, the creator’s card stands back; the market’s own page is untouched', () => {
  const src = (path) => readFileSync(new URL(`../../components/agents/${path}`, import.meta.url), 'utf8');
  const hub = src('Hub.tsx');
  assert.match(hub, /<MinePanel locale=\{locale\} connect=\{connect\} create=\{create\} quiet=\{formLeads\} \/>/, 'quiet only while the form stands open');
  assert.match(hub, /<Creator open=\{marketOpen\(\)\} code=\{CREATORS \? codeWordsOf\(locale\) : null\} quiet=\{quiet\} \/>/);
  assert.match(src('Agents.tsx'), /<Creator open=\{open\} code=\{CREATORS \? codeWordsOf\(locale\) : null\} \/>/, 'without RXN_AGENTS2: as it was');
  const creator = src('Creator.tsx');
  assert.match(creator, /quiet = false/);
  assert.match(creator, /<Connect onConnected=\{setConnected\} quiet=\{quiet\} \/>/);
  assert.match(creator, /const go = quiet \? s\.ghost : s\.go;/);
  assert.doesNotMatch(creator, /className=\{s\.go\}/, 'every orange button of the card follows quiet');
  assert.match(src('Wallet.tsx'), /className=\{quiet \? s\.ghost : s\.go\}/);
});
