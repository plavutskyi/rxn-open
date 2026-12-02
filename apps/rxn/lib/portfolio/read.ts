/**
 * What rxn.gg/portfolio reads: a wallet's public account on Hyperliquid, on the build's network, straight from
 * the browser — reads only, the same any explorer makes. Each part settles on its own, so one that fails says so in its
 * own place and the rest still shows.
 *
 * Weight (1 200 a minute for one address of the internet): the first look ≈ 200 — the history, the dexes, each dex's
 * account, the orders, a page of fills, funding and transfers; a refresh of the account ≈ 2 a dex, once a minute.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseAccountKind, type AccountModeRead } from '../../engine/account-mode.ts';
import { parsePerpDexs } from '../../engine/dexes.ts';
import { parseAccount, parseAccountMode, type PerpAccount } from '../../engine/info.ts';
import { receiptFillsOf, type ReceiptFill } from '../../engine/receipt.ts';
import { parseSpotFills, parseSpotMarkets } from '../../engine/spot.ts';
import { HL, SPOT_TRADE } from '../network.ts';
import { hlFetch } from '../market/info.ts';
import { fundingFrom, readFunding, readLive } from '../share/results-read.ts';
import { MONTH, type MeterRecord } from './meter.ts';
import { byOfCloid } from './receipts.ts';
import { fundingTotal, nameShares, parseAgg, parseFunding, parseHistory, parseMoves, parseOrders, parsePerps, parseSpotBalances, parseTrades, spotPrices, spotTradeRows, withSpotTrades, type BetRow, type DexRow, type FundingRow, type History, type AggMoney, type MoveRow, type OrderRow, type PositionRow, type ShareRow, type SpotRow, type TradeRow } from './view.ts';

export type Fetch = typeof fetch;

const DAY_MS = 86_400_000;
/** Funding: the last week (hourly payments per market add up fast — the venue answers 500 a page). */
export const FUNDING_DAYS = 7;
/** Money in and out: the last year (2 000 a page). */
export const MOVES_DAYS = 365;
const PAGES = 3;
/** The most HIP-3 dexes the page reads an account on, one read each (mainnet lists about a dozen). Past it — Hyperliquid's own only. */
export const DEXES_READ = 24;

export async function info(body: unknown, fetchImpl: Fetch = hlFetch, signal?: AbortSignal): Promise<unknown> {
  const response = await fetchImpl(HL.info, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: signal ?? AbortSignal.timeout(12_000), cache: 'no-store' });
  if (!response.ok) throw Object.assign(new Error(`hyperliquid info ${response.status}`), { status: response.status });
  return response.json();
}

/** A read the venue answers oldest first from `startTime`, a page at a time: up to `PAGES` pages while each comes full. */
async function paged(type: string, user: string, startTime: number, full: number, fetchImpl: Fetch): Promise<readonly unknown[]> {
  const pages: unknown[] = [];
  let from = startTime;
  for (let i = 0; i < PAGES; i += 1) {
    const body = await info({ type, user, startTime: from }, fetchImpl);
    pages.push(body);
    if (!Array.isArray(body) || body.length < full) break;
    const last = Number((body.at(-1) as { time?: unknown } | undefined)?.time);
    if (!Number.isFinite(last) || last < from) break;
    from = last + 1;
  }
  return pages;
}

export type Part<T> = Readonly<{ ok: true; value: T }> | Readonly<{ ok: false }>;
const part = async <T>(make: () => Promise<T | null>): Promise<Part<T>> => {
  try {
    const value = await make();
    return value === null ? { ok: false } : { ok: true, value };
  } catch {
    return { ok: false };
  }
};

/**
 * `dexes` — a standard account's money on each perp dex. A unified account has none there: its margin stands inside its
 * spot balance (Hyperliquid's docs: a dex's own state is not meaningful there), so `dexes` is empty and spot is the money.
 * `mode` — which of Hyperliquid's modes it is, as the same answer says it (`engine/account-mode.ts`).
 * `margin` — what the account's risk counts (`engine/risk.ts`): every dex's account as the engine reads it, the
 * spot answer as Hyperliquid gave it (what it leaves of each token after maintenance is a unified account's cross margin),
 * the dexes that did not answer, and whether every listed dex was read (`listed`: false — the list did not answer, or it
 * names more than `DEXES_READ`, and only Hyperliquid's own was read) — positions not read are not known, never taken for
 * none; from the same answers.
 */
export type Account = Readonly<{
  dexes: readonly DexRow[];
  positions: readonly PositionRow[];
  spot: readonly SpotRow[];
  shares: readonly ShareRow[];
  unified: boolean;
  mode: AccountModeRead;
  margin: Readonly<{ accounts: Readonly<Record<string, PerpAccount>>; spot: unknown; unread: readonly string[]; listed: boolean }>;
}>;

