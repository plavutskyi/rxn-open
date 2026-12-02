/**
 * The bar by sections (`RXN_NAV_GROUPS`): on a desk one row — Trade ▾ · Markets · Predictions · Bridge · Bots ▾ ·
 * Agents ▾ · Earn ▾ · Elysium ▾ · Rewards ▾ · More ▾ — each section a menu that opens downward, each of its items a glyph,
 * a name, one line of what is there, and its mark: New or a count. An item leads only where this build has a page —
 * never to a 404: a section whose page is not built has no place in the row (Earn, Elysium), an item whose page is not
 * built is not drawn at all, never a «Soon» that leads nowhere. On a phone the five tabs stay as they are; Earn, Elysium
 * and Rewards stand in Me, by section. Pure: tested by `bar.test.mjs`. Relative imports only.
 */

import { AGENTS_PATH, API_DOCS, APPS_PATH, ARENA_PATH, AUTOPILOT_PATH, BLOG_PATH, BOTS_PAGE_PATH, BOTS_PATH, BRIDGE_PATH, EARN_PATH, ELYSIUM_PATH, JOURNAL_PATH, LEADERBOARD_PATH, LEARN_PATH, MARKETS_PATH, NEW_DCA_PATH, NEW_GRID_PATH, PARTNERS_DOCS, PERPS_PATH, POINTS_PATH, PREDICTIONS_PATH, REFERRALS_PATH, REWARDS_HUB_PATH, CASHBACK_PATH, MISSIONS_PATH, DAILY_PATH, GIVEAWAY_PATH, CREATORS_PATH, SCORE_PATH, SCREENER_PATH, LEAGUE_PATH, SCALP_PATH, SPOT_PATH, DESK_PATH, TELEGRAM_CHANNEL_URL, TERMINAL, TODAY_PATH, VERSUS_PATH, X_URL } from '../places.ts';
import { COMPANY_PATHS } from '../company/pages.ts';
import { ROUTES, type Place, type Routes } from './nav.ts';
import { isListed, type ListedId } from '../earn/listed.ts';

/** A section of the row that opens downward. */
export type GroupId = 'trade' | 'bots' | 'agents' | 'earn' | 'elysium' | 'rewards' | 'more';

/** An item of a section's menu: its name and its line are the words' `menu.items.<id>` (`i18n/messages/en/chrome.ts`). */
export type ItemId =
  | 'perps' | 'spot' | 'scalp' | 'demo'
  | 'myBots' | 'grid' | 'dca' | 'copy' | 'sentence'
  | 'myAgents' | 'topAgents' | 'createAgent' | 'versus' | 'connectAi'
  | 'hlp' | 'stakeHype' | 'traderVaults'
  | 'elysiumHome' | 'discover' | 'swap' | 'elysiumLeaders'
  | 'rewardsHome' | 'cashback' | 'missions' | 'daily' | 'score' | 'giveaway' | 'creators' | 'league' | 'referrals' | 'partners' | 'points' | 'leaderboard'
  | 'learn' | 'docs' | 'api' | 'apps' | 'blog' | 'about' | 'status' | 'support' | 'x' | 'telegram';

/**
 * An item's mark: New, or the count of what runs (`count`). `soon` stays a word of the type for whatever reads a mark,
 * but no section makes one: a place that is not open yet is not in the menu at all.
 */
export type Badge = 'soon' | 'new' | 'count';

/**
 * An item: where it leads (`href`: a page this build serves — an item with none is not drawn), the place whose own page
 * it is (`place`: that page's «you are here», and the terminal opens its own places in place — `components/bar/terminal.ts`),
 * its mark, and — for a bot's start in the terminal's Bots — which start it opens (`start`: the terminal opens the
 * section with that start in place, anywhere else its address does). A start is no place of its own: it never lights.
 */
export type Item = Readonly<{ id: ItemId; href: string; place: Place | null; badge?: Badge; external?: boolean; start?: 'grid' | 'dca' }>;

/** A section: its items, and every place it stands lit on. */
export type Group = Readonly<{ id: GroupId; items: readonly Item[]; holds: readonly Place[] }>;

