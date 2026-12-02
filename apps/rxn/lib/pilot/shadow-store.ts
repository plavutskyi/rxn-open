import { create } from 'zustand';
import { marketRefusal } from '../../engine/allow.ts';
import { candlesOf, FRAME_MS, type Bar } from '../../engine/backtest.ts';
import { parseAccount } from '../../engine/info.ts';
import type { DcaParams } from '../../engine/bots/dca.ts';
import { trendWarmup, type TrendParams } from '../../engine/bots/trend.ts';
import { launchProblem, revokedKey, type LaunchRisk, type MandateV2 } from '../../engine/mandate.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { bookDepthUsd, botRates, hostProblem, type PilotHost } from '../../engine/pilot.ts';
import { SHADOW as SHADOW_RULES, type ShadowBreach, type ShadowGate } from '../../engine/shadow.ts';
import type { Instrument, TimeResolution } from '../chart/contract.ts';
import { chartFeed } from '../chart/feed.ts';
import { LAST_BASIS } from '../chart/hyperliquid.ts';
import { INFO_URL, openInterestUsd } from '../market/hyperliquid.ts';
import { hlFetch } from '../market/info.ts';
import { useMarket } from '../market/store.ts';
import { HL, NETWORK, SHADOW } from '../network.ts';
import { PracticeBook, type BookSnapshot } from '../practice/book.ts';
import { plain, practiceRules, PRACTICE_SLIPPAGE_BPS } from '../practice/rules.ts';
import { ALGO_PASSIVE_TENTHS } from '../trading/algo/fee.ts';
import { builderStanding, useTrading } from '../trading/store.ts';
import { builderRides, ORDER_TENTHS } from '../trading/tools/tools.ts';
import { hostOf } from './lease.ts';
import { endRun, lined, mergeRun, newRun, parseShadowRun, SHADOW_UNSIGNED, withMoney, type LegAnswer, type PilotBot, type PilotRun } from './runner.ts';
import { askedBeforeWait, awayEnd, awayFrom, followMarket, owesTime, settleOrder, shadowAway, shadowEndOut, shadowStart, shadowStep, shadowViewGate, withBreaches, type MinuteBar, type ShadowMarket, type ShadowRun } from './shadow.ts';
import { ShadowVenue, type ShadowVenueKept } from './shadow-venue.ts';

/**
 * Shadow on the person's computer, behind its own build flag (`RXN_SHADOW`, off by default;
 * `lib/network.ts`): the page that drives the person's runs in shadow — the autopilot's own runs (`runner.ts`) on a paper
 * book each (`shadow-venue.ts`), every send checked by the engine's signer first (`shadow.ts`). Nothing here signs, holds
 * a key or sends a request to Hyperliquid's `/exchange`: it reads the market — prices, the book, candles — and fills on
 * paper.
 *
 * - **One executor**: a Web Lock of its own on the account (`rxn.shadow.<account>`) — never the live autopilot's lock or
 *   the desktop app's lease, which a shadow must not take from a live run. Another tab shows the shadows.
 * - **Where it runs**: a DCA and a Trend in shadow in a browser tab too, and in the desktop app — paper loses no
 *   money when a tab closes or the computer sleeps: its time away is caught up on minute candles, or is a gap
 *   (`shadowAway`). Live, they still run only in the desktop app (`engine/pilot.ts`, `PAPER_HOSTS`, `hostProblem`). A
 *   hidden tab whose timers the browser runs once a minute steps once a minute: ticks under `ASLEEP_MS` apart are no
 *   sleep; a tab the browser froze, or a computer asleep, is time away as after a reload.
 * - **Beside the real account**: its paper book starts on what the account is worth at the start, at the run's leverage,
 *   isolated, at the fees a bot pays live — Hyperliquid's for this account and RXN's (`botRates`).
 * - **Away and back** (`shadowAway`): what the page was away — closed, the computer asleep, or the market's stream broken
 *   with the page open — the paper book catches up on minute candles, its stops and resting orders filling as they would
 *   have on Hyperliquid, and the run goes on from there. Longer than Hyperliquid keeps minute candles
 *   (`SHADOW.catchUpMinutes`), the time is a gap: written in the journal and not counted toward «Go live» (`away`); a
 *   shadow that held a position or an order that opens over it ends where it last stood, its paper book let go as it was
 *   — never closed at a price after the gap. A step during which the stream broke or the page was held back is not kept:
 *   its paper book missed the market then. What the signer refused in it before it first waited for an order's answer
 *   is kept all the same — written to the run as a line and counted from that line (`askedBeforeWait`): a breach the
 *   bot asked for is not dropped with the step.
 * - **«Go live» only on time followed** (`shadowViewGate`): a shadow whose paper book has not followed the market since
 *   it was last kept — the page just opened, its stream broken — is not ready until that time is brought to its book.
 *   «Stop shadow» meanwhile stops it where the person pressed it, and its paper book is still opened to bring the time
 *   up to there (`owesTime`): its stops fill on the minute candles, or the time is a gap — never a result, nor days, on
 *   time it did not follow. Nor on time after its stop: a stopped shadow's book is never fed the market again — however
 *   late it is opened, what it held is closed on paper at the last price before its stop (`shadowEndOut`).
 * - **Nor on time after its mandate's end**: a shadow still running whose mandate ran out while the page was away ends
 *   there (`shadowAway`, `EXPIRED`), and its book is closed and let go the same way — never fed the market of now.
 * - **Only the shadow that is still here is written** (`put`, `tick`, `openBook`): whatever a step awaited — the market,
 *   minute candles, an order's answer — it writes nothing once the account changed or the shadow was removed or stopped
 *   meanwhile; a paper book opened for what it was then is let go. One account's shadow never shows, nor is kept, under
 *   another; a removed one never comes back.
 * - **Kept in this browser or app** (`rxn.shadow.v1`), apart from the live runs (`rxn.pilot.v1`): a shadow never parses as
 *   a live run (`parseRun`), nor a live run as a shadow.
 */

