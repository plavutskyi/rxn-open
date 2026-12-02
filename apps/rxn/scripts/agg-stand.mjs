/**
 * A stand of AGG for the eye: a local server that answers as AGG's API does, on made-up events of every
 * class — a match of two teams, an election of several candidates, a coin's price, a rate decision — with prices, books,
 * a week of bars and quotes; no key, no account, no network. With `--dev` it also starts RXN's dev server pointed at it,
 * so rxn.gg's Predictions tab shows AGG's events beside Hyperliquid's own, on this machine only.
 *
 *   node scripts/agg-stand.mjs            the stand alone, on 127.0.0.1:3690
 *   node scripts/agg-stand.mjs --dev      the stand and `next dev` on :3600 (AGG_API_BASE_URL set to the stand)
 *
 * Nothing here is a real market: titles, figures and venues are made up for the page's sake.
 */

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.AGG_STAND_PORT ?? 3690);
const DAY = 86_400_000;
const at = (days) => new Date(Date.now() + days * DAY).toISOString();

const outcome = (id, market, label, price) => ({ id, label, price, venueMarketId: market, winner: null, matchedVenueMarketOutcomes: [] });
const market = (id, venue, question, yes, volume, days, labels = ['Yes', 'No']) => ({
  id,
  venue,
  question,
  status: 'OPEN',
  venueMarketOutcomes: [outcome(`${id}-a`, id, labels[0], yes), outcome(`${id}-b`, id, labels[1], Math.round((1 - yes) * 100) / 100)],
  volume,
  endDate: at(days),
  resolutionDate: at(days + 2),
  description: null,
  rulesPrimary: `This market resolves to ${labels[0]} if ${question.replace(/\?$/, '').replace(/^Will /, '')}. The venue’s own resolution source decides; if the event does not take place, the market is cancelled.`,
  rulesSecondary: null,
  tickSize: 0.01,
  minOrderSize: 1,
  image: null,
  matchedVenueMarkets: [],
});
const category = (name) => [{ category: { id: name.toLowerCase(), name: name.toLowerCase(), displayName: name } }];
const event = (id, title, cat, venues, markets, extra = {}) => ({
  id,
  title,
  subtitle: null,
  image: null,
  status: 'OPEN',
  venue: venues[0],
  venues,
  volume: markets.reduce((s, m) => s + m.volume, 0),
  endDate: markets[0].endDate,
  startDate: null,
  description: null,
  categories: category(cat),
  marketCount: markets.length,
  aggKey: null,
  structureType: null,
  arbReturn: null,
  venueMarkets: markets,
  ...extra,
});

const EVENTS = [
  event('st-elect', 'Who wins the 2028 presidential election?', 'Politics', ['polymarket', 'kalshi'], [
    market('st-elect-1', 'polymarket', 'Will Candidate A win?', 0.34, 41_200_000, 900),
    market('st-elect-2', 'polymarket', 'Will Candidate B win?', 0.27, 30_900_000, 900),
    market('st-elect-3', 'polymarket', 'Will Candidate C win?', 0.12, 12_400_000, 900),
    market('st-elect-4', 'polymarket', 'Will Candidate D win?', 0.06, 5_100_000, 900),
  ]),
  event('st-match', 'North United vs South City', 'Sports', ['polymarket'], [market('st-match-1', 'polymarket', 'North United vs South City', 0.58, 2_350_000, 1, ['North United', 'South City'])], { sport: 'soccer', gameStartTime: at(0.2) }),
  event('st-btc', 'Bitcoin above $150k by year end?', 'Crypto', ['polymarket', 'limitless'], [market('st-btc-1', 'polymarket', 'Bitcoin above $150k by year end?', 0.18, 8_700_000, 58)]),
  event('st-rate', 'Rate cut at the December meeting?', 'Economy', ['kalshi', 'polymarket'], [market('st-rate-1', 'kalshi', 'Rate cut at the December meeting?', 0.71, 15_300_000, 44)]),
  event('st-ai', 'Will a new frontier model launch this month?', 'Tech', ['polymarket'], [market('st-ai-1', 'polymarket', 'Will a new frontier model launch this month?', 0.44, 920_000, 27)]),
  event('st-film', 'Best Picture: will the favourite win?', 'Culture', ['kalshi'], [market('st-film-1', 'kalshi', 'Will the favourite win Best Picture?', 0.63, 410_000, 120)]),
  event('st-gold', 'Gold above $5,000 on Friday?', 'Commodities', ['kalshi'], [market('st-gold-1', 'kalshi', 'Gold above $5,000 on Friday?', 0.09, 260_000, 3)]),
];
const MARKETS = new Map(EVENTS.flatMap((e) => e.venueMarkets.map((m) => [m.id, m])));
const OUTCOMES = new Map([...MARKETS.values()].flatMap((m) => m.venueMarketOutcomes.map((o, i) => [o.id, { market: m, first: i === 0 }])));

