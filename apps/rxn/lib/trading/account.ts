/**
 * What the page reads about the person's Hyperliquid account, on the build's network, with the engine's own parsers
 * (`engine/info.ts`): an unknown balance is not an empty one — a read that does not have Hyperliquid's shape is an error,
 * never zeros.
 *
 * Hyperliquid counts reads by weight (1 200 a minute for one address of the internet): the balance weighs 2 and is read
 * often; whether the account exists and its fee rates (≈ 80) once per wallet; the approvals (≈ 40) once and after each
 * approval; the fills (20) once and after each order; the open orders (20) with the balance; the TWAPs (20) while one
 * runs and after each TWAP action.
 *
 * A HIP-3 dex keeps its own margin, positions and orders: each is read with `dex` — the dexes the page trades,
 * not the hundreds a testnet lists. Fills come for every dex in one read.
 *
 * A unified account (`userAbstraction` «unifiedAccount», or portfolio margin) keeps one balance per token in spot: it is
 * the margin of every dex whose collateral is that token — USDC for Hyperliquid's own perps and for a HIP-3 dex like
 * trade[XYZ] — and a dex's own state says nothing of the money (Hyperliquid's docs, «Account abstraction modes»). Its
 * positions stay there; what is free is the token's `total − hold` in spot, `hold` being every dex's margin and every
 * order (`unifiedDex`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import {
  parseAccount,
  parseAccountMode,
  parseAgents,
  parseMakerRate,
  parseMarkets,
  parseMaxBuilderFee,
  parseOpenOrders,
  parseRole,
  parseTakerRate,
  mergeFills,
  type AccountMode,
  type ApprovedAgent,
  type PerpAccount,
  type PerpFill,
  type PerpMarket,
  type PerpOrder,
} from '../../engine/info.ts';
import { parseSpotMarkets, parseSpotRates } from '../../engine/spot.ts';
import { spotPrices } from '../../engine/account-worth.ts';
import { tokenWire } from '../../engine/dex-money.ts';
import { dexBody, marketsBody, parseCollateralToken, parseDexFills, parseDexMarkets, parsePerpDexs, type PerpDex } from '../../engine/dexes.ts';
import { mergeSpotFills, parseSpotFills, spotFillId, type SpotFill } from '../../engine/desk-risk.ts';
import { liquidatedIds, liveFillId } from '../share/trades.ts';
import { guardFillIds } from './history.ts';
import { parseTwaps, SWEEP_DEXES, type TradeMarket } from './tools/tools.ts';
import { OUTCOME_BALANCE, parseSpot, unifiedDex as unifiedOf, USDC_TOKEN, type DexAccount, type SpotBalance, type SpotState, type UnifiedShare } from './unified.ts';
import type { TwapView } from './tools/types.ts';
import { hlFetchFresh, hlFetchTick } from '../market/info.ts';
import { actionsSent, info } from './venue.ts';
import { parseOutcomeHoldings, type OutcomeHoldings } from './tools/outcome.ts';

/**
 * What a read of the account is for. `'page'` — the default: whatever shows the account or tells of it — the
 * page's own tick, the bell on a hidden tab, the ticket's money, the deposit — reads as fresh (`hlFetchTick`) but never
 * out of the reader's reserve past the ceiling: many tabs and lists of them would spend it before a close asked.
 * `'trade'` — only when said: the read after an action, the Guard's, the trade tools' and the pilot's — light ones go on
 * out of the reserve when the minute is full (`hlFetchFresh`, `lib/market/info.ts`).
 */
export type ReadFor = 'page' | 'trade';

/**
 * A read of the account — asked again (twice, a little later each) when Hyperliquid answers `null`, which its testnet
 * does now and then under load: none of these reads has `null` for an answer. `purpose` — whose the read is (`ReadFor`).
 */
async function read(body: unknown, signal?: AbortSignal, purpose: ReadFor = 'page'): Promise<unknown> {
  for (let attempt = 0; ; attempt += 1) {
    /* Out of the reserve only a trade's read, and only when it says so. */
    const answer = await info(body, signal, purpose === 'trade' ? hlFetchFresh : hlFetchTick);
    if (answer !== null || attempt >= 2) return answer;
    await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
  }
}

