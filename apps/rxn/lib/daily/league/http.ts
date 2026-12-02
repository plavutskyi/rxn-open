/**
 * The forecasters' league's door over plain `Request` and `Response`, `POST /api/daily/league`, a `step` a
 * request, only from this site's own page; every answer `no-store` and out of search:
 *
 *   { step: 'me', key }                    → the reader's league: free score, forecasts, Daily Call's accuracy, the money league
 *   { step: 'forecast', key, market, p }   → 201: a chance named for a live market's first side, once, never changed
 *   { step: 'join', key }                  → the money league: this wallet's HIP-4 buys are read and scored by their edge
 *   { step: 'leave', key }                 → out of the money league; its fills and edges are no longer kept
 *
 * A player is Daily Call's signed wallet (`key` — the browser's Daily Call key, `lib/daily/http.ts`): a guest forecasts
 * nothing. Places closed to RXN's derivatives (`lib/legal/closed.ts`) are outside both leagues: on Vercel a place its
 * edge cannot tell is turned away too. The request is checked whole first, and only then counted against the limits.
 *
 * Every score here is the engine's (`engine/brier.ts`): a forecast is judged by `judgeOf` — none outside the league's
 * window — and the money league by `edgeScoreOf`. A forecast retried with the same chance (its first answer lost on the
 * way) is answered as written; another chance on the same market is refused.
 *
 * **The chance a forecast is stamped with** is read fresh (`shared.ts` `freshChanceOf`: `allMids` at most three seconds
 * old, or the side's own book now) — never the list's minute-old chance, never a read kept while the venue failed. With
 * no fresh chance the forecast is refused (`chance`) and nothing is written. The market itself — that it is live, its
 * title, sides and when it is due — comes from the live list every instance shares.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { accuracyOf, edgeScoreOf, judgeOf, LEAGUE_MIN_MARKETS, LEAGUE_WINDOW_MS, namedFits, progressOf, scoreOf, statusOf, type Accuracy, type Forecast, type Status } from '../../../engine/brier.ts';
import { dayOf, verdictOf, type Verdict } from '../../../engine/daily-call.ts';
import { closedPlace } from '../../legal/closed.ts';
import { bodyOf, callerOf, fromPage, playerByKey } from '../http.ts';
import type { Read } from '../source.ts';
import type { DailyStore, Player } from '../store.ts';
import { boardOf, shortOf } from './board.ts';
import { CLOSE_BEFORE_MS, takes } from './markets.ts';
import { freshChanceOf, liveListOf } from './shared.ts';
import { isMarket, type LeagueStore } from './store.ts';

export type LeagueDeps = Readonly<{
  league: LeagueStore | null;
  daily: DailyStore | null;
  /** The league's reads of the venue: the live list, wallets' fills. */
  read: Read;
  /** The asks of a forecast's fresh chance, within their own window of the weight. */
  chance: Read;
  now: number;
  onVercel: boolean;
}>;

const WINDOW_MS = 10 * 60_000;
/** Tries per caller and per wallet in ten minutes, and for everyone. */
export const LEAGUE_LIMITS = { caller: 60, wallet: 30, all: 10_000 } as const;

export const LEAGUE_REFUSALS = ['off', 'bad', 'busy', 'wallet', 'closed', 'shut', 'named', 'venue', 'chance', 'full'] as const;
export type LeagueRefusal = (typeof LEAGUE_REFUSALS)[number];

const WORDS: Readonly<Record<LeagueRefusal, string>> = {
  off: 'The forecasters’ league is not open yet.',
  bad: 'That request is not one RXN takes.',
  busy: 'Too many requests. Try again in a few minutes.',
  wallet: 'Sign in with a wallet on Daily Call first.',
  closed: 'The league is not available in your country.',
  shut: 'This market no longer takes forecasts.',
  named: 'You already named a chance on this market.',
  venue: 'Hyperliquid did not answer. Try again in a minute.',
  chance: 'The market’s chance could not be read just now, so the forecast was not taken. Try again in a minute.',
  full: 'The money league is full for now.',
};

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });
const refuse = (status: number, why: LeagueRefusal) => json(status, { error: WORDS[why], code: why });

type HeaderBag = Readonly<{ get(name: string): string | null }>;

