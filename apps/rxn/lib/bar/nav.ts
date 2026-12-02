/**
 * Where everything RXN has stands in its one bar: the same places, in the same order, under the same names on
 * every page — the landing, the terminal, the pages the server writes whole. A place that does not exist yet is not
 * linked (never a 404): `routes` says which ones this build has. Pure: tested by `nav.test.mjs`. Relative imports only.
 */

import type { ListedId } from '../earn/listed.ts';
import { COMPANY_PATHS } from '../company/pages.ts';
import { LEGAL_PATH } from '../legal/pages.ts';
import { AGENT_ARENA, BOTS_PAGE, BRIDGE, CASHBACK, CREATOR_PROGRAM, DAILY_CALL, EARN, GIVEAWAY, ELYSIUM_HUB, FOLLOW, JOURNAL_PAGE, LEAGUES_ON, MISSIONS, NAV_GROUPS, PILOT, PREDICTIONS, PRO_DESK, REWARDS_HUB, SCREENER, SEASON_START, SENTENCE, SPOT_PAGE, TODAY, TRADER_SCORE, TRADING, VERSUS_ON } from '../network.ts';
import { AGENTS_PATH, APPS_PATH, BLOG_PATH, BOTS_PAGE_PATH, BOTS_PATH, BRIDGE_PATH, DAILY_PATH, EARN_PATH, ELYSIUM_PATH, JOURNAL_PATH, LEADERBOARD_PATH, LEARN_PATH, MARKETS_PATH, MISSIONS_PATH, POINTS_PATH, PORTFOLIO_PATH, PREDICTIONS_PATH, REFERRALS_PATH, REWARDS_HUB_PATH, SCORE_PATH, SCREENER_PATH, SPOT_PATH, TELEGRAM_CHANNEL_URL, TERMINAL, TODAY_PATH, X_URL } from '../places.ts';

/**
 * A place of the bar: what lights it up on its own page. Spot, Earn, Elysium and Rewards are the sections' own pages
 *: the bar by sections links them where the build has them (`groups.ts`); the row before it never does.
 */
export type Place = 'trade' | 'today' | 'predictions' | 'markets' | 'screener' | 'portfolio' | 'journal' | 'agents' | 'bots' | 'learn' | 'points' | 'leaderboard' | 'season' | 'referrals' | 'bridge' | 'apps' | 'docs' | 'blog' | 'practice' | 'builder' | 'x' | 'telegram' | SectionPlace | CompanyPlace;

/** The sections' own pages, each behind its flag. */
export type SectionPlace = 'spot' | 'earn' | 'elysium' | 'rewards';

/**
 * The company's pages and the legal hub as places of the phone's More: the web footer's links,
 * which a phone does not show. Their names are the footer's own words (`chrome.company.*`, `chrome.legal.title`).
 */
export type CompanyPlace = 'about' | 'roadmap' | 'support' | 'status' | 'security' | 'legal';
export const COMPANY_PLACES: readonly CompanyPlace[] = ['about', 'roadmap', 'support', 'status', 'security', 'legal'];

/** A place's link: its name is the words' `nav.<id>` (`i18n/messages/en/chrome.ts`), the same on every page. */
export type Link = Readonly<{ id: Place; href: string; external?: boolean }>;

/**
 * A place of the bar's own rows: never a company page (those stand in a phone's Me). Each is named by `chrome.nav` —
 * but Bots, which carries one word on a desk and on a phone alike: the phone's (`phone.tabs.bots`).
 */
export type BarLink = Link & Readonly<{ id: Exclude<Place, CompanyPlace | SectionPlace> }>;

/**
 * Bots — one name and one way in for everything that trades by itself, on a desk and on a phone: the bots'
 * own page where it is served, else the terminal's Bots. The agents' pages stand under it, so it stays lit on them too.
 */
export const BOTS_HOLDS: readonly Place[] = ['bots', 'agents'];

/**
 * What this build has: Predictions where it opens the tab; Bridge where it offers the page (`RXN_BRIDGE`); the
 * season's two pages once it is open (`season`). While the season is not open (`season: false`) neither Points nor
 * Leaderboard is linked anywhere — their addresses lead to the Rewards page — and both come back on their own the day
 * the deployment names (`RXN_SEASON_START`). Unsaid, the season is open.
 */
