#!/usr/bin/env node
/**
 * Every market Hyperliquid lists against what rxn.gg shows of it. Read only: the venue's public info API and the
 * site's public pages, nothing signed, nothing written.
 *
 *   node scripts/markets-audit.mjs                       # rxn.gg
 *   node scripts/markets-audit.mjs --site http://localhost:3000
 *   node scripts/markets-audit.mjs --pages               # also opens /markets/<slug> of every market the list misses
 *   node scripts/markets-audit.mjs --find KIOXIA,MUU     # what each search finds, on the list and in the picker
 *
 * The venue: `perpDexs`, then `metaAndAssetCtxs` of Hyperliquid's own perps and of every HIP-3 dex — every market not
 * marked `isDelisted`. Against it:
 *
 * - `/markets` — the list the server writes: a market counts when its row links to it, or when it stands in a line
 *   of several venues whose row links to another of them (the row's search words carry each venue's);
 * - `/markets` search — what the list's own search finds by the market's ticker (`data-k` holds what is typed);
 * - `/dex/<name>` — each HIP-3 dex's page: a row per market;
 * - `/trade` picker — the terminal's market window, by its own code (`lib/market/markets.ts` `rowsOf`,
 *   `lib/market/picker.ts` `pickerRows`) over the venue's answer of this minute: the picker runs in the browser, so
 *   this is its logic on today's data, not a screenshot of it.
 *
 * Then the other way: a row on the site the venue does not list live (delisted, or never listed) is an extra. And the
 * classes: each row of /markets in the class section RXN's rule gives it (`classOf`), and every pre-IPO contract the
 * venue files — where it stands and why (a company that trades on an exchange now stands among the stocks).
 *
 * Exit code 1 when any surface misses a market the venue lists, shows one it does not, or files a row in another class.
 */

import { CLASS_NAMES, classOf, classOfCategory, isListed, parseNotes, preIpoOf } from '../lib/market/classes.ts';
import { parseDexAnswer, parseDexes } from '../lib/market/hyperliquid.ts';
import { rowsOf } from '../lib/market/markets.ts';
import { pickerRows } from '../lib/market/picker.ts';
import { lineKeysOfMarkets, marketsOf, slugOf } from '../lib/markets/data.ts';

