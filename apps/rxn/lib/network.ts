/**
 * Which Hyperliquid RXN talks to — fixed when the site is built: mainnet, unless the build says
 * `NEXT_PUBLIC_RXN_NETWORK=testnet`. Every read and the socket go to that network's API, and the page's policy lets the
 * page reach that one and no other (`csp.ts`).
 *
 * Trading — the wallet, the RXN key, the builder fee, an order — is the deployment's one switch, `RXN_PAUSED`
 * (`switchOf`), read when the site is built (`buildEnv`) and again by the server (`app/api/trading/route.ts`). Mainnet
 * trades only when the deployment says `false`: a build that says nothing, `true` or a typo is
 * rxn.gg's preview and carries no trading code at all (`components/trading/door.tsx`). Testnet trades unless the switch
 * says `true`. `close` keeps only what reduces — a close, «Panic», the Guard, «Turn off».
 */

import { cupModeOf } from './cup/flag.ts';
import { dailyModeOf } from './daily/flag.ts';
import { depositsOf } from './deposits.ts';
import { hlReferralCodeOf } from './hl-referral/flag.ts';
import { leaguesModeOf } from './league/flag.ts';
import { missionsModeOf } from './missions/flag.ts';
import { cashbackModeOf } from './cashback/flag.ts';
import { screenerOn } from './movers/flag.ts';
import { todayOn } from './today/flag.ts';
import { giveawayModeOf } from './giveaway/flag.ts';
import { creatorModeOf } from './creator-program/flag.ts';
import { predictDayOn } from './predictions/day/switch.ts';
import { predictBriefOn } from './predictions/brief/switch.ts';
import { predictAiOn } from './predictions/ai/switch.ts';
import { predictScreenerOn } from './predict-screener/flag.ts';
import { shelf2On } from './predict-browse/shelf.ts';
import { polymarketModeOf, type PolymarketMode } from './predictions/polymarket/switch.ts';
import { shareCeilingOf } from '../engine/sub-builders.ts';

export type Network = 'mainnet' | 'testnet';

/** A build's word for its network: «testnet», or mainnet for anything else — including nothing. */
export function networkOf(value: string | undefined): Network {
  return value === 'testnet' ? 'testnet' : 'mainnet';
}

/**
 * The switch, `RXN_PAUSED`: «open» — trading; «close» — the trading code stays and the server says closed, so the page
 * makes no new key and no new order while a close, «Panic», the Guard and «Turn off» still work; «off» — no trading code.
 * Mainnet opens only on an explicit `false` (or `0`) — a missing variable or a typo keeps the preview, never real money;
 * testnet is off only on `true` (or `1`).
 */
export type TradingSwitch = 'open' | 'close' | 'off';

export function switchOf(network: Network, paused: string | undefined): TradingSwitch {
  const word = paused?.trim().toLowerCase() ?? '';
  if (word === 'close') return 'close';
  if (network === 'mainnet') return word === 'false' || word === '0' ? 'open' : 'off';
  return word === 'true' || word === '1' ? 'off' : 'open';
}

/** Whether a build carries the trading code: the switch open or close. */
export function tradingOf(network: Network, paused: string | undefined): boolean {
  return switchOf(network, paused) !== 'off';
}

/**
 * Agents through RXN's MCP server, their own switch `RXN_AGENTS`: «open» — an agent with the person's own key
 * and the mandate they signed may open positions while trading is open (`app/api/trading/route.ts` says `agents: true`;
 * rxn.gg/docs says agent trading is live). Anything else — nothing, a typo — and an agent opens nothing new; its closes,
 * cancels, stops and Guard still go (the server's own rule, `apps/rxn-mcp/src/trading/standing.ts`).
 */
export function agentsOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'open';
}

/**
 * The Predictions tab, its own flag `RXN_PREDICTIONS`: «off» — the header's «Predictions soon», no code of the
 * tab in the build; «read» — the tab with Hyperliquid's outcome markets (HIP-4), each event's chance, book and chart, no
 * ticket; «trade» — and the ticket, through the same RXN key and engine, but only in a build that trades (`RXN_PAUSED`):
 * without the trading code it reads «read». Anything else — nothing, a typo — is «off», on either network: the tab opens
 * only where a deployment names it (rxn.gg keeps «soon» until the proof and the switch-on).
 */
export type PredictionsMode = 'off' | 'read' | 'trade';

/**
 * Whether the deployment reads AGG's events: its app id is set — the rule of
 * `lib/predictions/agg/settings.ts` (`reads`), said here so a page names AGG's venues without reaching AGG's server
 * code, which only its route may import. A test holds the two equal.
 */
export function aggReadsOf(appId: string | undefined): boolean {
  return (appId?.trim() ?? '').length > 0;
}

/**
 * rxn.gg/bridge — Relay's chains, swaps and bridges on a page of RXN's own — behind its own switch,
 * `RXN_BRIDGE`, off by default: «on», «true» or «1» opens it, and only on a mainnet build that trades (the page signs
 * with the trading wallet, and Relay is mainnet alone). Anything else — unset, a typo — keeps it shut.
 */
export function bridgeOf(network: Network, trading: boolean, value: string | undefined): boolean {
  return network === 'mainnet' && trading && ['on', 'true', '1'].includes(value?.trim().toLowerCase() ?? '');
}

/**
 * rxn.gg/bridge as «Move money», its own flag `RXN_BRIDGE2`: «on» lays the same page out wider — Deposit,
 * Withdraw, Swap and Bridge on top, the amount on the left, the route with its fees and the wallet's transfers on the
 * right. The same routes, checks, fees and signatures: only the layout changes. Only where the page is (`bridgeOf`);
 * anything else — unset, a typo — and the page is as it was.
 */
export function bridge2Of(bridge: boolean, value: string | undefined): boolean {
  return bridge && value?.trim().toLowerCase() === 'on';
}

/**
 * Web Push from RXN's server, its own flag `RXN_PUSH`: «on» — a browser that allows notifications subscribes,
 * `/api/push` keeps its subscription, and a schedule pushes the Guard fired, liquidation risk, the price alerts and the
 * Monitor's rules with the tab closed (`lib/push/`). It also needs the operator's VAPID pair and the project's Redis
 * (`lib/push/server.ts` `pushStore`): without either it stays off, whatever this says. Anything else — unset, a typo —
 * and the open tab says every notification itself, as it always has. It reads only public data and signs nothing, so a
 * build that does not trade may have it too; off wherever a deployment does not name it: rxn.gg keeps it off until it
 * is switched on.
 */
export function pushOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

export function predictionsOf(value: string | undefined, trading: boolean): PredictionsMode {
  const word = value?.trim().toLowerCase() ?? '';
  if (word === 'trade') return trading ? 'trade' : 'read';
  return word === 'read' ? 'read' : 'off';
}

/**
 * Bots on outcome markets, their own flag `RXN_PREDICTIONS_BOTS`: «on» — the Predictions tab has one more board, Ladder
 * bot: the engine's ladder (`engine/bots/ladder.ts`) on one of Hyperliquid's short price questions, in Demo only — paper
 * orders on the live book, kept in this browser; no wallet, no key, nothing signed and nothing sent. A board of the tab,
 * so only where the build has the tab (`RXN_PREDICTIONS` «read» or «trade»); it needs no trading code. Anything else —
 * nothing, a typo — and the tab has no such board and none of its code. Off wherever a deployment does not name it:
 * rxn.gg keeps it off until it is switched on. A bot on real money is not behind this flag: on Hyperliquid's own markets
 * its live run stands on the same board behind the server's switch `RXN_PREDICT_BOTS_HL` (`lib/predictions/bots/switch.ts`), read per request, in a build that trades on the tab.
 */
export function predictionsBotsOf(value: string | undefined, predictions: PredictionsMode): boolean {
  return predictions !== 'off' && value?.trim().toLowerCase() === 'on';
}

/**
 * The fee meter on rxn.gg/portfolio — the last 30 days' volume, fees, funding and net, and the week's trades a
 * day, maker and taker, the Guard's fires — behind its own flag, `RXN_FEE_METER`: «on» shows it; anything else — unset,
 * a typo — and the page is as it was. It only reads public data, so a build that does not trade may show it too.
 */
export function feeMeterOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The account's mode said plainly, its own flag `RXN_ACCOUNT_MODE`: «on» — rxn.gg/portfolio says which of
 * Hyperliquid's modes the account is in (standard, unified, portfolio margin), what it means for its margin in one
 * sentence and what another mode would change, and the ticket's foot names it; anything else — unset, a typo — and both
 * are as they were. It reads only public data and changes nothing, so a build that does not trade may show it on
 * /portfolio too; the ticket's line comes with the ticket. Off wherever a deployment does not name it: rxn.gg keeps it off
 * until it is switched on.
 */
export function accountModeOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The risk of the whole account, its own flag `RXN_RISK`: «on» — rxn.gg/portfolio has its Risk card (one number
 * and a chip, exposure by class, each position's distance to liquidation, funding a day, the stress test of a class or
 * of every price) and the terminal's account says its state beside the value; anything else — unset, a typo — and both
 * are as they were. It reads only public data and changes nothing, so a build that does not trade may show it on
 * /portfolio too. Off wherever a deployment does not name it: rxn.gg keeps it off until the flag is set there.
 */
export function riskOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The trader journal and the week's mirror, their own flag `RXN_JOURNAL`: «on» — rxn.gg/portfolio has the
 * week's mirror (with the trend and against it, plans kept and broken, entries after the Guard: counts and what they
 * made) and the Journal's «Trades», each of the person's own trades with the market at its entry — the trend on every
 * frame, the price, the hour's funding, the hour's headlines — and a line of their own, kept on the device; and
 * `/api/journal/news` answers. Anything else — unset, a typo — and the page is as it was, the address the site's 404. It
 * reads only public data and places nothing, so a build that does not trade may show it too. Off wherever a deployment
 * does not name it: rxn.gg keeps it off until it is switched on.
 */
export function journalOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * Where the trader journal's money goes, its own flag `RXN_JOURNAL_INSIGHT`: «on» — rxn.gg/journal, where
 * its page is on, also says where the money goes: filters over the whole page and the trades as a spreadsheet; what costs the most
 * — once there are trades enough, and how many more until then — and what breaking one's own plan and rules cost; each
 * trade cut by market, side, hour, weekday, how long and how large; each week against the one before, and its days.
 * Anything else — unset, a typo — and the journal's page is as it was. It reads only what the page already read and
 * places nothing. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function journalInsightOf(value: string | undefined, page: boolean): boolean {
  return page && value?.trim().toLowerCase() === 'on';
}

