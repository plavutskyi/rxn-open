/**
 * What RXN Assistant reads of Hyperliquid, on the server and only the public info API:
 * every market of every dex, one market's book and hourly candles, the funding of the hour, and a person's account by its
 * public address — the same parsers and arithmetic the terminal and RXN's MCP use (`engine/dexes.ts`,
 * `engine/info.ts`, `lib/trading/unified.ts`, `lib/trading/tools/*`). Nothing signs; no key is read.
 *
 * The account is read here by the address the session signed for — never one the browser or the model names — so what a
 * ticket is sized from does not depend on the client.
 *
 * A testnet build reads Hyperliquid's own perps only (hundreds of test dexes would spend the minute's weight).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { dexBody, parseCollateralToken, parseDexMarkets, parsePerpDexs, type DexMarket, type PerpDex } from '../../engine/dexes.ts';
import { parseAccount, parseAccountMode, parseCandles, parseOpenOrders, parseTakerRate, parseMakerRate, type PerpAccount, type PerpCandle, type PerpOrder } from '../../engine/info.ts';
import { parseBook } from '../../engine/book.ts';
import { classOf, parseNotes, preIpoOf, symbolClasses, type MarketClass, type Notes } from '../market/classes.ts';
import { guardViews, isGuardCloid } from '../trading/tools/guard.ts';
import { waitingLegsOf } from '../trading/tools/exits.ts';
import { parseTwaps } from '../trading/tools/tools.ts';
import { operationOf } from '../../engine/intent.ts';
import { mergeAccounts, parseSpot, unifiedDex, type DexAccount } from '../trading/unified.ts';

export type Info = (body: unknown) => Promise<unknown>;

/** An info reader of one network, with a timeout; a busy venue is a throw. */
export function infoOf(url: string, fetchImpl: typeof fetch = fetch, timeoutMs = 6_000): Info {
  return async (body) => {
    const res = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
    return res.json();
  };
}

export type Markets = Readonly<{ markets: readonly DexMarket[]; dexes: readonly PerpDex[]; collateral: ReadonlyMap<string, number>; notes: Notes; at: number }>;

/** A market's class, as the terminal files it (`lib/market/classes.ts`). */
export function classOfMarket(data: Markets, coin: string): MarketClass | null {
  return classOf(coin, data.notes, symbolClasses(data.notes));
}

/**
 * Whether the venue files a market as a pre-IPO contract — its price the venue's own, in a unit of its own — whatever
 * class it stands in (`io:ANTH` among the stocks once Anthropic lists).
 */
export function preIpoOfMarket(data: Markets, coin: string): boolean {
  return preIpoOf(coin, data.notes, symbolClasses(data.notes));
}

/** The class a market's calendar is read by: a pre-IPO contract keeps no exchange's hours and reports no earnings, whatever line it stands in. */
export const calendarClassOf = (data: Markets, coin: string): MarketClass | null => (preIpoOfMarket(data, coin) ? 'preipo' : classOfMarket(data, coin));

const KEEP_MS = 30_000;
/** A coin as Hyperliquid writes one: «BTC», «kPEPE», «xyz:TSLA» — letters and digits, a dex before a colon. */
export const COIN = /^(?:[a-z0-9]{1,16}:)?[A-Za-z0-9]{1,16}$/;
let kept: { key: Info; at: number; value: Promise<Markets> } | null = null;

/** Every market of every dex the network reads, shared for half a minute by everyone who asks meanwhile. */
export function readMarkets(info: Info, allDexes: boolean, now = Date.now()): Promise<Markets> {
  if (kept && kept.key === info && now - kept.at < KEEP_MS) return kept.value;
  const value = (async () => {
    const [dexBodyRead, notesBody] = await Promise.all([info({ type: 'perpDexs' }), info({ type: 'perpConciseAnnotations' }).catch(() => null)]);
    const dexes = parsePerpDexs(dexBodyRead);
    if (!dexes) throw new Error("Hyperliquid's list of dexes is not a list");
    const wanted = allDexes ? dexes : dexes.filter((d) => d.index === 0);
    const reads = await Promise.all(
      wanted.map(async (dex) => {
        try {
          const body = await info(dexBody({ type: 'metaAndAssetCtxs' }, dex.name));
          return { dex, markets: parseDexMarkets(body, dex) ?? [], token: parseCollateralToken(body) };
        } catch {
          return { dex, markets: [] as readonly DexMarket[], token: null };
        }
      }),
    );
    if (!reads[0]?.markets.length) throw new Error('Hyperliquid did not answer with its markets');
    const collateral = new Map<string, number>();
    for (const r of reads) collateral.set(r.dex.name, r.token ?? 0);
    /* A market's name is a deployer's words: only names shaped like a ticker reach the model — never a sentence. */
    return { markets: reads.flatMap((r) => r.markets).filter((m) => COIN.test(m.coin)), dexes: wanted, collateral, notes: parseNotes(notesBody) ?? {}, at: now };
  })();
  kept = { key: info, at: now, value };
  value.catch(() => {
    if (kept?.value === value) kept = null;
  });
  return value;
}