export type { AccountMode, ApprovedAgent, PerpAccount, PerpFill, PerpMarket, PerpOrder, TradeMarket, TwapView };

export type Profile = Readonly<{
  /** Whether Hyperliquid knows the account: it takes no approval from one that never received money. */
  exists: boolean;
  /** Where its margin is: per dex (standard) or one balance per token in spot (unified); null when unread. */
  mode: AccountMode | null;
  agents: readonly ApprovedAgent[];
  /** The ceiling the person approved for RXN's builder, in tenths of a bp; null without a builder. */
  builderApproved: number | null;
  takerRate: number | null;
  makerRate: number | null;
  /** The account's own spot rates, from the same `userFees`; null — Hyperliquid's base tier. */
  spotTakerRate?: number | null;
  spotMakerRate?: number | null;
}>;

export type Standing = Pick<Profile, 'exists' | 'mode' | 'takerRate' | 'makerRate' | 'spotTakerRate' | 'spotMakerRate'>;
export type Approvals = Pick<Profile, 'agents' | 'builderApproved'>;

/** Whether Hyperliquid knows the account, where its margin is (it must answer), and its taker and maker rates (weight ≈ 100): once per wallet, and again once money arrives. */
export async function readStanding(user: string, signal?: AbortSignal): Promise<Standing> {
  const address = user.toLowerCase();
  const [role, fees, mode] = await Promise.all([
    read({ type: 'userRole', user: address }, signal).catch(() => null),
    read({ type: 'userFees', user: address }, signal).catch(() => null),
    readMode(address, signal),
  ]);
  const kind = parseRole(role);
  const spot = parseSpotRates(fees);
  return { exists: kind === null ? true : kind !== 'missing', mode, takerRate: parseTakerRate(fees), makerRate: parseMakerRate(fees), spotTakerRate: spot.taker, spotMakerRate: spot.maker };
}

export { OUTCOME_BALANCE, USDC_TOKEN, parseSpot, type SpotBalance, type SpotState };

/**
 * The spot read in flight, shared by the reads that ask at once — every dex of a «Panic», a Guard pass, a page tick — and
 * never kept once it answered, nor shared once an action went out after it started: a read after an order always sees
 * the money the order took. Nothing under it keeps the answer either: `read` asks the page's reader for the venue's own
 * answer (`lib/trading/venue.ts`), which hands the trading code no answer it kept.
 *
 * A page's read may wait for room under the reader's ceiling while a trade's goes on into the reserve: a page's read
 * shares whatever is in flight, a trade's never a page's.
 */
let spotInFlight: Readonly<{ user: string; actions: number; purpose: ReadFor; state: Promise<SpotState> }> | null = null;

/** The account's spot state (weight 2) — a unified account's margin, read with its dexes; `purpose` — whose the read is (`read`). */
export function readSpot(user: string, purpose: ReadFor = 'page'): Promise<SpotState> {
  const address = user.toLowerCase();
  if (spotInFlight && spotInFlight.user === address && spotInFlight.actions === actionsSent() && (purpose === 'page' || spotInFlight.purpose === 'trade')) return spotInFlight.state;
  const state = read({ type: 'spotClearinghouseState', user: address }, undefined, purpose).then((body) => {
    const parsed = parseSpot(body);
    if (!parsed) throw new Error('spot');
    return parsed;
  });
  spotInFlight = { user: address, actions: actionsSent(), purpose, state };
  const settle = () => {
    if (spotInFlight?.state === state) spotInFlight = null;
  };
  state.then(settle, settle);
  return state;
}

/**
 * Each spot token's price in USDC (`spotMetaAndAssetCtxs`, weight 20; `engine/account-worth.ts` `spotPrices`): the tokens
 * the account holds on spot, weighed for its value. Throws when the answer is not the list.
 */
export async function readSpotPrices(signal?: AbortSignal): Promise<ReadonlyMap<number, number>> {
  const list = parseSpotMarkets(await read({ type: 'spotMetaAndAssetCtxs' }, signal));
  if (!list) throw new Error('spot prices');
  return spotPrices(list);
}

