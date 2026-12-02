'use client';

import { useEffect, useState } from 'react';
import { LOCALE_INFO, type Locale } from '@/i18n/config';
import { formatOf } from '@/i18n/format';
import s from './company.module.css';

/** The words of the history, handed down by the page. */
export type ReceiptsWords = Readonly<{ title: string; lead: string; day: string; checked: string; same: string; differs: string; failed: string; bad: string; legend: string; legendTitle: string; none: string; down: string; keys: string; how: string }>;

type Day = Readonly<{ day: string; checked: number; same: number; differs: number; failed: number; bad: number }>;

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** A row of the history as the page draws it: bad receipts are those whose signature, key, reads or times did not hold. */
const dayOf = (row: Record<string, unknown>): Day | null =>
  typeof row?.day === 'string' ? { day: row.day, checked: count(row.checked), same: count(row.same), differs: count(row.differs), failed: count(row.failed), bad: count(row.badSignature) + count(row.mismatch) } : null;

/**
 * rxn.gg/status: the daily check of RXN's receipts (`lib/reads/receipt-audit.ts`) — the last week's runs, each
 * how many receipts were checked against Hyperliquid, how many came out the same and how many differed, how many could
 * not be checked and how many did not hold — so a day whose every check failed reads as that, never as «0» — read from
 * `/api/receipts/history` in the reader's browser, since the page itself is built once. Drawn only where receipts are made.
 */
export function ReceiptsHistory({ locale, words, keysHref, howHref }: { locale: Locale; words: ReceiptsWords; keysHref: string; howHref: string }) {
  const [days, setDays] = useState<readonly Day[] | null | 'down'>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/receipts/history', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((body: { days?: unknown }) => {
        if (live) setDays(Array.isArray(body.days) ? body.days.flatMap((row) => dayOf(row as Record<string, unknown>) ?? []) : 'down');
      })
      .catch(() => live && setDays('down'));
    return () => {
      live = false;
    };
  }, []);
  const f = formatOf(locale);
  const dateOf = (day: string) => f.date(Date.parse(`${day}T00:00:00Z`), { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <section id="receipts" className={s.receipts} aria-labelledby="receipts-title" lang={LOCALE_INFO[locale].intl}>
      <h2 id="receipts-title" className={s.h2}>
        {words.title}
      </h2>
      <p className={s.text}>{words.lead}</p>
      {days === 'down' ? (
        <p className={s.note}>{words.down}</p>
      ) : days !== null && days.length === 0 ? (
        <p className={s.note}>{words.none}</p>
      ) : (
        <div className={s.receiptsScroll}>
          <table className={s.receiptsTable} aria-busy={days === null}>
            <thead>
              <tr>
                <th scope="col">{words.day}</th>
                <th scope="col">{words.checked}</th>
                <th scope="col">{words.same}</th>
                <th scope="col">{words.differs}</th>
                <th scope="col">{words.failed}</th>
                <th scope="col">{words.bad}</th>
              </tr>
            </thead>
            <tbody>
              {(days ?? []).map((d) => (
                <tr key={d.day}>
                  <th scope="row">{dateOf(d.day)}</th>
                  <td>{f.number(d.checked)}</td>
                  <td>{f.number(d.same)}</td>
                  <td data-alert={d.differs > 0 ? 'yes' : undefined}>{f.number(d.differs)}</td>
                  <td data-alert={d.failed > 0 ? 'yes' : undefined}>{f.number(d.failed)}</td>
                  <td data-alert={d.bad > 0 ? 'yes' : undefined}>{f.number(d.bad)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* What each column means waits behind one tap: the table reads on its own. */}
      {Array.isArray(days) && days.length > 0 ? (
        <details className={s.more}>
          <summary>{words.legendTitle}</summary>
          <div className={s.moreBody}>
            <p className={s.note}>{words.legend}</p>
          </div>
        </details>
      ) : null}
      <p className={s.note}>
        <a href={howHref}>{words.how}</a> · <a href={keysHref}>{words.keys}</a>
      </p>
    </section>
  );
}
