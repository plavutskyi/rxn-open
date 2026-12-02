'use client';

import { useMemo, useRef, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useT } from '@/i18n/client';
import { formatUsdCompact } from '@/lib/market/hyperliquid';
import { SHELF2 } from '@/lib/network';
import { useAggStatus, usePredictions2 } from '@/lib/predictions/agg-feed';
import { buyVenuesOf } from '@/lib/predictions/agg-money';
import { venueName } from '@/lib/predictions/agg-event';
import { venuesInOrder, viewOnly } from '@/lib/predict-browse/names';
import { outcomeArt } from '@/lib/predictions/art';
import { chanceValue } from '@/lib/predictions/chance';
import { namedSides, type PredictionEvent } from '@/lib/predictions/hip4';
import { isLive, listChance, rankedMarkets, takeable, timeWords, untilWords, usePredictions } from '@/lib/predictions/store';
import { EventArt, TeamMark } from './Art';
import { asksOf, ChanceFigure, readOf, SideButton, sidesOf, useMounted, useTopsWhileSeen, useWaiting, useWords } from './parts';
import { buttonName, useSideName } from './sideName';
import { VenueMark } from './Venue';
import b from './browse.module.css';
import s from './predictions.module.css';

/**
 * Whether no venue of an event lets RXN buy: its card says «View only» where the buttons stand. `open` — the
 * venues a buy fills on here (`useBuyVenues`): the ticket's own rule, so the card and the event page say the same.
 */
export const isViewOnly = (event: Pick<PredictionEvent, 'agg'>, open: readonly string[] | null = null): boolean => viewOnly(event.agg?.venues, open);

/** The venues a buy fills on here, as the AGG status names them (with the money switch); null otherwise. */
export function useBuyVenues(): readonly string[] | null {
  const status = useAggStatus((st) => st.status);
  return useMemo(() => buyVenuesOf(status), [status]);
}

/** The quiet mark of an event RXN cannot buy: where its buttons would stand, the same height, nothing to press. */
export function ViewOnly({ event, className = '' }: { event: Pick<PredictionEvent, 'agg'>; className?: string }) {
  const t = useT('predictBrowse');
  const venues = venuesInOrder(event.agg?.venues ?? []).map(venueName).join(', ');
  return (
    <p className={`${b.viewOnly} ${className}`} data-view-only="" title={t('viewOnlyTitle', { venues })}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z" />
        <circle cx="8" cy="8" r="2" />
      </svg>
      {t('viewOnly')}
      <span className="sr-only">{` — ${t('viewOnlyTitle', { venues })}`}</span>
    </p>
  );
}

/** Opens an event's page; with a leg and a side, on that choice with its ticket (`sheet` — on a phone, its sheet). */
export type Open = (event: PredictionEvent, choice?: Readonly<{ leg: number; side: 0 | 1 }>) => void;

/** The tops of an event's first sides, only these: a top moving elsewhere does not draw this card again. */
function useEventTops(coins: readonly string[]) {
  const tops = usePredictions(useShallow((st) => Object.fromEntries(coins.map((c) => [c, st.tops[c]]).filter(([, v]) => v !== undefined))));
  const lasts = usePredictions(useShallow((st) => Object.fromEntries(coins.map((c) => [c, st.lasts[c]]).filter(([, v]) => v !== undefined))));
  return { tops, lasts };
}

/** A side's price or none, as the card reads it. */
type Asks = Readonly<{ yes: number | null; no: number | null }>;
const unpriced = (asks: Asks) => asks.yes === null && asks.no === null;

/**
 * A row's two sides — or, once a moment's wait for them is over and no one sells either, «No price yet» said quietly in
 * their place: never two buttons of dashes.
 */
function Pair({ asks, read, children }: { asks: Asks; read?: boolean; children: ReactNode }) {
  const t = useT('predictions');
  const waiting = useWaiting(asks.yes ?? asks.no, read);
  return unpriced(asks) && !waiting ? <span className={s.pairNoPrice}>{t('card.noPrice')}</span> : <>{children}</>;
}

/**
 * What a card shows of an event: a lone Yes-or-No outcome — its chance and its two sides; two names (a match, Over and
 * Under) — each name a line of its own; a question — its `lines` likeliest outcomes, each its chance and its Yes and No.
 */
