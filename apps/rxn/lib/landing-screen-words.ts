import type { Locale } from '../i18n/config.ts';
import type { Namespace } from '../i18n/messages/index.ts';
import type { T } from '../i18n/t.ts';
import { foldOf, keyOf, rowOf, type Entry } from './bar/groups.ts';
import { FOLD_WIDTHS } from './bar/html.ts';
import { mainOf, ROUTES, type Routes } from './bar/nav.ts';
import { DESK, posterOf } from './landing.ts';
import { TICKET2 } from './network.ts';
import { CHART_WORDS, chartLangOf, SCREEN_SIZE, type ChartBarWords, type ScreenWords } from './landing-screen.ts';
import type { ChartPack, PackLocale } from './chart/words/pack.ts';
import es from './chart/words/es.ts';
import fr from './chart/words/fr.ts';
import id from './chart/words/id.ts';
import ja from './chart/words/ja.ts';
import ko from './chart/words/ko.ts';
import pt from './chart/words/pt.ts';
import ru from './chart/words/ru.ts';
import tr from './chart/words/tr.ts';
import vi from './chart/words/vi.ts';
import zh from './chart/words/zh.ts';

/** The page's words of one namespace: the server's `getT(locale, namespace)`. */
export type WordsOf = <N extends Namespace>(namespace: N) => T<N>;

/** What of the terminal this build draws: its bar (`routes.groups`) and its ticket (`ticket2`). */
export type ScreenBuild = Readonly<{ routes: Routes; ticket2: boolean }>;

/** This build's own: the bar and the ticket the terminal opens with after «Start trading». */
export const SCREEN_BUILD: ScreenBuild = { routes: ROUTES, ticket2: TICKET2 };

/**
 * The terminal's own fold at the screen's 1440 in each language: what its bar measured (`components/bar/room.ts`,
 * `data-fold`) on rxn.gg/trade on 02.12.2026, with Today, the screener and the journal in the row and the Live / Demo
 * switch at its end. The bar's widths (`FOLD_WIDTHS`) were measured before those three stood in the row and on a page
 * without the switch, so in nine languages of twelve the drawn row ran under the switch (More under Demo). Measure again
 * when the row's entries change: the terminal's row at 1440 in each language, against the drawn one.
 */
export const DESK_FOLDS: Readonly<Record<Locale, number>> = { en: 4, uk: 6, es: 4, tr: 4, ru: 6, zh: 0, ko: 0, pt: 5, vi: 1, ja: 0, id: 4, fr: 5 };

/** Whether a build's row is the one `DESK_FOLDS` was measured with: Today, the screener and the journal all in it. */
const measuredRow = (routes: Routes): boolean => routes.today === true && routes.screener === true && routes.journal === true;

/**
 * How many of the row's fold tiers stand in More on a desk `width` px wide in `locale`: the bar's own widths
 * (`bar/html.ts` `FOLD_WIDTHS`) — a tier folds at and under its width, as the bar's style folds it before the page
 * measures its row; 0 — none. At the screen's own width, with the row the terminal had when it was measured, the
 * terminal's measured fold (`DESK_FOLDS`) — never fewer tiers than the widths say.
 */
export const deskFoldOf = (locale: Locale, width: number = SCREEN_SIZE.desk.w, routes: Routes = SCREEN_BUILD.routes): number => {
  const byWidths = FOLD_WIDTHS[locale].filter((w) => w > 0 && width <= w).length;
  return width === SCREEN_SIZE.desk.w && measuredRow(routes) ? Math.max(byWidths, DESK_FOLDS[locale]) : byWidths;
};

/**
 * The row by sections as the terminal's desk shows it in `locale`: what has folded into More at the desk's
 * width left out, More still standing — so the drawn row and the terminal's frame over it name the same entries.
 */
export const deskRowOf = (locale: Locale, routes: Routes, width: number = SCREEN_SIZE.desk.w): readonly Entry[] => {
  const fold = deskFoldOf(locale, width, routes);
  return rowOf(routes).filter((entry) => {
    const tier = foldOf(keyOf(entry));
    return tier === 0 || tier > fold;
  });
};

/**
 * The hero screen's words: every one the terminal's own key, read by the server in the page's language — the
 * bar's, the header's, the blocks' heads, the book's, the ticket's and the positions' as a visitor without a wallet
 * sees them on rxn.gg/trade. The server reads them whole, so a build without trading still has the ticket's words.
 * The bar and the ticket are the ones this build's terminal draws: the bar by sections and the new ticket
 * where the build has them (`build`), as they were where it has not — the screen is what «Start trading» opens. The
 * row folds as the terminal's does at 1440 in the page's language (`deskRowOf`): a longer language's last sections stand in More.
 */
