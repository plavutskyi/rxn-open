/**
 * The forecasters' league's tables, drawn from the store by one caller at a time and kept so a busy page does
 * not draw them on every view: the free league (named chances, by the beat of the market, the raw Brier score beside
 * it), the money league (real HIP-4 buys by their mean edge a market; a status, never money — only wallets whose fills
 * show HIP-4 trades) and the crowd against the market on the markets settled last, each with how many forecast.
 * Wallets are shown shortened.
 *
 * **What a drawing reads**: the markets settled within the league's window (`settled`), each market's forecasts at once
 * (`f:<market>`), their results, and the members' edges in chunks of a hundred — so its reads grow with the markets the
 * venue settled, never with the number of forecasters. A forecast still waiting changes no place: only settled markets
 * are read.
 *
 * The tables are drawn again once `BOARD_MS` old, by the one caller that takes the turn; the others meanwhile show the
 * last ones. With none kept at all (the first view, or a day without one), only the caller that takes the turn draws
 * them: the rest see none for that moment rather than all drawing at once.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { crowdOf, crowdSumOf, edgeScoreOf, LEAGUE_WINDOW_MS, rankEdgeOf, rankOf, scoreOf, statusOf, type Crowd, type Forecast, type Status } from '../../../engine/brier.ts';
import type { LeagueStore, MarketInfo } from './store.ts';

export const BOARD_MS = 5 * 60_000;
export const BOARD_ROWS = 20;
/** The crowd's cards: the markets settled last, this many. */
export const CROWD_CARDS = 3;
/** How many settled markets are looked through for them. */
const CROWD_LOOK = 12;
/** Markets read at once. */
const CHUNK = 20;

export const shortOf = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

export type FreeRow = Readonly<{ wallet: string; beat: number; brier: number; marketBrier: number | null; n: number }>;
export type MoneyRow = Readonly<{ wallet: string; edge: number; n: number; status: Status | null }>;
export type CrowdCard = Crowd & Readonly<{ title: string; sides: readonly [string, string] }>;

export type LeagueBoard = Readonly<{
  at: number;
  free: readonly FreeRow[];
  /** Every qualified free forecaster, in order — for a reader's own place. */
  freeOrder: readonly string[];
  /** Wallets that forecast within the window. */
  freePlayers: number;
  money: readonly MoneyRow[];
  moneyOrder: readonly string[];
  /** Members whose fills show HIP-4 trades. */
  moneyMembers: number;
  crowd: readonly CrowdCard[];
  /** Over the settled markets with enough forecasts: how often the crowd came closer than the market; null under five. */
  crowdSum: Readonly<{ markets: number; crowd: number; market: number }> | null;
  /** Markets forecast and still waiting for the venue's settlement. */
  pending: number;
}>;

async function inChunks<T, U>(list: readonly T[], each: (x: T) => Promise<U>): Promise<U[]> {
  const out: U[] = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(...(await Promise.all(list.slice(i, i + CHUNK).map(each))));
  return out;
}

/** The tables as they stand now, from the store. */
export async function drawBoard(store: LeagueStore, now: number): Promise<LeagueBoard> {
  const [freePlayers, members, open, settled] = await Promise.all([store.playerCount(now), store.members(), store.open(), store.settledSince(now - LEAGUE_WINDOW_MS)]);
  const results = await store.results(settled);
  // Each settled market's forecasts, by market and by wallet: a wallet forecasts a market once.
  const onMarket = new Map<number, Forecast[]>();
  const byWallet = new Map<string, Forecast[]>();
  for (const [market, list] of await inChunks(settled, async (m) => [m, await store.forecastsOn(m)] as const)) {
    onMarket.set(market, list.map(([, f]) => f));
    for (const [wallet, f] of list) byWallet.set(wallet, [...(byWallet.get(wallet) ?? []), f]);
  }
  const freeRanked = rankOf([...byWallet].map(([id, list]) => ({ id, score: scoreOf(list, results, now) })));

  const positions = await store.positionsOf(members);
  const traded = members.flatMap((w) => {
    const p = positions.get(w);
    return p && p.hip4 > 0 ? [[w, p] as const] : [];
  });
  const moneyRanked = rankEdgeOf(traded.map(([id, p]) => ({ id, score: edgeScoreOf(p.edges, p.pending, now) })));

  // The crowd: every settled market with enough forecasts, the newest settle first.
  const crowds: Crowd[] = [];
  for (const market of settled) {
    const r = results.get(market);
    const c = r ? crowdOf(onMarket.get(market) ?? [], r) : null;
    if (c) crowds.push(c);
  }
  crowds.sort((a, b) => b.settledAt - a.settledAt || a.market - b.market);
  const shown = crowds.slice(0, CROWD_LOOK);
  const infos = await store.markets(shown.map((c) => c.market));
  const cards: CrowdCard[] = [];
  for (const c of shown) {
    const info: MarketInfo | undefined = infos.get(c.market);
    if (!info) continue;
    cards.push({ ...c, title: info.title, sides: info.sides });
    if (cards.length >= CROWD_CARDS) break;
  }

  return {
    at: now,
    free: freeRanked.slice(0, BOARD_ROWS).map((r) => ({ wallet: shortOf(r.id), beat: r.score.beat!, brier: r.score.brier!, marketBrier: r.score.marketBrier, n: r.score.n })),
    freeOrder: freeRanked.map((r) => r.id),
    freePlayers,
    money: moneyRanked.slice(0, BOARD_ROWS).map((r) => ({ wallet: shortOf(r.id), edge: r.score.edge!, n: r.score.n, status: statusOf(r.score) })),
    moneyOrder: moneyRanked.map((r) => r.id),
    moneyMembers: traded.length,
    crowd: cards,
    crowdSum: crowdSumOf(crowds),
    pending: open.length,
  };
}

/** Whether something read back is a board of this shape: an older one kept before a change of shape is drawn again. */
const isBoard = (b: unknown): b is LeagueBoard => {
  const x = b as Partial<LeagueBoard> | null;
  return !!x && typeof x.at === 'number' && Array.isArray(x.free) && Array.isArray(x.money) && Array.isArray(x.crowd) && x.free.every((r) => typeof r?.beat === 'number') && x.money.every((r) => typeof r?.edge === 'number');
};

/**
 * The tables: the kept ones while younger than `BOARD_MS`; drawn again by the one caller that takes the turn once they
 * are older — the others keep showing them — and, with none kept, null for every caller but that one.
 */
export async function boardOf(store: LeagueStore, now: number): Promise<LeagueBoard | null> {
  const raw = await store.board<unknown>().catch(() => null);
  const kept = isBoard(raw) ? raw : null;
  if (kept && now - kept.at < BOARD_MS) return kept;
  if (!(await store.once(`board:${Math.floor(now / 30_000)}`, 30_000))) return kept;
  const board = await drawBoard(store, now);
  await store.putBoard(board).catch(() => undefined);
  return board;
}
