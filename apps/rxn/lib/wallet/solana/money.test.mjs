// The Seeker's steps say nothing of the account's money before the account is read — not «add money» to a funded
// account, not «ready» to an empty one — but «reading your account», with «Later» beside it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { moneyState, UNREAD_AFTER } from './money.ts';

// The trading store is built in only where the build trades: the switch is read once, as the modules load.
process.env.NEXT_PUBLIC_RXN_TRADING = 'on';
process.env.NEXT_PUBLIC_RXN_NETWORK = 'testnet';
const { START_AGAIN_MS } = await import('../../trading/store.ts');
import { DICTIONARIES } from '../../../i18n/messages/index.ts';
import { LIVE_LOCALES } from '../../../i18n/config.ts';

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const ADDRESS = '0x00000000000000000000000000000000000000Aa';
const OTHER = '0x00000000000000000000000000000000000000bb';

test('the money step: «reading» until this wallet’s account is read, then funded or empty', () => {
  // The wallet just connected: the store has not taken it yet, or took it and has not read it.
  assert.equal(moneyState({ address: ADDRESS, owner: null, profile: null }), 'reading', 'the store has no owner yet');
  assert.equal(moneyState({ address: ADDRESS, owner: ADDRESS.toLowerCase(), profile: null }), 'reading', 'the account is being read');
  assert.equal(moneyState({ address: ADDRESS, owner: OTHER, profile: { exists: true } }), 'reading', 'another account’s read says nothing of this one');
  // Read: what it holds.
  assert.equal(moneyState({ address: ADDRESS, owner: ADDRESS.toLowerCase(), profile: { exists: true } }), 'funded', 'the address in any case');
  assert.equal(moneyState({ address: ADDRESS, owner: ADDRESS, profile: { exists: false } }), 'empty', 'read, nothing in yet: the ways to add money');
  // No Solana wallet here: the window offers its ways, as it always did.
  assert.equal(moneyState({ address: null, owner: null, profile: null }), 'empty');
});

test('the steps’ window: «reading» stands in the money step’s place — no way to add money, no «ready» — and «Later» beside it', () => {
  const steps = read('components/trading/seeker/Steps.tsx');
  assert.match(steps, /const read = useTrading\(\(st\) => moneyState\(\{ address, owner: st\.owner, profile: st\.profile, misses: st\.startMisses \}\)\);/);
  assert.match(steps, /const money = read === 'unread' && trying \? 'reading' : read;\n\s+const funded = money === 'funded';/);
  // What the window says: «reading» first, before «ready» and the ways in.
  const reading = steps.indexOf("money === 'reading'\n        ? { text: t('money.reading'), look: c.status }");
  assert.ok(reading > 0, 'its own word, pulsing as the wallet’s');
  assert.ok(reading < steps.indexOf("t('money.ready')") && reading < steps.indexOf("t('money.lead')"), 'before «ready» and the ways in');
  // Its card: «Later» alone.
  assert.match(steps, /money === 'reading' \? \(\n\s+<div className=\{k\.card\}>\{later\}<\/div>/);
  // The third step is shown done only for a funded account read as such.
  assert.match(steps, /const stateOf = \(i: number\) => \(i < at \|\| \(i === 2 && funded\) \? 'done'/);
  for (const locale of LIVE_LOCALES) {
    const money = DICTIONARIES[locale].seeker.money;
    assert.ok(money.reading && money.reading.endsWith('…'), `${locale}: «reading your account…»`);
    assert.equal(money.reading, DICTIONARIES[locale].trade.positions.readingAccount, `${locale}: the words the positions say while they read the account`);
  }
});

test('a read that keeps failing: the first and three tries after it (about 22 s) — the account is said unread, never «reading» for good', () => {
  assert.equal(UNREAD_AFTER, 4);
  // The waits between them, as the store keeps them: 2 + 5 + 15 seconds.
  assert.equal(START_AGAIN_MS.slice(0, UNREAD_AFTER - 1).reduce((a, b) => a + b, 0), 22_000);
  const mine = { address: ADDRESS, owner: ADDRESS.toLowerCase(), profile: null };
  for (const misses of [0, 1, 2, 3]) assert.equal(moneyState({ ...mine, misses }), 'reading', `${misses} failed: still reading`);
  assert.equal(moneyState({ ...mine, misses: 4 }), 'unread', 'the third try failed too: said');
  assert.equal(moneyState({ ...mine, misses: 9 }), 'unread', 'and after it, every minute’s try, the same');
  // Another account’s failures say nothing of this one; a read account is what it read.
  assert.equal(moneyState({ address: ADDRESS, owner: OTHER, profile: null, misses: 5 }), 'reading');
  assert.equal(moneyState({ ...mine, profile: { exists: true }, misses: 5 }), 'funded');
  assert.equal(moneyState({ ...mine, profile: { exists: false }, misses: 5 }), 'empty');
});

test('unread: the line says so, «Try again» asks the read again at once, and the ways in stand meanwhile with «Later»', () => {
  const steps = read('components/trading/seeker/Steps.tsx');
  assert.match(steps, /: money === 'unread'\n\s+\? \{ text: t\('money\.unread'\), look: k\.lead \}/);
  const card = steps.slice(steps.indexOf(") : money === 'unread' ? ("), steps.indexOf(') : funded ? ('));
  assert.ok(card.includes('{ways}'), 'the ways in: money in never waits on the read');
  assert.match(card, /<button type="button" className=\{k\.quiet\} onClick=\{readAgain\} data-money-again="">\n\s+\{t\('money\.again'\)\}/);
  assert.ok(card.includes('{later}'), 'and a way out');
  // The press reads at once, and the line reads «reading» while it does.
  assert.match(steps, /const readAgain = \(\) => \{\n\s+setTrying\(true\);\n\s+void useTrading\n\s+\.getState\(\)\n\s+\.readAgain\(\)\n\s+\.finally\(\(\) => setTrying\(false\)\);/);
  for (const locale of LIVE_LOCALES) {
    const seeker = DICTIONARIES[locale].seeker;
    assert.ok(seeker.money.unread && seeker.money.unread !== seeker.sol.unread, `${locale}: the account, not the wallet’s balance`);
    assert.equal(seeker.money.again, seeker.sol.again, `${locale}: «Try again» as the window says it elsewhere`);
  }
});

test('the window’s word stands in one line from its opening: a screen reader hears «reading», then what was read', () => {
  const steps = read('components/trading/seeker/Steps.tsx');
  assert.equal(steps.split('role="status"').length - 1, 1, 'one line, not one per state');
  const line = steps.indexOf('<p className={said ? `${k.said} ${said.look}` : k.said} role="status" data-money={moneyStep ? money : undefined}>');
  assert.ok(line > steps.indexOf('</ol>') && line < steps.indexOf('{choose ? ('), 'under the steps, outside every branch');
  // Every word the window says while it waits or reads goes through it — the wallet’s too.
  assert.match(steps, /const said = !choose && !ask && busy\n\s+\? \{ text: t\('steps\.inWallet'\), look: c\.status \}/);
  for (const word of ["t('money.reading')", "t('money.unread')", "t('money.ready')", "t('money.lead')", "t('steps.inWallet')"]) assert.equal(steps.split(word).length - 1, 1, `${word} said once, in the line`);
  // Nothing to say: it takes no room, and stays in the page.
  const css = read('components/trading/seeker/seeker.module.css');
  assert.match(css, /\n\.said:empty \{\n  position: absolute;\n\}/);
});
