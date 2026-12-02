'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import type { Format } from '@/i18n/format';
import { usePredictions2 } from '@/lib/predictions/agg-feed';
import { chancePercent } from '@/lib/predictions/chance';
import { wantedLeg, type Opening, type PairRow, type PerpRow, type SimilarRow } from '@/lib/predictions/radar';
import { isAggEvent } from '@/lib/predictions/agg-event';
import { chanceOf, watchLine, type Term } from '@/engine/radar';
import { findCrossVenuePairs, type CrossVenuePair, type VenueMarketSnap } from '@/engine/polymarket-match';
import { aggStateNow, readRadarWatch, rowsNow, startRadar, useRadar } from '@/lib/predictions/radar-feed';
import { usePerpMids } from '@/lib/predictions/perp';
import { usePolymarket } from '@/lib/predictions/polymarket/feed';
import { formatChanceDisplay, usePredictPrefs } from '@/lib/predictions/prefs';
import { untilWords, usePredictions } from '@/lib/predictions/store';
import { useMarket } from '@/lib/market/store';
import { SHELF2 } from '@/lib/network';
import { permissionNow, useAlerts } from '@/lib/pwa/notify';
import { Info } from '../Info';
import type { Words } from '@/lib/predictions/words';
import { BOTS } from './ladder-door';
import { useNow, useWords } from './parts';
import { AlertsList } from './event/AlertsList';
import s from './radar.module.css';
import p from './predictions.module.css';

/**
 * The odds radar: one event on two venues at different odds, read at a glance — each venue's chance on one
 * track from 0 to 100, the gap between them, the money within 2¢ of each side and what is left after fees where both
 * venues state theirs. Then Hyperliquid's price events against their perp's model, the look-alikes RXN does not compare
 * (with why), and the risk, said once. One action stands out: «Alert me» — a watch for a gap over a line.
 *
 * Reads only. A side's «Open» opens its event with its own ticket, as anywhere in the tab: nothing is bought from here.
 */

const pts = (f: Format, fraction: number) => f.number(fraction * 100, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const usd = (f: Format, n: number) => f.usd(n, n >= 10_000 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 0 });

