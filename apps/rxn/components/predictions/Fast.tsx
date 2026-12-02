'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/i18n/client';
import type { Format } from '@/i18n/format';
import { listChance, hasBook, usePredictions } from '@/lib/predictions/store';
import { clockWords, priceWords, stripsOf, type Strip } from '@/lib/predictions/fast';
import { holdPerpLine, startPerpMids, usePerpMids, type PerpPoint } from '@/lib/predictions/perp';
import { QUICK_STAKES, usePredictPrefs } from '@/lib/predictions/prefs';
import { useMarket } from '@/lib/market/store';
import { underlyingName } from '@/lib/predictions/names';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { EventArt } from './Art';
import { PerpLine } from './chart/PerpLine';
import { asksOf, ChanceFigure, readOf, SideButton, sidesOf, useNow, useTopsWhileSeen, useWords } from './parts';
import type { Open } from './Tile';
import s from './predictions.module.css';

/** The perp's minutes while the strip is on screen. */
export function usePerp(coin: string, box: React.RefObject<HTMLElement | null>): readonly PerpPoint[] {
  const [points, setPoints] = useState<readonly PerpPoint[]>([]);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [box]);
  useEffect(() => {
    if (!seen) return;
    return holdPerpLine(coin, setPoints);
  }, [coin, seen]);
  return points;
}

/**
 * The perp's price now, for a Fast card's «Now» and «Difference»: the last minute of its line once it is read, and until
 * then the live middle the terminal's own feed already holds (`allMids`) — never a wait for a read of its own.
 */
export function usePerpNow(coin: string, points: readonly PerpPoint[]): number | null {
  const mid = useMarket((st) => st.mids[coin] ?? null);
  const own = usePerpMids((st) => st.mids[coin] ?? null);
  const live = typeof mid === 'number' && Number.isFinite(mid) && mid > 0 ? mid : typeof own === 'number' && Number.isFinite(own) && own > 0 ? own : null;
  return points.at(-1)?.p ?? live;
}

/** A figure not read yet: a shimmer where it will stand, never a bare dash. */
export function Reading({ width = 56 }: { width?: number }) {
  return <i className={`${s.skeleton} ${s.factWait}`} style={{ width }} aria-hidden="true" />;
}

/** A question's time as a chip says it: «06:00» today, «Nov 6 08:00» later — UTC, as the question is written. */
export function dueWords(at: number, now: number, f: Format): string {
  const d = new Date(at);
  const hhmm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date(now).toDateString() ? hhmm : `${f.date(d, { month: 'short', day: 'numeric' })} ${hhmm}`;
}

/**
 * One market's strip: the question due soonest — its level to beat, the perp now against it, the time left, Up and
 * Down with their prices and payouts; the perp's last two hours drawn against the level; the market's other questions
 * as chips; and the same view on the perp itself.
 */
