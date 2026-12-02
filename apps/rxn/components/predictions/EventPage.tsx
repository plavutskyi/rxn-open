'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useT } from '@/i18n/client';
import type { Book } from '@/lib/book/book';
import { formatUsdCompact } from '@/lib/market/hyperliquid';
import { SHELF2 } from '@/lib/network';
import { oneEach, onShelf } from '@/lib/predict-browse/feed';
import { outcomeArt, sceneOf } from '@/lib/predictions/art';
import { cents, chanceRank, chanceValue, tenthsOf } from '@/lib/predictions/chance';
import { spanOf, type Outcome } from '@/lib/predictions/chart/river';
import { holdBook, holdTop, holdTrades, readHistory } from '@/lib/predictions/feed';
import { venueName } from '@/lib/predictions/agg-event';
import { usePredictions2 } from '@/lib/predictions/agg-feed';
import { className, namedSides, type PredictionEvent, type PredictionMarket } from '@/lib/predictions/hip4';
import { usePredictEvent } from '@/lib/predictions/event/client';
import { hasBook, listChance, mergedTop, rankedMarkets, settledLead, takeable, untilWords, usePredictions } from '@/lib/predictions/store';
import { Info } from '../Info';
import { EventArt, TeamMark } from './Art';
import { OUTCOME_COLOURS } from './chart/canvas';
import { ProbabilityRiver } from './chart/ProbabilityRiver';
import { asksOf, ChanceFigure, readOf, SideButton, sidesOf, useWords } from './parts';
import { buttonName, useSideName } from './sideName';
import { EmbedAction } from './Embed';
import { BookModeToggle, DepthHistogram } from './DualOrderbook';
import { BOTS } from './ladder-door';
import { hlMarkets } from '@/lib/predictions/bots/hl';
import { usePredictDayPlan } from '@/lib/predictions/day-plan';
import { SaveStar, type Open } from './Tile';
import { leaveEvent } from './link';
import { VenueMark } from './Venue';
import { AlertBell, EventAlerts } from './event/Alerts';
import { Hedge } from './event/Hedge';
import { NewsLine } from './event/NewsLine';
import { EventPosition } from './event/Position';
import s from './predictions.module.css';

/** How many levels a side of each book shows. */
const LEVELS = 6;

/** A moment in UTC as the rules write it, in the reader's words: «Nov 2, 06:00» (the message adds «UTC»). */
const UTC_MOMENT: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };

/** A side's whole book while the tab with it is open. */
function useBook(coin: string): Book | null {
  const [book, setBook] = useState<Book | null>(null);
  useEffect(() => {
    setBook(null);
    return holdBook(coin, setBook);
  }, [coin]);
  return book;
}

/**
 * One side's book: its asks above the spread, its bids below, in tenths of a cent and shares, depth as a quiet bar. The
 * side's name is green and red for Yes and No, plain for a team's (`tone` null).
 */
function SideBook({ name, book, tone, named = true }: { name: string; book: Book | null; tone: 'yes' | 'no' | null; named?: boolean }) {
  const asks = tenthsOf(book?.asks ?? [], 'ask').slice(0, LEVELS);
  const bids = tenthsOf(book?.bids ?? [], 'bid').slice(0, LEVELS);
  const most = Math.max(1, ...asks.map((l) => l.size), ...bids.map((l) => l.size));
  let total = 0;
  const askRows = asks.map((l) => ({ ...l, total: (total += l.size) })).reverse();
  total = 0;
  const bidRows = bids.map((l) => ({ ...l, total: (total += l.size) }));
  /* The spread between the rows as shown: the first ask row's tenth over the first bid row's. */
  const spread = asks[0] && bids[0] ? asks[0].price - bids[0].price : null;
  const t = useT('predictions');
  return (
    <div className={s.book}>
      <div className={s.bookName}>
        <span className={tone === 'yes' ? s.up : tone === 'no' ? s.down : undefined}>{named ? name : ''}</span>
        <span className={`${s.dim} ${s.num}`}>{asks[0] ? t('book.buyAt', { price: cents(asks[0].price) }) : ''}</span>
      </div>
      <div className={s.bookHead}>
        <span>{t('book.price')}</span>
        <span>{t('book.shares')}</span>
        <span>{t('book.total')}</span>
      </div>
      {askRows.map((l) => (
        <div key={`a${l.price}`} className={`${s.bookRow} ${s.bookAsk}`}>
          <i style={{ width: `${(l.size / most) * 100}%` }} />
          <span className={s.num}>{cents(l.price)}</span>
          <span className={s.num}>{l.size.toLocaleString('en-US')}</span>
          <span className={`${s.num} ${s.dim}`}>{l.total.toLocaleString('en-US')}</span>
        </div>
      ))}
      <div className={s.spread}>
        <span>{t('book.spread')}</span>
        <span className={s.num}>{spread !== null ? cents(spread) : book ? t('book.noQuotes') : '—'}</span>
      </div>
      {bidRows.map((l) => (
        <div key={`b${l.price}`} className={`${s.bookRow} ${s.bookBid}`}>
          <i style={{ width: `${(l.size / most) * 100}%` }} />
          <span className={s.num}>{cents(l.price)}</span>
          <span className={s.num}>{l.size.toLocaleString('en-US')}</span>
          <span className={`${s.num} ${s.dim}`}>{l.total.toLocaleString('en-US')}</span>
        </div>
      ))}
    </div>
  );
}