/** A plain link of the row, a place of its own: Today, Markets, Screener, Journal, Predictions, Bridge. */
export type RowLink = Readonly<{ id: 'today' | 'markets' | 'screener' | 'journal' | 'predictions' | 'bridge'; href: string }>;

/** What stands in the row, in order: a section that opens, or a plain link. */
export type Entry = Readonly<{ kind: 'group'; group: Group } | { kind: 'link'; link: RowLink }>;

/** A key of the row: a section or a plain link — what folds into More as the desk narrows (`FOLD_ORDER`). */
export type EntryKey = GroupId | RowLink['id'];

const item = (id: ItemId, href: string, place: Place | null, more: Partial<Pick<Item, 'badge' | 'external' | 'start'>> = {}): Item => ({ id, href, place, ...more });

/** Whether the season's own pages are open: unsaid — open (`nav.ts`). */
const seasonOpen = (routes: Routes) => routes.season !== false;

/**
 * Trade: the perps terminal — the view this device keeps, unless that is the Scalp desk (`PERPS_PATH`); Spot once its
 * page is served (`RXN_SPOT_PAGE` beside spot's trading code); the Scalp desk — the terminal's view for fast trades, by its
 * address; Demo with its play money.
 */
function tradeOf(routes: Routes): Group {
  return {
    id: 'trade',
    items: [item('perps', PERPS_PATH, 'trade'), ...(routes.spot ? [item('spot', SPOT_PATH, 'spot')] : []), item('scalp', routes.desk ? DESK_PATH : SCALP_PATH, null), item('demo', `${TERMINAL}?practice=1`, 'practice')],
    holds: ['trade', 'spot', 'practice'],
  };
}

/**
 * Bots: the bots' own page where it is served (`RXN_BOTS_PAGE`) — My bots there, and its new grid
 * (`/bots/new/grid`) — else the terminal's Bots, as it is, whose grid opens there by name. DCA opens by name in the
 * terminal's Bots either way: the bots' page starts it there too. Copy and a bot from a sentence lead where the bots' page
 * leads them, only in a build that has them: Copy is «Follow» on the arena's leaders (a build that trades, with
 * `RXN_FOLLOW` and `RXN_PILOT`), a sentence the autopilot (`RXN_SENTENCE`). My bots counts the Demo bots running.
 */
function botsOf(routes: Routes): Group {
  const page = routes.botsPage === true;
  const start = (kind: 'grid' | 'dca') => item(kind, `${BOTS_PATH}&start=${kind}`, null, { start: kind });
  return {
    id: 'bots',
    items: [
      item('myBots', page ? BOTS_PAGE_PATH : BOTS_PATH, 'bots', { badge: 'count' }),
      page ? item('grid', NEW_GRID_PATH, null) : start('grid'),
      page ? item('dca', NEW_DCA_PATH, null) : start('dca'),
      ...(routes.copy ? [item('copy', routes.arena ? ARENA_PATH : AGENTS_PATH, null)] : []),
      ...(routes.sentence ? [item('sentence', AUTOPILOT_PATH, null)] : []),
    ],
    holds: ['bots'],
  };
}

/**
 * Agents, a section of its own (no longer only under Bots): the agent market; the arena where the build has
 * it (`RXN_ARENA`), else the market's top; one's own agent, made on the agents' page with the limits it gets; Versus where
 * the build has it (`RXN_VERSUS`); MCP and the API for builders.
 */
function agentsOf(routes: Routes): Group {
  return {
    id: 'agents',
    items: [
      item('myAgents', AGENTS_PATH, 'agents'),
      item('topAgents', routes.arena ? ARENA_PATH : AGENTS_PATH, null),
      // «Create agent» is the form on the agents' page (`lib/agents/hub.ts` `CREATE_ID`): where creating is not open there,
      // the page itself — never «Connect an agent», which is closed on a deployment without RXN's agent package.
      item('createAgent', `${AGENTS_PATH}#create`, null),
      ...(routes.versus ? [item('versus', VERSUS_PATH, null, { badge: 'new' })] : []),
      item('connectAi', API_DOCS, null),
    ],
    holds: ['agents'],
  };
}