/** A market by the name a person or the model writes: «ETH», «eth», «xyz:TSLA», «TSLA» (the one HIP-3 market of it, if only one). */
export function findMarket(markets: readonly DexMarket[], name: string): DexMarket | null {
  const raw = name.trim();
  if (!raw) return null;
  const exact = markets.find((m) => m.coin === raw) ?? markets.find((m) => m.coin.toLowerCase() === raw.toLowerCase());
  if (exact) return exact;
  const bare = markets.filter((m) => m.symbol.toLowerCase() === raw.toLowerCase());
  return bare.length === 1 ? bare[0]! : (bare.find((m) => m.dex === '') ?? null);
}

export type MarketDetail = Readonly<{
  market: DexMarket;
  bids: readonly Readonly<{ price: number; size: number }>[];
  asks: readonly Readonly<{ price: number; size: number }>[];
  candles: readonly PerpCandle[];
}>;

/** One market's book (20 levels a side) and the last day of hourly candles. */
export async function readDetail(info: Info, market: DexMarket, now = Date.now()): Promise<MarketDetail> {
  const [bookBody, candleBody] = await Promise.all([
    info({ type: 'l2Book', coin: market.coin }).catch(() => null),
    info({ type: 'candleSnapshot', req: { coin: market.coin, interval: '1h', startTime: now - 25 * 3_600_000, endTime: now } }).catch(() => null),
  ]);
  const book = parseBook(bookBody);
  return { market, bids: book?.bids ?? [], asks: book?.asks ?? [], candles: parseCandles(candleBody) ?? [] };
}

export type AccountRead = Readonly<{
  address: string;
  merged: PerpAccount;
  orders: readonly PerpOrder[];
  takerRate: number | null;
  makerRate: number | null;
  /** Dexes whose account did not answer: their positions are not shown as closed. */
  unanswered: readonly string[];
  /** Each dex's own account — a HIP-3 dex keeps its own margin, as the terminal's ticket reads it. */
  accounts: Readonly<Record<string, DexAccount>>;
  /** Dexes whose open orders did not answer: their stops are unknown, never «none». */
  ordersUnread: readonly string[];
  /** Bracket legs still waiting for their order, as the venue names them (a parent's `children`): no protection yet. */
  waitingLegs: ReadonlySet<number>;
  /** Hyperliquid TWAPs still running (they show in no open-orders list and carry no stop); null: not read — unknown. */
  twaps: readonly Readonly<{ coin: string; side: 'long' | 'short'; left: number; minutes: number; reduceOnly: boolean }>[] | null;
}>;

