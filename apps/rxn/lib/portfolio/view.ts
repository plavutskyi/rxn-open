/**
 * rxn.gg/portfolio: a wallet's whole account as Hyperliquid shows anyone — its value and PnL over time, its
 * balances, positions, orders, trades, funding and money in and out, and the outcome shares it holds — mapped from the
 * venue's public reads (`read.ts`). Read only: nothing here signs, sends or holds a key. An answer without the venue's
 * shape is no answer (null), never zeros.
 *
 * Pure: tested by `portfolio.test.mjs`. Relative imports only.
 */

import { parseAccount, parseOpenOrders, type PerpOrder } from '../../engine/info.ts';
import { parseDexFills } from '../../engine/dexes.ts';
import type { SpotFill } from '../../engine/spot.ts';
import { replayTargets, type ReplayTarget } from '../../engine/replay.ts';
import { REPLAY } from '../replay/flag.ts';
import { parseOutcomeMeta, sideOfCoin } from '../predictions/hip4.ts';
import { fundsModeOf, notRealMoney } from '../predictions/agg-money.ts';

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/* ------------------------------------------------------------ over time -- */

/* The account over time is the engine's (`engine/account-history.ts`): one reading of Hyperliquid's `portfolio`, so the
   value card, the chart and the fee meter say one volume and one PnL of a period. */
export { drawdownOf, everUsed, isPeriod, parseHistory, stepsOf, summaryOf, volumeOf, type History, type Period, type Series, type Summary, type Window } from '../../engine/account-history.ts';
import type { Period } from '../../engine/account-history.ts';

/** The switch over the chart, as HL's portfolio windows name them. */
export const PERIODS: readonly (readonly [period: Period, label: string])[] = [
  ['day', '1D'],
  ['week', '7D'],
  ['month', '30D'],
  ['allTime', 'All'],
];

/* -------------------------------------------------------------- balances -- */

export type SpotRow = Readonly<{ coin: string; total: number; free: number; usd: number | null }>;
/** An outcome share (HIP-4) held in spot: `+N` there, `#N` on its book. */
export type ShareRow = Readonly<{ coin: string; shares: number; cost: number | null; name: string | null; side: string | null }>;

/** Each spot token's price in USDC, from `spotMetaAndAssetCtxs`: the token's canonical pair against USDC (token 0). */
export function spotPrices(body: unknown): ReadonlyMap<string, number> {
  const out = new Map<string, number>([['USDC', 1]]);
  if (!Array.isArray(body)) return out;
  const meta = record(body[0]);
  const ctxs = Array.isArray(body[1]) ? (body[1] as unknown[]) : [];
  const tokens = Array.isArray(meta?.tokens) ? (meta.tokens as unknown[]) : [];
  const names = new Map<number, string>();
  for (const t of tokens) {
    const r = record(t);
    const index = num(r?.index);
    if (index !== null && typeof r?.name === 'string') names.set(index, r.name);
  }
  const universe = Array.isArray(meta?.universe) ? (meta.universe as unknown[]) : [];
  universe.forEach((u, at) => {
    const pair = record(u);
    const legs = Array.isArray(pair?.tokens) ? (pair.tokens as unknown[]).map(num) : [];
    if (legs.length !== 2 || legs[1] !== 0 || legs[0] === null) return;
    const name = names.get(legs[0]);
    const px = num(record(ctxs[at])?.markPx);
    if (name && px !== null && px > 0 && !out.has(name)) out.set(name, px);
  });
  return out;
}

/** `spotClearinghouseState`: the tokens (largest in dollars first) and, apart, the outcome shares; null when not the venue's shape. */
export function parseSpotBalances(body: unknown, prices: ReadonlyMap<string, number>): Readonly<{ tokens: readonly SpotRow[]; shares: readonly ShareRow[] }> | null {
  const balances = record(body)?.balances;
  if (!Array.isArray(balances)) return null;
  const tokens: SpotRow[] = [];
  const shares: ShareRow[] = [];
  for (const raw of balances) {
    const b = record(raw);
    const total = num(b?.total);
    const hold = num(b?.hold);
    if (!b || typeof b.coin !== 'string' || total === null || hold === null) return null;
    if (total === 0) continue;
    const share = /^\+(\d{1,15})$/.exec(b.coin);
    if (share) {
      const cost = num(b.entryNtl);
      shares.push({ coin: `#${share[1]}`, shares: total, cost: cost !== null && cost > 0 ? cost : null, name: null, side: null });
      continue;
    }
    const px = prices.get(b.coin);
    tokens.push({ coin: b.coin, total, free: Math.max(0, total - hold), usd: px === undefined ? null : total * px });
  }
  tokens.sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1) || a.coin.localeCompare(b.coin));
  return { tokens, shares };
}

