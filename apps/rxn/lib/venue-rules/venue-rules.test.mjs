import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { parsePerpDexs } from '../../engine/dexes.ts';
import { DICTIONARIES, en } from '../../i18n/messages/index.ts';
import { translator } from '../../i18n/t.ts';
import { LIVE_LOCALES } from '../../i18n/config.ts';
import { dexViewOf } from '../dex/data.ts';
import { marginFact, sayOf as dexSayOf } from '../dex/pages.ts';
import { parseMetaAndCtxs } from '../market/hyperliquid.ts';
import { marketsOf } from '../markets/data.ts';
import { hyperpChip, sayOf } from '../markets/pages.ts';
import { withHyperps } from '../markets/read.ts';
import { marketVerdict } from './verdict.ts';
import { markWords, refusalWords, sendWords } from './words.ts';

/* Hyperliquid's own answers of 13.11.2026 (`engine/fixtures/hl-rules-2026-11-13/`). No test reaches the network. */
const fixture = (name) => JSON.parse(readFileSync(new URL(`../../engine/fixtures/hl-rules-2026-11-13/${name}`, import.meta.url), 'utf8'));
const MAIN = fixture('meta-main.json');
const HIP3 = fixture('meta-hip3.json');
const STAR = fixture('user-star-state.json').recorded;
const TESTNET_DEXES = fixture('perp-dexs-testnet.json');
const say = (locale = 'en') => translator(locale, DICTIONARIES[locale], 'venueRules', en);
const opens = (margin) => ({ margin, reduceOnly: false, opening: true });

test('one function for a ticket: a market\'s verdict from the venue\'s answers as they came', () => {
  /* XTEN on mainnet: a hyperp, strictly isolated, 3× — cross refused in one sentence, isolated goes. */
  const xten = marketVerdict('XTEN', { meta: MAIN, starState: STAR[0], perpDexs: [null] }, opens('cross'));
  assert.deepEqual([xten.marks, xten.hyperp, xten.rule, xten.maxLeverage, xten.cross, xten.refusal.code], [['hyperp'], true, 'strictIsolated', 3, false, 'CROSS_NOT_ALLOWED']);
  assert.equal(marketVerdict('XTEN', { meta: MAIN }, opens('isolated')).refusal, null);
  /* BTC: nothing to mark, nothing refused — with the account's state read or not. */
  for (const starState of [STAR[0], null, undefined, 'not an answer']) {
    const btc = marketVerdict('BTC', { meta: MAIN, starState }, opens('cross'));
    assert.deepEqual([btc.marks, btc.refusal, btc.cross], [[], null, true], String(starState));
  }
  /* A market the answer does not carry, or a delisted one: no verdict is made up. */
  assert.equal(marketVerdict('NOPE', { meta: MAIN }), null);
  assert.equal(marketVerdict('HPOS', { meta: MAIN }), null);
  assert.equal(marketVerdict('BTC', { meta: null }), null);
  /* HIP-3, mainnet: xyz:TSLA takes cross; para:ANTH is strictly isolated. */
  const meta = (dex) => [HIP3[dex], []];
  assert.deepEqual(marketVerdict('xyz:TSLA', { meta: meta('xyz'), starState: STAR[0] }, opens('cross')).refusal, null);
  const anth = marketVerdict('para:ANTH', { meta: meta('para'), starState: STAR[0] }, opens('cross'));
  assert.deepEqual([anth.marks, anth.rule, anth.refusal.code, anth.hyperp], [['isolated'], 'strictIsolated', 'CROSS_NOT_ALLOWED', false]);
  /* A dex that keeps a list (testnet): the account's standing comes with the same call. */
  const ignp = [{ universe: [{ name: 'ignp:BTC', szDecimals: 4, maxLeverage: 4 }] }, [{}]];
  const reduceOnly = marketVerdict('ignp:BTC', { meta: ignp, starState: STAR[2], perpDexs: TESTNET_DEXES }, opens('isolated'));
  assert.deepEqual([reduceOnly.marks, reduceOnly.refusal.code], [['reduceOnly'], 'REDUCE_ONLY']);
  const never = marketVerdict('ignp:BTC', { meta: ignp, starState: STAR[0], perpDexs: TESTNET_DEXES }, opens('isolated'));
  assert.deepEqual([never.marks, never.refusal.code, never.permit.state], [['notPermitted'], 'NOT_PERMITTED', 'notApproved']);
  /* The list of dexes unread: the account's own state still names the dex; a dex nothing names is open. */
  assert.equal(marketVerdict('ignp:BTC', { meta: ignp, starState: STAR[2] }, opens('isolated')).refusal.code, 'REDUCE_ONLY');
  assert.equal(marketVerdict('ignp:BTC', { meta: ignp, starState: STAR[0] }, opens('isolated')).refusal, null);
});

