'use client';

import { Fragment, useEffect, useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { rich } from '@/i18n/rich';
import { usSession } from '@/lib/calendar/sessions';
import { heroDayOf } from '@/lib/landing';
import h from './home.module.css';

/**
 * What hangs on the hour, by the browser's own clock: the US stock exchange's state for the hero's chip and the final
 * screen. The page is built once, so until the browser has read its clock nothing is said (each keeps its place,
 * unseen): the page never shows an hour or a state of the day it was built.
 */
function useNow(every: number): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), every);
    return () => window.clearInterval(timer);
  }, [every]);
  return now;
}

function useSession(): Readonly<{ awake: boolean; open: boolean | null; ny: string; at: number | null }> {
  const f = useFormat();
  const now = useNow(15_000);
  if (now === null) return { awake: false, open: null, ny: '', at: null };
  // «Rab 08:11», never «08.11», which reads as a date beside the weekend line's «16:00».
  const ny = f.date(now, { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' }).replace(',', '').replace(/(\d)\.(\d\d)(?!\d)/, '$1:$2');
  const session = usSession(now);
  return { awake: true, open: session ? session.open : null, ny, at: now };
}

const hidden = { visibility: 'hidden' } as const;

/**
 * The exchange's state and the time in New York (`data-nosnippet`: the page is built once, so its first paint holds a
 * stand-in hour a search snippet must never quote): «● NYSE closed · New York Sun 3:12 AM», and on the hero «· RXN open». */
export function StatusChip({ hero = false }: { hero?: boolean }) {
  const t = useT('landing');
  const { awake, open, ny, at } = useSession();
  // The H1's day follows the clock while the page stays open: Friday night turns into Saturday's wording (`HERO_DAY_SCRIPT`).
  useEffect(() => {
    if (hero && at !== null) document.querySelector('[data-landing]')?.setAttribute('data-day', heroDayOf(at));
  }, [hero, at]);
  return (
    <div className={hero ? `${h.chip} ${h.in}` : h.chip} style={{ background: 'rgba(11,10,20,.7)', ...(awake ? null : hidden) }} aria-live="off" data-nosnippet="">
      <span className={open === true ? h.dot : `${h.dot} ${h.off}`} aria-hidden="true" />
      <span>{rich(t('status.nyse', { state: t('status.state', { state: open === true ? 'open' : 'closed' }) }), { b: (w) => <span>{w}</span> })}</span>
      <span style={{ color: 'rgba(238,241,255,.4)' }} aria-hidden="true">
        ·
      </span>
      <span style={{ fontWeight: 500 }}>
        {t('status.newYork', { time: ny || t('status.timeFallback') })}
      </span>
      {hero && (
        <>
          <span className={h['hide-s']} style={{ color: 'rgba(238,241,255,.4)' }} aria-hidden="true">
            ·
          </span>
          <span className={h['hide-s']} style={{ color: '#14f195', fontWeight: 700 }}>
            {t('status.rxn')}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * The final screen's heading, by the exchange's state: closed — RXN is open; open — so is RXN, and stays open after.
 * `fits`: each heading's size cap by its longest word and by its lines (`fitCqi`, worked out where the page is drawn).
 */
type Fit = Readonly<{ word: string; line: string }>;

export function FinalHead({ id, fits }: { id: string; fits: Readonly<{ open: Fit; closed: Fit }> }) {
  const t = useT('landing');
  const { awake, open } = useSession();
  // Two lines, as the dictionary breaks them: the second in orange.
  const [first, ...rest] = t(open === true ? 'final.open' : 'final.closed').split('\n');
  return (
    <h2 className={h.dsp} id={id} style={{ fontSize: `min(clamp(40px, 8vw, 112px), ${(open === true ? fits.open : fits.closed).word}, max(40px, ${(open === true ? fits.open : fits.closed).line}))`, ...(awake ? null : hidden) }}>
      {first}
      {rest.map((line, i) => (
        <Fragment key={i}>
          <br />
          <span style={{ color: '#ff8a47' }}>{line}</span>
        </Fragment>
      ))}
    </h2>
  );
}
