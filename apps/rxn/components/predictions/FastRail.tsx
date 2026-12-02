'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useT } from '@/i18n/client';
import type { Book } from '@/lib/book/book';
import { askCents, payoutTimes } from '@/lib/predictions/chance';
import { clockWords, priceWords, stripsOf, type Strip } from '@/lib/predictions/fast';
import { holdBook } from '@/lib/predictions/feed';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { underlyingName } from '@/lib/predictions/names';
import { paperBuy } from '@/lib/predictions/paper';
import { OUTCOME_BUY_FEE } from '@/lib/network';
import { sideFigure, type SideState } from '@/lib/predictions/sides';
import { hasBook, usePredictions } from '@/lib/predictions/store';
import { EventArt } from './Art';
import { PerpLine } from './chart/PerpLine';
import { dueWords, Reading, usePerp, usePerpNow } from './Fast';
import { asksOf, readOf, sidesOf, useNow, useTopsWhileSeen, useWaiting, useWords } from './parts';
import type { Open } from './Tile';
import b from './browse.module.css';
import s from './predictions.module.css';

/**
 * The sum a card counts a win for: the ticket's own first sum. Counted only in Demo (`paper`), where the sheet the card
 * opens is the paper ticket and counts with this same function — its figure and the card's are one. The live ticket
 * counts its own way (the account's own fees), so with real money a card says the payout for a dollar instead.
 */
export const CARD_STAKE = 25;

const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Whether the card is on screen: its books and its perp's line are held only then. */
function useSeen(box: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting), { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [box]);
  return seen;
}

/** The time now, again each second — only while the card is on screen: a card out of sight draws nothing anew. */
function useClock(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [on]);
  return now;
}

/** One side's book while its card is on screen: what the ticket itself will fill the sum at. */
function useBookWhile(seen: boolean, coin: string): Book | null {
  const [book, setBook] = useState<Book | null>(null);
  useEffect(() => {
    setBook(null);
    if (!seen) return;
    return holdBook(coin, setBook);
  }, [seen, coin]);
  return book;
}

/**
 * A side on a phone's card: its name and the price it is bought at, large; under them what the ticket's first sum wins
 * at the live book — or the word for why there is no such figure: a thin market, no one selling. Never a bare button.
 */
function CardSide({ name, tone, price, state, book, feeScale, paper, label, onPick, read }: { name: string; tone: 'yes' | 'no'; price: number | null; state: SideState; book: Book | null; feeScale: number | null; paper: boolean; label: string; onPick: () => void; read: boolean }) {
  const t = useT('predictions');
  const p = useT('phone');
  /* Until the side's book answers, a shimmer — never «no one sells» on a first load that is only slow. */
  const waiting = useWaiting(price, read);
  const wait = state === 'none' && waiting;
  const priced = sideFigure(state).price && price !== null;
  const quote = useMemo(() => (paper && priced ? paperBuy(book?.asks ?? null, CARD_STAKE, feeScale, OUTCOME_BUY_FEE) : null), [paper, priced, book, feeScale]);
  const thin = state === 'thin' || state === 'far';
  return (
    <button type="button" className={`${s.cardSide} ${tone === 'yes' ? s.cardSideUp : s.cardSideDown} ${priced || wait ? '' : s.cardSideQuiet} ${wait ? s.sideLoading : ''}`} data-fast-side={tone} aria-label={label} aria-busy={wait || undefined} onClick={onPick}>
      <span className={s.cardSideTop}>
        <b>{name}</b>
        {priced ? <span className={`${s.num} ${s.display} ${s.priceIn}`}>{askCents(price)}</span> : wait ? <span className={`${s.num} ${s.display} ${s.priceRoom}`} aria-hidden="true">00.0¢</span> : null}
      </span>
      <span className={s.cardSideUnder} data-fast-win="">
        {wait ? (
          ' '
        ) : thin ? (
          t('side.thinMarket')
        ) : state === 'none' ? (
          p('predict.noSellers')
        ) : quote && quote.problem === null ? (
          <span className={s.num}>{p('predict.wins', { stake: `$${CARD_STAKE}`, payout: usd(quote.payout) })}</span>
        ) : (
          <span className={s.num}>{payoutTimes(price)}</span>
        )}
      </span>
    </button>
  );
}

