'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale } from '@/i18n/client';
import { LOCALE_INFO } from '@/i18n/config';
import { rich } from '@/i18n/rich';
import { useSettings } from '@/lib/bar/use-settings';
import { adviceFor, CALENDAR, earningsReadAt, eventsFor, groupOf, SOURCES, warningsOf, type CalendarClass, type MarketEvent } from '@/lib/calendar/events';
import { classOf } from '@/lib/market/classes';
import { useMarket } from '@/lib/market/store';
import { percent } from '@/lib/trading/form';
import type { TradeT } from '@/lib/trading/words';
import { Info } from '../Info';
import { useTradeT } from './hooks';
import s from './trading.module.css';

/**
 * The calendar of a market on the page: one line — the next event, or the one whose warning shows now, with
 * RXN's leverage advice when the leverage is over it — and the coming list, its sources and the advice behind the «i».
 * Times in the viewer's own time zone.
 */

export type CalendarFormats = Readonly<{ when: Intl.DateTimeFormat; day: Intl.DateTimeFormat; read: Intl.DateTimeFormat }>;

/** The calendar's dates in the page's language, in the viewer's own time zone; English keeps its day-before-month form. */
export function useCalendarFormats(): CalendarFormats {
  const locale = useLocale();
  return useMemo(() => {
    const intl = locale === 'en' ? 'en-GB' : LOCALE_INFO[locale].intl;
    return {
      when: new Intl.DateTimeFormat(intl, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
      day: new Intl.DateTimeFormat(intl, { weekday: 'short', day: 'numeric', month: 'short' }),
      read: new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'short', year: 'numeric' }),
    };
  }, [locale]);
}

