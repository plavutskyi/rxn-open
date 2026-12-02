/**
 * Markets in the Assistant's answers as the site names them: `CBRS`, never `xyz:CBRS` — in the model's words, the
 * screener's table, a card's title, the status line and the quick buttons.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { aiSettings } from './config.ts';
import { fakeClient } from './fake.ts';
import { fixtureInfo } from './fixtures.ts';
import { askRoute } from './http.ts';
import { shownMarket, shownMarkets } from './names.ts';
import { memoryAiStore } from './store.ts';

test('a market as the site’s lists show it: the ticker, no dex', () => {
  assert.equal(shownMarket('xyz:CBRS'), 'CBRS');
  assert.equal(shownMarket('km:US500'), 'US500');
  assert.equal(shownMarket('BTC'), 'BTC');
});

test('the ids inside words: every HIP-3 one as the site shows it, nothing else touched', () => {
  const said = shownMarkets('Moving most: xyz:CBRS +12.4%, xyz:SHAZ −9.1% and xyz:SOXS +7.7%; HYPE +7.09%.');
  assert.equal(said, 'Moving most: CBRS +12.4%, SHAZ −9.1% and SOXS +7.7%; HYPE +7.09%.');
  assert.doesNotMatch(said, /xyz:/);
  assert.equal(shownMarkets('(xyz:TSLA) and «km:US500»\n- flx:GOLD'), '(TSLA) and «US500»\n- GOLD');
  /* Not a time, not a word before a colon, not a link's query. */
  assert.equal(shownMarkets('At 12:30 UTC. Note: BTC is up.'), 'At 12:30 UTC. Note: BTC is up.');
  assert.equal(shownMarkets('rxn.gg/trade?market=xyz:TSLA'), 'rxn.gg/trade?market=xyz:TSLA');
  assert.equal(shownMarkets('Фандинг xyz:TSLA — 0.0013% на годину.'), 'Фандинг TSLA — 0.0013% на годину.');
});

test('a list the model writes with the id as its label: «xyz:CBRS: up 15.8%» shows «CBRS: up 15.8%»', () => {
  const list = '- xyz:CBRS: up 15.8%\n- xyz:SHAZ: up 14.4%\n- para:CRDO: down 13.4%\npara:CRDO:';
  const said = shownMarkets(list);
  assert.equal(said, '- CBRS: up 15.8%\n- SHAZ: up 14.4%\n- CRDO: down 13.4%\nCRDO:');
  assert.doesNotMatch(said, /xyz:|para:/);
  assert.equal(shownMarkets('xyz:CBRS:\tup'), 'CBRS:\tup');
  /* A colon glued to more is no label: an id longer than a market's stays as it is. */
  assert.equal(shownMarkets('abc:DEF:ghi'), 'abc:DEF:ghi');
});

const NOW = Date.parse('2026-11-05T12:00:00Z');
const deps = () => ({
  settings: aiSettings({ RXN_AI: 'on', RXN_AI_MODEL: 'fake', RXN_AI_STORE: 'memory', RXN_AI_LOCAL: '1', RXN_AI_SECRET: 'a'.repeat(40), RXN_AI_PERCENT: '100' }),
  store: memoryAiStore(),
  client: fakeClient(),
  info: fixtureInfo(() => NOW),
  allDexes: true,
  now: () => NOW,
  recover: async () => null,
  checksum: (a) => a,
  onVercel: false,
  news: async () => [],
  trialsOn: false,
});
const ask = (text, market) => new Request('https://rxn.gg/api/ai', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' }, body: JSON.stringify({ text, market, locale: 'en' }) });
const events = async (res) => (await res.text()).trim().split('\n').map((l) => JSON.parse(l));

test('an answer about a HIP-3 market: the model keeps the id, the screen shows none', async () => {
  const ev = await events(await askRoute(deps(), ask('What is funding on xyz:TSLA?', 'xyz:TSLA')));
  const final = ev.find((e) => e.t === 'final');
  assert.ok(final?.text, JSON.stringify(ev.slice(-2)));
  assert.match(final.text, /xyz:TSLA/, 'the model writes Hyperliquid’s id — the tools need it');
  assert.doesNotMatch(shownMarkets(final.text), /xyz:/, 'no dex prefix on screen');
  const streamed = ev.filter((e) => e.t === 'text').map((e) => e.d).join('');
  assert.doesNotMatch(shownMarkets(streamed), /xyz:/);
});

test('«What’s moving?»: the screener’s rows on screen carry no dex either', async () => {
  const ev = await events(await askRoute(deps(), ask('What should I buy?', 'ETH')));
  const pick = ev.find((e) => e.t === 'pick');
  assert.ok(pick, JSON.stringify(ev));
  const markets = [...pick.movers, ...pick.funding, ...pick.oi].map((r) => String(r.market));
  /* The made-up venue's top three are Hyperliquid's own; the rows of the day that showed them on rxn.gg are HIP-3. */
  for (const m of [...markets, 'xyz:CBRS', 'xyz:SHAZ', 'xyz:SOXS']) assert.doesNotMatch(shownMarket(m), /:/, m);
  assert.deepEqual(['xyz:CBRS', 'xyz:SHAZ', 'xyz:SOXS'].map(shownMarket), ['CBRS', 'SHAZ', 'SOXS']);
  for (const e of pick.calendar) assert.doesNotMatch(shownMarkets(String(e.title)), /xyz:/);
});

test('the panel’s host draws every market through the site’s names', () => {
  const host = readFileSync(fileURLToPath(new URL('../../components/ai/AssistantHost.tsx', import.meta.url)), 'utf8');
  assert.match(host, /text: m\.role === 'assistant' \? shownMarkets\(m\.text\) : m\.text/, 'the answer’s words');
  assert.match(host, /\[shownMarket\(String\(r\.market\)\), value\(r\)\]/, 'the screener’s rows');
  assert.match(host, /shownMarkets\(String\(e\.title\)\)/, 'the calendar');
  assert.match(host, /title: shownMarket\(card\.market\)/, 'a card’s title');
  assert.match(host, /market: shownMarket\(String\(e\.market \?\? ''\)\)/, 'the status line');
  assert.match(host, /market: coin \? shownMarket\(coin\) : coin/, 'the quick buttons');
  /* The history sent back keeps the ids: the tools read them. */
  assert.match(host, /history = messages\.filter\(\(m\) => m\.text\)\.slice\(-12\)\.map\(\(m\) => \(\{ role: m\.role, text: m\.text \}\)\)/);
});