/** The outcome shares named from `outcomeMeta`: the outcome's name and the side held. */
export function nameShares(shares: readonly ShareRow[], metaBody: unknown): readonly ShareRow[] {
  const meta = parseOutcomeMeta(metaBody);
  if (!meta) return shares;
  return shares.map((s) => {
    const at = sideOfCoin(s.coin);
    const outcome = at ? meta.outcomes.find((o) => o.outcome === at.outcome) : undefined;
    return outcome && at ? { ...s, name: outcome.name, side: outcome.sides[at.side]?.name ?? null } : s;
  });
}

/* ------------------------------------------------------------- positions -- */

export type DexRow = Readonly<{ dex: string; value: number; free: number; margin: number }>;

export type PositionRow = Readonly<{
  coin: string;
  side: 'long' | 'short';
  size: number;
  value: number | null;
  entry: number | null;
  mark: number | null;
  pnl: number | null;
  roe: number | null;
  liquidation: number | null;
  margin: number | null;
  leverage: Readonly<{ n: number; isolated: boolean }> | null;
  /** Funding since it opened, as the account sees it: above zero — received. */
  funding: number | null;
}>;

/** `clearinghouseState` of each dex read (`''` — Hyperliquid's own): its margin and its positions. Unreadable dexes are left out. */
export function parsePerps(bodies: readonly (readonly [dex: string, body: unknown])[]): Readonly<{ dexes: readonly DexRow[]; positions: readonly PositionRow[] }> {
  const dexes: DexRow[] = [];
  const positions: PositionRow[] = [];
  for (const [dex, body] of bodies) {
    const account = parseAccount(body);
    if (!account) continue;
    const margin = account.positions.reduce((s, p) => s + (p.margin ?? 0), 0);
    if (dex === '' || account.accountValue !== 0 || account.positions.length) dexes.push({ dex, value: account.accountValue, free: account.withdrawable, margin });
    for (const p of account.positions) {
      const size = Math.abs(p.size);
      positions.push({
        coin: p.coin,
        side: p.size > 0 ? 'long' : 'short',
        size,
        value: p.value,
        entry: p.entry,
        mark: p.value !== null && size > 0 ? p.value / size : null,
        pnl: p.pnl,
        roe: p.roe,
        liquidation: p.liquidation,
        margin: p.margin,
        leverage: p.leverage ? { n: p.leverage.value, isolated: p.leverage.type === 'isolated' } : null,
        funding: p.fundingPaid === null ? null : -p.fundingPaid,
      });
    }
  }
  positions.sort((a, b) => Math.abs(b.value ?? 0) - Math.abs(a.value ?? 0));
  return { dexes, positions };
}

/* ---------------------------------------------------------------- orders -- */

/** `cloid` — the id RXN gave the order; what its receipt knows it by. */
export type OrderRow = Readonly<{ oid: number; coin: string; side: 'buy' | 'sell'; type: PerpOrder['type']; price: number | null; trigger: number | null; size: number; filled: number; reduceOnly: boolean; time: number; cloid: string | null }>;


/** `frontendOpenOrders` of each dex, newest first, outcome orders (`#…`) apart from the perps'. */
export function parseOrders(bodies: readonly unknown[]): readonly OrderRow[] {
  const seen = new Set<number>();
  const out: OrderRow[] = [];
  for (const body of bodies) {
    for (const o of parseOpenOrders(body) ?? []) {
      if (seen.has(o.oid)) continue;
      seen.add(o.oid);
      const market = o.type === 'stopMarket' || o.type === 'takeProfitMarket' || o.type === 'market';
      out.push({ oid: o.oid, coin: o.coin, side: o.side, type: o.type, price: market ? null : o.limitPrice, trigger: o.triggerPrice, size: o.size, filled: Math.max(0, o.originalSize - o.size), reduceOnly: o.reduceOnly, time: o.time, cloid: o.cloid });
    }
  }
  return out.sort((a, b) => b.time - a.time);
}