function StripCard({ strip, onOpen, stakeUsd }: { strip: Strip; onOpen: Open; stakeUsd: number }) {
  const box = useRef<HTMLElement>(null);
  const now = useNow(1000);
  const [id, setId] = useState(strip.lead.id);
  const event: PredictionEvent = strip.all.find((e) => e.id === id) ?? strip.lead;
  const market = event.markets[0]!;
  useTopsWhileSeen(box, useMemo(() => [market.yes.coin], [market.yes.coin]));
  useTopsWhileSeen(box, useMemo(() => [market.no.coin], [market.no.coin]), false);
  const tops = usePredictions((st) => st.tops);
  const lasts = usePredictions((st) => st.lasts);
  /* The chance and the buttons read one book (`mergedTop`): never «Chance: Thin» beside «Up 99.0¢ / Down 4.1¢». */
  const asks = asksOf(tops, market);
  const sides = sidesOf(asks);
  const chance = listChance({ tops, lasts }, market);
  const said = chance.kind === 'thin';
  const points = usePerp(strip.coin, box);
  const target = event.subject.target!;
  const price = usePerpNow(strip.coin, points);
  const diff = price !== null ? price - target : null;
  const [lean, setLean] = useState<'long' | 'short'>('long');
  const name = underlyingName(strip.coin);
  const pick = (side: 0 | 1) => onOpen(event, { leg: 0, side });
  const words = useWords();
  const { t, f } = words;
  return (
    <article ref={box} className={s.strip} aria-label={`${name} — ${event.title}`}>
      <header className={s.stripHead}>
        <EventArt event={event} size={40} />
        <div className={s.stripWords}>
          <b className={s.display}>{name}</b>
          <button type="button" className={s.stripTitle} onClick={() => onOpen(event)}>
            {event.closesAt !== null ? t('fast.settles', { when: dueWords(event.closesAt, now, f) }) : t('fast.settlesNone')}
          </button>
        </div>
        <div className={s.stripClock}>
          <small>{t('fast.endsIn')}</small>
          <span className={`${s.num} ${s.display}`}>{event.closesAt !== null ? clockWords(event.closesAt - now, words) : '—'}</span>
        </div>
      </header>
      <div className={s.stripBody}>
        <dl className={s.stripFacts}>
          <div>
            <dt>{t('fast.toBeat')}</dt>
            <dd className={s.num}>${priceWords(target)}</dd>
          </div>
          <div>
            <dt>{t('fast.now')}</dt>
            <dd className={s.num}>{price !== null ? `$${priceWords(price)}` : <Reading />}</dd>
          </div>
          <div>
            <dt>{t('fast.difference')}</dt>
            <dd className={`${s.num} ${diff === null ? '' : diff >= 0 ? s.up : s.down}`}>{diff !== null ? `${diff >= 0 ? '+' : '−'}$${priceWords(Math.abs(diff), target)}` : <Reading />}</dd>
          </div>
          <div>
            <dt>{t('fast.chance')}</dt>
            <dd>
              <ChanceFigure chance={chance} outcome={t('fast.up')} brief />
            </dd>
          </div>
        </dl>
        <div className={s.stripChart}>
          <PerpLine points={points} target={target} height={132} />
        </div>
        <div className={s.stripActs}>
          <span onPointerEnter={() => setLean('long')} onFocus={() => setLean('long')}>
            <SideButton read={readOf(tops, market)} name={t('fast.up')} price={asks.yes} state={sides.yes} said={said} tone="yes" big stakeUsd={stakeUsd} label={t('fast.upLabel', { market: name, price: priceWords(target) })} onPick={() => pick(0)} />
          </span>
          <span onPointerEnter={() => setLean('short')} onFocus={() => setLean('short')}>
            <SideButton read={readOf(tops, market)} name={t('fast.down')} price={asks.no} state={sides.no} said={said} tone="no" big stakeUsd={stakeUsd} label={t('fast.downLabel', { market: name, price: priceWords(target) })} onPick={() => pick(1)} />
          </span>
          {/* The same view on the perp itself: its ticket filled with the side — never an order sent. */}
          <a className={s.perpLink} href={`/trade?market=${encodeURIComponent(strip.coin)}&side=${lean}`}>
            {t('fast.perp')}<small>{t('fast.perpSide', { side: lean, market: name })}</small>
          </a>
        </div>
      </div>
      {strip.all.length > 1 && (
        <div className={`${s.chips} ${s.stripChips}`} role="group" aria-label={t('fast.questions', { market: name })}>
          {strip.all.slice(0, 12).map((e) => (
            <button
              key={e.id}
              type="button"
              className={`${s.chip} ${e.id === event.id ? s.chipOn : ''}`}
              aria-pressed={e.id === event.id}
              onClick={(click) => {
                setId(e.id);
                click.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
              }}
            >
              ${priceWords(e.subject.target!)} · {e.closesAt !== null ? dueWords(e.closesAt, now, f) : ''}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

/** Whether a strip has real live activity (24h volume or quoted mid in the lead/any short event) vs an empty/unquoted book. */
function isActiveStrip(strip: Strip): boolean {
  return strip.all.some((e) => {
    const m = e.markets[0];
    if (!m) return false;
    return (e.volume ?? 0) > 0 || (m.mid !== null && m.mid > 0.02 && m.mid < 0.98);
  });
}

/**
 * Fast: a strip for each market Hyperliquid asks a short price question about — active & liquid markets first
 * (BTC, ETH, SOL, HYPE, active HIP-3), with live perp mids and quick stake payout previews; quiet unquoted markets tucked
 * cleanly behind a toggle so the board never floods with «No offers».
 */
export function Fast({ onOpen }: { onOpen: Open }) {
  const events = usePredictions((st) => st.events);
  const status = usePredictions((st) => st.status);
  const dayRead = usePredictions((st) => st.ctxs.size > 0);
  const now = useNow(60_000);
  const strips = useMemo(() => stripsOf(dayRead ? events.filter(hasBook) : events, now), [events, dayRead, now]);
  const stripCoinsKey = useMemo(() => strips.map((st) => st.coin).join(','), [strips]);
  useEffect(() => {
    if (!stripCoinsKey) return;
    return startPerpMids(stripCoinsKey.split(','));
  }, [stripCoinsKey]);
  const stakeUsd = usePredictPrefs((st) => st.quickStake);
  const setStake = usePredictPrefs((st) => st.setQuickStake);
  const [showQuiet, setShowQuiet] = useState(false);
  const active = useMemo(() => strips.filter(isActiveStrip), [strips]);
  const quiet = useMemo(() => strips.filter((st) => !isActiveStrip(st)), [strips]);
  const shown = active.length > 0 ? active : strips;
  const { t } = useWords();
  const tp = useT('predictPro');
  if (strips.length === 0)
    return (
      <div className={s.strips} aria-busy={events.length === 0 || undefined}>
        {events.length === 0
          ? [0, 1, 2].map((i) => <i key={i} className={s.skeleton} style={{ height: 220, borderRadius: 14 }} />)
          : <p className={s.empty}>{status === 'down' ? t('tab.down') : t('fast.none')}</p>}
      </div>
    );
  return (
    <div className={s.fastWrap}>
      <div className={s.fastBar}>
        <span className={s.fastLiveBadge}>
          <i className={s.liveDot} aria-hidden="true" />
          {tp('fastPro.liveCount', { n: String(shown.length) })}
        </span>
        <div className={s.fastStakes} role="group" aria-label={tp('fastPro.stakeLabel')}>
          <span className={s.dim}>{tp('fastPro.stakeLabel')}:</span>
          {QUICK_STAKES.map((q) => (
            <button
              key={q}
              type="button"
              className={`${s.fastStakeBtn} ${stakeUsd === q ? s.fastStakeBtnOn : ''}`}
              aria-pressed={stakeUsd === q}
              onClick={() => setStake(q)}
            >
              ${q}
            </button>
          ))}
        </div>
      </div>
      <div className={s.strips}>
        {shown.map((strip) => (
          <StripCard key={strip.coin} strip={strip} onOpen={onOpen} stakeUsd={stakeUsd} />
        ))}
      </div>
      {active.length > 0 && quiet.length > 0 && (
        <div className={s.fastQuietWrap}>
          <button type="button" className={s.more} onClick={() => setShowQuiet((v) => !v)}>
            {showQuiet ? tp('fastPro.quietHide') : tp('fastPro.quietToggle', { n: String(quiet.length) })}
          </button>
          {showQuiet && (
            <div className={s.strips} style={{ marginTop: 12, opacity: 0.8 }}>
              {quiet.map((strip) => (
                <StripCard key={strip.coin} strip={strip} onOpen={onOpen} stakeUsd={stakeUsd} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