test('the words of a verdict: each mark with its sentence, a refusal in one sentence — in every language of the site', () => {
  const xten = marketVerdict('XTEN', { meta: MAIN, starState: STAR[0] }, opens('cross'));
  assert.deepEqual(markWords(xten, say()), [{ mark: 'hyperp', label: 'Hyperp', about: 'No outside price to follow: the oracle is an 8-hour average of its own mark, so funding can run hard against a crowded side. Isolated margin only, up to 3×.' }]);
  assert.equal(refusalWords(xten, say()), 'Cross margin is not available on this market: Hyperliquid takes isolated margin only here.');
  assert.equal(refusalWords(marketVerdict('BTC', { meta: MAIN }, opens('cross')), say()), null);
  const anth = marketVerdict('para:ANTH', { meta: [HIP3.para, []] }, null);
  assert.deepEqual(markWords(anth, say()).map((m) => [m.label, m.about]), [['Isolated only', 'Isolated margin only, and margin stays in until the position closes.']]);
  const ignp = [{ universe: [{ name: 'ignp:SOL', szDecimals: 2, maxLeverage: 30, onlyIsolated: true, marginMode: 'noCross' }] }, [{}]];
  const cases = { reduceOnly: STAR[2], notApproved: STAR[0] };
  for (const locale of LIVE_LOCALES) {
    const t = say(locale);
    for (const [name, starState] of Object.entries(cases)) {
      const v = marketVerdict('ignp:SOL', { meta: ignp, starState, perpDexs: TESTNET_DEXES }, opens('isolated'));
      const words = markWords(v, t);
      assert.equal(words.length, 2, `${locale} ${name}`);
      for (const w of words) assert.ok(w.label.length > 0 && w.label.length <= 24 && w.about.length > 20 && !/[{}]/.test(w.about), `${locale} ${name}: ${w.label} — ${w.about}`);
      const refused = refusalWords(v, t);
      assert.ok(refused.includes('ignp') && !/[{}]/.test(refused) && refused.length <= 200, `${locale} ${name}: ${refused}`);
    }
    const removed = marketVerdict('nimb:BTC', { meta: [{ universe: [{ name: 'nimb:BTC', szDecimals: 5, maxLeverage: 10 }] }, [{}]], starState: STAR[4] }, opens('isolated'));
    assert.ok(refusalWords(removed, t).includes('nimb'), locale);
    assert.ok(!/[{}]/.test(markWords(xten, t)[0].about) && markWords(xten, t)[0].about.includes('3×'), locale);
  }
});

test('a venue\'s page reads each market\'s margin mode as Hyperliquid says it — recorded para: «strictly isolated» is not «no cross»', () => {
  const dexes = parsePerpDexs([null, { name: 'para', fullName: 'Paragon', deployer: '0x1111111111111111111111111111111111111111', oracleUpdater: null, feeRecipient: null, assetToStreamingOiCap: [] }]);
  const universe = HIP3.para.universe;
  const ctxs = universe.map(() => ({ funding: '0.0000125', openInterest: '1000.0', prevDayPx: '100.0', dayNtlVlm: '250000.0', premium: '0.0', oraclePx: '100.0', markPx: '100.0', midPx: '100.0', impactPxs: ['99.9', '100.1'], dayBaseVlm: '2500.0' }));
  const snap = parseMetaAndCtxs([{ universe }, ctxs]);
  const markets = marketsOf('para', 'Paragon', snap, {}, {}, 1);
  assert.equal(markets.find((m) => m.coin === 'para:ANTH')?.marginRule, 'strictIsolated');
  assert.equal(markets.filter((m) => m.marginRule === undefined).length, 3, 'a market that takes cross carries no rule: as before');
  const on = dexViewOf({ name: 'para', dexes, names: [{ name: 'para', fullName: 'Paragon' }], markets, snap, firstCandles: {}, every: null, now: 2, rules: true });
  assert.deepEqual([on.margin.verdict, on.margin.live, on.margin.cross, on.margin.noCross, on.margin.strict], ['mixed', 33, 3, 29, 1]);
});

