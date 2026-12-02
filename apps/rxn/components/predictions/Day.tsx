'use client';

import { useEffect } from 'react';
import { useFormat, useLocale, useT } from '@/i18n/client';
import { localePath } from '@/i18n/config';
import { multipleOf, type DayPlay } from '@/lib/predictions/day/day';
import { holdDay, useDay } from '@/lib/predictions/day/feed';
import { intentUrl } from '@/lib/share/card';
import { Info } from '../Info';
import { useSideName } from './sideName';
import d from './day.module.css';
import s from './predictions.module.css';

/** Dollars as the band says them: short past ten thousand («$1.07M», «$755.6K»), whole below. */
function useUsd() {
  const f = useFormat();
  return (n: number, sign = false) => {
    const abs = Math.abs(n);
    const body = abs >= 10_000 ? f.usd(abs, { notation: 'compact', maximumFractionDigits: abs >= 1e6 ? 2 : 1 }) : f.usd(abs, { maximumFractionDigits: 0 });
    return sign ? `${n < 0 ? '−' : '+'}${body}` : body;
  };
}

/** How long ago, in the page's language: hours within a day, minutes within the first hour. */
function useAgo() {
  const f = useFormat();
  return (at: number) => {
    const minutes = Math.max(1, Math.round((Date.now() - at) / 60_000));
    return minutes < 60 ? f.relative(-minutes, 'minute') : f.relative(-Math.round(minutes / 60), 'hour');
  };
}

function Play({ play, kind }: { play: DayPlay; kind: 'win' | 'loss' }) {
  const t = useT('predictDay');
  const f = useFormat();
  const usd = useUsd();
  const ago = useAgo();
  const named = useSideName(play.market);
  const side = named(play.side);
  const x = kind === 'win' ? multipleOf(play) : null;
  const pct = kind === 'loss' && play.stake > 0 ? play.usd / play.stake : null;
  return (
    <article className={`${d.play} ${kind === 'win' ? d.win : d.loss}`} aria-label={t(kind)}>
      <span className={d.label}>
        <i className={d.dot} aria-hidden="true" />
        {t(kind)}
      </span>
      <span className={d.figure}>
        <b className={`${d.amount} ${s.display} ${s.num}`}>{usd(play.usd, true)}</b>
        {x !== null && <span className={`${d.chip} ${s.num}`}>×{f.number(x, { maximumFractionDigits: 1 })}</span>}
        {pct !== null && <span className={`${d.chip} ${s.num}`}>{f.percent(pct, { maximumFractionDigits: 0, signDisplay: 'always' })}</span>}
      </span>
      <span className={d.what} title={`${side} · ${play.market}`}>
        <b>{side}</b>
        <span className={d.market}>{play.market}</span>
      </span>
      <span className={d.foot}>
        <span className={s.num}>
          {usd(play.stake)} → {usd(play.paid)}
        </span>
        <span className={`${d.who} ${s.num}`} title={t('wallet', { who: play.who })}>
          {play.who}
        </span>
        <span className={d.ago}>{ago(play.at)}</span>
      </span>
    </article>
  );
}

/** A card's place while the day is read: the same rows as a card, so the band does not move when it fills in. */
function Ghost({ kind }: { kind: 'win' | 'loss' }) {
  return (
    <article className={`${d.play} ${d.ghost} ${kind === 'win' ? d.win : d.loss}`} aria-hidden="true">
      <span className={d.label}>&nbsp;</span>
      <span className={d.figure}>
        <b className={`${d.amount} ${s.display}`}>&nbsp;</b>
        <span className={d.chip}>&nbsp;</span>
      </span>
      <span className={d.what}>
        <b>&nbsp;</b>
        <span className={d.market}>&nbsp;</span>
      </span>
      <span className={d.foot}>
        <span>&nbsp;</span>
        <span className={d.who}>&nbsp;</span>
      </span>
    </article>
  );
}

/**
 * The day on prediction markets: the biggest win of the last 24 hours and, beside it, the biggest loss in the
 * same markets, from the venues' public data — each a wallet's whole result in its market: what went in, what came back,
 * the side, the market and the wallet shortened; where it comes from behind the «i». Until the first answer, its place
 * is kept by two empty cards; nothing read, or the switch off: no band at all.
 */
export function DayBand() {
  useEffect(() => holdDay(), []);
  const day = useDay((st) => st.day);
  const waiting = useDay((st) => !st.read && !st.off);
  const t = useT('predictDay');
  const locale = useLocale();
  const usd = useUsd();
  const named = useSideName(day?.win?.market ?? '');
  if (waiting && !day)
    return (
      <section className={d.band} aria-hidden="true" data-testid="day-band-waiting">
        <header className={d.head} />
        <div className={d.pair}>
          <Ghost kind="win" />
          <Ghost kind="loss" />
        </div>
      </section>
    );
  if (!day || (!day.win && !day.loss)) return null;
  const share = () => {
    const win = day.win;
    if (!win) return;
    const link = `${window.location.origin}${localePath(locale, '/trade')}?tab=predictions`;
    window.open(intentUrl(t('shareText', { usd: usd(win.usd, true), side: named(win.side), market: win.market }), link), '_blank', 'noopener,noreferrer');
  };
  return (
    <section className={d.band} aria-label={t('region')}>
      <header className={d.head}>
        <span className={s.kicker}>
          <span>{t('label')}</span>
          <span>Polymarket</span>
        </span>
        <span className={d.tools}>
          {day.win && (
            <button type="button" className={d.share} onClick={share} aria-label={t('share')} title={t('share')}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M8 10V2M5 5l3-3 3 3M3 9v4.5h10V9" />
              </svg>
            </button>
          )}
          <Info label={t('info')} align="end" wide>
            {t('infoBody')}
          </Info>
        </span>
      </header>
      <div className={d.pair}>
        {day.win && <Play play={day.win} kind="win" />}
        {day.loss && <Play play={day.loss} kind="loss" />}
      </div>
    </section>
  );
}
