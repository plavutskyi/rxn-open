'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import { HOME_COINS, HOME_DAYS, homeReady, readyHref } from '@/lib/bots/home';
import type { GridHistory, PresetCard } from '@/lib/bots/grid-new';
import { useBotsLive } from '@/lib/bots/live-state';
import { NEW_DCA_PATH, NEW_GRID_PATH, NEW_MM_PATH } from '@/lib/bots/paths';
import { useServerBots } from '@/lib/bots/server-state';
import { useMarket } from '@/lib/market/store';
import { FOLLOW, GRID_FOLLOW, PILOT, SENTENCE, TRADING } from '@/lib/network';
import { AUTOPILOT_PATH } from '@/lib/places';
import { history } from '@/lib/practice/history';
import { practiceFees } from '@/lib/practice/rules';
import { usePractice } from '@/lib/practice/store';
import { Info } from '../Info';
import { Coin } from './Coin';
import { priceOf, signedShare, toneOf } from './fmt';
import { GLYPH, SidePill } from './parts';
import s from './page.module.css';

const ARENA_PATH = '/agents/arena';

/** The shelf of top bots, each a link to its own page — only in a build with bots' pages (`RXN_ARENA_BOTS`): written out, so without it the bundler drops it. */
const TopBots = process.env.NEXT_PUBLIC_RXN_ARENA_BOTS === 'on' ? dynamic(() => import('../arena/TopBots'), { ssr: false }) : null;

/** How long a refused read of a coin's history waits before it asks once more. */
const RETRY_MS = 2_500;
/** Bounded parallel history reads for popular ready-grid cards so cards fill together without hitting rate limits. */
const READY_CONCURRENCY = 3;
/** In-memory cache TTL for ready-grid 30d history (ms): revisiting /bots draws cards instantaneously. */
const READY_CACHE_MS = 5 * 60_000;

const readyHistoryCache = new Map<string, Readonly<{ at: number; data: GridHistory }>>();

/** A coin's ready grid: undefined while its history is read and tested; null where there is none. */
type Ready = Readonly<{ cards: Readonly<Record<string, PresetCard | null | undefined>>; closes: Readonly<Record<string, readonly number[]>> }>;

/** How many points a ready grid's month is drawn with. */
const CHART_POINTS = 72;

/**
 * The ready grids of the popular coins: each coin's last 30 days of Hyperliquid read in parallel (bounded) with a 5-min
 * cache, then its month's grid laid around the price at that moment and tested as it would run — with Demo's fees in
 * Demo, the account's own with real money (`lib/bots/home.ts`). A failed read asks once more, then the card opens the
 * new grid without a test.
 */
