/**
 * The terminal's screen on the front page (the terminal must be the same as the product's
 * own): rxn.gg/trade drawn as a visitor sees it — on a desk 1440 × 900, on a phone 390 × 731 — at its own measures,
 * then made smaller to the hero's column. The landing carries none of the terminal's code (the first paint is
 * the words), so the screen is drawn again here, from what the terminal draws; its figures are the terminal's own
 * formatters' on the venue's live data. Here: the measures, the chart's geometry and the chart core's few words.
 */

/** The screens, in the terminal's own pixels. */
export const SCREEN_SIZE = {
  desk: { w: 1440, h: 900 },
  /**
   * The phone's page less its top bar (53 px) and tab bar (60 px): the landing's own bar stands right above it with the
   * same Connect, and the same tab bar at the screen's foot — so the picture starts at the market.
   */
  phone: { w: 390, h: 731 },
} as const;

/** The chart's candles as the terminal draws an hour: 10 px apart, bodies of 6, the newest 42 px clear of the scale. */
export const CANDLE = { step: 10, body: 6, right: 42 } as const;

/** How many of the newest candles a plot `width` px wide shows, the oldest still whole at its left edge. */
export const candlesIn = (width: number): number => Math.max(1, Math.floor((width - CANDLE.right - CANDLE.body) / CANDLE.step) + 1);

/** The steps a scale counts in, of every power of ten — the chart core's own: 800 apart, 2 500 apart, 0.4 apart. */
const STEPS = [1, 2, 2.5, 4, 5, 8] as const;

/**
 * The smallest round step that cuts `span` into at most `count` parts — the chart core counts its scale so, nine to a
 * price pane whatever its height (800 apart on BTC's three days, on a desk and on a phone alike).
 */
export function niceStep(span: number, count: number): number {
  if (!(span > 0) || !(count > 0)) return 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  for (const k of [...STEPS, 10]) if (k * mag >= raw - 1e-12) return k * mag;
  return 10 * mag;
}