export function TileBody({ event, onOpen, lines = 2, big = false }: { event: PredictionEvent; onOpen: Open; lines?: number; big?: boolean }) {
  const coins = useMemo(() => event.markets.filter((m) => !m.fallback).flatMap((m) => [m.yes.coin, m.no.coin]), [event]);
  const state = useEventTops(coins);
  const t = useT('predictions');
  const named = useSideName(event.title);
  /* No venue here lets RXN buy it: the chance, and «View only» where the buttons would stand. */
  const look = isViewOnly(event, useBuyVenues());
  const pick = (leg: number, side: 0 | 1) => onOpen(event, { leg, side });
  /*
   * A row with no price — no chance to read and no one selling either side — is not drawn: no empty strip. A
   * card left with none says «No price yet» once a moment's wait for its tops is over.
   */
  const ranked = event.kind === 'multi' ? rankedMarkets(event, state, true).filter((r) => takeable(r) && (r.chance.kind !== 'none' || !unpriced(asksOf(state.tops, r.market)))).slice(0, lines) : [];
  const lone = event.kind === 'binary' && event.markets[0] ? event.markets[0] : null;
  const empty = lone ? listChance(state, lone).kind === 'none' && unpriced(asksOf(state.tops, lone)) : ranked.length === 0;
  /* The card's books all answered, or not yet: until they have, no «No price yet» — a slow first load is no empty book. */
  const waiting = useWaiting(empty ? null : 1, coins.every((c) => state.tops[c] !== undefined));
  if (event.markets.length === 0) return null;
  if (empty && !waiting) return <p className={`${s.tileNoPrice} ${b.body}`}>{t('card.noPrice')}</p>;

  if (event.kind === 'binary') {
    const market = event.markets[0]!;
    const asks = asksOf(state.tops, market);
    const sides = sidesOf(asks);
    const chance = listChance(state, market);
    /* The chance says «Thin market» already: the buttons do not say it again (`said`). */
    const said = chance.kind === 'thin';
    if (namedSides(market)) {
      /* Two names: each its own line, its chance as the share of the first side's middle. */
      const p = chanceValue(chance);
      const teams = event.subject.teams;
      return (
        <div className={`${s.tileLines} ${b.body}`}>
          {([0, 1] as const).map((n) => {
            const side = n === 0 ? market.yes : market.no;
            /* A side named by the team's short name reads as the team; Over and Under in the page's words. */
            const full = teams && (side.label === event.subject.short[n] || side.label === teams[n]) ? teams[n]! : named(side.label);
            const mono = teams?.includes(full) ? outcomeArt(event, { label: full, fallback: false }) : null;
            return (
              <div key={n} className={`${s.tileLine} ${look ? b.rowView : ''}`}>
                <span className={s.tileName}>
                  {mono && <TeamMark mono={mono} size={big ? 26 : 22} />}
                  <span className={s.tileWords}>
                    <span className={s.tileLabel}>{full}</span>
                  </span>
                </span>
                <span className={`${s.tilePct} ${s.num}`}>{p !== null ? `${Math.round((n === 0 ? p : 1 - p) * 100)}%` : ''}</span>
                {!look && <SideButton read={readOf(state.tops, market)} name={buttonName(event, side.label, named)} price={n === 0 ? asks.yes : asks.no} state={n === 0 ? sides.yes : sides.no} tone="named" spoken={full} onPick={() => pick(0, n)} />}
              </div>
            );
          })}
          {look && <ViewOnly event={event} />}
        </div>
      );
    }
    return (
      <div className={`${s.tileBinary} ${b.body}`}>
        <div className={s.tileChance}>
          {chance.kind === 'none' ? (
            <small>{t('card.noTrades')}</small>
          ) : (
            <>
              <ChanceFigure chance={chance} outcome={market.yes.label} className={`${s.tileBigPct} ${s.display}`} />
              {(chance.kind === 'mid' || chance.kind === 'day') && <small>{t('card.chance')}</small>}
            </>
          )}
        </div>
        {look ? (
          <ViewOnly event={event} />
        ) : (
          <div className={s.tileSides}>
            <Pair asks={asks} read={readOf(state.tops, market)}>
              <SideButton read={readOf(state.tops, market)} name={t('side.yes')} price={asks.yes} state={sides.yes} said={said} tone="yes" onPick={() => pick(0, 0)} />
              <SideButton read={readOf(state.tops, market)} name={t('side.no')} price={asks.no} state={sides.no} said={said} tone="no" onPick={() => pick(0, 1)} />
            </Pair>
          </div>
        )}
      </div>
    );
  }

  /*
   * A question whose card holds one row — AGG's list carries the lead market only, «+N more» in the foot — is drawn as a
   * lone outcome: its name and chance large, Yes and No under them. Never one small row under an empty strip.
   */
  const only = ranked.length === 1 ? ranked[0]! : null;
  if (only) {
    const { market, index, chance } = only;
    const asks = asksOf(state.tops, market);
    const sides = sidesOf(asks);
    const mono = outcomeArt(event, market);
    const name = named(market.label);
    const said = chance.kind === 'thin';
    /* The outcomes the card does not show, under the name: the foot keeps one line on a phone. */
    const more = moreOf(event, 1);
    return (
      <div className={`${s.tileBinary} ${b.body}`}>
        <div className={b.loneHead}>
          <span className={b.loneName}>
            {mono && <TeamMark mono={mono} size={big ? 26 : 22} />}
            <span className={b.loneWords}>
              <span>{name}</span>
              {more > 0 && <small className={`${s.tileMore} ${b.loneMore}`}>{t('card.more', { n: String(more) })}</small>}
            </span>
          </span>
          <span className={b.lonePct}>
            {chance.kind === 'none' ? <small>{t('card.noTrades')}</small> : <ChanceFigure chance={chance} outcome={name} className={`${s.tileBigPct} ${s.display}`} />}
          </span>
        </div>
        {look ? (
          <ViewOnly event={event} />
        ) : (
          <div className={s.tileSides}>
            <Pair asks={asks} read={readOf(state.tops, market)}>
              <SideButton read={readOf(state.tops, market)} name={t('side.yes')} price={asks.yes} state={sides.yes} said={said} tone="yes" label={t('side.yesOn', { outcome: name })} onPick={() => pick(index, 0)} />
              <SideButton read={readOf(state.tops, market)} name={t('side.no')} price={asks.no} state={sides.no} said={said} tone="no" label={t('side.noOn', { outcome: name })} onPick={() => pick(index, 1)} />
            </Pair>
          </div>
        )}
      </div>
    );
  }

  /*
   * Every row's book answered and no one sells any side: the chances stand, the empty column of sides is not drawn, and
   * «No price yet» is said once under them — never the same words on every row.
   */
  const silent = ranked.length > 1 && ranked.every((r) => readOf(state.tops, r.market) && unpriced(asksOf(state.tops, r.market)));
  return (
    <div className={`${s.tileLines} ${s.tileAsk} ${b.body}`}>
      {ranked.map(({ market, index, chance }) => {
        const asks = asksOf(state.tops, market);
        const sides = sidesOf(asks);
        const mono = outcomeArt(event, market);
        const name = named(market.label);
        /*
         * A thin market's «Thin» stands under the name, never taking the name's room; the buttons do not say it again. On
         * a phone every row's chance stands there (`tileUnder`): the name keeps the width for «San Francisco / 49ers».
         */
        const said = chance.kind === 'thin';
        return (
          <div key={market.outcome} className={`${s.tileLine} ${said ? s.tileLineSaid : ''} ${look ? b.rowView : ''}`}>
            <span className={s.tileName}>
              {mono && <TeamMark mono={mono} size={big ? 26 : 22} />}
              <span className={s.tileWords}>
                <span className={s.tileLabel}>{name}</span>
                {chance.kind !== 'none' && (
                  <span className={`${s.tileUnder} ${s.num} ${said ? s.tileUnderSaid : ''}`}>
                    <ChanceFigure chance={chance} outcome={name} brief />
                  </span>
                )}
              </span>
            </span>
            {!said && <span className={`${s.tilePct} ${s.num}`}>{chance.kind !== 'none' && <ChanceFigure chance={chance} outcome={name} brief />}</span>}
            {!look && !silent && (
              <span className={s.tilePair}>
                <Pair asks={asks} read={readOf(state.tops, market)}>
                  <SideButton read={readOf(state.tops, market)} name={t('side.yes')} price={asks.yes} state={sides.yes} said={said} tone="yes" label={t('side.yesOn', { outcome: name })} onPick={() => pick(index, 0)} />
                  <SideButton read={readOf(state.tops, market)} name={t('side.no')} price={asks.no} state={sides.no} said={said} tone="no" label={t('side.noOn', { outcome: name })} onPick={() => pick(index, 1)} />
                </Pair>
              </span>
            )}
          </div>
        );
      })}
      {look && <ViewOnly event={event} />}
      {!look && silent && (
        <p className={s.pairNoPrice} data-testid="tile-no-sellers">
          {t('card.noPrice')}
        </p>
      )}
    </div>
  );
}