export type ShadowLaunch = Readonly<{ bot: PilotBot; coin: string; params: DcaParams | TrendParams; mandate: MandateV2; leverage: number; risk: LaunchRisk | null }>;
export type ShadowStartAnswer = Readonly<{ ok: true; runId: string } | { ok: false; code: string; words: string }>;
/** What the page shows of a shadow: the run, its breaches, what its paper book holds, its time away not counted, whether it may go live. */
export type ShadowView = Readonly<{ run: PilotRun; breaches: readonly ShadowBreach[]; paper: Readonly<{ coins: number; entry: number | null; unrealised: number }>; awayMs: number; gate: ShadowGate }>;

type BookKept = Readonly<{ snapshot: BookSnapshot | null; balance: number; generation: number }>;
/** A shadow as the page keeps it: beside the run and its paper book, when this page last stepped it and its gaps (ms). */
type Kept = Readonly<{ run: PilotRun; breaches: readonly ShadowBreach[]; book: BookKept | null; venue: ShadowVenueKept | null; paper: ShadowView['paper']; seen: number | null; away: number }>;

type State = {
  owner: string | null;
  shadows: readonly ShadowView[];
  /** What the account is worth on Hyperliquid, as the shadows read it themselves (`clearinghouseState`); null — not read. */
  accountValue: number | null;
  /** This page drives the account's shadows. */
  driving: boolean;
  host: PilotHost;
  follow(owner: string | null): void;
  start(launch: ShadowLaunch): Promise<ShadowStartAnswer>;
  stop(runId: string): void;
  dismiss(runId: string): void;
  /** A shadow's gate now, read again from what this page keeps — what «Go live» asks right before the signature. */
  gate(runId: string): ShadowGate | null;
};

