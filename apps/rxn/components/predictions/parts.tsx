'use client';

import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { askCents, cents, chanceNote, chancePercent, payoutTimes, type Chance } from '@/lib/predictions/chance';
import { holdTop } from '@/lib/predictions/feed';
import type { PredictionMarket } from '@/lib/predictions/hip4';
import { formatAskPrice, formatAskSub, formatChanceDisplay, formatStakePayout, usePredictPrefs } from '@/lib/predictions/prefs';
import { mergedTop, type Top } from '@/lib/predictions/store';
import type { Words } from '@/lib/predictions/words';
import { Info } from '../Info';
import { levelOf, sideFigure, sidesOf, type SideState } from '@/lib/predictions/sides';
import s from './predictions.module.css';

/** The tab's words in the page's language, for the pure functions that say them (`untilWords`, `chanceNote`…). */
export function useWords(): Words {
  const t = useT('predictions');
  const f = useFormat();
  return useMemo(() => ({ t, f }), [t, f]);
}

/**
 * An outcome's name as the tab says it: a level a venue titles with an arrow or a sign in words — «↑ 120,000» under
 * «What price will Bitcoin hit?» is «Reaches $120,000», «↓ 70,000» «Dips to $70,000»; «> 120,000» of a question asked
 * at one moment «Above $120,000» (`levelOf`). Any other name as the venue gives it. `question` — the event's title.
 */
export function useOutcomeName(question = ''): (label: string) => string {
  const t = useT('predictions');
  return useCallback(
    (label: string) => {
      const level = levelOf(label, question);
      return level ? t(`side.${level.way}`, { price: level.price }) : label;
    },
    [t, question],
  );
}

/**
 * A clock for words that count down: the time now, again every `every` ms. `start` — the moment the server drew the page
 * at: the browser's first drawing says the same words, then the clock runs from the browser's own time.
 */
export function useNow(every = 30_000, start?: number): number {
  const [now, setNow] = useState(() => start ?? Date.now());
  useEffect(() => {
    if (start !== undefined) setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every, start]);
  return now;
}

/** Whether the page stands in the browser: false while the server draws it and in the browser's first drawing, then true. */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

/**
 * The top of each side's book while its row is on screen: held on the socket as it comes into sight and let go a little
 * after it leaves — a long list holds only what the eye sees.
 */
export function useTopsWhileSeen(box: RefObject<HTMLElement | null>, coins: readonly string[], seeded = true): void {
  const key = coins.join(',');
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let leave: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver(([entry]) => {
      if (leave) clearTimeout(leave);
      if (entry?.isIntersecting) setSeen(true);
      else leave = setTimeout(() => setSeen(false), 4_000);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      if (leave) clearTimeout(leave);
    };
  }, [box]);
  useEffect(() => {
    if (!seen || !key) return;
    const releases = key.split(',').map((coin) => holdTop(coin, seeded));
    return () => releases.forEach((release) => release());
  }, [seen, key, seeded]);
}

/**
 * A chance as the one rule reads it (`chance.ts`): a percent, «Thin market», the last trade said as one, or a dash —
 * never a made-up number. With `note`, the rule as it applied behind an «i»; `brief` — «Thin» and the price alone where a row has no room.
 */
export function ChanceFigure({ chance, outcome, className, note = false, now = Date.now(), brief = false }: { chance: Chance; outcome: string; className?: string; note?: boolean; now?: number; brief?: boolean }) {
  const words = useWords();
  const { t } = words;
  const mounted = useMounted();
  const oddsFmt = usePredictPrefs((st) => st.oddsFormat);
  const fmt = mounted ? oddsFmt : 'cents';
  /* The last trade is said as a trade, not as a chance: no one is quoting now. */
  const figure =
    chance.kind === 'mid' || chance.kind === 'day' ? (
      <span className={`${className ?? ''} ${s.num}`}>{fmt === 'decimal' ? formatChanceDisplay(chance.p, 'decimal') : chancePercent(chance.p)}</span>
    ) : chance.kind === 'last' ? (
      <span className={`${s.lastTrade} ${s.num}`} aria-label={brief ? t('side.last', { price: cents(chance.p) }) : undefined}>
        {brief ? cents(chance.p) : t('side.last', { price: cents(chance.p) })}
      </span>
    ) : chance.kind === 'thin' ? (
      <span className={s.thin} aria-label={brief ? t('side.thinMarket') : undefined}>
        {brief ? t('side.thin') : t('side.thinMarket')}
      </span>
    ) : (
      <span className={`${className ?? ''} ${s.dim}`}>—</span>
    );
  if (!note) return figure;
  return (
    <>
      {figure}
      <Info label={t('side.aboutChance')} align="start">
        {chanceNote(chance, outcome, now, words).map((line) => (
          <span key={line} style={{ display: 'block' }}>
            {line}
          </span>
        ))}
      </Info>
    </>
  );
}

/** A day's move of a chance in points: «+4», «−2»; nothing without a price a day ago. */
export function movePoints(now: number | null, dayAgo: number | null): Readonly<{ text: string; up: boolean }> | null {
  if (now === null || dayAgo === null || !(dayAgo > 0)) return null;
  const pts = Math.round((now - dayAgo) * 100);
  if (pts === 0) return null;
  return { text: `${pts > 0 ? '+' : '−'}${Math.abs(pts)}`, up: pts > 0 };
}

/**
 * The price each side of an outcome is bought at now, as the ticket's merged book says it (`mergedTop`): a Yes
 * at the one book's ask, a No at 1 − its bid — the same top the chance reads.
 */
