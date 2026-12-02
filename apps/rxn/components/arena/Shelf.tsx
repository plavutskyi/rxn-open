'use client';

import { useFormat, useHref } from '@/i18n/client';
import { SHELF } from '@/engine/bot-record';
import type { ShelfCard } from '@/lib/follow/bot-read';
import { botPath, shortAddress } from '@/lib/follow/bot-path';
import { NEW_GRID_PATH } from '@/lib/bots/paths';
import { Info } from '../Info';
import { Coin } from '../bots/Coin';
import { signedShare } from '../bots/fmt';
import { Spark } from './Curve';
import { useArena } from './words';
import s from './arena.module.css';

const toneOf = (v: number) => (Math.abs(v) < 0.00005 ? s.flat : v > 0 ? s.up : s.down);

/** One bot on the shelf: its market, side and leverage, its author; its result after fees and its deepest drop the same size; its curve. Made-up data says so on the card. */
function Card({ card, sample }: { card: ShelfCard; sample: boolean }) {
  const t = useArena();
  const f = useFormat();
  const href = useHref();
  return (
    <li>
      <a className={s.card} href={href(botPath(card.id))} data-shelf-bot={card.id}>
        <span className={s.cardTop}>
          <Coin coin={card.coin} size={34} />
          <span className={s.cardName}>
            <b>{t('name', { coin: card.coin })}</b>
            <small>{card.author === null ? t('byRxn') : t('by', { who: shortAddress(card.author) })}</small>
          </span>
          <span className={s.pill} data-side={card.side}>
            {t('side', { side: card.side })} {card.leverage}×
          </span>
        </span>
        {sample ? (
          <span className={s.pill} data-example="" data-shelf-sample="">
            {t('sample')}
          </span>
        ) : null}
        <dl className={s.cardFigures}>
          <div>
            <dt>{t('result')}</dt>
            <dd className={toneOf(card.netShare)}>{signedShare(f, card.netShare)}</dd>
          </div>
          <div>
            <dt>{t('drop')}</dt>
            <dd className={card.dropShare > 0.00005 ? s.down : s.flat}>{signedShare(f, -card.dropShare)}</dd>
          </div>
        </dl>
        <Spark points={card.curve} id={`spark-${card.id}`} />
        <span className={s.cardFoot}>
          <span>{t('cardTrades', { trades: card.trades })}</span>
          <span>{t('cardDays', { days: Math.max(1, card.days) })}</span>
        </span>
      </a>
    </li>
  );
}

/* The example's picture: a range of lines and a price swinging through it — drawn, not data: no figure on it. */
const ART = (() => {
  const w = 600;
  const h = 64;
  const lines = [10, 22, 34, 46, 58];
  const path = Array.from({ length: 61 }, (_, i) => {
    const x = (i / 60) * w;
    const y = 34 + 18 * Math.sin(i * 0.31) + 6 * Math.sin(i * 0.97 + 1);
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
  return { w, h, lines, path };
})();

/**
 * The shelf with no bot on it yet: one example of what a card shows — marked so, no figure on it, no promise of a place
 * here (RXN lists the bots) — and the way to run a grid of one's own.
 */
function Example() {
  const t = useArena();
  const href = useHref();
  return (
    <li>
      <div className={s.card} data-shelf-example="">
        <span className={s.cardTop}>
          <Coin coin="BTC" size={34} />
          <span className={s.cardName}>
            <b>{t('exampleTitle')}</b>
            <small>{t('name', { coin: 'BTC' })}</small>
          </span>
          <span className={s.pill} data-example="">
            {t('example')}
          </span>
        </span>
        <svg className={s.exampleArt} viewBox={`0 0 ${ART.w} ${ART.h}`} preserveAspectRatio="none" aria-hidden="true">
          {ART.lines.map((y) => (
            <line key={y} x1="0" x2={ART.w} y1={y} y2={y} className={s.chartZero} />
          ))}
          <path d={ART.path} className={s.chartLine} data-tone="flat" />
        </svg>
        <p className={s.exampleLine}>{t('exampleLine', { fills: SHELF.minFills })}</p>
        <a className={s.exampleGo} href={href(NEW_GRID_PATH)}>
          {t('exampleGo')}
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M3 8h9M8.5 4L12.5 8 8.5 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </div>
    </li>
  );
}

/**
 * The shelf of top bots: each bot a card, best first as the engine ranks them (`engine/bot-record.ts` `shelfOf`); with
 * none on it, one example card marked «Example» — never a row of zeros. `title` — the heading's own words (Top bots, More bots).
 */
export function Shelf({ cards, title, id = 'top-bots', sample = false }: { cards: readonly ShelfCard[]; title?: string; id?: string; sample?: boolean }) {
  const t = useArena();
  const heading = title ?? t('shelf');
  return (
    <section className={s.shelf} id={id} aria-labelledby={`${id}-title`} data-shelf={cards.length}>
      <div className={s.shelfHead}>
        <h2 id={`${id}-title`} className={s.h2}>
          {heading}
        </h2>
        <Info label={heading} wide>
          {t('shelfAbout', { fills: SHELF.minFills })}
        </Info>
      </div>
      <ul className={s.cards}>{cards.length > 0 ? cards.map((card) => <Card key={card.id} card={card} sample={sample} />) : <Example />}</ul>
    </section>
  );
}