/** Spot tokens' names by index (`spotMeta`, weight 20, once a page): the margin token of a dex the account holds none of. */
const tokenNames = new Map<number, string>([[0, 'USDC']]);
/** Their ids, as `sendAsset` names a token (`USDC:0x6d1e…`): another on testnet, so read, never written here. */
const tokenIds = new Map<number, string>();
let namesRead: Promise<void> | null = null;
/** After a failed read, the next waits a minute: Hyperliquid's weight may be what ran out. */
let namesAgainAt = 0;
const NAMES_AGAIN_MS = 60_000;

export function readTokenNames(): Promise<void> {
  if (!namesRead && Date.now() < namesAgainAt) return Promise.resolve();
  namesRead ??= read({ type: 'spotMeta' })
    .then((body) => {
      const tokens = (body as { tokens?: unknown } | null)?.tokens;
      if (!Array.isArray(tokens)) throw new Error('spotMeta');
      for (const t of tokens as unknown[]) {
        const item = t as { index?: unknown; name?: unknown; tokenId?: unknown } | null;
        if (!Number.isSafeInteger(item?.index) || typeof item?.name !== 'string') continue;
        tokenNames.set(item.index as number, item.name);
        if (typeof item.tokenId === 'string') tokenIds.set(item.index as number, item.tokenId);
      }
    })
    .catch(() => {
      namesRead = null;
      namesAgainAt = Date.now() + NAMES_AGAIN_MS;
    });
  return namesRead;
}

/** A spot token's name, or null before `spotMeta` was read. */
export const tokenNameOf = (token: number): string | null => tokenNames.get(token) ?? null;

/** A spot token as `sendAsset` names it, or null before `spotMeta` was read. */
export function tokenWireOf(token: number): string | null {
  const name = tokenNames.get(token);
  const id = tokenIds.get(token);
  return name && id ? tokenWire(name, id) : null;
}

/** Each dex's collateral token, as its meta says it — learned with its markets (`readMarkets`); Hyperliquid's own perps: USDC. */
const collateral = new Map<string, number>([['', USDC_TOKEN]]);

/** The spot token a dex's margin is held in, or null before its markets were read. */
export function collateralOf(dex: string): number | null {
  return collateral.get(dex) ?? null;
}

/** Every dex's collateral token as last read: kept with the list of markets for the tab's next page (`kept-account.ts`). */
export const collateralEntries = (): readonly (readonly [string, number])[] => [...collateral.entries()];

/**
 * The collateral tokens the page before this one read with its list of markets: they stand for the dexes this page has
 * not read yet, until its own read of the markets says each again. Hyperliquid's own perps keep their token as read here.
 */
export function takeCollateral(entries: readonly (readonly [string, number])[]): void {
  for (const [dex, token] of entries) if (dex !== '' && !collateral.has(dex)) collateral.set(dex, token);
}

export type { DexAccount, UnifiedShare };

/** A unified account's dex as the ticket and the trade tools weigh it (`unified.ts`), its token named from the venue's list. */
export function unifiedDex(account: PerpAccount, spot: SpotState, token: number): DexAccount {
  return unifiedOf(account, spot, token, (t) => tokenNames.get(t) ?? null);
}

/** A dex's account for this account's mode: as read for a standard account; for a unified one, with its token in spot. */
export function dexAccountOf(account: PerpAccount, dex: string, mode: AccountMode | null, spot: SpotState | null): DexAccount {
  if (mode !== 'unified' || !spot) return account;
  const token = collateralOf(dex);
  return token === null ? account : unifiedDex(account, spot, token);
}

/** A dex's account, read for this account's mode (weight 2, and spot shared for a unified account) — what the trade tools weigh an order against (`purpose` `'trade'`). */
export async function readDexAccount(user: string, dex: string, mode: AccountMode | null, signal?: AbortSignal, purpose: ReadFor = 'page'): Promise<Readonly<{ account: DexAccount; time: number | null }>> {
  const [{ account, time }, spot] = await Promise.all([readAccountAt(user, dex, signal, purpose), mode === 'unified' ? readSpot(user, purpose) : Promise.resolve(null)]);
  return { account: dexAccountOf(account, dex, mode, spot), time };
}