/** Earn — pools only (`RXN_EARN`): HLP, staking HYPE, traders' vaults. */
function earnOf(): Group {
  return {
    id: 'earn',
    items: [item('hlp', `${EARN_PATH}#hlp`, null), item('stakeHype', `${EARN_PATH}#stake`, null), item('traderVaults', `${EARN_PATH}#vaults`, null)],
    holds: ['earn'],
  };
}

/** Elysium, a product of its own (`RXN_ELYSIUM_HUB`): its home and the tabs that work. */
function elysiumOf(): Group {
  const tab = (name: string) => `${ELYSIUM_PATH}?tab=${name}`;
  return {
    id: 'elysium',
    items: [
      item('elysiumHome', ELYSIUM_PATH, 'elysium'),
      item('discover', tab('discover'), null, { badge: 'new' }),
      item('swap', tab('swap'), null),
      item('elysiumLeaders', tab('leaderboard'), null),
    ],
    holds: ['elysium'],
  };
}

/**
 * Rewards: everything for bringing people — its one page where it is served (`RXN_REWARDS_HUB`, `/rewards/hub`;
 * `/rewards` is the register of fee refunds), then Cashback where it is on (`RXN_CASHBACK`, marked New), then Referrals, then the season's points and its table once the season is
 * open. Missions, Daily Call, the trader score, the leagues, the giveaway, the creator programme and the partner
 * programme's own entry stand here only where their switches serve them **and** the operator has opened them after their
 * test (`lib/earn/listed.ts`) — marked New. Nothing here says Soon: a place that is not open yet is not in the menu.
 */
function rewardsOf(routes: Routes): Group {
  const hub = routes.rewards === true;
  const shown = (id: ListedId, served: boolean | undefined) => served === true && isListed(id, routes.listed);
  const growth = (id: ListedId & ItemId, served: boolean | undefined, href: string): Item[] => (shown(id, served) ? [item(id, href, null, { badge: 'new' })] : []);
  return {
    id: 'rewards',
    items: [
      ...(hub ? [item('rewardsHome', REWARDS_HUB_PATH, 'rewards')] : []),
      // Cashback where its switch is on: what everyone who trades through RXN gets back.
      ...(routes.cashback === true ? [item('cashback', CASHBACK_PATH, null, { badge: 'new' })] : []),
      // The growth pages, only where the deployment serves them and the operator listed them — never a Soon that leads to a 404.
      ...growth('missions', routes.missions, MISSIONS_PATH),
      ...growth('daily', routes.daily, DAILY_PATH),
      ...growth('score', routes.score, SCORE_PATH),
      ...growth('league', routes.league, LEAGUE_PATH),
      ...growth('giveaway', routes.giveaway, GIVEAWAY_PATH),
      ...growth('creators', routes.creators, CREATORS_PATH),
      item('referrals', REFERRALS_PATH, 'referrals'),
      ...(isListed('partners', routes.listed) ? [item('partners', PARTNERS_DOCS, null)] : []),
      // The season's points and its table, only once the season is open: until then their addresses lead to the Rewards page.
      ...(seasonOpen(routes) ? [item('points', POINTS_PATH, 'points'), item('leaderboard', LEADERBOARD_PATH, 'leaderboard')] : []),
    ],
    holds: ['rewards', 'referrals', 'points', 'leaderboard', 'season'],
  };
}

/** More: Learn first (it left the row), the docs, the API, the apps, the blog, the company's pages people ask for, X and Telegram. */
function moreOf(): Group {
  const items = [
    item('learn', LEARN_PATH, 'learn'),
    item('docs', '/docs', 'docs'),
    item('api', API_DOCS, null),
    item('apps', APPS_PATH, 'apps'),
    item('blog', BLOG_PATH, 'blog'),
    item('about', COMPANY_PATHS.about, 'about'),
    item('status', COMPANY_PATHS.status, 'status'),
    item('support', COMPANY_PATHS.support, 'support'),
    item('x', X_URL, 'x', { external: true }),
    item('telegram', TELEGRAM_CHANNEL_URL, 'telegram', { external: true }),
  ];
  return { id: 'more', items, holds: ['learn', 'docs', 'apps', 'blog', 'about', 'status', 'support'] };
}

