/**
 * The market cap beyond Hyperliquid's own tokens: coins matched by ticker and price, US companies' shares from
 * the cover of their latest SEC report — read from the sources' own answers of 7.11.2026 (`fixtures/caps-2026-11-07`).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { capAt } from './cap.ts';
import { coverUrl, latestReport, matchCoins, parseCapsAnswer, parseCoinGecko, parseCover, parsePaprika, REPORT_DAYS, SEC_COMPANIES, unitsOf } from './caps.ts';
import { capsOf, forgetCaps, readCrypto, readStocks, SEC_AGENT } from './caps-read.ts';

const fixture = (name) => readFileSync(new URL(`./fixtures/caps-2026-11-07/${name}`, import.meta.url), 'utf8');
const gecko = JSON.parse(fixture('coingecko.json'));
const paprika = JSON.parse(fixture('coinpaprika.json'));
const AT = Date.parse('2026-11-07T11:00:00Z');
const note = (category, keywords = []) => ({ category, displayName: null, keywords });

test('the coin lists: CoinGecko’s circulating supply as given, CoinPaprika’s as its cap over its price', () => {
  const g = parseCoinGecko(gecko);
  assert.equal(g.length, gecko.length);
  assert.deepEqual(g.find((q) => q.symbol === 'BTC'), { symbol: 'BTC', price: 75940, circulating: 20109081, cap: 1527084131601, source: 'coingecko' });
  const p = parsePaprika(paprika);
  const btc = p.find((q) => q.symbol === 'BTC');
  assert.equal(btc.source, 'coinpaprika');
  assert.ok(Math.abs(btc.circulating - 20_109_1e2) / 20_109_100 < 1e-4, 'the same Bitcoin supply, counted the other way');
  for (const bad of [null, {}, 'x', [{ symbol: 'X', current_price: 0, circulating_supply: 5 }], [{ symbol: 'X', current_price: 1 }]]) assert.deepEqual(parseCoinGecko(bad), []);
  assert.deepEqual(parsePaprika([{ symbol: 'X', quotes: { USD: { price: 1, market_cap: 0 } } }]), []);
  assert.deepEqual(unitsOf('kPEPE'), [['KPEPE', 1], ['PEPE', 1000]]);
  assert.deepEqual(unitsOf('BTC'), [['BTC', 1]]);
});

test('a perp is the coin of its ticker only at its price; a thousand-coin perp counts in thousands; not crypto, no coin', () => {
  const marks = { BTC: 75970, 'hyna:BTC': 75990, ETH: 2247, kPEPE: 0.004919, DOGE: 0.07192, BANANA: 3.049, SOPH: 0.001308, XAI: 0.5, 'xyz:GOLD': 4075, 'para:TOTAL2': 1003, 'xyz:SKHX': 870, FOGO: 0.0022 };
  const notes = { 'xyz:GOLD': note('commodities'), 'para:TOTAL2': note('crypto', ['index']), 'xyz:SKHX': note('stocks') };
  const s = matchCoins([parseCoinGecko(gecko), parsePaprika(paprika)], marks, notes, AT);
  assert.deepEqual(Object.keys(s).sort(), ['BANANA', 'BTC', 'DOGE', 'ETH', 'SOPH', 'hyna:BTC', 'kPEPE']);
  assert.deepEqual(s.BTC, { token: 'BTC', circulating: 20109081, total: null, spotPrice: null, at: AT, source: 'coingecko', asOf: null });
  assert.equal(s['hyna:BTC'].circulating, 20109081, 'Bitcoin on another venue is the same Bitcoin');
  assert.equal(s.kPEPE.token, 'PEPE');
  assert.ok(Math.abs(capAt(s.kPEPE, 0.004919) - 0.00000492 * 420_690_000_000_000) / 2.07e9 < 0.01, 'PEPE’s cap, not a thousand times it');
  assert.equal(s.DOGE.source, 'coingecko', 'CoinGecko first; CoinPaprika only where it has none');
  assert.equal(s.BANANA.source, 'coinpaprika');
  assert.ok(Math.abs(s.BANANA.circulating * 3.051 - 10.6e6) / 10.6e6 < 0.05, 'Banana Gun at $3, not the namesake at half a cent');
  assert.ok(s.SOPH.circulating * 0.001316 > 2e6, 'of two coins at one price, the larger');
  assert.equal(s.XAI, undefined, 'a ticker at another price is another coin');
  assert.equal(s.FOGO, undefined, 'a coin no list has: no cap');
  assert.equal(s['xyz:GOLD'], undefined);
  assert.equal(s['para:TOTAL2'], undefined, 'an index of coins has no supply');
  assert.equal(s['xyz:SKHX'], undefined);
});

test('a cover’s shares: every class together, scaled as the page says, under whatever label the company gives', () => {
  assert.equal(parseCover(fixture('cover-GOOGL.htm')), 12_294_000_000, 'Alphabet: A, B and C, in millions');
  assert.equal(parseCover(fixture('cover-META.htm')), 2_214_472_367 + 341_768_886, 'Meta: A and B');
  assert.equal(parseCover(fixture('cover-NOW.htm')), 1_038_000_000, 'ServiceNow’s own label, in millions');
  assert.equal(parseCover('<html><table><tr><th>Balance sheet</th></tr></table></html>'), null);
  assert.equal(parseCover(fixture('cover-NOW.htm').replace(/defref_dei_EntityCommonStockSharesOutstanding/g, 'defref_dei_EntityRegistrantName')), null);
});

test('the latest 10-Q or 10-K, if fresh; a foreign filer’s 6-K and 20-F never', () => {
  const googl = JSON.parse(fixture('submissions-GOOGL.json'));
  const report = latestReport(googl, AT);
  assert.deepEqual(report, { cik: 1652044, accession: '0001652044-26-000084', form: '10-Q', filed: '2026-10-29' });
  assert.equal(coverUrl(report), 'https://www.sec.gov/Archives/edgar/data/1652044/000165204426000084/R1.htm');
  assert.equal(latestReport(googl, Date.parse('2026-10-29T00:00:00Z') + (REPORT_DAYS + 1) * 86_400_000), null, 'a report too old to count');
  assert.equal(latestReport(JSON.parse(fixture('submissions-NBIS.json')), AT), null);
  for (const bad of [null, {}, { cik: 1, filings: { recent: { form: ['10-Q'], accessionNumber: ['x'], filingDate: ['2026-11-01'] } } }]) assert.equal(latestReport(bad, AT), null);
});

test('the companies RXN reads: common stock of US filers, no receipts, no preferred, no funds', () => {
  for (const [ticker, cik] of Object.entries(SEC_COMPANIES)) {
    assert.match(ticker, /^[A-Z]{1,5}$/);
    assert.ok(Number.isInteger(cik) && cik > 0, ticker);
  }
  for (const out of ['TSM', 'UMC', 'BABA', 'ASML', 'ARM', 'NOK', 'STRC', 'SKHY', 'SOXL', 'SMH', 'XLE', 'TLT', 'EWY', 'MAGS']) assert.equal(SEC_COMPANIES[out], undefined, out);
  for (const big of ['AAPL', 'NVDA', 'MSFT', 'GOOGL', 'META', 'AMZN', 'TSLA']) assert.ok(SEC_COMPANIES[big], big);
  // Qualcomm and Palo Alto Networks: common stock on Nasdaq, 10-Q and 10-K at EDGAR under these numbers.
  assert.equal(SEC_COMPANIES.QCOM, 804328);
  assert.equal(SEC_COMPANIES.PANW, 1327567);
});

test('the route’s answer as the page reads it: a supply checked field by field', () => {
  const good = { token: 'BTC', circulating: 20109081, total: null, spotPrice: null, at: AT, source: 'coingecko', asOf: null };
  const read = parseCapsAnswer({ at: AT, supplies: { BTC: good, 'xyz:GOOGL': { ...good, token: 'GOOGL', source: 'sec', asOf: '2026-10-29' }, BAD: { ...good, circulating: -1 }, ODD: { ...good, source: 'guess' }, '<x>': good } });
  assert.deepEqual(Object.keys(read), ['BTC', 'xyz:GOOGL']);
  assert.equal(read['xyz:GOOGL'].asOf, '2026-10-29');
  for (const bad of [null, {}, { supplies: [] }, 'x']) assert.deepEqual(parseCapsAnswer(bad), {});
});

/* ———— the server's reads, with the sources' answers of that day ———— */