/**
 * The trader journal's own page, its own flag `RXN_JOURNAL_PAGE`: «on» — rxn.gg/journal stands in the bar
 * beside Markets and in a phone's Me under the account: every trade whole, live and Demo apart, the figures of a period,
 * each local day, and a trade's card on the terminal's own chart stopped at the trade — its fills, its stop and
 * take-profit with the moments they stood, its way in profit and in loss, its money to the cent, its plan against the
 * facts, the person's reasons and notes kept on every device after one signature, and the second bars the terminal heard
 * while a short trade was open; and `/api/journal/key`, `/api/journal/trades`, `/api/journal/note` and the daily keeping
 * answer. Anything else — unset, a typo — and the address is the site's 404, the bar as it was. It places nothing, so a
 * build that does not trade may show it too. Off wherever a deployment does not name it: rxn.gg keeps it off until it is
 * switched on.
 */
export function journalPageOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * Where the trader journal keeps, on RXN's side, what a person chose to keep on every device, its own flag
 * `RXN_JOURNAL_STORE`: «on» — the project's Redis; «memory» — a process's own memory, for a stand on a person's machine
 * only, never on production. Anything else — unset, a typo — and the journal keeps nothing on RXN's side: the page asks for
 * no signature and says the notes live on this device, `/api/journal/*` answer 503, the keeping does not run. Off wherever a
 * deployment does not name it: the journal's page may be on without it.
 */
export function journalStoreSwitchOf(value: string | undefined, vercelEnv: string | undefined): boolean {
  const v = value?.trim().toLowerCase();
  return v === 'on' || (v === 'memory' && vercelEnv?.trim() !== 'production');
}

/**
 * The live grid, its own flag `RXN_GRID`: «on» — the ticket's «Algo» offers the grid on Hyperliquid, in a build
 * that trades; anything else — nothing, a typo — and the live ticket has no grid (practice has one either way). Off
 * wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function gridOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * The live grid leads its range, its own flag `RXN_GRID_FOLLOW`: «on» — a live grid started in
 * this build moves its range around the price when the price leaves it, inside the same orders and loss limit
 * (`engine/grid-range.ts`); anything else — and the live grid stops a step past either end, as before. Only with the
 * live grid itself (`RXN_GRID`); practice's grid leads its range either way. Off wherever a deployment does not name it:
 * rxn.gg turns it on once its testnet run is clean.
 */
export function gridFollowOf(value: string | undefined, grid: boolean): boolean {
  return grid && value?.trim().toLowerCase() === 'on';
}

/**
 * The trading ladder on Scalp, its own flag `RXN_LADDER`: «on» — the Scalp view's chart has the core's price
 * ladder (DOM) beside the candles: a click on a row's buy or sell side drafts a limit there of the ticket's size, through
 * the chart's own trading layer — Review unless one-click, the paper account in Practice. Anything else — nothing, a typo
 * — and Scalp stays as it is. It needs no trading code of its own (Practice trades on paper in any build), so it is not
 * tied to `RXN_PAUSED`; off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function ladderOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * Levels on the terminal's chart, their own flag `RXN_LEVELS`: «on» — the chart's settings have «Levels», and
 * with it on the candles carry the places the price stopped more than once with their touches, the day's high and low,
 * the line of a trend through three turns at its price now, and the market's big order in the book with its dollars,
 * distance and life; a card beside the candles names them. Off by default on each device until the person turns it on.
 * Anything else — unset, a typo — and the chart is as it was. It reads only public data and places nothing, so a build
 * that does not trade may show it too. Off wherever a deployment does not name it: rxn.gg keeps it off until it is
 * switched on.
 */
export function chartLevelsOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The levels of the screener's «Near a level» kept on RXN's server, their own flag `RXN_LEVELS_SERVER`: «on»
 * — a job of the server reads every busy market's hours once an hour and keeps their levels, and the screener takes
 * them all in one answer (`lib/movers/levels-collect.ts`, `/api/movers/levels`), reading itself only the markets the
 * server does not hold. Only with levels on the chart (`RXN_LEVELS`): without them there is no such pick. Anything else
 * — unset, a typo — and the pick reads each market as it did. Off wherever a deployment does not name it.
 */
export function levelsServerOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The trading ladder (DOM) of the Scalp desk, its own flag `RXN_DOM`: «on» — the desk's book block is a ladder
 * of prices to trade from (`components/scalp/Dom.tsx`, rules in `engine/dom.ts`): a click on a side of a row rests a
 * post-only limit there, Shift and a click goes at the market, the person's own order is dragged to move it and right-
 * clicked to cancel it; their orders, the entry, the liquidation, the exits and what closing at each row makes stand on
 * the rows; the price, the fees and the risk of the order under the pointer are said as the ticket says them; and the
 * pinned markets (`RXN_MULTI`) are ladders of their own, each trading its market. The core's ladder beside the candles
 * (`RXN_LADDER`) gives way to it. Anything else — nothing, a typo — and the desk is as it was. Practice trades it on
 * paper with no trading code, so it is not tied to `RXN_PAUSED`; off wherever a deployment does not name it: rxn.gg keeps
 * it off until it is switched on.
 */
export function domOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The professional desk, its own flag `RXN_PRO_DESK`: «on» — rxn.gg/desk serves the scalper's workspace:
 * windows split, docked, tabbed and floating, linked by colour, pages of layouts, any window moved to another monitor
 * (`/desk/popout`), one socket to Hyperliquid for them all. Anything else — nothing, a typo — and /desk is the site's 404.
 * It reads the market and trades through the terminal's own ticket, so it is not tied to `RXN_PAUSED`; off wherever a
 * deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function proDeskOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * Several markets on Scalp, its own flag `RXN_MULTI`: «on» — the Scalp view's book block holds the markets the
 * person pins, two to four, each with its own book and tape side by side (`components/scalp/MultiDesk.tsx`); a click on
 * one makes it the desk's market — the chart, its ladder, the ticket and the keys follow it, and an order goes the way it
 * goes now. Anything else — nothing, a typo — and Scalp stays as it is. It places nothing of its own and reads only public
 * books and trades, so it is not tied to `RXN_PAUSED`; off wherever a deployment does not name it: rxn.gg keeps it off
 * until it is switched on.
 */
export function multiOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * One feed for every dex, its own flag `RXN_ONE_FEED`: «on» — the market's socket asks Hyperliquid's streams of
 * every dex at once (`lib/market/one-feed.ts`): every mark and mid each second from one subscription in place of one a
 * dex every twelve seconds, every market's day from one message a minute in place of a read of each dex's list, and the
 * connected account's margin and positions on every dex from one stream. Only on a network whose dexes the page reads
 * whole (mainnet); a stream that fails leaves the page on the old path, which stays in the build. Anything else —
 * nothing, a typo — and the page reads as it did. It reads public data and the person's own account, and places nothing,
 * so it is not tied to `RXN_PAUSED`; off wherever a deployment does not name it: rxn.gg keeps it off until it is
 * switched on.
 */
export function oneFeedOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * RXN's own TWAP and trailing stop, their own flag `RXN_OWN_ALGOS`: «on» — the ticket's TWAP and Trailing offer «RXN ·
 * Exchange». With RXN, this tab cuts the TWAP into ordinary orders and keeps the trailing stop as an ordinary stop it
 * moves (`lib/algos/`, the engine's `slices.ts` and `trail.ts`): each order carries RXN's builder at the rate of an order
 * by hand and passes every check an order passes; it runs while the tab is open. Demo's TWAP offers the same choice on
 * paper. Only in a build that trades. Anything else — nothing, a typo — and the ticket's TWAP and trailing stop are
 * Hyperliquid's own, as they were. Off wherever a deployment does not name it.
 */
export function ownAlgosOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * The notifications screen, its own flag `RXN_NOTIFY`: «on» — the bell and the gear open one screen where a
 * person links Telegram once and chooses, kind by kind, what reaches them in the terminal, by push and in Telegram (the
 * terminal's notes filtered by it, push's watch told the kinds, the Telegram bot given them with a settings key). The
 * Telegram part needs the Monitor live (`lib/monitor/live.ts`) and the bot reads the same word; push needs
 * its own flag and keys. Anything else — nothing, a typo — and the bell, the gear and every notification stay as they
 * are. It reads and delivers only, places nothing, so it is not tied to `RXN_PAUSED`; off wherever a deployment does not
 * name it: rxn.gg keeps it off until it is switched on.
 */
export function notifyOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The stream overlay, its own flag `RXN_STREAM`: «on» — the terminal's «Stream» makes a link of the connected
 * account's own for OBS, rxn.gg/stream/<id>: its open positions in percent, the ladder and its latest trades, read by
 * RXN's server from Hyperliquid's public data, the sizes, the dollars and the wallet hidden by one switch (`lib/stream/`). Anything else —
 * nothing, a typo — and the terminal has no «Stream», `/api/stream` and every overlay are the site's 404. It reads public
 * data only and places nothing, so it is not tied to `RXN_PAUSED`; off wherever a deployment does not name it: rxn.gg
 * keeps it off until it is switched on.
 */
export function streamOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * Sub-builders, their own flag `RXN_SUB_BUILDERS`: «on» — the page's signer may write on a new order the
 * addresses Hyperliquid itself pays a part of RXN's builder fee to (the author a copy follows, an agent's creator, the
 * trader's partner — `lib/trading/sub-builders.ts`, the engine's `sub-builders.ts`). Only in a build that trades: it
 * changes what the trading key signs. The switch alone shares nothing — who takes a share and how much is said elsewhere,
 * and no size of a share is in the code. Anything else — nothing, a typo — and every order is signed as it always was,
 * byte for byte. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function subBuildersOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * The ceiling on the sub-builders of one order, `RXN_SUB_BUILDER_CEILING`: the most their shares take together, in whole
 * basis points of RXN's builder fee, 1 to 9 999 — never the whole fee, so RXN keeps a part of every one (the engine's
 * `shareCeilingOf`). It has no default: unset, a typo, 0 or 10 000 — and no order names a sub-builder, whatever the
 * switch says; and only where `RXN_SUB_BUILDERS` is on does the build carry it at all. Written out as the basis points.
 */
export function subBuilderCeilingOf(value: string | undefined, subBuilders: boolean): string {
  const units = subBuilders ? shareCeilingOf(value) : null;
  return units === null ? '' : String(units / 10);
}

/**
 * RXN Assistant, its own flag `RXN_AI`: «on», «true» or «1» draws its button and frames its panel; anything
 * else — unset, a typo — and the build has no Assistant. Off wherever a deployment does not name it: rxn.gg's Production
 * keeps it off until it is switched on. The server reads the same name again at run time (`lib/ai/config.ts`).
 */
export function aiOf(value: string | undefined): boolean {
  return ['on', 'true', '1'].includes(value?.trim().toLowerCase() ?? '');
}

