'use client';

import { useEffect, useMemo, useState } from 'react';
import { LOCALE_INFO, type Locale } from '@/i18n/config';
import type { Messages } from '@/i18n/messages';
import { translator } from '@/i18n/t';
import type { FrameLadder, FramePosition, FrameTrade, LadderRow, StreamFrame } from '@/engine/stream';
import { pctWord, symbolOf, usdWord } from '@/lib/share/card';
import { FRAME_EVERY_MS, STATUS_EVERY_MS, type FrameShape, type FrameView } from '@/lib/stream/link';
import type { StreamRef } from '@/lib/stream/ref';
import type { StreamStatus } from '@/lib/stream/serve';
import { Mark } from '../Mark';
import s from './overlay.module.css';

type Words = Messages['stream']['overlay'];
type Say = (key: keyof Words, values?: Readonly<Record<string, string | number>>) => string;

/**
 * What the brand's dot says: no frame yet; the account as read just now; read slower, while many overlays read at once
 * or RXN's server is asked too often — calm, the frame moving on at that pace; the last frame, while the server or
 * Hyperliquid is silent.
 */
type State = 'connecting' | 'live' | 'busy' | 'reconnecting';

/** The longest an overlay told to wait (`Retry-After`) waits before it asks again. */
const LONGEST_WAIT_MS = 60_000;

const shapeOf = (): FrameShape => (typeof window === 'undefined' || window.innerWidth >= window.innerHeight ? 'wide' : 'tall');

const MINUS = '−';
/** A price or a size as Hyperliquid writes it: at most six figures, the thousands grouped. */
const figure = (n: number) => n.toLocaleString('en-US', { maximumSignificantDigits: 6 });
const dollars = (n: number) => `$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) >= 1_000 ? 0 : 2 })}`;
const toneOf = (n: number | null): 'up' | 'down' | 'flat' => (n === null || Math.abs(n) < 0.005 ? 'flat' : n > 0 ? 'up' : 'down');

/**
 * The stream overlay: what OBS's browser source draws over a trader's stream — the account's open positions in
 * percent, the ladder of the market it trades and its latest trades, with the partner link as a QR code where the account
 * is a partner. Every `FRAME_EVERY_MS` it asks RXN's server for the frame (`GET /api/stream/<id>/frame`): the server
 * reads the account and counts the frame; this page is never told whose it is, and asks Hyperliquid nothing. With the
 * switch on (the default) nothing of size, dollars, the entry, the leverage or the wallet is in the frame, and a trade's
 * time is its minute (`engine/stream.ts`); the clock then shows no seconds. While the server reads slower — many
 * overlays at once, or this network asking too often (429, waited out as `Retry-After` says) — the dot says so calmly
 * and the last frame stands, never a flicker to «Reconnecting…». A link turned off goes blank; every
 * `STATUS_EVERY_MS` it asks for the link's language — a changed one reloads the page in it — and its partner link.
 * Nothing here can be clicked: it is a picture that moves.
 */