function venue(url, init) {
  const body = JSON.parse(init.body);
  if (body.type === 'perpDexs') return [null, { name: 'xyz' }];
  if (body.type === 'perpConciseAnnotations') return [['xyz:GOOGL', { category: 'stocks' }], ['xyz:NOW', { category: 'stocks' }], ['xyz:SOXL', { category: 'stocks' }], ['xyz:TSM', { category: 'stocks' }], ['xyz:GOLD', { category: 'commodities' }]];
  if (body.type === 'allMids' && !body.dex) return { BTC: '75970', ETH: '2247', kPEPE: '0.004919', '@107': '78.3', 'PURR/USDC': '0.1' };
  if (body.type === 'allMids' && body.dex === 'xyz') return { 'xyz:GOOGL': '285.67', 'xyz:NOW': '102.12', 'xyz:SOXL': '45.7', 'xyz:TSM': '377.2', 'xyz:GOLD': '4075' };
  throw new Error(`no answer for ${init.body}`);
}

const NOW_SUBMISSIONS = { cik: '1373715', filings: { recent: { form: ['4', '10-Q'], accessionNumber: ['0001373715-26-000100', '0001373715-26-000090'], filingDate: ['2026-11-01', '2026-10-28'] } } };

function deps({ fail = [] } = {}) {
  let clock = AT;
  const asked = [];
  const starts = [];
  const fetch = async (url, init = {}) => {
    const u = String(url);
    asked.push({ url: u, agent: init.headers?.['user-agent'] ?? null });
    if (fail.some((f) => u.includes(f))) return new Response('no', { status: 429 });
    const answer = (body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });
    if (u === 'https://api.hyperliquid.xyz/info') return answer(venue(u, init));
    if (u.includes('coingecko.com')) return answer(u.endsWith('page=1') ? gecko : []);
    if (u.includes('coinpaprika.com')) return answer(paprika);
    if (u.includes('data.sec.gov') || u.includes('www.sec.gov')) {
      starts.push(clock);
      if (u.endsWith('CIK0001652044.json')) return answer(fixture('submissions-GOOGL.json'));
      if (u.endsWith('CIK0001373715.json')) return answer(NOW_SUBMISSIONS);
      if (u.endsWith('/1652044/000165204426000084/R1.htm')) return answer(fixture('cover-GOOGL.htm'));
      if (u.endsWith('/1373715/000137371526000090/R1.htm')) return answer(fixture('cover-NOW.htm'));
      return new Response('not found', { status: 404 });
    }
    return new Response('?', { status: 404 });
  };
  return { infoUrl: 'https://api.hyperliquid.xyz/info', fetch, now: () => clock, sleep: async (ms) => void (clock += ms), asked, starts };
}