export type Routes = Readonly<{
  predictions: boolean;
  bridge?: boolean;
  season?: boolean;
  /** The bar by sections (`RXN_NAV_GROUPS`); unsaid — the row as it was. */
  groups?: boolean;
  /** The sections' own pages, each where its flag builds it: Spot, the bots' page, Earn, Elysium, Rewards (`groups.ts`). */
  spot?: boolean;
  botsPage?: boolean;
  earn?: boolean;
  elysium?: boolean;
  rewards?: boolean;
  /** The growth pages under Rewards, each where its switch serves it: Missions, Daily Call, the trader score, the leagues, the giveaway, the creator programme. */
  missions?: boolean;
  daily?: boolean;
  score?: boolean;
  league?: boolean;
  giveaway?: boolean;
  creators?: boolean;
  /**
   * Which of those the operator has opened to everyone after its test (`lib/earn/listed.ts`): a served place not
   * in it has no menu item and no footer link. Unsaid — the operator's list.
   */
  listed?: readonly ListedId[];
  /** Cashback on trades through RXN (`RXN_CASHBACK`): Rewards links it, second after its own page. */
  cashback?: boolean;
  /** The pages under the agents the build has (`RXN_ARENA`, `RXN_VERSUS`), and a bot from a sentence (`RXN_SENTENCE`). */
  arena?: boolean;
  versus?: boolean;
  sentence?: boolean;
  /**
   * Copying a trader: «Follow» on the arena's leaders under the person's own mandate — only in a build that trades with
   * `RXN_FOLLOW` and `RXN_PILOT`, as the bots' page offers it; elsewhere it says Soon.
   */
  copy?: boolean;
  /** The scalper's desk at /desk (`RXN_PRO_DESK`): Trade's Scalp item leads there instead of the terminal's view. */
  desk?: boolean;
  /** Whether the build trades: Deposit and the wallet's menu stand only where it does. */
  trading?: boolean;
  /** The trader journal's own page (`RXN_JOURNAL_PAGE`): beside Markets on a desk, under the account in a phone's Me. */
  journal?: boolean;
  /** The live screener page (`RXN_SCREENER`): beside Markets on a desk, under the account in a phone's Me. */
  screener?: boolean;
  /**
   * The morning read of the market and the day's list (`RXN_TODAY`): right after Trade on a desk — where the day
   * starts — and More's first row on a phone, whose foot keeps its four tabs.
   */
  today?: boolean;
}>;

export const ROUTES: Routes = {
  predictions: PREDICTIONS !== 'off',
  bridge: BRIDGE,
  season: SEASON_START !== null,
  groups: NAV_GROUPS,
  spot: SPOT_PAGE,
  desk: PRO_DESK,
  botsPage: BOTS_PAGE,
  earn: EARN,
  elysium: ELYSIUM_HUB,
  rewards: REWARDS_HUB,
  missions: MISSIONS,
  daily: DAILY_CALL,
  score: TRADER_SCORE,
  league: LEAGUES_ON,
  giveaway: GIVEAWAY,
  creators: CREATOR_PROGRAM,
  cashback: CASHBACK,
  arena: AGENT_ARENA,
  versus: VERSUS_ON,
  sentence: SENTENCE,
  copy: TRADING && FOLLOW && PILOT,
  trading: TRADING,
  journal: JOURNAL_PAGE,
  screener: SCREENER,
  today: TODAY,
};

/** Whether the season's own pages stand in the bar: unsaid — open. */
const seasonOpen = (routes: Routes) => routes.season !== false;

/**
 * The person's account: its own page once it is live (`PORTFOLIO_PATH`), until then the terminal's Account — the
 * positions block on a desk, the Account sheet on a phone (`?sheet=account`).
 */
export const ACCOUNT_IN_TERMINAL = `${TERMINAL}?sheet=account`;