export function screenWordsOf(locale: Locale, words: WordsOf, build: ScreenBuild = SCREEN_BUILD): ScreenWords {
  const c = words('chrome');
  const d = words('desk');
  const tr = words('trade');
  const p = words('practice');
  const ch = words('chart');
  // Bots carries the one word a desk's row and a phone's tab share (`phone.tabs.bots`), as the bar itself does.
  const name = (id: string) => (id === 'bots' ? words('phone')('tabs.bots') : c(`nav.${id as 'trade'}`));
  const groups = build.routes.groups === true;
  return {
    nav: groups
      ? deskRowOf(locale, build.routes).map((entry) => (entry.kind === 'group' ? ([entry.group.id, name(entry.group.id), true] as const) : ([entry.link.id, name(entry.link.id), false] as const)))
      : mainOf(build.routes).map((link) => [link.id, name(link.id), false] as const),
    groups,
    deposit: c('menu.deposit'),
    portfolio: c('nav.portfolio'),
    more: c('nav.more'),
    // The bar by sections has the terminal's Live / Demo switch, drawn with Demo alone in the switch's own word.
    practice: groups ? words('demo')('demo') : p('pill.word'),
    connect: groups ? words('wallet')('button.connect') : c('connect'),
    volume: c('row.volume'),
    vol: c('row.vol'),
    funding: c('row.funding'),
    perHour: c('row.perHour'),
    chart: d('titles.chart', { market: `${DESK.coin}-USD` }),
    book: d('blocks.book'),
    trade: d('blocks.trade'),
    positions: d('blocks.positions'),
    bookTab: d('block.book'),
    tradesTab: d('block.trades'),
    price: d('book.price'),
    size: d('book.size'),
    total: d('book.total'),
    spread: d('book.spread', { spread: '{spread}', share: '{share}' }),
    tick: ch('intervals.tick'),
    long: d('block.long'),
    short: d('block.short'),
    kinds: (['market', 'limit', 'stop', 'algo'] as const).map((k) => tr(`ticket.kind.${k}`)),
    isolated: tr('ticket.isolated'),
    cross: tr('ticket.cross'),
    amounts: (['margin', 'coins', 'risk'] as const).map((k) => tr(`ticket.amount.unit.${k}`)),
    tpsl: tr('ticket.tpsl'),
    reduceOnly: tr('ticket.reduceOnly'),
    guardLine: tr('guard.problem.NO_POSITION'),
    // The words of every page's wallet button (`components/ConnectWallet.tsx`), as the ticket says them in the terminal.
    connectWallet: words('wallet')('button.connect'),
    guestTabs: (['positions', 'orders', 'fills', 'funding'] as const).map((k) => tr(`positions.guest.tabs.${k}`)),
    guestCols: (['market', 'size', 'entry', 'mark', 'pnl', 'liq'] as const).map((k) => tr(`positions.guest.cols.${k}`)),
    guestEmpty: tr('positions.guest.empty.positions'),
    ticket2: build.ticket2
      ? {
          isolated: tr('ticket2.isolated'),
          guard: tr('ticket2.guard'),
          long: tr('ticket2.long'),
          short: tr('ticket2.short'),
          amount: tr('ticket2.amountLabel.money'),
          /* Under the empty field, in its frame: the position the money opens at the ticket's first leverage, 2×. */
          makes: tr('ticket2.makes.position', { lev: '2' }),
          options: tr('ticket2.options'),
          hint: tr('ticket2.optionsHint'),
          play: tr('ticket2.playMoney'),
        }
      : null,
    phone: { book: d('phone.book'), trades: d('phone.trades'), spot: d('phone.spot'), positions: d('phone.positions'), long: d('phone.long'), short: d('phone.short'), price: d('measure.price'), cap: d('measure.cap') },
    chartBar: chartBarOf(locale),
    lang: chartLangOf(locale),
    poster: posterOf(locale),
  };
}

/** Every chart pack: the server reads the few words the screen shows of the chart; the browser loads none of them. */
const PACKS: Readonly<Record<PackLocale, ChartPack>> = { es, tr, ru, zh, ko, pt, vi, ja, id, fr };

/** The chart's own words on the screen, in the page's language: the core's in English and Ukrainian, a pack's in the rest. */
export function chartBarOf(locale: Locale): ChartBarWords {
  const pack = (PACKS as Readonly<Partial<Record<Locale, ChartPack>>>)[locale];
  if (!pack) return CHART_WORDS[chartLangOf(locale)];
  const { minute, hour, day } = pack.chart.units;
  return { indicators: pack.indicators.indicators, live: pack.chart.states.live, ohlcv: pack.chart.ohlcv, units: { minute, hour, day } };
}
