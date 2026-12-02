'use client';

import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { DESK, POSTER, POSTER_DESK_FROM, POSTER_PHONE_UPTO } from '@/lib/landing';
import { INTERVALS, TICKET2_SHARES, axisOf, candlesIn, dayOf, intervalOf, niceStep, priceScale, ticksOf, CANDLE, type ChartFormat, type ChartLang, type ScreenWords } from '@/lib/landing-screen';
import s from './screen.module.css';

/**
 * The hero's screen: rxn.gg/trade as a visitor without a wallet opens it — the bar, the market's header, the
 * chart, the book, the ticket and the positions on a desk — the bar by sections and the new ticket where this build's
 * terminal has them (`ScreenWords.groups`, `ScreenWords.ticket2`); the phone's page below, less the tab bar at its foot, which
 * the page itself carries on a phone — drawn at the terminal's own
 * measures (`screen.module.css`) and made smaller to the column as one picture. Words from the server (`screen-words.ts`),
 * figures from the live code (`live.tsx`) through the terminal's own formatters; with none yet, every word stands and the
 * figures' room is empty, so nothing moves when they come.
 */

export type Candle = Readonly<{ t: number; o: number; h: number; l: number; c: number; v: number }>;
/** A level as the book writes it, with its depth as a share of the deepest drawn. */
export type ScreenRow = Readonly<{ price: string; size: string; total: string; share: number }>;
/** A side's levels nearest first. */
export type ScreenBook = Readonly<{ asks: readonly ScreenRow[]; bids: readonly ScreenRow[] }>;

export type ScreenData = Readonly<{
  price: string;
  change: string | null;
  up: boolean;
  volume: string;
  funding: string;
  fundingUp: boolean;
  candles: readonly Candle[] | null;
  /**
   * Whether the venue keeps answering the screen's reads — its candles and its book (`heroLive`). Figures kept
   * through reads that fail stay drawn, but they are not live: no «Live» stands over them, and the poster comes back.
   */
  live: boolean;
  /** The chart's figures, in the chart core's language. */
  chart: ChartFormat;
  /** The desk's nine levels a side, the phone's six. */
  desk: ScreenBook | null;
  phone: ScreenBook | null;
  mark: string | null;
  markDir: 'up' | 'down' | null;
  spread: string | null;
}>;

/** The words, handed down once by the slot the server draws (`slots.tsx`). */
export const ScreenWordsContext = createContext<ScreenWords | null>(null);
export const useScreenWords = () => useContext(ScreenWordsContext);

/** A length of the terminal's, on this screen. */
const u = (n: number) => `calc(var(--u) * ${n})`;
const box = (x: number, y: number, w?: number, h?: number): CSSProperties => ({ left: u(x), top: u(y), ...(w !== undefined && { width: u(w) }), ...(h !== undefined && { height: u(h) }) });

/** An empty figure's room. */
const Blank = ({ w = 48 }: { w?: number }) => <span className={s.blank} style={{ width: u(w) }} />;
const or = (value: string | null | undefined, w?: number): ReactNode => (value == null ? <Blank w={w} /> : value);