const PLACES: Readonly<Record<Place, Link>> = {
  trade: { id: 'trade', href: TERMINAL },
  today: { id: 'today', href: TODAY_PATH },
  predictions: { id: 'predictions', href: PREDICTIONS_PATH },
  markets: { id: 'markets', href: MARKETS_PATH },
  screener: { id: 'screener', href: SCREENER_PATH },
  portfolio: { id: 'portfolio', href: PORTFOLIO_PATH ?? ACCOUNT_IN_TERMINAL },
  journal: { id: 'journal', href: JOURNAL_PATH },
  agents: { id: 'agents', href: AGENTS_PATH },
  bots: { id: 'bots', href: BOTS_PATH },
  // The lessons by level: the blog's lessons in the order a newcomer climbs them.
  learn: { id: 'learn', href: LEARN_PATH },
  points: { id: 'points', href: POINTS_PATH },
  leaderboard: { id: 'leaderboard', href: LEADERBOARD_PATH },
  // The season while it is «soon»: one card, at rxn.gg/points.
  season: { id: 'season', href: POINTS_PATH },
  referrals: { id: 'referrals', href: REFERRALS_PATH },
  bridge: { id: 'bridge', href: BRIDGE_PATH },
  apps: { id: 'apps', href: APPS_PATH },
  docs: { id: 'docs', href: '/docs' },
  blog: { id: 'blog', href: BLOG_PATH },
  practice: { id: 'practice', href: `${TERMINAL}?practice=1` },
  builder: { id: 'builder', href: '/docs/fees#builder' },
  x: { id: 'x', href: X_URL, external: true },
  telegram: { id: 'telegram', href: TELEGRAM_CHANNEL_URL, external: true },
  spot: { id: 'spot', href: SPOT_PATH },
  earn: { id: 'earn', href: EARN_PATH },
  elysium: { id: 'elysium', href: ELYSIUM_PATH },
  rewards: { id: 'rewards', href: REWARDS_HUB_PATH },
  about: { id: 'about', href: COMPANY_PATHS.about },
  roadmap: { id: 'roadmap', href: COMPANY_PATHS.roadmap },
  support: { id: 'support', href: COMPANY_PATHS.support },
  status: { id: 'status', href: COMPANY_PATHS.status },
  security: { id: 'security', href: COMPANY_PATHS.security },
  legal: { id: 'legal', href: LEGAL_PATH },
};

/** A place's own link, by its id: the same address everywhere it is linked. */
export const placeLink = (id: Place): Link => PLACES[id];

/** The places named, in order, each typed by its own id (a desk's links never hold a company page). */
const only = <P extends Place>(ids: readonly (P | false)[]): readonly (Link & Readonly<{ id: P }>)[] => ids.filter((id): id is P => id !== false).map((id) => PLACES[id] as Link & Readonly<{ id: P }>);

/**
 * The bar's links on a desk, in order; some fold into More as the desk narrows (`FOLDS`). Bridge stands in the row
 * after Markets where the build offers it — it is not hidden. Bots stands where Agents stood: the same word
 * and the same page as the phone's tab, and the agents are one of its starts. Learn stands beside it: the
 * lessons are in sight on every desk, never under More.
 */
export const mainOf = (routes: Routes = ROUTES): readonly BarLink[] =>
  only(['trade', routes.today === true && 'today', routes.predictions && 'predictions', 'markets', routes.screener === true && 'screener', routes.journal === true && 'journal', routes.bridge === true && 'bridge', 'portfolio', 'bots', 'learn', seasonOpen(routes) && 'points', seasonOpen(routes) && 'leaderboard', 'referrals']);

/**
 * The bar's links that give way on a narrower desk, into the top of More: the season's own first (Leaderboard and
 * Referrals below 1360 px), then Points and Predictions below 1100 — Predictions has its own tab in the terminal, one tap
 * from Trade — and Bots — RXN's face — last, below 1024. Measured in every language with Bridge and Predictions in the
 * row: with Predictions in the row the long languages (ru, uk, es, fr) ran under the wallet's button between
 * 900 and 1060 px; with it in More, Learn and Bridge stay in sight and the row ends clear of the button down to 900.
 */
export const FOLDS: readonly Place[] = ['leaderboard', 'referrals'];
export const FOLDS_NARROW: readonly Place[] = ['points', 'predictions'];
export const FOLDS_LAST: readonly Place[] = ['bots'];

/**
 * More on a desk: everything else, once — the agents' own page, the way back to it by its name, while the row keeps one
 * way in for everything that trades by itself — Bots.
 */
export const moreOf = (_routes: Routes = ROUTES): readonly BarLink[] => only(['agents', 'apps', 'docs', 'blog', 'practice', 'builder', 'x', 'telegram']);