/**
 * RXN's public REST, its own flag `RXN_API`: «on» — rxn.gg/v1 answers its ten reads: the markets, the
 * screener, one market, its book, trades, candles, funding and basis (spot against perp), the size for a risk and the
 * events calendar — read only and free within its limits, with its OpenAPI at `/v1/openapi.json` (`lib/v1`). Anything
 * else — nothing, a typo — and every address under `/v1` is a 404. It only reads public data, so a build that does not
 * trade may serve it too; off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function apiOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * RXN's hosted MCP server, its own flag `RXN_MCP_HOSTED`: «on» — rxn.gg/mcp answers MCP over Streamable HTTP
 * with no key and no sign-in: the twelve read tools and `preview_order`, whose answer carries a link that fills rxn.gg's
 * ticket for the person to sign with their own wallet (`lib/mcp`). Nothing on it signs, sends or keeps an account.
 * Anything else — nothing, a typo — and `/mcp` is a 404. It only reads public data, so a build that does not trade may
 * serve it too; off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function mcpHostedOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The agents' arena, its own flag `RXN_ARENA`: «on» — rxn.gg/agents/arena, the season's Live and Practice
 * tables and the feed, and a line to it on rxn.gg/agents; anything else — unset, a typo — and /agents is as it was and
 * the arena's address is any agent's. It reads public data only (on the server, `lib/agents/arena-read.ts`), so a build
 * that does not trade may show it too. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function arenaOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * Bots' public pages and copies, their own flag `RXN_ARENA_BOTS`: «on» — rxn.gg/bots/<id>, a bot's record from its own
 * fills with «Start a copy» (in Demo, or with real money where the build's grid trades), and the shelf of top bots on
 * rxn.gg/bots; anything else — unset, a typo — and those addresses answer 404 and the bots page is as it was. It reads
 * public data only, so a build that does not trade may show it too: a copy then runs in Demo alone. Off wherever a
 * deployment does not name it.
 */
export function arenaBotsOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * Hyperliquid's own rules on a market, their own flag `RXN_VENUE_RULES`: «on» — a market that is a hyperp is
 * marked so on its page, with what that means in one sentence; a HIP-3 venue's page says on how many of its markets
 * cross margin is open; the ready mark for the ticket (`components/venue/VenueMarks.tsx`) draws; and every order the
 * terminal and its bots send is held to the rules before it is signed (`engine/venue-order.ts`, through the trade tools
 * and the bots' engine): on a dex that has taken this account off its list or set it to reduce-only, an order that only
 * opens is refused with the rule's sentence, and a close, a reduce or a turnover goes reduce-only — never refused. It
 * changes only what Hyperliquid itself would refuse, so it is not tied to `RXN_PAUSED`. Anything else — unset, a typo —
 * and every page and every order is as it was. Off wherever a deployment does not name it: rxn.gg keeps it off until it
 * is switched on.
 */
export function venueRulesOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * Versus, its own flag `RXN_VERSUS`: «on» — rxn.gg/agents/arena/versus, a weekly arena of people against RXN's
 * agents in Demo on one paper mandate, with its tab on the arena, its card and `/api/versus`; anything else — unset, a
 * typo — and the arena is as it was, and every Versus address is the site's 404. Only with the arena itself
 * (`RXN_ARENA`). Paper only: it places nothing on Hyperliquid and reads public data, so a build that does not trade may
 * have it too. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function versusOf(value: string | undefined, arena: boolean): boolean {
  return arena && value?.trim().toLowerCase() === 'on';
}

/**
 * The market wire, its own flag `RXN_WIRE`: «on» — a line beside the chart with what is new on the market (its
 * earnings, a US release, a listing, unusual funding, a big move, an SEC filing, an article of rxn.gg/news), its full feed
 * a tap away, and `/api/wire`, which reads it; the same read under `/v1` while `RXN_API` serves it. Anything else — nothing,
 * a typo — and there is no line, `/api/wire` is a 404 and `/v1` has no such route. It reads public data and RXN's own
 * pages only and places nothing, so a build that does not trade may have it too; off wherever a deployment does not name
 * it: rxn.gg keeps it off until it is switched on.
 */
export function wireOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The creators' pages, their own flag `RXN_CREATORS`: «on» — rxn.gg/agents/creator/<address> shows a creator's
 * agents, the versions of their code they declared, their runs and what they earned from the partners' own statements,
 * and a creator may sign the code of their agent: a public repository and the commit, which RXN's server checks once at
 * the source. Anything else — nothing, a typo — and the address is a 404 and nothing of it is taken. It reads public
 * data only and places nothing, so a build that does not trade may show it too; off wherever a deployment does not name
 * it: rxn.gg keeps it off until it is switched on.
 */
export function creatorsOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The trader score, its own flag `RXN_TRADER_SCORE`: «on» — rxn.gg/score takes any Hyperliquid address and
 * shows how often its stop stood from the opening, its deepest drawdown and its liquidations, its month and the receipt of
 * each closed trade, with their cards and `/api/score`. Anything else — nothing, a typo — and every one of them is a 404.
 * It reads public data only, signs and places nothing, so a build that does not trade may show it too; off wherever a
 * deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function traderScoreOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The honest feed, its own flag `RXN_HONEST_FEED`: «on» — rxn.gg/score/feed lists the closed trades of people
 * who signed to show them, each leading to its receipt on the trader score, and they may take it back at any time. It
 * stands on the trader score's receipts: off while `RXN_TRADER_SCORE` is off, whatever it says itself.
 */
export function honestFeedOf(value: string | undefined, traderScore: boolean): boolean {
  return traderScore && value?.trim().toLowerCase() === 'on';
}

/**
 * The simple ticket, its own flag `RXN_SIMPLE`: «on» — the ticket opens on one amount and two buttons, its
 * professional fields one tap away, live and in practice alike; anything else and the ticket is as it was. Off wherever a
 * deployment does not name it: rxn.gg's Production keeps it off until it is switched on.
 */
export function simpleOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The smart order, its own flag `RXN_SMART`: «on» — the ticket's Market tab offers Passive · Balanced · Urgent
 * with the full price of each, and a chase's first order keeps off a middle that lags the book; in a build that trades.
 * Anything else — nothing, a typo — and the ticket and the chase are as they were. Off wherever a deployment does not
 * name it: rxn.gg keeps it off until it is switched on.
 */
export function smartOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * Speed on the Scalp desk, its own flag `RXN_SPEED`: «on» — the terminal's keys get two more, a buy
 * at the best bid and a sell at the best ask, each a post-only limit of the ticket's size, sent only with one-click
 * (`lib/trading/hotkeys.ts`, `lib/trading/best-keys.ts`); and the Scalp desk says how long an order takes from the press
 * that started it to Hyperliquid's answer, the last and the median (`lib/speed/meter.ts`). Only in a build that trades:
 * without the trading code there is no key and nothing to measure. Anything else — nothing, a typo — and the keys and the
 * desk are as they were.
 * Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function speedOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * The autopilot on the person's computer, its own flag `RXN_PILOT`: «on» — rxn.gg/autopilot launches the
 * person's DCA and Trend on their account in five steps and runs them in the desktop app on their computer, each order
 * checked by the engine's signer against the mandate they signed; «Stop all» there. Only in a build that trades. Anything
 * else — nothing, a typo — and the page is a 404, with no code of the autopilot in the build. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on (after the testnet
 * run).
 */
export function pilotOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * Priority on the Scalp desk, its own flag `RXN_PRIORITY`: «on» — the desk has a switch that sends the person's
 * immediate orders with Hyperliquid's order priority (`grouping: {"p": N}`, 1 to 8 bps, `engine/priority.ts`): the fee,
 * in dollars and in HYPE, and the time it buys stand beside the switch before anything is sent, and without HYPE in the
 * staking balance that is not delegated the switch is off and says why. Only in a build that trades: without the trading
 * code there is no order to send. Anything else — nothing, a typo — and the desk and every order are as they were. Off
 * wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function priorityOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * The bots with the terminal closed, its own flag `RXN_BOTS_AWAY`: «on» — in the RXN desktop app
 * with the tray, the page that drives the person's bots tells the app how many it drives, so closing the first desk leaves
 * them running off the screen with RXN in the tray (`lib/pilot/desktop-wire.ts`); «Stop all» — on rxn.gg/autopilot, in the
 * corner chip and from the tray — stops the grids and the chases, another tab's too, and the TWAPs RXN started on this
 * device, and says what it could not stop; the copies of «Follow» run from every trading page, not only rxn.gg/autopilot; and one line on a bot's page
 * says where it runs. Only where the autopilot (`RXN_PILOT`) is on: its executor is the one that tells the app. Anything
 * else — nothing, a typo — and the page is as it was before: the wire to the app is not in the bundle
 * (`lib/pilot/desk-state.ts`), the app closes with its window, «Stop all» is the autopilot's own, and the copies run from
 * rxn.gg/autopilot. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function botsAwayOf(value: string | undefined, pilot: boolean): boolean {
  return pilot && value?.trim().toLowerCase() === 'on';
}

/**
 * «Follow», its own flag `RXN_FOLLOW`: «on» — a «Follow» button on an agent's page and in the arena's table, the
 * window of the follower's mandate with a month of fees before the signature, a leader's «Copyable» on the portfolio, and the
 * copy run by the autopilot in the RXN desktop app under the same signer (`lib/pilot/follow-store.ts`) — where the
 * autopilot's own switch (`RXN_PILOT`) is on too. Only in a build that trades: a copy is real orders on the person's own
 * account. Anything else — nothing, a typo — and no page shows it, nothing of it is read or taken. Off wherever a
 * deployment does not name it: rxn.gg keeps it off until the flag is set there. RXN's rate on a copy and the author's
 * share are set by configuration, read apart (`lib/follow/config.ts`).
 */
export function followOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * Shadow, its own flag `RXN_SHADOW`: «on» — rxn.gg/autopilot starts a bot in shadow: the same five steps, the
 * same mandate and checks of the engine's signer, a paper executor on live prices beside the person's account — nothing
 * sent to Hyperliquid, nothing signed — and after its days, «Go live» with the same mandate for the person to sign. Only
 * in a build that trades (the wallet's account is the one it stands beside). It neither turns on nor goes around
 * `RXN_PILOT`: without it «Go live» says the autopilot is not open in this build. Anything else — nothing, a typo — and
 * there is no shadow. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function shadowOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * One sentence → a bot, its own flag `RXN_SENTENCE`: «on» — rxn.gg/autopilot opens on one field, «Say what your
 * bot should do»: a model sorts the person's words into one of the engine's templates (DCA, Trend, Grid), the engine
 * checks every number against the mandate and says what it refuses, a test on the last 30 days shows how it would have
 * gone, and «Start in Demo» starts it on paper; with the autopilot (`RXN_PILOT`) the same card leads into its five steps
 * and the person's signature. `/api/bots/draft` answers only then, and needs the operator's `ANTHROPIC_API_KEY`. Anything
 * else — nothing, a typo — and the page is as it was and the route is a 404. Demo trades on paper in any build, so it is
 * not tied to `RXN_PAUSED`; off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function sentenceOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The best venue for a market, its own flag `RXN_BEST_VENUE`: «on» — on the ticket's Market tab, for a market
 * that trades on several venues, one line says where entering this size at the market costs the least, from one price,
 * with the comparison one tap away: the entry on each venue, its funding this hour and its depth. It only compares —
 * another venue is the person's press, a change of market. In a build that trades; anything else — nothing, a typo — and the ticket is as it was. Off
 * wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function bestVenueOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * The account's day limit, its own flag `RXN_DAY_LIMIT`: «on» — the ticket says the day's limit and what is
 * left of it, its Settings set it (a loss, a volume and a leverage for the whole account, on this device), and every
 * order that opens — by hand, an algorithm, the grid — asks it first; reached, nothing new opens until midnight while
 * a close, a cancel and «Panic» go. In a build that trades; anything else — nothing, a typo — and the ticket is as it
 * was, with no limit asked. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function dayLimitOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * The newcomer's path in Demo, its own flag `RXN_PATH`: «on» — in Demo, five short steps from two buttons to a
 * plan a bot can keep: the first trade, a stop with the Guard, the way out, a plan of three lines with the trend's lights,
 * and the plan handed to a bot in Demo; each step shows the terminal's own part it is about. A compact card above the
 * ticket on a desk, a sheet in the book's room on a phone; skipped, folded or closed for good with one tap; never for a
 * device that has had a wallet connected. Demo is paper — no wallet, no order on Hyperliquid — so it is not tied to
 * `RXN_PAUSED`. Anything else — nothing, a typo — and no page shows it, its words and its code are not in the build, and
 * nothing is kept. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function pathOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * RXN's fee on an outcome market of Hyperliquid, its own flag `RXN_OUTCOME_BUY_FEE`: «on» — 0.05 % on a buy and
 * on a sale that may take liquidity, post-only 0 (`engine/outcome-fee.ts`); Hyperliquid pays a builder on outcome buys
 * too, and 0.05 % is the ceiling every person already approved, so nobody signs anything new. Anything else — nothing, a
 * typo — and every outcome order is charged as before, byte for byte: a buy carries the builder at 0, a sale 0.02 %. The
 * live ticket, «Mine», practice and the docs read the same word, so each says the figure an order is charged. Off
 * wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function outcomeBuyFeeOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The landing's main buttons and the hero's word, the server's own flag `RXN_HERO_MARKETS`, read when the page
 * is built: «on» — each button opens the market the H1's word names (NVDA, Gold, Tesla, Oil, the S&P 500: HIP-3
 * markets). Anything else — nothing, a typo — and both buttons open the terminal's first market, BTC, as before. A
 * standard account's first trade on a HIP-3 market takes one balance or a move of its USDC to that market's dex, and
 * neither has run on mainnet yet: rxn.gg keeps it off until both have.
 */
export function heroMarketsOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * «Plan first», its own flag `RXN_PLAN`. In the ticket: the trend's three lights beside Long and
 * Short, the plan in three lines a tap away with its four yellow checks, and the person's own rules before the button.
 * «My rules» — one screen, opened from rxn.gg/portfolio, the ticket and a
 * phone's Me, keeps the person's own rules for this wallet on this device: the week's budget, the risk of one trade,
 * the account's day limit (the same one as `RXN_DAY_LIMIT`, never a second), «plan only» (off unless the person turns it
 * on), «warn against the trend» (on) and a pause after the Guard. Every rule's arithmetic is the engine's
 * (`engine/plan.ts`); a stricter rule holds at once, a looser one from the next local Monday. In a build that trades;
 * anything else — nothing, a typo — and no page shows it, its words and its code are not in the build, and nothing is
 * kept. Off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function planOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * The safety catch, its own flag `RXN_SAFETY`, inside «My rules» (`RXN_PLAN`): «on» — the screen adds the
 * most trades a day, a pause after a run of losses and «Strict», and every order of RXN that adds risk — the ticket, the
 * book, the chart, the keys, the desk — hears them at once on this device, with one trade's risk and two warnings (a
 * bigger order after a loss, more of a losing position): said beside the button, or, with «Strict» on, the order does not
 * go. A close, a reduce and a stop always go. Every count is the engine's (`engine/safety.ts`). Only where «My rules» is
 * on; anything else — nothing, a typo — and no page shows it and no order asks it. Off wherever a deployment does not
 * name it: rxn.gg keeps it off until it is switched on.
 */