function Svg({ w, h = w, view, sw = 1.6, children }: { w: number; h?: number; view: string; sw?: number; children: ReactNode }) {
  return (
    <svg viewBox={view} style={{ width: u(w), height: u(h) }} fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function Mark({ size }: { size: number }) {
  return (
    <svg viewBox="-4 -4 72 72" style={{ width: u(size), height: u(size) }} aria-hidden="true">
      <path d="M14 4H60V50L50 60H4V14Z" fill="#0B0A14" stroke="#C9A2FF" strokeWidth="2.5" />
      <path d="M17 17L27 27M37 37L47 47" stroke="#9945FF" strokeWidth="7" />
      <path d="M12 52L62 2" stroke="#FF681C" strokeWidth="8" />
    </svg>
  );
}

/** The terminal's glyphs, each as it draws it. */
const G = {
  chev: <path d="M4 6l4 4 4-4" />,
  barChev: <path d="M4.5 6.5L8 10l3.5-3.5" />,
  globe: (
    <>
      <circle cx="10" cy="10" r="7.25" />
      <path d="M2.75 10h14.5M10 2.75c2 2.1 3 4.5 3 7.25s-1 5.15-3 7.25c-2-2.1-3-4.5-3-7.25s1-5.15 3-7.25z" />
    </>
  ),
  gear: (
    <>
      <path d="M8.6 2.75h2.8l.45 2.05 1.4.8 2-.65 1.4 2.43-1.55 1.42v1.6l1.55 1.42-1.4 2.43-2-.65-1.4.8-.45 2.05H8.6l-.45-2.05-1.4-.8-2 .65-1.4-2.43L4.9 10.8V9.2L3.35 7.78l1.4-2.43 2 .65 1.4-.8z" />
      <circle cx="10" cy="10" r="2.4" />
    </>
  ),
  layout: (
    <>
      <rect x="1.5" y="1.5" width="8" height="8" rx="0.8" />
      <rect x="11.5" y="1.5" width="2" height="8" rx="0.8" />
      <rect x="1.5" y="11.5" width="12" height="3" rx="0.8" />
      <rect x="15.5" y="1.5" width="3" height="13" rx="0.8" />
    </>
  ),
  bell: (
    <>
      <path d="M4 6.6a4 4 0 0 1 8 0v2.6l1.2 2H2.8L4 9.2z" />
      <path d="M6.6 13.2a1.5 1.5 0 0 0 2.8 0" />
    </>
  ),
  search: (
    <>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" />
    </>
  ),
  chart: <path d="M3 13V8M7 13V3M11 13V6" />,
  book: <path d="M2 4h8M2 8h12M2 12h6" />,
  positions: <path d="M2.5 5.5h11v8h-11zM6 5.5V3h4v2.5M2.5 9h11" />,
  trade: <path d="M2 11l4-4 3 3 5-6" />,
  pick: <path d="M3 4.5 6 7.5l3-3" />,
  sliders: (
    <>
      <path d="M2 4.5h6.5M12.5 4.5H14M2 11.5h1.5M7.5 11.5H14" />
      <circle cx="10.5" cy="4.5" r="2" />
      <circle cx="5.5" cy="11.5" r="2" />
    </>
  ),
  pulse: <path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />,
  pen: (
    <>
      <path d="M15 4l5 5L9 20H4v-5z" />
      <path d="M13 6l5 5" />
    </>
  ),
  lever: <path d="M2.5 4.5 6 8l3.5-3.5" />,
  /* The bar's Deposit and Portfolio (`lib/bar/html.ts`), and the new ticket's Guard (`ticket2/parts.tsx`), on the 24 grid. */
  deposit: <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  portfolio: (
    <>
      <path d="M12 3a9 9 0 1 0 9 9h-9z" />
      <path d="M15 3.5A9 9 0 0 1 20.5 9H15z" />
    </>
  ),
  shield: <path d="M12 3 5 6v6c0 4.2 3 7.4 7 9 4-1.6 7-4.8 7-9V6l-7-3Z" />,
};

/** Bots' glyph in the bar (`lib/bar/html.ts`), on the 24 grid. */
const BOTS = (
  <>
    <rect x="5" y="8" width="14" height="11" rx="3" />
    <path d="M12 8V4.5M9.5 13h.01M14.5 13h.01M9.5 16.5h5M2.5 12.5v3M21.5 12.5v3" />
  </>
);

/** The chart's drawing tools down its left side (the chart core's), with their small corner where a tool has more. */
const TOOLS: readonly (readonly [ReactNode, 'on' | 'more' | 'plain' | 'magnet' | 'off' | 'sep'])[] = [
  [
    <>
      <path d="M5 3l13 6.5-5.5 1.8L10.7 17z" />
      <path d="M12.5 11.3 19 18" />
    </>,
    'on',
  ],
  [
    <>
      <path d="M5.5 18.5 18.5 5.5" />
      <path d="M6.5 19a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0" />
      <path d="M20.5 5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0" />
    </>,
    'more',
  ],
  [<path key="f" d="M4 5h16M4 9.5h12M4 13h14M4 16.5h10M4 20h16" />, 'plain'],
  [<path key="r" d="M5 6h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z" />, 'more'],
  [<path key="m" d="M3 17 17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2" />, 'more'],
  [<path key="p" d="M4 4h16v7H4zM4 13h16v7H4zM12 10V6M10 8l2-2 2 2" />, 'more'],
  [null, 'sep'],
  [<path key="u" d="M6 3v8a6 6 0 0 0 12 0V3M6 3h3v8a3 3 0 0 0 6 0V3h3M6 7h3M15 7h3" />, 'magnet'],
  [<path key="l" d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />, 'off'],
  [<path key="e" d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.4 3.3M6.6 6.6A16 16 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" />, 'off'],
  [<path key="t" d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />, 'off'],
  [null, 'sep'],
  [<path key="y" d="M12 3 2 8l10 5 10-5zM2 13l10 5 10-5M2 17.5l10 5 10-5" />, 'plain'],
];

const Info = () => <span className={s.info}>i</span>;
const Coin = () => <img className={s.coin} src="/coins/btc.webp" alt="" />;
const MARKET = `${DESK.coin}-USD`;

/* ------------------------------------------------------------------ the chart -- */

/** The chart's dotted grid, as the chart core draws it on the block's glass. */
const DOTS = 'rgba(33,27,54,.75)';

type Pane = Readonly<{ width: number; mainH: number; volH: number; timeH: number }>;

/** The small hook from the highest or lowest figure to its wick: from the left of the wick, or from its right in the pane's left half. */
const hook = (x: number, y: number, down: number, half: number) => (x < half ? `M${x + 7} ${y}h-5v${down}` : `M${x - 7} ${y}h5v${down}`);

/** The highest or lowest price beside its hook, on the side of the wick with room — the chart core's way. */
function Extreme({ x, y, width, half, text }: { x: number; y: number; width: number; half: number; text: string }) {
  const side: CSSProperties = x < half ? { left: u(x + 9) } : { right: u(width - (x - 9)) };
  return (
    <span className={`${s.abs} ${s.extreme}`} style={{ ...side, top: u(y) }}>
      {text}
    </span>
  );
}

/** The plot: the candles of the hour, their scale, the last price on it, the volume under them and the days at the foot. */
function Plot({ d, pane, x, y, lang }: { d: ScreenData | null; pane: Pane; x: number; y: number; lang: ChartLang }) {
  const { width, mainH, volH, timeH } = pane;
  const axis = axisOf(lang);
  const main = width - axis;
  const all = d?.candles ?? null;
  const bars = all && all.length > 0 ? all.slice(-candlesIn(main)) : null;
  const line = '#211b36';
  const frame = (
    <>
      <i className={s.abs} style={{ ...box(main, 0, 1, mainH + 1 + volH), background: line }} />
      <i className={s.abs} style={{ ...box(0, mainH, main + axis, 1), background: line }} />
    </>
  );
  if (!d || !bars) return <div className={s.abs} style={box(x, y, main + axis, mainH + 1 + volH + timeH)}>{frame}</div>;
  const scale = priceScale(bars, mainH);
  const step = niceStep(scale.top - scale.foot, 9);
  const levels = ticksOf(scale.foot, scale.top, step).filter((v) => scale.y(v) > 8 && scale.y(v) < mainH - 8);
  const cx = (i: number) => main - CANDLE.right - (bars.length - 1 - i) * CANDLE.step;
  const last = bars[bars.length - 1]!;
  const lastUp = last.c >= last.o;
  const vMax = Math.max(...bars.map((b) => b.v)) || 1;
  const vTop = vMax / 0.84;
  const vy = (v: number) => volH - (v / vTop) * volH;
  const vStep = niceStep(vTop, 3);
  const vLevels = ticksOf(vStep, vTop, vStep).filter((v) => vy(v) > 8);
  const hiAt = bars.reduce((best, b, i) => (b.h > bars[best]!.h ? i : best), 0);
  const loAt = bars.reduce((best, b, i) => (b.l < bars[best]!.l ? i : best), 0);
  const days = bars.flatMap((b, i) => (new Date(b.t).getHours() === 0 && new Date(b.t).getMinutes() === 0 ? [{ x: cx(i), text: dayOf(b.t) }] : []));
  const half = CANDLE.body / 2;
  return (
    <div className={s.abs} style={box(x, y, main + axis, mainH + 1 + volH + timeH)}>
      <svg className={s.abs} viewBox={`0 0 ${main} ${mainH}`} style={box(0, 0, main, mainH)} aria-hidden="true">
        <g stroke={DOTS} strokeWidth="1" strokeDasharray="2 2">
          {levels.map((v) => (
            <line key={v} x1="0" x2={main} y1={scale.y(v)} y2={scale.y(v)} />
          ))}
          {days.map((x) => (
            <line key={x.text} x1={x.x} x2={x.x} y1="0" y2={mainH} />
          ))}
        </g>
        {bars.map((b, i) => {
          const color = b.c >= b.o ? '#14f195' : '#ff4b3a';
          const top = scale.y(Math.max(b.o, b.c));
          return (
            <g key={b.t}>
              <line x1={cx(i)} x2={cx(i)} y1={scale.y(b.h)} y2={scale.y(b.l)} stroke={color} strokeWidth="1" />
              <rect x={cx(i) - half} y={top} width={CANDLE.body} height={Math.max(1, scale.y(Math.min(b.o, b.c)) - top)} fill={color} />
            </g>
          );
        })}
        <line x1="0" x2={main} y1={scale.y(last.c)} y2={scale.y(last.c)} stroke={lastUp ? '#14f195' : '#ff4b3a'} strokeWidth="1" strokeDasharray="4 3" />
        <path d={hook(cx(hiAt), scale.y(bars[hiAt]!.h) - 4, 3, main / 2)} stroke="#9896ab" strokeWidth="1" fill="none" />
        <path d={hook(cx(loAt), scale.y(bars[loAt]!.l) + 4, -3, main / 2)} stroke="#9896ab" strokeWidth="1" fill="none" />
      </svg>
      <Extreme x={cx(hiAt)} y={scale.y(bars[hiAt]!.h) - 12} width={main + axis} half={main / 2} text={d.chart.grid(bars[hiAt]!.h)} />
      <Extreme x={cx(loAt)} y={scale.y(bars[loAt]!.l) - 2} width={main + axis} half={main / 2} text={d.chart.grid(bars[loAt]!.l)} />
      {levels.map((v) => (
        <span key={v} className={`${s.abs} ${s.axis}`} style={box(main + 8, scale.y(v) - 8)}>
          {d.chart.grid(v)}
        </span>
      ))}
      <span className={`${s.abs} ${s.tag}`} style={{ ...box(main + 1, scale.y(last.c) - 9), background: lastUp ? '#14f195' : '#ff4b3a' }}>
        {d.chart.grid(last.c)}
      </span>
      <svg className={s.abs} viewBox={`0 0 ${main} ${volH}`} style={box(0, mainH + 1, main, volH)} aria-hidden="true">
        <g stroke={DOTS} strokeWidth="1" strokeDasharray="2 2">
          {vLevels.map((v) => (
            <line key={v} x1="0" x2={main} y1={vy(v)} y2={vy(v)} />
          ))}
          {days.map((x) => (
            <line key={x.text} x1={x.x} x2={x.x} y1="0" y2={volH} />
          ))}
        </g>
        {bars.map((b, i) => (
          <rect key={b.t} x={cx(i) - half} y={vy(b.v)} width={CANDLE.body} height={volH - vy(b.v)} fill={b.c >= b.o ? 'rgba(20,241,149,.5)' : 'rgba(255,75,58,.5)'} />
        ))}
      </svg>
      {vLevels.map((v) => (
        <span key={v} className={`${s.abs} ${s.axis}`} style={box(main + 8, mainH + 1 + vy(v) - 8)}>
          {d.chart.volumeTick(v)}
        </span>
      ))}
      {days.map((x) => (
        <span key={x.text} className={`${s.abs} ${s.axis}`} style={{ ...box(x.x, mainH + 1 + volH + 5), transform: 'translateX(-50%)' }}>
          {x.text}
        </span>
      ))}
      {frame}
    </div>
  );
}

/**
 * The chart's bar: the tick line, the pinned intervals with 1h chosen, the indicators, the live state, its settings. The
 * state says «Live» only while the venue keeps answering the screen's reads (`isLive`) — not while candles it
 * answered once stand on the chart; until then, and once the reads stop answering, its room stays, empty.
 */
function ChartBar({ w, phone, live }: { w: ScreenWords; phone: boolean; live: boolean }) {
  const words = w.chartBar;
  return (
    <div className={`${s.abs} ${s.cbar} ${phone ? s.cbarPhone : ''}`} style={phone ? { width: u(354) } : undefined}>
      <span className={s.chips}>
        <span className={`${s.chip} ${s.chipTick}`}>{w.tick}</span>
        {/* On a phone the chart core pins what fits at 44 px a chip: Tick, 15m and 1h. */}
        {INTERVALS[phone ? 'phone' : 'desk'].map(([n, unit]) => (
          <span key={`${n}${unit}`} className={`${s.chip} ${n === 1 && unit === 'hour' ? s.chipOn : ''}`}>
            {intervalOf(n, unit, w.chartBar, w.lang)}
          </span>
        ))}
        <span className={s.cicon}>
          <Svg w={12} view="0 0 12 12" sw={1.5}>
            {G.pick}
          </Svg>
        </span>
      </span>
      <span className={s.ind} style={phone ? { width: u(44), padding: 0, justifyContent: 'center' } : undefined}>
        <Svg w={16} view="0 0 24 24" sw={1.5}>
          {G.pulse}
        </Svg>
        {!phone && <span>{words.indicators}</span>}
      </span>
      {phone && (
        <span className={s.drawBtn}>
          <Svg w={18} view="0 0 24 24" sw={1.5}>
            {G.pen}
          </Svg>
        </span>
      )}
      <span className={s.live} style={{ ...(phone ? { border: 0, padding: `0 ${u(3)}`, gap: 0 } : undefined), ...(live ? undefined : { visibility: 'hidden' }) }}>
        <span className={s.dot} />
        {!phone && words.live}
      </span>
      <span className={s.cicon}>
        <Svg w={16} view="0 0 16 16" sw={1.4}>
          {G.sliders}
        </Svg>
      </span>
    </div>
  );
}

/** The last candle's figures over the chart, as the chart core writes them. */
function Ohlc({ w, d }: { w: ScreenWords; d: ScreenData | null }) {
  const k = w.chartBar.ohlcv;
  const last = d?.candles?.at(-1) ?? null;
  if (!d || !last) return null;
  const up = last.c >= last.o;
  const change = ((last.c - last.o) / last.o) * 100;
  const figure = (key: string, value: string, tone?: string) => (
    <span key={key}>
      <span className={s.key}>{key}</span>
      <span className={tone}>{value}</span>
    </span>
  );
  return (
    <div className={`${s.abs} ${s.ohlc}`}>
      <span className={s.key}>{d.chart.moment(last.t)}</span>
      {figure(k.o, d.chart.price(last.o))}
      {figure(k.h, d.chart.price(last.h))}
      {figure(k.l, d.chart.price(last.l))}
      {figure(k.c, d.chart.price(last.c), up ? s.up : s.dn)}
      {figure(k.v, d.chart.volume(last.v))}
      {figure(k.change, d.chart.pct(change), up ? s.up : s.dn)}
    </div>
  );
}

function Rail() {
  return (
    <div className={`${s.abs} ${s.rail}`}>
      {TOOLS.map(([glyph, kind], i) =>
        kind === 'sep' ? (
          <span key={i} className={s.sep} />
        ) : (
          <span key={i} className={`${s.tool} ${kind === 'on' ? s.toolOn : kind === 'magnet' ? s.toolMag : kind === 'off' ? s.toolOff : ''}`}>
            <Svg w={20} view="0 0 24 24" sw={1.5}>
              {glyph}
            </Svg>
            {kind === 'more' && <span className={s.corner} />}
          </span>
        ),
      )}
    </div>
  );
}

const Water = ({ size, x, y }: { size: number; x: number; y: number }) => (
  <span className={`${s.abs} ${s.water}`} style={{ ...box(x, y), fontSize: u(size) }}>
    {MARKET}
  </span>
);

/* ------------------------------------------------------------------- the desk -- */

function Win({ at, icon, title, front = false, children }: { at: readonly [number, number, number, number]; icon: ReactNode; title: string; front?: boolean; children: ReactNode }) {
  return (
    <div className={`${s.abs} ${s.win} ${front ? s.front : ''}`} style={box(...at)}>
      <div className={s.winHead}>
        <span className={s.winIcon}>
          <Svg w={16} view="0 0 16 16" sw={1.7}>
            {icon}
          </Svg>
        </span>
        <span className={s.winTitle}>{title}</span>
      </div>
      <div className={s.winBody}>{children}</div>
    </div>
  );
}

function DeskRow({ row, kind }: { row: ScreenRow; kind: 'ask' | 'bid' }) {
  return (
    <div className={s.row}>
      <i className={`${s.bar1} ${kind === 'ask' ? s.askBar : s.bidBar}`} style={{ width: `${(row.share * 100).toFixed(1)}%` }} />
      <span className={`${s.px} ${kind === 'ask' ? s.dn : s.up}`}>{row.price}</span>
      <span>{row.size}</span>
      <span className={s.total}>{row.total}</span>
    </div>
  );
}

const Waiting = ({ n }: { n: number }) => (
  <>
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className={s.row}>
        <span className={s.wait} />
        <span className={s.wait} style={{ marginLeft: 'auto' }} />
        <span className={s.wait} style={{ marginLeft: 'auto' }} />
      </div>
    ))}
  </>
);