/** Where the account keeps its margin (`userAbstraction`): it must answer — an unread mode is never taken for standard. */
export async function readMode(user: string, signal?: AbortSignal): Promise<AccountMode> {
  const mode = parseAccountMode(await read({ type: 'userAbstraction', user: user.toLowerCase() }, signal));
  if (!mode) throw new Error('mode');
  return mode;
}

/** The account's approved keys and the ceiling it approved for RXN's builder (weight ≈ 40). */
export async function readApprovals(user: string, builder: string | null, signal?: AbortSignal): Promise<Approvals> {
  const address = user.toLowerCase();
  const [agents, approved] = await Promise.all([read({ type: 'extraAgents', user: address }, signal), builder ? read({ type: 'maxBuilderFee', user: address, builder }, signal) : Promise.resolve(null)]);
  const list = parseAgents(agents);
  if (!list) throw new Error('approvals');
  return { agents: list, builderApproved: builder ? parseMaxBuilderFee(approved) : null };
}

/**
 * The perps account of one dex (`''` — Hyperliquid's own): its value, what is free, its positions (weight 2) — and
 * Hyperliquid's clock when it answered. `purpose` — whose the read is (`read`): the page's unless a trade says so.
 */
export async function readAccountAt(user: string, dex = '', signal?: AbortSignal, purpose: ReadFor = 'page'): Promise<Readonly<{ account: PerpAccount; time: number | null }>> {
  const body = await read(dexBody({ type: 'clearinghouseState', user: user.toLowerCase() }, dex), signal, purpose);
  const account = parseAccount(body);
  if (!account) throw new Error('account');
  const time = Number((body as { time?: unknown }).time);
  return { account, time: Number.isFinite(time) && time > 0 ? time : null };
}

export async function readAccount(user: string, dex = '', signal?: AbortSignal, purpose: ReadFor = 'page'): Promise<PerpAccount> {
  return (await readAccountAt(user, dex, signal, purpose)).account;
}

/** The account's open orders on one dex, newest first, with their triggers and whether they guard a whole position (weight 20). */
/** An outcome market's coin (HIP-4): `#` and a number — its fills and orders are a share's, never a perp's. */
export const OUTCOME_FILL = /^#\d{1,15}$/;

/** The perps' open orders: an outcome market's resting orders (`#…`, HIP-4) are listed beside them and stay out — the Predictions ticket shows them. */
export function perpOrders(orders: readonly PerpOrder[]): readonly PerpOrder[] {
  return orders.some((o) => OUTCOME_FILL.test(o.coin)) ? orders.filter((o) => !OUTCOME_FILL.test(o.coin)) : orders;
}

export async function readOpenOrders(user: string, dex = '', signal?: AbortSignal, purpose: ReadFor = 'page'): Promise<readonly PerpOrder[]> {
  const orders = parseOpenOrders(await read(dexBody({ type: 'frontendOpenOrders', user: user.toLowerCase() }, dex), signal, purpose));
  if (!orders) throw new Error('orders');
  return perpOrders(orders);
}

/** Hyperliquid's own TWAPs of the account, newest first, running or not (weight 20). */
export async function readTwaps(user: string, signal?: AbortSignal): Promise<readonly TwapView[]> {
  const twaps = parseTwaps(await read({ type: 'twapHistory', user: user.toLowerCase() }, signal));
  if (!twaps) throw new Error('twaps');
  return twaps;
}

/**
 * A fill as the account reads it: with whether this account was the one liquidated, which the fill's `dir` does not
 * say, and whether the Guard's order made it (its `cloid`, which the engine's fill does not keep); the `cloid`
 * itself and whether the fill took from the book, which the order's receipt reads.
 */
export type AccountFill = PerpFill & Readonly<{ liquidated: boolean; guard: boolean; cloid?: string | null; crossed?: boolean | null; twapId?: number | null }>;

type FillTag = Readonly<{ cloid: string | null; crossed: boolean | null; twapId: number | null }>;