export const SHADOW_STORE = 'rxn.shadow.v1';
const TICK_MS = 2_000;
/** An order at the market is waited for this long on the paper book, as Hyperliquid answers one. */
const SETTLE_MS = 6_000;
const MINUTE: TimeResolution = { kind: 'time', unit: 'minute', span: 1 };
const CANDLES_AGAIN_MS = 20_000;
/** Ticks this far apart, or a step this long: the page was held back — the computer asleep, the window frozen — and its paper books missed it. */
const ASLEEP_MS = 3 * 60_000;
/** A wait of 300 ms for an order's answer that took this long: the page was held back meanwhile. */
const HELD_MS = 15_000;
const BREACHES: ReadonlySet<string> = new Set(['NEVER', 'ACTION', 'STOP', 'NOT_OWN', 'LIMIT', 'BARE_FILL', 'END']);
const NO_PAPER: ShadowView['paper'] = { coins: 0, entry: null, unrealised: 0 };
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function readKept(): Record<string, Record<string, unknown>> {
  try {
    const all = JSON.parse(window.localStorage.getItem(SHADOW_STORE) ?? '{}') as Record<string, Record<string, unknown>>;
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}

/** A kept shadow, or null: its run a shadow whole, its breaches the engine's own kinds. */
export function parseKept(raw: unknown): Kept | null {
  const k = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const run = k ? parseShadowRun(k.run) : null;
  if (!k || !run || !Array.isArray(k.breaches) || !k.breaches.every((b) => BREACHES.has(String(b)))) return null;
  const book = k.book && typeof k.book === 'object' ? (k.book as BookKept) : null;
  const venue = k.venue && typeof k.venue === 'object' ? (k.venue as ShadowVenueKept) : null;
  const paper = k.paper && typeof k.paper === 'object' ? (k.paper as ShadowView['paper']) : NO_PAPER;
  const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  /* Kept before the page wrote when it last stepped it: how long it was away is not known — its paper book's last price
     tells where to play back from; with no book, no time away is made up. */
  const seen = finite(k.seen) ? k.seen : null;
  return { run, breaches: k.breaches as ShadowBreach[], book, venue, paper, seen, away: finite(k.away) && k.away > 0 ? k.away : 0 };
}

/**
 * A shadow's paper book open on this page. `broken` — when it stopped following the market: its stream broke, or the page
 * was held back in a step; from then it takes no price, and the page makes it again from what was kept (`openBook`).
 */
type Live = { book: PracticeBook; venue: ShadowVenue; off: () => void; instrument: Instrument; broken: number | null };
/** What a paper book held when it was let go for good: its venue's ids and what was left on it. */
type Closed = Readonly<{ venue: ShadowVenueKept; paper: ShadowView['paper'] }>;
/**
 * A shadow's paper book opened: live, with the run as its time away left it and that time's gap; ended — over a gap, its
 * book let go as it stood, or stopped already, the time to its stop brought to it and what it held closed there
 * (`closed`: what the book came to); not now (the market, its candles not read yet, or the shadow changed meanwhile —
 * tried again); lost (the book cannot be made again on what the account holds now).
 */
type Opened = Readonly<{ kind: 'open'; entry: Live; run: PilotRun; gapMs: number }> | Readonly<{ kind: 'ended'; run: PilotRun; gapMs: number; closed?: Closed }> | Readonly<{ kind: 'later' }> | Readonly<{ kind: 'lost' }>;
const LATER: Opened = { kind: 'later' };
const LOST: Opened = { kind: 'lost' };

let lock: (() => void) | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let ticking = false;
let followed: string | null = null;
/** The kept part of each shadow this page drives, by run. */
const kept = new Map<string, Kept>();
const live = new Map<string, Live>();
const opening = new Map<string, Promise<Opened>>();
const revoked = new Set<string>();
const candles = new Map<string, { bars: readonly Bar[]; at: number; loading: boolean }>();
const tops = new Map<string, { bid: number | null; ask: number | null; depth: number | null; release: () => void }>();
/** What the page does when a paper book's stream breaks: shows its shadow as not followed at once. */
let onBroken: () => void = () => {};

/** Whether a shadow's paper book follows the market on this page now: opened in this visit, its stream whole since. */
const follows = (runId: string): boolean => live.get(runId)?.broken === null;

/** A shadow's paper book let go on this page: it takes no more prices; made again from what was kept, if still needed. */
function letGoBook(runId: string): void {
  live.get(runId)?.off();
  live.delete(runId);
}

/** This page drives the account's shadows: a Web Lock of their own — never the live autopilot's. */
async function claim(owner: string): Promise<(() => void) | null> {
  const locks = (navigator as { locks?: { request: (n: string, o: { ifAvailable: boolean }, cb: (l: unknown) => Promise<void> | undefined) => Promise<unknown> } }).locks;
  if (!locks) return null;
  return new Promise((done) => {
    locks
      .request(`rxn.shadow.${owner}`, { ifAvailable: true }, (held) => {
        if (!held) {
          done(null);
          return undefined;
        }
        return new Promise<void>((release) => done(release));
      })
      .catch(() => done(null));
  });
}

function holdTop(coin: string): void {
  if (tops.has(coin)) return;
  const entry = { bid: null as number | null, ask: null as number | null, depth: null as number | null, release: () => {} };
  tops.set(coin, entry);
  entry.release = chartFeed().holdBook(coin, 'full', (view) => {
    entry.bid = view.top?.bid?.price ?? view.book.bids[0]?.price ?? null;
    entry.ask = view.top?.ask?.price ?? view.book.asks[0]?.price ?? null;
    entry.depth = bookDepthUsd(view.book.bids, view.book.asks);
  });
}

/** A read of Hyperliquid's `/info` — the shadows' one way to Hyperliquid: candles and the account's value, nothing else. */
const infoRead = (body: unknown): Promise<unknown> => hlFetch(INFO_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => (r.ok ? r.json() : null));

/** A trend's closed candles of its frame, read from Hyperliquid's `/info` again once a new one should have closed. */
function closedBars(p: TrendParams, now: number): readonly Bar[] | null {
  const frame = FRAME_MS[p.frame];
  const key = `${p.coin}:${p.frame}`;
  const was = candles.get(key);
  const due = !was || (Math.floor(now / frame) > Math.floor(was.at / frame) && now - was.at > CANDLES_AGAIN_MS);
  if (due && !was?.loading) {
    candles.set(key, { bars: was?.bars ?? [], at: was?.at ?? 0, loading: true });
    const startTime = now - (trendWarmup(p) + 4) * frame;
    infoRead({ type: 'candleSnapshot', req: { coin: p.coin, interval: p.frame, startTime, endTime: now } })
      .then((body) => candles.set(key, { bars: candlesOf(body) ?? was?.bars ?? [], at: Date.now(), loading: false }))
      .catch(() => candles.set(key, { bars: was?.bars ?? [], at: Date.now(), loading: false }));
  }
  const bars = candles.get(key)?.bars ?? [];
  return bars.length ? bars.filter((b) => b.t + frame <= now) : null;
}

/** The bot's fees for this account, as live (`engine/pilot.ts`, `botRates`). */
function rates() {
  const profile = useTrading.getState().profile;
  return botRates({ venueMaker: profile?.makerRate ?? 0.00015, venueTaker: profile?.takerRate ?? HYPERLIQUID_BASE_TAKER_RATE, makerTenths: ALGO_PASSIVE_TENTHS, takerTenths: ORDER_TENTHS });
}

/** The paper book's rules: the run's leverage, isolated, the market's funding now, a bot's fees as live. */
function rulesFor(run: PilotRun, start: number) {
  const asset = useMarket.getState().known[run.coin];
  const ctx = useMarket.getState().ctx[run.coin];
  if (!asset) return null;
  const r = rates();
  return { ...practiceRules({ coin: run.coin, marketMax: asset.maxLeverage, onlyIsolated: asset.onlyIsolated, leverage: run.leverage, margin: 'isolated', funding: ctx?.funding ?? null, start, slippageBps: PRACTICE_SLIPPAGE_BPS }), fee_taker: plain(r.taker), fee_maker: plain(r.maker) };
}

/** The price of now as a still bar: the middle, else the mark. */
function stillPrice(coin: string): string | null {
  const now = useMarket.getState().mids[coin] ?? useMarket.getState().ctx[coin]?.midPx ?? useMarket.getState().ctx[coin]?.markPx ?? null;
  return now ? plain(now, 10) : null;
}

function pushNow(book: PracticeBook, coin: string): void {
  const px = stillPrice(coin);
  const last = book.last;
  if (!px) return;
  const mark = useMarket.getState().ctx[coin]?.markPx;
  book.push({ at: Math.max((last?.at ?? 0) + 1, Date.now() - 2_000), bar: { o: px, h: px, l: px, c: px }, ...(mark ? { prices: { mark: plain(mark, 10) } } : {}) });
}

/**
 * The paper book fed with Hyperliquid's live prices, as Practice feeds its own: bars from the trades, the mark beside them
 * (`followMarket`). A break of the stream — its socket down, back after a drop — marks the book broken: from then it takes
 * no price, not even one standing in for a quiet market, and the page brings the time it missed to it as time away.
 */
function feed(entry: Live, coin: string): () => void {
  const { book, instrument } = entry;
  const mark = () => {
    const px = useMarket.getState().ctx[coin]?.markPx;
    return px ? plain(px, 10) : null;
  };
  const off = followMarket(entry, { book, source: chartFeed().source, instrument, mark, now: () => Date.now(), onBreak: () => onBroken() });
  /* A quiet market brings no bar until its next trade: while an order waits, the price of now stands in. */
  const quiet = setInterval(() => {
    if (entry.broken === null && book.pending && book.last && Date.now() - book.last.at >= 3_000) pushNow(book, coin);
  }, 1_000);
  if (!book.last) pushNow(book, coin);
  return () => {
    off();
    clearInterval(quiet);
    book.dispose();
  };
}

/** The minute candles since a moment, read from Hyperliquid's `/info` through the chart's source; throws when not read. */
async function minuteCandles(instrument: Instrument, from: number): Promise<readonly MinuteBar[]> {
  const page = await chartFeed().source.history({ instrument: instrument.id, resolution: MINUTE, basis: instrument.trading_basis ?? LAST_BASIS, load: 'backward', timestamp: from - 60_000, limit: 5_000 });
  return page.bars;
}

/**
 * The paper book of a shadow, made — or made again from what was kept, and its time away brought to it (`shadowAway`):
 * played back on minute candles, a gap, or the shadow's end. Nothing decided while the market or its candles are not
 * read: tried again on the next step.
 *
 * - **Only for the shadow as it is kept** (`k`): the account changed, the shadow removed or stopped while the market or
 *   its candles were read — the book made for what it was is thrown away, nothing of it written (`later`); the next step
 *   opens one for what is kept then, if anything.
 * - **Stopped already — or its mandate over while the page was away** (`shadowAway` ends it there): its book is never
 *   fed the market. The time up to its end is brought to it, what it still holds closed at the book's last price
 *   (`shadowEndOut`), and the book let go — its result final (`ended`, `closed`).
 */
function openBook(k: Kept, start: number): Promise<Opened> {
  const runId = k.run.runId;
  const known = opening.get(runId);
  if (known) return known;
  const made = (async (): Promise<Opened> => {
    /* The shadow as it was when this began: anything else kept under its id now, or nothing, and this book is not its own. */
    const stale = () => kept.get(runId) !== k;
    /* The market's stream down: a book opened now would not follow it — nothing decided until it is back. */
    holdTop(k.run.coin);
    if (!chartFeed().socketUp()) return LATER;
    let instrument: Instrument;
    try {
      instrument = await chartFeed().source.instrument(k.run.coin);
    } catch {
      return LATER;
    }
    if (stale()) return LATER;
    /* A stopped shadow's way out is the signer's to check: until the list of markets is read, nothing is read for it. */
    if (k.run.status === 'stopped' && !marketNow(k.run, false, true)) return LATER;
    const balance = k.book?.balance ?? start;
    const rules = rulesFor(k.run, balance);
    if (!rules) return LATER;
    const book = new PracticeBook({ instrument, rules, mode: 'live', generation: k.book ? k.book.generation + 1 : 0, key: (g, paper) => `s|${runId}|${g}|${paper}` });
    if (k.book?.snapshot && !book.rebase(balance, k.book.snapshot)) {
      book.dispose();
      return LOST;
    }
    const venue = new ShadowVenue(book, { coin: k.run.coin, kept: k.venue, fills: k.run.fills, funding: k.run.funding });
    /* The time away is played to this moment: what reading its candles took is not time the book followed. */
    const now = Date.now();
    let away;
    try {
      away = await shadowAway(k.run, venue, { from: awayFrom(k, now), now, candles: (from) => minuteCandles(instrument, from) });
    } catch {
      book.dispose();
      return LATER;
    }
    if (stale()) {
      book.dispose();
      return LATER;
    }
    if (away.ended) {
      book.dispose();
      return { kind: 'ended', run: away.run, gapMs: away.gapMs };
    }
    if (away.run.status === 'stopped') {
      /* Stopped before this book was made, or its mandate over while the page was away: no price after its end reaches
         it. What it held is closed where its time ends. */
      const m = marketNow(away.run, false, true);
      if (!m) {
        book.dispose();
        return LATER;
      }
      const run = await shadowEndOut(away.run, venue, m, awayEnd(k.run, now));
      const closed: Closed = { venue: venue.kept(), paper: paperOf(book) };
      book.dispose();
      return stale() ? LATER : { kind: 'ended', run, gapMs: away.gapMs, closed };
    }
    const entry: Live = { book, venue, instrument, off: () => {}, broken: null };
    entry.off = feed(entry, k.run.coin);
    /* Down again while the time away was read: the book followed to where its candles were played — the next step makes it again from there. */
    if (!chartFeed().socketUp()) entry.broken = now;
    live.set(runId, entry);
    return { kind: 'open', entry, run: away.run, gapMs: away.gapMs };
  })();
  opening.set(runId, made);
  void made.finally(() => opening.delete(runId));
  return made;
}

/** What the paper book holds, for the page: coins, entry, unrealised at the mark. */
function paperOf(book: PracticeBook): ShadowView['paper'] {
  const p = book.state().position;
  if (!p) return NO_PAPER;
  return { coins: Number(p.size), entry: Number(p.entry), unrealised: Number(book.state().account.unrealised) };
}

/** The market as a shadow's step reads it now; `still` — for a book that takes no price of now: a trend's candles are not read. */
function marketNow(run: PilotRun, open: boolean, still = false): ShadowMarket | null {
  const m = useTrading.getState().markets?.find((x) => x.coin === run.coin) ?? null;
  if (!m) return null;
  const ctx = useMarket.getState().ctx[run.coin];
  const top = tops.get(run.coin);
  const depth = top?.depth ?? null;
  const socket = chartFeed().socketUp();
  const standing = builderStanding(useTrading.getState().config, useTrading.getState().profile);
  return {
    now: Date.now(),
    host: hostOf(window),
    network: NETWORK,
    open,
    asset: m.asset,
    facts: ctx && depth !== null ? { coin: run.coin, openInterestUsd: openInterestUsd(ctx), dayVolumeUsd: ctx.dayNtlVlm, depthUsd: depth } : null,
    growth: m.growth === true,
    mark: ctx?.markPx ?? null,
    bid: socket ? (top?.bid ?? null) : null,
    ask: socket ? (top?.ask ?? null) : null,
    bars: run.bot === 'trend' && !still ? closedBars(run.params as TrendParams, Date.now()) : null,
    exitRate: rates().taker,
    builder: standing && builderRides(standing) ? standing.address : null,
    revoked,
  };
}

/**
 * The paper book's answer to an order at the market: waited for while its next prices come, as Hyperliquid answers
 * (`settleOrder`). Held back mid-wait — the computer asleep — the book stops following there and the step is not kept.
 */
const depsFor = (entry: Live, coin: string) => ({
  now: () => Date.now(),
  settle: (cloid: string): Promise<readonly LegAnswer[]> =>
    settleOrder(entry, cloid, {
      now: () => Date.now(),
      pause,
      standIn: () => {
        if (entry.book.last && Date.now() - entry.book.last.at >= 1_000) pushNow(entry.book, coin);
      },
      waitMs: SETTLE_MS,
      heldMs: HELD_MS,
    }),
});

export const useShadow = create<State>((set, get) => {
  const show = () => {
    const now = Date.now();
    set({ shadows: [...kept.values()].map((k) => ({ run: k.run, breaches: k.breaches, paper: k.paper, awayMs: k.away, gate: shadowViewGate(k, now, follows(k.run.runId)) })) });
  };
  onBroken = show;
  /** The account's shadows, kept by the page that drives them: a stopped one a week, then let go. */
  const remember = () => {
    const owner = get().owner;
    if (!owner || !get().driving) return;
    try {
      const all = readKept();
      const mine: Record<string, unknown> = {};
      for (const [runId, k] of kept) if (k.run.status !== 'stopped' || Date.now() - (k.run.endedAt ?? 0) < (SHADOW_RULES.days + 7) * 86_400_000) mine[runId] = k;
      if (Object.keys(mine).length) all[owner] = mine;
      else delete all[owner];
      window.localStorage.setItem(SHADOW_STORE, JSON.stringify(all));
    } catch {
      /* Kept for this visit only. */
    }
  };
  /**
   * A shadow written back: its breaches counted from the lines it wrote; never alive again once stopped meanwhile. `gapMs`
   * — time away not counted, added to its gaps; `letGo` — its paper book is let go as it stands, never opened again;
   * `closed` — what that book came to before it was let go. A shadow no longer here — removed, or the account changed
   * while a step awaited — is not written: it never comes back, nor shows under another account.
   */
  const put = (before: Kept, run: PilotRun, opts: Readonly<{ gapMs?: number; letGo?: boolean; closed?: Closed }> = {}) => {
    const now = kept.get(run.runId);
    if (!now) return;
    const merged = mergeRun(now.run, run);
    if (merged.status === 'stopped') revoked.add(revokedKey(merged.mandate.account, merged.runId));
    const counted: ShadowRun = withBreaches({ run: before.run, breaches: before.breaches }, merged);
    const entry = opts.letGo ? undefined : live.get(run.runId);
    const settled = opts.letGo && merged.endedAt !== null ? Math.max(before.seen ?? merged.endedAt, merged.endedAt) : null;
    const next: Kept = {
      run: merged,
      breaches: counted.breaches,
      book: opts.letGo ? null : entry ? { snapshot: entry.book.snapshot(), balance: Number(entry.book.state().account.balance), generation: entry.book.generation } : before.book,
      venue: entry ? entry.venue.kept() : (opts.closed?.venue ?? before.venue),
      paper: entry ? paperOf(entry.book) : (opts.closed?.paper ?? before.paper),
      /* Followed to now — or to where its stream broke: the time since is still to be brought to it. No book open on this
         page: followed no further than before — stopped while catching up, the time to its stop is still owed — unless
         its book is let go (over a gap, lost): its time is settled to its end then, nothing more is brought to it. */
      seen: entry ? (entry.broken ?? Date.now()) : (settled ?? before.seen),
      away: before.away + Math.max(0, opts.gapMs ?? 0),
    };
    kept.set(run.runId, next);
    show();
    remember();
  };
  /* What the account is worth: the trading code's read where it has one (a unified account's money too), else the shadows' own. */
  const startValue = () => useTrading.getState().accounts?.['']?.accountValue ?? useTrading.getState().account?.accountValue ?? get().accountValue ?? 0;
  let valueAt = 0;
  const readValue = (owner: string) => {
    valueAt = Date.now();
    void infoRead({ type: 'clearinghouseState', user: owner })
      .then((body) => {
        const account = parseAccount(body);
        if (account && followed === owner) set({ accountValue: account.accountValue });
      })
      .catch(() => undefined);
  };

  /** When the last step ended: ticks far apart are a page held back (`ASLEEP_MS`). */
  let lastTick = 0;
  const tick = async () => {
    if (ticking || !get().owner || !lock || !get().driving) return;
    /* Whose shadows this step drives: the account changed while it awaited — it writes nothing more, and stops. */
    const owner = followed;
    /* Held back — the computer asleep, the window frozen — or a stream broken: those paper books in memory missed that
       time. Each is made again from what was kept, and its time away brought to it as after a reload (`openBook`). */
    const asleep = lastTick > 0 && Date.now() - lastTick > ASLEEP_MS;
    const missed = [...live].filter(([, entry]) => asleep || entry.broken !== null).map(([runId]) => runId);
    for (const runId of missed) letGoBook(runId);
    if (missed.length) show();
    if (Date.now() - valueAt > 60_000) readValue(get().owner!);
    /* The venue's list of markets — each one's index and lot — is all a shadow needs of the trading code's reads: read it
       now if nothing read it yet (no RXN key is needed for it). */
    if (!useTrading.getState().markets) useTrading.getState().list();
    ticking = true;
    try {
      for (const runId of [...kept.keys()]) {
        /* As it is kept now: an earlier shadow's step may have awaited while this one was stopped, or removed. */
        const was = kept.get(runId);
        if (!was) continue;
        /* Over, its book let go with nothing on it: its result is final — no paper book is opened for it again. Unless it was
           stopped while the page caught up: the time up to its stop is still brought to its book (`owesTime`). */
        if (was.run.status === 'stopped' && !live.has(runId) && !was.book?.snapshot && !owesTime(was, Date.now())) continue;
        let entry = live.get(runId);
        if (!entry) {
          const opened = await openBook(was, startValue());
          /* The account changed while its book was opened: `follow` let every book go — but not one opened since. */
          if (followed !== owner) {
            if (opened.kind === 'open' && live.get(runId) === opened.entry) letGoBook(runId);
            return;
          }
          /* Removed or stopped while its book was opened: that book is not its own — let go, nothing of it written. A
             stopped one's is made again for it as it is now, the time up to its stop brought to it and written. */
          if (kept.get(runId) !== was) {
            if (opened.kind === 'open' && live.get(runId) === opened.entry) letGoBook(runId);
            continue;
          }
          if (opened.kind === 'later') continue;
          /* A paper book that cannot be made again (the account behind it changed past it): the shadow ends, said so — where
             it was last followed, the time since never brought to it. Stopped already while catching up, it keeps its own
             end: the time it owed its book is a gap, written. */
          if (opened.kind === 'lost') {
            const at = Date.now();
            const from = awayFrom(was, at);
            const owed = owesTime(was, at) ? Math.max(0, Math.min(was.run.endedAt ?? from, was.run.mandate.validUntil) - from) : 0;
            const ended = owed > 0 ? lined(was.run, at, 'gap', { minutes: Math.round(owed / 60_000), held: 'paper', paper: 'lost' }) : endRun(was.run, 'CLOSED', from, { paper: 'lost' });
            put(was, ended, { letGo: true, gapMs: owed });
            continue;
          }
          /* Away longer than its paper book can play back, holding something: it ended where it last stood — or, stopped
             meanwhile, the time up to its stop is a gap. Stopped before its book was made: the time to its stop brought
             to it, what it held closed there. */
          if (opened.kind === 'ended') {
            put(was, opened.run, { letGo: true, gapMs: opened.gapMs, closed: opened.closed });
            continue;
          }
          put(was, opened.run, { gapMs: opened.gapMs });
          entry = opened.entry;
        }
        const k = kept.get(runId) ?? was;
        const run = k.run;
        if (run.status === 'stopped' && entry.book.flat && !entry.book.pending) {
          /* Over, and nothing left on paper: its last fills counted, its result final, its book let go. */
          put(k, withMoney(run, entry.venue.fills(), entry.venue.funding()));
          letGoBook(runId);
          continue;
        }
        const r = rulesFor(run, Number(entry.book.rulesNow.start));
        if (r) entry.book.rules({ ...r, start: entry.book.rulesNow.start });
        const m = marketNow(run, SHADOW && Boolean(lock) && get().driving);
        if (!m || entry.broken !== null) continue;
        const began = Date.now();
        /* The run as the step's first order began to wait for its answer: all it wrote until then, it decided on what it
           read as it began. */
        let waited: PilotRun | null = null;
        const next = await shadowStep(run, entry.venue, m, { ...depsFor(entry, run.coin), waits: (at) => void (waited ??= at) });
        /* The account changed while it stepped (`follow` let its book go), or the shadow was removed (`dismiss` did):
           nothing of the step is written. */
        if (followed !== owner) return;
        if (!kept.has(runId)) continue;
        /* Its stream broke, or the page was held back, while it stepped: its paper book missed the market — the step is
           not kept. The book is made again from what was kept, and the time since brought to it (`openBook`).
           What the signer refused before the step first waited is no doing of the break: those refusals are written to
           the run as it is kept now — lines of its journal, its state and its book as they were — and `put` counts their
           breaches from those very lines, as it counts any (`askedBeforeWait`): never a breach without its line. */
        if (entry.broken !== null || Date.now() - began > ASLEEP_MS) {
          letGoBook(runId);
          const as = kept.get(runId) ?? k;
          const asked = askedBeforeWait(as.run, run.head, waited ?? next);
          if (asked !== as.run) put(as, asked);
          else show();
          continue;
        }
        put(kept.get(runId) ?? k, next);
      }
    } finally {
      ticking = false;
      lastTick = Date.now();
    }
  };

  const drive = async (owner: string) => {
    lock?.();
    lock = null;
    const held = await claim(owner);
    if (followed !== owner) return held?.();
    lock = held;
    kept.clear();
    if (held) {
      const mine = readKept()[owner] ?? {};
      for (const raw of Object.values(mine)) {
        const k = parseKept(raw);
        if (k) kept.set(k.run.runId, k);
      }
    }
    set({ driving: held !== null, host: hostOf(window) });
    readValue(owner);
    show();
    if (!held) setTimeout(() => followed === owner && !get().driving && void drive(owner), 10_000);
  };

  return {
    owner: null,
    shadows: [],
    accountValue: null,
    driving: false,
    host: 'tab',

    follow(owner) {
      const next = owner?.toLowerCase() ?? null;
      if (followed === next) return;
      followed = next;
      lock?.();
      lock = null;
      for (const entry of live.values()) entry.off();
      live.clear();
      kept.clear();
      set({ owner: next, shadows: [], accountValue: null, driving: false, host: typeof window === 'undefined' ? 'tab' : hostOf(window) });
      if (!next || !SHADOW) return;
      void drive(next);
      timer ??= setInterval(() => void tick(), TICK_MS);
    },

    async start(launch) {
      const owner = get().owner;
      const no = (code: string, words: string): ShadowStartAnswer => ({ ok: false, code, words });
      if (!SHADOW || !HL.trading) return no('SWITCH', 'Shadow is off in this build.');
      if (!owner) return no('WALLET', 'Connect your wallet: a shadow runs beside your account.');
      if (!get().driving || !lock) return no('EXECUTOR', 'Another tab or window drives your shadows.');
      if (hostProblem(launch.bot, get().host, [launch.coin], 'paper')) return no('HOST', 'This bot runs in the RXN desktop app, in shadow too.');
      if (launch.mandate.account.toLowerCase() !== owner) return no('ACCOUNT', 'The mandate names another account.');
      holdTop(launch.coin);
      const ctx = useMarket.getState().ctx[launch.coin];
      const depth = tops.get(launch.coin)?.depth ?? null;
      const off = ctx && depth !== null ? marketRefusal({ coin: launch.coin, openInterestUsd: openInterestUsd(ctx), dayVolumeUsd: ctx.dayNtlVlm, depthUsd: depth }) : 'UNREAD';
      if (off) return no(off, `${launch.coin} is off the bots’ list now (${off}).`);
      const market = useTrading.getState().markets?.find((m) => m.coin === launch.coin);
      if (!market) {
        useTrading.getState().list();
        return no('MARKET', 'This market is not read yet.');
      }
      const value = startValue();
      const runs = [...kept.values()].filter((k) => k.run.status !== 'stopped').map((k) => ({ mandate: k.run.mandate }));
      /* The engine's launch check, as live — the account it stands beside, one market a shadow; nothing signs, so no venue. */
      const problem = launchProblem(launch.mandate, { risk: launch.risk, runs, revoked, accountValueUsd: value, now: Date.now() });
      if (problem) return no(problem.code, problem.words);
      const run = newRun({ bot: launch.bot, coin: launch.coin, asset: market.asset, szDecimals: market.szDecimals, host: get().host, params: launch.params, mandate: { ...launch.mandate, signature: SHADOW_UNSIGNED }, leverage: launch.leverage, now: Date.now(), shadow: true });
      const first: Kept = { run, breaches: [], book: null, venue: null, paper: NO_PAPER, seen: Date.now(), away: 0 };
      kept.set(run.runId, first);
      const opened = await openBook(first, value);
      if (opened.kind !== 'open') {
        kept.delete(run.runId);
        show();
        return no('PAPER', 'The paper book did not open: try again in a moment.');
      }
      const entry = opened.entry;
      const m = marketNow(run, true);
      const started = m ? await shadowStart(run, entry.venue, m, depsFor(entry, run.coin)) : run;
      /* The account changed while it started: `follow` let its book go, and nothing of it is kept under the other. */
      if (!kept.has(run.runId)) return no('ACCOUNT', 'The account changed while the shadow was starting.');
      put(first, started);
      return { ok: true, runId: run.runId };
    },

    /**
     * Stopped where the person pressed it. Its paper book not following the market then (catching up, its stream broken),
     * the time since it last did is not counted by the stop: it is still brought to the book — played back, or a gap —
     * before it counts, and «Go live» waits for it (`owesTime`).
     */
    stop(runId) {
      const k = kept.get(runId);
      if (!k || k.run.status === 'stopped' || !get().driving) return;
      revoked.add(revokedKey(k.run.mandate.account, runId));
      put(k, endRun(k.run, 'HAND', Date.now()));
    },

    dismiss(runId) {
      const k = kept.get(runId);
      if (!k || k.run.status !== 'stopped' || !get().driving) return;
      letGoBook(runId);
      kept.delete(runId);
      show();
      remember();
    },

    gate(runId) {
      const k = kept.get(runId);
      return k ? shadowViewGate(k, Date.now(), follows(runId)) : null;
    },
  };
});