/** The clock, once a minute: the warnings and the «in 5h» move with it. */
export function useNow(every = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

/** A market's events, as the venue files its class. */
export function useEvents(coin: string): Readonly<{ now: number; events: readonly MarketEvent[]; cls: CalendarClass }> {
  const notes = useMarket((st) => st.notes);
  const now = useNow();
  const cls = classOf(coin, notes);
  return { now, events: eventsFor({ coin, cls, now }), cls };
}

/** «5h 20m», «2d 3h»: how long, in the calendar's short units. */
function span(t: TradeT, ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return t('events.span.m', { m: String(minutes) });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? t('events.span.hm', { h: String(hours), m: String(minutes % 60) }) : t('events.span.h', { h: String(hours) });
  return hours % 24 ? t('events.span.dh', { d: String(Math.floor(hours / 24)), h: String(hours % 24) }) : t('events.span.d', { d: String(Math.floor(hours / 24)) });
}

/** «in 5h 20m», «in 2d 3h», «now». */
export function inTime(t: TradeT, ms: number): string {
  return ms <= 60_000 ? t('events.now') : t('events.in', { span: span(t, ms) });
}

/** Why the exchange is shut, as the calendar names it: the night, a weekend, or a holiday by its own name. */
function whyClosed(t: TradeT, title: string): string {
  const why = title.split(' · ')[1];
  return why === undefined ? t('events.why.closed') : why === 'weekend' ? t('events.why.weekend') : why === 'overnight' ? t('events.why.overnight') : why;
}

/** An event in a few words: what, and when. The event's own name is the calendar's (`lib/calendar`). */
export function eventWords(t: TradeT, f: CalendarFormats, e: MarketEvent, now: number): string {
  if (e.kind === 'closed') {
    /* Short, for a narrow ticket: «US closed · weekend · 1d 15h left», «US closes in 1h 20m · overnight». */
    const why = whyClosed(t, e.title);
    return e.at <= now && e.until ? t('events.closedNow', { why, left: e.until - now <= 60_000 ? t('events.now') : span(t, e.until - now) }) : t('events.closesIn', { in: inTime(t, e.at - now), why });
  }
  if (e.kind === 'earnings') {
    const soon = e.at > now && e.at - now < 2 * 86_400_000;
    return t('events.earnings', { title: e.title, when: e.when === 'post' || e.when === 'pre' ? e.when : 'day', day: f.day.format(e.at), soon: soon ? 'yes' : 'no', in: soon ? inTime(t, e.at - now) : '' });
  }
  return t('events.event', { title: e.title, when: e.at - now < 86_400_000 ? inTime(t, e.at - now) : f.when.format(e.at) });
}

/** The coming list: every release, the closure under way or next, and the holidays — not every night and weekend. */
export function listOf(events: readonly MarketEvent[], limit = 7): readonly MarketEvent[] {
  const first = events.find((e) => e.kind === 'closed');
  return events.filter((e) => e.kind !== 'closed' || e === first || e.title.includes('·') && !/overnight|weekend/.test(e.title)).slice(0, limit);
}

/** Behind the «i»: what is coming, RXN's advice, and where each date comes from. */
function Details({ events, leverage, liquidationMove }: { events: readonly MarketEvent[]; leverage: number | null; liquidationMove: number | null }) {
  const t = useTradeT();
  const f = useCalendarFormats();
  const now = Date.now();
  const sources = [...new Set(events.map((e) => e.source))];
  return (
    <>
      <span className={s.noteRows}>
        {listOf(events).map((e) => (
          <span key={`${e.kind}:${e.at}`}>
            <span>{e.kind === 'closed' ? (e.at <= now ? t('events.details.now') : f.when.format(e.at)) : f.when.format(e.at)}</span>
            <b>{e.kind === 'closed' && e.until ? t('events.details.until', { title: e.title, when: f.when.format(e.until) }) : e.title}</b>
          </span>
        ))}
      </span>
      <span className={s.noteFoot}>
        {t('events.details.advice', {
          earnings: String(CALENDAR.leverage.earnings),
          macro: String(CALENDAR.leverage.macro),
          closed: String(CALENDAR.leverage.closed),
          move: leverage !== null && liquidationMove !== null ? 'yes' : 'no',
          leverage: String(leverage),
          distance: liquidationMove !== null ? percent(liquidationMove) : '',
        })}
        <br />
        {rich(t('events.details.dates'), {
          sources: () =>
            sources.map((id, i) => (
              <span key={id}>
                {i > 0 ? ' · ' : ''}
                <a href={SOURCES[id].url} target="_blank" rel="noopener noreferrer">
                  {SOURCES[id].name}
                </a>
                {id === 'nasdaq' ? t('events.details.nasdaqRead', { date: f.read.format(Date.parse(earningsReadAt())) }) : ''}
              </span>
            )),
        })}
      </span>
    </>
  );
}

/** Which warning the line says when several show: a report first, then a release, then a closed exchange. */
const RANK = { earnings: 0, macro: 1, closed: 2 } as const;

/**
 * One line of the calendar: the event whose warning shows now (orange), else the next one. `compact` — a position's row:
 * only a warning, nothing otherwise.
 */
export function EventLine({ coin, leverage, liquidationMove = null, compact = false }: { coin: string; leverage: number | null; liquidationMove?: number | null; compact?: boolean }) {
  const t = useTradeT();
  const f = useCalendarFormats();
  const { now, events } = useEvents(coin);
  // The gear's «Show all warnings» off: the line only while a warning is on, never the next event's notice.
  const all = useSettings((st) => st.allWarnings);
  if (events.length === 0) return null;
  const near = [...warningsOf(events, now)].sort((a, b) => RANK[groupOf(a.kind)] - RANK[groupOf(b.kind)] || a.at - b.at)[0] ?? null;
  if ((compact || !all) && !near) return null;
  const shown = near ?? events.find((e) => e.kind !== 'closed') ?? events[0]!;
  const advice = adviceFor(shown, leverage, liquidationMove);
  return (
    <div className={`${compact ? s.eventChip : s.event} ${near ? s.eventNear : ''}`} data-testid={compact ? `event-${coin}` : 'event-line'}>
      <span>
        {advice.over ? t('events.advised', { event: eventWords(t, f, shown, now), cap: String(advice.cap) }) : eventWords(t, f, shown, now)}
      </span>
      <Info label={t('events.calendarFor', { coin })} align="end" wide>
        <Details events={events} leverage={leverage} liquidationMove={liquidationMove} />
      </Info>
    </div>
  );
}