/**
 * One market's card: the question due soonest — the time left, the perp's line against the level, the level to beat, the
 * price now and the difference — then Up and Down, large. The market's other questions are chips under them.
 */
function Card({ strip, paper, onOpen, onSide, compact = false }: { strip: Strip; paper: boolean; onOpen: Open; onSide: (event: PredictionEvent, side: 0 | 1) => void; compact?: boolean }) {
  const box = useRef<HTMLElement>(null);
  const seen = useSeen(box);
  const now = useClock(seen);
  const [id, setId] = useState(strip.lead.id);
  const event: PredictionEvent = strip.all.find((e) => e.id === id) ?? strip.lead;
  const market = event.markets[0]!;
  useTopsWhileSeen(box, useMemo(() => [market.yes.coin], [market.yes.coin]));
  useTopsWhileSeen(box, useMemo(() => [market.no.coin], [market.no.coin]), false);
  const tops = usePredictions((st) => st.tops);
  const asks = asksOf(tops, market);
  const sides = sidesOf(asks);
  const yes = useBookWhile(seen && paper, market.yes.coin);
  const no = useBookWhile(seen && paper, market.no.coin);
  const points = usePerp(strip.coin, box);
  const target = event.subject.target!;
  const price = usePerpNow(strip.coin, points);
  const read = readOf(tops, market);
  const diff = price !== null ? price - target : null;
  const name = underlyingName(strip.coin);
  const words = useWords();
  const { t, f } = words;
  return (
    <article ref={box} className={`${s.fastCard} ${compact ? b.compact : ''}`} data-fast-card="" aria-label={`${name} — ${event.title}`}>
      <header className={s.stripHead}>
        <EventArt event={event} size={compact ? 32 : 40} />
        <div className={s.stripWords}>
          <b className={s.display}>{name}</b>
          <button type="button" className={s.stripTitle} onClick={() => onOpen(event)}>
            {event.closesAt !== null ? t('fast.settles', { when: dueWords(event.closesAt, now, f) }) : t('fast.settlesNone')}
          </button>
        </div>
        <div className={s.stripClock}>
          <small>{t('fast.endsIn')}</small>
          <span className={`${s.num} ${s.display} ${compact ? b.compactClock : ''}`}>{event.closesAt !== null ? clockWords(event.closesAt - now, words) : '—'}</span>
        </div>
      </header>
      <div className={s.fastChart}>
        <PerpLine points={points} target={target} height={compact ? 56 : 116} />
      </div>
      <dl className={s.fastFacts}>
        <div>
          <dt>{t('fast.toBeat')}</dt>
          <dd className={s.num}>${priceWords(target)}</dd>
        </div>
        <div>
          <dt>{t('fast.now')}</dt>
          <dd className={s.num}>{price !== null ? `$${priceWords(price)}` : <Reading />}</dd>
        </div>
        <div>
          <dt>{t('fast.difference')}</dt>
          <dd className={`${s.num} ${diff === null ? '' : diff >= 0 ? s.up : s.down}`}>{diff !== null ? `${diff >= 0 ? '+' : '−'}$${priceWords(Math.abs(diff), target)}` : <Reading />}</dd>
        </div>
      </dl>
      <div className={`${s.fastSides} ${compact ? b.compactSides : ''}`}>
        <CardSide name={t('fast.up')} tone="yes" price={asks.yes} state={sides.yes} book={yes} feeScale={market.feeScale} paper={paper} read={read} label={t('fast.upLabel', { market: name, price: priceWords(target) })} onPick={() => onSide(event, 0)} />
        <CardSide name={t('fast.down')} tone="no" price={asks.no} state={sides.no} book={no} feeScale={market.feeScale} paper={paper} read={read} label={t('fast.downLabel', { market: name, price: priceWords(target) })} onPick={() => onSide(event, 1)} />
      </div>
      {!compact && strip.all.length > 1 && (
        <div className={`${s.chips} ${s.stripChips} ${s.fastChips}`} role="group" aria-label={t('fast.questions', { market: name })}>
          {strip.all.slice(0, 12).map((e) => (
            <button key={e.id} type="button" className={`${s.chip} ${e.id === event.id ? s.chipOn : ''}`} aria-pressed={e.id === event.id} onClick={() => setId(e.id)}>
              ${priceWords(e.subject.target!)} · {e.closesAt !== null ? dueWords(e.closesAt, now, f) : ''}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

/**
 * Fast on a phone: one card a market, side by side — a thumb swipes to the next, each stops whole in the
 * screen. Under the row, which card of how many. A side pressed asks for the ticket (`onSide`): the sheet from the foot,
 * over these cards — closing it leaves the person where they were.
 */
export function FastRail({ paper, onOpen, onSide }: { paper: boolean; onOpen: Open; onSide: (event: PredictionEvent, side: 0 | 1) => void }) {
  const events = usePredictions((st) => st.events);
  const status = usePredictions((st) => st.status);
  const dayRead = usePredictions((st) => st.ctxs.size > 0);
  const now = useNow(60_000);
  const strips = useMemo(() => stripsOf(dayRead ? events.filter(hasBook) : events, now), [events, dayRead, now]);
  const rail = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const { t } = useWords();
  const p = useT('phone');
  const count = strips.length;
  /* Which card stands in the screen: the one whose left edge the row's own is nearest to. */
  const onScroll = () => {
    const el = rail.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    const step = first.offsetWidth + 10;
    setAt(Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / step))));
  };
  if (count === 0)
    return (
      <div className={s.strips} aria-busy={events.length === 0 || undefined}>
        {events.length === 0 ? <i className={s.skeleton} style={{ height: 420, borderRadius: 16 }} /> : <p className={s.empty}>{status === 'down' ? t('tab.down') : t('fast.none')}</p>}
      </div>
    );
  return (
    <div className={s.fast}>
      <div ref={rail} className={s.rail} data-fast-rail="" role="group" aria-label={p('predict.rail')} onScroll={onScroll}>
        {strips.map((strip) => (
          <Card key={strip.coin} strip={strip} paper={paper} onOpen={onOpen} onSide={onSide} />
        ))}
      </div>
      {count > 1 && (
        <div className={s.railAt} aria-hidden="true">
          <span className={s.railDots}>
            {strips.slice(0, 8).map((strip, i) => (
              <i key={strip.coin} className={i === Math.min(at, 7) ? s.railDotOn : undefined} />
            ))}
          </span>
          <span className={s.num}>{p('predict.card', { n: String(at + 1), total: String(count) })}</span>
        </div>
      )}
    </div>
  );
}

/** A question's result comes within this of now: the phone's first row holds only these. */
export const FIRST_ROW_MS = 86_400_000;

/**
 * The phone's first row on Events: the markets whose soonest question settles within a day — an hour, a few
 * hours, tonight — each as a compact card: the time left, the perp's last two hours against the level, the level and
 * the price now, Up and Down. A side pressed asks for the ticket at once (`onSide`): from the card to the buy, two taps.
 * «All» opens Fast. Nothing due within a day — no row: the day's event stands first, as before.
 */
export function FastRow({ paper, onOpen, onSide }: { paper: boolean; onOpen: Open; onSide: (event: PredictionEvent, side: 0 | 1) => void }) {
  const events = usePredictions((st) => st.events);
  const dayRead = usePredictions((st) => st.ctxs.size > 0);
  const now = useNow(60_000);
  const strips = useMemo(() => stripsOf(dayRead ? events.filter(hasBook) : events, now).filter((strip) => strip.lead.closesAt !== null && strip.lead.closesAt - now <= FIRST_ROW_MS), [events, dayRead, now]);
  const t = useT('predictions');
  const w = useT('predictBrowse');
  const p = useT('phone');
  if (strips.length === 0) return null;
  return (
    <section className={b.fastRow} aria-label={t('boards.fast')}>
      <div className={b.fastHead}>
        <b className={s.display}>
          {t('boards.fast')}
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M9.2 1L3 9h4.2L6.6 15 13 6.8H8.8z" />
          </svg>
        </b>
        <button type="button" className={b.fastAll} onClick={() => usePredictions.getState().setBoard('fast')}>
          {w('fastAll')}
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M6 3l5 5-5 5" />
          </svg>
        </button>
      </div>
      <div className={s.rail} data-fast-rail="" role="group" aria-label={p('predict.rail')}>
        {strips.map((strip) => (
          <Card key={strip.coin} strip={strip} paper={paper} onOpen={onOpen} onSide={onSide} compact />
        ))}
      </div>
    </section>
  );
}