/**
 * Whether a request comes from a place the league is open to: on Vercel, only a place its edge names and RXN's list
 * leaves open; elsewhere (a machine of one's own) anything the headers do not name closed.
 */
export function placeOpen(headers: HeaderBag, onVercel: boolean): boolean {
  const closed = closedPlace(headers.get('x-vercel-ip-country'), headers.get('x-vercel-ip-country-region'));
  return onVercel ? closed === false : closed !== true;
}

const KEY = /^[A-Za-z0-9_-]{43}$/;
const STEPS = ['me', 'forecast', 'join', 'leave'] as const;
type Step = (typeof STEPS)[number];

/** A request's body checked whole: the step and what it needs; null when it is not one RXN takes. */
export function stepOf(body: Record<string, unknown> | null): Readonly<{ step: Step; key: string; market?: number; p?: number }> | null {
  if (!body || !(STEPS as readonly unknown[]).includes(body.step) || typeof body.key !== 'string' || !KEY.test(body.key)) return null;
  const step = body.step as Step;
  if (step !== 'forecast') return { step, key: body.key };
  if (!isMarket(body.market) || !namedFits(body.p)) return null;
  return { step, key: body.key, market: body.market, p: body.p };
}

export type LeagueMe = Readonly<{
  wallet: string;
  /** `goal` — the settled markets a record needs to stand in the table (`n` of `goal`); `markets`, `days` — what is still missing. */
  free: Readonly<{ n: number; goal: number; pending: number; brier: number | null; marketBrier: number | null; beat: number | null; qualifies: boolean; markets: number; days: number; place: number | null }>;
  /** The newest first; `void` — the venue did not settle the market to one side. */
  forecasts: readonly Readonly<{ market: number; title: string; sides: readonly [string, string]; p: number; marketP: number | null; o: 0 | 1 | null; void: boolean; brier: number | null; at: number }>[];
  /** Daily Call's answers of the window, apart: accuracy, never a Brier score. */
  daily: Accuracy & Readonly<{ days: number }>;
  /** `edge` — the mean edge a market; `read` — the wallet's fills were read to the present at least once. */
  money: Readonly<{ joined: boolean; n: number; pending: number; edge: number | null; qualifies: boolean; markets: number; days: number; status: Status | null; place: number | null; read: boolean }>;
}>;

/** How many of the reader's forecasts the page lists. */
export const MY_ROWS = 12;

/** Daily Call's answers of the window, judged: the player's answers in one call, the days' results in another. */
async function dailyAccuracy(daily: DailyStore, p: Player, now: number): Promise<LeagueMe['daily']> {
  const from = dayOf(now - LEAGUE_WINDOW_MS);
  const today = dayOf(now);
  const days = p.streak.days.filter((d) => d >= from && d < today);
  const none = new Map();
  const [answers, results] = days.length ? await Promise.all([daily.answersOf(days, p.id).catch(() => none), daily.resultsOf(days).catch(() => none)]) : [none, none];
  const judged: Verdict[] = [];
  for (const day of days) {
    const a = answers.get(day);
    const r = results.get(day);
    if (a && r) judged.push(verdictOf(a, r.settle));
  }
  return { ...accuracyOf(judged), days: judged.length };
}