/** The `cloid`, the taker flag and the TWAP of each fill of a `userFills` answer, by the fill's id: what the engine's reading drops. */
export function fillTags(body: unknown): ReadonlyMap<string, FillTag> {
  const out = new Map<string, FillTag>();
  if (!Array.isArray(body)) return out;
  for (const raw of body) {
    const f = raw as { oid?: unknown; tid?: unknown; time?: unknown; cloid?: unknown; crossed?: unknown; twapId?: unknown } | null;
    if (!f || typeof f !== 'object') continue;
    out.set(liveFillId({ orderId: Number(f.oid), tradeId: Number(f.tid), time: Number(f.time) }), { cloid: typeof f.cloid === 'string' ? f.cloid.toLowerCase() : null, crossed: typeof f.crossed === 'boolean' ? f.crossed : null, twapId: typeof f.twapId === 'number' && Number.isSafeInteger(f.twapId) ? f.twapId : null });
  }
  return out;
}

/** The perps' fills: Hyperliquid lists an outcome market's fills beside them (`#…`), which are not perps and stay out. */
export function perpFills(fills: readonly PerpFill[]): readonly PerpFill[] {
  return fills.some((f) => OUTCOME_FILL.test(f.coin)) ? fills.filter((f) => !OUTCOME_FILL.test(f.coin)) : fills;
}

/** The fills of a `userFills` or `userFillsByTime` answer as the account reads them; null when it is not a list of fills. */
function accountFillsOf(body: unknown, user: string): readonly AccountFill[] | null {
  const fills = parseDexFills(body);
  if (!fills) return null;
  const liquidated = liquidatedIds(body, user);
  const guard = guardFillIds(body);
  const tags = fillTags(body);
  return perpFills(fills).map((f) => {
    const tag = tags.get(liveFillId(f));
    return { ...f, liquidated: liquidated.has(liveFillId(f)), guard: guard.has(liveFillId(f)), cloid: tag?.cloid ?? null, crossed: tag?.crossed ?? null, twapId: tag?.twapId ?? null };
  });
}

/** The newest fills of every dex, with Hyperliquid's fee and RXN's builder fee on each. */
export async function readFills(user: string, signal?: AbortSignal): Promise<readonly AccountFill[]> {
  const fills = accountFillsOf(await read({ type: 'userFills', user: user.toLowerCase() }, signal), user);
  if (!fills) throw new Error('fills');
  return fills;
}

/** Hyperliquid gives at most this many fills an answer: `userFills` the newest of them, `userFillsByTime` the oldest from the time asked. */
export const FILLS_KEPT = 2_000;

/** A read of Hyperliquid's public API: the page's own (`read`), or a test's. */
export type FillsAsk = (body: unknown, signal?: AbortSignal) => Promise<unknown>;

/** The times of the rows Hyperliquid sent — a spot or an outcome fill the list leaves out among them. */
const rowTimes = (body: unknown): number[] => (Array.isArray(body) ? body : []).map((row) => Number((row as { time?: unknown } | null)?.time)).filter(Number.isFinite);
/** The newest time of any row Hyperliquid sent; null for none. */
const newestRow = (body: unknown): number | null => rowTimes(body).reduce<number | null>((m, t) => (m === null ? t : Math.max(m, t)), null);
/** The oldest; a row without a time — the oldest of all, never a moment past what was sent. */
const oldestRow = (body: unknown): number => (Array.isArray(body) && rowTimes(body).length === body.length ? Math.min(...rowTimes(body)) : -Infinity);

/**
 * The page's fills as read: the list, the newest moment Hyperliquid sent — where the next read goes on — and the read as
 * sent: its rows, every fill from `from` on (null — the account's every fill), and when it began. The day limit counts
 * from it too (`dayFills`). Beside the perpetuals' list, the spot pairs' fills of the same reads (`spot`), kept
 * the same way: the pro desk's day counts them; nothing else of the page reads them.
 */
export type FillsRead = Readonly<{ fills: readonly AccountFill[]; spot: readonly SpotFill[]; newest: number | null; read: Readonly<{ at: number; from: number | null; rows: readonly unknown[] }> }>;