export function Overlay({ id, hidden, locale, partner, words }: { id: string; hidden: boolean; locale: Locale; partner: StreamRef | null; words: Words }) {
  const say: Say = useMemo(() => {
    const t = translator(locale, { stream: { overlay: words } } as unknown as Messages, 'stream');
    return (key, values) => t(`overlay.${key}` as Parameters<typeof t>[0], values);
  }, [locale, words]);
  // Known once in the browser: the source's own size picks the layout, and nothing is drawn before it.
  const [shape, setShape] = useState<FrameShape | null>(null);
  const [frame, setFrame] = useState<StreamFrame | null>(null);
  const [state, setState] = useState<State>('connecting');
  const [ref, setRef] = useState<StreamRef | null>(partner);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    setShape(shapeOf());
    const resize = () => setShape(shapeOf());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  // The frame, asked for again and again — the next ask only once the last is answered, so a slow one never piles up.
  useEffect(() => {
    if (!shape || gone) return;
    let stopped = false;
    let timer = 0;
    // Busy with no frame yet is still connecting: there is nothing on screen to be slow.
    const busy = (was: State): State => (was === 'connecting' ? was : 'busy');
    const ask = async () => {
      let next = FRAME_EVERY_MS;
      try {
        const res = await fetch(`/api/stream/${id}/frame${shape === 'tall' ? '?shape=tall' : ''}`);
        if (stopped) return;
        if (res.status === 429) {
          /* asked too often from this network: wait as told, the last frame standing */
          const wait = Number(res.headers.get('retry-after'));
          next = Math.min(LONGEST_WAIT_MS, Math.max(FRAME_EVERY_MS, Number.isFinite(wait) ? wait * 1_000 : FRAME_EVERY_MS));
          setState(busy);
        } else {
          if (!res.ok) throw new Error(String(res.status));
          const body = (await res.json()) as (FrameView & { gone?: undefined }) | { gone: true };
          if (stopped) return;
          if (body.gone === true) return void setGone(true);
          if (body.frame) setFrame(body.frame);
          if (body.state === 'busy') setState(body.frame ? 'busy' : busy);
          else setState(body.state === 'live' ? 'live' : body.state === 'stale' ? 'reconnecting' : 'connecting');
        }
      } catch {
        /* no answer: the last frame stands, said to be catching up, and the next ask comes */
        if (!stopped) setState((was) => (was === 'connecting' ? was : 'reconnecting'));
      }
      if (!stopped) timer = window.setTimeout(() => void ask(), next);
    };
    void ask();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [id, shape, gone]);

  // The link's language and partner link, followed: the language — the page again; gone — blank for good.
  useEffect(() => {
    if (gone) return;
    let stopped = false;
    const ask = async () => {
      try {
        const res = await fetch(`/api/stream/${id}`, { cache: 'no-store' });
        if (stopped || !res.ok) return;
        const status = (await res.json()) as StreamStatus & { gone?: boolean };
        if (stopped) return;
        if (status?.gone === true) return void setGone(true);
        if (typeof status?.hidden !== 'boolean') return;
        if (status.locale !== locale) return void location.reload();
        setRef(status.ref ?? null);
      } catch {
        /* no answer: the overlay stands as it was, and asks again */
      }
    };
    const timer = window.setInterval(() => void ask(), STATUS_EVERY_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [id, locale, gone]);

  if (gone || !shape) return null;
  const covered = frame?.hidden ?? hidden;
  // With the switch on, a trade's time is its minute: the clock shows no seconds it does not have.
  const clock = new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, covered ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

  const brand = (
    <div className={s.brand} data-testid="stream-brand">
      <Mark size={44} />
      <span className={s.brandWord}>RXN</span>
      <span className={s.state} data-state={state}>
        <span className={s.dot} aria-hidden="true" />
        {say(state)}
      </span>
      {frame?.address && <span className={s.wallet}>{frame.address}</span>}
    </div>
  );
  const positions = (
    <section className={`${s.card} ${s.positions}`} aria-label={say('positions')} data-testid="stream-positions">
      <h2 className={s.head}>{say('positions')}</h2>
      {frame && frame.positions.length ? (
        <ul className={s.list}>
          {frame.positions.slice(0, shape === 'wide' ? 4 : 3).map((p) => (
            <Position key={p.coin} p={p} say={say} />
          ))}
        </ul>
      ) : (
        <p className={s.empty}>{frame ? say('flat') : say('connecting')}</p>
      )}
    </section>
  );
  const trades = (
    <section className={`${s.card} ${s.trades}`} aria-label={say('trades')} data-testid="stream-trades">
      <h2 className={s.head}>{say('trades')}</h2>
      {frame && frame.trades.length ? (
        <ul className={s.list}>
          {frame.trades.map((t) => (
            <Trade key={t.key} t={t} say={say} time={clock.format(t.time)} />
          ))}
        </ul>
      ) : (
        <p className={s.empty}>{frame ? say('noTrades') : say('connecting')}</p>
      )}
    </section>
  );
  const ladder = frame?.ladder ? <Ladder ladder={frame.ladder} say={say} /> : null;
  const qr = ref ? <Partner ref_={ref} say={say} /> : null;

  return (
    <main className={s.stage} data-shape={shape} data-hidden={covered} data-testid="stream-overlay">
      {shape === 'wide' ? (
        <>
          <div className={s.rail}>
            {brand}
            {positions}
            <div className={s.push} />
            {trades}
          </div>
          <div className={s.column}>
            {ladder}
            {qr}
          </div>
        </>
      ) : (
        <>
          <div className={s.top}>
            {brand}
            {positions}
          </div>
          <div className={s.bottom}>
            <div className={s.bottomMain}>
              {trades}
              {qr}
            </div>
            {ladder}
          </div>
        </>
      )}
    </main>
  );
}

function Position({ p, say }: { p: FramePosition; say: Say }) {
  const tone = toneOf(p.pct);
  const details = [
    p.size !== null ? `${figure(p.size)} ${symbolOf(p.coin)}` : null,
    p.value !== null ? dollars(p.value) : null,
    p.pnl !== null ? usdWord(p.pnl, MINUS) : null,
    p.leverage !== null ? `${figure(p.leverage)}×` : null,
    p.entry !== null ? `${say('entry')} ${figure(p.entry)}` : null,
  ].filter(Boolean);
  return (
    <li className={s.position} data-side={p.side}>
      <div className={s.positionMain}>
        <span className={s.market}>{symbolOf(p.coin)}</span>
        <span className={s.side} data-side={p.side}>
          {say('side', { side: p.side })}
        </span>
        <span className={s.pct} data-tone={tone}>
          {p.pct !== null ? pctWord(p.pct, MINUS) : '—'}
        </span>
      </div>
      {details.length > 0 && <div className={s.details}>{details.join(' · ')}</div>}
    </li>
  );
}

function Trade({ t, say, time }: { t: FrameTrade; say: Say; time: string }) {
  const tone = toneOf(t.pct);
  const what = say(t.kind, { side: t.side });
  const details = [t.size !== null ? `${figure(t.size)}` : null, t.price !== null ? `@ ${figure(t.price)}` : null, t.pnl !== null ? usdWord(t.pnl, MINUS) : null].filter(Boolean);
  return (
    <li className={s.trade}>
      <span className={s.time}>{time}</span>
      <span className={s.tradeMarket}>{symbolOf(t.coin)}</span>
      <span className={s.kind} data-side={t.side} data-kind={t.kind}>
        {what}
      </span>
      <span className={s.tradePct} data-tone={tone}>
        {t.pct !== null ? pctWord(t.pct, MINUS) : ''}
      </span>
      {details.length > 0 && <span className={s.tradeDetails}>{details.join(' · ')}</span>}
    </li>
  );
}

function Ladder({ ladder, say }: { ladder: FrameLadder; say: Say }) {
  const asks = ladder.rows.filter((r) => r.book === 'ask');
  const bids = ladder.rows.filter((r) => r.book === 'bid');
  const row = (r: LadderRow) => (
    <li key={r.price} className={s.rung} data-book={r.book} data-entry={r.entry || undefined} data-mine={r.mine ? r.mine.side : undefined}>
      <span className={s.depth} style={{ width: `${Math.round(r.depth * 100)}%` }} aria-hidden="true" />
      <span className={s.price}>{figure(r.price)}</span>
      <span className={s.marks}>
        {r.entry && <span className={s.entryTag}>{say('entry')}</span>}
        {r.mine && (
          <span className={s.mineTag} data-side={r.mine.side}>
            {say(r.mine.side)}
            {r.mine.size !== null ? ` ${figure(r.mine.size)}` : r.mine.count > 1 ? ` ×${r.mine.count}` : ''}
          </span>
        )}
      </span>
    </li>
  );
  return (
    <section className={`${s.card} ${s.ladder}`} aria-label={say('ladder', { symbol: symbolOf(ladder.coin) })} data-testid="stream-ladder">
      <h2 className={s.head}>{say('ladder', { symbol: symbolOf(ladder.coin) })}</h2>
      {(ladder.above > 0 || ladder.entry === 'above') && (
        <p className={s.edge}>
          {[ladder.entry === 'above' ? say('entryAbove') : null, ladder.above > 0 ? say('above', { count: ladder.above }) : null].filter(Boolean).join(' · ')} ↑
        </p>
      )}
      <ul className={s.rungs}>{asks.map(row)}</ul>
      <div className={s.mid}>{ladder.mid !== null ? figure(ladder.mid) : '—'}</div>
      <ul className={s.rungs}>{bids.map(row)}</ul>
      {(ladder.below > 0 || ladder.entry === 'below') && (
        <p className={s.edge}>
          {[ladder.entry === 'below' ? say('entryBelow') : null, ladder.below > 0 ? say('below', { count: ladder.below }) : null].filter(Boolean).join(' · ')} ↓
        </p>
      )}
    </section>
  );
}

function Partner({ ref_, say }: { ref_: StreamRef; say: Say }) {
  return (
    <section className={`${s.card} ${s.partner}`} aria-label={say('partner')} data-testid="stream-partner">
      <svg className={s.qr} viewBox={`-2 -2 ${ref_.qr.size + 4} ${ref_.qr.size + 4}`} role="img" aria-label={ref_.short} shapeRendering="crispEdges">
        <rect x={-2} y={-2} width={ref_.qr.size + 4} height={ref_.qr.size + 4} fill="#fff" />
        <path d={ref_.qr.d} fill="#0b0a14" />
      </svg>
      <div className={s.partnerWords}>
        <span className={s.partnerLine}>{say('partner')}</span>
        <span className={s.partnerLink}>{ref_.short}</span>
      </div>
    </section>
  );
}