export function safetyOf(value: string | undefined, plan: boolean): boolean {
  return plan && value?.trim().toLowerCase() === 'on';
}

/**
 * Spot in the ticket, its own flag `RXN_SPOT_TRADE`: «on» — for a market whose spot pair the terminal shows
 * beside it, the ticket has «Perp · Spot»: buy and sell that pair on Hyperliquid's spot with the same RXN key,
 * at the market or at a limit, in coins or in dollars, the whole price before the button — Hyperliquid's spot fee, RXN's
 * fee (on a sale only: builder codes do not apply to a spot buy) and the slippage (`engine/spot-order.ts`). Only in a
 * build that trades. Anything else — nothing, a typo — and the ticket is as it was, with no spot order in it. Off
 * wherever a deployment does not name it: rxn.gg keeps it off until the proof on testnet and the switch-on.
 */
export function spotTradeOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * The new ticket, its own flag `RXN_TICKET2`: «on» — the terminal's ticket is one form in place of the simple
 * and the professional ones: Long or Short, Market, Limit or More (Scale, TWAP, Chase), the amount in dollars, coins or a
 * share of the balance with 5 · 10 · 25 · 50 · 100 %, and switches that start off — take profit, stop loss, the stop to
 * breakeven, a trailing stop, DCA orders, reduce-only; one line of margin, liquidation and fee before the button, the rest
 * behind Details. Only in a build that trades. Anything else — nothing, a typo — and the ticket is as it was. Off
 * wherever a deployment does not name it.
 */