/** Yes and No of one outcome side by side — with Book/Depth visual switcher; on a phone one at a time, in tabs. */
function Books({ market, phone }: { market: PredictionMarket; phone: boolean }) {
  const yes = useBook(market.yes.coin);
  const no = useBook(market.no.coin);
  const [tab, setTab] = useState<0 | 1>(0);
  const [view, setView] = useState<'ladder' | 'depth'>('ladder');
  const t = useT('predictions');
  /* «Yes», «No», «Draw» in the page's language over each book. */
  const say = useSideName();
  const tone = (n: 0 | 1) => (namedSides(market) ? null : n === 0 ? 'yes' : 'no');
  useEffect(() => {
    const releases = [holdTrades(market.yes.coin), holdTrades(market.no.coin)];
    return () => releases.forEach((release) => release());
  }, [market.yes.coin, market.no.coin]);
  const modeBar = (
    <div className={s.bookModeRow}>
      <BookModeToggle mode={view} onChange={setView} />
    </div>
  );
  if (phone)
    return (
      <>
        <div className={s.bookPhoneHead}>
          <div className={s.tabs} role="tablist" aria-label={t('book.label')}>
            {([0, 1] as const).map((n) => (
              <button key={n} type="button" role="tab" aria-selected={tab === n} className={s.tab} onClick={() => setTab(n)}>
                {say(n === 0 ? market.yes.label : market.no.label)}
              </button>
            ))}
          </div>
          <BookModeToggle mode={view} onChange={setView} />
        </div>
        {view === 'depth' ? (
          <DepthHistogram book={tab === 0 ? yes : no} label={say(tab === 0 ? market.yes.label : market.no.label)} />
        ) : (
          <SideBook name={say(tab === 0 ? market.yes.label : market.no.label)} book={tab === 0 ? yes : no} tone={tone(tab)} named={false} />
        )}
      </>
    );
  return (
    <>
      {modeBar}
      {view === 'depth' ? (
        <div className={s.books}>
          <DepthHistogram book={yes} label={say(market.yes.label)} />
          <DepthHistogram book={no} label={say(market.no.label)} />
        </div>
      ) : (
        <div className={s.books}>
          <SideBook name={say(market.yes.label)} book={yes} tone={tone(0)} />
          <SideBook name={say(market.no.label)} book={no} tone={tone(1)} />
        </div>
      )}
    </>
  );
}

/** The outcomes the river draws: a lone outcome's first side; a question's four likeliest — the same order as its colours. */
function riverMarkets(event: PredictionEvent, state: Parameters<typeof rankedMarkets>[1]): readonly PredictionMarket[] {
  return event.kind === 'binary' ? [event.markets[0]!] : rankedMarkets(event, state, true).filter((r) => !r.market.fallback).slice(0, 4).map((r) => r.market);
}

export type RiverSpan = '6h' | '1d' | '3d' | 'all';
const RIVER_SPAN_MS: Readonly<Record<RiverSpan, number | null>> = {
  '6h': 6 * 3_600_000,
  '1d': 24 * 3_600_000,
  '3d': 3 * 24 * 3_600_000,
  all: null,
};