function useReadyGrids(coins: readonly string[]): Ready {
  const demo = usePractice((st) => st.on && !st.elsewhere);
  const liveMaker = useBotsLive((st) => st.makerRate);
  const makerRate = demo || liveMaker === null ? practiceFees().grid : liveMaker;
  const follows = demo || GRID_FOLLOW;
  const key = coins.join(',');
  const [hist, setHist] = useState<Readonly<Record<string, GridHistory | 'failed'>>>(() => {
    const now = Date.now();
    const initial: Record<string, GridHistory> = {};
    for (const c of coins) {
      const hit = readyHistoryCache.get(c);
      if (hit && now - hit.at < READY_CACHE_MS) initial[c] = hit.data;
    }
    return initial;
  });
  const asked = useRef(new Set<string>(Object.keys(hist)));
  useEffect(() => {
    /* Each coin read once a page, in bounded parallel batches: cached coins render at 0 ms, missing ones fill together. */
    const now = Date.now();
    const cachedUpdates: Record<string, GridHistory> = {};
    const todo: string[] = [];
    for (const c of key.split(',')) {
      if (!c || asked.current.has(c)) continue;
      asked.current.add(c);
      const hit = readyHistoryCache.get(c);
      if (hit && now - hit.at < READY_CACHE_MS) {
        cachedUpdates[c] = hit.data;
      } else {
        todo.push(c);
      }
    }
    if (Object.keys(cachedUpdates).length > 0) {
      setHist((was) => ({ ...was, ...cachedUpdates }));
    }
    if (todo.length === 0) return;
    let cancelled = false;
    let cursor = 0;
    const worker = async () => {
      while (!cancelled && cursor < todo.length) {
        const coin = todo[cursor++]!;
        let got: GridHistory | 'failed' = 'failed';
        for (let at = 0; at < 2 && got === 'failed' && !cancelled; at += 1) {
          try {
            const read = await history(coin, HOME_DAYS);
            got = { bars: read.bars, funding: read.funding };
            readyHistoryCache.set(coin, { at: Date.now(), data: got });
          } catch {
            if (at === 0 && !cancelled) await new Promise((done) => setTimeout(done, RETRY_MS));
          }
        }
        if (!cancelled) setHist((was) => ({ ...was, [coin]: got }));
      }
    };
    const count = Math.min(READY_CONCURRENCY, todo.length);
    void Promise.all(Array.from({ length: count }, () => worker()));
    return () => {
      cancelled = true;
    };
  }, [key]);
  /* Whether every coin's price and rules are known: the cards are laid only then — the price at that moment, held. */
  const priced = useMarket((st) => key.split(',').map((c) => ((st.ctx[c]?.markPx ?? 0) > 0 && st.known[c] ? 1 : 0)).join(''));
  const basis = `${makerRate}:${follows}`;
  const [cards, setCards] = useState<Readonly<Record<string, Readonly<{ basis: string; card: PresetCard | null }>>>>({});
  /* A coin's test asked and not yet laid: never asked twice while it runs. */
  const pending = useRef(new Set<string>());
  useEffect(() => {
    const st = useMarket.getState();
    let delay = 0;
    for (const coin of key.split(',')) {
      const h = hist[coin];
      const tag = `${coin}|${basis}`;
      if (!h || cards[coin]?.basis === basis || pending.current.has(tag)) continue;
      if (h === 'failed') {
        setCards((was) => ({ ...was, [coin]: { basis, card: null } }));
        continue;
      }
      const price = st.ctx[coin]?.markPx ?? null;
      const known = st.known[coin];
      if (!price || !known) continue;
      /* One coin's tests at a time, a beat apart: the page stays answering while they run. */
      pending.current.add(tag);
      setTimeout(() => {
        const card = homeReady(h, { price, szDecimals: known.szDecimals, maxLeverage: known.maxLeverage }, { follows, makerRate, takerRate: practiceFees().taker });
        pending.current.delete(tag);
        setCards((was) => (was[coin]?.basis === basis ? was : { ...was, [coin]: { basis, card } }));
      }, delay);
      delay += 40;
    }
  }, [key, hist, priced, basis, cards, follows, makerRate]);
  const out: Record<string, PresetCard | null | undefined> = {};
  for (const coin of coins) {
    const c = cards[coin];
    out[coin] = c ? c.card : hist[coin] === 'failed' ? null : undefined;
  }
  /* Each month drawn with a few dozen of its closes, the last one the latest. */
  const closes = useMemo(() => {
    const drawn: Record<string, readonly number[]> = {};
    for (const [coin, h] of Object.entries(hist)) {
      if (h === 'failed' || h.bars.length < 2) continue;
      const step = Math.max(1, Math.floor(h.bars.length / CHART_POINTS));
      const picked = h.bars.filter((_, i) => (h.bars.length - 1 - i) % step === 0).map((b) => b.c);
      drawn[coin] = picked;
    }
    return drawn;
  }, [hist]);
  return { cards: out, closes };
}

/* The hero's picture, laid once: a range of seven lines and candles swinging through it — a buy where a candle closes
   down through a line, a sell where it closes up through one. Drawn, not data: no figure on it. */