/** A time of day as a reader's clock says it, to the second: «14:03:21». */
const clock = (f: Format, at: number) => f.date(at, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

/** «Ends in 4h 12m», «Ends Nov 4»; once past, the tab's own «Settling». */
function endsWords(at: number, now: number, words: Words, t: ReturnType<typeof useT<'radar'>>): string {
  return at > now ? t('same.closes', { when: untilWords(at, now, words) }) : untilWords(at, now, words);
}

/**
 * Opens an event from a row, on the outcome the row reads: found by its coin where the event is here, else asked for
 * (`want`) and set once the event is read whole — never left on another market of it.
 */
function openRow(o: Opening) {
  const state = usePredictions.getState();
  const event = state.events.find((e) => e.id === o.event);
  const leg = event ? wantedLeg(event, o) : null;
  state.setWant(leg === null || (event !== undefined && isAggEvent(event) && !event.agg?.whole) ? { event: o.event, coin: o.coin, label: o.label ?? null } : null);
  state.openEvent(o.event, leg ?? 0, 0, leg !== null);
}

/** Two chances on one track, 0 to 100: a dot for each, the span between them lit — the gap at a glance. */
function Track({ a, b, labels }: { a: number | null; b: number | null; labels: readonly [string, string] }) {
  if (a === null || b === null) return <span className={s.track} aria-hidden="true" />;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return (
    <span className={s.track} role="img" aria-label={`${labels[0]} ${chancePercent(a)} · ${labels[1]} ${chancePercent(b)}`}>
      <i className={s.span} style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` }} />
      <i className={`${s.dot} ${s.dotA}`} style={{ left: `${a * 100}%` }} />
      <i className={`${s.dot} ${s.dotB}`} style={{ left: `${b * 100}%` }} />
    </span>
  );
}

function PairCard({ row, now }: { row: PairRow; now: number }) {
  const t = useT('radar');
  const words = useWords();
  const f = useFormat();
  const div = row.div;
  /* Each side's own chance, where its book gives one: a thin market on one side leaves the other's standing. */
  const chances = div.kind === 'gap' ? div.chances : ([chanceOf(row.sides[0].top), chanceOf(row.sides[1].top)] as const);
  const thinVenue = div.kind === 'thin' ? row.venues[div.thin[0]!] : null;
  const stale = div.kind === 'thin' ? div.stale : [];
  const unstated = row.sides.find((side) => side.fees === null)?.venue ?? null;
  return (
    <article className={s.row} aria-label={row.title}>
      <div className={s.top}>
        <div className={s.what}>
          <b className={s.title}>{row.title}</b>
          <small className={p.dim}>
            {[row.outcome, row.closesAt !== null ? endsWords(row.closesAt, now, words, t) : null, row.asOf !== null ? t('figure.asOf', { time: clock(f, row.asOf) }) : null].filter(Boolean).join(' · ')}
          </small>
        </div>
        <div className={s.opens}>
          {row.open[0].event === row.open[1].event ? (
            <button type="button" className={s.open} onClick={() => openRow(row.open[0])} aria-label={t('same.openOn', { title: row.title })}>
              {t('same.open')}
            </button>
          ) : (
            row.open.map((o, i) => (
              <button key={o.coin} type="button" className={s.open} onClick={() => openRow(o)} aria-label={t('same.openOn', { title: `${row.title} · ${row.venues[i]}` })}>
                {`${t('same.open')} · ${row.venues[i]!.replace(/^Hyperliquid · /, '')}`}
              </button>
            ))
          )}
        </div>
      </div>
      <div className={s.venues}>
        {row.venues.map((venue, i) => (
          <span key={venue} className={`${s.venue} ${i === 0 ? s.venueA : s.venueB}`}>
            <small>{venue}</small>
            <span className={`${p.num} ${s.chance}`}>{chances[i] !== null && chances[i] !== undefined && !stale.includes(i as 0 | 1) ? chancePercent(chances[i]!) : <span className={p.thin}>{stale.includes(i as 0 | 1) ? t('figure.stale') : t('figure.thin')}</span>}</span>
          </span>
        ))}
        {/* A stale side's price is no point on the track: the span would draw a gap the radar does not count. */}
        <Track a={stale.includes(0) ? null : (chances[0] ?? null)} b={stale.includes(1) ? null : (chances[1] ?? null)} labels={row.venues} />
      </div>
      <div className={s.gap}>
        <small>{t('same.gap')}</small>
        {div.kind === 'gap' ? (
          <span className={`${p.num} ${s.gapFig} ${div.inLine ? p.dim : ''}`}>{div.inLine ? t('figure.inLine') : t('figure.points', { points: pts(f, div.gap) })}</span>
        ) : (
          <span className={p.thin} title={stale.length > 0 ? t('figure.staleOn', { venue: row.venues[stale[0]!] }) : t('figure.thinOn', { venue: thinVenue ?? '' })}>
            {stale.length > 0 ? t('figure.stale') : t('figure.thin')}
          </span>
        )}
        {div.kind === 'gap' && !div.inLine && <small className={p.dim}>{t('same.cheaper', { venue: row.venues[div.low] })}</small>}
      </div>
      <div className={`${s.cell} ${s.depth}`}>
        <small>{t('same.depth')}</small>
        <span className={s.figures}>{div.kind === 'gap' ? (div.depth.yes === null || div.depth.no === null ? t('figure.notRead') : t('figure.depth', { yes: usd(f, div.depth.yes), no: usd(f, div.depth.no) })) : '—'}</span>
      </div>
      <div className={`${s.cell} ${s.net}`}>
        <small>{t('same.net')}</small>
        {div.kind !== 'gap' ? (
          <span className={p.dim}>—</span>
        ) : div.net === null ? (
          <span className={s.unstated}>
            <span className={p.dim}>{t('figure.unstated')}</span>
            <Info label={t('figure.unstated')} align="end">
              {t('figure.unstatedLong', { venue: unstated ?? '' })}
            </Info>
          </span>
        ) : div.net > 0 ? (
          <span className={`${p.num} ${p.up}`}>{t('figure.net', { points: pts(f, div.net) })}</span>
        ) : (
          <span className={p.dim} title={t('figure.netNoneLong')}>
            {t('figure.netNone')}
          </span>
        )}
      </div>
      {row.shared && <p className={s.shared}>{t('similar.agg', { text: row.shared })}</p>}
      {/* AGG words each venue's source its own way; both name the same site — said, so the match is seen, not assumed. */}
      {row.sites.length > 0 && <p className={s.shared}>{t('same.sites', { sites: row.sites.join(', ') })}</p>}
    </article>
  );
}

function PerpCard({ row, now }: { row: PerpRow; now: number }) {
  const t = useT('radar');
  const tp = useT('predictPro');
  const href = useHref();
  const words = useWords();
  const f = useFormat();
  const oddsFmt = usePredictPrefs((st) => st.oddsFormat);
  const v2 = usePredictions2();
  const event = row.reading?.chance ?? null;
  const eventCheaper = event !== null && row.model !== null ? event < row.model : null;
  const ladderOk = BOTS && row.closesAt - now > 6 * 60_000 && row.closesAt - now <= 24 * 3_600_000;
  return (
    <article className={`${s.row} ${s.perpRow}`} aria-label={row.title}>
      <div className={s.top}>
        <div className={s.what}>
          <b className={s.title}>{row.title}</b>
          <small className={p.dim}>
            {[row.price !== null ? t('perp.now', { perp: row.perp.replace(/^[a-z0-9]+:/, ''), price: f.usd(row.price, { maximumSignificantDigits: 6 }) }) : null, row.vol !== null && !v2 ? t('perp.vol', { vol: f.percent(row.vol, { maximumFractionDigits: 0 }) }) : null, endsWords(row.closesAt, now, words, t)].filter(Boolean).join(' · ')}
          </small>
        </div>
        <div className={s.opens}>
          <a className={s.ghostAct} href={href(`/trade?market=${encodeURIComponent(row.perp)}`)}>
            {tp('radarPro.perpBtn')}
          </a>
          {ladderOk && (
            <button type="button" className={s.ghostAct} onClick={() => usePredictions.getState().openLadderFor(row.open.event)}>
              {tp('radarPro.ladderBtn')}
            </button>
          )}
          <button type="button" className={s.open} onClick={() => openRow(row.open)} aria-label={t('same.openOn', { title: row.title })}>
            {t('same.open')}
          </button>
        </div>
      </div>
      <div className={s.venues}>
        <span className={`${s.venue} ${s.venueA}`}>
          <small>{t('perp.event')}</small>
          <span className={`${p.num} ${s.chance}`}>{event !== null ? formatChanceDisplay(event, oddsFmt) : <span className={p.thin}>{t('figure.thin')}</span>}</span>
        </span>
        <span className={`${s.venue} ${s.venueB}`}>
          <small>{t('perp.model')}</small>
          <span className={`${p.num} ${s.chance}`}>{row.model !== null ? formatChanceDisplay(row.model, oddsFmt) : <span className={p.dim}>—</span>}</span>
        </span>
        <Track a={event} b={row.model} labels={[t('perp.event'), t('perp.model')]} />
      </div>
      <div className={s.gap}>
        <small>{t('same.gap')}</small>
        {row.reading ? <span className={`${p.num} ${s.gapFig} ${row.reading.inLine ? p.dim : row.reading.gap >= 0.05 ? s.gapHot : ''}`}>{row.reading.inLine ? t('figure.inLine') : t('figure.points', { points: pts(f, row.reading.gap) })}</span> : <span className={p.dim}>—</span>}
        {row.reading && !row.reading.inLine && eventCheaper !== null && (
          <small className={eventCheaper ? p.up : p.down}>{eventCheaper ? tp('radarPro.eventCheaper') : tp('radarPro.eventDearer')}</small>
        )}
      </div>
    </article>
  );
}

function SimilarLine({ row }: { row: SimilarRow }) {
  const t = useT('radar');
  const terms = (list: readonly Term[]) => list.map((term) => t(`terms.${term}` as `terms.${Term}`)).join(', ');
  return (
    <li className={s.similar}>
      <span className={s.similarWhat}>
        <span>
          <small>{row.venues[0]}</small> {row.titles[0]}
        </span>
        <span>
          <small>{row.venues[1]}</small> {row.titles[1]}
        </span>
      </span>
      <span className={s.reasons}>
        {row.differ.length > 0 && <span className={s.reason}>{t('similar.differ', { terms: terms(row.differ) })}</span>}
        {row.unknown.length > 0 && <span className={s.reasonSoft}>{t('similar.unknown', { terms: terms(row.unknown) })}</span>}
        {row.notes.map((n) => (
          <span key={n} className={s.reasonSoft}>
            {t('similar.agg', { text: n })}
          </span>
        ))}
      </span>
    </li>
  );
}

/** The watch: «Alert me», a line in points, and where it stands. */
function Watch() {
  const t = useT('radar');
  const f = useFormat();
  const line = useRadar((st) => st.line);
  const on = useAlerts((st) => st.on);
  const [editing, setEditing] = useState(false);
  const [points, setPoints] = useState('5');
  const [blocked, setBlocked] = useState(false);
  const kept = useRadar((st) => st.model);
  const [model, setModel] = useState(kept);
  const typed = Number(points.replace(',', '.'));
  /* The line as the engine takes it: 1 to 50 points (`watchLine`). */
  const valid = watchLine(typed) !== null;
  const save = async () => {
    if (!valid) return;
    if (!useAlerts.getState().on && !(await useAlerts.getState().turnOn())) {
      setBlocked(permissionNow() !== 'granted');
      return;
    }
    useRadar.getState().setLine(typed, model);
    setEditing(false);
    setBlocked(false);
  };
  if (line !== null && on && !editing) {
    return (
      <div className={s.watch}>
        <span className={s.watchOn}>
          <i aria-hidden="true" />
          {t('watch.on', { points: f.number(line * 100, { maximumFractionDigits: 1 }) })}
        </span>
        <button type="button" className={s.ghost} onClick={() => (setPoints(String(Math.round(line * 1000) / 10)), setModel(kept), setEditing(true))}>
          {t('watch.change')}
        </button>
        <button type="button" className={s.ghost} onClick={() => useRadar.getState().setLine(null)}>
          {t('watch.off')}
        </button>
      </div>
    );
  }
  if (!editing) {
    return (
      <div className={s.watch}>
        <button type="button" className={s.cta} onClick={() => setEditing(true)}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M4 11V7a4 4 0 018 0v4l1.5 1.5h-11zM6.5 14h3" />
          </svg>
          {t('watch.cta')}
        </button>
      </div>
    );
  }
  return (
    <form
      className={s.watch}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label className={s.field}>
        <small>{t('watch.field')}</small>
        <input inputMode="decimal" value={points} onChange={(e) => setPoints(e.target.value)} aria-invalid={!valid} />
      </label>
      <button type="submit" className={s.cta} disabled={!valid}>
        {t('watch.save', { points: valid ? f.number(typed, { maximumFractionDigits: 1 }) : '—' })}
      </button>
      <button type="button" className={s.ghost} onClick={() => setEditing(false)}>
        {t('watch.cancel')}
      </button>
      <label className={s.check}>
        <input type="checkbox" checked={model} onChange={(e) => setModel(e.target.checked)} />
        {t('watch.model')}
      </label>
      <small className={valid ? p.dim : s.bad}>{blocked ? t('watch.blocked') : valid ? t('watch.scope') : t('watch.range')}</small>
    </form>
  );
}

/** How many rows a part shows on a phone before «Show all»: the board reads in a screen or two, never ~21,600 px. */
export const FOLD_ROWS = 3;

/**
 * A part's rows: all of them on a desk; on a phone the first `FOLD_ROWS`, the rest behind «Show all N» — and back to
 * the first few with «Show fewer».
 */
function Folded<R>({ rows, fold, label, children }: { rows: readonly R[]; fold: boolean; label: string; children: (row: R) => ReactNode }) {
  const t = useT('radar');
  const [open, setOpen] = useState(false);
  const folded = fold && !open && rows.length > FOLD_ROWS;
  return (
    <>
      {(folded ? rows.slice(0, FOLD_ROWS) : rows).map(children)}
      {fold && rows.length > FOLD_ROWS && (
        <button type="button" className={s.more} aria-expanded={open} aria-label={`${label}: ${open ? t('fold.less') : t('fold.all', { n: String(rows.length) })}`} onClick={() => setOpen(!open)}>
          {open ? t('fold.less') : t('fold.all', { n: String(rows.length) })}
        </button>
      )}
    </>
  );
}

/**
 * The radar board: its name and one action, «Alert me» — how it reads, what it watches and the risk behind «i»; then
 * only the parts that hold a row: the pairs, event against perp, the look-alikes. Nothing anywhere: one quiet line.
 */
export function Radar({ desk }: { desk: boolean }) {
  useEffect(() => startRadar(), []);
  useEffect(() => readRadarWatch(), []);
  const now = useNow(3_000);
  const t = useT('radar');
  const tp = useT('predictPro');
  const events = usePredictions((st) => st.events);
  const hipEvents = usePredictions((st) => st.hip);
  const pmEvents = usePredictions((st) => st.pm);
  const meta = usePredictions((st) => st.meta);
  const tops = usePredictions((st) => st.tops);
  const pmTakerBps = usePolymarket((st) => st.config.takerBps);
  const oddsFmt = usePredictPrefs((st) => st.oddsFormat);
  const agg = useRadar((st) => st.agg);
  const aggRead = useRadar((st) => st.aggState);
  const aggAt = useRadar((st) => st.aggAt);
  const books = useRadar((st) => st.books);
  const vols = useRadar((st) => st.vols);
  const marks = useMarket((st) => st.ctx);
  const perpMids = usePerpMids((st) => st.mids);
  const rows = useMemo(() => rowsNow(now), [now, events, meta, tops, agg, books, vols, marks, perpMids]);

  /* Step 1: Structural cross-venue matching runs ONLY when HL or PM catalogs change (never on WebSocket ticks). */
  const matchedCross = useMemo<readonly CrossVenuePair[]>(() => {
    if (hipEvents.length === 0 || pmEvents.length === 0) return [];
    const toStaticSnaps = (list: typeof hipEvents, venue: 'hl' | 'pm'): VenueMarketSnap[] => {
      const snaps: VenueMarketSnap[] = [];
      for (const ev of list) {
        for (const mk of ev.markets) {
          if (mk.fallback) continue;
          const c = mk.mid ?? (mk.pm?.bestBid != null && mk.pm?.bestAsk != null ? (mk.pm.bestBid + mk.pm.bestAsk) / 2 : null);
          if (c === null) continue;
          snaps.push({
            id: ev.id,
            coin: mk.yes.coin,
            venue,
            title: ev.title,
            outcomeLabel: ev.kind === 'multi' ? mk.label : mk.yes.label,
            cls: ev.cls,
            chance: c,
            bestAsk: mk.pm?.bestAsk ?? null,
            bestBid: mk.pm?.bestBid ?? null,
            volumeUsd: mk.volume ?? ev.volume,
            closesAt: ev.closesAt,
            protocolFeeRate: mk.pm?.feeRate,
          });
        }
      }
      return snaps;
    };
    return findCrossVenuePairs(toStaticSnaps(hipEvents, 'hl'), toStaticSnaps(pmEvents, 'pm'), {
      hlFeeBps: 5,
      pmBuilderTakerBps: pmTakerBps,
    });
  }, [hipEvents, pmEvents, pmTakerBps]);

  /* Step 2: Re-price only the ~8-24 matched pairs on live book ticks in O(K) (<0.05ms). */
  const crossPairs = useMemo<readonly CrossVenuePair[]>(() => {
    if (matchedCross.length === 0) return [];
    return matchedCross
      .map((pair) => {
        const hlTop = tops[pair.hl.coin];
        const pmTop = tops[pair.pm.coin];
        const hlChance = hlTop?.bid != null && hlTop?.ask != null ? (hlTop.bid + hlTop.ask) / 2 : pair.hl.chance;
        const pmChance = pmTop?.bid != null && pmTop?.ask != null ? (pmTop.bid + pmTop.ask) / 2 : pair.pm.chance;
        const gapPts = Number(((hlChance - pmChance) * 100).toFixed(2));
        const absGapPts = Math.abs(gapPts);
        const cheaperVenue: 'hl' | 'pm' = hlChance <= pmChance ? 'hl' : 'pm';
        const pmProtoPct = (pair.pm.protocolFeeRate ?? 0.01) * pmChance * (1 - pmChance) * 100;
        const feeDragPts = Number((0.05 + pmTakerBps / 100 + pmProtoPct).toFixed(2));
        const netEdgePts = Number((absGapPts - feeDragPts).toFixed(2));
        return {
          ...pair,
          hl: { ...pair.hl, chance: hlChance, bestAsk: hlTop?.ask ?? pair.hl.bestAsk, bestBid: hlTop?.bid ?? pair.hl.bestBid },
          pm: { ...pair.pm, chance: pmChance, bestAsk: pmTop?.ask ?? pair.pm.bestAsk, bestBid: pmTop?.bid ?? pair.pm.bestBid },
          gapPts,
          absGapPts,
          cheaperVenue,
          feeDragPts,
          netEdgePts,
        };
      })
      .sort((a, b) => b.absGapPts - a.absGapPts);
  }, [matchedCross, tops, pmTakerBps]);

  const f = useFormat();
  const aggSkew = useRadar((st) => st.aggSkew);
  const aggState = aggStateNow({ aggState: aggRead, aggAt, aggSkew }, now);
  const reading = events.length === 0;
  const nothing = !reading && crossPairs.length === 0 && rows.pairs.length === 0 && rows.perp.length === 0 && rows.similar.length === 0;
  const v2 = usePredictions2();
  const [clsFilter, setClsFilter] = useState<'all' | 'crypto' | 'markets'>('all');

  const filteredPerp = useMemo(
    () => (clsFilter === 'all' ? rows.perp : rows.perp.filter((r) => r.cls === clsFilter)),
    [rows.perp, clsFilter],
  );
  const pricedPerp = useMemo(() => filteredPerp.filter((r) => r.reading !== null), [filteredPerp]);
  const thinPerp = useMemo(() => filteredPerp.filter((r) => r.reading === null), [filteredPerp]);
  const wideSignals = useMemo(() => pricedPerp.filter((r) => r.reading && !r.reading.inLine && r.reading.gap >= 0.03), [pricedPerp]);
  const maxGap = useMemo(() => {
    const gaps = [...crossPairs.map((r) => r.absGapPts / 100), ...rows.pairs.map((r) => r.gap ?? 0), ...pricedPerp.map((r) => r.reading?.gap ?? 0)];
    return gaps.length > 0 ? Math.max(...gaps) : 0;
  }, [crossPairs, rows.pairs, pricedPerp]);
  const pricesLoading = !reading && rows.perp.length > 0 && pricedPerp.length === 0 && Object.keys(perpMids).length === 0;

  return (
    <div className={`${s.radar} ${desk ? s.desk : s.phone}`}>
      <header className={s.head}>
        <div className={s.headWords}>
          <h3 className={`${p.display} ${s.h}`}>
            {t('title')}
            <Info label={t('info.label')} wide>
              <span className={s.infoBody}>
                <span>{t('lead')}</span>
                {(['match', 'chance', 'net', 'depth', 'model'] as const).map((k) => (
                  <span key={k}>{t(`info.${k}`)}</span>
                ))}
                <span>{t('watch.scope')}</span>
              </span>
            </Info>
          </h3>
        </div>
        <Watch />
      </header>

      {/* Keep internal AGG notices hidden when the second shelf is disabled. */}
      {SHELF2 &&
        (aggState === 'stale' && aggAt !== null ? (
          <p className={s.notice}>{t('agg.stale', { time: clock(f, aggAt) })}</p>
        ) : (
          aggState !== 'on' && aggState !== 'unknown' && aggState !== 'off' && <p className={s.notice}>{t(aggState === 'reading' ? 'agg.reading' : 'agg.down')}</p>
        ))}

      {!reading && !nothing && (
        <section className={s.kpis} aria-label={t('title')}>
          <div className={s.kpi}>
            <span>{tp('radarPro.kpiSignals')}</span>
            <b className={`${p.num} ${wideSignals.length > 0 ? s.kpiHot : ''}`}>{wideSignals.length}</b>
          </div>
          <div className={s.kpi}>
            <span>{tp('radarPro.kpiMaxGap')}</span>
            <b className={`${p.num} ${maxGap >= 0.03 ? s.kpiHot : ''}`}>{maxGap > 0 ? t('figure.points', { points: pts(f, maxGap) }) : '—'}</b>
          </div>
          <div className={s.kpi}>
            <span>{tp('radarPro.kpiPriced')}</span>
            <b className={p.num}>{pricedPerp.length}</b>
          </div>
          <div className={s.kpiFilters} role="group" aria-label={tp('radarPro.filterAll')}>
            {(['all', 'crypto', 'markets'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={`${s.filterPill} ${clsFilter === k ? s.filterPillOn : ''}`}
                aria-pressed={clsFilter === k}
                onClick={() => setClsFilter(k)}
              >
                {tp(k === 'all' ? 'radarPro.filterAll' : k === 'crypto' ? 'radarPro.filterCrypto' : 'radarPro.filterMarkets')}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Alerts set on events: every one in one place, each removed with one tap. */}
      <AlertsList />

      {reading && (
        <div className={s.section} aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <i key={i} className={p.skeleton} style={{ height: 96, borderRadius: 6 }} />
          ))}
        </div>
      )}
      {nothing && <p className={p.empty}>{t('same.none')}</p>}

      {crossPairs.length > 0 && (
        <section className={s.section} aria-labelledby="radar-cross-pm" data-radar-cross-pm="">
          <h4 id="radar-cross-pm" className={s.sectionHead}>
            {tp('pm.radarCrossHead')} <small className={p.num}>{crossPairs.length}</small>
          </h4>
          <div className={s.crossGrid}>
            {crossPairs.map((pair) => (
              <article key={pair.key} className={s.crossCard}>
                <div className={s.crossTop}>
                  <span className={s.crossTitle}>
                    {pair.hl.outcomeLabel && pair.hl.outcomeLabel !== 'Yes' && pair.hl.outcomeLabel !== 'No'
                      ? `${pair.hl.title} · ${pair.hl.outcomeLabel}`
                      : pair.hl.title}
                  </span>
                  <span className={`${s.crossGap} ${p.num} ${pair.netEdgePts >= 1 ? s.gapHot : ''}`}>
                    {pair.absGapPts.toFixed(1)} pt
                  </span>
                </div>
                <div className={s.crossVenues}>
                  <div className={s.crossSide}>
                    <span className={s.crossTagHl}>Hyperliquid</span>
                    <b className={p.num}>{formatChanceDisplay(pair.hl.chance, oddsFmt)}</b>
                  </div>
                  <div className={s.crossSide}>
                    <span className={s.crossTagPm}>Polymarket</span>
                    <b className={p.num}>{formatChanceDisplay(pair.pm.chance, oddsFmt)}</b>
                  </div>
                  <div className={s.crossSide}>
                    <span>{tp('pm.radarNetEdge')}</span>
                    <b className={`${p.num} ${pair.netEdgePts > 0 ? s.gapHot : ''}`}>
                      {pair.netEdgePts > 0 ? `+${pair.netEdgePts.toFixed(1)} pt` : `${pair.netEdgePts.toFixed(1)} pt`}
                    </b>
                  </div>
                </div>
                <div className={s.crossActions}>
                  <button
                    type="button"
                    className={s.ghostAct}
                    onClick={() => {
                      const st = usePredictions.getState();
                      st.setWant({ event: pair.hl.id, coin: pair.hl.coin });
                      st.openEvent(pair.hl.id);
                    }}
                  >
                    {tp('pm.openHl')}
                  </button>
                  <button
                    type="button"
                    className={s.ghostAct}
                    onClick={() => {
                      const st = usePredictions.getState();
                      st.setWant({ event: pair.pm.id, coin: pair.pm.coin });
                      st.openEvent(pair.pm.id);
                    }}
                  >
                    {tp('pm.openPm')}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {rows.pairs.length > 0 && (
        <section className={s.section} aria-labelledby="radar-same">
          <h4 id="radar-same" className={s.sectionHead}>
            {t('same.head')} <small className={p.num}>{rows.pairs.length}</small>
          </h4>
          <Folded rows={rows.pairs} fold={v2 || !desk} label={t('same.head')}>
            {(row) => <PairCard key={row.key} row={row} now={now} />}
          </Folded>
        </section>
      )}

      {filteredPerp.length > 0 && (
        <section className={s.section} aria-labelledby="radar-perp">
          <h4 id="radar-perp" className={s.sectionHead}>
            {t('perp.head')} <small className={p.num}>{pricedPerp.length}</small>
            <Info label={t('perp.head')} align="start">
              {t('perp.lead')}
            </Info>
          </h4>
          {pricesLoading ? (
            <p className={s.notice}>{tp('radarPro.loadingPrices')}</p>
          ) : pricedPerp.length === 0 ? (
            <p className={s.notice}>{tp('radarPro.noSignals')}</p>
          ) : (
            <Folded rows={pricedPerp} fold={v2 || !desk} label={t('perp.head')}>
              {(row) => <PerpCard key={row.key} row={row} now={now} />}
            </Folded>
          )}
          {thinPerp.length > 0 && (
            <details className={s.thinDetails}>
              <summary className={s.sectionHead}>
                {tp('radarPro.thinGroup', { n: String(thinPerp.length) })}
              </summary>
              <div className={s.thinStack}>
                {thinPerp.slice(0, 24).map((row) => (
                  <PerpCard key={row.key} row={row} now={now} />
                ))}
              </div>
            </details>
          )}
        </section>
      )}

      {rows.similar.length > 0 && (
        <details className={s.section}>
          <summary className={s.sectionHead}>
            {t('similar.head')} <small className={p.num}>{rows.similar.length}</small>
          </summary>
          <p className={`${p.dim} ${s.sectionLead}`}>{t('similar.lead')}</p>
          <ul className={s.similarList}>
            {rows.similar.map((row) => (
              <SimilarLine key={row.key} row={row} />
            ))}
          </ul>
        </details>
      )}

      <p className={s.risk}>
        <b>{t('risk.head')}</b>
        <Info label={t('risk.head')} side="above" align="start">
          {t('risk.body')}
        </Info>
      </p>
    </div>
  );
}