/** Every section this build has, by its key. */
export function groupsOf(routes: Routes = ROUTES): Readonly<Partial<Record<GroupId, Group>>> {
  return {
    trade: tradeOf(routes),
    bots: botsOf(routes),
    agents: agentsOf(routes),
    // Earn's section where its page is built and the operator listed it (`lib/earn/listed.ts`): 26.11.2026, not yet.
    ...(routes.earn && isListed('earn', routes.listed) ? { earn: earnOf() } : {}),
    ...(routes.elysium ? { elysium: elysiumOf() } : {}),
    rewards: rewardsOf(routes),
    more: moreOf(),
  };
}

/**
 * The row, in this order: Trade · Markets · Journal · Predictions · Bridge · Bots · Agents · Earn · Elysium · Rewards ·
 * More. The journal where the build has its page, Predictions where the build has the tab, Bridge where it offers the page, Earn and Elysium where their pages are built.
 */
export function rowOf(routes: Routes = ROUTES): readonly Entry[] {
  const g = groupsOf(routes);
  const group = (id: GroupId): Entry[] => (g[id] ? [{ kind: 'group', group: g[id]! }] : []);
  return [
    ...group('trade'),
    // Where the day starts: the morning read and the day's list, right after Trade where its page is served.
    ...(routes.today === true ? [{ kind: 'link', link: { id: 'today', href: TODAY_PATH } } as const] : []),
    { kind: 'link', link: { id: 'markets', href: MARKETS_PATH } },
    ...(routes.screener === true ? [{ kind: 'link', link: { id: 'screener', href: SCREENER_PATH } } as const] : []),
    ...(routes.journal === true ? [{ kind: 'link', link: { id: 'journal', href: JOURNAL_PATH } } as const] : []),
    ...(routes.predictions ? [{ kind: 'link', link: { id: 'predictions', href: PREDICTIONS_PATH } } as const] : []),
    ...(routes.bridge === true ? [{ kind: 'link', link: { id: 'bridge', href: BRIDGE_PATH } } as const] : []),
    ...group('bots'),
    ...group('agents'),
    ...group('earn'),
    ...group('elysium'),
    ...group('rewards'),
    ...group('more'),
  ];
}

/**
 * What gives way into More as the desk narrows, first to last — from the row's right end, the newest sections first:
 * Rewards, Elysium, Earn; then Predictions (a tab of the terminal, one tap from Trade) and Bridge; then Agents. Trade,
 * Markets and Bots — RXN's face — never fold. A section folds whole: its items stand in More under its name. Each key has
 * its tier (1 — the first to fold) whether the build has it or not, so a width folds the same keys in every build; the
 * widths are CSS (`html.ts`), measured in every language on the terminal with every section on.
 */
export const FOLD_ORDER: readonly EntryKey[] = ['rewards', 'elysium', 'earn', 'predictions', 'bridge', 'agents'];

/** An entry's fold tier: 0 — never folds; 1 … — the order it gives way in. */
export const foldOf = (key: EntryKey): number => FOLD_ORDER.indexOf(key) + 1;

export const keyOf = (entry: Entry): EntryKey => (entry.kind === 'group' ? entry.group.id : entry.link.id);

/** The places an entry stands lit on: a section's every place, a plain link's own. */
export const holdsOf = (entry: Entry): readonly Place[] => (entry.kind === 'group' ? entry.group.holds : [entry.link.id]);

/**
 * More's light for a place: `rb-lit` for a place of its own items; `rb-gl<tier>` for a place of an entry that folds
 * into it, lit only where that entry has folded (CSS); null — dark.
 */
export function moreLitOfGroups(here: Place | null, routes: Routes = ROUTES): string | null {
  if (here === null) return null;
  const row = rowOf(routes);
  const more = row.find((e) => e.kind === 'group' && e.group.id === 'more');
  if (more && holdsOf(more).includes(here)) return 'rb-lit';
  const folded = row.find((e) => foldOf(keyOf(e)) > 0 && holdsOf(e).includes(here));
  return folded ? `rb-gl${foldOf(keyOf(folded))}` : null;
}