const ART = (() => {
  const W = 560;
  const top = 34;
  const bottom = 186;
  const lines = Array.from({ length: 7 }, (_, i) => top + ((bottom - top) * i) / 6);
  const n = 56;
  const step = W / n;
  /* Three swings of their own lengths: the price wanders the range and ends in its middle, lines above it and below. */
  const closes = Array.from({ length: n + 1 }, (_, i) => 110 + 34 * Math.sin(i * 0.21 + 0.3) + 15 * Math.sin(i * 0.67 + 2.1) + 6 * Math.sin(i * 1.7 + 0.4));
  const candles = closes.slice(1).map((c, i) => {
    const o = closes[i]!;
    const wick = 4 + 5 * Math.abs(Math.sin(i * 2.17));
    return { x: step * i + step / 2, o, c, hi: Math.min(o, c) - wick, lo: Math.max(o, c) + wick * 0.8 };
  });
  const marks: { x: number; y: number; buy: boolean }[] = [];
  candles.forEach((k) => {
    for (const y of lines.slice(1, -1)) {
      /* Lower on the picture is a lower price: a close moving down the picture crossed a line falling — a buy. */
      if (k.o < y && k.c >= y) marks.push({ x: k.x, y, buy: true });
      else if (k.o > y && k.c <= y) marks.push({ x: k.x, y, buy: false });
    }
  });
  return { W, top, bottom, lines, candles, marks, now: closes[closes.length - 1]! };
})();