/** A person's account on every dex, by the address the session holds — as RXN's MCP reads it (`apps/rxn-mcp/src/account.ts`). */
export async function readAccount(info: Info, data: Markets, address: string): Promise<AccountRead> {
  const user = address.toLowerCase();
  const mode = parseAccountMode(await info({ type: 'userAbstraction', user }));
  if (!mode) throw new Error('Hyperliquid did not say where this account keeps its margin');
  const dexes = data.dexes.map((d) => d.name);
  const [states, spotBody, fees] = await Promise.all([
    Promise.all(dexes.map(async (dex) => ({ dex, account: parseAccount(await info(dexBody({ type: 'clearinghouseState', user }, dex)).catch(() => null)) }))),
    mode === 'unified' ? info({ type: 'spotClearinghouseState', user }) : Promise.resolve(null),
    info({ type: 'userFees', user }).catch(() => null),
  ]);
  const spot = mode === 'unified' ? parseSpot(spotBody) : null;
  if (!states[0]?.account) throw new Error('Hyperliquid did not answer with this account');
  const accounts: Record<string, DexAccount> = {};
  const unanswered: string[] = [];
  for (const { dex, account } of states) {
    if (!account) {
      unanswered.push(dex || 'hyperliquid');
      continue;
    }
    const token = data.collateral.get(dex) ?? 0;
    accounts[dex] = spot ? unifiedDex(account, spot, token) : account;
  }
  const merged = mergeAccounts(accounts)!;
  /* Orders on every dex that answered — a resting order where nothing is held yet is still the person's exposure. */
  const busy = Object.keys(accounts);
  const [bodies, twapBody] = await Promise.all([Promise.all(busy.map((dex) => info(dexBody({ type: 'frontendOpenOrders', user }, dex)).catch(() => null))), info({ type: 'twapHistory', user }).catch(() => null)]);
  const twapList = parseTwaps(twapBody);
  const twaps = twapList === null ? null : twapList.filter((t) => t.running).map((t) => ({ coin: t.coin, side: t.side, left: Math.max(0, t.size - t.executed), minutes: t.minutes, reduceOnly: t.reduceOnly }));
  const lists = bodies.map((body) => (body === null ? null : parseOpenOrders(body)));
  const ordersUnread = busy.filter((_, i) => !lists[i]).map((dex) => dex || 'hyperliquid');
  const waitingLegs = new Set<number>();
  for (const body of bodies) for (const oid of waitingLegsOf(body) ?? []) waitingLegs.add(oid);
  return { address: user, merged, orders: lists.flatMap((l) => l ?? []), takerRate: parseTakerRate(fees), makerRate: parseMakerRate(fees), unanswered, accounts, ordersUnread, waitingLegs, twaps };
}

/**
 * A position's own stops — never Guard's — each with the coins it closes (null: the whole position): every stop trigger
 * on the closing side, reduce-only or not (Hyperliquid's plain Stop Market is not).
 */
export function stopsOf(orders: readonly PerpOrder[], coin: string, size: number, legs: ReadonlySet<number> = new Set()): readonly Readonly<{ price: number | null; size: number | null; trailing: boolean; reduceOnly: boolean }>[] {
  const closing = size > 0 ? 'sell' : 'buy';
  /* A bracket's leg still waiting for its order protects nothing held now: named by the venue, or under the same operation
     id as an entry still open (as the terminal reads them, `lib/trading/tools/exits.ts`). */
  const waiting = (o: PerpOrder) => legs.has(o.oid) || (o.cloid !== null && orders.some((p) => !p.reduceOnly && p.coin === o.coin && p.cloid !== null && p.oid !== o.oid && operationOf(p.cloid) === operationOf(o.cloid!)));
  /* A trailing stop is a stop too: at its current trigger, or — not yet armed — covering its coins at a price that moves. */
  return orders
    .filter((o) => o.coin === coin && o.side === closing && !isGuardCloid(o.cloid) && !waiting(o) && (((o.type === 'stopMarket' || o.type === 'stopLimit') && o.triggerPrice !== null) || o.type === 'trailing'))
    .map((o) => ({ price: o.triggerPrice, size: o.positionTpsl || !(o.size > 0) ? null : o.size, trailing: o.type === 'trailing', reduceOnly: o.reduceOnly || o.positionTpsl }));
}

