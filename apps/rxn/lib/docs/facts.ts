/**
 * The figures and switches the chapters of rxn.gg/docs say, in the page's language. Every figure is the code's
 * (`lib/docs.ts`, `lib/landing.ts`, the partners' and agents' rules) or the deployment's own setting read at build time
 * — the bridge's rates, which features are switched on — so a chapter never says what the site it is built into does
 * not do. Server only: it reads the deployment's environment.
 */

import { LIVE_LOCALES, LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { formatOf } from '../../i18n/format.ts';
import { PORTFOLIO_LIQUIDATION_RATIO } from '../../engine/account-mode.ts';
import { PRIORITY_MAX_BPS, PRIORITY_MIN_HYPE, PRIORITY_MS_PER_BP, PRIORITY_STEPS_BPS } from '../../engine/priority.ts';
import { AGENT_PAGE_MAX_LEVERAGE } from '../../engine/agent-mandate.ts';
import { BALANCE_LINES, LADDER_RUNGS } from '../../engine/alerts-builder.ts';
import { ARENA } from '../../engine/arena.ts';
import { SHELF } from '../../engine/bot-record.ts';
import { ARENA_BOTS } from '../network.ts';
import { CLOSE_AGAIN as FOLLOW_CLOSE_AGAIN, FOLLOW as FOLLOW_RULES } from '../../engine/follow.ts';
import { GRID_RANGE } from '../../engine/grid-range.ts';
import { NEAR_LEVEL_PCT } from '../../engine/near-level.ts';
import { BOT_RULES } from '../../engine/mandate.ts';
import { DEMO_LEAGUE } from '../../engine/demo-league.ts';
import { VERSUS, VERSUS_CEILING_USD, VERSUS_LOSS_USD } from '../../engine/versus.ts';
import { PRIZE as VERSUS_PRIZE } from '../../engine/versus-prize.ts';
import { WIRE } from '../calendar/wire.ts';
import { LIMITS as VERSUS_LIMITS, TOP_ROWS as VERSUS_TOP_ROWS } from '../versus/limits.ts';
import { parsePrizes } from '../versus/prize.ts';
import { earnOn, rewardsHubOn } from '../earn/switch.ts';
import { prizeOf } from '../daily/league/flag.ts';
import { REDUCE_ONLY } from '../../engine/reduce-only.ts';
import { SENTENCE as SENTENCE_RULES } from '../../engine/sentence.ts';
import { SHADOW as SHADOW_RULES } from '../../engine/shadow.ts';
import { AGENT } from '../agents/rules.ts';
import { CANONICAL_EXIT_DAYS, ELYSIUM_EXIT_WARN_PCT, ELYSIUM_MAX_LOSS_PCT, elysiumOn } from '../bridge/elysium.ts';
import { SOURCE } from '../agents/source.ts';
import { EARLIER_RULES } from '../agents/demo-agents.ts';
import { AGG_AGENT_VALIDITY_MS, KEYED_VENUES, provenSelfVenues, SELF_CUSTODY_PROVEN, selfCustodyOn, selfCustodyVenues } from '../predictions/agg-custody.ts';
import { WITHDRAW_LEAST_USD } from '../predictions/agg-withdraw.ts';
import { predictions2On } from '../predictions/flag.ts';
import { AGG_LEAST_ORDER } from '../../engine/cash-out.ts';
import { OUTCOME_LEAST_ORDER } from '../../engine/outcome-position.ts';
import { outcomeFeeSchedule, tenthsRate } from '../../engine/outcome-fee.ts';
import { venueName } from '../predictions/agg-event.ts';
import { predictEmbedOn } from '../predict-embed/switch.ts';
import { botsPageOn } from '../bots/switch.ts';
import { predictDocValues } from '../legal/predict-words.ts';
import { predictDayOn } from '../predictions/day/switch.ts';
import { predictBriefOn } from '../predictions/brief/switch.ts';
import { predictScreenerOn } from '../predict-screener/flag.ts';
import { shelf2On } from '../predict-browse/shelf.ts';
import { predictEventOn } from '../predictions/event/switch.ts';
import { predictBotsHlOn } from '../predictions/bots/switch.ts';
import { AGENTS, AGG, ALERTS, BRIDGE_MIN_USDC, BUILDER_ADDRESS, BUILDER_CEILING_BPS, BUILDER_MINIMUM_USDC, DAY_LIMIT_FACTS, EVENT_LEVERAGE, HOLD_FACTS, PLAN_FACTS, GUARD_FACTS, HL_WITHDRAW_FEE_USDC, HYPERLIQUID_BASE, KEY_DAYS, LEVERAGE, POINTS_12, pointsFrom12, PRACTICE_BALANCE, SEASON_FACTS, SMART, TICKET, VENUE, TWAP, UNIFIED_ACTIONS_A_DAY } from '../docs.ts';
import { FEE_TENTHS } from '../landing.ts';
import { ACCOUNT_MODE, AGENT_ARENA, agentsOf, AI, BEST_VENUE, BOTS_AWAY, BRIDGE, CREATORS, DAY_LIMIT, DOM, EMBED, PRO_DESK, ONE_FEED, OWN_ALGOS, PLAN, PRIORITY, PRIVY, SAFETY, SEEKER_CONNECT, SPOT_TRADE, TICKET2, FEE_METER, FOLLOW, GRID, GRID_FOLLOW, JOURNAL, JOURNAL_INSIGHT, JOURNAL_PAGE, JOURNAL_STORE, LADDER, MCP_HOSTED, MULTI, NETWORK, NOTIFY, PILOT, PREDICTIONS, PREDICTIONS_BOTS, PUBLIC_API, RISK, SEASON_START, seasonOf, SENTENCE, SHADOW, SIMPLE, SMART_ORDER, SPEED, STREAM, switchOf, TRADING, TRADER_SCORE, HONEST_FEED, VENUE_RULES, VERSUS_ON, MARKET_WIRE, CHART_LEVELS, NEWCOMER_PATH, OUTCOME_BUY_FEE, outcomeBuyFeeOf, bestVenueOf, partnerDeskOf, botsAwayOf, bridgeOf, dayLimitOf, followOf, gridFollowOf, gridOf, pilotOf, planOf, predictionsBotsOf, predictionsOf, priorityOf, privyOf, safetyOf, seekerConnectOf, shadowOf, smartOf, speedOf, spotProOf, spotTradeOf, ticket2Of, ownAlgosOf } from '../network.ts';
import { dexOpen } from '../dex/flag.ts';
import { REPLAY } from '../replay/flag.ts';
import { builderWatchOn, communityOn, monitorOn } from '../monitor/live.ts';
import { PARTNER, PARTNER2, partners2On, termMonthsOf } from '../partners/rules.ts';
import { HL_REFERRAL_TERMS } from '../../engine/hl-referral.ts';
import { hlReferralCodeOf, hlReferralModeOf } from '../hl-referral/flag.ts';
import { cashbackModeOf } from '../cashback/flag.ts';
import { screenerOn } from '../movers/flag.ts';
import { todayOn } from '../today/flag.ts';
import { CASHBACK } from '../../engine/cashback.ts';
import { DRAFT_LIMITS } from '../sentence/serve.ts';
import { GUARD_MINUTES, PUSH_LIMITS } from '../push/limits.ts';
import { pushStore } from '../push/server.ts';
import { elysiumReadsOn } from '../reads/elysium/switch.ts';
import { SPOT_PRO_SWITCH, spotPageOn } from '../spot/switch.ts';
import { botsServerOpen } from '../bots-server/switch.ts';
import { elysiumHubOn } from '../elysium/switch.ts';
import { V1_LIMITS, WEBHOOK_LIMITS } from '../v1/limits.ts';
import { MCP_LIMITS, MCP_PATH } from '../mcp/limits.ts';
import { skillsOn } from '../skills/flag.ts';
import { verdictsOn } from '../verdicts/flag.ts';
import { AUDIT, RECEIPT_KEYS_PATH, VERIFY_LIMITS } from '../reads/receipts.ts';
import { receiptsLive, signerOf } from '../reads/receipt-key.ts';
import type { DocFlag } from './model.ts';
import { EXAMPLE } from './schemes.ts';
import { updatedOf } from './updated.ts';
import { cupModeOf } from '../cup/flag.ts';
import { cupPoolModeOf } from '../cup-pool/flag.ts';
import { pointsCapOf, pointsRulesOf } from '../points/rules-switch.ts';
import { planOf as cupPlanOf } from '../cup/plan.ts';

type Env = Readonly<Record<string, string | undefined>>;

/**
 * The day the points season opens: what the build wrote out (`lib/network.ts` `SEASON_START`), or the
 * deployment's own word where the docs are drawn (`RXN_SEASON_START`). Null — the season is «soon», and no chapter
 * says a date.
 */
const seasonStartOf = (env: Env): string | null => SEASON_START ?? seasonOf(env.RXN_SEASON_START);

/**
 * RXN's rates on a Hyperliquid prediction: what the build wrote out (`lib/network.ts` `OUTCOME_BUY_FEE`), or the
 * deployment's own word where the docs are drawn (`RXN_OUTCOME_BUY_FEE`) — the engine's schedule for it.
 */
export const hip4FeesOf = (env: Env) => outcomeFeeSchedule(OUTCOME_BUY_FEE || outcomeBuyFeeOf(env.RXN_OUTCOME_BUY_FEE));

/** A rate the deployment writes in whole basis points, 0–100 — the bridge's own rule (`lib/bridge/fees.ts` `bpsOf`; a test holds the two). */
export function bpsIn(value: string | undefined): number {
  const text = (value ?? '').trim();
  if (!/^\d{1,3}$/.test(text)) return 0;
  const n = Number(text);
  return n <= 100 ? n : 0;
}

/** RXN's rates on /bridge as the deployment sets them; without the address Relay pays app fees to, every rate is 0. */
export function bridgeRatesOf(env: Env): Readonly<{ swapBps: number; bridgeBps: number }> {
  const recipient = /^0x[0-9a-fA-F]{40}$/.test(env.RXN_BRIDGE_FEE_RECIPIENT?.trim() ?? '');
  return recipient ? { swapBps: bpsIn(env.RXN_BRIDGE_SWAP_BPS), bridgeBps: bpsIn(env.RXN_BRIDGE_BRIDGE_BPS) } : { swapBps: 0, bridgeBps: 0 };
}

/** RXN's rate on an AGG buy, and the cap on an order, as the deployment sets them (`lib/predictions/agg/settings.ts`). */
export function aggOf(env: Env): Readonly<{ feeBips: number; maxUsd: number; trading: boolean }> {
  const fee = Number(env.RXN_AGG_FEE_BIPS?.trim() || NaN);
  const max = Number(env.RXN_AGG_MAX_USD?.trim() || NaN);
  return {
    feeBips: Number.isInteger(fee) && fee >= 0 && fee <= 500 ? fee : AGG.feeBips,
    maxUsd: env.RXN_AGG_MAX_USD?.trim() ? (Number.isFinite(max) && max >= 1 ? Math.min(max, 10_000) : 0) : AGG.maxUsd,
    trading: (env.AGG_APP_ID?.trim() ?? '') !== '' && env.RXN_AGG_TRADING?.trim().toLowerCase() === 'on',
  };
}

/** The AGG venues the deployment names, as its server reads them: none named — AGG's own list, Polymarket in it. */
const aggVenuesOf = (env: Env): readonly string[] => {
  const given = env.RXN_AGG_VENUES?.trim();
  return given ? given.split(',').map((v) => v.trim().toLowerCase()).filter(Boolean) : ['polymarket'];
};

/** AGG paid from the person's own wallet: AGG open, its own switch on, and a venue a wallet can pay listed. */
const aggSelfOf = (env: Env): boolean => aggOf(env).trading && selfCustodyOn(env) && selfCustodyVenues(aggVenuesOf(env)).length > 0;

/**
 * A buy from the person's own wallet that may fill on Hyperliquid: quoted there only once that venue's whole path has
 * been walked (`SELF_CUSTODY_PROVEN`) and the deployment lists it — the server leaves Hyperliquid out unless named. Its
 * first fill asks the wallet for AGG's key on the Hyperliquid account (`AGG_AGENT_VALIDITY_MS`), which the docs say then.
 */
const aggHlKeyOf = (env: Env): boolean => aggSelfOf(env) && provenSelfVenues(aggVenuesOf(env)).includes('hyperliquid');

/**
 * The AGG account's money on the page: its own switch `RXN_AGG_MONEY`, read by the words the server reads it
 * by (`1`, `true`, `yes`, `on`, any case), and AGG's sign-in — the app id and a session secret of at least 32 characters.
 */
const AGG_MONEY_WORDS = new Set(['1', 'true', 'yes', 'on']);
const aggMoneyOf = (env: Env): boolean =>
  AGG_MONEY_WORDS.has((env.RXN_AGG_MONEY ?? '').trim().toLowerCase()) && (env.AGG_APP_ID?.trim() ?? '') !== '' && (env.AGG_SESSION_SECRET?.trim() ?? '').length >= 32;

/**
 * «Mine» and «Cash out» and the person's own Polymarket wallet with «Withdraw» stand in the clean
 * Predictions tab (`RXN_PREDICTIONS2`), which the server tells the page by the status route. A sale is trading
 * code: only in a build whose tab trades (`components/predictions/mine/sale-door.ts`); the wallet's card only in a build
 * that trades, and only where a buy is paid from the person's own wallet (`components/predictions/Mine.tsx`).
 */
const predictionsMoneyOf = (env: Env, predictions: typeof PREDICTIONS, aggSelf: boolean): Readonly<{ cashOut: boolean; polyWithdraw: boolean; aggWithdraw: boolean }> => {
  const tab2 = predictions !== 'off' && predictions2On(env);
  const polyWithdraw = TRADING && tab2 && aggSelf;
  return { cashOut: predictions === 'trade' && tab2, polyWithdraw, aggWithdraw: polyWithdraw || aggMoneyOf(env) };
};

/** Which features stand on this deployment. */
export function flagsOf(env: Env): Readonly<Record<DocFlag, boolean>> {
  const trading = TRADING && switchOf(NETWORK, env.RXN_PAUSED) === 'open';
  const redis = Boolean((env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL) && (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN));
  return {
    trading,
    bridge: BRIDGE,
    // Elysium in the bridge: the server's own flag as the bridge itself reads it (`lib/bridge/elysium.ts`), and only beside the bridge.
    bridgeElysium: BRIDGE && elysiumOn(env),
    // The terminal's «Withdraw» stands beside «Deposit» wherever the bridge does.
    withdraw: BRIDGE,
    grid: GRID,
    // The live grid that leads its range, as the build writes it (`lib/network.ts` `gridFollowOf`).
    gridFollow: GRID_FOLLOW,
    // The autopilot on the person's computer: its own flag, on only in a build that trades.
    pilot: PILOT,
    // The bots with the terminal closed: on only beside the autopilot, as the build writes it (`botsAwayOf`).
    botsAway: BOTS_AWAY,
    // RXN's bots on RXN's server: `RXN_BOTS_SERVER=on` with its secret and store, read on each request — and only
    // while the deployment trades, as the server itself reads it (`lib/bots-server/pass.ts` `botsOn`).
    botsServer: trading && botsServerOpen(env),
    // «Follow»: its own flag, on only in a build that trades; a copy runs where the autopilot does.
    follow: FOLLOW,
    // Shadow: a bot on live prices with a paper executor — its own flag, on only in a build that trades.
    shadow: SHADOW,
    // One sentence → a bot: its own flag; Demo is paper, so a build that does not trade may have it.
    sentence: SENTENCE,
    predictions: PREDICTIONS === 'trade',
    // The ladder bot's board in Demo, as the build writes it (`lib/network.ts` `predictionsBotsOf`).
    predictionsBots: PREDICTIONS_BOTS,
    // …and its live run on Hyperliquid: the server's switch, on the board, in a build that trades on the tab (`lib/predictions/bots/switch.ts`).
    predictBotsHl: PREDICTIONS_BOTS && PREDICTIONS === 'trade' && TRADING && predictBotsHlOn(env),
    // A buy through AGG is offered only where the second shelf is listed (`RXN_PREDICT_SHELF2`): off, «Mine» sells and withdraws only.
    agg: aggOf(env).trading && shelf2On(env),
    // AGG paid from the person's own wallet: AGG open and its own switch on — no AGG account to fund then.
    aggSelf: aggSelfOf(env),
    // AGG's key on the Hyperliquid account, asked by a first buy from one's own wallet that fills there (`aggHlKeyOf`).
    aggHlKey: aggHlKeyOf(env),
    // The AGG balance's card with «Add» and «Withdraw» (`RXN_AGG_MONEY`), read by the server on each request.
    aggMoney: aggMoneyOf(env),
    // «Mine» with «Cash out», the own Polymarket wallet's «Withdraw», and either withdrawal (`predictionsMoneyOf`).
    ...predictionsMoneyOf(env, PREDICTIONS, aggSelfOf(env)),
    agentMarket: env.RXN_AGENT_MARKET?.trim() === 'open',
    // RXN's agent package is on npm: its commands stand on /docs/agents; until then the early-access note does.
    agentPackage: AGENTS.package !== null,
    agents: trading && agentsOf(env.RXN_AGENTS),
    // «Connect an agent»: agents let in and the package published — `lib/agents/connect.ts` `connectOpen`.
    agentConnect: trading && agentsOf(env.RXN_AGENTS) && AGENTS.package !== null,
    // The agents' arena, as the build writes it (`lib/network.ts` `arenaOf`).
    arena: AGENT_ARENA,
    // Bots' public pages and their copies, as the build writes it (`lib/network.ts` `arenaBotsOf`).
    arenaBots: ARENA_BOTS,
    // The creators' pages and the open-code mark, as the build writes it (`lib/network.ts` `creatorsOf`).
    creators: CREATORS,
    // Versus, people against RXN's agents each week, as the build writes it (`lib/network.ts` `versusOf`).
    versus: VERSUS_ON,
    // A week of Versus with a prize: the operator set at least one in `RXN_VERSUS_PRIZE`, and the setting reads whole
    // (`lib/versus/prize.ts` `parsePrizes`). The page reads it on every request; the docs, drawn at build time, read it
    // then: until a prize is set, they say there is none.
    versusPrize: parsePrizes(env.RXN_VERSUS_PRIZE).weeks.length > 0,
    // Earn and the Rewards page: each page reads its switch on every request (`lib/earn/switch.ts`); the docs,
    // drawn at build time, read it then — so a switch turned on reaches the docs with the next deploy.
    earn: earnOn(env),
    rewardsHub: rewardsHubOn(env),
    // The market wire beside the chart, as the build writes it (`lib/network.ts` `wireOf`).
    wire: MARKET_WIRE,
    // Levels on the terminal's chart, as the build writes it (`lib/network.ts` `chartLevelsOf`).
    levels: CHART_LEVELS,
    // The newcomer's path in Demo, as the build writes it (`lib/network.ts` `pathOf`).
    path: NEWCOMER_PATH,
    partners: redis && env.RXN_PARTNERS_STORE?.trim() !== 'off',
    // The partner's desk on rxn.gg/referrals: its server switch, read where the page answers; the docs read it at build time.
    partnerDesk: redis && env.RXN_PARTNERS_STORE?.trim() !== 'off' && partnerDeskOf(env.RXN_PARTNER_DESK),
    // Hyperliquid's referral step and the prize fund: the server's switch with a code (`lib/hl-referral/flag.ts`).
    hlReferral: hlReferralModeOf(env) === 'on' && hlReferralCodeOf(env) !== null,
    // Cashback on trades through RXN: the server's switch with its first day (`lib/cashback/flag.ts`).
    cashback: cashbackModeOf(env) === 'on',
    // What to trade now, rxn.gg/screener: its server switch (`lib/movers/flag.ts`).
    screener: screenerOn(env),
    // The morning read and the day's list, rxn.gg/today: its server switch (`lib/today/flag.ts`).
    today: todayOn(env),
    // The programme's second rules (`RXN_PARTNERS2`): the ladder by active traders, read where the statements and the desk read it.
    partners2: partners2On(env),
    // A community's competition: rxn.gg/c/<code> answers only when switched on, with the project's Redis.
    competitions: redis && env.RXN_COMPETITIONS?.trim() === 'open',
    // The Community Cup: its pages answer with the switch on, the operator's plan set and the competitions
    // open, with the project's Redis (`lib/cup/wire.ts`).
    cup: redis && env.RXN_COMPETITIONS?.trim() === 'open' && cupModeOf(env) === 'on' && cupPlanOf(env).plan !== null,
    // The RXN Cup: rxn.gg/cup answers with its switch (on, or closed) and its first day, with the project's Redis (`lib/cup-pool/flag.ts`).
    cupPool: redis && (cupPoolModeOf(env) === 'on' || cupPoolModeOf(env) === 'closed'),
    // Daily Call: rxn.gg/daily answers only when switched on, with the project's Redis (`lib/daily/flag.ts`).
    daily: redis && env.RXN_DAILY_CALL?.trim().toLowerCase() === 'on',
    // Daily Call in RXN's Telegram bot: only where the bot can ask the site — its key set, as the page reads it (`lib/daily/page.ts`).
    dailyBot: redis && env.RXN_DAILY_CALL?.trim().toLowerCase() === 'on' && Boolean(env.RXN_DAILY_BOT_KEY?.trim()),
    // The forecasters' league: rxn.gg/daily/league answers only when switched on, with Daily Call on (`lib/daily/league/flag.ts`).
    forecastLeague: redis && env.RXN_DAILY_CALL?.trim().toLowerCase() === 'on' && env.RXN_FORECAST_LEAGUE?.trim().toLowerCase() === 'on',
    // The league's prize of the day: only with the league on and a prize set (`lib/daily/league/flag.ts` `prizeOf`); until then the docs say there is none.
    forecastPrize: redis && env.RXN_DAILY_CALL?.trim().toLowerCase() === 'on' && env.RXN_FORECAST_LEAGUE?.trim().toLowerCase() === 'on' && prizeOf(env) !== null,
    // Missions and XP: rxn.gg/rewards/missions answers only when switched on, with the project's Redis (`lib/missions/flag.ts`).
    missions: redis && env.RXN_MISSIONS?.trim().toLowerCase() === 'on',
    // Leagues and the RXN Challenge: rxn.gg/rewards/league answers only when switched on, with the project's Redis (`lib/league/flag.ts`).
    leagues: redis && env.RXN_LEAGUES?.trim().toLowerCase() === 'on',
    // The monthly giveaway on X: rxn.gg/giveaway answers only when switched on, with the project's Redis (`lib/giveaway/flag.ts`).
    giveaway: redis && env.RXN_GIVEAWAY?.trim().toLowerCase() === 'on',
    // The creator programme: rxn.gg/creators answers only when switched on, with the project's Redis (`lib/creator-program/flag.ts`).
    creatorProgram: redis && env.RXN_CREATOR_PROGRAM?.trim().toLowerCase() === 'on',
    // The rewards' public register: a build flag, off until it is switched on (`lib/rewards/rules.ts` `REGISTER_FLAG`).
    rewards: env.NEXT_PUBLIC_RXN_REWARDS?.trim() === 'on',
    // As `next.config.ts` wrote them into the build (`lib/network.ts`).
    ladder: LADDER,
    // The Scalp desk's trading ladder, as the build writes it (`lib/network.ts` `domOf`).
    dom: DOM,
    // The professional desk at rxn.gg/desk, as the build writes it (`lib/network.ts` `proDeskOf`).
    proDesk: PRO_DESK,
    multi: MULTI,
    // One feed for every dex: Hyperliquid's streams of every dex at once, as the build writes it (`oneFeedOf`).
    oneFeed: ONE_FEED,
    // RXN's own TWAP and trailing stop: their own flag, on only in a build that trades (`ownAlgosOf`).
    ownAlgos: OWN_ALGOS,
    feeMeter: FEE_METER,
    // The account's mode said plainly, as the build writes it (`lib/network.ts` `accountModeOf`).
    accountMode: ACCOUNT_MODE,
    // The account's risk, as the build writes it (`lib/network.ts` `riskOf`).
    risk: RISK,
    // The trader journal and the week's mirror, as the build writes it (`lib/network.ts` `journalOf`).
    journal: JOURNAL,
    // Where the journal's money goes, as the build writes it (`lib/network.ts` `journalInsightOf`).
    journalInsight: JOURNAL_INSIGHT,
    // The trader journal's own page, as the build writes it (`lib/network.ts` `journalPageOf`).
    journalPage: JOURNAL_PAGE,
    // Whether the journal keeps notes and trades on RXN's side, as the build writes it (`journalStoreSwitchOf`).
    journalStore: JOURNAL_STORE,
    // A trade's replay at its own link, as the build writes it (`lib/replay/flag.ts`).
    replay: REPLAY,
    // The trader score at rxn.gg/score, as the build writes it (`lib/network.ts` `traderScoreOf`).
    traderScore: TRADER_SCORE,
    // The honest feed at rxn.gg/score/feed, as the build writes it (`lib/network.ts` `honestFeedOf`).
    honestFeed: HONEST_FEED,
    // The stream overlay, as the build writes it (`lib/network.ts` `streamOf`).
    stream: STREAM,
    // Hyperliquid's own rules on a market, as the build writes it (`lib/network.ts` `venueRulesOf`).
    venueRules: VENUE_RULES,
    ai: AI,
    // RXN's public REST at /v1: its own flag, as the build writes it.
    publicApi: PUBLIC_API,
    // RXN's hosted MCP server at /mcp: its own flag, as the build writes it.
    mcpHosted: MCP_HOSTED,
    // Elysium's reads: served at /v1/elysium while the REST is on and `RXN_ELYSIUM_READS` says on (`lib/v1/server.ts`).
    elysium: PUBLIC_API && elysiumReadsOn(env),
    // rxn.gg/elysium: the section's own switch, read by the server on each request (`lib/elysium/switch.ts`).
    elysiumHub: elysiumHubOn(env),
    simple: SIMPLE,
    // The smart order: its own flag, on only in a build that trades.
    smart: SMART_ORDER,
    // Speed on the Scalp desk: keys at the best price and the click-to-answer line, on only in a build that trades.
    speed: SPEED,
    // The best venue: its own flag, on only in a build that trades.
    bestVenue: BEST_VENUE,
    // The account's day limit: its own flag, on only in a build that trades.
    dayLimit: DAY_LIMIT,
    // «My rules»: its own flag, on only in a build that trades.
    plan: PLAN,
    // The safety catch: its own flag, on only where «My rules» is.
    safety: SAFETY,
    // Priority on the Scalp desk: its own flag, on only in a build that trades.
    priority: PRIORITY,
    // Spot in the ticket: its own flag, on only in a build that trades.
    spotTrade: SPOT_TRADE,
    // rxn.gg/spot: its server switch, read where the page is drawn, with spot's trading code (`lib/spot/switch.ts`).
    spotPage: spotPageOn(env, SPOT_TRADE),
    // rxn.gg/spot as a spot market: its server switch, only where the page stands.
    spotPro: spotProOf(env[SPOT_PRO_SWITCH], spotPageOn(env, SPOT_TRADE)),
    // The new ticket: its own flag, on only in a build that trades.
    ticket2: TICKET2,
    // The line «Spot …» at the foot of the ticket: the new ticket's alone, where the spot page is served — the old ticket
    // keeps «Perp · Spot» over it (`components/blocks/Blocks.tsx` `TradeBlock`, `components/trading/ticket2/Ticket2.tsx`).
    spotLine: spotPageOn(env, SPOT_TRADE) && TICKET2,
    // The simple ticket opens first on a live account: only while the new ticket does not stand in its place — with it, the
    // simple ticket opens in Demo alone (`components/blocks/Blocks.tsx` `TradeBlock`).
    simpleOpens: SIMPLE && !TICKET2,
    // The simple ticket in Demo alone: switched on, with the new ticket trading real money in its place.
    simpleDemo: SIMPLE && TICKET2,
    // The best venue's line under the amount: the professional ticket's alone — the new ticket draws none
    // (`components/trading/Ticket.tsx` `VenueLine`).
    venueLine: BEST_VENUE && !TICKET2,
    // rxn.gg/bots: its server switch, read where the page is drawn (`lib/bots/switch.ts`).
    botsPage: botsPageOn(env),
    // «Create agent» on rxn.gg/agents: drawn where an AI can take it — asking before each trade through the hosted MCP, or a
    // key of its own through «Connect an agent» (`lib/agents/hub.ts` `createOpenOf`).
    agentCreate: MCP_HOSTED || (trading && agentsOf(env.RXN_AGENTS) && AGENTS.package !== null),
    // The partners' widgets at /embed: their own flag, as the build writes it.
    embed: EMBED,
    // A HIP-3 venue's page at /dex/<name>: its own switch, read where the page is drawn (`lib/dex/flag.ts`).
    dex: dexOpen(env),
    // The HIP-3 playbook card, as the build writes it (`components/trading/playbook-door.tsx`).
    playbook: env.NEXT_PUBLIC_RXN_PLAYBOOK?.trim() === 'on',
    // The odds radar: a board of the Predictions tab, where the build has the tab (`components/predictions/radar-door.tsx`).
    radar: PREDICTIONS !== 'off' && env.NEXT_PUBLIC_RXN_RADAR?.trim() === 'on',
    // An event's page — what is new, alerts on the chance, a perp against the bet: its server switch, where the build has the tab (`lib/predictions/event/switch.ts`).
    predictEvent: PREDICTIONS !== 'off' && predictEventOn(env),
    // The day's biggest win and loss over the Predictions storefront: its server switch, where the build has the tab (`lib/predictions/day/switch.ts`).
    // The day's band reads Polymarket: it stands only where the second shelf is listed.
    predictDay: PREDICTIONS !== 'off' && predictDayOn(env) && shelf2On(env),
    // An event's breakdown on its page: the build's switch, where the build has the tab (`lib/predictions/brief/switch.ts`).
    predictBrief: PREDICTIONS !== 'off' && predictBriefOn(env),
    // The prediction screener, rxn.gg/predictions/screener: its server switch, where the build has the tab (`lib/predict-screener/flag.ts`).
    predictScreener: PREDICTIONS !== 'off' && predictScreenerOn(env),
    // An event's widget for other sites and «Embed» on its page: its server switch, only beside the partners' widgets (`lib/predict-embed/switch.ts`).
    predictEmbed: predictEmbedOn(env, EMBED),
    // The Monitor for people: `RXN_MONITOR=on` with the bot and its store — rxn.gg/portfolio's «Connect Telegram».
    monitor: monitorOn(env),
    // One screen for every notification, as the build writes it (`lib/network.ts` `notifyOf`).
    notify: NOTIFY,
    // Web Push: `RXN_PUSH=on` — the same word the build writes into the page — the VAPID pair and the store.
    push: pushStore(env) !== null,
    // Receipts and their check: on wherever `RXN_RECEIPTS` says on, the deployment holds the key that signs them
    // (`RXN_RECEIPT_KEY`) and rxn.gg answers agents — the REST or the hosted MCP. No key, no receipts.
    receipts: receiptsLive(env) && (PUBLIC_API || MCP_HOSTED),
    // The points season: open once the deployment names its first day; until then every part of it reads «soon».
    season: seasonStartOf(env) !== null,
    // Points rules 1.2, a part of the points' own rules (`/docs/season#points-12`): the season open and counted
    // by 1.2 or a later version — the one switch the season's round reads (`RXN_POINTS_RULES`, `apps/rxn-points/src/rules.ts`
    // `rulesChoiceOf`), with a cap it takes; unset, the round counts by 1.1 and the part says 1.2 is being prepared.
    points12: seasonStartOf(env) !== null && pointsFrom12(env.RXN_POINTS_RULES) && pointsRulesOf(env).ok,
    // The daily cap of 1.2 — the deployment's one setting (`RXN_POINTS_CAP`, `lib/points/rules-switch.ts`): its kind, read
    // while 1.2 is prepared too, so the part says what the switch would bring. None, or a cap it does not take — no cap.
    cap12: cap12Of(env) !== 'off',
    cap12Wallet: cap12Of(env) === 'wallet',
    cap12Cluster: cap12Of(env) === 'cluster',
    cap12Soft: cap12Of(env) === 'soft',
    // The verdicts for agents: served at /v1 while the REST is on and `RXN_VERDICTS` says on (`lib/v1/server.ts`).
    verdicts: PUBLIC_API && verdictsOn(env),
    // The builder watch: `RXN_BUILDER_WATCH=on` with the builder's address, the bot and its store — the bot's tick.
    builderWatch: builderWatchOn(env),
    // Skills and passports: served at /v1 while the REST is on and `RXN_SKILLS` says on (`lib/v1/server.ts`).
    skills: PUBLIC_API && skillsOn(env),
    // Sign in with a Seeker or any Solana wallet, as the build writes it (`lib/network.ts` `seekerConnectOf`).
    seekerConnect: SEEKER_CONNECT,
    // Sign in with an email and pay by card, as the build writes it (`lib/network.ts` `privyOf`).
    privy: PRIVY,
    community: communityOn(env),
  };
}

/**
 * Whether the deployment's trading switch (`RXN_PAUSED`) pauses trading: «close» only (`switchOf`) — the trading code
 * stays and only what reduces works. «true», «1», nothing or a typo is no pause: the build carries no trading code (on
 * mainnet the preview; on testnet trading switched off), so none of the features its lessons are about is on the site.
 */
/** The kind of 1.2's daily cap the deployment names (`RXN_POINTS_CAP`): none when it names none, or one it does not take. */
function cap12Of(env: Env): 'off' | 'wallet' | 'cluster' | 'soft' {
  const cap = pointsCapOf(env);
  return cap.ok ? cap.cap.kind : 'off';
}

export function pausedOf(paused: string | undefined): boolean {
  return switchOf(NETWORK, paused) === 'close';
}

/**
 * Which features a lesson stands by: `flagsOf`, but a pause is not a switch-off. While the switch pauses
 * trading (`pausedOf`), trading and every feature that stands only beside it read as the build would write them with
 * trading open — their own flags still decide — so a lesson about a paused feature stays in search, the sitemaps and
 * RSS, with no «not switched on yet» mark, and nothing about it moves when trading opens again. A feature switched off
 * by its own flag, or a build with no trading code (a preview that never traded, or «true»), still takes its lessons out.
 */
export function lessonFlagsOf(env: Env): Readonly<Record<DocFlag, boolean>> {
  const flags = flagsOf(env);
  if (!pausedOf(env.RXN_PAUSED)) return flags;
  const open = true;
  const predictions = predictionsOf(env.RXN_PREDICTIONS, open);
  const grid = gridOf(env.RXN_GRID, open);
  const pilot = pilotOf(env.RXN_PILOT, open);
  const bridge = bridgeOf(NETWORK, open, env.RXN_BRIDGE);
  const agents = agentsOf(env.RXN_AGENTS);
  return {
    ...flags,
    trading: open,
    bridge,
    bridgeElysium: bridge && elysiumOn(env),
    withdraw: bridge,
    grid,
    gridFollow: gridFollowOf(env.RXN_GRID_FOLLOW, grid),
    pilot,
    botsAway: botsAwayOf(env.RXN_BOTS_AWAY, pilot),
    follow: followOf(env.RXN_FOLLOW, open),
    shadow: shadowOf(env.RXN_SHADOW, open),
    predictions: predictions === 'trade',
    predictionsBots: predictionsBotsOf(env.RXN_PREDICTIONS_BOTS, predictions),
    predictBotsHl: predictionsBotsOf(env.RXN_PREDICTIONS_BOTS, predictions) && predictions === 'trade' && predictBotsHlOn(env),
    agents,
    agentConnect: agents && AGENTS.package !== null,
    smart: smartOf(env.RXN_SMART, open),
    speed: speedOf(env.RXN_SPEED, open),
    bestVenue: bestVenueOf(env.RXN_BEST_VENUE, open),
    dayLimit: dayLimitOf(env.RXN_DAY_LIMIT, open),
    plan: planOf(env.RXN_PLAN, open),
    safety: safetyOf(env.RXN_SAFETY, planOf(env.RXN_PLAN, open)),
    priority: priorityOf(env.RXN_PRIORITY, open),
    seekerConnect: seekerConnectOf(env.RXN_SEEKER_CONNECT, open),
    privy: privyOf(env.RXN_PRIVY, open, env.NEXT_PUBLIC_PRIVY_APP_ID),
    spotTrade: spotTradeOf(env.RXN_SPOT_TRADE, open),
    spotPage: spotPageOn(env, spotTradeOf(env.RXN_SPOT_TRADE, open)),
    spotPro: spotProOf(env[SPOT_PRO_SWITCH], spotPageOn(env, spotTradeOf(env.RXN_SPOT_TRADE, open))),
    ticket2: ticket2Of(env.RXN_TICKET2, open),
    simpleOpens: SIMPLE && !ticket2Of(env.RXN_TICKET2, open),
    simpleDemo: SIMPLE && ticket2Of(env.RXN_TICKET2, open),
    spotLine: spotPageOn(env, spotTradeOf(env.RXN_SPOT_TRADE, open)) && ticket2Of(env.RXN_TICKET2, open),
    ...predictionsMoneyOf(env, predictions, flags.aggSelf),
    venueLine: bestVenueOf(env.RXN_BEST_VENUE, open) && !ticket2Of(env.RXN_TICKET2, open),
    agentCreate: MCP_HOSTED || (agents && AGENTS.package !== null),
    ownAlgos: ownAlgosOf(env.RXN_OWN_ALGOS, open),
  };
}

export type DocFacts = Readonly<{ values: Readonly<Record<string, string>>; flags: Readonly<Record<DocFlag, boolean>> }>;

/** Every figure a chapter may name, written in `locale`. */
export function docFacts(locale: Locale, env: Env = process.env): DocFacts {
  const f = formatOf(locale);
  const pct = (share: number) => f.percent(share, { maximumFractionDigits: 3 });
  const usd = (n: number) => f.usd(n, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const usdCents = (n: number) => f.usd(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const times = (n: number) => `${f.number(n)}×`;
  const bridge = bridgeRatesOf(env);
  const agg = aggOf(env);
  const tenths = (t: number) => t / 100_000;
  const size = EXAMPLE.size;
  // The season's first and last day, once the deployment names the first; blank while it is «soon».
  const seasonStart = seasonStartOf(env);
  const seasonFirst = seasonStart === null ? null : Date.parse(`${seasonStart}T00:00:00Z`);
  const cap12 = pointsCapOf(env);
  const cap12Points = cap12.ok && cap12.cap.kind !== 'off' ? cap12.cap.points : null;
  const day = (ms: number) => f.date(ms, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const list = new Intl.ListFormat(LOCALE_INFO[locale].intl, { type: 'disjunction' });
  const and = new Intl.ListFormat(LOCALE_INFO[locale].intl, { type: 'conjunction' });

  const values: Record<string, string> = {
    // RXN's builder fee and Hyperliquid's base rates.
    feeStd: pct(tenths(FEE_TENTHS.standard)),
    feeGrowth: pct(tenths(FEE_TENTHS.growth)),
    feeAlgo: pct(tenths(FEE_TENTHS.algo)),
    feePostOnly: pct(0),
    hlTaker: pct(HYPERLIQUID_BASE.taker / 100),
    hlMaker: pct(HYPERLIQUID_BASE.maker / 100),
    builderCeiling: pct(BUILDER_CEILING_BPS / 10_000),
    builderMin: usd(BUILDER_MINIMUM_USDC),
    builderAddress: BUILDER_ADDRESS,
    // The builder watch: its lines and the ladder's places, the engine's own (`engine/alerts-builder.ts`).
    watchWarn: usd(BALANCE_LINES.warnBelow),
    watchAlarm: usd(BALANCE_LINES.alarmBelow),
    watchRepeat: f.number(BALANCE_LINES.repeatMs / 3_600_000),
    watchRungs: new Intl.ListFormat(LOCALE_INFO[locale].intl, { type: 'conjunction' }).format(LADDER_RUNGS.map((n) => f.number(n))),
    // The night watch: how far from Hyperliquid's mark a stop it places or moves sits at least (`stopGapMinBps`).
    nightStopGap: pct(REDUCE_ONLY.stopGapMinBps / 10_000),
    // A worked example on a $10,000 position.
    exSize: usd(size),
    exLeverage: times(EXAMPLE.leverage),
    exMargin: usd(size / EXAMPLE.leverage),
    exMove: pct(1 / EXAMPLE.leverage),
    exStd: usdCents(size * tenths(FEE_TENTHS.standard)),
    exGrowth: usdCents(size * tenths(FEE_TENTHS.growth)),
    exAlgo: usdCents(size * tenths(FEE_TENTHS.algo)),
    exHlTaker: usdCents((size * HYPERLIQUID_BASE.taker) / 100),
    exHlMaker: usdCents((size * HYPERLIQUID_BASE.maker) / 100),
    exAlgoTotal: usdCents(size * tenths(FEE_TENTHS.algo) + (size * HYPERLIQUID_BASE.maker) / 100),
    exTakerTotal: usdCents(size * tenths(FEE_TENTHS.standard) + (size * HYPERLIQUID_BASE.taker) / 100),
    exRoundTrip: usdCents(2 * (size * tenths(FEE_TENTHS.standard) + (size * HYPERLIQUID_BASE.taker) / 100)),
    // The key.
    keyDays: list.format(KEY_DAYS.choices.map((n) => f.number(n))),
    keyDefault: f.number(KEY_DAYS.default),
    // The ticket.
    consentAbove: times(LEVERAGE.consentAbove),
    defaultLeverage: times(TICKET.defaultLeverage),
    minOrder: usd(TICKET.minOrderUsd),
    marketSlippage: pct(TICKET.marketSlippage),
    // Near a level on the screener: how far from a level a market stands in the pick (`engine/near-level.ts`).
    nearLevel: pct(NEAR_LEVEL_PCT / 100),
    costShare: pct(TICKET.costShare),
    smartTake: f.number(SMART.takeAfterS),
    chaseCap: pct(SMART.chaseCap),
    venueApart: pct(VENUE.apart),
    dayAlgoLag: f.number(DAY_LIMIT_FACTS.algoLagS),
    // «My rules»: a trade's risk by default, a share of the weekly budget; the pauses after the Guard, in hours.
    planRiskShare: pct(PLAN_FACTS.riskShare),
    planPauses: list.format(PLAN_FACTS.pauseHours.map((n) => f.number(n))),
    // The ticket's plan: the slippage it sizes with, how long a card stands, a re-entry, the night.
    planSlippage: pct(PLAN_FACTS.slippage),
    planKeep: f.number(PLAN_FACTS.keepMinutes),
    planReentry: f.number(PLAN_FACTS.reentryGuards),
    planReentryHours: f.number(PLAN_FACTS.reentryHours),
    planNight: `${f.number(PLAN_FACTS.nightFrom)}:00–${String(PLAN_FACTS.nightTo).padStart(2, '0')}:00`,
    planNightLead: f.number(PLAN_FACTS.nightLead),
    planNights: f.number(PLAN_FACTS.nightDays),
    // A plan held by a bot: the hours it waits for its entry, the most days it holds, the highest leverage it
    // takes, and how many times what the week has left the position may be worth.
    holdEntryHours: f.number(HOLD_FACTS.entryHours),
    holdDays: f.number(HOLD_FACTS.holdDays),
    holdMaxLeverage: times(HOLD_FACTS.maxLeverage),
    holdNotional: times(HOLD_FACTS.notionalPerLoss),
    // The range a grid leads: how long the price stays past the far end first, and the moves a day at most.
    gridPause: f.number(GRID_RANGE.pauseMs / 60_000),
    gridPerDay: f.number(GRID_RANGE.perDay),
    // Order priority on the desk: what a basis point buys, ms, the most basis points, the HYPE it asks for delegated and again not delegated, and the rates offered — the engine’s own.
    priorityMs: f.number(PRIORITY_MS_PER_BP),
    priorityMax: f.number(PRIORITY_MAX_BPS),
    priorityStake: f.number(PRIORITY_MIN_HYPE),
    prioritySteps: list.format(PRIORITY_STEPS_BPS.map((n) => f.number(n))),
    guardWay: pct(GUARD_FACTS.way),
    guardRoom: pct(GUARD_FACTS.room),
    eventEarnings: times(EVENT_LEVERAGE.earnings),
    eventMacro: times(EVENT_LEVERAGE.macro),
    eventClosed: times(EVENT_LEVERAGE.closed),
    riskWay: pct(ALERTS.riskWay),
    fundingAlert: pct(ALERTS.fundingHourly),
    twapMin: f.number(TWAP.minMinutes),
    twapMaxDays: f.number(TWAP.maxMinutes / 1_440),
    twapMinUsd: usd(TWAP.minUsd),
    practiceBalance: usd(PRACTICE_BALANCE),
    // Money in and out.
    arbitrumMin: usd(BRIDGE_MIN_USDC),
    hlWithdrawFee: usd(HL_WITHDRAW_FEE_USDC),
    unifiedActions: f.number(UNIFIED_ACTIONS_A_DAY),
    // Past this margin ratio a portfolio-margin account can be liquidated, part by part.
    pmLiquidation: pct(PORTFOLIO_LIQUIDATION_RATIO),
    bridgeSwap: pct(bridge.swapBps / 10_000),
    bridgeBridge: pct(bridge.bridgeBps / 10_000),
    exBridgeSize: usd(1_000),
    exBridgeSwap: usdCents((1_000 * bridge.swapBps) / 10_000),
    exBridgeBridge: usdCents((1_000 * bridge.bridgeBps) / 10_000),
    // Elysium, each figure the bridge's own (`lib/bridge/elysium.ts`): how long Elysium's own bridge
    // holds a withdrawal, the yellow line of a fast way out, and the most a route of Elysium may cost. No figure for the
    // fast route itself: each quote says its own.
    elysiumExitDays: f.number(CANONICAL_EXIT_DAYS),
    elysiumExitWarn: pct(ELYSIUM_EXIT_WARN_PCT / 100),
    elysiumMaxLoss: pct(ELYSIUM_MAX_LOSS_PCT / 100),
    // Predictions: a share pays this if its side wins; the worked share and the chance its price reads as.
    sharePays: usd(1),
    exShare: usdCents(EXAMPLE.share),
    exChance: pct(EXAMPLE.share),
    aggFee: pct(agg.feeBips / 10_000),
    aggMax: usd(agg.maxUsd),
    // The cap holds the fee too: of $25 spent, the fee is 25 × r / (1 + r).
    exAggFee: usdCents((agg.maxUsd * agg.feeBips) / (10_000 + agg.feeBips)),
    // AGG's venues that fill only with the person's own key there — shown, never bought here — and those a buy from the
    // person's own wallet goes through now (`lib/predictions/agg-custody.ts`), by the names people know them by.
    aggViewOnly: and.format(KEYED_VENUES.map(venueName)),
    aggBuyVenues: and.format(SELF_CUSTODY_PROVEN.map(venueName)),
    // The days AGG's key on a Hyperliquid account lasts, as AGG approves it (`AGG_AGENT_VALIDITY_MS`).
    aggKeyDays: f.number(Math.round(AGG_AGENT_VALIDITY_MS / 86_400_000)),
    // The least a person's own Polymarket wallet withdraws (`agg-withdraw.ts`), and the least sale «Cash out» offers:
    // Hyperliquid's least order on an outcome, AGG's least order (`engine/cash-out.ts`).
    aggWithdrawLeast: usd(WITHDRAW_LEAST_USD),
    cashOutLeast: usd(OUTCOME_LEAST_ORDER),
    // RXN's rates on a Hyperliquid prediction, a buy and a sale that may take (`engine/outcome-fee.ts`).
    hip4BuyFee: pct(tenthsRate(hip4FeesOf(env).buy)),
    hip4SaleFee: pct(tenthsRate(hip4FeesOf(env).sale)),
    aggLeast: usd(AGG_LEAST_ORDER),
    // Where a prediction cannot be bought, row by row, as the legal pages draw it (`lib/legal/predict.ts`).
    ...predictDocValues(locale, env),
    // Agents.
    creatorShare: pct(AGENT.creatorShareBps / 10_000),
    agentMaxDays: f.number(AGENT.maxDays),
    agentNotional: times(AGENTS.notionalPerLoss),
    agentMaxLeverage: times(AGENT.maxLeverage),
    // The highest leverage «Connect an agent» offers (`engine/agent-mandate.ts` `AGENT_CHOICES`).
    connectMaxLeverage: times(AGENT_PAGE_MAX_LEVERAGE),
    agentMinLoss: usd(AGENT.minLossUsd),
    // «Follow»: a copy's leverage at most, its days at most, the least budget it sizes from (`engine/follow.ts`).
    followMaxLeverage: times(BOT_RULES.copy.maxLeverage),
    followMaxDays: f.number(FOLLOW_RULES.maxDays),
    followMinBudget: usd(FOLLOW_RULES.minBudgetUsd),
    // The longest wait before a copy's close that did not fill goes again (`closeAgainMs`).
    followAgainMinutes: f.number(FOLLOW_CLOSE_AGAIN.maxMs / 60_000),
    agentRankWeeks: f.number(AGENT.rankWeeks),
    agentRankTrades: f.number(AGENT.rankMinTrades),
    // The agents' arena (`engine/arena.ts`).
    // The arena's season is RXN's: its weeks, not the arena's own four.
    arenaWeeks: f.number(SEASON_FACTS.weeks),
    // Shadow: the days a bot runs in shadow before «Go live», and the whole days a paper book catches up on
    // minute candles after the app was closed (`engine/shadow.ts`).
    shadowDays: f.number(SHADOW_RULES.days),
    shadowCatchUpDays: f.number(Math.floor(SHADOW_RULES.catchUpMinutes / 1_440)),
    // One sentence → a bot: the days its test reads, a sentence's length and a person's limit (`lib/sentence/serve.ts`).
    sentenceTestDays: f.number(SENTENCE_RULES.testDays),
    sentenceChars: f.number(SENTENCE_RULES.maxChars),
    sentenceTries: f.number(DRAFT_LIMITS.caller.tenMinutes),
    sentenceDayTries: f.number(DRAFT_LIMITS.caller.day),
    arenaMinOrders: f.number(ARENA.minOrders),
    arenaMinRunners: f.number(ARENA.minRunners),
    arenaMinBudget: usd(ARENA.minBudgetUsd),
    arenaMaxExposure: times(ARENA.maxExposure),
    // A bot's page and the shelf of top bots (`engine/bot-record.ts`): the fills a bot needs before it stands on the shelf.
    arenaBotsMinFills: f.number(SHELF.minFills),
    // The Demo league's replay (`engine/demo-league.ts`): the day its record starts — it never moves —
    // and the day its agents' rules were chosen before.
    demoStart: day(DEMO_LEAGUE.start),
    demoBefore: day(DEMO_LEAGUE.before),
    // The day the old league's rules were withdrawn, whose result each such agent's page keeps (`EARLIER_RULES`).
    demoRetired: day(EARLIER_RULES.withdrawn),
    // The market wire (`lib/calendar/wire.ts`): how far back and ahead it reads, a listing's days, a move's size and its day's dollars.
    wireBack: f.number(WIRE.pastHours.news / 24),
    wireAhead: f.number(WIRE.aheadHours.earnings / 24),
    wireListing: f.number(WIRE.listingDays),
    wireMove: f.percent(WIRE.move.minChange, { maximumFractionDigits: 0 }),
    wireVolume: f.usd(WIRE.move.minVolume, { notation: 'compact', maximumFractionDigits: 0 }),
    // Versus's mandate (`engine/versus.ts`): one budget, one cap on what is held, its loss limit and ceiling.
    versusBudget: usd(VERSUS.budgetUsd),
    versusLeverage: times(VERSUS.maxLeverage),
    versusLoss: usd(VERSUS_LOSS_USD),
    versusCeiling: usd(VERSUS_CEILING_USD),
    // How much a week of Versus takes (`lib/versus/limits.ts`): entrants, those without a wallet, the rows a page lists.
    versusEntries: f.number(VERSUS_LIMITS.join.week),
    versusAnon: f.number(VERSUS_LIMITS.join.anonWeek),
    versusTop: f.number(VERSUS_TOP_ROWS),
    // A week's prize, when the operator sets one (`engine/versus-prize.ts`): how old a wallet must be, how long a
    // winner has to claim, and how soon a claimed prize is sent.
    versusPrizeWallet: f.number(VERSUS_PRIZE.walletDays),
    versusPrizeClaim: f.number(VERSUS_PRIZE.claimDays),
    versusPrizePay: f.number(VERSUS_PRIZE.payDays),
    agentsPerCreator: f.number(AGENT.perCreator),
    // The versions of its code one agent keeps (`lib/agents/source.ts`).
    codeVersions: f.number(SOURCE.maxVersions),
    mcpTools: f.number(AGENTS.readTools),
    // The public REST's limit a caller meets without a key (`lib/v1/limits.ts`).
    apiPerMinute: f.number(V1_LIMITS.perMinute),
    // A receipt's checks a minute per address (`lib/reads/receipts.ts`).
    verifyPerMinute: f.number(VERIFY_LIMITS.perCallerPerMinute),
    // The key receipts are signed with (`lib/reads/receipt-key.ts`): its id, as receipts name it in `key`, and
    // where its public half is published; blank with no key — every block that names it waits on `receipts`.
    receiptKeyId: signerOf(env)?.keyId ?? '',
    receiptKeysUrl: `https://rxn.gg${RECEIPT_KEYS_PATH}`,
    // How long the whole receipt behind a short one is kept, and how many receipts the daily check reads a run.
    receiptShelfHours: f.number(AUDIT.shelfMs / 3_600_000),
    receiptAuditPerRun: f.number(AUDIT.perRun),
    // The hosted MCP server: its address and its limits per address, from its own module (`lib/mcp/limits.ts`).
    mcpUrl: `https://rxn.gg${MCP_PATH}`,
    mcpCallsPerMinute: f.number(MCP_LIMITS.callsPerMinute),
    mcpCallsPerHour: f.number(MCP_LIMITS.callsPerHour),
    // Its own ceiling of Hyperliquid's weight inside the budget shared with the REST, all its callers together.
    mcpWeightPerMinute: f.number(MCP_LIMITS.weightPerMinute),
    webhooksPerAddress: f.number(WEBHOOK_LIMITS.perCaller),
    webhookEvents: f.number(WEBHOOK_LIMITS.events),
    webhookPings: f.number(WEBHOOK_LIMITS.pingsPerHour),
    // Web Push's room and pace (`lib/push/limits.ts`): what its watch really reads a minute.
    pushAccounts: f.number(PUSH_LIMITS.accounts),
    pushIdleMinutes: f.number(PUSH_LIMITS.idleEveryMin),
    pushSweepMinutes: f.number(PUSH_LIMITS.sweepEveryMin),
    // A Guard's note at the latest, however busy push is (`GUARD_MINUTES`: the worst minute's arithmetic, at the ceiling).
    pushGuardMinutes: f.number(GUARD_MINUTES),
    pushDevices: f.number(PUSH_LIMITS.rowsPerAccount),
    pushDays: f.number(PUSH_LIMITS.rowTtlDays),
    pushHeldDays: f.number(PUSH_LIMITS.heldRowDays),
    // The package's npm name, in the commands; empty while it is unpublished — every block that names it waits on `agentPackage`.
    agentPackage: AGENTS.package ?? '',
    // The season and the partners.
    seasonWeeks: f.number(SEASON_FACTS.weeks),
    seasonStart: seasonFirst === null ? '' : day(seasonFirst),
    seasonEnd: seasonFirst === null ? '' : day(seasonFirst + (SEASON_FACTS.weeks * 7 - 1) * 86_400_000),
    // Points rules 1.2: the daily cap the deployment names in points, in RXN fee and in volume at the standard fee — blank
    // with none, and every block that names them waits on `cap12`; what passes a soft cap that still counts; the level bonus.
    points12Cap: cap12Points === null ? '' : f.number(cap12Points),
    points12CapFee: cap12Points === null ? '' : usd(cap12Points / POINTS_12.pointsPerUsdc),
    points12CapVolume: cap12Points === null ? '' : usd(cap12Points / POINTS_12.pointsPerUsdc / tenths(FEE_TENTHS.standard)),
    points12SoftShare: f.percent(POINTS_12.softShare),
    points12LevelFrom: f.number(POINTS_12.levelFrom),
    points12LevelTop: f.number(POINTS_12.levelTop),
    points12LevelBonus: f.percent(POINTS_12.levelBonus),
    partnerShare: pct(PARTNER.shareBps / 10_000),
    partnerMonths: f.number(termMonthsOf(env)),
    partnerPayout: usd(PARTNER.payoutMinMicro / 1_000_000),
    partnerWindow: f.number(PARTNER.windowDays),
    // The second rules: the ladder's shares and the active traders each starts at, and what makes one active.
    partnerLadder: PARTNER2.steps.map((s) => pct(s.bps / 10_000)).join(' → '),
    partnerLadderAt: PARTNER2.steps.map((s) => f.number(s.active)).join(' → '),
    partnerRecount: f.number(PARTNER2.recountDays),
    partnerActiveUsd: usd(PARTNER2.active.fundedMicro / 1_000_000),
    partnerActiveDays: f.number(PARTNER2.active.days),
    partnerActiveWindow: f.number(PARTNER2.active.windowDays),
    ambassadorMax: pct(PARTNER.ambassadorMaxBps / 10_000),
    // Hyperliquid's own referral terms (`engine/hl-referral.ts`): the discount, the volume it lasts for, the code owner's part.
    hlDiscount: pct(HL_REFERRAL_TERMS.discountBps / 10_000),
    hlDiscountUpTo: f.usd(HL_REFERRAL_TERMS.discountUpToUsd, { notation: 'compact', maximumFractionDigits: 0 }),
    hlReferrerShare: pct(HL_REFERRAL_TERMS.referrerBps / 10_000),
    // Cashback's terms (`engine/cashback.ts`): the share of Hyperliquid's fee back, the least claim.
    cashbackShare: pct(CASHBACK.feeBps / 10_000),
    cashbackCap: pct(CASHBACK.rxnCapBps / 10_000),
    cashbackMin: f.usd(CASHBACK.minClaimMicro / 1_000_000, { maximumFractionDigits: 0 }),
    // How many languages rxn.gg speaks.
    languages: f.number(LIVE_LOCALES.length),
    // The day the partners' chapter, the one page that names it, last changed its own words: it moves with that chapter
    // alone, never with another chapter's edit.
    docsDate: day(Date.parse(`${updatedOf('partners')}T00:00:00Z`)),
  };
  return { values, flags: flagsOf(env) };
}
