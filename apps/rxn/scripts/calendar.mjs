/**
 * The calendar's read of earnings and US listings:
 *
 *   node scripts/calendar.mjs [--out <file>]
 *
 * Run every week by `.github/workflows/rxn-calendar.yml`, which proposes the result as a pull request into
 * `main`; by hand the same way. A person merges it — the read reaches rxn.gg only then.
 *
 * 1. Which HIP-3 markets Hyperliquid lists (mainnet, and the testnet dexes of the same names) and how the venue files
 *    each (`perpConciseAnnotations`): stocks and indices are kept, with the venue's own words for each.
 * 2. Which of those symbols trade in the US — Nasdaq Trader's directory of every US listing (Nasdaq, NYSE, NYSE
 *    American, NYSE Arca, Cboe), test issues left out — and are the same thing there: the venue's words for the market
 *    (its display name and keywords) must name the US listing («nvidia» — «NVIDIA Corporation»). Left out: a symbol the
 *    venue says nothing about, a US listing that is a leveraged or inverse product (the same ticker as a stock
 *    elsewhere), and a market the venue tags with another exchange's code («000660» — Korea). A symbol left out gets no
 *    US hours and no earnings on the calendar; the file says why.
 * 3. Each US stock's next earnings date and time from Nasdaq's calendar (Zacks): before the open, after the close, or a
 *    day only. A symbol Nasdaq answers for without a date gets none.
 *
 * Writes `lib/calendar/earnings.ts` with the moment of the read; the page shows its dates only while that read is fresh.
 * Reads only public pages, a few a second; each request waits at most `TIMEOUT_MS` and is tried twice.
 *
 * A read that is not whole is not written: the file in place keeps its own moment, so the page goes on trusting it only
 * for as long as it is fresh, instead of a new moment vouching for dates that were never read. Exit code: 0 — written;
 * 1 — a source broke (Hyperliquid or the directory did not answer); 2 — refused: Nasdaq did not answer for too many
 * stocks (`MAX_FAILED_SHARE`, or `MAX_FAILED_IN_A_ROW` in a row), or not one stock got a date.
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const outAt = process.argv.indexOf('--out');
const OUT = outAt > 0 && process.argv[outAt + 1] ? process.argv[outAt + 1] : fileURLToPath(new URL('../lib/calendar/earnings.ts', import.meta.url));
const NETS = { mainnet: 'https://api.hyperliquid.xyz/info', testnet: 'https://api.hyperliquid-testnet.xyz/info' };
const DIRECTORY = ['https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt', 'https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt'];
const NASDAQ = (symbol) => `https://api.nasdaq.com/api/analyst/${encodeURIComponent(symbol)}/earnings-date`;
const BROWSER = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', Accept: 'application/json' };

/** How long one request may take, and how many of Nasdaq's answers may be missing before the read is refused. */
const TIMEOUT_MS = 20_000;
const MAX_FAILED_SHARE = 0.2;
const MAX_FAILED_IN_A_ROW = 5;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** One request, tried again once after a network error, a timeout, a 429 or a 5xx; a 4xx is the answer. */
async function get(url, init = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if ((response.status === 429 || response.status >= 500) && attempt < 2) {
        await wait(2_000);
        continue;
      }
      return response;
    } catch (error) {
      if (attempt >= 2) throw error;
      await wait(2_000);
    }
  }
}
const info = async (net, body) => {
  const response = await get(NETS[net], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${net} ${body.type} ${response.status}`);
  return response.json();
};
const symbolOf = (coin) => coin.slice(coin.indexOf(':') + 1);
const CLASS = { stocks: 'stocks', stock: 'stocks', equity: 'stocks', equities: 'stocks', indices: 'indices', index: 'indices' };

/** The words that name nothing: a company's form, a security's kind. */
const NOISE = new Set(['inc', 'corp', 'corporation', 'common', 'stock', 'class', 'shares', 'the', 'ltd', 'limited', 'plc', 'holdings', 'group', 'company', 'etf', 'fund', 'trust', 'ads', 'american', 'depositary', 'index', 'ordinary', 'series', 'new', 'and']);
const wordsOf = (text) =>
  String(text ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !NOISE.has(w));
/** How many first letters two words share. */
const shared = (a, b) => {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n += 1;
  return n;
};
/**
 * Two words name the same thing: equal; five first letters in common («spacex» — «space», «quantum» — «quantinuum»); or
 * one, its plural «s» dropped, starting the other («semis» — «semiconductor»).
 */
const same = (a, b) => a === b || shared(a, b) >= 5 || (a.length >= 4 && b.startsWith(a.replace(/s$/, '')));
/**
 * The US listing is the market the venue lists: the venue's words name it — a word in common, or a long one inside its
 * name run together («nuholdings») — or the listing's own name is the ticker: its first word («Meta Platforms», «eBay»,
 * «Ciena») or its initials («International Business Machines» — IBM).
 */
function names(symbol, words, listing) {
  const company = String(listing).split(' - ')[0];
  const theirs = wordsOf(company);
  const joined = company.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (words.some((w) => theirs.some((t) => same(w, t)) || (w.length >= 5 && joined.includes(w)))) return true;
  const ticker = symbol.toLowerCase();
  const all = company.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return ticker.length >= 3 && ((all[0] ?? '').startsWith(ticker) || all.map((w) => w[0]).join('').startsWith(ticker));
}
/** A leveraged or inverse product: its ticker is often a stock's elsewhere. */
const LEVERAGED = /\b(\d(\.\d+)?x|daily|leveraged?|inverse|ultra|ultrashort|bull|bear)\b/i;
/** Another exchange's code among the venue's words: four to six digits (Korea's 000660, Tokyo's 9984). */
const FOREIGN_CODE = /^\d{4,6}$/;

/** Every HIP-3 symbol filed as a stock or an index on either network, with the venue's own words for it. */
async function hip3Symbols() {
  const mainDexes = (await info('mainnet', { type: 'perpDexs' })).filter(Boolean).map((d) => d.name);
  const testDexes = new Set((await info('testnet', { type: 'perpDexs' })).filter(Boolean).map((d) => d.name));
  const classes = new Map();
  const said = new Map();
  for (const net of ['mainnet', 'testnet']) {
    for (const [coin, note] of await info(net, { type: 'perpConciseAnnotations' })) {
      const cls = CLASS[String(note?.category ?? '').toLowerCase().replace(/[^a-z]/g, '')];
      if (!cls || !coin.includes(':')) continue;
      const symbol = symbolOf(coin);
      classes.set(symbol, classes.get(symbol) ?? cls);
      const keywords = Array.isArray(note.keywords) ? note.keywords.map(String) : [];
      const display = note.displayName && note.displayName !== symbol ? [String(note.displayName)] : [];
      said.set(symbol, [...(said.get(symbol) ?? []), ...keywords, ...display]);
    }
  }
  const listed = new Set();
  for (const [net, dexes] of [
    ['mainnet', mainDexes],
    ['testnet', mainDexes.filter((d) => testDexes.has(d))],
  ]) {
    for (const dex of dexes) {
      const meta = await info(net, { type: 'meta', dex });
      for (const u of meta?.universe ?? []) if (typeof u?.name === 'string' && u.name.includes(':')) listed.add(symbolOf(u.name));
      await wait(250);
    }
  }
  return new Map([...listed].filter((s) => classes.has(s)).map((s) => [s, { cls: classes.get(s), words: said.get(s) ?? [] }]));
}

/** Every US listing and its name, test issues left out. */
async function usListings() {
  const out = new Map();
  for (const url of DIRECTORY) {
    const response = await get(url);
    if (!response.ok) throw new Error(`${url} ${response.status}`);
    const lines = (await response.text()).split(/\r?\n/);
    const head = lines[0].split('|');
    const symbol = head.indexOf(head.includes('ACT Symbol') ? 'ACT Symbol' : 'Symbol');
    const name = head.indexOf('Security Name');
    const test = head.indexOf('Test Issue');
    for (const line of lines.slice(1)) {
      const cols = line.split('|');
      if (cols.length < head.length || cols[test] === 'Y' || line.startsWith('File Creation Time')) continue;
      out.set(cols[symbol], cols[name].trim());
    }
  }
  if (out.size < 1000) throw new Error(`Nasdaq Trader's directory has ${out.size} listings — not the directory`);
  return out;
}

/**
 * A stock's next earnings by Nasdaq's calendar: «… expected to report earnings on 11/17/2026 after market close»; null
 * when Nasdaq answers without a date. Throws when it does not answer.
 */
async function earningsOf(symbol, today) {
  const response = await get(NASDAQ(symbol), { headers: BROWSER });
  if (!response.ok) throw new Error(`Nasdaq ${symbol} ${response.status}`);
  const text = String((await response.json())?.data?.reportText ?? '');
  const m = text.match(/report earnings on\s+(\d{2})\/(\d{2})\/(\d{4})\s*(after market close|before market open)?/i);
  if (!m) return null;
  const date = `${m[3]}-${m[1]}-${m[2]}`;
  if (date < today) return null;
  return { date, time: /after/i.test(m[4] ?? '') ? 'post' : /before/i.test(m[4] ?? '') ? 'pre' : null };
}

const fetchedAt = new Date().toISOString();
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const symbols = await hip3Symbols();
const us = await usListings();
const why = {};
const inUs = [...symbols.keys()]
  .filter((s) => {
    const listing = us.get(s);
    if (!listing) return false;
    const said = symbols.get(s).words;
    if (said.some((w) => FOREIGN_CODE.test(w.trim()))) return void (why[s] = `another exchange's code; US: ${listing}`);
    if (LEVERAGED.test(listing)) return void (why[s] = `a leveraged or inverse product in the US: ${listing}`);
    const words = said.flatMap(wordsOf);
    if (!names(s, words, listing)) return void (why[s] = words.length ? `the venue's words (${said.join(', ')}) do not name ${listing}` : `the venue says nothing of it; US: ${listing}`);
    return true;
  })
  .sort();
const earnings = {};
const stocks = inUs.filter((s) => symbols.get(s).cls === 'stocks');
const failed = [];
let inARow = 0;
for (const symbol of stocks) {
  try {
    const next = await earningsOf(symbol, today);
    if (next) earnings[symbol] = next;
    inARow = 0;
  } catch (error) {
    failed.push(symbol);
    inARow += 1;
    console.error(`no answer for ${symbol}: ${error?.message ?? error}`);
    if (inARow >= MAX_FAILED_IN_A_ROW) break;
  }
  await wait(400);
}

const counts = `HIP-3 stocks and indices: ${symbols.size}; in the US as the same thing: ${inUs.length}; left out: ${Object.keys(why).length}; US stocks: ${stocks.length}; with an earnings date: ${Object.keys(earnings).length}; Nasdaq did not answer: ${failed.length}`;
const refusal =
  symbols.size === 0
    ? 'Hyperliquid lists no HIP-3 stock or index'
    : inARow >= MAX_FAILED_IN_A_ROW
      ? `Nasdaq did not answer ${MAX_FAILED_IN_A_ROW} times in a row`
      : failed.length > stocks.length * MAX_FAILED_SHARE
        ? `Nasdaq did not answer for ${failed.length} of ${stocks.length} stocks`
        : stocks.length > 0 && Object.keys(earnings).length === 0
          ? `not one of ${stocks.length} stocks got a date`
          : null;
if (refusal) {
  console.error(`${counts}\nNot written — ${refusal}. ${OUT} keeps its earlier read.`);
  process.exit(2);
}

const comment = (text) => String(text).replace(/\*\//g, '* /');
const body = `/**
 * Generated by \`scripts/calendar.mjs\` — do not edit by hand; run it again. Read ${fetchedAt}.
 *
 * - \`us\`: the HIP-3 stocks and indices Hyperliquid lists whose symbol trades in the US (Nasdaq Trader's directory) as
 *   the same thing — the venue's words name the listing, written beside each.
 * - \`earnings\`: each US stock's next report by Nasdaq's calendar (Zacks) — before the open (\`pre\`), after the close
 *   (\`post\`) or a day only (null). A date the company has not announced may move.
 */

export type EarningsRead = Readonly<{
  fetchedAt: string;
  us: readonly string[];
  earnings: Readonly<Record<string, Readonly<{ date: string; time: 'pre' | 'post' | null }>>>;
}>;

export const EARNINGS: EarningsRead = {
  fetchedAt: '${fetchedAt}',
  us: [
${inUs.map((s) => `    '${s}', // ${comment(us.get(s))}`).join('\n')}
  ],
  earnings: {
${Object.entries(earnings)
  .map(([s, e]) => `    '${s}': { date: '${e.date}', time: ${e.time ? `'${e.time}'` : 'null'} },`)
  .join('\n')}
  },
};

/*
 * Left out, and why:
${Object.entries(why)
  .map(([s, w]) => ` * ${s} — ${comment(w)}`)
  .join('\n')}
 */
`;
writeFileSync(OUT, body);
console.log(counts);
if (failed.length) console.log(`Nasdaq did not answer for: ${failed.join(', ')} — no date for them this time.`);