test('the server’s coins: every venue’s crypto perps matched, the venue’s spot pairs and other classes left out', async () => {
  const d = deps();
  const answer = await readCrypto(d);
  assert.deepEqual(Object.keys(answer.supplies).sort(), ['BTC', 'ETH', 'kPEPE']);
  assert.equal(answer.at, AT);
  assert.equal(d.asked.filter((a) => a.url.includes('coingecko')).length, 2, 'CoinGecko’s pages stop at the first empty or refused one');
});

test('the server’s shares: the US companies listed as stocks, from SEC, asked by name and never faster than ten a second', async () => {
  const d = deps();
  const answer = await readStocks(d);
  assert.deepEqual(Object.keys(answer.supplies).sort(), ['xyz:GOOGL', 'xyz:NOW'], 'no ETF, no receipts, no commodity');
  assert.deepEqual(answer.supplies['xyz:GOOGL'], { token: 'GOOGL', circulating: 12_294_000_000, total: null, spotPrice: null, at: AT, source: 'sec', asOf: '2026-10-29' });
  const sec = d.asked.filter((a) => a.url.includes('sec.gov'));
  assert.equal(sec.length, 4);
  assert.ok(sec.every((a) => a.agent === SEC_AGENT), 'every request names RXN');
  for (let i = 1; i < d.starts.length; i++) assert.ok(d.starts[i] - d.starts[i - 1] >= 100, 'a tenth of a second between requests, at least');
  assert.ok(Math.abs(capAt(answer.supplies['xyz:GOOGL'], 285.67) / 1e12 - 3.512) < 0.001);
});

test('a pre-IPO contract of a listed company is no share: the company’s shares times its venue’s own unit is no cap', async () => {
  // EntropyIO files its own contract of a listed company under pre-IPO (class: stocks, `classOf`), priced in its own unit.
  const d = deps();
  const inner = d.fetch;
  d.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    const answer = (b) => new Response(JSON.stringify(b), { status: 200 });
    if (body?.type === 'perpDexs') return answer([null, { name: 'xyz' }, { name: 'io' }]);
    if (body?.type === 'perpConciseAnnotations') return answer([['xyz:GOOGL', { category: 'stocks' }], ['xyz:NOW', { category: 'stocks' }], ['io:GOOGL', { category: 'preipo', keywords: ['alphabet'] }]]);
    if (body?.type === 'allMids' && body.dex === 'io') return answer({ 'io:GOOGL': '1540' });
    return inner(url, init);
  };
  const answer = await readStocks(d);
  assert.deepEqual(Object.keys(answer.supplies).sort(), ['xyz:GOOGL', 'xyz:NOW'], 'io:GOOGL stands among the stocks, but its price is the venue’s own unit');
});

test('a source that refuses leaves its markets without a cap; the instance keeps a full answer and never trades it for an empty one', async () => {
  forgetCaps();
  const quiet = await readStocks(deps({ fail: ['sec.gov'] }));
  assert.deepEqual(quiet.supplies, {});
  const d = deps();
  const first = await capsOf('stocks', d);
  assert.equal(Object.keys(first.supplies).length, 2);
  const asked = d.asked.length;
  assert.equal(await capsOf('stocks', d), first, 'kept: no second read');
  assert.equal(d.asked.length, asked);
  forgetCaps();
});
