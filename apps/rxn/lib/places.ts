/**
 * Where everything RXN has stands, for the one bar (`bar/nav.ts`), the footer (`chrome.ts`), the
 * landing and the terminal alike: the terminal's Predictions tab, the agents, the apps. A place whose own page is not
 * live yet points at what is (the agents in the docs, the account in the terminal) — never at a 404. Pure. Relative
 * imports only.
 */

import { OFFICIAL } from './official.ts';
import { PORTFOLIO_PATH as PORTFOLIO, REFERRALS_PATH as REFERRALS } from './portfolio/path.ts';

export const TERMINAL = '/trade';
/**
 * Predictions on a page of their own. The terminal's tab of before (`/trade?tab=predictions`) still opens:
 * links shared over the months keep working.
 */
export const PREDICTIONS_PATH = '/predictions';
export const MARKETS_PATH = '/markets';
/** What to trade now: the live Hyperliquid screener (`RXN_SCREENER`). */
export const SCREENER_PATH = '/screener';
/** The morning read of the market and the day's list (`RXN_TODAY`). */
export const TODAY_PATH = '/today';
/** The person's account on a page of its own; null would send the bar's Portfolio to the terminal's Account. */
export const PORTFOLIO_PATH: string | null = PORTFOLIO;
/** The trader journal's own page (`RXN_JOURNAL_PAGE`). */
export const JOURNAL_PATH = '/journal';
/** The agent market; how an agent works stays in the docs (`AGENTS_DOCS`). */
export const AGENTS_PATH = '/agents';
export const AGENTS_DOCS = '/docs/agents';
export const POINTS_PATH = '/points';
export const LEADERBOARD_PATH = '/leaderboard';
/** Referrals: one name for the partner programme everywhere (`/partners` answers 308 there, `/r/<code>` still works). */
export const REFERRALS_PATH = REFERRALS;
export const APPS_PATH = '/apps';
/** rxn.gg/autopilot: the person's bots on their computer, where the build offers them (`RXN_PILOT`). */
export const AUTOPILOT_PATH = '/autopilot';
/**
 * Bots: everything automatic on one screen — what runs, with its Stop, and what can be started. A section of the
 * terminal, as Predictions is: the bots' own stores, the market's feed and Demo are all alive there. Where the bots' own
 * page is served (`BOTS_PAGE_PATH`) the menu's My bots and a phone's Bots tab lead there instead;
 * on a phone this section is then where Demo's algorithms start, one tap from that page.
 */
export const BOTS_PATH = `${TERMINAL}?tab=bots`;
/** rxn.gg/bridge: Relay's swaps and bridges, where the build offers them. */
export const BRIDGE_PATH = '/bridge';
/**
 * The sections' own pages: each linked by the bar only where the deployment serves it, its switch on — Spot
 * (`RXN_SPOT_PAGE`), the bots' page and its new grid (`RXN_BOTS_PAGE`; without it Bots is the terminal's
 * section, `BOTS_PATH`), Earn and the Rewards page (`RXN_EARN`, `RXN_REWARDS_HUB`, `/rewards` itself is the
 * register of fee refunds), Elysium (`RXN_ELYSIUM_HUB`). The same addresses the pages answer at.
 */
export const SPOT_PATH = '/spot';
export const BOTS_PAGE_PATH = '/bots';
export const NEW_GRID_PATH = `${BOTS_PAGE_PATH}/new/grid`;
/** The new DCA on one screen, beside the new grid. */
export const NEW_DCA_PATH = `${BOTS_PAGE_PATH}/new/dca`;
export const EARN_PATH = '/earn';
export const ELYSIUM_PATH = '/elysium';
export const REWARDS_HUB_PATH = '/rewards/hub';
/** Cashback on trades through RXN (`RXN_CASHBACK`). */
export const CASHBACK_PATH = '/rewards/cashback';
/**
 * The growth pages the Rewards menu links (each page module says the same: `lib/missions/page.ts`, `lib/daily/page.ts`,
 * `lib/score/paths.ts`, `lib/league/page.ts`).
 */
export const MISSIONS_PATH = '/rewards/missions';
export const DAILY_PATH = '/daily';
/** The monthly giveaway on X and the creator programme. */
export const GIVEAWAY_PATH = '/giveaway';
export const CREATORS_PATH = '/creators';
/** The forecasters' league, under Daily Call (`lib/daily/league/page.ts`). */
export const FORECAST_LEAGUE_PATH = `${DAILY_PATH}/league`;
export const SCORE_PATH = '/score';
export const LEAGUE_PATH = '/rewards/league';
/**
 * The terminal's two desks by their address (`components/bar/Bar.tsx`): Perpetuals — the view this device keeps, unless
 * that is the Scalp desk; the Scalp desk — the view for fast trades.
 */
export const PERPS_PATH = `${TERMINAL}?view=perps`;
export const SCALP_PATH = `${TERMINAL}?view=scalp`;
/** The scalper's desk (`RXN_PRO_DESK`). */
export const DESK_PATH = '/desk';
/** The agents' arena, Versus and «Connect your agent»: pages under the agent market. */
export const ARENA_PATH = `${AGENTS_PATH}/arena`;
export const VERSUS_PATH = `${ARENA_PATH}/versus`;
export const AGENT_CONNECT_PATH = `${AGENTS_PATH}/connect`;
/** The partner programme's terms, and the API's reference for builders. */
export const PARTNERS_DOCS = '/docs/partners';
export const API_DOCS = '/docs/developers';
/** The blog: one place under one name, «Blog». */
export const BLOG_PATH = '/news';
/** The lessons by level: the blog's lessons in order, from a first look to bots, in every language. */
export const LEARN_PATH = '/learn';
/** RXN's official accounts — one list (`official.ts`): the channel for news, the chat for questions, X. */
export const X_URL = OFFICIAL.x.url;
export const TELEGRAM_CHANNEL_URL = OFFICIAL.channel.url;
export const TELEGRAM_CHAT_URL = OFFICIAL.chat.url;