/** The round figures of `step` from `lo` to `hi`. */
export function ticksOf(lo: number, hi: number, step: number): number[] {
  if (!(step > 0) || !(hi >= lo)) return [];
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

type Bar = Readonly<{ h: number; l: number }>;

/**
 * The price scale of a pane `height` px tall over the candles shown: their highest high near the top and their lowest
 * low near the foot, as the terminal's chart leaves room — 14 % over, 8 % under.
 */
export function priceScale(bars: readonly Bar[], height: number) {
  const hi = Math.max(...bars.map((b) => b.h));
  const lo = Math.min(...bars.map((b) => b.l));
  const top = height * 0.14;
  const bottom = height * 0.08;
  const span = hi - lo || hi * 0.001 || 1;
  const y = (price: number) => top + ((hi - price) / span) * (height - top - bottom);
  // The scale's edges: the prices at the pane's top and foot.
  const at = (py: number) => hi - ((py - top) / (height - top - bottom)) * span;
  return { hi, lo, y, top: at(0), foot: at(height) };
}

/** A candle's day under the chart, as the terminal writes it: `11-04`. */
export const dayOf = (t: number): string => {
  const d = new Date(t);
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The candle's time over the chart, as the terminal writes it: `04/11/2026, 18:00`. */
export const momentOf = (t: number): string =>
  new Date(t).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

/** A candle's volume as the chart writes it: `806.91`, `1,009`. */
export const volumeOf = (v: number): string => v.toLocaleString('en-US', { maximumFractionDigits: v >= 1000 ? 0 : 2, minimumFractionDigits: v >= 1000 ? 0 : 2 });

/** A volume on its scale: `8K`, `250`. */
export const volumeTick = (v: number): string => (v >= 1000 ? `${Number((v / 1000).toPrecision(3))}K` : String(Number(v.toPrecision(3))));

/**
 * One of the hero's reads of the venue, as its last try left it: when the venue gave the answer the screen
 * shows (`at`, the venue's own moment — a list the page's reader kept through a pause is as old as that answer,
 * `answeredAt` of `lib/market/info.ts`), and when the last read finished, answered or failed (`tried`). A read that fails
 * keeps the answer it had — the screen does not go blank — but not its claim to be live.
 */
export type HeroRead = Readonly<{ at: number | null; tried: number | null }>;

/**
 * How long the venue may have gone without answering a read, as of its last try, for the screen to still call itself
 * live — and how long one try of the read may take (`tryRead`). The book is read every 2.5 s: 15 s is six reads that
 * failed — the engine's own `BOOK_FRESH_MS`. The candles are read once a minute: 90 s is one read missed and the next
 * failed, as the Predictions card counts its prices (`FRESH_MS`).
 */
export const LIVE_MS = { candles: 90_000, book: 15_000 } as const;

/** A read's answer and the venue's moment of it. */
export type HeroAnswer<T> = Readonly<{ value: T; at: number }>;

/** What the screen holds of a read: the last value the venue answered with, and its `HeroRead`. */
export type HeroHeld<T> = HeroRead & Readonly<{ value: T | null }>;

export const NOT_READ: HeroHeld<never> = { value: null, at: null, tried: null };

/**
 * A read's hold after one more try, finished at `tried`: an answer brings its value and its moment; a read that failed
 * keeps both — the screen does not go blank — and moves only `tried`, so the hold grows old as the failures go on.
 */
export const afterTry = <T>(was: HeroHeld<T>, answer: HeroAnswer<T> | null, tried: number): HeroHeld<T> =>
  answer ? { value: answer.value, at: answer.at, tried } : { ...was, tried };

/** Whether a read stands live: the venue answered it, and its last try came no later than `limit` after that answer. */
export const answeredLately = (read: HeroRead, limit: number): boolean => read.at !== null && read.tried !== null && read.tried - read.at <= limit;

/**
 * One try of a hero read: `read` is given a signal that ends when `stop` does (the screen is gone) or once the
 * try has taken `patience` ms — the read's `LIVE_MS` — and the try ends with it: the read's answer, or null for one that
 * failed, threw or ran out of patience. The page's reader never hands a book its last answer: through a 429 it waits out
 * the pauses (1 + 2 + 4 + 8 + 16 + 30 s, `PAUSES_MS` of `lib/market/info.ts`), and past the budget it waits for room. A
 * try that waits as long as its answer may stay live gives up, so the hero's last try moves (`afterTry`) and the screen
 * stops calling itself live — rather than say «Live» for a minute over a book that stood still.
 */
export async function tryRead<T>(read: (signal: AbortSignal) => Promise<HeroAnswer<T> | null>, stop: AbortSignal, patience: number): Promise<HeroAnswer<T> | null> {
  const ctl = new AbortController();
  const end = () => ctl.abort(stop.reason);
  if (stop.aborted) end();
  else stop.addEventListener('abort', end, { once: true });
  const timer = setTimeout(() => ctl.abort(new DOMException('The read took longer than its answer stays live.', 'TimeoutError')), patience);
  try {
    // The try ends with the signal even if the read does not heed it.
    return await new Promise<HeroAnswer<T> | null>((resolve) => {
      if (ctl.signal.aborted) return resolve(null);
      ctl.signal.addEventListener('abort', () => resolve(null), { once: true });
      read(ctl.signal).then(resolve, () => resolve(null));
    });
  } finally {
    clearTimeout(timer);
    stop.removeEventListener('abort', end);
  }
}

/**
 * Whether the hero's screen is live: its candles and its book both answered lately. Counted from each read's
 * last try, not from the clock on the wall: a page out of sight reads nothing and claims nothing new, and one back in
 * sight is judged by the read it makes at once — the old figures neither turn «Live» nor flash the poster in the moment
 * that read takes. While the page is in sight the book is tried every 2.5 s and no try lasts longer than `LIVE_MS.book`
 * (`tryRead`): reads that keep failing — at once, or by waiting through a 429's pauses or for room in the budget — take
 * «Live» off within `LIVE_MS.book` and one more read's 2.5 s of the venue's last answer to the book.
 */
export const heroLive = (reads: Readonly<{ candles: HeroRead; book: HeroRead }>): boolean =>
  answeredLately(reads.candles, LIVE_MS.candles) && answeredLately(reads.book, LIVE_MS.book);

/**
 * The chart core's own words inside the chart (`@ryntra/core/chart`: `chartWords`, `indicatorWords`) in its two
 * languages; every other language's are its chart pack's (`lib/chart/words/`), as the terminal's chart speaks it
 * (`components/chart/lang.ts`): the server hands the screen its page's (`chartBarOf`). The landing cannot load the
 * core; its test holds these to the core's.
 */
export const CHART_WORDS = {
  en: { indicators: 'Indicators', live: 'Live', ohlcv: { o: 'O', h: 'H', l: 'L', c: 'C', v: 'V', change: 'Chg' }, units: { minute: 'm', hour: 'h', day: 'D' } },
  uk: { indicators: 'Індикатори', live: 'Наживо', ohlcv: { o: 'Відкр', h: 'Макс', l: 'Мін', c: 'Закр', v: 'Обс', change: 'Зміна' }, units: { minute: 'хв', hour: 'год', day: 'д' } },
} as const;

export type ChartLang = keyof typeof CHART_WORDS;

/** The chart's bar and its last candle's line, in the page's language: what the screen shows of the chart's own words. */
export type ChartBarWords = Readonly<{
  indicators: string;
  live: string;
  ohlcv: Readonly<{ o: string; h: string; l: string; c: string; v: string; change: string }>;
  units: Readonly<{ minute: string; hour: string; day: string }>;
}>;

export const chartLangOf = (locale: string): ChartLang => (locale === 'uk' ? 'uk' : 'en');

/** An interval's chip as the terminal writes it (`ChartControls.tsx` `chipOf`): `1 год` in Ukrainian, `1h`, `15分`, `4ч` in the rest. */
export const intervalOf = (n: number, unit: keyof ChartBarWords['units'], words: ChartBarWords, lang: ChartLang): string => (lang === 'uk' ? `${n} ${words.units[unit]}` : `${n}${words.units[unit]}`);

/** The price scale's width: the chart core's figures in Ukrainian («81 600») take it wider. */
export const axisOf = (lang: ChartLang): number => (lang === 'uk' ? 80 : 64);

/** How the chart writes its figures — the chart core's, in its own language: `80,260.0` or `80 260,0`. */
export type ChartFormat = Readonly<{
  /** A price on the venue's step: the scale, the last price's tag, the highest and lowest. */
  grid: (price: number) => string;
  /** A price as the market writes it: the last candle's figures. */
  price: (price: number) => string;
  volume: (volume: number) => string;
  volumeTick: (volume: number) => string;
  moment: (t: number) => string;
  pct: (pct: number) => string;
}>;

/**
 * The intervals on the chart's bar, as the terminal pins them: on a desk 1m to 1D; on a phone, where each is a 44 px
 * target, 15m and 1h beside Tick, the rest behind «⌄»; 1h chosen.
 */
export const INTERVALS = {
  desk: [
    [1, 'minute'],
    [5, 'minute'],
    [15, 'minute'],
    [1, 'hour'],
    [4, 'hour'],
    [1, 'day'],
  ],
  phone: [
    [15, 'minute'],
    [1, 'hour'],
  ],
} as const;

/**
 * The new ticket's quick shares of the balance, in percent — the engine's own steps (`MONEY_SHARES` of
 * `engine/ticket-money.ts`, held to it by `landing.test.mjs`): the hero draws them without the engine's code.
 */
export const TICKET2_SHARES = [25, 50, 75, 100] as const;

/**
 * Every word of the screen in the page's language — the terminal's own keys (`chrome`, `desk`, `trade`, `practice`,
 * `chart`), taken by the server, so the browser needs none of the trading words a build without trading leaves out.
 */
export type ScreenWords = Readonly<{
  /** The hero's poster in the page's language (`posterOf`): the screen until the live figures come. */
  poster: Readonly<{ desk: string; phone: string }>;
  /**
   * The bar's row as this build draws it on the terminal: each place's id, its name, and whether it is a section that
   * opens downward (▾). The bar by sections (`RXN_NAV_GROUPS`) ends with its own More; the row before it is
   * followed by More here (`more`).
   */
  nav: readonly (readonly [id: string, name: string, menu: boolean])[];
  /** The bar by sections: Deposit and Portfolio stand at its end, beside the wallet's button. */
  groups: boolean;
  deposit: string;
  portfolio: string;
  more: string;
  practice: string;
  connect: string;
  volume: string;
  vol: string;
  funding: string;
  perHour: string;
  chart: string;
  book: string;
  trade: string;
  positions: string;
  bookTab: string;
  tradesTab: string;
  price: string;
  size: string;
  total: string;
  /** `Spread {spread} · {share}%`, its two figures to put in. */
  spread: string;
  tick: string;
  long: string;
  short: string;
  kinds: readonly string[];
  isolated: string;
  cross: string;
  amounts: readonly string[];
  tpsl: string;
  reduceOnly: string;
  guardLine: string;
  connectWallet: string;
  guestTabs: readonly string[];
  guestCols: readonly string[];
  guestEmpty: string;
  /**
   * The new ticket (`RXN_TICKET2`) where this build's terminal has it — as a visitor without a wallet sees it:
   * the market, Isolated, the leverage and the Guard; Long | Short; the amount per trade with its quick shares; «More
   * options» closed; the wallet's button, and the way to play money. Null — the ticket as it was (`kinds` … `guardLine`).
   */
  ticket2: Readonly<{ isolated: string; guard: string; long: string; short: string; amount: string; makes: string; options: string; hint: string; play: string }> | null;
  phone: Readonly<{ book: string; trades: string; spot: string; positions: string; long: string; short: string; price: string; cap: string }>;
  /** The chart's own words in the page's language (`chartBarOf`). */
  chartBar: ChartBarWords;
  /** How the chart writes its figures and its chips: Ukrainian, or the core's English format every other language keeps. */
  lang: ChartLang;
}>;