/** A star that keeps an event among the person's Saved, in this browser. */
export function SaveStar({ id, title }: { id: string; title: string }) {
  /* Saved in this browser: the server's page and the browser's first drawing say nothing of it, then it shows. */
  const mounted = useMounted();
  const on = usePredictions((st) => st.saved.has(id)) && mounted;
  const t = useT('predictions');
  return (
    <button type="button" className={`${s.star} ${on ? s.starOn : ''}`} aria-pressed={on} aria-label={on ? t('browse.unsave', { title }) : t('browse.save', { title })} onClick={() => usePredictions.getState().toggleSaved(id)}>
      <svg viewBox="0 0 16 16" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
      </svg>
    </button>
  );
}

/** How many outcomes a question has beyond the `shown` its card draws; an AGG card holds its lead market only, as AGG counts them. */
function moreOf(event: PredictionEvent, shown: number): number {
  const total = event.agg ? Math.max(event.agg.marketCount, event.markets.length) : event.markets.filter((m) => !m.fallback).length;
  return event.kind === 'multi' ? total - Math.min(shown, event.markets.length) : 0;
}

/** The foot of a card: the day's volume, the next moment, and how many outcomes more a question has. */
export function TileFoot({ event, now, shown = 2 }: { event: PredictionEvent; now: number; shown?: number }) {
  const more = moreOf(event, shown);
  const words = useWords();
  const { t } = words;
  const v2 = usePredictions2();
  /* A contest's start in the reader's own clock is the browser's to say; until it stands, the time left. */
  const mounted = useMounted();
  const when = mounted || event.startsAt === null || event.startsAt <= now ? timeWords(event, now, words) : t('time.starts', { when: untilWords(event.startsAt, now, words) });
  /* Where it trades — one mark, first on every card — shown when two shelves or direct Polymarket is active. */
  const pmActive = usePredictions((st) => st.pm.length > 0);
  const mark = v2 && SHELF2;
  const isPm = Boolean(event.pm);
  return (
    <span className={`${s.tileFoot} ${mark ? s.tileFootV2 : ''}`}>
      {mark && <VenueMark event={event} />}
      {!mark && pmActive && <span className={isPm ? s.pmTag : s.hlTag}>{isPm ? 'PM' : 'HL'}</span>}
      <span className={s.num}>{event.volume !== null && event.volume > 0 ? t('card.volume', { volume: formatUsdCompact(event.volume) }) : t('card.new')}</span>
      <span className={`${s.num} ${isLive(event, now) ? s.live : ''}`} suppressHydrationWarning>
        {when}
      </span>
      {more > 0 && <span className={`${s.tileMore} ${b.footMore}`}>{t('card.more', { n: String(more) })}</span>}
      {/* Where an AGG event trades, quietly: Hyperliquid's own say nothing. */}
      {!v2 && event.agg && <span className={s.dim}>{venueName(venuesInOrder(event.agg.venues)[0] ?? '') || event.subject.source}</span>}
    </span>
  );
}