/** Each market's price drifts a little, so the cards and the river move as they do live. */
const drift = new Map();
const yesOf = (m) => {
  const base = m.venueMarketOutcomes[0].price;
  const d = (drift.get(m.id) ?? 0) + (Math.random() - 0.5) * 0.006;
  drift.set(m.id, Math.max(-0.05, Math.min(0.05, d)));
  return Math.min(0.97, Math.max(0.03, base + drift.get(m.id)));
};
const r2 = (n) => Math.round(n * 100) / 100;

function midpoint(m) {
  const y = yesOf(m);
  const [a, b] = m.venueMarketOutcomes;
  return {
    venue: m.venue, venueMarketId: m.id, midpoint: y, spread: 0.02, bestBid: r2(y - 0.01), bestAsk: r2(y + 0.01), timestamp: Date.now(), arbReturn: null, marketStatus: 'OPEN', error: null,
    outcomes: [
      { venueMarketOutcomeId: a.id, label: a.label, midpoint: y, bestBid: r2(y - 0.01), bestAsk: r2(y + 0.01) },
      { venueMarketOutcomeId: b.id, label: b.label, midpoint: 1 - y, bestBid: r2(1 - y - 0.01), bestAsk: r2(1 - y + 0.01) },
    ],
    matched: [],
  };
}

function book(m) {
  const y = yesOf(m);
  const side = (from, step) => Array.from({ length: 8 }, (_, i) => ({ price: r2(from + step * i), size: Math.round(400 + Math.random() * 3000) })).filter((l) => l.price > 0 && l.price < 1);
  return { venueMarketId: m.id, status: 'OK', error: null, requestedMarket: { venue: m.venue, tickSize: 0.01, marketStatus: 'OPEN' }, venueOrderbooks: { [m.venue]: { venueMarketId: m.id, tickSize: 0.01, orderbook: { bids: side(r2(y - 0.01), -0.01), asks: side(r2(y + 0.01), 0.01) } } }, matchedMarkets: [] };
}

function bars(outcomeId, countBack) {
  const o = OUTCOMES.get(outcomeId);
  if (!o) return [];
  const end = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const target = o.first ? o.market.venueMarketOutcomes[0].price : 1 - o.market.venueMarketOutcomes[0].price;
  let p = Math.min(0.95, Math.max(0.05, target - 0.08));
  return Array.from({ length: countBack }, (_, i) => {
    p = Math.min(0.97, Math.max(0.03, p + (target - p) * 0.04 + (Math.random() - 0.5) * 0.02));
    return { t: end - (countBack - 1 - i) * 3_600_000, o: p, h: p + 0.01, l: p - 0.01, c: r2(p), v: Math.round(Math.random() * 5000) };
  });
}

function route(outcomeId, spend, sell) {
  const o = OUTCOMES.get(outcomeId);
  if (!o) return null;
  const y = yesOf(o.market);
  const ask = r2((o.first ? y : 1 - y) + 0.01);
  const contracts = sell ? sell * (ask - 0.02) : spend / 1.005;
  const shares = sell ?? Math.floor((contracts / ask) * 100) / 100;
  const raw = r2(shares * ask * 1e4) / 1e4;
  const appFee = sell ? undefined : Math.round(raw * 0.005 * 1e6) / 1e6;
  return {
    quoteId: `q-stand-${Date.now().toString(36)}`, venueMarketOutcomeId: outcomeId, venueMarketId: o.market.id, status: 'ok',
    expiresAt: new Date(Date.now() + 60_000).toISOString(), refreshAt: new Date(Date.now() + 20_000).toISOString(),
    fills: [{ venue: o.market.venue, chain: 'polygon', avgPrice: ask, venueQty: shares, venueFee: 0, builderFee: 0, settlementFee: 0 }],
    totalFilled: shares, rawExecCost: raw, solveTimeMs: 9, verifyTimeMs: 3, matchedMarkets: [{ venue: o.market.venue, venueMarketId: o.market.id }],
    totalCostIncFees: raw + (appFee ?? 0) + 0.01, estimatedPayout: shares, estimatedProfit: shares - raw, returnPct: ((shares - raw) / raw) * 100,
    feeBreakdown: { rawExecCost: raw, venueFees: 0, builderFee: 0, bridgeFees: 0, executionGas: 0.01, totalCost: raw + 0.01, ...(appFee ? { appFee, appFeeBips: 50 } : {}) },
    ...(appFee ? { appFee: { bips: 50, categoryKey: 'default', quotedAppFeeRaw: String(Math.round(appFee * 1e6)) } } : {}),
  };
}