/** The spot fills of the rows read, with those kept: each once, the newest `FILLS_KEPT`; and whether any is new. */
function spotOf(kept: readonly SpotFill[] | null, rows: unknown): Readonly<{ spot: readonly SpotFill[]; spotAdded: boolean }> {
  const before = kept ?? [];
  const known = new Set(before.map(spotFillId));
  const read = parseSpotFills(rows) ?? [];
  return { spot: mergeSpotFills(before, read, FILLS_KEPT), spotAdded: read.some((f) => !known.has(spotFillId(f))) };
}

/** How the page's fills are read: the page's own reader and clock, or a test's. */
export type FillsReader = Readonly<{ signal?: AbortSignal; ask?: (body: unknown, signal?: AbortSignal) => Promise<unknown>; now?: () => number }>;

/**
 * The page's fills read again: only what is new — `userFillsByTime` from the newest row read (`after`, or the
 * newest fill kept), that moment asked again, each fill once (`mergeFills`), the newest `FILLS_KEPT` kept as `userFills`
 * gives them. What a read costs no longer grows with the account's history: 20, and one more for each 20 rows new since.
 * The newest `FILLS_KEPT` whole (`userFills`) only when nothing is kept yet, or when the new rows fill a whole answer —
 * more may be behind it. `added` — fills not kept before: the day limit reads its own again.
 */
export async function readNewFills(user: string, kept: readonly AccountFill[] | null, after: number | null = null, reader: FillsReader = {}, keptSpot: readonly SpotFill[] | null = null): Promise<FillsRead & Readonly<{ added: boolean; spotAdded: boolean }>> {
  const ask = reader.ask ?? read;
  const at = (reader.now ?? Date.now)();
  const known = new Set((kept ?? []).map(liveFillId));
  const added = (fills: readonly AccountFill[]) => fills.some((f) => !known.has(liveFillId(f)));
  const from = (kept ?? []).reduce<number | null>((newest, f) => (newest === null ? f.time : Math.max(newest, f.time)), after);
  if (kept && from !== null) {
    const body = await ask({ type: 'userFillsByTime', user: user.toLowerCase(), startTime: from, aggregateByTime: false }, reader.signal);
    const newer = accountFillsOf(body, user);
    if (!newer || !Array.isArray(body)) throw new Error('fills');
    /* Oldest first as Hyperliquid sends them from a time: the newest first as `userFills` keeps them. Every fill from `from` on. */
    if (body.length < FILLS_KEPT) return { fills: mergeFills(kept, [...newer].reverse(), FILLS_KEPT), ...spotOf(keptSpot, body), newest: Math.max(from, newestRow(body) ?? from), added: added(newer), read: { at, from, rows: body } };
  }
  const body = await ask({ type: 'userFills', user: user.toLowerCase() }, reader.signal);
  const fills = accountFillsOf(body, user);
  if (!fills || !Array.isArray(body)) throw new Error('fills');
  /* Fewer than a whole answer: every fill the account has. A whole one: every fill newer than its oldest moment — of that moment, some may be left out. */
  const oldest = body.length < FILLS_KEPT ? null : oldestRow(body);
  return { fills, ...spotOf(keptSpot, body), newest: newestRow(body), added: added(fills), read: { at, from: oldest === null ? null : oldest + 1, rows: body } };
}

/**
 * A read of the account's fills from a moment on that the page did not make — the day limit's own (`dayFillsRead`)
 * — taken into the page's list as its own read from its newest would be: each fill once (`mergeFills`), the newest
 * `FILLS_KEPT` kept. Only a read that reaches back to the page's newest (`after`, or the newest fill kept): a gap between
 * them would leave fills out — null then, as for rows that are not fills.
 */