/**
 * A tab at a phone's foot: its own name — the bar's word for it (`chrome.nav.<id>`) — the place it opens
 * (`place`: what «you are here» and the terminal go by, `components/bar/terminal.ts`), and every place it stays lit on
 * (`holds`).
 */
export type Tab = Readonly<{ id: 'markets' | 'trade' | 'screener' | 'predictions'; place: Place; href: string; holds: readonly Place[] }>;

/**
 * Where a phone's Bots leads — the first of More's tools since the bots' own page where the
 * deployment serves it within the bar by sections — the same page the desk's Bots menu opens as My bots (`groups.ts`) —
 * else the terminal's Bots. Both switches, because only the bar by sections lets a link to the page leave the terminal
 * (`components/bar/terminal.ts`) and stands the page under Bots (`placeOf`): one person never meets two pages of bots.
 */
export const botsTabHref = (routes: Routes = ROUTES): string => (routes.groups === true && routes.botsPage === true ? BOTS_PAGE_PATH : PLACES.bots.href);

/**
 * The phone's tabs at the foot: Markets · Trade · Screener · Predict, then More — what a trader opens every
 * few minutes, the screener in the middle: the place the day is planned from. Markets is the list of every market (in
 * the terminal its own sheet opens in place, `components/bar/terminal.ts`); Trade holds the terminal and the spot's
 * page — the two stand one tap apart at its top (`components/kind`); Screener stands only where its page is served, and
 * Predict where the build has the tab — without them the foot is shorter. The journal and the account are looked at a
 * few times a day: they lead More (`ACCOUNT`, `toolsOf`). The phone is a version of its own, not a smaller desk: the
 * desk's row is as it was.
 */
export const tabsOf = (routes: Routes = ROUTES): readonly Tab[] => [
  { id: 'markets', place: 'markets', href: PLACES.markets.href, holds: ['markets'] },
  { id: 'trade', place: 'trade', href: PLACES.trade.href, holds: ['trade', 'spot'] },
  ...(routes.screener === true ? ([{ id: 'screener', place: 'screener', href: PLACES.screener.href, holds: ['screener'] }] as const) : []),
  ...(routes.predictions ? ([{ id: 'predictions', place: 'predictions', href: PLACES.predictions.href, holds: ['predictions'] }] as const) : []),
];

/** The person's account, first in a phone's More — one whole row: its own page, or the terminal's Account where it has none. */
export const ACCOUNT: Link = PLACES.portfolio;

/**
 * More's row of tools on a phone, under the account's row, four at most, each one tap from any page: the
 * Journal where its page is built, Bots (and the agents under it), Bridge where the build offers the page, and
 * Rewards — the section's own page in the bar by sections, else Referrals.
 */
export const toolsOf = (routes: Routes = ROUTES): readonly Link[] => [
  ...only<Place>([routes.journal === true && 'journal']),
  { id: 'bots', href: botsTabHref(routes) },
  ...only<Place>([routes.bridge === true && 'bridge', routes.groups === true && routes.rewards === true ? 'rewards' : 'referrals']),
];

/**
 * More's own rows on a phone, around Language and Settings (`html.ts`): Today first where its page is served,
 * then the lessons, the way to ask for help last.
 */
export const rowsOf = (routes: Routes = ROUTES): readonly Link[] => only<Place>([routes.today === true && 'today', 'learn', 'support']);

/**
 * The rest of a phone's More — folded under one row, so the sheet opens short: the season's Points and
 * Leaderboard once it is open; Apps, Docs, Blog; the web footer's places, which a phone does not show — the company's
 * pages and the legal hub; then X and Telegram. What stands in sight above it (`toolsOf`, `rowsOf`) is not said twice.
 * Demo is the switch at the top of the terminal. Builder code, Brand and Changelog stay on the desk.
 */
export const sheetOf = (routes: Routes = ROUTES): readonly (readonly [group: 'season' | 'more' | 'company' | 'social', links: readonly Link[]])[] => [
  ...(seasonOpen(routes) ? ([['season', only(['points', 'leaderboard'])]] as const) : []),
  ['more', only(['apps', 'docs', 'blog'])],
  ['company', only(COMPANY_PLACES.filter((place) => place !== 'support'))],
  ['social', only(['x', 'telegram'])],
];

