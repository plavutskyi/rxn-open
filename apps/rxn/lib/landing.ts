/**
 * The landing's choices in one place — «the landing 3» (04.11.2026, from the «RXN — Homepage» mockup): the fees,
 * the markets the ticker and the screener show, the hero desk's example, the weekend's five moments, the calculator's
 * sizes and which questions people ask. The words are in the dictionaries (`i18n/messages/en/landing.ts`); here
 * only what they are about.
 * The fees are RXN's own and must say what the engine charges: `lib/trading/landing-fees.test.mjs` holds them to it.
 * No figure of a market is written here: every count and price on the landing is read live from the one feed.
 */

/** Practice — live prices without money — is open on rxn.gg: the landing sends people to it. */
export const PRACTICE_LIVE = true;

/** RXN's X profile — the official list's (`official.ts`). */
export { X_URL } from './places.ts';

/** RXN's fee on an order, in tenths of a basis point, as the engine charges it — and on the post-only orders of a chase or a scale. */
export const FEE_TENTHS = { standard: 20, growth: 5, algo: 10, postOnly: 0 } as const;

export type FeeKey = keyof typeof FEE_TENTHS;

/**
 * The fees as one list, dearest first: the figure as a share of the order (a percent, never «bps» on screen —
 * `0.0002` reads «0.02%», formatted in the page's language), and what it is for (`fees.what.<key>` in the dictionary).
 */
export const FEES: readonly (readonly [share: number, what: FeeKey])[] = (['standard', 'growth', 'algo', 'postOnly'] as const).map((key) => [FEE_TENTHS[key] / 100_000, key] as const);

/** How a fee's share is written: up to three digits after the point (`0.005%`). */
export const FEE_PERCENT = { maximumFractionDigits: 3 } as const;

/**
 * A chase's or a scale's post-only orders pay the algorithm's rate, but never more than the market's own rate for an
 * order that may take liquidity (`lib/trading/algo/fee.ts`): 0.005% in growth mode, not 0.01%.
 */
export const feeTenthsOf = (key: FeeKey, growth: boolean): number => (key === 'algo' ? Math.min(FEE_TENTHS.algo, growth ? FEE_TENTHS.growth : FEE_TENTHS.standard) : FEE_TENTHS[key]);

/** The calculator's position sizes, in dollars, and the one it opens on. */
export const CALC_SIZES = [1_000, 10_000, 100_000] as const;
export const CALC_SIZE = 10_000;

/**
 * The markets the screener and the ticker show: one of each kind, as the venue names them, with the name a person reads
 * (a market's name, the same in every language) and its kind for the screener's tabs; a market the venue no longer lists
 * simply drops out.
 */
export const SCREEN: readonly (readonly [coin: string, name: string, key: ScreenName])[] = [
  ['BTC', 'Bitcoin', 'btc'],
  ['xyz:NVDA', 'NVIDIA', 'nvda'],
  ['xyz:GOLD', 'Gold', 'gold'],
  ['xyz:SP500', 'S&P 500', 'sp500'],
  ['ETH', 'Ether', 'eth'],
  ['xyz:CL', 'Crude oil (WTI)', 'oil'],
  ['xyz:TSLA', 'Tesla', 'tsla'],
  ['xyz:EUR', 'EUR/USD', 'eur'],
];

/** A screener market's name in the page's language (`screener.names.<key>`): «Gold» is «Золото» in Ukrainian, «黄金» in Chinese. */
export type ScreenName = 'btc' | 'nvda' | 'gold' | 'sp500' | 'eth' | 'oil' | 'tsla' | 'eur';

/** The ticker's short labels where the venue's symbol is not the one people say: crude oil is WTI, not CL. */
export const TICKER_LABEL: Readonly<Record<string, string>> = { 'xyz:CL': 'WTI' };