/** What a wallet sees of its own league. */
export async function leagueMeOf(league: LeagueStore, daily: DailyStore, p: Player, now: number): Promise<LeagueMe> {
  const wallet = p.id.slice(2);
  const [forecasts, joined, positions, board, accuracy] = await Promise.all([league.forecastsOf(wallet), league.joined(wallet), league.positions(wallet), boardOf(league, now).catch(() => null), dailyAccuracy(daily, p, now)]);
  const results = await league.results(forecasts.map((f) => f.market));
  const free = scoreOf(forecasts, results, now);
  const infos = await league.markets(forecasts.map((f) => f.market));
  const mine = [...forecasts]
    .sort((a, b) => b.at - a.at)
    .slice(0, MY_ROWS)
    .map((f: Forecast) => {
      const info = infos.get(f.market);
      const j = judgeOf(f, results.get(f.market), now);
      return { market: f.market, title: info?.title ?? `#${f.market}`, sides: info?.sides ?? (['Yes', 'No'] as const), p: f.p, marketP: f.marketP, o: j.o, void: j.void, brier: j.brier, at: f.at };
    });
  const money = positions ? edgeScoreOf(positions.edges, positions.pending, now) : null;
  const place = (order: readonly string[] | undefined) => {
    const i = order?.indexOf(wallet) ?? -1;
    return i >= 0 ? i + 1 : null;
  };
  const fp = progressOf(free);
  const mp = progressOf(money ?? { n: 0, spanMs: 0 });
  return {
    wallet: shortOf(wallet),
    free: { n: free.n, goal: LEAGUE_MIN_MARKETS, pending: free.pending, brier: free.brier, marketBrier: free.marketBrier, beat: free.beat, qualifies: free.qualifies, markets: fp.markets, days: fp.days, place: free.qualifies ? place(board?.freeOrder) : null },
    forecasts: mine,
    daily: accuracy,
    money: {
      joined: joined !== null,
      n: money?.n ?? 0,
      pending: money?.pending ?? 0,
      edge: money?.edge ?? null,
      qualifies: money?.qualifies ?? false,
      markets: mp.markets,
      days: mp.days,
      status: money ? statusOf(money) : null,
      place: money?.qualifies ? place(board?.moneyOrder) : null,
      read: positions !== null,
    },
  };
}

/** `POST /api/daily/league`. */
export async function leagueRoute(deps: LeagueDeps, request: Request): Promise<Response> {
  const { league, daily } = deps;
  if (!league || !daily) return refuse(404, 'off');
  if (!fromPage(request)) return refuse(403, 'bad');
  const ask = stepOf(await bodyOf(request));
  if (!ask) return refuse(400, 'bad');
  const caller = callerOf(request, deps.onVercel);
  if (!(await league.hit(`call:${caller}`, LEAGUE_LIMITS.caller, WINDOW_MS, deps.now)) || !(await league.hit('call:all', LEAGUE_LIMITS.all, WINDOW_MS, deps.now))) return refuse(429, 'busy');

  const player = await playerByKey(daily, ask.key);
  if (!player || player.kind !== 'wallet') return ask.step === 'me' ? json(200, { me: null }) : refuse(400, 'wallet');
  const wallet = player.id.slice(2);
  if (ask.step === 'me') return json(200, { me: await leagueMeOf(league, daily, player, deps.now) });

  if (ask.step === 'leave') {
    await league.leave(wallet);
    return json(200, { me: await leagueMeOf(league, daily, player, deps.now) });
  }

  if (!placeOpen(request.headers, deps.onVercel)) return refuse(451, 'closed');
  if (!(await league.hit(`wallet:${wallet}`, LEAGUE_LIMITS.wallet, WINDOW_MS, deps.now))) return refuse(429, 'busy');

  if (ask.step === 'join') {
    if (!(await league.join(wallet, deps.now))) return refuse(409, 'full');
    return json(200, { me: await leagueMeOf(league, daily, player, deps.now) });
  }

  // A forecast: the market from the live list every instance shares, its chance read fresh and stamped beside the one named.
  let list;
  try {
    list = (await liveListOf(league, deps.read, deps.now)).value;
  } catch {
    return refuse(503, 'venue');
  }
  const live = list.find((m) => m.market === ask.market);
  if (!live || live.due - CLOSE_BEFORE_MS <= deps.now) return refuse(409, 'shut');
  const chance = await freshChanceOf(league, deps.chance, live.market, deps.now);
  if (chance === null) return refuse(503, 'chance');
  // Within 5–95 % at this moment, and more than an hour before it is due: else the market asks nothing.
  if (!takes({ due: live.due, chance }, deps.now)) return refuse(409, 'shut');
  const forecast: Forecast = { market: live.market, p: ask.p!, at: deps.now, marketP: chance };
  await league.keepMarket({ market: live.market, title: live.title, sides: live.sides, due: live.due });
  const named = await league.forecast(wallet, forecast, live.due);
  if (named === 'other') return refuse(409, 'named');
  // A retry with the same chance (`same`) is answered as written: its first answer was lost, not the forecast.
  return json(201, { forecast, me: await leagueMeOf(league, daily, player, deps.now) });
}