export type Portfolio = Readonly<{
  history: Part<History>;
  account: Part<Account>;
  orders: Part<readonly OrderRow[]>;
  trades: Part<readonly TradeRow[]>;
  funding: Part<Readonly<{ rows: readonly FundingRow[]; total: number; days: number }>>;
  moves: Part<readonly MoveRow[]>;
}>;

/** The HIP-3 dexes the venue lists (names only), read once a page: where an account's other margin and positions may be. */
let listed: Promise<readonly string[]> | null = null;
export function dexNames(fetchImpl: Fetch = hlFetch): Promise<readonly string[]> {
  listed ??= info({ type: 'perpDexs' }, fetchImpl).then((body) => {
    const dexes = parsePerpDexs(body);
    if (!dexes) throw new Error('dexes');
    return dexes.map((d) => d.name);
  });
  return listed.catch((error: unknown) => {
    listed = null;
    throw error;
  });
}

/** The spot list, read once a minute at most: its prices in USDC, and — for spot's trades — its pairs' names. */
let spotList: Readonly<{ at: number; body: Promise<unknown> }> | null = null;
function readSpotList(fetchImpl: Fetch): Promise<unknown> {
  if (!spotList || Date.now() - spotList.at > 60_000) spotList = { at: Date.now(), body: info({ type: 'spotMetaAndAssetCtxs' }, fetchImpl) };
  return spotList.body;
}
function readPrices(fetchImpl: Fetch): Promise<ReadonlyMap<string, number>> {
  return readSpotList(fetchImpl).then(spotPrices);
}

/**
 * The trade record: the perps' fills, and — in a build with spot in the ticket (`RXN_SPOT_TRADE`) — spot's beside them,
 * named by the spot list's pairs. Without the flag the record is the perps' alone, as it was.
 */
export async function readTrades(address: string, fetchImpl: Fetch, spot: boolean = SPOT_TRADE): Promise<readonly TradeRow[] | null> {
  const body = await info({ type: 'userFills', user: address, aggregateByTime: true }, fetchImpl);
  const perps = parseTrades(body);
  if (!perps || !spot) return perps;
  const list = parseSpotMarkets(await readSpotList(fetchImpl).catch(() => null));
  const fills = list ? parseSpotFills(body, new Map(list.markets.map((m) => [m.coin, { pair: m.pair, base: m.base, quote: m.quote }]))) : null;
  return fills ? withSpotTrades(perps, spotTradeRows(fills)) : perps;
}

/**
 * The account now: every dex's margin and positions (the venue's own first, then the HIP-3 dexes where the account holds
 * anything — at most a dozen on mainnet), spot tokens with their dollar value, and outcome shares named.
 */
export async function readAccountNow(user: string, fetchImpl: Fetch = hlFetch): Promise<Account | null> {
  const address = user.toLowerCase();
  const names = await dexNames(fetchImpl).catch(() => null);
  // Testnet lists hundreds of dexes: only Hyperliquid's own is read there. No list — only Hyperliquid's own. Either way
  // the venues were not all read, and the account says so (`listed`): a HIP-3 position there is never taken for none.
  const listed = names !== null && names.length <= DEXES_READ;
  const read = listed ? names : [''];
  const [mode, bodies, spot, priceMap] = await Promise.all([
    /* It must answer, as the balances must: an unread mode is never taken for standard. */
    info({ type: 'userAbstraction', user: address }, fetchImpl).then((body) => ({ margin: parseAccountMode(body), said: parseAccountKind(body) })),
    Promise.all(read.map(async (dex) => [dex, await info(dex ? { type: 'clearinghouseState', user: address, dex } : { type: 'clearinghouseState', user: address }, fetchImpl).catch(() => null)] as const)),
    info({ type: 'spotClearinghouseState', user: address }, fetchImpl),
    readPrices(fetchImpl).catch(() => new Map<string, number>([['USDC', 1]])),
  ]);
  if (bodies[0]?.[1] === null || mode.margin === null || mode.said === null) return null;
  const perps = parsePerps(bodies);
  const balances = parseSpotBalances(spot, priceMap);
  if (!balances) return null;
  const shares = balances.shares.length ? nameShares(balances.shares, await info({ type: 'outcomeMeta' }, fetchImpl).catch(() => null)) : balances.shares;
  const unified = mode.margin === 'unified';
  const accounts: Record<string, PerpAccount> = {};
  for (const [dex, body] of bodies) {
    const parsed = parseAccount(body);
    if (parsed) accounts[dex] = parsed;
  }
  return { dexes: unified ? [] : perps.dexes, positions: perps.positions, spot: balances.tokens, shares, unified, mode: mode.said, margin: { accounts, spot, unread: read.filter((dex) => !(dex in accounts)), listed } };
}