/** The words a market goes by on the landing: its label, or its symbol without the dex. */
export const labelOf = (coin: string, label?: string) => label ?? (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/**
 * The markets the hero's word names, in the order the dictionary turns them (`hero.rotate`: NVDA · Gold · Tesla · Oil ·
 * S&P 500), as the venue names them — the screener's own coins. The hero's main button opens the market its word shows,
 * and the page's last button the market last shown there: the word on screen and the market behind the click
 * are one.
 */
export const HERO_MARKETS = ['xyz:NVDA', 'xyz:GOLD', 'xyz:TSLA', 'xyz:CL', 'xyz:SP500'] as const;

/**
 * Where Demo opens from the landing: a market Demo trades (`practiceOpens` of `lib/practice/rules.ts`, Hyperliquid's own
 * perps), named in the link so it never depends on the terminal's first market. The hero's markets are not among them:
 * Demo counts Hyperliquid's own fees, and a HIP-3 market's fees are its deployer's, so Demo there cannot trade yet. The
 * line a partner's link shows names this market (`invite.line`).
 */
export const DEMO_MARKET = 'BTC';

/**
 * The steps to a first trade, in order (`start.<key>`): a wallet, money in the account, the trading key, the order.
 * Money comes before the key: Hyperliquid takes the key's approval only from an account that holds money.
 */
export const START = ['connect', 'fund', 'enable', 'trade'] as const;

/**
 * The screener's tabs: all, or one kind of market (`MarketClass` of `lib/market/classes.ts`). Rates and pre-IPO stay
 * under «All»: there are a handful of each.
 */
export const TABS = ['all', 'crypto', 'stocks', 'indices', 'commodities', 'fx'] as const;
export type Tab = (typeof TABS)[number];

/** The rows a tab shows: the first rows of the whole list of that kind, by the day's volume. */
export const TAB_ROWS = 8;

/**
 * The screener's four counts: every market — one line however many venues list it, as the screener draws them — then
 * US stocks, crypto, and the rest; the last three always add up to the first.
 */
export function marketCounts(groups: readonly Readonly<{ lead: Readonly<{ cls: string | null }> }>[]): readonly [all: number, stocks: number, crypto: number, other: number] {
  const of = (cls: string) => groups.filter((g) => g.lead.cls === cls).length;
  const stocks = of('stocks');
  const crypto = of('crypto');
  return [groups.length, stocks, crypto, groups.length - stocks - crypto];
}

/**
 * A tab's lines on the landing's screener: each line by its busiest venue in the line's own unit — never a pre-IPO
 * contract priced in its venue's unit (EntropyIO's Anthropic at 1,540 beside a share's 87); a line of such contracts
 * alone stays off the board. Those of `cls` with a price, the busiest first, at most `most`.
 */
export function tabLines<R extends Readonly<{ cls: string | null; preipo?: boolean; price: number | null; volume: number }>>(groups: readonly Readonly<{ venues: readonly R[] }>[], cls: string, most: number): R[] {
  const ownUnit = (r: R) => r.preipo === true && r.cls !== 'preipo';
  return groups
    .flatMap((g) => g.venues.filter((v) => !ownUnit(v)).slice(0, 1))
    .filter((r) => r.cls === cls && r.price !== null)
    .sort((a, b) => b.volume - a.volume)
    .slice(0, most);
}

/**
 * The hero desk's example, worked out by the engine on the live price (`lib/landing-desk.ts`): a long on BTC, isolated
 * margin at a leverage that needs no extra consent (above 20× the ticket asks), sized so that the Guard's
 * stop loses `risk` dollars with both fees.
 */
export const DESK = { coin: 'BTC', risk: 25, leverage: 20, risks: [10, 25, 50] } as const;

/** Friday 16:00 → Monday 09:30 New York, in minutes: 65½ hours. */
export const WEEKEND_MINUTES = (2 * 24 + 17.5) * 60;

/** One moment of the weekend: its hour from Friday's close and its colour on the line; its words are `moments.<key>`. */
export type Moment = Readonly<{ key: 'closed' | 'scalp' | 'guard' | 'practice' | 'bell'; minute: number; tone: string }>;

export const MOMENTS: readonly Moment[] = [
  { key: 'closed', minute: 0, tone: '#ff8a47' },
  { key: 'scalp', minute: 11 * 60, tone: '#ffb23f' },
  { key: 'guard', minute: 46 * 60, tone: '#d9bfff' },
  { key: 'practice', minute: 53 * 60, tone: '#86e1ff' },
  { key: 'bell', minute: WEEKEND_MINUTES, tone: '#14f195' },
];

/** The weekend's days, as the dictionary's `clock.dayShort` names them. */
export const DAYS = ['fri', 'sat', 'sun', 'mon'] as const;
export type Day = (typeof DAYS)[number];

/** The weekend's day and time at `minute` after Friday 16:00, in New York. */
export function clockAt(minute: number): Readonly<{ day: Day; time: string }> {
  const m = Math.max(0, Math.min(WEEKEND_MINUTES, minute));
  const total = 16 * 60 + m;
  const day = DAYS[Math.min(DAYS.length - 1, Math.floor(total / 1440))]!;
  const inDay = Math.floor(total % 1440);
  return { day, time: `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}` };
}

/** Where a minute of the weekend stands on its line, a share of it. */
export const placeOf = (minute: number) => Math.max(0, Math.min(1, minute / WEEKEND_MINUTES));

/** Where each day after Friday begins on the line: Saturday, Sunday and Monday at midnight. */
export const MIDNIGHTS: readonly (readonly [Day, number])[] = (['sat', 'sun', 'mon'] as const).map((day, i) => [day, placeOf((8 + 24 * i) * 60)] as const);

/** The questions people ask before they open the terminal — eight, each answered in a line or two (`faq.<key>`). */
export const FAQ = ['money', 'key', 'wallet', 'cost', 'stocks', 'sunday', 'guard', 'independent'] as const;

/*
 * The headings' size. A heading in capitals is as wide as its letters, and a language's words are as long as
 * they are: a size written by hand that fits «EXCHANGE.» in English runs into the next block in another language. So the
 * size is worked out from the words themselves: each letter's width in the display face at 900, measured in Chrome
 * (100px, `measureText`, 04.11.2026), and the heading takes the largest size at which its longest word — or, for the
 * hero, its longest line — still fits its own column (`cqi`, the column's width). Ukrainian and Russian set their
 * headings in Geist, Latin letters too, so that a line is one face (Hubot Sans has no Cyrillic).
 */

/** The languages whose capitals carry marks above or below (Й, Ї, Д's tail, Ó, Ã, É, Ç, Ş, İ): their headings get room for them. */
export const MARKED: readonly string[] = ['uk', 'ru', 'es', 'pt', 'tr', 'fr'];

/** Of those, the ones whose marks also hang below the line (Ç, Ş): their headings take more room still. */
export const CEDILLA: readonly string[] = ['es', 'pt', 'tr', 'fr'];

/** Chinese, Japanese and Korean: their headings break between clauses and words only (`word-break: keep-all`). */
export const CJK: readonly string[] = ['zh', 'ja', 'ko'];

/** Ukrainian and Russian words a line must never end on: a preposition, a conjunction, «не». */
const SHORT = /(?<=^|[\s(«„">])(в|у|з|із|зі|і|й|а|о|об|до|на|не|за|та|що|від|по|для|ні|ж|и|к|с|со|во|ко|но|из|от|ни|же|ли|бы)\s+/giu;

/**
 * A line of the page with its language's no-break rules: no line opens with a dash, «pre-IPO» never splits at
 * its hyphen, «EE. UU.» stays one, in Ukrainian and Russian no line ends on a one- or two-letter word, and in Chinese and
 * Japanese no line breaks where a letter meets Latin or a figure (`午前3時`, `BTCを`).
 */
const NBSP = '\u00a0';

export function tie(text: string, locale: string): string {
  let out = text.replace(/[ \t]+([—–])/g, `${NBSP}$1`).replace(/\b(pre|Pre|pra|Pra|pré|Pré)-IPO\b/g, '$1\u2011IPO');
  if (locale === 'es') out = out.replace(/EE\. UU\./g, `EE.${NBSP}UU.`);
  if (locale === 'uk' || locale === 'ru') out = out.replace(SHORT, `$1${NBSP}`);
  if (locale === 'zh' || locale === 'ja') out = out.replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])(?=[A-Za-z0-9$])/gu, `$1${JOIN}`).replace(/([A-Za-z0-9%])(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu, `$1${JOIN}`);
  return out;
}

/** The display face a language's headings are set in: Hubot Sans, or Geist where the language writes Cyrillic. */
export type Face = 'hubot' | 'geist';
export const faceOf = (locale: string): Face => (locale === 'uk' || locale === 'ru' ? 'geist' : 'hubot');

const widths = (chars: string, em: readonly number[]): Readonly<Record<string, number>> => Object.fromEntries([...chars].map((ch, i) => [ch, em[i]! / 100]));
const LATIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:;!?&%$×½’\'-—–«»()/';
const CYRILLIC = 'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯЫЭЪЁ';
const GLYPHS: Readonly<Record<Face, Readonly<Record<string, number>>>> = {
  hubot: widths(LATIN, [83, 75, 80, 79, 68, 66, 82, 82, 66, 47, 82, 63, 101, 82, 82, 74, 82, 78, 72, 73, 79, 84, 109, 87, 81, 71, 72, 46, 65, 66, 71, 66, 69, 66, 69, 69, 18, 27, 27, 27, 27, 27, 58, 81, 87, 73, 65, 83, 27, 22, 40, 74, 55, 67, 67, 37, 37, 52]),
  geist: {
    ...widths(LATIN, [77, 72, 76, 73, 63, 61, 76, 73, 32, 65, 72, 60, 94, 76, 80, 69, 79, 71, 71, 63, 71, 77, 106, 74, 67, 63, 71, 49, 68, 67, 68, 70, 65, 56, 70, 66, 21, 26, 26, 32, 32, 29, 61, 76, 84, 70, 57, 88, 28, 22, 42, 91, 60, 72, 73, 36, 36, 55]),
    ...widths(CYRILLIC, [77, 69, 72, 57, 57, 85, 63, 77, 109, 69, 76, 32, 32, 76, 73, 74, 94, 73, 80, 73, 69, 76, 66, 72, 93, 74, 80, 72, 101, 108, 70, 105, 71, 96, 77, 82, 63]),
  },
};
/** The display's own tracking, `-.015em` a letter (`home.module.css` `.dsp`). */
const TRACK = -0.015;
/** A word joiner: no width, no break (`tie`). */
const JOIN = '\u2060';
/** Chinese, Japanese and Korean letters stand a full em wide. */
const WIDE = /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-￯]/u;

/** How wide a line stands in the display face, in em, as written in capitals. Accents keep their letter's width. */
export function emOf(text: string, face: Face, locale = 'en'): number {
  const table = GLYPHS[face];
  let em = 0;
  for (const ch of text.toLocaleUpperCase(locale)) {
    if (ch === JOIN) continue;
    if (ch === '\u00a0') em += table[' ']!;
    // French sets a narrow no-break space before «:», «?», «!» and inside « »: half a space.
    else if (ch === '\u202f') em += table[' ']! / 2;
    else if (WIDE.test(ch)) em += 1;
    else em += (table[ch] ?? table[ch.normalize('NFD').charAt(0)] ?? 0.8) + TRACK;
  }
  return em;
}

/**
 * The pieces a heading never breaks inside: its words (a no-break space holds two together), and in Chinese, Japanese or
 * Korean, where a line breaks between letters, each letter with the stop or comma after it and each run of Latin.
 */
export function unbreakable(text: string): readonly string[] {
  // The headings set Chinese and Japanese with `word-break: keep-all`: they break after a stop or a comma, never inside a clause.
  return text.split(/[ \t\n]+/).flatMap((word) => (WIDE.test(word) ? (word.match(/[^、。，．！？：；]+[、。，．！？：；」』）]*|[、。，．！？：；]+/gu) ?? []) : [word])).filter((w) => w.length > 0);
}

/** The width of a heading's longest piece, in em: the width its column must hold at the least. */
export const longestEm = (text: string, face: Face, locale = 'en') => Math.max(0, ...unbreakable(text).map((w) => emOf(w, face, locale)));

/**
 * The font size that fits `em` of display across its column, `cqi` (the column holds `container-type: inline-size`),
 * with a hair to spare for the letters' own overhang.
 */
export const fitCqi = (em: number) => `${(96 / Math.max(em, 1)).toFixed(2)}cqi`;

/** The market word's box adds its padding, `.2em` a side (clear of the cut corner), and its margin, `.04em` (`.rot`). */
const ROT_PAD = 0.44;

/**
 * The hero's H1, `<line>…</line>` twice with the market word at `mark`: on a wide screen each line stays one line
 * whichever word the box holds (`line`, the widest line with the widest word); on a phone the word stands on its own
 * line where the language puts a space after it (`stack`), what follows it and the second line each stay one line
 * where a readable size holds them (`rest`), and never past their longest word (`word`). Chinese, Japanese and Korean
 * keep the word in the line, where a stop or a particle follows it, and each line whole on a phone too (`line`).
 */
export function heroFitOf(title: string, mark: string, words: readonly string[], face: Face, locale = 'en'): Readonly<{ line: string; word: string; rest: string; stack: boolean }> {
  const lines = title
    .split(/<\/?line>/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const widest = Math.max(0, ...words.map((w) => emOf(w, face, locale))) + ROT_PAD;
  const line = Math.max(...lines.map((l) => (l.includes(mark) ? emOf(l.replace(mark, ''), face, locale) + widest : emOf(l, face, locale))));
  const stack = lines.every((l) => !l.includes(mark) || l.slice(l.indexOf(mark) + mark.length).startsWith(' '));
  const word = Math.max(widest, ...lines.map((l) => longestEm(l.replace(mark, ' '), face, locale)));
  const rest = Math.max(widest, ...lines.map((l) => emOf(l.replace(mark, '').trim(), face, locale)));
  return { line: fitCqi(line), word: fitCqi(stack ? word : line), rest: fitCqi(stack ? rest : line), stack };
}

/**
 * The hero's sizes for every day its heading may say (`HERO_DAYS`): each cap as tight as the widest wording needs, so the
 * heading keeps its size whichever day the reader's clock picks.
 */
export function heroFitAllOf(titles: readonly string[], mark: string, words: readonly string[], face: Face, locale = 'en'): Readonly<{ line: string; word: string; rest: string; stack: boolean }> {
  const fits = titles.map((title) => heroFitOf(title, mark, words, face, locale));
  const tightest = (pick: (fit: (typeof fits)[number]) => string) => fits.map(pick).reduce((a, b) => (parseFloat(b) < parseFloat(a) ? b : a));
  return { line: tightest((f) => f.line), word: tightest((f) => f.word), rest: tightest((f) => f.rest), stack: fits.every((f) => f.stack) };
}

/**
 * The days the hero's heading names (`hero.title`'s `{when}`): Saturday and Sunday in New York — the US stock exchange's
 * own weekend — and `other`, a line true on any day, which the page is built with and shows until the browser reads its clock.
 */
export const HERO_DAYS = ['sat', 'sun', 'other'] as const;
export type HeroDay = (typeof HERO_DAYS)[number];

/** The hero's day at a moment: the weekday in New York. */
export function heroDayOf(at: number): HeroDay {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(at);
  return day === 'Sat' ? 'sat' : day === 'Sun' ? 'sun' : 'other';
}

/**
 * `heroDayOf` as the page runs it while it is parsed, before its first paint (`[data-landing]`'s `data-day`, which the
 * heading's CSS reads): the page is built once, so the day is the reader's, never the build's.
 */
export const HERO_DAY_SCRIPT =
  "(function(){try{var d=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short'}).format(Date.now());var r=document.querySelector('[data-landing]');if(r)r.setAttribute('data-day',d==='Sat'?'sat':d==='Sun'?'sun':'other')}catch(e){}})();";

/**
 * The «Your desk» card's picture: a real frame of the terminal at 1440 — chart, book, trades, ticket — in each
 * language of the site, at `/landing/desk/<language>.webp`.
 * Like the hero's poster, it shows the terminal and no market: every figure is cleared, its room kept, nothing says
 * «Live». Every frame has one size, so the card holds its place before it loads; a language without its own shows the English.
 */
export const DESK_SHOT = { width: 760, height: 475, langs: ['en', 'uk', 'es', 'tr', 'ru', 'zh', 'ko', 'pt', 'vi', 'ja', 'id', 'fr'] } as const;

/**
 * The hero's poster: the hero's own drawing of rxn.gg/trade on BTC in each language of the site — the desk
 * and the phone, at the screens' own proportions — that stands in the
 * landing's screen until the live figures come, so the first screen is never an empty frame, and the live screen comes
 * into the same places. It shows the terminal and no market: every figure is cleared, its room kept — no muted bar, which
 * read as a page still loading — and nothing says «Live».
 */
export const POSTER = { desk: { width: 1920, height: 1200 }, phone: { width: 780, height: 1462 }, langs: DESK_SHOT.langs } as const;

/**
 * The window widths at which each poster loads (`components/landing/Screen.tsx`). The hero draws the desk once its column
 * is 900 px wide (`screen.module.css`): the column is the page field, the window less the page's margins,
 * `clamp(16px, 5vw, 120px)` each (`--page-field`, `home.module.css` `.wrap`), so 900 px from a window of 1000 px — and up
 * to 17 px more where a scrollbar takes its room, which a media query counts and the column does not. The desk's frame
 * from 1000 px, the phone's up to 1018 px: in that band a desk with a scrollbar fetches both; everywhere else a box
 * fetches only the frame it shows.
 */
export const POSTER_DESK_FROM = 1000;
export const POSTER_PHONE_UPTO = 1018;

/** The poster's two frames for the page's language; a language without its own shows the English. */
export function posterOf(locale: string): Readonly<{ desk: string; phone: string }> {
  const lang = (POSTER.langs as readonly string[]).includes(locale) ? locale : 'en';
  return { desk: `/landing/poster/desk-${lang}.webp`, phone: `/landing/poster/phone-${lang}.webp` };
}

/** The desk frame's address for the page's language. */
export function deskShotSrc(locale: string): string {
  return `/landing/desk/${(DESK_SHOT.langs as readonly string[]).includes(locale) ? locale : 'en'}.webp`;
}

/**
 * The Scalp card's picture: the Scalp view's Order book block at 1440 — the book on the exchange's step
 * with the trades at each price, from the block's title to just over its foot — in each language of the site, at
 * `/landing/book/<language>.webp`, at twice the pixels. Like the
 * hero's poster and «Your desk», it shows the terminal and no market: every figure — the prices, sizes and trades, how far
 * the book is visible, its age, the spread, the time since — is cleared, its room kept. The block's title speaks the page's language,
 * the book inside the chart core's, as on rxn.gg. Every frame has one size; a language without its own shows the English.
 */
export const BOOK_SHOT = { width: 704, height: 672, langs: DESK_SHOT.langs } as const;

/** The Scalp card's frame for the page's language. */
export function bookShotSrc(locale: string): string {
  return `/landing/book/${(BOOK_SHOT.langs as readonly string[]).includes(locale) ? locale : 'en'}.webp`;
}

/**
 * The «Chase and scale» card's picture (the new ticket): the live ticket on BTC at 1440 with «More
 * options» open on Chase — the order type, the price limit, what is done with the rest, the line that it runs while the
 * page is open — in each language of the site, at `/landing/algo/<language>.webp`, at twice the pixels. Like the hero's
 * poster, «Your desk» and the Scalp card, it shows the terminal and no market: the price limit the ticket fills in from
 * BTC's price, and its distance from it, are cleared; the ticket's own settings — the times after which the rest goes
 * at the market — keep their figures. The docs keep their frame of the tool (`/docs-shots/algo`, `lib/docs/shots.ts`):
 * there it is the tool at work, an example under its caption. Every frame has one size; a language without its own shows
 * the English.
 */
export const ALGO_SHOT = { width: 640, height: 658, langs: DESK_SHOT.langs } as const;

/** The Chase card's frame for the page's language. */
export function algoShotSrc(locale: string): string {
  return `/landing/algo/${(ALGO_SHOT.langs as readonly string[]).includes(locale) ? locale : 'en'}.webp`;
}
