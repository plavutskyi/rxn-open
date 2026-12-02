'use client';

import { useEffect } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { chancePercent } from '@/lib/predictions/chance';
import { readRadarWatch, rowsNow, startRadar, useRadar, watchNow } from '@/lib/predictions/radar-feed';
import { divergenceNote } from '@/lib/pwa/notes';
import { notify, useAlerts } from '@/lib/pwa/notify';

/** How often the watch looks at the radar's figures while RXN is open. */
const CHECK_MS = 5_000;
/** Up to this many gaps at once are said one by one; more — as one notification. */
const MANY = 3;

/**
 * The radar's watch — «tell me when a gap is over N points» — on any page of the terminal: while a line is set
 * and notifications are on, the radar's reads run (`startRadar(true)`, on with the page out of sight too), and each gap
 * between two venues that reached the line on an asset's price, ending no sooner than in 15 minutes, is said once,
 * in the page's words; an event against its perp's model only when the person turned that on, and said as the model's.
 * AGG's pairs only while its read is fresh. It only tells: no order, no key.
 */
export function RadarWatch() {
  const line = useRadar((st) => st.line);
  const on = useAlerts((st) => st.on);
  const t = useT('radar');
  const f = useFormat();
  useEffect(() => readRadarWatch(), []);
  useEffect(() => {
    if (line === null || !on) return;
    const release = startRadar(true);
    const check = () => {
      const rows = rowsNow();
      const told = watchNow(rows)
        .map((key) => ({ key, pair: rows.pairs.find((r) => r.key === key) ?? null, perp: rows.perp.find((r) => r.key === key) ?? null }))
        .map((r) => ({ ...r, gap: r.pair?.gap ?? r.perp?.gap ?? null }))
        .filter((r): r is typeof r & { gap: number } => r.gap !== null)
        .sort((a, b) => b.gap - a.gap);
      const pts = (gap: number) => f.number(gap * 100, { maximumFractionDigits: 1 });
      /* More than a few at once — a watch just set, a market waking — is one notification: how many, the widest first. */
      if (told.length > MANY) {
        const titles = told.slice(0, MANY).map((r) => `${t('figure.points', { points: pts(r.gap) })} · ${r.pair?.title ?? r.perp?.title ?? ''}`);
        void notify(divergenceNote({ key: `many:${told.map((r) => r.key).join(',')}`.slice(0, 200), title: t('note.many', { count: told.length, points: f.number((line ?? 0) * 100, { maximumFractionDigits: 1 }) }), body: titles.join('\n') }));
        return;
      }
      for (const { key, pair, perp, gap } of told) {
        const points = pts(gap);
        if (pair && pair.div.kind === 'gap') {
          const [ca, cb] = pair.div.chances;
          void notify(divergenceNote({ key, title: t('note.title', { points, title: pair.title }), body: t('note.pair', { a: pair.venues[0], ca: chancePercent(ca), b: pair.venues[1], cb: chancePercent(cb) }) }));
        } else if (perp?.reading) {
          /* A model, said as one: the gap is to the perp's model, not to another venue. */
          void notify(divergenceNote({ key, title: t('note.titleModel', { points, title: perp.title }), body: t('note.perp', { ca: chancePercent(perp.reading.chance), cb: chancePercent(perp.reading.model) }) }));
        }
      }
    };
    const timer = setInterval(check, CHECK_MS);
    return () => {
      clearInterval(timer);
      release();
    };
  }, [line, on, t, f]);
  return null;
}