/* ---------------------------------------------------------------- trades -- */

/**
 * A fill as the Trades tab lists it. `replay` — this fill closed a trade whose opening fill is among those read: a replay
 * of it can be made (`engine/replay.ts` `replayTargets`).
 */
export type TradeRow = Readonly<{ id: string; time: number; coin: string; direction: string; side: 'buy' | 'sell'; price: number; size: number; value: number; fee: number; pnl: number; replay?: ReplayTarget }>;

/**
 * `userFills`: the newest fills of every dex — Hyperliquid's fee and RXN's together, as the person paid them. `replay` —
 * the build has trade replays on (`lib/replay/flag.ts`): only then are the fills followed into trades.
 */
export function parseTrades(body: unknown, replay: boolean = REPLAY): readonly TradeRow[] | null {
  const fills = parseDexFills(body);
  if (!fills) return null;
  const replays = replay ? replayTargets(body) : new Map<string, ReplayTarget>();
  return fills
    .map((f) => {
      const id = `${f.orderId}:${f.tradeId}:${f.time}`;
      const replay = replays.get(id);
      return { id, time: f.time, coin: f.coin, direction: f.direction || (f.side === 'buy' ? 'Buy' : 'Sell'), side: f.side, price: f.price, size: f.size, value: f.price * f.size, fee: f.fee + f.builderFee, pnl: f.closedPnl, ...(replay ? { replay } : {}) };
    })
    .sort((a, b) => b.time - a.time);
}

/**
 * Spot trades for the same record: each spot fill on a pair the list names, Hyperliquid's fee and RXN's in
 * dollars together (a buy's fee is taken in the coins it receives — `engine/spot-order.ts` counts it at the fill's price),
 * no closed result: a spot trade holds a token, it closes no position. The market reads as the pair («UBTC/USDC»).
 */
export function spotTradeRows(fills: readonly SpotFill[]): readonly TradeRow[] {
  return fills.map((f) => ({ id: `${f.orderId}:${f.tradeId}:${f.time}`, time: f.time, coin: f.pair, direction: f.side === 'buy' ? 'Buy' : 'Sell', side: f.side, price: f.price, size: f.size, value: f.value, fee: (f.feeUsd ?? 0) + (f.builderFeeUsd ?? 0), pnl: 0 }));
}

/** The record with spot's trades in it: newest first, each fill once. */
export function withSpotTrades(perps: readonly TradeRow[], spot: readonly TradeRow[]): readonly TradeRow[] {
  const seen = new Set(perps.map((r) => r.id));
  return [...perps, ...spot.filter((r) => !seen.has(r.id))].sort((a, b) => b.time - a.time);
}

/* --------------------------------------------------------------- funding -- */

export type FundingRow = Readonly<{ id: string; time: number; coin: string; usd: number; size: number; rate: number }>;

/** `userFunding` pages: each hourly payment, newest first; above zero — received. */
export function parseFunding(pages: readonly unknown[]): readonly FundingRow[] | null {
  const out = new Map<string, FundingRow>();
  for (const body of pages) {
    if (!Array.isArray(body)) return null;
    for (const raw of body) {
      const e = record(raw);
      const d = record(e?.delta);
      const time = num(e?.time);
      const usd = num(d?.usdc);
      if (!e || !d || d.type !== 'funding' || typeof d.coin !== 'string' || time === null || usd === null) continue;
      const id = `${time}:${d.coin}`;
      out.set(id, { id, time, coin: d.coin, usd, size: num(d.szi) ?? 0, rate: num(d.fundingRate) ?? 0 });
    }
  }
  return [...out.values()].sort((a, b) => b.time - a.time);
}

export const fundingTotal = (rows: readonly FundingRow[]): number => rows.reduce((s, r) => s + r.usd, 0);