export function fillsOfRead(user: string, kept: readonly AccountFill[], after: number | null, read: FillsRead['read'], keptSpot: readonly SpotFill[] | null = null): (FillsRead & Readonly<{ added: boolean; spotAdded: boolean }>) | null {
  const from = kept.reduce<number | null>((newest, f) => (newest === null ? f.time : Math.max(newest, f.time)), after);
  if (from === null || (read.from ?? -Infinity) > from) return null;
  const newer = accountFillsOf(read.rows, user);
  if (!newer) return null;
  const known = new Set(kept.map(liveFillId));
  return { fills: mergeFills(kept, [...newer].reverse(), FILLS_KEPT), ...spotOf(keptSpot, read.rows), newest: Math.max(from, newestRow(read.rows) ?? from), added: newer.some((f) => !known.has(liveFillId(f))), read };
}

let listedDexes: Promise<readonly PerpDex[]> | null = null;

/** The venue's list of dexes, read once a page: an index numbers a HIP-3 market's id, and a new dex only adds to its end. */
function perpDexs(signal?: AbortSignal): Promise<readonly PerpDex[]> {
  listedDexes ??= read({ type: 'perpDexs' }, signal).then((body) => {
    const dexes = parsePerpDexs(body);
    if (!dexes) throw new Error('dexes');
    return dexes;
  });
  return listedDexes.catch((error: unknown) => {
    listedDexes = null;
    throw error;
  });
}

/**
 * The HIP-3 dexes where the account holds money (weight 2 each), where the venue lists few enough dexes to look at each
 * (about a dozen on Hyperliquid); null where it lists more (hundreds on its testnet) — then the page knows the dexes it
 * traded and those its fills name.
 */
export async function readDexesHolding(user: string, signal?: AbortSignal): Promise<readonly string[] | null> {
  const listed = await perpDexs(signal);
  if (listed.length > SWEEP_DEXES) return null;
  const holding = await Promise.all(
    listed
      .filter((dex) => dex.index > 0)
      .map(async (dex) => {
        const account = await readAccountAt(user, dex.name, signal).then((at) => at.account).catch(() => null);
        return account && (account.accountValue > 0 || account.positions.length > 0) ? dex.name : null;
      }),
  );
  return holding.filter((name): name is string => name !== null);
}

/**
 * Markets as an order names them: Hyperliquid's own perps (the id is the market's place in the venue's list) and those of
 * each HIP-3 dex named (`100000 + dex · 10000 + index`, with growth mode from its meta). A HIP-3 dex that does not answer
 * leaves its markets out — an order there is refused as «no market», never sent under another id.
 */
export async function readMarkets(dexes: readonly string[] = [], signal?: AbortSignal): Promise<readonly TradeMarket[]> {
  const main = await read({ type: 'metaAndAssetCtxs' }, signal);
  const markets = parseMarkets(main);
  if (!markets) throw new Error('markets');
  collateral.set('', parseCollateralToken(main) ?? USDC_TOKEN);
  const others = dexes.filter((dex) => dex !== '');
  if (others.length === 0) return markets;
  const listed = await perpDexs(signal);
  const more = await Promise.all(
    others.map(async (name) => {
      const dex = listed.find((d) => d.name === name);
      if (!dex) return [];
      const body = await read(marketsBody(dex), signal).catch(() => null);
      const token = parseCollateralToken(body);
      if (token !== null) collateral.set(dex.name, token);
      return parseDexMarkets(body, dex) ?? [];
    }),
  );
  return [...markets, ...more.flat()];
}

/**
 * What an outcome trade reads of the account (HIP-4): its spot balance by token name and the shares it holds by
 * `#` coin (`tools/outcome.ts` `parseOutcomeHoldings`) — weight 2, read when the Predictions tab is open and after each
 * outcome trade.
 */
export async function readOutcomeHoldings(user: string): Promise<OutcomeHoldings> {
  const holdings = parseOutcomeHoldings(await read({ type: 'spotClearinghouseState', user: user.toLowerCase() }));
  if (!holdings) throw new Error('spot');
  return holdings;
}

/** The account's resting orders on outcome markets (`#…`, HIP-4) — weight 20, read with the holdings while the ticket is open. */
export async function readOutcomeOrders(user: string): Promise<readonly PerpOrder[]> {
  const orders = parseOpenOrders(await read({ type: 'frontendOpenOrders', user: user.toLowerCase() }));
  if (!orders) throw new Error('orders');
  return orders.filter((o) => OUTCOME_FILL.test(o.coin));
}