/** The account as the model reads it: money, positions with their risk and protection, open orders — numbers cut short. */
export function accountForModel(read: AccountRead, data: Markets) {
  const marketOf = (coin: string) => data.markets.find((m) => m.coin === coin) ?? null;
  const guards = guardViews(read.merged, read.orders, marketOf);
  /* A dex whose orders were not read: its stops and Guard are unknown — never «none» or «off». */
  const unreadOrders = (coin: string) => read.ordersUnread.includes(marketOf(coin)?.dex || 'hyperliquid');
  return {
    accountValueUsd: cents(read.merged.accountValue),
    freeUsd: cents(read.merged.withdrawable),
    positions: read.merged.positions.filter((x) => x.size !== 0).map((x) => {
      const mark = marketOf(x.coin)?.mark ?? (x.value !== null && x.size ? Math.abs(x.value / x.size) : null);
      const p = { coin: x.coin, side: x.size > 0 ? 'long' : 'short', size: Math.abs(x.size), entry: x.entry, mark, value: x.value, pnl: x.pnl, liquidation: x.liquidation, liquidationDistance: x.liquidation !== null && mark ? Math.abs(mark - x.liquidation) / mark : null, margin: x.margin, leverage: x.leverage?.value ?? null };
      const stops = stopsOf(read.orders, p.coin, x.size, read.waitingLegs);
      const guard = guards.find((g) => g.coin === p.coin) ?? null;
      return {
        market: p.coin,
        side: p.side,
        size: p.size,
        entry: p.entry,
        mark: p.mark,
        valueUsd: cents(p.value === null ? null : Math.abs(p.value)),
        pnlUsd: cents(p.pnl),
        liquidation: p.liquidation,
        liquidationDistancePct: p.liquidationDistance === null ? null : round(p.liquidationDistance * 100, 2),
        marginUsd: cents(p.margin),
        leverage: p.leverage,
        /* Every stop with the coins it closes; how much of the position they protect is check_position's to say. */
        stops: unreadOrders(p.coin) ? 'not read — say the stops are unknown, never that there are none' : stops.map((s) => ({ price: s.price, trailing: s.trailing, closes: s.size ?? 'the whole position', ...(s.reduceOnly === false ? { reduceOnly: false, note: 'not reduce-only: it stays if the position is closed first and would then open the other way, with no stop' } : {}) })),
        guardOn: unreadOrders(p.coin) ? null : (guard?.on ?? false),
      };
    }),
    ...(read.orders.length > 20 ? { openOrdersNote: `Only the first 20 of ${read.orders.length} open orders are listed: say the list is cut.` } : {}),
    openOrders: read.orders.slice(0, 20).map((o) => ({ market: o.coin, side: o.side, type: o.type, price: o.limitPrice, trigger: o.triggerPrice, size: o.size, reduceOnly: o.reduceOnly, guard: isGuardCloid(o.cloid) })),
    /* Venues whose account did not answer: their positions are not in the list above — unknown, not absent. */
    /* TWAPs still running: they add to (or close) positions slice by slice, with no stop of their own. */
    runningTwaps: read.twaps === null ? 'not read — say running TWAPs are unknown, never that there are none' : read.twaps.map((t) => ({ market: t.coin, side: t.side, sizeLeft: t.left, minutes: t.minutes, reduceOnly: t.reduceOnly, note: t.reduceOnly ? 'closes slice by slice' : 'adds slice by slice, with no stop of its own' })),
    notRead: read.unanswered,
    ...(read.unanswered.length ? { notReadNote: `The account on ${read.unanswered.join(', ')} could not be read: its positions, margin and orders are unknown — say so; never say there are none.` } : {}),
    ...(read.ordersUnread.length ? { ordersNotReadNote: `Orders on ${read.ordersUnread.join(', ')} could not be read: stops and Guard there are unknown — say so; never say a position there has no stop.` } : {}),
    ordersNotRead: read.ordersUnread,
  };
}

/** Whether the account may take a trial: $10 or more on Hyperliquid, and its first ledger entry 30 days old or more. */
export async function trialEligible(info: Info, data: Markets, address: string, now = Date.now()): Promise<Readonly<{ ok: boolean; why: 'balance' | 'age' | null }>> {
  const read = await readAccount(info, data, address);
  if (!(read.merged.accountValue >= 10)) return { ok: false, why: 'balance' };
  const ledger = await info({ type: 'userNonFundingLedgerUpdates', user: address.toLowerCase(), startTime: 0, endTime: now - 30 * 86_400_000 }).catch(() => null);
  const old = Array.isArray(ledger) && ledger.some((row) => typeof (row as { time?: unknown })?.time === 'number');
  return old ? { ok: true, why: null } : { ok: false, why: 'age' };
}

export function round(value: number | null | undefined, digits = 4): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value === 0) return 0;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const places = Math.max(0, Math.min(10, digits - 1 - magnitude));
  return Number(value.toFixed(places));
}

export const cents = (value: number | null | undefined): number | null => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) / 100 : null);