/** The grid drawn as it works: its range, its lines, candles swinging through them, a buy at each line the price falls to and a sell at each it rises to. */
function HeroArt() {
  const { W, top, bottom, lines, candles, marks, now } = ART;
  return (
    <svg className={s.heroArt} viewBox={`0 0 ${W} 220`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="bots-hero-band" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#9945ff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#9945ff" stopOpacity="0.03" />
        </linearGradient>
      </defs>
      <rect x="0" y={top} width={W} height={bottom - top} fill="url(#bots-hero-band)" />
      {lines.slice(1, -1).map((y) => (
        <line key={y} x1="0" x2={W} y1={y} y2={y} className={y < now ? s.artSell : s.artBuy} />
      ))}
      <line x1="0" x2={W} y1={top} y2={top} className={s.artEnd} />
      <line x1="0" x2={W} y1={bottom} y2={bottom} className={s.artEnd} />
      <g className={s.artCandles}>
        {candles.map((k) => (
          <g key={k.x} className={k.c <= k.o ? s.artUp : s.artDown}>
            <line x1={k.x} x2={k.x} y1={k.hi} y2={k.lo} />
            <rect x={k.x - 2.8} y={Math.min(k.o, k.c)} width="5.6" height={Math.max(1.5, Math.abs(k.c - k.o))} rx="1" />
          </g>
        ))}
      </g>
      {marks.map((m) => (
        <circle key={`${m.x}:${m.y}`} cx={m.x} cy={m.y} r="3.6" className={m.buy ? s.artBuyDot : s.artSellDot} />
      ))}
      <line x1="0" x2={W} y1={now} y2={now} className={s.artPrice} />
      <circle cx={W - 6} cy={now} r="9" className={s.artNowGlow} />
      <circle cx={W - 6} cy={now} r="4.5" className={s.artNow} />
    </svg>
  );
}

/** A ready grid's month at a glance: its range as a band with its ends, the closes through it, the price now. */
function ReadyChart({ closes, lower, upper }: { closes: readonly number[] | undefined; lower: number | null; upper: number | null }) {
  const w = 240;
  const h = 40;
  if (!closes || closes.length < 2) return <span className={s.readyChart} aria-hidden="true" />;
  const lo = Math.min(...closes, lower ?? Number.POSITIVE_INFINITY);
  const hi = Math.max(...closes, upper ?? Number.NEGATIVE_INFINITY);
  const y = (v: number) => (hi > lo ? 3 + (1 - (v - lo) / (hi - lo)) * (h - 6) : h / 2);
  /* The line stops short of the right edge: the price now stands there as a dot. */
  const x = (i: number) => (i / (closes.length - 1)) * (w - 6);
  const path = closes.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const last = closes[closes.length - 1]!;
  return (
    <span className={s.readyChart} aria-hidden="true">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        {lower !== null && upper !== null && (
          <>
            <rect x="0" y={y(upper)} width={w} height={Math.max(1, y(lower) - y(upper))} className={s.rcBand} />
            <path d={`M0 ${y(upper).toFixed(1)}H${w}M0 ${y(lower).toFixed(1)}H${w}`} className={s.rcEnd} />
          </>
        )}
        <path d={`${path} L${x(closes.length - 1).toFixed(1)} ${h} L0 ${h} Z`} className={s.rcArea} />
        <path d={path} className={s.rcLine} />
      </svg>
      <i className={s.rcNow} style={{ top: `${(y(last) / h) * 100}%` }} />
    </span>
  );
}

/** One coin's ready grid: its range around the price, side and leverage, its grids, its month drawn, and how it did over it. */
function ReadyCard({ coin, card, closes }: { coin: string; card: PresetCard | null | undefined; closes: readonly number[] | undefined }) {
  const tg = useT('grid');
  const f = useFormat();
  const href = useHref();
  const g = card?.grid ?? null;
  const to = card ? readyHref(coin, card) : `${NEW_GRID_PATH}?coin=${encodeURIComponent(coin)}`;
  return (
    <li>
      <a className={s.readyCard} href={href(to)} data-ready={coin} data-wait={card === undefined ? '' : undefined}>
        <span className={s.readyTop}>
        <Coin coin={coin} size={34} />
        <span className={s.readyL}>
          <span className={s.readyName}>
            <b>{coin}</b>
            {card && <SidePill side={card.side} leverage={card.grid.leverage} />}
          </span>
          <span className={s.readySub}>{g && g.lower !== null && g.upper !== null ? `${priceOf(f, g.lower)} – ${priceOf(f, g.upper)} · ${tg('new.grids', { count: Math.max(1, g.prices.length - 1) })}` : card === undefined ? tg('new.testing') : tg('new.preset.month')}</span>
        </span>
        <span className={s.readyR}>
          {card?.test ? (
            <>
              <b className={s[toneOf(card.test.result, 0.00005)]}>{signedShare(f, card.test.result)}</b>
              <small>{tg('new.worst', { share: signedShare(f, card.test.drop, 1) })}</small>
            </>
          ) : card === undefined ? (
            <span className={s.shimmer} aria-hidden="true" />
          ) : null}
        </span>
        <svg className={s.chev} viewBox="0 0 16 16" aria-hidden="true">
          <path d="M6 3.5L10.5 8 6 12.5" />
        </svg>
        </span>
        <ReadyChart closes={closes} lower={g?.lower ?? null} upper={g?.upper ?? null} />
      </a>
    </li>
  );
}

/** The ready grids of the coins without a bot of theirs yet — none where every one has. */
function ReadyGrids({ taken, row }: { taken: (coin: string) => boolean; row: boolean }) {
  const t = useT('bots');
  const tg = useT('grid');
  const coins = HOME_COINS.filter((c) => !taken(c));
  const ready = useReadyGrids(coins);
  if (coins.length === 0) return null;
  return (
    <div className={s.ready} data-row={row ? '' : undefined} data-bots-ready="">
      <div className={s.readyHead}>
        <h3 className={s.h3}>
          {tg('new.ready')}
          <Info label={tg('new.ready')} wide>
            {t('page.readyInfo')}
          </Info>
        </h3>
        <span className={s.readyDays}>
          {tg('new.preset.month')} · {tg('new.days', { count: HOME_DAYS })}
        </span>
      </div>
      <ul className={s.readyList}>
        {coins.map((coin) => (
          <ReadyCard key={coin} coin={coin} card={ready.cards[coin]} closes={ready.closes[coin]} />
        ))}
      </ul>
    </div>
  );
}

type MoreId = 'grid' | 'dca' | 'mm' | 'copy' | 'sentence';

/** The other kinds, each a line: only those that start in this build — never a «soon». */
function MoreBots({ withGrid }: { withGrid: boolean }) {
  const mm = useServerBots((st) => st.mm);
  const t = useT('bots');
  const href = useHref();
  const items: { id: MoreId; title: string; line: string; act: string; href?: string; onClick?: () => void }[] = [];
  if (withGrid) items.push({ id: 'grid', title: t('page.heroTitle'), line: t('page.heroLine'), act: t('page.startBtn'), href: href(NEW_GRID_PATH) });
  /* DCA on its own screen: ready DCAs tested on 30 days, Demo, and 24/7 on RXN's server where it takes starts. */
  items.push({ id: 'dca', title: t('page.cards.dca.title'), line: t('page.cards.dca.line'), act: t('page.startBtn'), href: href(NEW_DCA_PATH) });
  /* The market maker: only where its page is served — it runs on RXN's server alone. */
  if (mm) items.push({ id: 'mm', title: t('newMm.title'), line: t('newMm.cardLine'), act: t('page.startBtn'), href: href(NEW_MM_PATH) });
  /* Copying a strong trader is «Follow» on the Arena's leaders, with the person's own mandate — where the build has it. */
  if (TRADING && FOLLOW && PILOT) items.push({ id: 'copy', title: t('page.cards.copy.title'), line: t('page.cards.copy.line'), act: t('page.startBtn'), href: href(ARENA_PATH) });
  if (SENTENCE) items.push({ id: 'sentence', title: t('page.cards.sentence.title'), line: t('page.cards.sentence.line'), act: t('page.startBtn'), href: href(AUTOPILOT_PATH) });
  const inner = (it: (typeof items)[number]) => (
    <>
      <span className={s.moreIcon} data-kind={it.id}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          {GLYPH[it.id]}
        </svg>
      </span>
      <span className={s.moreWords}>
        <b>{it.title}</b>
        <small>{it.line}</small>
      </span>
      <span className={s.moreAct}>
        {it.act}
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M6 3.5L10.5 8 6 12.5" />
        </svg>
      </span>
    </>
  );
  return (
    <div className={s.more}>
      <h3 className={s.h3}>{t('page.more')}</h3>
      <ul className={s.moreList} data-count={items.length}>
        {items.map((it) => (
          <li key={it.id}>
            {it.href ? (
              <a className={s.moreItem} href={it.href} data-more={it.id}>
                {inner(it)}
              </a>
            ) : (
              <button type="button" className={s.moreItem} onClick={it.onClick} data-more={it.id}>
                {inner(it)}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The bots to start. With none running: an invitation — the grid itself, drawn, with its one orange start, the ready
 * grids of the popular coins beside it, the other kinds under them. With bots: the same starts, quieter, under them.
 */
export function Start({ empty, taken }: { empty: boolean; taken: (coin: string) => boolean }) {
  const t = useT('bots');
  const href = useHref();
  if (!empty)
    return (
      <section className={s.another} id="start" aria-labelledby="bots-start">
        <h2 id="bots-start" className={s.h2}>
          {t('page.startAnother')}
        </h2>
        <ReadyGrids taken={taken} row />
        {TopBots && <TopBots />}
        <MoreBots withGrid />
      </section>
    );
  return (
    <section className={s.welcome} id="start" aria-labelledby="bots-hero" data-bots-empty="">
      <div className={s.welcomeTop}>
        <div className={s.hero}>
          <HeroArt />
          <div className={s.heroWords}>
            <span className={s.heroMark}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                {GLYPH.grid}
              </svg>
            </span>
            <h2 id="bots-hero" className={s.heroTitle}>
              {t('page.heroTitle')}
            </h2>
            <p className={s.heroLine}>{t('page.heroLine')}</p>
            <a className={s.go} href={href(NEW_GRID_PATH)}>
              {t('page.heroGo')}
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 8h9M8.5 4L12.5 8 8.5 12" />
              </svg>
            </a>
          </div>
        </div>
        <ReadyGrids taken={taken} row={false} />
      </div>
      {TopBots && <TopBots />}
      <MoreBots withGrid={false} />
    </section>
  );
}
