'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { nextPayoutOf, otherEarnedOf, untilOf, PERIODS, referralsCsv, rowsOf, seriesCsv, seriesOf, sourcesCsv, sourcesOf, spanOf, summaryOf, type Period, type Point, type Sort } from '@/lib/partners/board';
import type { Cabinet as CabinetData, CabinetRow } from '@/lib/partners/cabinet';
import type { PartnerView } from '@/lib/partners/client';
import type { Source } from '@/lib/partners/code';
import { PARTNER } from '@/lib/partners/rules';
import { useFormat, useT } from '@/i18n/client';
import type { Format } from '@/i18n/format';
import s from '../account/page.module.css';
import r from './referrals.module.css';
import b from './board.module.css';

/**
 * The partner's board once they signed in: the figures for a period, the chart by day or week, the places their
 * referrals come from and the referrals one by one — every figure from the weekly statements (`lib/partners/cabinet.ts`)
 * and the link's live counts, worked out by `lib/partners/board.ts`. No trader's full address ever reaches this page.
 */

const PAGE = 25;

/** Micro-USDC in the page's dollars: «$0», «$12.34», whole dollars from a thousand up (as the cabinet's tiles). */
export const usd = (f: Format, micro: number) => {
  const n = micro / 1_000_000;
  if (n === 0 || n >= 1_000 || Number.isInteger(n))
    return f.usd(Math.round(n), {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
  return f.usd(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const short = (f: Format, micro: number) =>
  micro / 1_000_000 >= 10_000
    ? f.usd(micro / 1_000_000, {
        notation: 'compact',
        maximumFractionDigits: 1,
      })
    : usd(f, micro);
const dayOf = (f: Format, at: string | number, year = true) =>
  f.date(typeof at === 'number' ? at : `${at}T00:00:00Z`, {
    month: 'short',
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });

/** A file the browser saves: made here, from what the page shows — nothing is asked of the server. */
function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function Csv({ label, onClick }: { label: string; onClick: () => void }) {
  const t = useT('referrals');
  return (
    <button type="button" className={`${s.ghost} ${b.csv}`} aria-label={label} title={label} onClick={onClick}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />
      </svg>
      {t('board.csv')}
    </button>
  );
}

function Seg<T extends string | number | null>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className={s.seg} role="group" aria-label={label}>
      {options.map(([v, words]) => (
        <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {words}
        </button>
      ))}
    </div>
  );
}

function Tile({ label, figure, line, hot, wide }: { label: string; figure: ReactNode; line?: ReactNode; hot?: boolean; wide?: boolean }) {
  return (
    <div className={`${s.card} ${r.tile} ${wide ? b.wide : ''}`}>
      <dt>{label}</dt>
      <dd className={hot ? r.hot : undefined}>{figure}</dd>
      {line && <p className={b.line}>{line}</p>}
    </div>
  );
}

function Summary({ view, cabinet, period }: { view: PartnerView; cabinet: CabinetData; period: Period }) {
  const t = useT('referrals');
  const f = useFormat();
  const st = view.stats;
  const revoked = view.partner?.revoked === true;
  const sum = summaryOf(cabinet, period);
  // An agent's creator's share is paid from the same books: in «to be paid», never in the referrals' earnings.
  const other = st ? otherEarnedOf(cabinet, st.earnedMicro) : 0;
  const owed = st && !revoked ? st.owedMicro : 0;
  const next = nextPayoutOf(Date.now(), owed);
  const when = period === null ? t('board.inAll') : t('board.inDays', { days: period });
  return (
    <dl className={b.tiles}>
      <Tile label={t('board.referrals')} figure={f.number(sum.referrals)} line={`${t('board.active', { n: f.number(sum.active) })} · ${when}`} />
      <Tile label={t('board.volume')} figure={usd(f, sum.volumeMicro)} line={when} />
      <Tile label={t('board.fees')} figure={usd(f, sum.feesMicro)} line={when} />
      <Tile label={t('board.earned')} figure={usd(f, sum.earnedMicro)} line={when} />
      <Tile label={t('board.paid')} figure={usd(f, st?.paidMicro ?? 0)} line={t('board.inAll')} />
      <Tile label={t('board.owed')} figure={usd(f, owed)} hot line={other > 0 ? t('board.withAgents', { other: usd(f, other) }) : t('board.asOf', { day: dayOf(f, cabinet.through, false) })} />
      <Tile
        wide
        label={t('board.next')}
        figure={
          revoked
            ? '—'
            : next.due
              ? t('board.nextDue', { day: dayOf(f, next.on, false) })
              : t('board.nextShort', {
                  short: usd(f, next.shortMicro),
                  min: usd(f, PARTNER.payoutMinMicro),
                })
        }
        line={
          revoked
            ? t('revoked')
            : next.due
              ? t('board.nextDueLine', { min: usd(f, PARTNER.payoutMinMicro) })
              : t('board.nextShortLine', {
                  min: usd(f, PARTNER.payoutMinMicro),
                })
        }
      />
    </dl>
  );
}

/**
 * The partner's whole count, seen first and always — before the first weekly statement too: referrals joined by the link
 * (live), those with a counted trade, their volume and what the partner earned, all time. Money only from the statements.
 */
function Totals({ view, cabinet }: { view: PartnerView; cabinet: CabinetData | null }) {
  const t = useT('referrals');
  const f = useFormat();
  const st = view.stats ?? null;
  const held = cabinet ? cabinet.referrals.filter((row) => !row.out).length : 0;
  const referrals = Math.max(view.counts?.joins ?? 0, held);
  const money = st ? t('board.total.moneyLine', { day: dayOf(f, st.through, false) }) : t('board.total.moneyWaiting');
  return (
    <section className={`${s.card} ${b.totals}`} aria-label={t('board.total.title')}>
      <h2 className={b.totalsTitle}>{t('board.total.title')}</h2>
      <dl className={b.totalsRow}>
        <div>
          <dt>{t('board.total.referrals')}</dt>
          <dd>{f.number(referrals)}</dd>
          <p>{t('board.total.referralsLine')}</p>
        </div>
        <div>
          <dt>{t('board.total.trading')}</dt>
          <dd>{f.number(st?.traders ?? 0)}</dd>
          <p>{t('board.total.tradingLine')}</p>
        </div>
        <div>
          <dt>{t('board.total.volume')}</dt>
          <dd>{usd(f, st?.volumeMicro ?? 0)}</dd>
          <p>{money}</p>
        </div>
        <div>
          <dt>{t('board.total.earned')}</dt>
          <dd className={r.hot}>{usd(f, st?.earnedMicro ?? 0)}</dd>
          <p>{money}</p>
        </div>
      </dl>
    </section>
  );
}

function Chart({ cabinet, period, code }: { cabinet: CabinetData; period: Period; code: string }) {
  const t = useT('referrals');
  const f = useFormat();
  const [what, setWhat] = useState<'volume' | 'earned'>('volume');
  const [by, setBy] = useState<'day' | 'week'>('day');
  const [hover, setHover] = useState<number | null>(null);
  const points = useMemo(() => seriesOf(cabinet, period, by), [cabinet, period, by]);
  const value = (p: Point) => (what === 'volume' ? p.volumeMicro : p.earnedMicro);
  const top = Math.max(0, ...points.map(value));
  // A round top for the scale: 1, 2 or 5 times a power of ten, so the gridlines read as plain figures.
  const scale =
    top > 0
      ? (() => {
          const e = 10 ** Math.floor(Math.log10(top));
          return [1, 2, 5, 10].map((m) => m * e).find((v) => v >= top) as number;
        })()
      : 1;
  const whenOf = (p: Point) => (by === 'day' ? dayOf(f, p.from) : `${dayOf(f, p.from, false)} – ${dayOf(f, p.to)}`);
  const labels = points.length ? [0, Math.floor((points.length - 1) / 2), points.length - 1].filter((i, k, all) => all.indexOf(i) === k) : [];
  const shown = hover !== null ? points[hover] : null;
  return (
    <section className={`${s.card} ${b.panel}`} aria-label={t('board.chart')}>
      <div className={b.bar}>
        <h2 className={r.h2}>{t('board.chart')}</h2>
        <div className={b.tools}>
          <Seg
            label={t('board.chart')}
            value={what}
            onChange={setWhat}
            options={[
              ['volume', t('board.show.volume')],
              ['earned', t('board.show.earned')],
            ]}
          />
          <Seg
            label={t('board.period')}
            value={by}
            onChange={setBy}
            options={[
              ['day', t('board.by.day')],
              ['week', t('board.by.week')],
            ]}
          />
          <Csv label={t('board.csvChart')} onClick={() => save(`rxn-${code}-${by === 'day' ? 'days' : 'weeks'}-${cabinet.through}.csv`, seriesCsv(points))} />
        </div>
      </div>
      {!points.length || top === 0 ? (
        <p className={b.empty}>{t('board.noChart')}</p>
      ) : (
        <div className={b.plot}>
          <div className={b.grid} aria-hidden="true">
            {[1, 0.5, 0].map((k) => (
              <div key={k} className={b.gridline}>
                <span>{short(f, scale * k)}</span>
              </div>
            ))}
          </div>
          <div className={b.bars} onPointerLeave={() => setHover(null)}>
            {points.map((p, i) => (
              <button
                key={p.key}
                type="button"
                className={`${b.slot} ${hover === i ? b.on : ''}`}
                aria-label={`${whenOf(p)}: ${usd(f, value(p))} · ${t('board.traded', { n: p.traders })}`}
                onPointerEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              >
                <span className={`${b.mark} ${what === 'earned' ? b.earned : ''}`} style={{ height: `${(value(p) / scale) * 100}%` }} />
              </button>
            ))}
            {shown && (
              <div
                className={b.tip}
                role="status"
                style={{
                  left: `${((hover as number) + 0.5) * (100 / points.length)}%`,
                  // Near an edge the tip leans inwards, never past the plot.
                  transform: `translateX(${(hover as number) / points.length > 0.75 ? '-100%' : (hover as number) / points.length < 0.25 ? '0' : '-50%'})`,
                }}
              >
                <b>{usd(f, value(shown))}</b>
                <span>{whenOf(shown)}</span>
                <span>{t('board.traded', { n: shown.traders })}</span>
              </div>
            )}
          </div>
          <div className={b.axis} aria-hidden="true">
            {labels.map((i) => (
              <span key={i} style={{ left: `${(i + 0.5) * (100 / points.length)}%` }}>
                {dayOf(f, points[i].from, false)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Sources({ view, cabinet, code }: { view: PartnerView; cabinet: CabinetData | null; code: string }) {
  const t = useT('referrals');
  const f = useFormat();
  const rows = sourcesOf(view.counts, cabinet);
  const name = (src: Source | null) => (src === null ? t('board.source.before') : t(`board.source.${src}`));
  return (
    <section className={`${s.card} ${b.panel}`} aria-label={t('board.sources')}>
      <div className={b.bar}>
        <h2 className={r.h2}>{t('board.sources')}</h2>
        <div className={b.tools}>
          <Csv label={t('board.csvSources')} onClick={() => save(`rxn-${code}-sources.csv`, sourcesCsv(rows))} />
        </div>
      </div>
      <div className={s.scroll}>
        <table className={`${s.table} ${b.table}`}>
          <thead>
            <tr>
              <th scope="col">{t('board.cols.source')}</th>
              <th scope="col">{t('board.cols.clicks')}</th>
              <th scope="col">{t('board.cols.joins')}</th>
              <th scope="col">{t('board.cols.trading')}</th>
              <th scope="col">{t('board.cols.rate')}</th>
              <th scope="col">{t('board.cols.rateTrade')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.source ?? 'before'} className={row.clicks || row.joins || row.trading ? undefined : b.quiet}>
                <td>{name(row.source)}</td>
                <td data-label={t('board.cols.clicks')}>{f.number(row.clicks)}</td>
                <td data-label={t('board.cols.joins')}>{f.number(row.joins)}</td>
                <td data-label={t('board.cols.trading')}>{f.number(row.trading)}</td>
                <td data-label={t('board.cols.rate')} className={s.dim}>
                  {row.clicks
                    ? f.percent(Math.min(1, row.joins / row.clicks), {
                        maximumFractionDigits: 1,
                      })
                    : '—'}
                </td>
                <td data-label={t('board.cols.rateTrade')} className={s.dim}>
                  {row.joins ? f.percent(Math.min(1, row.trading / row.joins), { maximumFractionDigits: 1 }) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={b.note}>{t('board.sourcesNote')}</p>
    </section>
  );
}

function Referrals({ cabinet, period, code, months }: { cabinet: CabinetData; period: Period; code: string; months?: number | null }) {
  const t = useT('referrals');
  const f = useFormat();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(false);
  const [sort, setSort] = useState<Sort>('at');
  const [down, setDown] = useState(true);
  const [all, setAll] = useState(false);
  const name = (src: Source | null) => (src === null ? t('board.source.unknown') : t(`board.source.${src}`));
  const rows = rowsOf(cabinet, { query, active, period, sort, down }, name);
  const head: readonly (readonly [Sort, string])[] = [
    ['who', t('board.head.who')],
    ['at', t('board.head.at')],
    ['source', t('board.head.source')],
    ['volumeMicro', t('board.head.volume')],
    ['feesMicro', t('board.head.fees')],
    ['earnedMicro', t('board.head.earned')],
    ['firstAt', t('board.head.until')],
    ['lastAt', t('board.head.last')],
  ];
  const pick = (k: Sort) => {
    if (k === sort) setDown(!down);
    else {
      setSort(k);
      setDown(k !== 'who' && k !== 'source');
    }
  };
  const shown = all ? rows : rows.slice(0, PAGE);
  const earlier = cabinet.earlier;
  const until = (row: CabinetRow) => {
    const at = untilOf(row, months === undefined ? PARTNER.months : months);
    return at === null ? '—' : dayOf(f, at);
  };
  return (
    <section className={`${s.card} ${b.panel}`} aria-label={t('board.table')}>
      <div className={b.bar}>
        <h2 className={r.h2}>{t('board.table')}</h2>
        <div className={b.tools}>
          <input
            className={`${s.input} ${b.search}`}
            value={query}
            onChange={(e) => setQuery(e.target.value.slice(0, 40))}
            placeholder={t('board.search')}
            aria-label={t('board.search')}
            autoComplete="off"
            spellCheck={false}
          />
          <label className={b.check}>
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            {t('board.activeOnly')}
          </label>
          {/* On a phone the table is cards with no header: the order is picked here. */}
          <select
            className={`${s.input} ${b.sortPick}`}
            value={`${sort}:${down ? 'down' : 'up'}`}
            onChange={(e) => {
              const [k, d] = e.target.value.split(':');
              setSort(k as Sort);
              setDown(d === 'down');
            }}
            aria-label={t('board.sort')}
          >
            {head.flatMap(([k, words]) => [<option key={`${k}:down`} value={`${k}:down`}>{`${words} ↓`}</option>, <option key={`${k}:up`} value={`${k}:up`}>{`${words} ↑`}</option>])}
          </select>
          <Csv label={t('board.csvTable')} onClick={() => save(`rxn-${code}-referrals-${cabinet.since ?? cabinet.through}-to-${cabinet.through}.csv`, referralsCsv(rows, query.trim() || active ? undefined : earlier, months === undefined ? PARTNER.months : months))} />
        </div>
      </div>
      {cabinet.since && <p className={b.lead}>{t('board.tableNote', { day: dayOf(f, cabinet.since) })}</p>}
      {!cabinet.referrals.length && !earlier.count ? (
        <p className={b.empty}>{t('board.none')}</p>
      ) : (
        <>
          <div className={s.scroll}>
            <table className={`${s.table} ${b.table}`}>
              <thead>
                <tr>
                  {head.map(([k, words]) => (
                    <th key={k} scope="col" aria-sort={k === sort ? (down ? 'descending' : 'ascending') : 'none'} className={k === 'who' || k === 'source' ? s.left : undefined}>
                      <button type="button" className={b.sort} onClick={() => pick(k)} aria-label={t('board.sortBy', { what: words })}>
                        {words}
                        <span aria-hidden="true" className={k === sort ? b.arrow : b.idle}>
                          {k === sort && !down ? '↑' : '↓'}
                        </span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((row, i) => (
                  <tr key={`${row.at}-${row.who}-${i}`} className={row.out ? b.quiet : undefined}>
                    <td>
                      <span className={b.who}>{row.who}</span>
                      {row.out && <span className={`${s.tag} ${b.outTag}`}>{t('board.out')}</span>}
                    </td>
                    <td data-label={t('board.head.at')} className={s.left}>
                      {dayOf(f, row.at)}
                    </td>
                    <td data-label={t('board.head.source')} className={s.left}>
                      {name(row.source)}
                    </td>
                    <td data-label={t('board.head.volume')}>{usd(f, row.volumeMicro)}</td>
                    <td data-label={t('board.head.fees')}>{usd(f, row.feesMicro)}</td>
                    <td data-label={t('board.head.earned')} className={row.earnedMicro ? r.hot : undefined}>
                      {usd(f, row.earnedMicro)}
                    </td>
                    <td data-label={t('board.head.until')} className={s.dim}>
                      {until(row)}
                    </td>
                    <td data-label={t('board.head.last')} className={s.dim}>
                      {row.lastAt === null ? t('board.never') : dayOf(f, row.lastAt)}
                    </td>
                  </tr>
                ))}
                {/* The referrals who joined before addresses were shown: one line for all, as the cabinet keeps them. */}
                {earlier.count > 0 && !query.trim() && !active && (all || rows.length <= PAGE) && (
                  <tr className={b.earlierRow}>
                    <td title={t('board.earlierWhy')}>{t('board.earlier', { n: earlier.count })}</td>
                    <td data-label={t('board.head.at')} className={s.left}>—</td>
                    <td data-label={t('board.head.source')} className={s.left}>—</td>
                    <td data-label={t('board.head.volume')}>{earlier.summed ? usd(f, earlier.volumeMicro) : '—'}</td>
                    <td data-label={t('board.head.fees')}>{earlier.summed ? usd(f, earlier.feesMicro) : '—'}</td>
                    <td data-label={t('board.head.earned')} className={earlier.earnedMicro ? r.hot : undefined}>
                      {earlier.summed ? usd(f, earlier.earnedMicro) : '—'}
                    </td>
                    <td data-label={t('board.head.until')} className={s.dim}>—</td>
                    <td data-label={t('board.head.last')} className={s.dim}>—</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {!rows.length && (query.trim() || active) && <p className={b.empty}>{t('board.noMatch')}</p>}
          {!all && rows.length > PAGE && (
            <div className={b.moreRow}>
              <button type="button" className={s.ghost} onClick={() => setAll(true)}>
                {t('board.more', { n: f.number(rows.length) })}
              </button>
            </div>
          )}
        </>
      )}
      <p className={b.note}>{t('board.privacy')}</p>
    </section>
  );
}

/**
 * The board's top: the period for the figures, the chart and «active», and the day the figures run to. The table's
 * figures are each referral's totals since the first statement with them, and it says so.
 */
export function Board({ view, children, totals = true }: { view: PartnerView; children: ReactNode; totals?: boolean }) {
  const t = useT('referrals');
  const f = useFormat();
  const [period, setPeriod] = useState<Period>(30);
  const cabinet = view.cabinet ?? null;
  const code = view.partner?.code ?? 'partner';
  const span = cabinet ? spanOf(cabinet, period) : null;
  const names: Readonly<Record<string, string>> = {
    7: t('board.periods.d7'),
    30: t('board.periods.d30'),
    90: t('board.periods.d90'),
    null: t('board.periods.all'),
  };
  return (
    <>
      {/* The partner's desk says the whole count first, from the daily files: the statements' own totals stay out of it. */}
      {totals && <Totals view={view} cabinet={cabinet} />}
      {cabinet && (
        <div className={b.head}>
          <Seg label={t('board.period')} value={period} onChange={setPeriod} options={PERIODS.map((p) => [p, names[String(p)]] as const)} />
          <p className={b.through}>{`${t('board.through', { day: dayOf(f, cabinet.through) })} · ${t('board.lag')}`}</p>
        </div>
      )}
      {cabinet ? <Summary view={view} cabinet={cabinet} period={period} /> : null}
      {cabinet && (cabinet.since === null || span?.before) && (
        <p className={b.since}>
          {cabinet.since === null ? t('board.soon') : period === null ? t('board.since', { day: dayOf(f, cabinet.since) }) : t('board.partial', { day: dayOf(f, cabinet.since) })}
        </p>
      )}
      {children}
      {cabinet ? (
        <>
          <Chart cabinet={cabinet} period={period} code={code} />
          <Referrals cabinet={cabinet} period={period} code={code} months={view.partner?.months} />
        </>
      ) : (
        <p className={b.since}>{t('board.waiting')}</p>
      )}
      <Sources view={view} cabinet={cabinet} code={code} />
    </>
  );
}
