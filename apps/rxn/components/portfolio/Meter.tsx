'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocale, useT } from '@/i18n/client';
import { meterOf, meterWords, type Half, type MeterRecord, type Tile } from '@/lib/portfolio/meter';
import { readMeter } from '@/lib/portfolio/read';
import { Info } from '../Info';
import s from '../account/page.module.css';
import p from './portfolio.module.css';

/** Hyperliquid did not answer: read again in a minute, while the tab is in view — as the rest of the page. */
const AGAIN_MS = 60_000;
const ABOUT = ['about1', 'about2', 'about3', 'about4', 'about5', 'about6'] as const;

function Figures({ half, week, about }: { half: Half; week?: Readonly<{ maker: number | null }>; about?: ReactNode }) {
  const tone = (t: Tile['tone']) => (t === 'up' ? s.up : t === 'down' ? s.down : undefined);
  return (
    <div className={`${p.half} ${week ? p.week : ''}`}>
      <div className={p.halfHead}>
        <h2 className={p.halfTitle}>{half.title}</h2>
        {about}
      </div>
      {half.none ? (
        <p className={p.none}>{half.none}</p>
      ) : (
        <>
          <dl className={p.tiles}>
            {half.tiles.map((tile) => (
              <div key={tile.key}>
                <dt>{tile.label}</dt>
                <dd className={tone(tile.tone)}>{tile.value}</dd>
                {(tile.note || tile.key === 'split') && (
                  <dd className={p.foot}>
                    {/* Maker and taker as one thin bar: no colour says which is better. */}
                    {tile.key === 'split' && week?.maker != null && (
                      <span className={p.bar} aria-hidden="true">
                        <i style={{ width: `${week.maker}%` }} />
                      </span>
                    )}
                    {tile.note && <span>{tile.note}</span>}
                  </dd>
                )}
              </div>
            ))}
          </dl>
          {half.line && <p className={p.line}>{half.line}</p>}
        </>
      )}
    </div>
  );
}

/**
 * The fee meter, under the account's value and chart: the last 30 days — volume, every fee, funding, the net —
 * and the last 7 days — trades a day, maker and taker, the Guard's fires. Read once the rest of the page is, from the
 * account's own record on Hyperliquid, the way its results card reads it (`lib/portfolio/meter.ts`). On a phone: two
 * short blocks, four figures and three.
 */
export function Meter({ address }: { address: string }) {
  const t = useT('meter');
  const tp = useT('portfolio');
  const locale = useLocale();
  const [record, setRecord] = useState<MeterRecord | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setRecord(null);
    setFailed(false);
    let live = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      void readMeter(address).then(
        (r) => {
          if (!live) return;
          setRecord(r);
          setFailed(false);
        },
        () => {
          if (!live) return;
          setFailed(true);
          again = setTimeout(function retry() {
            if (document.visibilityState === 'visible') read();
            else again = setTimeout(retry, AGAIN_MS);
          }, AGAIN_MS);
        },
      );
    };
    read();
    return () => {
      live = false;
      clearTimeout(again);
    };
  }, [address]);

  const meter = useMemo(() => (record ? meterOf(record) : null), [record]);
  const words = useMemo(() => (meter ? meterWords(meter, { t, locale }) : null), [meter, t, locale]);

  const about = (
    <Info label={t('about')} wide>
      {ABOUT.map((k) => (
        <span key={k} className={p.aboutLine}>
          {t(k)}
        </span>
      ))}
    </Info>
  );

  if (!words || !meter)
    return (
      <section className={`${s.card} ${p.meter}`} aria-busy={!failed}>
        <div className={p.half}>
          <div className={p.halfHead}>
            <h2 className={p.halfTitle}>{t('month')}</h2>
            {about}
          </div>
          {failed ? <p className={p.none}>{tp('unread')}</p> : <div className={`${s.wait} ${p.waitTiles}`} />}
        </div>
        <div className={`${p.half} ${p.week}`}>
          <div className={p.halfHead}>
            <h2 className={p.halfTitle}>{t('week')}</h2>
          </div>
          {!failed && <div className={`${s.wait} ${p.waitTiles}`} />}
        </div>
      </section>
    );

  // Nothing traded in the 30 days: one calm line, not two empty halves.
  if (!meter.month)
    return (
      <section className={`${s.card} ${p.meter} ${p.meterOne}`}>
        <Figures half={words.month} about={about} />
      </section>
    );

  return (
    <section className={`${s.card} ${p.meter}`}>
      <Figures half={words.month} about={about} />
      <Figures half={words.week} week={{ maker: meter.week?.maker ?? null }} />
    </section>
  );
}