/**
 * One event in the grid: its picture, its question, its likeliest outcomes with their Yes and No — a press on
 * a side opens the event on that side, with its ticket; anywhere else opens the event. The tops are held while it is on
 * screen.
 */
export function Tile({ event, now, onOpen }: { event: PredictionEvent; now: number; onOpen: Open }) {
  const box = useRef<HTMLElement>(null);
  /* Both sides of each outcome (`asksOf`): the Yes sides read at once, the No sides from the socket alone. */
  const coins = useMemo(() => event.markets.filter((m) => !m.fallback).map((m) => m.yes.coin), [event]);
  const noCoins = useMemo(() => event.markets.filter((m) => !m.fallback).map((m) => m.no.coin), [event]);
  useTopsWhileSeen(box, coins);
  useTopsWhileSeen(box, noCoins, false);
  const t = useT('predictions');
  return (
    <article ref={box} className={`${s.tile} ${b.card}`} aria-label={event.title}>
      <div className={s.tileTop}>
        <button type="button" className={s.tileHead} onClick={() => onOpen(event)}>
          <EventArt event={event} size={44} />
          <span className={s.tileTitle}>{event.title}</span>
        </button>
        <SaveStar id={event.id} title={event.title} />
      </div>
      <TileBody event={event} onOpen={onOpen} />
      <button type="button" className={`${s.tileFootButton} ${b.foot}`} onClick={() => onOpen(event)} aria-label={t('browse.openTitle', { title: event.title })}>
        <TileFoot event={event} now={now} />
      </button>
    </article>
  );
}