export function asksOf(tops: Readonly<Record<string, Top>>, market: PredictionMarket): Readonly<{ yes: number | null; no: number | null }> {
  const top = mergedTop(tops, market);
  return { yes: top.ask, no: top.bid !== null ? Math.round((1 - top.bid) * 100_000) / 100_000 : null };
}

/** Each side's state by its own ask (`lib/predictions/sides.ts`): its price, «Thin» under it, «Thin» in its place, or a dash. */
export { sidesOf };

/** How long a side waits for its price before it stands with a dash, where it cannot tell whether its book answered. */
export const PRICE_WAIT_MS = 1_500;
/**
 * How long a side waits for its book's first answer: until the book answers no side is «no offers» — a shimmer in the
 * side's own colours stands there. The first screen comes priced from the server and every card in sight asks its book
 * at once, so the wait is a moment; past this, the side says what it has: a shimmer never outlives the load.
 */
export const READ_WAIT_MS = 10_000;

/** Whether an outcome's book has answered yet, either side: its top is in the store, priced or not. */
export const readOf = (tops: Readonly<Record<string, unknown>>, market: Pick<PredictionMarket, 'yes' | 'no'>): boolean => tops[market.yes.coin] !== undefined || tops[market.no.coin] !== undefined;

/**
 * Whether a side with no price yet is still waiting for it. `read` — whether its book has answered (`readOf`): until it
 * has, it waits, for `READ_WAIT_MS` at most; once it has, a side with no price is one no one sells, said at once. A side
 * that cannot tell waits `PRICE_WAIT_MS` after it came, as before.
 */
export function useWaiting(price: number | null, read?: boolean): boolean {
  const [waiting, setWaiting] = useState(true);
  useEffect(() => {
    if (price !== null || read === true || !waiting) return;
    const id = setTimeout(() => setWaiting(false), read === false ? READ_WAIT_MS : PRICE_WAIT_MS);
    return () => clearTimeout(id);
  }, [price, read, waiting]);
  return read !== true && waiting && price === null;
}

/**
 * A side to buy, one button everywhere in the tab: its name and the price it is bought at over the payout for
 * a dollar («1.61x»). Green and red for Yes and No; plain for a name — a team is never «against». Each side by its own
 * ask (`state`, `sideOf`): a side anyone sells keeps its price — on a thin book «Thin» stands where the payout does; only
 * a side at 97¢ or more on a thin book says «Thin» in place of its price; a side no one offers, after a moment's wait,
 * a dash. `said` — its row says «Thin» already (its chance): the button does not say it a second time. A press opens
 * the event, where its book and ticket say the rest. `spoken` — the name a screen reader says where the button shows a
 * short one.
 */
export function SideButton({ name, spoken = name, price, state, said = false, tone, onPick, pressed = false, label, big = false, disabled = false, read, stakeUsd }: { name: string; spoken?: string; price: number | null; state: SideState; said?: boolean; tone: 'yes' | 'no' | 'named'; onPick: () => void; pressed?: boolean; label?: string; big?: boolean; disabled?: boolean; read?: boolean; stakeUsd?: number }) {
  const t = useT('predictions');
  const mounted = useMounted();
  const oddsFmt = usePredictPrefs((st) => st.oddsFormat);
  const fmt = mounted ? oddsFmt : 'cents';
  const waiting = useWaiting(price, read);
  const figure = sideFigure(state, said);
  const priced = figure.price && price !== null;
  /* Before its price comes, a side waits a moment in its own colours — never a dash at once. */
  const wait = state === 'none' && waiting;
  const thin = state === 'thin' || state === 'far';
  const payoutHint = priced && stakeUsd ? formatStakePayout(stakeUsd, price) : null;
  return (
    <button
      type="button"
      className={`${s.side} ${tone === 'yes' ? s.priceYes : tone === 'no' ? s.priceNo : s.priceNamed} ${pressed ? s.priceOn : ''} ${big ? s.sideBig : ''} ${priced || wait ? '' : s.sideQuiet} ${wait ? s.sideLoading : ''}`}
      aria-pressed={pressed}
      aria-busy={wait || undefined}
      aria-label={label ?? t('side.label', { name: spoken, priced: priced ? 'yes' : 'no', price: priced ? askCents(price) : '', times: priced ? payoutTimes(price) : '', thin: thin ? 'yes' : 'no' })}
      title={thin ? t(state === 'far' ? 'side.farTitle' : 'side.thinTitle') : undefined}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onPick();
      }}
    >
      <span className={s.sideTop}>
        <small>{name}</small>
        {/* While the price is read the button keeps its colours and a light passes over it: the figure's room is kept, no grey bar. */}
        {priced ? <span className={`${s.num} ${s.priceIn}`}>{formatAskPrice(price, fmt)}</span> : wait ? <span className={`${s.num} ${s.priceRoom}`} aria-hidden="true">00.0¢</span> : null}
      </span>
      {wait ? (
        <span className={s.sideTimes}>{'\u00a0'}</span>
      ) : figure.under === 'times' && priced ? (
        <span className={`${s.sideTimes} ${s.num}`}>{payoutHint ?? formatAskSub(price, fmt)}</span>
      ) : figure.under === 'thin' ? (
        <span className={`${s.sideTimes} ${s.sideNote}`}>{t('side.thin')}</span>
      ) : state === 'none' ? (
        /* No one sells it: said quietly in words, never a dash where a price stands. */
        <span className={`${s.sideTimes} ${s.sideNote}`}>{t('side.noPrice')}</span>
      ) : (
        <span className={s.sideTimes}>{'\u00a0'}</span>
      )}
    </button>
  );
}