/* ------------------------------------------------------ money in and out -- */

export type MoveKind = 'in' | 'out' | 'inside';
/** What a move was: a key of the page's words (`portfolio.moves`). */
export type MoveWord = 'deposit' | 'withdrawal' | 'received' | 'sent' | 'toPerps' | 'toSpot' | 'intoVault' | 'fromVault' | 'liquidation' | 'rewards';
export type MoveRow = Readonly<{ id: string; time: number; kind: MoveKind; word: MoveWord; usd: number | null; amount: string | null }>;

/**
 * `userNonFundingLedgerUpdates` pages: deposits, withdrawals, transfers and the rest, newest first. Money that only moves
 * inside the account (perps ⇄ spot) is `inside`: it is shown, never counted as in or out.
 */
export function parseMoves(pages: readonly unknown[], me: string): readonly MoveRow[] | null {
  const self = me.toLowerCase();
  const out = new Map<string, MoveRow>();
  for (const body of pages) {
    if (!Array.isArray(body)) return null;
    for (const raw of body) {
      const e = record(raw);
      const d = record(e?.delta);
      const time = num(e?.time);
      if (!e || !d || typeof d.type !== 'string' || time === null) continue;
      const hash = typeof e.hash === 'string' ? e.hash : '';
      const usdc = num(d.usdc);
      const fee = num(d.fee) ?? 0;
      const to = typeof d.destination === 'string' ? d.destination.toLowerCase() : null;
      const token = typeof d.token === 'string' ? d.token : null;
      const amount = num(d.amount);
      let row: Omit<MoveRow, 'id' | 'time'> | null = null;
      switch (d.type) {
        case 'deposit':
          row = { kind: 'in', word: 'deposit', usd: usdc, amount: null };
          break;
        case 'withdraw':
          row = { kind: 'out', word: 'withdrawal', usd: usdc === null ? null : -(usdc + fee), amount: null };
          break;
        case 'internalTransfer':
        case 'send':
        case 'subAccountTransfer': {
          const incoming = to === self || d.toPerp === true;
          const usd = usdc ?? num(d.usdcValue);
          row = { kind: incoming ? 'in' : 'out', word: incoming ? 'received' : 'sent', usd: usd === null ? null : incoming ? usd : -usd, amount: token && token !== 'USDC' && amount !== null ? `${amount} ${token}` : null };
          break;
        }
        case 'spotTransfer': {
          const incoming = to === self;
          const usd = num(d.usdcValue);
          row = { kind: incoming ? 'in' : 'out', word: incoming ? 'received' : 'sent', usd: usd === null ? null : incoming ? usd : -usd, amount: token && amount !== null ? `${amount} ${token}` : null };
          break;
        }
        case 'accountClassTransfer':
          row = { kind: 'inside', word: d.toPerp === true ? 'toPerps' : 'toSpot', usd: usdc, amount: null };
          break;
        case 'vaultDeposit':
          row = { kind: 'inside', word: 'intoVault', usd: usdc === null ? null : -usdc, amount: null };
          break;
        case 'vaultWithdraw':
        case 'vaultDistribution':
          row = { kind: 'inside', word: 'fromVault', usd: num(d.netWithdrawnUsd) ?? usdc, amount: null };
          break;
        case 'liquidation':
          row = { kind: 'inside', word: 'liquidation', usd: null, amount: null };
          break;
        case 'rewardsClaim':
          row = { kind: 'in', word: 'rewards', usd: num(d.amount), amount: null };
          break;
        default:
          continue;
      }
      const id = `${hash}:${time}:${d.type}`;
      out.set(id, { id, time, ...row });
    }
  }
  return [...out.values()].sort((a, b) => b.time - a.time);
}

/* ------------------------------------------------------------- AGG money -- */

/** The one host the page takes AGG's pictures from (`lib/csp.ts` `AGG_IMAGES`). */
const AGG_IMAGES = 'https://assets.agg.market';

export type BetRow = Readonly<{ id: string; question: string; outcome: string; shares: number; value: number; pnl: number; pnlPct: number | null; image: string | null }>;