/** The river's lines: a lone outcome's first side; a question's four likeliest outcomes — each its week and its book now. */
export function useRiver(event: PredictionEvent, range: RiverSpan = 'all'): readonly Outcome[] {
  const tops = usePredictions((st) => st.tops);
  const lasts = usePredictions((st) => st.lasts);
  const history = usePredictions((st) => st.history);
  const named = useSideName(event.title);
  const markets = riverMarkets(event, { tops, lasts });
  const key = markets.map((m) => m.yes.coin).join(',');
  useEffect(() => {
    for (const coin of key.split(',')) if (coin) void readHistory(coin);
  }, [key]);
  return useMemo(
    () => {
      const spanMs = RIVER_SPAN_MS[range];
      const now = Date.now();
      return markets.map((m) => {
        /* The line's reading at its end: the one book the chance and the buttons read (`mergedTop`). */
        const top = mergedTop(tops, m);
        const raw = history[m.yes.coin] ?? [];
        const liveMid = top.bid !== null && top.ask !== null && top.ask - top.bid <= 0.1 ? (top.bid + top.ask) / 2 : m.mid;
        /* While hourly candles load (or for active markets with prevDay + liveMid), draw a clean 24h baseline instead of «No trades yet». */
        const base =
          raw.length >= 2
            ? raw
            : m.prevDay !== null && liveMid !== null
              ? [
                  { t: now - 24 * 3_600_000, p: m.prevDay },
                  { t: now, p: liveMid },
                ]
              : raw;
        const points = spanMs !== null && base.length > 2 ? base.filter((pt) => pt.t >= now - spanMs) : base;
        return { id: m.yes.coin, label: event.kind === 'binary' ? named(m.yes.label) : named(m.label), points: points.length >= 2 ? points : base, bid: top.bid, ask: top.ask };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, history, tops, event.kind, named, range],
  );
}

/**
 * The event's outcomes, the likeliest first and «Other» last: each its picture — a team's monogram, else its line's
 * colour on the chart — its name over its chance as a bar, and its Yes and No to buy. A lone outcome of two names: each
 * name a line with its one side.
 */
function Outcomes({ event, now }: { event: PredictionEvent; now: number }) {
  const tops = usePredictions((st) => st.tops);
  const lasts = usePredictions((st) => st.lasts);
  const leg = usePredictions((st) => st.leg);
  const side = usePredictions((st) => st.side);
  /* Every outcome's top while the page is open — the bars, the chances and the prices read it. */
  const coins = event.markets.flatMap((m) => [m.yes.coin, m.no.coin]).join(',');
  useEffect(() => {
    const releases = coins.split(',').map((coin) => holdTop(coin));
    return () => releases.forEach((release) => release());
  }, [coins]);
  const colours = new Map(riverMarkets(event, { tops, lasts }).map((m, i) => [m.yes.coin, OUTCOME_COLOURS[i]!] as const));
  const choose = (index: number, n: 0 | 1) => usePredictions.getState().openTicket(event.id, index, n);
  const t = useT('predictions');
  const named = useSideName(event.title);

  if (event.kind === 'binary') {
    const market = event.markets[0]!;
    if (!namedSides(market)) return null;
    const p = chanceValue(listChance({ tops, lasts }, market));
    const asks = asksOf(tops, market);
    const sides = sidesOf(asks);
    const teams = event.subject.teams;
    return (
      <div className={s.legs}>
        {([0, 1] as const).map((n) => {
          const own = n === 0 ? market.yes : market.no;
          const full = teams && (own.label === event.subject.short[n] || own.label === teams[n]) ? teams[n]! : own.label;
          const mono = teams?.includes(full) ? outcomeArt(event, { label: full, fallback: false }) : null;
          const share = p !== null ? (n === 0 ? p : 1 - p) : null;
          return (
            <div key={n} className={`${s.leg} ${s.legOne} ${side === n ? s.legOn : ''}`}>
              <span className={s.legArt}>{mono ? <TeamMark mono={mono} size={32} /> : <i className={s.legDot} style={{ background: n === 0 ? OUTCOME_COLOURS[0] : 'var(--text-faint)' }} />}</span>
              <button type="button" className={s.legName} onClick={() => choose(0, n)}>
                <span className={s.legLabel}>{full}</span>
                <span className={s.bar} aria-hidden="true">
                  <span style={{ width: `${Math.round((share ?? 0) * 100)}%` }} />
                </span>
              </button>
              <span className={`${s.legPct} ${s.display}`}>{share !== null ? `${Math.round(share * 100)}%` : '—'}</span>
              <SideButton read={readOf(tops, market)} name={buttonName(event, own.label, named)} spoken={full} price={n === 0 ? asks.yes : asks.no} state={n === 0 ? sides.yes : sides.no} tone="named" pressed={side === n} onPick={() => choose(0, n)} />
            </div>
          );
        })}
      </div>
    );
  }

  /* «Other» with no quote and no trade is no outcome anyone can take: left out, never a dead row. */
  const live = rankedMarkets(event, { tops, lasts }, true).filter(takeable);
  return (
    <div className={s.legs}>
      {live.map(({ market, index, chance }) => {
        const p = chanceValue(chance);
        const asks = asksOf(tops, market);
        const sides = sidesOf(asks);
        const mono = outcomeArt(event, market);
        const colour = colours.get(market.yes.coin);
        const name = named(market.label);
        /* A thin market's «Thin» under the name, never taking its room; the buttons do not say it again. */
        const said = chance.kind === 'thin';
        return (
          <div key={market.outcome} className={`${s.leg} ${leg === index ? s.legOn : ''}`}>
            <span className={s.legArt}>{mono ? <TeamMark mono={mono} size={32} /> : <i className={s.legDot} style={{ background: colour ?? 'var(--text-faint)' }} />}</span>
            <button type="button" className={s.legName} aria-pressed={leg === index} onClick={() => usePredictions.getState().setLeg(index)}>
              <span className={s.legLabel}>{name}</span>
              {said ? (
                <span className={s.legThin}>
                  <ChanceFigure chance={chance} outcome={name} now={now} brief />
                </span>
              ) : (
                <span className={s.bar} aria-hidden="true">
                  <span style={{ width: `${Math.round((p ?? 0) * 100)}%`, background: colour }} />
                </span>
              )}
            </button>
            <span className={`${s.legPct} ${s.display}`}>{!said && <ChanceFigure chance={chance} outcome={name} now={now} brief />}</span>
            <span className={s.tilePair}>
              <SideButton read={readOf(tops, market)} name={t('side.yes')} price={asks.yes} state={sides.yes} said={said} tone="yes" label={t('side.yesOn', { outcome: name })} pressed={leg === index && side === 0} onPick={() => choose(index, 0)} />
              <SideButton read={readOf(tops, market)} name={t('side.no')} price={asks.no} state={sides.no} said={said} tone="no" label={t('side.noOn', { outcome: name })} pressed={leg === index && side === 1} onPick={() => choose(index, 1)} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** What the ticket buys, in a line: «Buy Yes · Barcelona», «Buy No», «Buy DK» — its side's tone. */
export function TicketHead({ event, market, side }: { event: PredictionEvent; market: PredictionMarket; side: 0 | 1 }) {
  const chosen = side === 0 ? market.yes : market.no;
  const tone = namedSides(market) ? undefined : side === 0 ? s.up : s.down;
  const t = useT('predictions');
  const named = useSideName(event.title);
  const v2 = usePredictions2();
  const selling = usePredictions((st) => st.selling);
  return (
    <div className={s.ticketHead}>
      <EventArt event={event} size={36} />
      <span className={s.ticketWords}>
        {/* Where it trades, as one mark — only where the section has two shelves to tell apart. */}
        {v2 && SHELF2 ? (
          <span className={s.ticketEventLine}>
            <span className={s.ticketEvent}>{event.title}</span>
            <VenueMark event={event} />
          </span>
        ) : (
          <span className={s.ticketEvent}>{event.title}</span>
        )}
        {/* No buy on the second shelf while it is not listed here: the head names the event alone. */}
        {(!event.agg || SHELF2) && (
          <b className={s.display}>
            <span className={tone}>{t(selling ? 'ticket.sellSide' : 'ticket.buy', { side: named(chosen.label) })}</span>
            {event.kind === 'multi' && <span> · {named(market.label)}</span>}
          </b>
        )}
      </span>
    </div>
  );
}

/** Who settles the event, in one line; the rules behind its «i». */
export function SettledBy({ event }: { event: PredictionEvent }) {
  const venues = event.agg?.venues.map(venueName).join(' · ');
  const { t, f } = useWords();
  /* The clean tab: the ticket's mark says where it trades, the event's Rules say how it settles. */
  if (usePredictions2()) return null;
  return (
    <p className={s.settled}>
      <span>{event.agg ? t('event.settlesOn', { venues: venues || t('event.itsVenue') }) : t('event.settledBy', { source: event.subject.source ?? 'Hyperliquid' })}</span>
      <Info label={t('event.rules')} align="end">
        {event.resolution ?? (event.agg ? t('event.asVenue') : t('event.asDeployer'))} {event.closesAt !== null ? t('event.resultDue', { when: f.date(event.closesAt, UTC_MOMENT) }) : ''}
      </Info>
    </p>
  );
}

/** Events of the same class, the busiest first: a few to look at next. */
function Related({ event, onOpen, now }: { event: PredictionEvent; onOpen: Open; now: number }) {
  const events = usePredictions((st) => st.events);
  const tops = usePredictions((st) => st.tops);
  const lasts = usePredictions((st) => st.lasts);
  /* The nearest first: the same market or the same sport (`sceneOf`), then the rest of the class — the busiest first. */
  const related = useMemo(() => {
    const near = (e: PredictionEvent) => Number((e.subject.underlying ?? e.subject.company ?? sceneOf(e)) === (event.subject.underlying ?? event.subject.company ?? sceneOf(event)));
    /* The shelves this section lists, each event once: never an AGG event while the second shelf is not listed. */
    return oneEach(onShelf(events, SHELF2))
      .filter((e) => e.id !== event.id && e.cls === event.cls && hasBook(e) && e.title !== event.title)
      .sort((a, b) => near(b) - near(a) || (b.volume ?? -1) - (a.volume ?? -1))
      .slice(0, 4);
  }, [events, event]);
  const words = useWords();
  const { t } = words;
  if (related.length === 0) return null;
  return (
    <section className={s.related} aria-label={t('event.related')}>
      <p className={s.sectionHead}>{t('event.related')}</p>
      {related.map((e) => {
        const lead = e.kind === 'multi' ? rankedMarkets(e, { tops, lasts }, true)[0] : null;
        const market = lead?.market ?? e.markets[0]!;
        const chance = lead?.chance ?? listChance({ tops, lasts }, market);
        return (
          <button key={e.id} type="button" className={s.relatedRow} onClick={() => onOpen(e)}>
            <EventArt event={e} size={36} />
            <span className={s.relatedWords}>
              <span className={s.relatedTitle}>{e.title}</span>
              <span className={`${s.dim} ${s.num}`}>
                {e.volume !== null && e.volume > 0 ? t('card.volume', { volume: formatUsdCompact(e.volume) }) : t('card.new')} · {untilWords(e.closesAt, now, words)}
              </span>
            </span>
            <span className={`${s.relatedPct} ${s.display}`}>
              <ChanceFigure chance={chance} outcome={market.label} brief />
            </span>
          </button>
        );
      })}
    </section>
  );
}

/**
 * An event's own page: its picture, class and question; the river of its chances with each line's reading
 * large at its end; its outcomes with their Yes and No; the rules and the book behind tabs; the ticket beside it on a
 * desk (under it on a phone, as a sheet); events like it.
 */
export function EventPage({ event, now, phone = false, ticket, onOpen, brief = null }: { event: PredictionEvent; now: number; phone?: boolean; ticket: ReactNode; onOpen: Open; brief?: ReactNode }) {
  const leg = usePredictions((st) => st.leg);
  const side = usePredictions((st) => st.side);
  const picked = usePredictions((st) => st.picked);
  const tops = usePredictions((st) => st.tops);
  const lasts = usePredictions((st) => st.lasts);
  const market = event.markets[Math.min(leg, event.markets.length - 1)]!;
  const [range, setRange] = useState<RiverSpan>('all');
  const river = useRiver(event, range);
  /* Every line's week read — or the chart is still on its way. */
  const historyRead = usePredictions((st) => river.every((o) => st.historyDone[o.id]));
  const [tab, setTab] = useState<'rules' | 'book'>('rules');
  /* A question opened from the grid stands on its likeliest outcome, as the grid does, once every book has answered. */
  const lead = picked ? null : settledLead(event, { tops, lasts });
  useEffect(() => {
    if (lead !== null) usePredictions.getState().settleLeg(lead);
  }, [lead]);
  /* The big figure: a question's likeliest outcome, by name; a lone outcome's first side. */
  const first = event.kind === 'multi' ? rankedMarkets(event, { tops, lasts }, true)[0]!.market : market;
  const chance = listChance({ tops, lasts }, first);
  const words = useWords();
  const { t, f } = words;
  const named = useSideName(event.title);
  const settles = event.closesAt !== null ? untilWords(event.closesAt, now, words) : null;
  /* What is new, alerts on the chance and a perp against the bet: only where the deployment says so. */
  const more = usePredictEvent();
  /* What the person holds of this event, with its Cash out: on the clean tab, as «Mine» is. */
  const v2 = usePredictions2();
  const tp = useT('predictPro');
  const pins = usePredictDayPlan((st) => st.pins);
  const togglePin = usePredictDayPlan((st) => st.togglePin);
  const pinned = pins.some((p) => p.eventId === event.id);
  const ladderEligible = useMemo(() => BOTS && !event.agg && hlMarkets([event], now).length > 0, [event, now]);
  return (
    <div className={phone ? s.eventPhone : s.event} data-event-page={event.id}>
      <div className={s.eventMain}>
        {!phone && (
          <button type="button" className={s.back} onClick={leaveEvent}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M10 3L5 8l5 5" />
            </svg>
            {t('event.back')}
          </button>
        )}
        <header className={s.eventHead}>
          <EventArt event={event} size={phone ? 52 : 68} />
          <div className={s.eventWords}>
            <div className={`${s.kicker} ${s.kickerOne}`}>
              <span>{[className(event.cls, words), event.subtitle].filter(Boolean).join(' · ')}</span>
            </div>
            <h2 className={`${s.cardTitle} ${s.display}`}>{event.title}</h2>
          </div>
          <div className={s.eventActions}>
            {!phone && ladderEligible && (
              <button
                type="button"
                className={s.ladderBtn}
                data-open-ladder=""
                onClick={() => usePredictions.getState().openLadderFor(event.id)}
                title={tp('ladderAction.hint')}
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M4 2v12M12 2v12M4 5h8M4 8h8M4 11h8" />
                </svg>
                <span>{tp('ladderAction.short')}</span>
              </button>
            )}
            <button
              type="button"
              className={`${s.pinBtn} ${pinned ? s.pinBtnOn : ''}`}
              aria-pressed={pinned}
              title={pinned ? tp('dayPlan.pinned') : tp('dayPlan.pin')}
              onClick={() =>
                togglePin({
                  eventId: event.id,
                  coin: side === 0 ? market.yes.coin : market.no.coin,
                  title: event.title,
                  side,
                  sideLabel: named(side === 0 ? market.yes.label : market.no.label),
                  refChance: chanceValue(chance),
                })
              }
            >
              <svg viewBox="0 0 16 16" fill={pinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M9.8 1.8l4.4 4.4-1.1 1.1-1.3-.3-2.5 2.5.6 2.4-1.1 1.1-2.4-2.4-3.1 3.1-1.1-1.1 3.1-3.1-2.4-2.4 1.1-1.1 2.4.6 2.5-2.5-.3-1.3z" />
              </svg>
              {!phone && <span>{pinned ? tp('dayPlan.pinned') : tp('dayPlan.pinShort')}</span>}
            </button>
            {!phone && <EmbedAction id={event.id} title={event.title} />}
            <SaveStar id={event.id} title={event.title} />
            {more && <AlertBell event={event} />}
          </div>
        </header>
        {phone && ladderEligible && (
          <button
            type="button"
            className={`${s.ladderBtn} ${s.ladderBtnPhone}`}
            data-open-ladder=""
            onClick={() => usePredictions.getState().openLadderFor(event.id)}
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M4 2v12M12 2v12M4 5h8M4 8h8M4 11h8" />
            </svg>
            <span>{tp('ladderAction.run')}</span>
          </button>
        )}
        <dl className={s.facts}>
          <div className={s.factBig}>
            <dt>{event.kind === 'multi' ? (chanceRank(chance) !== null ? t('event.likeliest', { outcome: named(first.label) }) : t('event.chance')) : t('event.chanceOf', { outcome: named(first.yes.label) })}</dt>
            <dd className={s.display}>
              <ChanceFigure chance={chance} outcome={event.kind === 'multi' ? named(first.label) : named(first.yes.label)} note now={now} />
            </dd>
          </div>
          <div>
            <dt>{event.agg ? t('event.volume') : t('event.volumeDay')}</dt>
            <dd className={s.num}>{event.volume !== null ? formatUsdCompact(event.volume) : '—'}</dd>
          </div>
          {event.startsAt !== null && event.startsAt > now && (
            <div>
              <dt>{t('event.starts')}</dt>
              <dd className={s.num}>{untilWords(event.startsAt, now, words)}</dd>
            </div>
          )}
          <div>
            <dt>{event.startsAt !== null ? t('event.settlesBy') : t('event.settles')}</dt>
            <dd className={s.num}>{settles ?? '—'}</dd>
          </div>
        </dl>
        {v2 && event.agg && <EventPosition event={event} />}
        {more && <EventAlerts event={event} market={market} />}
        {more && <NewsLine event={event} />}
        {/* No trade in the week yet: no chart at all, never an empty frame — the chance above says what the book says. */}
        {spanOf(river) ? (
          <div className={s.chart}>
            <div className={s.chartRanges} role="group" aria-label="Timeframe">
              {(['6h', '1d', '3d', 'all'] as const).map((r) => (
                <button key={r} type="button" className={`${s.rangeBtn} ${range === r ? s.rangeBtnOn : ''}`} aria-pressed={range === r} onClick={() => setRange(r)}>
                  {r.toUpperCase()}
                </button>
              ))}
            </div>
            <ProbabilityRiver outcomes={river} height={phone ? 200 : 300} legend={false} ends />
          </div>
        ) : (
          !historyRead && <i className={s.skeleton} style={{ height: phone ? 200 : 300 }} aria-hidden="true" data-loading="chart" />
        )}
        <Outcomes event={event} now={now} />
        {/* The event's brief in words (`brief`): its place stands under the outcomes, before the rules and the book. */}
        {brief !== null && <div className={s.briefSlot}>{brief}</div>}
        <div className={s.section}>
          <div className={s.tabs} role="tablist" aria-label={t('event.details')}>
            <button type="button" role="tab" aria-selected={tab === 'rules'} className={s.tab} onClick={() => setTab('rules')}>
              {t('event.rules')}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'book'} className={s.tab} onClick={() => setTab('book')}>
              {event.kind === 'multi' ? t('event.bookOf', { outcome: named(market.label) }) : t('event.book')}
            </button>
          </div>
          {tab === 'rules' ? (
            <p className={s.rules}>
              {event.closesAt !== null ? `${t('event.rulesSettlesBy', { when: f.date(event.closesAt, UTC_MOMENT) })} ` : ''}
              {event.agg ? t('event.rulesPaysAgg', { quote: market.quote }) : t('event.rulesPays', { quote: market.quote })}
              <Info label={t('event.fullRules')} align="start">
                {event.resolution ? <span style={{ display: 'block', marginBottom: 6 }}>{event.resolution}</span> : null}
                {event.agg ? t('event.rulesAgg', { quote: market.quote, venues: event.agg.venues.map(venueName).join(', ') || t('event.itsVenue') }) : t('event.rulesHip', { quote: market.quote })}
              </Info>
            </p>
          ) : (
            <Books market={market} phone={phone} />
          )}
        </div>
        {/* On a phone the perp against the bet comes after the page's own reading — never between the chart and the buy. */}
        {more && phone && <Hedge event={event} market={market} phone />}
        {phone && <Related event={event} onOpen={onOpen} now={now} />}
      </div>
      {!phone && (
        <aside className={s.eventSide} aria-label={t('tab.ticket')}>
          <div className={s.ticketBox}>
            <TicketHead event={event} market={market} side={side} />
            {ticket}
            <SettledBy event={event} />
          </div>
          {more && <Hedge event={event} market={market} phone={false} />}
          <Related event={event} onOpen={onOpen} now={now} />
        </aside>
      )}
    </div>
  );
}