export function ticket2Of(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * Sign in with a Seeker or any Solana wallet, its own flag `RXN_SEEKER_CONNECT`: «on» — the
 * wallets' window offers «Seeker wallet» (on a Seeker) or «Solana wallet» first: the person's Solana wallet signs one fixed
 * text and the account's Hyperliquid key is made from that signature on the device (`engine/solana-account.ts`); Seeker
 * Connect reaches the phone's wallet through Solana Mobile's relay, the only place this adds to the page's policy
 * (`csp.ts`). Only in a build that trades: it signs the account's master actions. Anything else — nothing, a typo — and
 * the build carries none of it: no package, no word, no relay (`tests/seeker.test.mjs`). Off wherever a deployment does
 * not name it: on only after its own security review and a run on a real Seeker.
 */
export function seekerConnectOf(value: string | undefined, trading: boolean): boolean {
  return trading && value?.trim().toLowerCase() === 'on';
}

/**
 * A Privy app id as its dashboard writes it — a `c` and 24 small letters and digits — or null for anything else. It is the
 * app's public name, not a secret: the page hands it to Privy with every ask.
 */
export function privyAppIdOf(value: string | undefined): string | null {
  const id = value?.trim() ?? '';
  return /^c[a-z0-9]{24}$/.test(id) ? id : null;
}

/**
 * Sign in with an email and pay by card, its own flag `RXN_PRIVY`: «on» — the wallets' window offers «Continue
 * with email» first: a code from the person's inbox opens a wallet of their own (Privy's embedded wallet, a plain EOA
 * whose key the person can export), which signs what any wallet signs here; and the deposit window offers «Card» — USDC
 * bought from a card provider, moved to the Hyperliquid account by one signature and no gas. Only in a build that trades
 * and names the app (`NEXT_PUBLIC_PRIVY_APP_ID`): it signs the account's master actions. Anything else — nothing, a
 * typo, no app id — and the build carries none of it: no package, no word, no site in the page's policy
 * (`lib/wallet/privy/privy.test.mjs`). Off wherever a deployment does not name it.
 */
export function privyOf(value: string | undefined, trading: boolean, appId: string | undefined): boolean {
  return trading && value?.trim().toLowerCase() === 'on' && privyAppIdOf(appId) !== null;
}

/**
 * A prediction bought from the person's own wallet (`RXN_AGG_SELF_CUSTODY`, read on the server by
 * `lib/predictions/agg-custody.ts`): AGG checks the buyer's country by who sends it the fill, so the person's browser
 * sends it, not this site's server — and the page's policy names AGG's API. Only in a build that trades and has the
 * switch on; any other build names no site of AGG's to connect to.
 */
export function aggSelfOf(value: string | undefined, trading: boolean): boolean {
  return trading && ['1', 'true', 'yes', 'on'].includes(value?.trim().toLowerCase() ?? '');
}

/**
 * Seeker Connect over Solana Mobile's relay, its own switch `RXN_SEEKER_RELAY` inside the Seeker's sign-in: «on» — on
 * Android the page also registers Seeker Connect and the policy names the relay. Without it the phone's wallets are
 * reached by Mobile Wallet Adapter alone (`lib/wallet/solana/mwa.ts`), on the phone itself, with no relay and no terms
 * of another service. Off until the operator accepts Solana Mobile's relay terms and a run on a real Seeker proves it.
 */
export function seekerRelayOf(value: string | undefined, seekerConnect: boolean): boolean {
  return seekerConnect && value?.trim().toLowerCase() === 'on';
}

/** The words that turn a section's switch on, as its page reads them. */
const SECTION_ON: ReadonlySet<string> = new Set(['1', 'true', 'yes', 'on']);

/**
 * The site's sections, each its own flag, off wherever a deployment does not name it: on —
 * `RXN_NAV_GROUPS` draws the bar by sections that open downward, with Deposit and the wallet's menu at its end;
 * `RXN_SPOT_PAGE`, `RXN_BOTS_PAGE`, `RXN_EARN` and `RXN_REWARDS_HUB` and `RXN_ELYSIUM_HUB`
 * say the deployment serves that page, and only then does the bar link it: a page is never linked where it is
 * the 404. Each page reads its own switch on the server, with these same words — `1`, `true`, `yes` or `on`, in any case
 * (`lib/spot/switch.ts`, `lib/bots/switch.ts`, `lib/earn/switch.ts`, `lib/elysium/switch.ts`) — so the bar and the page
 * never disagree. Anything else — nothing, `off`, a typo — and the bar is as it was.
 */
export function sectionOf(value: string | undefined): boolean {
  return SECTION_ON.has((value ?? '').trim().toLowerCase());
}

/**
 * Whether the bar links the Spot page: its switch says on, and the build carries spot's trading code
 * (`RXN_SPOT_TRADE`, `spotTradeOf`) — the page stands only beside it and otherwise sends its address to the terminal.
 */
export function spotPageOf(value: string | undefined, spotTrade: boolean): boolean {
  return spotTrade && sectionOf(value);
}

/**
 * The spot market's own page, its own switch `RXN_SPOT_PRO`: on — `1`, `true`, `yes` or `on`, in any case —
 * rxn.gg/spot is a spot market as an exchange draws one: the pairs with search and favourites, the pair's day over a chart
 * of its own candles, a book of fifteen levels a side with its step, the trades, a ticket with the whole price before
 * the button, and the account's spot balances, orders, history and transfers under the chart; on a phone, the chart, two
 * buttons and tabs. Read by the server on every request, as the page's own switch is (`lib/spot/switch.ts`), and only
 * where that page stands (`spotPage`): anything else — nothing, `off`, a typo — and the page is as it was.
 */
export function spotProOf(value: string | undefined, spotPage: boolean): boolean {
  return spotPage && sectionOf(value);
}

/**
 * The widgets for partners' sites, their own flag `RXN_EMBED`: «on» — rxn.gg/embed answers its widgets (a
 * «Trade on RXN» button, a market's card, a class's mini screener, HIP-3's events, the weekend index, the arena's row)
 * and their picture badge, each framed by any site under a policy of its own — read only, no script, every action a new
 * tab on rxn.gg — and the partner's cabinet builds their code. Anything else — nothing, a typo — and every address under
 * `/embed` is a 404 that no site may frame, as every other page. It reads public data only, so a build that does not
 * trade may serve it too; off wherever a deployment does not name it: rxn.gg keeps it off until it is switched on.
 */
export function embedOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The partner's desk on rxn.gg/referrals, the server's own flag `RXN_PARTNER_DESK`, read where the page and its
 * `/api/partners` answer: «on» — a partner who signs in sees three figures and their link first (people, the last 30
 * days' volume and their part of the fee), each worked out daily from Hyperliquid's builder file; the steps of the people
 * who came by the link, the volume and fee of a day, 7 and 30 days, the payouts, a card to share and a request for a
 * community page of their own one tap away. Anything else — nothing, a typo — and the cabinet is as it was. It reads and
 * signs words only, places nothing, so it is not tied to `RXN_PAUSED`; off wherever a deployment does not name it.
 */
export function partnerDeskOf(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'on';
}

/**
 * The points season, its own word `RXN_SEASON_START`: the day Season 1 opens, as `2026-12-07` (UTC). The
 * owner names it, and until a deployment says it the season is «soon» everywhere on rxn.gg: no dates, no week's number,
 * no standings, no tables (`lib/points/view.ts` `SEASON_OPEN`). With the day, the season runs its weeks from it and the
 * pages, the bar, the docs and the previews say so as they did. Nothing, or blanks — «soon». Anything else that is not a
 * real day refuses the build (`buildEnv`): a typo must not read as «soon» to the one who meant to open it.
 */
export function seasonOf(value: string | undefined): string | null {
  const day = value?.trim() ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const at = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day ? day : null;
}

/**
 * What `next.config.ts` writes into the build — always all of them, so the door's conditions are constants. A mainnet
 * build that trades without a builder address is refused: RXN would trade without its fee, and nobody would see it. The
 * ways to deposit (`RXN_DEPOSITS`) are written out as the build offers them — on mainnet only those named.
 */
export function buildEnv(env: Readonly<Record<string, string | undefined>>): Readonly<{
  NEXT_PUBLIC_RXN_NETWORK: Network;
  NEXT_PUBLIC_RXN_TRADING: 'on' | 'off';
  NEXT_PUBLIC_RXN_DEPOSITS: string;
  NEXT_PUBLIC_RXN_EMBED: 'on' | 'off';
  NEXT_PUBLIC_RXN_PREDICTIONS: PredictionsMode;
  NEXT_PUBLIC_RXN_PREDICTIONS_BOTS: 'on' | 'off';
  NEXT_PUBLIC_RXN_PREDICT_DAY: 'on' | 'off';
  NEXT_PUBLIC_RXN_PREDICT_BRIEF: 'on' | 'off';
  NEXT_PUBLIC_RXN_PREDICT_AI: 'on' | 'off';
  NEXT_PUBLIC_RXN_PREDICT_SCREENER: 'on' | 'off';
  NEXT_PUBLIC_RXN_PREDICT_SHELF2: 'on' | 'off';
  NEXT_PUBLIC_RXN_PREDICT_POLYMARKET: PolymarketMode;
  NEXT_PUBLIC_RXN_OUTCOME_BUY_FEE: 'on' | 'off';
  NEXT_PUBLIC_RXN_PUSH: 'on' | 'off';
  NEXT_PUBLIC_RXN_GRID: 'on' | 'off';
  NEXT_PUBLIC_RXN_GRID_FOLLOW: 'on' | 'off';
  NEXT_PUBLIC_RXN_PILOT: 'on' | 'off';
  NEXT_PUBLIC_RXN_BOTS_AWAY: 'on' | 'off';
  NEXT_PUBLIC_RXN_FOLLOW: 'on' | 'off';
  NEXT_PUBLIC_RXN_SHADOW: 'on' | 'off';
  NEXT_PUBLIC_RXN_SENTENCE: 'on' | 'off';
  NEXT_PUBLIC_RXN_BRIDGE: 'on' | 'off';
  NEXT_PUBLIC_RXN_BRIDGE2: 'on' | 'off';
  NEXT_PUBLIC_RXN_LADDER: 'on' | 'off';
  NEXT_PUBLIC_RXN_DOM: 'on' | 'off';
  NEXT_PUBLIC_RXN_PRO_DESK: 'on' | 'off';
  NEXT_PUBLIC_RXN_MULTI: 'on' | 'off';
  NEXT_PUBLIC_RXN_ONE_FEED: 'on' | 'off';
  NEXT_PUBLIC_RXN_OWN_ALGOS: 'on' | 'off';
  NEXT_PUBLIC_RXN_NOTIFY: 'on' | 'off';
  NEXT_PUBLIC_RXN_STREAM: 'on' | 'off';
  NEXT_PUBLIC_RXN_SUB_BUILDERS: 'on' | 'off';
  NEXT_PUBLIC_RXN_SUB_BUILDER_CEILING: string;
  NEXT_PUBLIC_RXN_FEE_METER: 'on' | 'off';
  NEXT_PUBLIC_RXN_ACCOUNT_MODE: 'on' | 'off';
  NEXT_PUBLIC_RXN_RISK: 'on' | 'off';
  NEXT_PUBLIC_RXN_JOURNAL: 'on' | 'off';
  NEXT_PUBLIC_RXN_JOURNAL_INSIGHT: 'on' | 'off';
  NEXT_PUBLIC_RXN_JOURNAL_PAGE: 'on' | 'off';
  NEXT_PUBLIC_RXN_JOURNAL_STORE: 'on' | 'off';
  NEXT_PUBLIC_RXN_AI: 'on' | 'off';
  NEXT_PUBLIC_RXN_API: 'on' | 'off';
  NEXT_PUBLIC_RXN_MCP_HOSTED: 'on' | 'off';
  NEXT_PUBLIC_RXN_ARENA: 'on' | 'off';
  NEXT_PUBLIC_RXN_ARENA_BOTS: 'on' | 'off';
  NEXT_PUBLIC_RXN_CREATORS: 'on' | 'off';
  NEXT_PUBLIC_RXN_TRADER_SCORE: 'on' | 'off';
  NEXT_PUBLIC_RXN_HONEST_FEED: 'on' | 'off';
  NEXT_PUBLIC_RXN_VENUE_RULES: 'on' | 'off';
  NEXT_PUBLIC_RXN_VERSUS: 'on' | 'off';
  NEXT_PUBLIC_RXN_WIRE: 'on' | 'off';
  NEXT_PUBLIC_RXN_SIMPLE: 'on' | 'off';
  NEXT_PUBLIC_RXN_SMART: 'on' | 'off';
  NEXT_PUBLIC_RXN_SPEED: 'on' | 'off';
  NEXT_PUBLIC_RXN_BEST_VENUE: 'on' | 'off';
  NEXT_PUBLIC_RXN_DAY_LIMIT: 'on' | 'off';
  NEXT_PUBLIC_RXN_PATH: 'on' | 'off';
  NEXT_PUBLIC_RXN_PLAN: 'on' | 'off';
  NEXT_PUBLIC_RXN_PRIORITY: 'on' | 'off';
  NEXT_PUBLIC_RXN_SAFETY: 'on' | 'off';
  NEXT_PUBLIC_RXN_SEEKER_CONNECT: 'on' | 'off';
  NEXT_PUBLIC_RXN_SEEKER_RELAY: 'on' | 'off';
  NEXT_PUBLIC_RXN_PRIVY: 'on' | 'off';
  NEXT_PUBLIC_RXN_AGG_SELF_CUSTODY: 'on' | 'off';
  NEXT_PUBLIC_RXN_SPOT_TRADE: 'on' | 'off';
  NEXT_PUBLIC_RXN_BOTS_PAGE: 'on' | 'off';
  NEXT_PUBLIC_RXN_EARN: 'on' | 'off';
  NEXT_PUBLIC_RXN_ELYSIUM_HUB: 'on' | 'off';
  NEXT_PUBLIC_RXN_NAV_GROUPS: 'on' | 'off';
  NEXT_PUBLIC_RXN_REWARDS_HUB: 'on' | 'off';
  NEXT_PUBLIC_RXN_SPOT_PAGE: 'on' | 'off';
  NEXT_PUBLIC_RXN_TICKET2: 'on' | 'off';
  NEXT_PUBLIC_RXN_MISSIONS: 'on' | 'off';
  NEXT_PUBLIC_RXN_CASHBACK: 'on' | 'off';
  NEXT_PUBLIC_RXN_SCREENER: 'on' | 'off';
  NEXT_PUBLIC_RXN_SCREENER_AI: 'on' | 'off';
  NEXT_PUBLIC_RXN_TODAY: 'on' | 'off';
  NEXT_PUBLIC_RXN_DAILY_CALL: 'on' | 'off';
  NEXT_PUBLIC_RXN_LEAGUES: 'on' | 'off';
  NEXT_PUBLIC_RXN_LEVELS: 'on' | 'off';
  NEXT_PUBLIC_RXN_LEVELS_SERVER: 'on' | 'off';
  NEXT_PUBLIC_RXN_CUP: 'on' | 'off';
  NEXT_PUBLIC_RXN_GIVEAWAY: 'on' | 'off';
  NEXT_PUBLIC_RXN_CREATOR_PROGRAM: 'on' | 'off';
  /** Hyperliquid's referral code the first entry asks the wallet to set, or nothing: no step. */
  NEXT_PUBLIC_RXN_HL_REFERRAL: string;
  /** The day the points season opens, or nothing while it is «soon». */
  NEXT_PUBLIC_RXN_SEASON_START: string;
}> {
  const network = networkOf(env.NEXT_PUBLIC_RXN_NETWORK);
  const trading = tradingOf(network, env.RXN_PAUSED);
  if (network === 'mainnet' && trading && !/^0x[0-9a-fA-F]{40}$/.test(env.RXN_BUILDER?.trim() ?? '')) {
    throw new Error('RXN_PAUSED opens mainnet trading, but RXN_BUILDER is not an address — set RXN_BUILDER, or RXN_PAUSED=true.');
  }
  const season = seasonOf(env.RXN_SEASON_START);
  if (season === null && (env.RXN_SEASON_START?.trim() ?? '') !== '') {
    throw new Error('RXN_SEASON_START is not a day — write it as 2026-12-07, or leave it out and the season stays «soon».');
  }
  return {
    NEXT_PUBLIC_RXN_NETWORK: network,
    NEXT_PUBLIC_RXN_TRADING: trading ? 'on' : 'off',
    NEXT_PUBLIC_RXN_DEPOSITS: depositsOf(network, trading, env.RXN_DEPOSITS).join(','),
    NEXT_PUBLIC_RXN_EMBED: embedOf(env.RXN_EMBED) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_PREDICTIONS: predictionsOf(env.RXN_PREDICTIONS, trading),
    NEXT_PUBLIC_RXN_PREDICTIONS_BOTS: predictionsBotsOf(env.RXN_PREDICTIONS_BOTS, predictionsOf(env.RXN_PREDICTIONS, trading)) ? 'on' : 'off',
    // The storefront asks for the day's board (RXN_PREDICT_DAY) only where the deployment serves it: the route reads its
    // switch on the server on every request (`lib/predictions/day/switch.ts`) — the same words, so the two agree.
    NEXT_PUBLIC_RXN_PREDICT_DAY: predictionsOf(env.RXN_PREDICTIONS, trading) !== 'off' && predictDayOn(env) ? 'on' : 'off',
    // An event's brief (RXN_PREDICT_BRIEF): read in the browser from Hyperliquid's public data, where the build has the tab.
    NEXT_PUBLIC_RXN_PREDICT_BRIEF: predictionsOf(env.RXN_PREDICTIONS, trading) !== 'off' && predictBriefOn(env) ? 'on' : 'off',
    // Prediction AI Analyst (`RXN_PREDICT_AI`): on-demand event research & screener AI scan where Predictions is on.
    NEXT_PUBLIC_RXN_PREDICT_AI: predictionsOf(env.RXN_PREDICTIONS, trading) !== 'off' && predictAiOn(env) ? 'on' : 'off',
    // The prediction screener (RXN_PREDICT_SCREENER): its page and route read the switch per request
    // (`lib/predict-screener/flag.ts`); a link to the page is drawn only where the build says it stands.
    NEXT_PUBLIC_RXN_PREDICT_SCREENER: predictionsOf(env.RXN_PREDICTIONS, trading) !== 'off' && predictScreenerOn(env) ? 'on' : 'off',
    // The second shelf of Predictions (RXN_PREDICT_SHELF2): AGG's events beside Hyperliquid's. Off, the build carries
    // no read of AGG's list and the section is Hyperliquid's alone; «Mine» keeps what a person holds there either way.
    NEXT_PUBLIC_RXN_PREDICT_SHELF2: predictionsOf(env.RXN_PREDICTIONS, trading) !== 'off' && shelf2On(env) ? 'on' : 'off',
    // Direct Polymarket V2 integration (`RXN_PREDICT_POLYMARKET`: off | read | trade): Gamma/CLOB markets, cross-venue Radar,
    // and direct DepositWallet + Gasless Relayer + Builder Code trading without AGG.
    NEXT_PUBLIC_RXN_PREDICT_POLYMARKET: predictionsOf(env.RXN_PREDICTIONS, trading) !== 'off' ? polymarketModeOf(env.RXN_PREDICT_POLYMARKET, trading) : 'off',
    NEXT_PUBLIC_RXN_OUTCOME_BUY_FEE: outcomeBuyFeeOf(env.RXN_OUTCOME_BUY_FEE) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_PUSH: pushOf(env.RXN_PUSH) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_GRID: gridOf(env.RXN_GRID, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_GRID_FOLLOW: gridFollowOf(env.RXN_GRID_FOLLOW, gridOf(env.RXN_GRID, trading)) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_PILOT: pilotOf(env.RXN_PILOT, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_BOTS_AWAY: botsAwayOf(env.RXN_BOTS_AWAY, pilotOf(env.RXN_PILOT, trading)) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_FOLLOW: followOf(env.RXN_FOLLOW, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SHADOW: shadowOf(env.RXN_SHADOW, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SENTENCE: sentenceOf(env.RXN_SENTENCE) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_BRIDGE: bridgeOf(network, trading, env.RXN_BRIDGE) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_BRIDGE2: bridge2Of(bridgeOf(network, trading, env.RXN_BRIDGE), env.RXN_BRIDGE2) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_LADDER: ladderOf(env.RXN_LADDER) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_DOM: domOf(env.RXN_DOM) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_PRO_DESK: proDeskOf(env.RXN_PRO_DESK) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_MULTI: multiOf(env.RXN_MULTI) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_ONE_FEED: oneFeedOf(env.RXN_ONE_FEED) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_OWN_ALGOS: ownAlgosOf(env.RXN_OWN_ALGOS, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_NOTIFY: notifyOf(env.RXN_NOTIFY) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_STREAM: streamOf(env.RXN_STREAM) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SUB_BUILDERS: subBuildersOf(env.RXN_SUB_BUILDERS, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SUB_BUILDER_CEILING: subBuilderCeilingOf(env.RXN_SUB_BUILDER_CEILING, subBuildersOf(env.RXN_SUB_BUILDERS, trading)),
    NEXT_PUBLIC_RXN_FEE_METER: feeMeterOf(env.RXN_FEE_METER) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_ACCOUNT_MODE: accountModeOf(env.RXN_ACCOUNT_MODE) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_RISK: riskOf(env.RXN_RISK) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_JOURNAL: journalOf(env.RXN_JOURNAL) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_JOURNAL_INSIGHT: journalInsightOf(env.RXN_JOURNAL_INSIGHT, journalPageOf(env.RXN_JOURNAL_PAGE)) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_JOURNAL_PAGE: journalPageOf(env.RXN_JOURNAL_PAGE) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_JOURNAL_STORE: journalStoreSwitchOf(env.RXN_JOURNAL_STORE, env.VERCEL_ENV) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_AI: aiOf(env.RXN_AI) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_API: apiOf(env.RXN_API) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_MCP_HOSTED: mcpHostedOf(env.RXN_MCP_HOSTED) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_ARENA: arenaOf(env.RXN_ARENA) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_ARENA_BOTS: arenaBotsOf(env.RXN_ARENA_BOTS) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_CREATORS: creatorsOf(env.RXN_CREATORS) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_TRADER_SCORE: traderScoreOf(env.RXN_TRADER_SCORE) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_HONEST_FEED: honestFeedOf(env.RXN_HONEST_FEED, traderScoreOf(env.RXN_TRADER_SCORE)) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_VENUE_RULES: venueRulesOf(env.RXN_VENUE_RULES) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_VERSUS: versusOf(env.RXN_VERSUS, arenaOf(env.RXN_ARENA)) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_WIRE: wireOf(env.RXN_WIRE) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SIMPLE: simpleOf(env.RXN_SIMPLE) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SMART: smartOf(env.RXN_SMART, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SPEED: speedOf(env.RXN_SPEED, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_BEST_VENUE: bestVenueOf(env.RXN_BEST_VENUE, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_DAY_LIMIT: dayLimitOf(env.RXN_DAY_LIMIT, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_PATH: pathOf(env.RXN_PATH) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_PLAN: planOf(env.RXN_PLAN, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_PRIORITY: priorityOf(env.RXN_PRIORITY, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SAFETY: safetyOf(env.RXN_SAFETY, planOf(env.RXN_PLAN, trading)) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SEEKER_CONNECT: seekerConnectOf(env.RXN_SEEKER_CONNECT, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SEEKER_RELAY: seekerRelayOf(env.RXN_SEEKER_RELAY, seekerConnectOf(env.RXN_SEEKER_CONNECT, trading)) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_PRIVY: privyOf(env.RXN_PRIVY, trading, env.NEXT_PUBLIC_PRIVY_APP_ID) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_AGG_SELF_CUSTODY: aggSelfOf(env.RXN_AGG_SELF_CUSTODY, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SPOT_TRADE: spotTradeOf(env.RXN_SPOT_TRADE, trading) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_BOTS_PAGE: sectionOf(env.RXN_BOTS_PAGE) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_EARN: sectionOf(env.RXN_EARN) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_ELYSIUM_HUB: sectionOf(env.RXN_ELYSIUM_HUB) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_NAV_GROUPS: sectionOf(env.RXN_NAV_GROUPS) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_REWARDS_HUB: sectionOf(env.RXN_REWARDS_HUB) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_SPOT_PAGE: spotPageOf(env.RXN_SPOT_PAGE, spotTradeOf(env.RXN_SPOT_TRADE, trading)) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_TICKET2: ticket2Of(env.RXN_TICKET2, trading) ? 'on' : 'off',
    // The bar's Rewards menu links Missions (RXN_MISSIONS) and Daily Call (RXN_DAILY_CALL) where the deployment serves them:
    // each page still reads its own switch on the server on every request (`lib/missions/flag.ts`, `lib/daily/flag.ts`) — the
    // same words, so the two agree.
    NEXT_PUBLIC_RXN_MISSIONS: missionsModeOf(env) === 'off' ? 'off' : 'on',
    // …and cashback (RXN_CASHBACK with its first day): its page and its JSON read the switch per request (`lib/cashback/flag.ts`).
    NEXT_PUBLIC_RXN_CASHBACK: cashbackModeOf(env) === 'off' ? 'off' : 'on',
    // …and what to trade now (RXN_SCREENER): its page and the link over the markets' table read it per request (`lib/movers/flag.ts`).
    NEXT_PUBLIC_RXN_SCREENER: screenerOn(env) ? 'on' : 'off',
    // Screener AI Market Analyst (`RXN_SCREENER_AI`, or with `RXN_AI`): dedicated switch so `/screener` AI runs independently of `/trade` Assistant chat.
    NEXT_PUBLIC_RXN_SCREENER_AI: screenerOn(env) && (aiOf(env.RXN_SCREENER_AI) || aiOf(env.RXN_AI)) ? 'on' : 'off',
    // …and the morning read of the market and the day's list (RXN_TODAY): its page reads it per request (`lib/today/flag.ts`);
    // the bar's link and the day list's pills on the terminal, the desk and a phone stand only where the build says it is on.
    NEXT_PUBLIC_RXN_TODAY: todayOn(env) ? 'on' : 'off',
    NEXT_PUBLIC_RXN_DAILY_CALL: dailyModeOf(env) === 'off' ? 'off' : 'on',
    // And the leagues (RXN_LEAGUES), read the same way: the page reads its switch per request (`lib/league/flag.ts`).
    NEXT_PUBLIC_RXN_LEAGUES: leaguesModeOf(env) === 'off' ? 'off' : 'on',
    NEXT_PUBLIC_RXN_LEVELS: chartLevelsOf(env.RXN_LEVELS) ? 'on' : 'off',
    // …and their store on the server for the screener (RXN_LEVELS_SERVER): only with levels on the chart.
    NEXT_PUBLIC_RXN_LEVELS_SERVER: chartLevelsOf(env.RXN_LEVELS) && levelsServerOf(env.RXN_LEVELS_SERVER) ? 'on' : 'off',
    // The bar asks whether a Community Cup is on only where the deployment has it (RXN_CUP): the cup's pages
    // read the switch and the operator's plan on the server on every request (`lib/cup/flag.ts`), and the bar's button shows
    // only while a cup is on.
    NEXT_PUBLIC_RXN_CUP: cupModeOf(env) === 'off' ? 'off' : 'on',
    // …and the monthly giveaway (RXN_GIVEAWAY) and the creator programme (RXN_CREATOR_PROGRAM), `lib/giveaway/flag.ts`, `lib/creator-program/flag.ts`.
    NEXT_PUBLIC_RXN_GIVEAWAY: giveawayModeOf(env) === 'off' ? 'off' : 'on',
    NEXT_PUBLIC_RXN_CREATOR_PROGRAM: creatorModeOf(env) === 'off' ? 'off' : 'on',
    // The first entry's referral step (`RXN_HL_REFERRAL`) lives in the trading code: a build without it carries no code.
    NEXT_PUBLIC_RXN_HL_REFERRAL: trading ? (hlReferralCodeOf(env) ?? '') : '',
    NEXT_PUBLIC_RXN_SEASON_START: season ?? '',
  };
}

export type NetworkConfig = Readonly<{
  network: Network;
  /** The API's origin and its socket's, as the page's policy names them. */
  api: string;
  socket: string;
  info: string;
  exchange: string;
  ws: string;
  /** What Hyperliquid's own signatures call the network (`hyperliquidChain`, and the L1 source «a» / «b»). */
  chain: 'Mainnet' | 'Testnet';
  /** Hyperliquid's own app on that network: an account's page, the faucet. */
  app: string;
  /**
   * Whether the page reads every HIP-3 dex the venue lists. Mainnet lists ten or so; testnet lists hundreds of test
   * dexes (277 on 31.10), whose reads alone would spend Hyperliquid's whole minute of weight — so a testnet build reads
   * Hyperliquid's own perps, and a HIP-3 market only when a link names it.
   */
  allDexes: boolean;
}>;

export function networkConfig(network: Network): NetworkConfig {
  const host = network === 'testnet' ? 'api.hyperliquid-testnet.xyz' : 'api.hyperliquid.xyz';
  return {
    network,
    api: `https://${host}`,
    socket: `wss://${host}`,
    info: `https://${host}/info`,
    exchange: `https://${host}/exchange`,
    ws: `wss://${host}/ws`,
    chain: network === 'testnet' ? 'Testnet' : 'Mainnet',
    app: network === 'testnet' ? 'https://app.hyperliquid-testnet.xyz' : 'https://app.hyperliquid.xyz',
    allDexes: network === 'mainnet',
  };
}

export const NETWORK: Network = networkOf(process.env.NEXT_PUBLIC_RXN_NETWORK);
/** Whether this build carries the trading code, as `next.config.ts` wrote it out (`buildEnv`): «on» or «off». */
export const TRADING: boolean = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';
export const HL: NetworkConfig & Readonly<{ trading: boolean }> = { ...networkConfig(NETWORK), trading: TRADING };
/**
 * The Predictions tab as `next.config.ts` wrote it out (`buildEnv`): «off», «read» or «trade». Read here for words and
 * reads only — the tab's own code is reached through conditions written out in place (`components/predictions/door.tsx`).
 */
/** Web Push from RXN's server as `next.config.ts` wrote it out; the VAPID pair and the store decide the rest. */
export const PUSH: boolean = process.env.NEXT_PUBLIC_RXN_PUSH === 'on';
/** RXN's fee on an outcome buy and sale at 0.05 %, as the build writes it (`outcomeBuyFeeOf`). */
export const OUTCOME_BUY_FEE: boolean = process.env.NEXT_PUBLIC_RXN_OUTCOME_BUY_FEE === 'on';
/** The live grid as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const GRID: boolean = process.env.NEXT_PUBLIC_RXN_GRID === 'on';
/** The live grid leads its range as `next.config.ts` wrote it out: on only with the live grid and its own name. */
export const GRID_FOLLOW: boolean = process.env.NEXT_PUBLIC_RXN_GRID_FOLLOW === 'on';
/** The autopilot as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const PILOT: boolean = process.env.NEXT_PUBLIC_RXN_PILOT === 'on';
/** The bots with the terminal closed as `next.config.ts` wrote it out (`botsAwayOf`): on only beside the autopilot. */
export const BOTS_AWAY: boolean = process.env.NEXT_PUBLIC_RXN_BOTS_AWAY === 'on';
/** «Follow», as the build wrote it (`followOf`). */
export const FOLLOW: boolean = process.env.NEXT_PUBLIC_RXN_FOLLOW === 'on';
/** Shadow: a bot on live prices with a paper executor — as `next.config.ts` wrote it into the build. */
export const SHADOW: boolean = process.env.NEXT_PUBLIC_RXN_SHADOW === 'on';
/** One sentence → a bot as `next.config.ts` wrote it out: on only where a deployment names it. */
export const SENTENCE: boolean = process.env.NEXT_PUBLIC_RXN_SENTENCE === 'on';
/** Whether this build opens the ticket simple, as `next.config.ts` wrote it out (`buildEnv`). */
export const SIMPLE: boolean = process.env.NEXT_PUBLIC_RXN_SIMPLE === 'on';
/** The smart order as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const SMART_ORDER: boolean = process.env.NEXT_PUBLIC_RXN_SMART === 'on';
/** Speed on the Scalp desk as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const SPEED: boolean = process.env.NEXT_PUBLIC_RXN_SPEED === 'on';
/** The best venue for a market as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const BEST_VENUE: boolean = process.env.NEXT_PUBLIC_RXN_BEST_VENUE === 'on';
/** The account's day limit as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const DAY_LIMIT: boolean = process.env.NEXT_PUBLIC_RXN_DAY_LIMIT === 'on';
/** The newcomer's path in Demo as `next.config.ts` wrote it out: on only where a deployment names it. */
export const NEWCOMER_PATH: boolean = process.env.NEXT_PUBLIC_RXN_PATH === 'on';
/** «My rules» as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const PLAN: boolean = process.env.NEXT_PUBLIC_RXN_PLAN === 'on';
/** Priority on the Scalp desk as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const PRIORITY: boolean = process.env.NEXT_PUBLIC_RXN_PRIORITY === 'on';
/** The safety catch as `next.config.ts` wrote it out: on only where «My rules» is on and the build names it. */
export const SAFETY: boolean = process.env.NEXT_PUBLIC_RXN_SAFETY === 'on';
/** Sign in with a Seeker or any Solana wallet as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const SEEKER_CONNECT: boolean = process.env.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on';
/** Sign in with an email and pay by card as `next.config.ts` wrote it out: on only in a build that trades, names it and names the app. */
export const PRIVY: boolean = process.env.NEXT_PUBLIC_RXN_PRIVY === 'on';
/** Spot in the ticket as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const SPOT_TRADE: boolean = process.env.NEXT_PUBLIC_RXN_SPOT_TRADE === 'on';
/** The new ticket as `next.config.ts` wrote it out: on only in a build that trades and names it. */
export const TICKET2: boolean = process.env.NEXT_PUBLIC_RXN_TICKET2 === 'on';
/** Whether this build offers rxn.gg/bridge, as `next.config.ts` wrote it out (`buildEnv`). */
export const BRIDGE: boolean = process.env.NEXT_PUBLIC_RXN_BRIDGE === 'on';
/** rxn.gg/bridge laid out as «Move money», as `next.config.ts` wrote it out (`buildEnv`). */
export const BRIDGE2: boolean = process.env.NEXT_PUBLIC_RXN_BRIDGE2 === 'on';
/** The trading ladder on Scalp as `next.config.ts` wrote it out: on only where a deployment names it. */
export const LADDER: boolean = process.env.NEXT_PUBLIC_RXN_LADDER === 'on';
/** The trading ladder (DOM) of the Scalp desk as `next.config.ts` wrote it out: on only where a deployment names it. */
export const DOM: boolean = process.env.NEXT_PUBLIC_RXN_DOM === 'on';
/** The professional desk at rxn.gg/desk as `next.config.ts` wrote it out: on only where a deployment names it. */
export const PRO_DESK: boolean = process.env.NEXT_PUBLIC_RXN_PRO_DESK === 'on';
/** Several markets on Scalp as `next.config.ts` wrote it out: on only where a deployment names it. */
export const MULTI: boolean = process.env.NEXT_PUBLIC_RXN_MULTI === 'on';
/** One feed for every dex as `next.config.ts` wrote it out: on only where a deployment names it. */
export const ONE_FEED: boolean = process.env.NEXT_PUBLIC_RXN_ONE_FEED === 'on';
/** RXN's own TWAP and trailing stop: the build's own reading of `RXN_OWN_ALGOS`. */
export const OWN_ALGOS: boolean = process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on';
/** The notifications screen: the build's own reading of `RXN_NOTIFY`. */
export const NOTIFY: boolean = process.env.NEXT_PUBLIC_RXN_NOTIFY === 'on';
/** The stream overlay as `next.config.ts` wrote it out: on only where a deployment names it. */
export const STREAM: boolean = process.env.NEXT_PUBLIC_RXN_STREAM === 'on';
/** Sub-builders on the page's orders as `next.config.ts` wrote it out: on only where a deployment names it. */
export const SUB_BUILDERS: boolean = process.env.NEXT_PUBLIC_RXN_SUB_BUILDERS === 'on';
/** The ceiling on an order's sub-builders, in units of 0.001 % of the builder fee, as `next.config.ts` wrote it out; null — none: no order names one. */
export const SUB_BUILDER_CEILING: number | null = SUB_BUILDERS ? shareCeilingOf(process.env.NEXT_PUBLIC_RXN_SUB_BUILDER_CEILING) : null;
/** The fee meter on rxn.gg/portfolio, as `next.config.ts` wrote it out (`buildEnv`). */
export const FEE_METER: boolean = process.env.NEXT_PUBLIC_RXN_FEE_METER === 'on';
/** The account's mode said plainly, as `next.config.ts` wrote it out (`buildEnv`). */
export const ACCOUNT_MODE: boolean = process.env.NEXT_PUBLIC_RXN_ACCOUNT_MODE === 'on';
/** The risk of the whole account, as `next.config.ts` wrote it out (`buildEnv`). */
export const RISK: boolean = process.env.NEXT_PUBLIC_RXN_RISK === 'on';
/** The trader journal and the week's mirror, as `next.config.ts` wrote it out (`buildEnv`). */
export const JOURNAL: boolean = process.env.NEXT_PUBLIC_RXN_JOURNAL === 'on';
/** Where the trader journal's money goes, as `next.config.ts` wrote it out (`buildEnv`). */
export const JOURNAL_INSIGHT: boolean = process.env.NEXT_PUBLIC_RXN_JOURNAL_INSIGHT === 'on';
/** The trader journal's own page, as `next.config.ts` wrote it out (`buildEnv`). */
export const JOURNAL_PAGE: boolean = process.env.NEXT_PUBLIC_RXN_JOURNAL_PAGE === 'on';
/** Whether the trader journal keeps anything on RXN's side, as `next.config.ts` wrote it out (`buildEnv`). */
export const JOURNAL_STORE: boolean = process.env.NEXT_PUBLIC_RXN_JOURNAL_STORE === 'on';
/** Whether this build offers RXN Assistant, as `next.config.ts` wrote it out (`buildEnv`). */
export const AI: boolean = process.env.NEXT_PUBLIC_RXN_AI === 'on';
/** Whether this build answers RXN's public REST at /v1, as `next.config.ts` wrote it out (`buildEnv`). */
export const PUBLIC_API: boolean = process.env.NEXT_PUBLIC_RXN_API === 'on';
/** Whether this build answers RXN's hosted MCP server at /mcp, as `next.config.ts` wrote it out (`buildEnv`). */
export const MCP_HOSTED: boolean = process.env.NEXT_PUBLIC_RXN_MCP_HOSTED === 'on';

/** Whether this build answers the partners' widgets at /embed, as `next.config.ts` wrote it out (`buildEnv`). */
export const EMBED: boolean = process.env.NEXT_PUBLIC_RXN_EMBED === 'on';
/** Whether this build has the agents' arena, as `next.config.ts` wrote it out (`buildEnv`). */
export const AGENT_ARENA: boolean = process.env.NEXT_PUBLIC_RXN_ARENA === 'on';
/** Whether this build has bots' public pages and copies, as `next.config.ts` wrote it out (`buildEnv`). */
export const ARENA_BOTS: boolean = process.env.NEXT_PUBLIC_RXN_ARENA_BOTS === 'on';
/** Hyperliquid's own rules on a market — the hyperp mark, a venue's margin verdict — as `next.config.ts` wrote it out (`buildEnv`). */
export const VENUE_RULES: boolean = process.env.NEXT_PUBLIC_RXN_VENUE_RULES === 'on';
/** Whether this build has Versus, people against RXN's agents each week in Demo, as `next.config.ts` wrote it out (`buildEnv`). */
export const VERSUS_ON: boolean = process.env.NEXT_PUBLIC_RXN_VERSUS === 'on';
/** The market wire, as the build wrote it. */
export const MARKET_WIRE: boolean = process.env.NEXT_PUBLIC_RXN_WIRE === 'on';
/** Whether this build has the creators' pages and the open-code mark, as `next.config.ts` wrote it out (`buildEnv`). */
export const CREATORS: boolean = process.env.NEXT_PUBLIC_RXN_CREATORS === 'on';
/** The trader score at rxn.gg/score, as `next.config.ts` wrote it out (`buildEnv`). */
export const TRADER_SCORE: boolean = process.env.NEXT_PUBLIC_RXN_TRADER_SCORE === 'on';
export const HONEST_FEED: boolean = process.env.NEXT_PUBLIC_RXN_HONEST_FEED === 'on';
/** Bots on outcome markets — the ladder in Demo — as `next.config.ts` wrote it out: on only where the build has the tab and names it. */
export const PREDICTIONS_BOTS: boolean = process.env.NEXT_PUBLIC_RXN_PREDICTIONS_BOTS === 'on';
/** The day's board on the Predictions storefront, as `next.config.ts` wrote it out: only where the build has the tab and names it. */
export const PREDICT_DAY: boolean = process.env.NEXT_PUBLIC_RXN_PREDICT_DAY === 'on';
/** An event's brief on its page, as `next.config.ts` wrote it out: only where the build has the tab and names it. */
export const PREDICT_BRIEF: boolean = process.env.NEXT_PUBLIC_RXN_PREDICT_BRIEF === 'on';
/** Prediction AI Analyst (event research & screener scan), as `next.config.ts` wrote it out (`RXN_PREDICT_AI`). */
export const PREDICT_AI: boolean = process.env.NEXT_PUBLIC_RXN_PREDICT_AI === 'on';
/** The prediction screener's page, as `next.config.ts` wrote it out: only where the build has the tab and names it. */
export const PREDICT_SCREENER: boolean = process.env.NEXT_PUBLIC_RXN_PREDICT_SCREENER === 'on';
/** The second shelf of Predictions, as `next.config.ts` wrote it out: AGG's events listed beside Hyperliquid's only where it is on. */
export const SHELF2: boolean = process.env.NEXT_PUBLIC_RXN_PREDICT_SHELF2 === 'on';
/** Direct Polymarket V2 mode (`RXN_PREDICT_POLYMARKET`): off | read | trade. */
export const PREDICT_POLYMARKET: PolymarketMode =
  process.env.NEXT_PUBLIC_RXN_PREDICT_POLYMARKET === 'trade'
    ? 'trade'
    : process.env.NEXT_PUBLIC_RXN_PREDICT_POLYMARKET === 'read'
      ? 'read'
      : 'off';
/** The bar by sections, as `next.config.ts` wrote it out (`sectionOf`). */
export const NAV_GROUPS: boolean = process.env.NEXT_PUBLIC_RXN_NAV_GROUPS === 'on';
/** The sections' own pages, as `next.config.ts` wrote them out (`sectionOf`, `spotPageOf`): the bar links each only where it is served. */
export const SPOT_PAGE: boolean = process.env.NEXT_PUBLIC_RXN_SPOT_PAGE === 'on';
export const BOTS_PAGE: boolean = process.env.NEXT_PUBLIC_RXN_BOTS_PAGE === 'on';
export const EARN: boolean = process.env.NEXT_PUBLIC_RXN_EARN === 'on';
export const ELYSIUM_HUB: boolean = process.env.NEXT_PUBLIC_RXN_ELYSIUM_HUB === 'on';
export const REWARDS_HUB: boolean = process.env.NEXT_PUBLIC_RXN_REWARDS_HUB === 'on';
/** Cashback on trades through RXN as `next.config.ts` wrote it out: the bar's Rewards links it where it is on. */
export const CASHBACK: boolean = process.env.NEXT_PUBLIC_RXN_CASHBACK === 'on';
/** What to trade now, rxn.gg/screener, as `next.config.ts` wrote it out: the page itself reads its switch per request. */
export const SCREENER: boolean = process.env.NEXT_PUBLIC_RXN_SCREENER === 'on';
/** Screener AI Market Analyst (brief + coin breakdown), gated by `RXN_SCREENER_AI` or `RXN_AI`. */
export const SCREENER_AI: boolean = process.env.NEXT_PUBLIC_RXN_SCREENER_AI === 'on' || AI;
/** Today, rxn.gg/today, as `next.config.ts` wrote it out: the page itself reads its switch per request. */
export const TODAY: boolean = process.env.NEXT_PUBLIC_RXN_TODAY === 'on';
/** Whether the bar links Missions and Daily Call, as `next.config.ts` wrote it out (`buildEnv`). */
export const MISSIONS: boolean = process.env.NEXT_PUBLIC_RXN_MISSIONS === 'on';
export const DAILY_CALL: boolean = process.env.NEXT_PUBLIC_RXN_DAILY_CALL === 'on';
/** Whether the bar links the leagues, as `next.config.ts` wrote it out (`buildEnv`). */
export const LEAGUES_ON: boolean = process.env.NEXT_PUBLIC_RXN_LEAGUES === 'on';
/** Whether the terminal's chart offers its levels, as `next.config.ts` wrote it out (`buildEnv`). */
export const CHART_LEVELS: boolean = process.env.NEXT_PUBLIC_RXN_LEVELS === 'on';
/** Whether the screener's Near a level takes its levels from RXN's server first, as `next.config.ts` wrote it out (`buildEnv`). */
export const LEVELS_SERVER: boolean = process.env.NEXT_PUBLIC_RXN_LEVELS_SERVER === 'on';
/** Whether the bar asks if a Community Cup is on, as `next.config.ts` wrote it out (`buildEnv`). */
export const CUP_BAR: boolean = process.env.NEXT_PUBLIC_RXN_CUP === 'on';
/** Whether the bar links the monthly giveaway and the creator programme, as `next.config.ts` wrote it out. */
export const GIVEAWAY: boolean = process.env.NEXT_PUBLIC_RXN_GIVEAWAY === 'on';
export const CREATOR_PROGRAM: boolean = process.env.NEXT_PUBLIC_RXN_CREATOR_PROGRAM === 'on';
/** Hyperliquid's referral code the first entry asks with, as `next.config.ts` wrote it out; null — no step. */
export const HL_REFERRAL_CODE: string | null = process.env.NEXT_PUBLIC_RXN_HL_REFERRAL?.trim() || null;
/** The day the points season opens, as `next.config.ts` wrote it out (`buildEnv`); null — «soon». */
export const SEASON_START: string | null = seasonOf(process.env.NEXT_PUBLIC_RXN_SEASON_START);
export const PREDICTIONS: PredictionsMode = process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade' ? 'trade' : process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'read' ? 'read' : 'off';
