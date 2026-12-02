'use client';

import { useEffect, useRef } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { usePractice } from '@/lib/practice/store';
import { hereOf, LATENCY_SAMPLES, median, startLatency, totalOf, useLatency, venueOf } from '@/lib/speed/meter';
import { Info } from '../Info';
import s from './scalp.module.css';

/**
 * The desk's line on speed (`RXN_SPEED`): how long the last order took from the press that started it to
 * Hyperliquid's answer, and the median of the last twenty, in this tab (`lib/speed/meter.ts`); «i» says what is measured
 * and where the last one's time went. Before the first order, and in Practice where nothing leaves the page, a dash: the
 * words are on its hover and behind «i» (figures over the book, no sentences).
 */
export function Latency() {
  const t = useT('scalp');
  const f = useFormat();
  const practice = usePractice((st) => st.on);
  const samples = useLatency((st) => st.samples);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => startLatency(root.current?.ownerDocument.defaultView ?? null), []);
  const ms = (value: number) => f.number(Math.max(0, value), { maximumFractionDigits: 0 });
  const last = samples.at(-1) ?? null;
  const mid = median(samples.map(totalOf));
  return (
    <div ref={root} className={s.speed} data-testid="desk-latency">
      <span className={s.speedLabel}>{t('latency.label')}</span>
      {practice ? (
        <span className={s.speedQuiet} title={t('latency.practice')}>
          —
        </span>
      ) : last ? (
        <>
          <span className={s.speedLast} translate="no" data-testid="desk-latency-last">
            {t('latency.ms', { ms: ms(totalOf(last)) })}
          </span>
          {mid !== null ? (
            <span className={s.speedQuiet} data-testid="desk-latency-median">
              {t('latency.median', { ms: ms(mid), n: String(samples.length) })}
            </span>
          ) : null}
        </>
      ) : (
        <span className={s.speedQuiet} title={t('latency.none')}>
          —
        </span>
      )}
      <span className={s.speedInfo}>
        <Info label={t('latency.about')} side="under" align="end" wide>
          <span className={s.speedNote}>{practice ? t('latency.practiceText') : t('latency.aboutText', { n: String(LATENCY_SAMPLES) })}</span>
          {!practice && last ? <span className={s.speedNote}>{t('latency.split', { here: ms(hereOf(last)), venue: ms(venueOf(last)) })}</span> : null}
        </Info>
      </span>
    </div>
  );
}