test('a close on a venue closed to this account: not refused — said to go reduce-only, in every language', () => {
  const ignp = [{ universe: [{ name: 'ignp:BTC', szDecimals: 5, maxLeverage: 10 }] }, [{}]];
  for (const starState of [STAR[2], STAR[0]]) {
    const close = marketVerdict('ignp:BTC', { meta: ignp, starState, perpDexs: TESTNET_DEXES }, { margin: 'cross', reduceOnly: false, opening: false });
    assert.deepEqual([close.refusal, close.send], [null, 'reduceOnly']);
    assert.equal(refusalWords(close, say()), null);
    assert.equal(sendWords(close, say()), 'Goes as reduce-only: on ignp this account may only reduce, so the order cannot open past the position.');
    for (const locale of LIVE_LOCALES) {
      const words = sendWords(close, say(locale));
      assert.ok(words && words.includes('ignp') && !/[{}]/.test(words) && words.length < 160, `${locale}: ${words}`);
    }
  }
  /* The same order that opens is refused, and nothing says it goes. */
  const opensOn = marketVerdict('ignp:BTC', { meta: ignp, starState: STAR[2], perpDexs: TESTNET_DEXES }, opens('isolated'));
  assert.deepEqual([opensOn.send, sendWords(opensOn, say())], ['refuse', null]);
});

test('off by default: with the flag off a market carries no mark and a venue\'s page says nothing of margin', () => {
  const snap = parseMetaAndCtxs(MAIN);
  const markets = marketsOf('', 'Hyperliquid', snap, {}, {}, 1);
  assert.ok(markets.some((m) => m.coin === 'XTEN'));
  /* Off: the markets as they were — the same objects, no field added. */
  assert.equal(withHyperps(markets, ['XTEN'], false), markets);
  assert.ok(withHyperps(markets, ['XTEN'], false).every((m) => !('hyperp' in m)));
  assert.equal(hyperpChip(markets.find((m) => m.coin === 'XTEN')), '');
  /* On: XTEN alone is marked, and its page's chip says so with what it means. */
  const marked = withHyperps(markets, ['XTEN'], true);
  assert.deepEqual(marked.filter((m) => m.hyperp).map((m) => m.coin), ['XTEN']);
  const chip = hyperpChip(marked.find((m) => m.coin === 'XTEN'));
  assert.match(chip, /^<span class="chip rule" title="No outside price to follow: [^"]+ Isolated margin only, up to 3×\.">Hyperp<\/span>$/);
  assert.equal(hyperpChip(marked.find((m) => m.coin === 'BTC')), '');
  for (const locale of LIVE_LOCALES) assert.match(hyperpChip(marked.find((m) => m.coin === 'XTEN'), sayOf(locale)), />Hyperp<\/span>$/, locale);
});

test('a venue\'s page: on how many of its markets cross margin is open — recorded xyz, only with the flag', () => {
  const dexes = parsePerpDexs([null, { name: 'xyz', fullName: 'XYZ', deployer: '0x1111111111111111111111111111111111111111', oracleUpdater: null, feeRecipient: null, assetToStreamingOiCap: [] }]);
  const names = [{ name: 'xyz', fullName: 'XYZ' }];
  /* The recorded universe with a day for each market: the page reads a market only with a real day. */
  const universe = HIP3.xyz.universe;
  const ctxs = universe.map(() => ({ funding: '0.0000125', openInterest: '1000.0', prevDayPx: '100.0', dayNtlVlm: '250000.0', premium: '0.0', oraclePx: '100.0', markPx: '100.0', midPx: '100.0', impactPxs: ['99.9', '100.1'], dayBaseVlm: '2500.0' }));
  const snap = parseMetaAndCtxs([{ universe }, ctxs]);
  const markets = marketsOf('xyz', 'XYZ', snap, {}, {}, 1);
  const input = { name: 'xyz', dexes, names, markets, snap, firstCandles: {}, every: null, now: 2 };
  const off = dexViewOf(input);
  assert.equal(off.margin, null);
  assert.equal(marginFact(off), '');
  const on = dexViewOf({ ...input, rules: true });
  assert.deepEqual([on.margin.verdict, on.margin.cross, on.margin.live], ['mixed', 22, 122]);
  assert.equal(marginFact(on), '<div><dt>Margin</dt><dd>Cross on 22 of 122 markets<small>isolated only on the rest. On a HIP-3 venue the deployer opens cross margin market by market.</small></dd></div>');
  for (const locale of LIVE_LOCALES) {
    const html = marginFact(on, dexSayOf(locale));
    assert.ok(html.includes('22') && html.includes('122') && !/[{}#]/.test(html), `${locale}: ${html}`);
  }
  /* All isolated, all cross: said so, with no count. */
  assert.match(marginFact({ margin: { verdict: 'isolated', live: 1, cross: 0, noCross: 0, strict: 1, crossCoins: [] } }), /<dd>Isolated only<small>On a HIP-3 venue/);
  assert.match(marginFact({ margin: { verdict: 'cross', live: 3, cross: 3, noCross: 0, strict: 0, crossCoins: [] } }), /<dd>Cross on all markets<small>/);
  assert.equal(marginFact({ margin: { verdict: 'none', live: 0, cross: 0, noCross: 0, strict: 0, crossCoins: [] } }), '');
});