/** The person's AGG money: cash, each active outcome held, and whether it is made-up money (AGG's «Paper trading»). */
export type AggMoney = Readonly<{ cash: number; positions: readonly BetRow[]; paper: boolean }>;

/**
 * The person's AGG account as `/api/predictions/agg/account` answers it (signed in on Predictions): its cash and each
 * active outcome held, and `paper` — read in made-up money, or in money not known to be real (`balanceMode`, else AGG's
 * mode): such figures are marked and never counted as dollars. The cash is the route's balance (`funding.ts`
 * `mapLiveBalance`): all of it, what open orders hold included (`cashUsd`), else what is free (`availableUsd`). Null when
 * signed out or not that shape.
 */
export function parseAgg(body: unknown): AggMoney | null {
  const b = record(body);
  const balance = record(b?.balance);
  if (!b || !balance) return null;
  const cash = num(balance.cashUsd) ?? num(balance.availableUsd);
  const rows: BetRow[] = [];
  for (const raw of Array.isArray(b.positions) ? (b.positions as unknown[]) : []) {
    const p = record(raw);
    if (!p || typeof p.question !== 'string') continue;
    for (const rawOutcome of Array.isArray(p.outcomes) ? (p.outcomes as unknown[]) : []) {
      const o = record(rawOutcome);
      const shares = num(o?.totalSize);
      const value = num(o?.totalValue);
      if (!o || shares === null || shares <= 0 || value === null) continue;
      const pct = num(o.unrealizedPnlPercent);
      rows.push({ id: `${String(p.venueEventId ?? p.question)}:${String(o.label)}`, question: p.question, outcome: typeof o.label === 'string' ? o.label : '', shares, value, pnl: num(o.unrealizedPnl) ?? 0, pnlPct: pct === null ? null : pct / 100, image: typeof p.image === 'string' && p.image.startsWith(`${AGG_IMAGES}/`) ? p.image : null });
    }
  }
  return { cash: cash ?? 0, positions: rows.sort((a, b) => b.value - a.value), paper: notRealMoney(fundsModeOf(b)) };
}

/* ----------------------------------------------------------------- words -- */

const MINUS = '−';

/** «$1,234.56», «−$12.30», «$0.00»; above a million «$1.23M». */
export function usdWord(n: number | null, options: Readonly<{ sign?: boolean; compact?: boolean }> = {}): string {
  if (n === null || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const sign = n < 0 && abs >= 0.005 ? MINUS : options.sign && abs >= 0.005 ? '+' : '';
  if (options.compact && abs >= 1e6) {
    const [d, u] = abs >= 1e9 ? [1e9, 'B'] : [1e6, 'M'];
    return `${sign}$${(abs / d).toFixed(2)}${u}`;
  }
  return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** «+2.41%» of 0.0241. */
export const pctWord = (fraction: number | null): string => (fraction === null || !Number.isFinite(fraction) ? '—' : `${fraction < 0 ? MINUS : fraction > 0 ? '+' : ''}${Math.abs(fraction * 100).toFixed(2)}%`);

/** A price at five significant figures, never fewer than two decimals under a thousand. */
export function priceWord(px: number | null): string {
  if (px === null || !Number.isFinite(px)) return '—';
  const abs = Math.abs(px);
  const decimals = abs >= 1000 ? Math.max(0, 5 - Math.floor(Math.log10(abs)) - 1) : abs >= 1 ? Math.max(2, 5 - Math.floor(Math.log10(abs)) - 1) : Math.min(8, 4 - Math.floor(Math.log10(abs || 1)));
  return px.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** A size in coins: up to six decimals, no trailing zeros. */
export const sizeWord = (n: number): string => n.toLocaleString('en-US', { maximumFractionDigits: n >= 1000 ? 2 : 6 });

/** A market as a person reads it: the dex's prefix off («xyz:TSLA» → «TSLA»), a spot pair as it is. */
export const coinWord = (coin: string): string => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** «Nov 3, 14:05» in the reader's own time zone (the browser's), the year when it is not this one. */
export function timeWord(ms: number, now: number = Date.now()): string {
  const d = new Date(ms);
  const year = d.getFullYear() !== new Date(now).getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${year}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