/** A side of the desk's book: ten rows, as the terminal draws it while the positions band stands at its least. */
const DESK_ROWS = 10;

function DeskBook({ w, d }: { w: ScreenWords; d: ScreenData | null }) {
  const book = d?.desk ?? null;
  return (
    <>
      <div className={s.tabs}>
        <span className={`${s.tab} ${s.tabOn}`}>{w.bookTab}</span>
        <span className={s.tab}>{w.tradesTab}</span>
        <span className={s.group}>
          1
          <Svg w={10} view="0 0 16 16" sw={1.8}>
            {G.chev}
          </Svg>
        </span>
      </div>
      <div className={s.ladder}>
        <div className={`${s.row} ${s.heads}`}>
          <span>{w.price}</span>
          <span>{w.size}</span>
          <span className={s.total}>{w.total}</span>
        </div>
        <div className={`${s.side} ${s.sideAsks}`}>{book ? [...book.asks].reverse().map((r) => <DeskRow key={`a${r.price}`} row={r} kind="ask" />) : <Waiting n={DESK_ROWS} />}</div>
        <div className={s.spread}>
          <span className={`${s.mark} ${d?.markDir === 'down' ? s.dn : d?.markDir === 'up' ? s.up : ''}`}>{or(d?.mark, 64)}</span>
          <span className={s.spreadText}>{d?.spread ?? ''}</span>
        </div>
        <div className={s.side}>{book ? book.bids.map((r) => <DeskRow key={`b${r.price}`} row={r} kind="bid" />) : <Waiting n={DESK_ROWS} />}</div>
      </div>
    </>
  );
}

