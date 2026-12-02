'use client';

import { useEffect, useMemo } from 'react';
import { useFormat, useLocale, useT } from '@/i18n/client';
import { eventLineOf, macroItems, newsTopicOf } from '@/lib/predictions/event/news';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { MARKET_WIRE } from '@/lib/network';
import { WIRE_PAGE, ensureWire, itemsNow, useWireOf } from '@/lib/wire/client';
import { agoOf, sayOf } from '../../wire/words';
import { useNow } from '../parts';
import e from './event.module.css';

/**
 * What is new about the event, in one line over its chart: the latest fact of RXN's wire for the market the
 * event follows — read as the terminal's own line reads it, where the build has the wire — or the calendar's date of the
 * US release it is about; its source a tap away. Nothing new — no line at all, never «nothing new».
 */
export function NewsLine({ event }: { event: PredictionEvent }) {
  const tw = useT('marketWire');
  const t = useT('predictEvent');
  const f = useFormat();
  const lang = useLocale();
  const now = useNow(60_000);
  const topic = useMemo(() => newsTopicOf(event), [event]);
  const coin = topic?.kind === 'coin' && MARKET_WIRE ? topic.coin : null;
  const entry = useWireOf(coin ?? '', lang);

  /* The wire of the market, read now and every few minutes while the page is in sight — the terminal's own pace. */
  useEffect(() => {
    if (!coin) return;
    ensureWire(coin, lang);
    const timer = setInterval(() => document.visibilityState === 'visible' && ensureWire(coin, lang), WIRE_PAGE.everyMs);
    return () => clearInterval(timer);
  }, [coin, lang]);

  const items = topic === null ? [] : topic.kind === 'macro' ? macroItems(topic.key, now) : coin ? itemsNow(entry?.answer ?? null, now) : [];
  const item = eventLineOf(items, now);
  if (!item) return null;
  const line = sayOf(item, tw, f, now);
  const when = agoOf(item.at, now, f);
  const body = (
    <>
      <i className={e.newsDot} aria-hidden="true" />
      <span className={e.newsText}>{line}</span>
      <span className={e.newsWhen}>{when}</span>
    </>
  );
  const url = item.source.url;
  const aria = t('news.aria', { line, when });
  if (!url) {
    return (
      <p className={e.news} aria-label={aria} data-event-news="">
        {body}
      </p>
    );
  }
  const own = url.startsWith('/');
  return (
    <a className={e.news} href={url} aria-label={`${aria} · ${item.source.name}`} title={item.source.name} data-event-news="" {...(own ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
      {body}
    </a>
  );
}