/** Every light More may carry: `rb-lit`, and one per fold tier (`rb-gl<tier>`: the row before it has lights of its own). */
export const GROUP_MORE_LIT: readonly string[] = ['rb-lit', ...FOLD_ORDER.map((_, i) => `rb-gl${i + 1}`)];

/**
 * A phone's Me by section: Earn, Elysium and Rewards — each only with its items that lead somewhere — then
 * what else the desk's row and More hold (Bridge, Spot, Learn, Apps, Docs, Blog), then the footer's places and X and
 * Telegram, as before (`html.ts`). The five tabs at the foot stay as they are.
 */
export function sheetGroupsOf(routes: Routes = ROUTES): readonly (readonly [group: 'earn' | 'elysium' | 'rewards', items: readonly Item[]])[] {
  const g = groupsOf(routes);
  const linked = (group: Group | undefined) => group?.items ?? [];
  return (
    [
      ['earn', linked(g.earn)],
      ['elysium', linked(g.elysium)],
      ['rewards', linked(g.rewards)],
    ] as const
  ).filter(([, items]) => items.length > 0);
}

/**
 * Every place a phone's Me stands lit on for its sections: each section's own places — Earn's page, Elysium's,
 * the Rewards page, Referrals, the season's points and its table, and Season while it is «soon» — wherever Me holds the
 * section, whether or not one of its items is that page.
 */
export function sheetHoldsOf(routes: Routes = ROUTES): readonly Place[] {
  const g = groupsOf(routes);
  return sheetGroupsOf(routes).flatMap(([id]) => g[id]?.holds ?? []);
}

/**
 * Whether an item of a section leads to the address a page stands at, so it is that page's «you are here»:
 * the same path, and the same tab where the address names one (`?tab=`: Elysium's Swap, the terminal's Bots). An item
 * that leads into a page (`#cup`) never is: the page is its section's.
 */
export function itemIsHere(itemPath: string, itemSearch: string, itemHash: string, path: string, search: string): boolean {
  if (itemHash !== '') return false;
  const bare = (p: string) => p.replace(/\/+$/, '') || '/';
  return bare(itemPath) === bare(path) && new URLSearchParams(itemSearch).get('tab') === new URLSearchParams(search).get('tab');
}

/** The wallet's menu, in order: what each row is, and where it leads. */
export type WalletRowId = 'portfolio' | 'deposit' | 'withdraw' | 'moveElysium' | 'history' | 'alerts' | 'disconnect';

/**
 * Which of the bar's two account menus: `wallet` — the bar's own wallet, once one is connected, its address the menu's
 * button; `account` — beside a wallet that is not the bar's (the terminal's, the portfolio's, the bridge's own) or before
 * one connects, where the account's places would otherwise be out of reach on a desk.
 */
export type AccountMenu = 'wallet' | 'account';

/**
 * The account's rows: its page; the ways in and out (the terminal's own windows: `?sheet=deposit` opens one from any
 * page); Elysium where its section is served; the history on the account's page; the alerts; Disconnect. Money moves
 * only in a build that trades. Beside a wallet that is not the bar's, Deposit is the orange button next to it and
 * Disconnect is that wallet's own: neither stands twice.
 */
export function walletRowsOf(routes: Routes = ROUTES, menu: AccountMenu = 'wallet'): readonly WalletRowId[] {
  const money = routes.trading === true;
  const elysium = money && routes.elysium === true ? (['moveElysium'] as const) : [];
  if (menu === 'account') return ['portfolio', ...(money ? (['withdraw', ...elysium] as const) : []), 'history', 'alerts'];
  return ['portfolio', 'deposit', 'withdraw', ...elysium, 'history', 'alerts', 'disconnect'];
}

/** Deposit from any page: the terminal opens its window (`components/bar/terminal.ts`), asking for the wallet first if none is connected. */
export const DEPOSIT_HREF = `${TERMINAL}?sheet=deposit`;
export const WITHDRAW_HREF = `${TERMINAL}?sheet=withdraw`;

/** Demo's play money, as the menu says it: the practice account's start (`lib/practice/rules.ts` `PRACTICE_START`). */
export const DEMO_START_USD = 10_000;