/** Everything the page shows, each part on its own. */
export async function readPortfolio(user: string, fetchImpl: Fetch = hlFetch, now: number = Date.now()): Promise<Portfolio> {
  const address = user.toLowerCase();
  const account = part(() => readAccountNow(address, fetchImpl));
  const [history, accountPart, trades, funding, moves] = await Promise.all([
    part(async () => parseHistory(await info({ type: 'portfolio', user: address }, fetchImpl))),
    account,
    part(() => readTrades(address, fetchImpl)),
    part(async () => {
      const rows = parseFunding(await paged('userFunding', address, now - FUNDING_DAYS * DAY_MS, 500, fetchImpl));
      return rows ? { rows, total: fundingTotal(rows), days: FUNDING_DAYS } : null;
    }),
    part(async () => parseMoves(await paged('userNonFundingLedgerUpdates', address, now - MOVES_DAYS * DAY_MS, 2000, fetchImpl), address)),
  ]);
  // Orders on each dex the account holds margin on (and Hyperliquid's own, always).
  const orders = await part(async () => {
    const dexes = accountPart.ok ? accountPart.value.dexes.map((d) => d.dex) : [''];
    const bodies = await Promise.all((dexes.includes('') ? dexes : ['', ...dexes]).map((dex) => info(dex ? { type: 'frontendOpenOrders', user: address, dex } : { type: 'frontendOpenOrders', user: address }, fetchImpl)));
    return parseOrders(bodies);
  });
  return { history, account: accountPart, orders, trades, funding, moves };
}

/**
 * The receipts' fills, read when the Journal opens (weight 20): each fill apart — `aggregateByTime` off, as the
 * terminal reads them — with its `cloid`, whether it took from the book, its TWAP and who placed it. Null when unread.
 */
export async function readReceiptFills(user: string, fetchImpl: Fetch = hlFetch): Promise<readonly ReceiptFill[] | null> {
  const address = user.toLowerCase();
  return receiptFillsOf(await info({ type: 'userFills', user: address }, fetchImpl), address, byOfCloid);
}

/**
 * The fee meter's record: what the results card reads of an account (`components/share/ResultsDialog.tsx`) —
 * every fill Hyperliquid serves, the account's value over time, and the last 30 days' funding — so the meter's 30 days
 * are the card's. Weight: the card's own — 20 a read and 1 more for each 20 rows, ≈ 100 for a few hundred fills and a
 * market held all month, ≈ 200 at 2 000 fills; asked once the rest of the page is read, never with it.
 */
export async function readMeter(user: string, fetchImpl: Fetch = hlFetch, now: number = Date.now()): Promise<MeterRecord> {
  const ask = (body: unknown) => info(body, fetchImpl);
  const live = await readLive(user, ask, now);
  const funding = await readFunding(user, ask, fundingFrom(MONTH, live.at, live.fills[0]?.time ?? null), live.at);
  return { fills: live.fills, readFrom: live.readFrom, portfolio: live.portfolio, at: live.at, funding: funding.rows, fundingPartial: funding.partial };
}

/**
 * The person's AGG account, when they signed in on Predictions in this browser with the address on screen: read through
 * RXN's own server, same site. The session's wallet is asked first (`status`, read from the cookie): with none, or with
 * another wallet's — an address looked up, the session left from the last wallet — nothing more is asked, so the account
 * route's refusal (409) never reaches the page's console. An answer naming another wallet is dropped as well: the server
 * refuses it already, and the page never shows it either way.
 */
export async function readAgg(user: string, fetchImpl: Fetch = hlFetch): Promise<AggMoney | null> {
  const address = user.toLowerCase();
  try {
    const status = await fetchImpl('/api/predictions/agg/status', { cache: 'no-store', credentials: 'same-origin' });
    if (!status.ok) return null;
    const session = (await status.json()) as { account?: unknown; wallet?: unknown } | null;
    if (session?.account !== true || typeof session.wallet !== 'string' || session.wallet.toLowerCase() !== address) return null;
    const response = await fetchImpl(`/api/predictions/agg/account?wallet=${address}`, { cache: 'no-store', credentials: 'same-origin' });
    if (!response.ok) return null;
    const body = (await response.json()) as { wallet?: unknown } | null;
    if (typeof body?.wallet !== 'string' || body.wallet.toLowerCase() !== address) return null;
    return parseAgg(body);
  } catch {
    return null;
  }
}