const INFO = 'https://api.hyperliquid.xyz/info';
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const SITE = (value('--site') ?? 'https://rxn.gg').replace(/\/$/, '');
const FIND = (value('--find') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const UA = { 'User-Agent': 'rxn-markets-audit' };

async function info(body) {
  for (let attempt = 0; ; attempt += 1) {
    const res = await fetch(INFO, { method: 'POST', headers: { 'Content-Type': 'application/json', ...UA }, body: JSON.stringify(body) });
    if (res.ok) return res.json();
    if (attempt >= 2) throw new Error(`Hyperliquid answered ${res.status} to ${JSON.stringify(body)}`);
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
}

async function page(path) {
  const res = await fetch(`${SITE}${path}`, { headers: { ...UA, 'Cache-Control': 'no-cache' }, redirect: 'manual' });
  return { status: res.status, html: res.ok ? await res.text() : '', age: res.headers.get('age'), cache: res.headers.get('x-vercel-cache') };
}

async function few(items, at, work) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(at, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await work(items[i]);
    }
  }));
  return out;
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** The rows of rxn.gg/markets: each one's link and its search words. */
function listRows(html) {
  const rows = [];
  for (const m of html.matchAll(/<a class="mrow" href="([^"]+)" data-k="([^"]*)"/g)) rows.push({ slug: m[1].replace(/^.*\/markets\//, ''), k: decode(m[2]) });
  return rows;
}

/** Each class section of rxn.gg/markets: the addresses its rows link to. */
function listSections(html) {
  const at = [...html.matchAll(/data-cls="([a-z]+)"/g)].map((m) => [m[1], m.index]);
  return new Map(at.map(([cls, i], k) => [cls, new Set([...html.slice(i, k + 1 < at.length ? at[k + 1][1] : html.length).matchAll(/<a class="mrow" href="[^"]*\/markets\/([^"]+)"/g)].map((m) => m[1]))]));
}

/** The markets a dex's page links to. */
const dexSlugs = (html) => new Set([...html.matchAll(/<a class="n" href="[^"]*\/markets\/([^"]+)"/g)].map((m) => m[1]));

// ---------- The venue ----------

const rawDexes = await info({ type: 'perpDexs' });
const dexes = parseDexes(rawDexes) ?? [];
const names = ['', ...dexes.map((d) => d.name)];
const notes = parseNotes(await info({ type: 'perpConciseAnnotations' })) ?? {};
const answers = await few(names, 3, async (dex) => ({ dex, raw: await info(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }) }));

/** Every market the venue lists and does not mark delisted, by dex. */
const venue = [];
const snaps = [];
for (const { dex, raw } of answers) {
  const universe = Array.isArray(raw) && raw[0] && Array.isArray(raw[0].universe) ? raw[0].universe : [];
  const ctxs = Array.isArray(raw) && Array.isArray(raw[1]) ? raw[1] : [];
  universe.forEach((u, i) => {
    if (!u || typeof u.name !== 'string' || u.isDelisted === true) return;
    const c = ctxs[i] ?? {};
    venue.push({ dex, coin: u.name, slug: slugOf(u.name), vol: Number(c.dayNtlVlm) || 0, mark: Number(c.markPx) || 0, prev: Number(c.prevDayPx) || 0 });
  });
  snaps.push({ dex, snap: parseDexAnswer(raw) });
}
const fullName = (dex) => (dex ? (dexes.find((d) => d.name === dex)?.fullName ?? dex) : 'Hyperliquid');

// ---------- The picker, by its own code ----------

const assets = snaps.flatMap((s) => s.snap?.assets ?? []);
const ctx = Object.assign({}, ...snaps.map((s) => s.snap?.ctx ?? {}));
const rows = rowsOf(assets, ctx, {}, notes, fullName);
const inPicker = new Set(rows.map((r) => r.coin));
const pickerQuery = (query) => pickerRows(rows, { tab: 'all', quick: null, query, sort: null, favourites: new Set(), notes, capOf: () => null });
const pickerFinds = (m) => pickerQuery(m.coin.slice(m.coin.indexOf(':') + 1)).some((r) => r.coin === m.coin);

// ---------- rxn.gg/markets ----------

const list = await page('/markets');
if (list.status !== 200) throw new Error(`${SITE}/markets answered ${list.status}`);
const lrows = listRows(list.html);
const linked = new Set(lrows.map((r) => r.slug));
/* A line of several venues links to its busiest; the rest stand in it by the same key the page itself groups by. */
const shown = snaps.flatMap(({ dex, snap }) => (snap ? marketsOf(dex, fullName(dex), snap, notes) : []));
const keyOf = lineKeysOfMarkets(shown);
const lineLinked = new Set();
for (const m of shown) if (linked.has(m.slug)) lineLinked.add(keyOf.get(m.coin));
const inList = (m) => linked.has(m.slug) || (keyOf.has(m.coin) && lineLinked.has(keyOf.get(m.coin)));
/* The list's search: a row whose words hold what is typed — the page's own rule. */
const rowOf = (m) => lrows.find((r) => r.slug === m.slug) ?? lrows.find((r) => keyOf.has(m.coin) && shown.some((s) => s.slug === r.slug && keyOf.get(s.coin) === keyOf.get(m.coin)));
const listFinds = (m) => {
  const t = m.coin.slice(m.coin.indexOf(':') + 1).toLowerCase();
  const own = rowOf(m);
  return !!own && own.k.includes(t);
};

// ---------- /dex/<name> ----------

const dexPages = new Map(await few(dexes.map((d) => d.name), 3, async (name) => {
  const p = await page(`/dex/${name}`);
  return [name, p.status === 200 ? dexSlugs(p.html) : null];
}));
const onDexPage = (m) => (m.dex ? dexPages.get(m.dex)?.has(m.slug) === true : true);

// ---------- The tally ----------

const why = (m) => {
  if (!(m.mark > 0)) return 'no mark price';
  if (!(m.prev > 0)) return 'no price a day ago';
  if (!(m.vol > 0)) return 'nothing traded in 24h';
  return 'other';
};
const surfaces = [
  ['/markets list', inList],
  ['/markets search', listFinds],
  ['/dex/<name>', (m) => (m.dex ? onDexPage(m) : null)],
  ['/trade picker', (m) => inPicker.has(m.coin)],
  ['/trade picker search', pickerFinds],
];
console.log(`venue: ${venue.length} markets on ${names.length} dexes (Hyperliquid + ${dexes.length} HIP-3)`);
console.log(`site:  ${SITE}/markets — ${list.cache ?? 'no cache header'}, age ${list.age ?? '?'} s`);
let missing = 0;
for (const [name, has] of surfaces) {
  const scope = venue.filter((m) => has(m) !== null);
  const miss = scope.filter((m) => !has(m));
  missing += miss.length;
  console.log(`\n${name}: venue ${scope.length} markets / rxn.gg ${scope.length - miss.length} markets`);
  const byWhy = new Map();
  for (const m of miss) byWhy.set(why(m), [...(byWhy.get(why(m)) ?? []), m]);
  for (const [w, ms] of byWhy) console.log(`  missing (${w}): ${ms.length} — ${ms.slice(0, 12).map((m) => `${m.coin} $${Math.round(m.vol).toLocaleString('en-US')}`).join(', ')}${ms.length > 12 ? ', …' : ''}`);
}
for (const [name, slugs] of dexPages) if (!slugs) console.log(`\n/dex/${name}: no page${venue.some((m) => m.dex === name) ? ' — the venue lists live markets on it' : ' (every market of it delisted)'}`);
if (dexes.some((d) => !dexPages.get(d.name) && venue.some((m) => m.dex === d.name))) missing += 1;

// ---------- What the site shows that the venue does not ----------

const liveSlugs = new Set(venue.map((m) => m.slug));
const extras = [
  ['/markets list', [...linked].filter((s) => !liveSlugs.has(s))],
  ['/dex/<name>', [...dexPages.values()].flatMap((s) => [...(s ?? [])]).filter((s) => !liveSlugs.has(s))],
  ['/trade picker', [...inPicker].filter((c) => !venue.some((m) => m.coin === c))],
];
console.log('\nshown but not listed live by the venue:');
for (const [name, list] of extras) {
  missing += list.length;
  console.log(`  ${name}: ${list.length ? list.join(', ') : 'none'}`);
}

// ---------- Classes ----------

const sections = listSections(list.html);
const sectionOf = (slug) => [...sections].find(([, set]) => set.has(slug))?.[0] ?? null;
const misfiled = shown.filter((m) => linked.has(m.slug)).filter((m) => sectionOf(m.slug) !== (classOf(m.coin, notes) ?? 'other'));
missing += misfiled.length;
console.log(`\n/markets classes: ${[...sections].map(([c, set]) => `${c === 'other' ? 'Other' : CLASS_NAMES[c]} ${set.size}`).join(' · ')}`);
console.log(`  rows in another class than the rule gives: ${misfiled.length ? misfiled.map((m) => `${m.coin} (${sectionOf(m.slug)} ≠ ${classOf(m.coin, notes) ?? 'other'})`).join(', ') : 'none'}`);
const pre = venue.filter((m) => preIpoOf(m.coin, notes));
console.log(`\npre-IPO contracts the venue files: ${pre.length}`);
for (const m of pre) {
  const cls = classOf(m.coin, notes);
  const where = cls === 'preipo' ? 'Pre-IPO' : `${CLASS_NAMES[cls]} — the company trades on an exchange now${isListed(m.coin, notes) ? '' : '?'}, marked Pre-IPO in its line`;
  console.log(`  ${m.coin} $${Math.round(m.vol).toLocaleString('en-US')}: ${where}; list ${inList(m) ? 'yes' : 'NO'}, picker ${inPicker.has(m.coin) ? 'yes' : 'NO'}`);
}
const gone = Object.entries(notes).filter(([c, n]) => classOfCategory(n.category) === 'preipo' && !liveSlugs.has(slugOf(c))).map(([c]) => c);
console.log(`  delisted by their venue, not shown: ${gone.length ? gone.join(', ') : 'none'}`);
const unfiled = venue.filter((m) => m.dex && !classOfCategory(notes[m.coin]?.category ?? null));
console.log(`  HIP-3 markets the venue files under no class: ${unfiled.length ? unfiled.map((m) => `${m.coin} → ${classOf(m.coin, notes) ?? 'Other'}`).join(', ') : 'none'}`);

if (flag('--pages')) {
  const miss = venue.filter((m) => !inList(m));
  const codes = await few(miss, 4, async (m) => [m, (await page(`/markets/${m.slug}`)).status]);
  console.log(`\n/markets/<slug> of the ${miss.length} the list misses:`);
  for (const [m, status] of codes) console.log(`  ${status} ${m.slug}`);
}

for (const q of FIND) {
  const t = q.toLowerCase();
  console.log(`\nsearch «${q}»: list → ${lrows.filter((r) => r.k.includes(t)).map((r) => r.slug).join(', ') || 'nothing'}; picker → ${pickerQuery(q).slice(0, 6).map((r) => r.coin).join(', ') || 'nothing'}`);
}

process.exitCode = missing ? 1 : 0;