function Ticket({ w }: { w: ScreenWords }) {
  return (
    <div className={s.ticket}>
      <div className={s.seg2}>
        <span className={`${s.segItem} ${s.segLong}`}>{w.long}</span>
        <span className={s.segItem}>{w.short}</span>
      </div>
      <div className={s.form}>
        <div className={s.kinds}>
          {w.kinds.map((k, i) => (
            <span key={k} className={`${s.kind} ${i === 0 ? s.kindOn : ''}`}>
              {k}
            </span>
          ))}
        </div>
        <div className={s.leverRow}>
          <span className={s.seg} style={{ height: u(36), fontSize: u(13) }}>
            <span className={`${s.segBtn} ${s.segOn}`}>{w.isolated}</span>
            <span className={s.segBtn}>{w.cross}</span>
          </span>
          <span className={s.lever}>
            2×
            <Svg w={10} view="0 0 12 12">
              {G.lever}
            </Svg>
          </span>
        </div>
        <div style={{ display: 'flex', height: u(32) }}>
          <span className={s.seg} style={{ fontSize: u(12) }}>
            {w.amounts.map((a, i) => (
              <span key={a} className={`${s.segBtn} ${i === 0 ? s.segOn : ''}`}>
                {a}
              </span>
            ))}
          </span>
        </div>
        <div className={s.field}>
          <span className={s.amount}>0.00</span>
          <span>USDC</span>
        </div>
        <div className={s.options}>
          <span className={s.check}>
            <i className={s.box} />
            {w.tpsl}
          </span>
          <span className={s.check}>
            <i className={s.box} />
            {w.reduceOnly}
          </span>
        </div>
        <div className={s.guard}>
          <span className={s.guardText}>
            <b>Guard</b> <i>·</i> {w.guardLine}
          </span>
          <Info />
          <span className={s.switch}>
            <span className={s.knob} />
          </span>
        </div>
        {/* The terminal's own wallet button in the ticket's place (`components/ConnectWallet.tsx`, `wide`): the bar's violet,
            not the trade's orange — one colour for Connect on the hero and in the terminal. */}
        <div className={s.send}>
          <span className={s.connectWide}>{w.connectWallet}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * The new ticket as a visitor without a wallet sees it (`components/trading/ticket2/`): the market with Isolated,
 * the leverage and the Guard as chips; Long | Short; the person's own money, empty, in dollars, and under it in the same
 * frame the position it opens at 2×, a dash; the quick shares of the balance; «More options» closed, saying what is in it;
 * the wallet's button in the order's place, and the way to play money.
 */
function Ticket2({ w, t }: { w: ScreenWords; t: NonNullable<ScreenWords['ticket2']> }) {
  return (
    <div className={s.t2}>
      <div className={s.t2Head}>
        <span className={s.t2Name}>{MARKET}</span>
        <span className={s.t2Chip}>{t.isolated}</span>
        <span className={s.t2Lever}>
          2×
          <Svg w={10} view="0 0 12 12">
            {G.lever}
          </Svg>
        </span>
        <span className={`${s.t2Chip} ${s.t2Guard}`}>
          <Svg w={13} view="0 0 24 24" sw={2}>
            {G.shield}
          </Svg>
          {t.guard}
        </span>
      </div>
      <div className={s.t2Sides}>
        <span className={`${s.t2Side} ${s.t2Long}`}>{t.long}</span>
        <span className={s.t2Side}>{t.short}</span>
      </div>
      <div className={s.t2Group}>
        <span className={s.t2Label}>{t.amount}</span>
        <div className={s.t2Money}>
          <div className={s.t2Amount}>
            <span className={s.t2Zero}>0</span>
            <span className={s.t2Unit}>
              $
              <Svg w={11} view="0 0 12 12">
                {G.lever}
              </Svg>
            </span>
          </div>
          <div className={s.t2Says}>
            <span>{t.makes}</span>
            <b>—</b>
          </div>
        </div>
        <div className={s.t2Shares}>
          {TICKET2_SHARES.map((pct) => (
            <span key={pct} className={s.t2Share}>
              {pct}%
            </span>
          ))}
        </div>
      </div>
      <div className={s.t2Options}>
        <span className={s.t2OptionsLabel}>{t.options}</span>
        <span className={s.t2Hint}>{t.hint}</span>
        <Svg w={11} view="0 0 12 12">
          {G.lever}
        </Svg>
      </div>
      {/* The terminal's own wallet button in the ticket's place, violet, and under it the way to play money. */}
      <span className={s.connectWide}>{w.connectWallet}</span>
      <span className={s.t2Play}>{t.play}</span>
    </div>
  );
}

function Positions({ w }: { w: ScreenWords }) {
  return (
    <>
      <div className={s.ptabs}>
        {w.guestTabs.map((name, i) => (
          <span key={name} className={`${s.tab} ${i === 0 ? s.tabOn : ''}`}>
            {name}
          </span>
        ))}
      </div>
      <div className={s.guestHead}>
        {w.guestCols.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className={s.guestEmpty}>
        {/* No orange «Connect» beside it: the terminal has none here — Connect is the bar's and the ticket's, violet. */}
        <span>{w.guestEmpty}</span>
      </div>
    </>
  );
}

const DESK_PANE: Pane = { width: 726, mainH: 404, volH: 69, timeH: 26 };
const PHONE_PANE: Pane = { width: 354, mainH: 225, volH: 48, timeH: 26 };

export function DeskScreen({ w, d }: { w: ScreenWords; d: ScreenData | null }) {
  return (
    <div className={s.desk}>
      <div className={`${s.abs} ${s.bar}`}>
        <span className={s.brand}>
          <Mark size={28} />
          <span className={s.word}>RXN</span>
        </span>
        {w.groups ? (
          /* The bar by sections: each section with its ▾, Trade lit — the terminal stands under it. */
          <span className={`${s.links} ${s.groups}`}>
            {w.nav.map(([id, name, menu]) => (
              <span key={id} className={`${s.link} ${id === 'trade' ? s.here : ''}`}>
                {name}
                {menu && (
                  <span style={{ opacity: 0.7 }}>
                    <Svg w={14} view="0 0 16 16">
                      {G.barChev}
                    </Svg>
                  </span>
                )}
              </span>
            ))}
          </span>
        ) : (
          <span className={s.links}>
            {w.nav.map(([id, name]) => (
              <span key={id} className={`${s.link} ${id === 'trade' ? s.here : ''} ${id === 'bots' ? s.bots : ''}`}>
                {id === 'bots' && (
                  <Svg w={17} view="0 0 24 24">
                    {BOTS}
                  </Svg>
                )}
                {name}
              </span>
            ))}
            <span className={s.link}>
              {w.more}
              <span style={{ opacity: 0.7 }}>
                <Svg w={14} view="0 0 16 16">
                  {G.barChev}
                </Svg>
              </span>
            </span>
          </span>
        )}
        <span className={s.end}>
          {/* The mode switch with Demo alone: never «Live» on a picture of the market. */}
          <span className={w.groups ? s.mode : s.pill}>{w.practice}</span>
          {w.groups && (
            <span className={s.deposit}>
              <Svg w={16} view="0 0 24 24">
                {G.deposit}
              </Svg>
              {w.deposit}
            </span>
          )}
          <span className={s.connect}>{w.connect}</span>
          {w.groups && (
            <span className={s.account}>
              <Svg w={17} view="0 0 24 24">
                {G.portfolio}
              </Svg>
              {w.portfolio}
              <span className={s.acChev}>
                <Svg w={14} view="0 0 16 16">
                  {G.barChev}
                </Svg>
              </span>
            </span>
          )}
          <span className={s.round}>
            <Svg w={18} view="0 0 20 20" sw={1.5}>
              {G.globe}
            </Svg>
          </span>
          <span className={s.round}>
            <Svg w={18} view="0 0 20 20" sw={1.5}>
              {G.gear}
            </Svg>
          </span>
        </span>
      </div>
      <div className={`${s.abs} ${s.head}`}>
        <span className={s.market}>
          <Coin />
          <b>{MARKET}</b>
          <span className={s.dim}>
            <Svg w={12} view="0 0 16 16">
              {G.chev}
            </Svg>
          </span>
        </span>
        <span className={s.quote}>
          <span className={s.price}>{or(d?.price, 88)}</span>
          {d?.change && <span className={`${s.change} ${d.up ? s.up : s.dn}`}>{d.change}</span>}
        </span>
        <dl className={s.stats}>
          <div>
            <dt>{w.volume}</dt>
            <dd>{or(d?.volume, 44)}</dd>
          </div>
          <div>
            <dt>
              {w.funding} <Info />
            </dt>
            <dd className={d ? (d.fundingUp ? s.up : s.dn) : undefined}>
              {or(d?.funding, 52)} <span className={s.per}>{w.perHour}</span>
            </dd>
          </div>
        </dl>
        <span className={s.right}>
          <span className={s.layout}>
            <Svg w={20} h={16} view="0 0 20 16" sw={1.1}>
              {G.layout}
            </Svg>
            <Svg w={12} view="0 0 16 16">
              {G.chev}
            </Svg>
          </span>
          <span className={s.iconBtn}>
            <Svg w={16} view="0 0 16 16" sw={1.5}>
              {G.bell}
            </Svg>
          </span>
          <span className={s.iconBtn}>
            <Svg w={16} view="0 0 16 16">
              {G.search}
            </Svg>
          </span>
        </span>
      </div>
      {/* The windows where the terminal stands them with no account on the device: the positions band at its least, the
          chart and the book taller — as the poster over them is shot. */}
      <Win at={[16, 108, 790, 618]} icon={G.chart} title={w.chart}>
        <Water size={36.34} x={251} y={249} />
        <ChartBar w={w} phone={false} live={isLive(d)} />
        <Ohlc w={w} d={d} />
        <Rail />
        <Plot d={d} pane={DESK_PANE} x={54} y={72} lang={w.lang} />
      </Win>
      <Win at={[814, 108, 282, 618]} icon={G.book} title={w.book}>
        <DeskBook w={w} d={d} />
      </Win>
      <Win at={[16, 734, 1080, 150]} icon={G.positions} title={w.positions}>
        <Positions w={w} />
      </Win>
      <Win at={[1104, 108, 320, 776]} icon={G.trade} title={w.trade} front>
        {w.ticket2 ? <Ticket2 w={w} t={w.ticket2} /> : <Ticket w={w} />}
      </Win>
    </div>
  );
}

/* ------------------------------------------------------------------ the phone -- */

const PHONE_ROWS = 6;

function PhoneSide({ rows, kind }: { rows: readonly ScreenRow[] | null; kind: 'ask' | 'bid' }) {
  if (!rows)
    return (
      <div>
        {Array.from({ length: PHONE_ROWS }, (_, i) => (
          <div key={i} className={s.prow}>
            <span className={s.wait} />
            <span className={s.wait} />
          </div>
        ))}
      </div>
    );
  return (
    <div>
      {rows.map((r) => (
        <div key={r.price} className={s.prow}>
          <i className={`${s.pbar1} ${kind === 'ask' ? `${s.askBar} ${s.pbarL}` : `${s.bidBar} ${s.pbarR}`}`} style={{ width: `${(r.share * 100).toFixed(1)}%` }} />
          {kind === 'bid' ? (
            <>
              <span>{r.size}</span>
              <span className={`${s.px} ${s.up}`}>{r.price}</span>
            </>
          ) : (
            <>
              <span className={`${s.px} ${s.dn}`}>{r.price}</span>
              <span>{r.size}</span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

export function PhoneScreen({ w, d }: { w: ScreenWords; d: ScreenData | null }) {
  return (
    <div className={s.phone}>
      {/* No bar of its own: the site's real bar stands right above it, with its own Connect. */}
      <div className={`${s.abs} ${s.phead}`}>
        <span className={s.pmarket}>
          <Coin />
          <b>{MARKET}</b>
          <span className={s.dim}>
            <Svg w={12} view="0 0 16 16">
              {G.chev}
            </Svg>
          </span>
        </span>
        <span className={s.pquote}>
          <span className={s.pprice}>{or(d?.price, 72)}</span>
          <span className={`${s.pchange} ${d && !d.up ? s.dn : s.up}`}>{or(d?.change, 40)}</span>
        </span>
        <span className={s.bell}>
          <Svg w={16} view="0 0 16 16" sw={1.5}>
            {G.bell}
          </Svg>
        </span>
      </div>
      <div className={`${s.abs} ${s.pstats}`}>
        <span>
          <span className={s.dim}>{w.vol} </span>
          <b>{or(d?.volume, 40)}</b>
        </span>
        <span className={s.pfund}>
          <span className={s.dim}>{w.funding} </span>
          <b className={d ? (d.fundingUp ? s.up : s.dn) : undefined}>{or(d?.funding, 48)}</b>
          <Info />
        </span>
        {/* Price or market cap, as the phone's market row has it: the price chosen. */}
        <span className={s.pmeasure}>
          <span className={s.pmeasureOn}>{w.phone.price}</span>
          <span>{w.phone.cap}</span>
        </span>
      </div>
      <div className={`${s.abs} ${s.win} ${s.pchart}`} style={{ boxShadow: 'inset 0 0 0 1px rgba(153,69,255,.24)' }}>
        <Water size={17.2} x={103} y={179} />
        <ChartBar w={w} phone live={isLive(d)} />
        <Plot d={d} pane={PHONE_PANE} x={10} y={48} lang={w.lang} />
      </div>
      <div className={`${s.abs} ${s.ptabs2}`}>
        {[w.phone.book, w.phone.trades, w.phone.spot, w.phone.positions].map((name, i) => (
          <span key={name} className={s.ptab} style={i === 0 ? { color: '#eef1ff', borderBottomColor: '#ff681c' } : undefined}>
            {name}
          </span>
        ))}
      </div>
      <div className={`${s.abs} ${s.pbook}`}>
        <PhoneSide rows={d?.phone?.bids ?? null} kind="bid" />
        <PhoneSide rows={d?.phone?.asks ?? null} kind="ask" />
      </div>
      <div className={`${s.abs} ${s.pacts}`}>
        <span className={`${s.pside} ${s.plong}`}>{w.phone.long}</span>
        <span className={`${s.pside} ${s.pshort}`}>{w.phone.short}</span>
      </div>
    </div>
  );
}

/** Whether live candles stand on the chart: candles drawn, and the venue still answering the screen's reads. */
const isLive = (d: ScreenData | null): boolean => d !== null && d.live && d.candles !== null && d.candles.length > 0;

/** Whether the live figures fill the screen: the price, the chart and the book — and the venue still answering them. */
const filled = (d: ScreenData | null): d is ScreenData => isLive(d) && d !== null && d.desk !== null && d.phone !== null;

/** An image of nothing: what a screen's poster shows on a width that draws the other screen — no request for it. */
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * Both screens; the column's width shows one (`screen.module.css`). Until the live figures fill them — the first paint,
 * a slow network, a browser that never reaches Hyperliquid — the poster stands over each: the terminal in the
 * page's language, drawn as this screen, with every figure cleared and no «Live» on it, so
 * it can never pass for the market; once the live screen under it is whole it goes in one frame — the two are never
 * seen through each other. When the venue stops answering the screen's reads (`ScreenData.live`), the poster
 * comes back over the figures it last gave — they are not the market now — and goes again once the reads answer.
 *
 * It is the first screen, so it loads at once, never lazily. Each box asks only for its own frame, by the window's
 * width (`POSTER_DESK_FROM`, `POSTER_PHONE_UPTO`): a phone never fetches the desk's frame, a desk never the phone's.
 */
export function HeroScreen({ data }: { data: ScreenData | null }) {
  const w = useScreenWords();
  if (!w) return null;
  const poster = `${s.poster} ${filled(data) ? s.posterGone : ''}`;
  return (
    <>
      <div className={s.deskWrap} aria-hidden="true">
        <DeskScreen w={w} d={data} />
        <picture>
          <source media={`(min-width: ${POSTER_DESK_FROM}px)`} srcSet={w.poster.desk} width={POSTER.desk.width} height={POSTER.desk.height} />
          <img className={poster} src={NOTHING} width={POSTER.desk.width} height={POSTER.desk.height} alt="" decoding="async" />
        </picture>
      </div>
      <div className={s.phoneWrap} aria-hidden="true">
        <PhoneScreen w={w} d={data} />
        <picture>
          <source media={`(max-width: ${POSTER_PHONE_UPTO}px)`} srcSet={w.poster.phone} width={POSTER.phone.width} height={POSTER.phone.height} />
          <img className={poster} src={NOTHING} width={POSTER.phone.width} height={POSTER.phone.height} alt="" decoding="async" />
        </picture>
      </div>
    </>
  );
}