/** Every place More stays lit on: the account's, its tools' (the agents' pages under Bots), its rows' and each of its sheet's — never a tab's. */
export const moreHolds = (routes: Routes = ROUTES): readonly Place[] => {
  const tabs = new Set(tabsOf(routes).flatMap((tab) => tab.holds));
  return [...new Set<Place>([ACCOUNT.id, ...BOTS_HOLDS, ...toolsOf(routes).map((link) => link.id), ...rowsOf(routes).map((link) => link.id), ...sheetOf(routes).flatMap(([, links]) => links.map((link) => link.id))])].filter((place) => !tabs.has(place));
};

/** The places of the terminal: the Live / Demo switch stands only here. */
export const TRADE_PLACES: readonly Place[] = ['trade', 'predictions', 'bots'];

/**
 * The place an address stands under. The terminal's sections by `?tab=`; the partner's own link (`/r/<code>`) and the
 * old `/partners` under Referrals; an article of the blog under Blog. Nothing for an address of none (the 404, the admin).
 */
export function placeOf(pathname: string, search = '', routes: Routes = ROUTES): Place | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === TERMINAL) {
    const tab = new URLSearchParams(search).get('tab');
    return tab === 'predictions' ? 'predictions' : tab === 'bots' ? 'bots' : 'trade';
  }
  if (path === '/predictions' || path.startsWith('/predictions/')) return 'predictions';
  if (path === MARKETS_PATH || path.startsWith(`${MARKETS_PATH}/`)) return 'markets';
  if (path === SCREENER_PATH && routes.screener === true) return 'screener';
  if (path === '/portfolio') return 'portfolio';
  if (path === JOURNAL_PATH && routes.journal === true) return 'journal';
  if (path === TODAY_PATH && routes.today === true) return 'today';
  // The sections' own pages, only in the bar by sections — without it every address stands where it stood: each
  // under its own name, served or not (one that is not is the 404, and no link leads there). The bots' page and its new
  // grid stand under Bots where the deployment serves them; the Rewards page is `/rewards/hub` — `/rewards` itself, the
  // register of fee refunds, stands under none, as before. Missions, Daily Call and the trader score (its feed and its
  // receipts) are items of Rewards: they stand under it where the deployment serves them, so a phone lights Me there
  // and never the tab of the page before.
  if (routes.groups === true) {
    if (path === SPOT_PATH || path.startsWith(`${SPOT_PATH}/`)) return 'spot';
    if (path === BOTS_PAGE_PATH || path.startsWith(`${BOTS_PAGE_PATH}/`)) return routes.botsPage === true ? 'bots' : null;
    if (path === EARN_PATH || path.startsWith(`${EARN_PATH}/`)) return 'earn';
    if (path === ELYSIUM_PATH || path.startsWith(`${ELYSIUM_PATH}/`)) return 'elysium';
    if (path === REWARDS_HUB_PATH) return 'rewards';
    if (path === MISSIONS_PATH) return routes.missions === true ? 'rewards' : null;
    if (path === DAILY_PATH) return routes.daily === true ? 'rewards' : null;
    if (path === SCORE_PATH || path.startsWith(`${SCORE_PATH}/`)) return routes.score === true ? 'rewards' : null;
  }
  if (path === '/agents' || path.startsWith('/agents/')) return 'agents';
  // While the season is «soon» both of its pages are its one card, under Season.
  if (path === POINTS_PATH) return seasonOpen(routes) ? 'points' : 'season';
  if (path === LEADERBOARD_PATH) return seasonOpen(routes) ? 'leaderboard' : 'season';
  if (path === REFERRALS_PATH || path === '/referrals' || path === '/partners' || path.startsWith('/r/')) return 'referrals';
  if (path === BRIDGE_PATH) return 'bridge';
  if (path === APPS_PATH) return 'apps';
  if (path === '/docs' || path.startsWith('/docs/')) return 'docs';
  if (path === LEARN_PATH) return 'learn';
  if (path === BLOG_PATH || path.startsWith(`${BLOG_PATH}/`)) return 'blog';
  for (const place of COMPANY_PLACES) if (path === PLACES[place].href || path.startsWith(`${PLACES[place].href}/`)) return place;
  return null;
}