const json = (res, status, body) => {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
};

export function standServer() {
  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://stand');
    const p = url.pathname;
    const ids = (name) => url.searchParams.getAll(name).flatMap((v) => v.split(','));
    if (req.method === 'POST' && p === '/auth/start') return json(res, 200, { type: 'nonce', nonce: `stand${Date.now().toString(36)}` });
    if (p === '/app/config') return json(res, 200, { tradingMode: 'live', paperStartingBalance: 1000, disabledVenues: [] });
    if (p === '/categories') return json(res, 200, { data: [...new Set(EVENTS.map((e) => e.categories[0].category.displayName))].map((n) => ({ id: n.toLowerCase(), name: n.toLowerCase(), displayName: n, parentId: null, eventCount: 1, volume24hr: 1 })) });
    if (p === '/venue-events') {
      const cat = ids('categoryIds');
      let list = EVENTS.filter((e) => cat.length === 0 || cat.includes(e.categories[0].category.id));
      if (url.searchParams.get('endDateFrom')) list = [...list].sort((a, b) => Date.parse(a.endDate) - Date.parse(b.endDate));
      return json(res, 200, { data: list, nextCursor: null });
    }
    if (p === '/search') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      return json(res, 200, { data: EVENTS.filter((e) => e.title.toLowerCase().includes(q)) });
    }
    const one = /^\/venue-events\/([^/]+)$/.exec(p);
    if (one) {
      const e = EVENTS.find((x) => x.id === decodeURIComponent(one[1]));
      return e ? json(res, 200, { ...e, venueMarkets: undefined }) : json(res, 404, { message: 'no such event' });
    }
    if (p === '/venue-markets') return json(res, 200, { data: EVENTS.find((e) => e.id === url.searchParams.get('venueEventId'))?.venueMarkets ?? [] });
    if (p === '/midpoints') return json(res, 200, { data: ids('venueMarketIds').map((id) => MARKETS.get(id)).filter(Boolean).map(midpoint) });
    if (p === '/orderbooks') return json(res, 200, { data: ids('venueMarketIds').map((id) => MARKETS.get(id)).filter(Boolean).map(book) });
    if (p === '/charts/bars') return json(res, 200, { venueMarketOutcomeId: url.searchParams.get('venueMarketOutcomeId'), venue: 'polymarket', resolution: '1h', data: bars(url.searchParams.get('venueMarketOutcomeId'), Number(url.searchParams.get('countBack') ?? 168)), meta: { state: 'ok', staleSeconds: 10, lastBarOpenTime: Date.now() } });
    const r = /^\/orderbook\/([^/]+)\/route$/.exec(p);
    if (r) {
      const answer = route(decodeURIComponent(r[1]), Number(url.searchParams.get('maxSpend') ?? 0), url.searchParams.get('sellShares') ? Number(url.searchParams.get('sellShares')) : undefined);
      return answer ? json(res, 200, answer) : json(res, 404, { message: 'no such outcome' });
    }
    return json(res, 404, { message: 'the stand does not answer this' });
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = standServer();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`AGG stand on http://127.0.0.1:${PORT}`);
    if (!process.argv.includes('--dev')) return;
    const app = fileURLToPath(new URL('..', import.meta.url));
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'dev'], {
      cwd: app,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, AGG_API_BASE_URL: `http://127.0.0.1:${PORT}`, AGG_APP_ID: 'stand', AGG_SESSION_SECRET: 'stand-session-secret-for-this-machine-only', RXN_PREDICTIONS: process.env.RXN_PREDICTIONS ?? 'read' },
    });
    child.on('exit', (code) => {
      server.close();
      process.exit(code ?? 0);
    });
  });
}
