/**
 * The calendar's read (`scripts/calendar.mjs`; run every week) against sources stubbed here — no
 * network. A whole read is written with its moment; a read Nasdaq did not answer for is refused and the file in place is
 * left as it was, so the page goes on judging the earlier read's freshness by the earlier moment.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/calendar.mjs', import.meta.url));

/** Stands in for `fetch`: Hyperliquid, Nasdaq Trader's directory and Nasdaq's calendar, as `STUB_NASDAQ` says. */
const STUB = `
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const filler = (n) => Array.from({ length: n }, (_, i) => 'Z' + i + '|Filler ' + i + ' Inc. - Common Stock|Q|N|N|100|N|N').join('\\n');
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.includes('hyperliquid')) {
    const { type } = JSON.parse(init.body);
    if (type === 'perpDexs') return json([null, { name: 'xyz' }]);
    if (type === 'perpConciseAnnotations') return json(url.includes('testnet') ? [] : [
      ['xyz:NVDA', { category: 'stocks', keywords: ['nvidia'] }],
      ['xyz:AAPL', { category: 'stocks', keywords: ['apple'] }],
      ['xyz:TSLA', { category: 'stocks', keywords: ['tesla'] }],
      ['xyz:XYZ100', { category: 'indices', keywords: ['nasdaq'] }],
    ]);
    if (type === 'meta') return json({ universe: url.includes('testnet') ? [] : [{ name: 'xyz:NVDA' }, { name: 'xyz:AAPL' }, { name: 'xyz:TSLA' }, { name: 'xyz:XYZ100' }] });
  }
  if (url.endsWith('nasdaqlisted.txt')) {
    return new Response('Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares\\n' +
      'NVDA|NVIDIA Corporation - Common Stock|Q|N|N|100|N|N\\nAAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N\\nTSLA|Tesla, Inc. - Common Stock|Q|N|N|100|N|N\\n' +
      filler(1200) + '\\nFile Creation Time: 1105202600:00|||||||');
  }
  if (url.endsWith('otherlisted.txt')) return new Response('ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol\\n');
  const m = url.match(/api\\/analyst\\/([^/]+)\\/earnings-date/);
  if (m) {
    if (process.env.STUB_NASDAQ === 'blocked') return new Response('Access Denied', { status: 403 });
    const text = { NVDA: 'NVIDIA Corporation is expected to report earnings on 11/18/2027 after market close.', AAPL: 'Apple is expected to report earnings on 01/27/2028 before market open.' }[m[1]];
    return json({ data: { reportText: text ?? 'Not available' } });
  }
  throw new Error('unexpected ' + url);
};
`;

function run(nasdaq) {
  const dir = mkdtempSync(join(tmpdir(), 'rxn-calendar-'));
  const stub = join(dir, 'stub.mjs');
  const out = join(dir, 'earnings.ts');
  writeFileSync(stub, STUB);
  writeFileSync(out, '// the earlier read\n');
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(stub).href, SCRIPT, '--out', out], { encoding: 'utf8', env: { ...process.env, STUB_NASDAQ: nasdaq }, timeout: 60_000 });
  return { ...r, file: existsSync(out) ? readFileSync(out, 'utf8') : null };
}

test('a whole read is written: its moment, the US listings, the dates Nasdaq gave and nothing for a stock without one', () => {
  const r = run('ok');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.file, /fetchedAt: '\d{4}-\d{2}-\d{2}T[\d:.]+Z'/);
  assert.match(r.file, /'NVDA', \/\/ NVIDIA Corporation - Common Stock/);
  assert.match(r.file, /'NVDA': \{ date: '2027-11-18', time: 'post' \}/);
  assert.match(r.file, /'AAPL': \{ date: '2028-01-27', time: 'pre' \}/);
  assert.doesNotMatch(r.file, /'TSLA': \{/);
  assert.match(r.stdout, /US stocks: 3; with an earnings date: 2; Nasdaq did not answer: 0/);
});

test('Nasdaq not answering: nothing is written, the earlier read stays, and the exit code says refused', () => {
  const r = run('blocked');
  assert.equal(r.status, 2, r.stderr);
  assert.equal(r.file, '// the earlier read\n');
  assert.match(r.stderr, /Not written — Nasdaq did not answer for 3 of 3 stocks/);
});
