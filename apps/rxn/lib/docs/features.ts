/**
 * Every feature of RXN in one list: what the product is and will be, each feature with the chapter
 * of rxn.gg/docs that describes it in full and its state. The docs are written ahead: a feature has its part in every
 * language before its code, and the part carries its state (`components/docs/Docs.tsx`); the product map draws this list
 * (`/docs/map`). A feature is not done until its state here changes in the same PR as its code.
 *
 * A state the deployment decides is read from it: `flag` names the switch (`lib/docs/facts.ts` `flagsOf`) and the state
 * it gives when on; off, the feature reads `state`. Honest states only: code that is merged but not on the site is
 * `building`; `live` never stands behind a switch that is off (`lib/docs/docs.test.mjs`). No dates, ever.
 * Pure, relative imports only.
 */

import type { DocFlag } from './model.ts';
import type { DocSection } from './sections.ts';

/** In the order the map reads them: what works now first. */
export const FEATURE_STATES = ['live', 'early', 'practice', 'building', 'planned'] as const;
export type FeatureState = (typeof FEATURE_STATES)[number];

export type Feature = Readonly<{
  id: string;
  /** The chapter that describes it, and the `h2` of its part there: the part's heading is its name in each language. */
  chapter: DocSection;
  anchor: string;
  /** Its state without a switch, or while its switch is off. */
  state: FeatureState;
  /** The deployment's switch, and the state the feature has while it is on. */
  flag?: Readonly<{ name: DocFlag; on: FeatureState }>;
  /**
   * Another switch that, while on, takes the feature's place where it stood (the new ticket stands where the
   * simple ticket and the best venue's line stood): with the feature's own switch on, it then reads `state`.
   */
  unless?: Readonly<{ name: DocFlag; state: FeatureState }>;
  /** The ids of the work that built it, kept with it: never drawn on the page. */
  tasks: readonly string[];
}>;

/**
 * Every switch `lib/network.ts` reads, and the docs' switch it stands for — or why it stands for none. A new switch there
 * fails the test until it is named here and a feature waits on it.
 */
export const SWITCHES: Readonly<Record<string, Readonly<{ flag: DocFlag } | { none: string }>>> = {
  RXN_PAUSED: { flag: 'trading' },
  RXN_AGENTS: { flag: 'agents' },
  RXN_PREDICTIONS: { flag: 'predictions' },
  RXN_PREDICTIONS_BOTS: { flag: 'predictionsBots' },
  RXN_PREDICT_BOTS_HL: { flag: 'predictBotsHl' },
  RXN_PREDICT_DAY: { flag: 'predictDay' },
  RXN_PREDICT_BRIEF: { flag: 'predictBrief' },
  RXN_PREDICT_AI: { none: 'Prediction AI Analyst & Interactive Copilot (text + voice Q&A, plain-English event research, and AI Market Scan on the prediction screener), gated beside RXN_PREDICTIONS without opening the /trade Assistant' },
  RXN_PREDICT_SCREENER: { flag: 'predictScreener' },
  // The second shelf: AGG's events listed and bought beside Hyperliquid's — buying through AGG is live only with it on.
  RXN_PREDICT_SHELF2: { flag: 'agg' },
  // Direct Polymarket V2 (`off | read | trade`): off on every build until its proof run, whatever the switch says.
  RXN_PREDICT_POLYMARKET: { none: 'Direct Polymarket Protocol V2 (`off | read | trade`): off on every build until its proof run shows the same wallet, gas for the way out, a way back without POL and the right to charge a fee — until then the switch is not read, Predictions lists Hyperliquid markets only and no Polymarket route answers' },
  RXN_OUTCOME_BUY_FEE: { none: 'RXN’s rate on a Hyperliquid prediction: 0.05 % on a buy and on a sale where it is on, else none on a buy and 0.02 % on a sale — the figure the docs, the ticket, «Mine» and practice say (`hip4BuyFee`, `hip4SaleFee`), not a feature of its own' },
  RXN_PUSH: { flag: 'push' },
  RXN_BRIDGE: { flag: 'bridge' },
  RXN_BRIDGE2: { none: 'rxn.gg/bridge laid out as Move money: the same routes, checks and fees; Withdraw takes the USDC the account holds — Perps, or Spot when the perps hold none or the account is unified — as the Withdraw window does, its fee shown before the signature' },
  RXN_GRID: { flag: 'grid' },
  RXN_GRID_FOLLOW: { flag: 'gridFollow' },
  RXN_PILOT: { flag: 'pilot' },
  RXN_BOTS_AWAY: { flag: 'botsAway' },
  RXN_FOLLOW: { flag: 'follow' },
  RXN_SHADOW: { flag: 'shadow' },
  RXN_SENTENCE: { flag: 'sentence' },
  RXN_LADDER: { flag: 'ladder' },
  RXN_DOM: { flag: 'dom' },
  RXN_PRO_DESK: { flag: 'proDesk' },
  RXN_MULTI: { flag: 'multi' },
  RXN_ONE_FEED: { flag: 'oneFeed' },
  RXN_OWN_ALGOS: { flag: 'ownAlgos' },
  RXN_NOTIFY: { flag: 'notify' },
  RXN_STREAM: { flag: 'stream' },
  RXN_SUB_BUILDERS: { none: 'how RXN’s own fee on an order is divided by Hyperliquid; nothing a person sees, pays or does changes' },
  RXN_SUB_BUILDER_CEILING: { none: 'the most of RXN’s own fee on one order that sub-builders may take together; nothing a person pays changes' },
  RXN_FEE_METER: { flag: 'feeMeter' },
  RXN_ACCOUNT_MODE: { flag: 'accountMode' },
  RXN_RISK: { flag: 'risk' },
  RXN_JOURNAL: { flag: 'journal' },
  RXN_JOURNAL_INSIGHT: { flag: 'journalInsight' },
  RXN_JOURNAL_PAGE: { flag: 'journalPage' },
  RXN_JOURNAL_STORE: { flag: 'journalStore' },
  RXN_AI: { flag: 'ai' },
  RXN_ARENA: { flag: 'arena' },
  RXN_ARENA_BOTS: { flag: 'arenaBots' },
  RXN_CREATORS: { flag: 'creators' },
  RXN_TRADER_SCORE: { flag: 'traderScore' },
  RXN_HONEST_FEED: { flag: 'honestFeed' },
  RXN_VENUE_RULES: { flag: 'venueRules' },
  RXN_VERSUS: { flag: 'versus' },
  RXN_WIRE: { flag: 'wire' },
  RXN_LEVELS: { flag: 'levels' },
  RXN_LEVELS_SERVER: { none: 'where the levels of the screener’s Near a level are read — on RXN’s server once an hour for every visitor rather than market by market; what the pick shows does not change, only how soon it stands' },
  RXN_API: { flag: 'publicApi' },
  RXN_MCP_HOSTED: { flag: 'mcpHosted' },
  RXN_SIMPLE: { flag: 'simple' },
  RXN_SMART: { flag: 'smart' },
  RXN_SPEED: { flag: 'speed' },
  RXN_BEST_VENUE: { flag: 'bestVenue' },
  RXN_DAY_LIMIT: { flag: 'dayLimit' },
  RXN_PATH: { flag: 'path' },
  RXN_PLAN: { flag: 'plan' },
  RXN_PRIORITY: { flag: 'priority' },
  RXN_SAFETY: { flag: 'safety' },
  RXN_SEEKER_CONNECT: { flag: 'seekerConnect' },
  RXN_PRIVY: { flag: 'privy' },
  RXN_AGG_SELF_CUSTODY: { none: 'the server reads it to pay a prediction from the person’s own wallet; the build reads it only to let the page reach AGG’s API, where the person’s browser sends the buy — nothing a person sees or does changes by the build’s word' },
  RXN_TICKET2: { flag: 'ticket2' },
  RXN_SEEKER_RELAY: { none: 'how the page reaches the wallet on a Seeker: over Solana Mobile’s relay as well as on the phone itself; the sign-in a person sees stands on RXN_SEEKER_CONNECT' },
  RXN_SPOT_TRADE: { flag: 'spotTrade' },
  RXN_EMBED: { flag: 'embed' },
  RXN_PARTNER_DESK: { flag: 'partnerDesk' },
  RXN_HL_REFERRAL: { flag: 'hlReferral' },
  RXN_CASHBACK: { flag: 'cashback' },
  RXN_SEASON_START: { flag: 'season' },
  RXN_DEPOSITS: { none: 'which ways the deposit window lists; the deposit itself stands on RXN_PAUSED' },
  RXN_BUILDER: { none: 'the address RXN’s fee goes to, not a feature' },
  // The bar by sections, and what it reads of the sections' own pages: only whether to link each. A page reads
  // its own switch on the server, and where the docs have a switch for that page (its feature), the entry names it —
  // `docs.test.mjs` fails on a `none` here whose name the docs know as a switch.
  RXN_NAV_GROUPS: { none: 'how the bar lays out the same places: by sections that open downward, with Deposit and the account’s menu at its end; nothing a person can do changes' },
  RXN_SPOT_PAGE: { flag: 'spotPage' },
  RXN_SCREENER: { flag: 'screener' },
  RXN_TODAY: { flag: 'today' },
  RXN_SCREENER_AI: { none: 'Screener AI Market Analyst (Day Brief and 4-block coin breakdown on rxn.gg/screener), gated beside RXN_SCREENER without opening the /trade Assistant' },
  RXN_SPOT_PRO: { flag: 'spotPro' },
  RXN_BOTS_PAGE: { flag: 'botsPage' },
  RXN_EARN: { flag: 'earn' },
  RXN_REWARDS_HUB: { flag: 'rewardsHub' },
  RXN_MISSIONS: { flag: 'missions' },
  RXN_DAILY_CALL: { flag: 'daily' },
  RXN_LEAGUES: { flag: 'leagues' },
  RXN_CUP: { flag: 'cup' },
  RXN_GIVEAWAY: { flag: 'giveaway' },
  RXN_CREATOR_PROGRAM: { flag: 'creatorProgram' },
  RXN_ELYSIUM_HUB: { flag: 'elysiumHub' },
  RXN_HERO_MARKETS: { none: 'which market the landing’s main buttons open: the one the hero’s word names, or Bitcoin; every market stays one click away either way' },
};

const live = (id: string, chapter: DocSection, anchor: string, tasks: readonly string[] = []): Feature => ({ id, chapter, anchor, state: 'live', tasks });
const at = (state: FeatureState) => (id: string, chapter: DocSection, anchor: string, tasks: readonly string[]): Feature => ({ id, chapter, anchor, state, tasks });
const early = at('early');
const building = at('building');
const planned = at('planned');
const inPractice = at('practice');
/** A feature the deployment switches on: `off` until it does. */
const switched = (id: string, chapter: DocSection, anchor: string, name: DocFlag, on: FeatureState, off: FeatureState, tasks: readonly string[]): Feature => ({ id, chapter, anchor, state: off, flag: { name, on }, tasks });
/** A feature switched on, whose place another switch takes while it is on: it then reads `state` there. */
const unless = (feature: Feature, name: DocFlag, state: FeatureState): Feature => ({ ...feature, unless: { name, state } });

export const FEATURES: readonly Feature[] = [
  // Getting started
  live('practice', 'start', 'practice', ['RXN-16']),
  // The newcomer's path in Demo: five steps on the terminal's own parts, merged behind `RXN_PATH`; Demo once on.
  switched('newcomer-path', 'start', 'path', 'path', 'practice', 'building', ['RXN-179']),
  live('wallet', 'start', 'wallet', ['RXN-6', 'RXN-48']),
  // The new ticket with its switches: merged behind `RXN_TICKET2`; early once a deployment that trades names it.
  switched('ticket-switches', 'start', 'switches', 'ticket2', 'early', 'building', ['RXN-215']),
  // RXN's own TWAP and trailing stop: a choice of the ticket, merged behind `RXN_OWN_ALGOS`; early once a deployment that trades names it.
  switched('own-algos', 'start', 'own-algos', 'ownAlgos', 'early', 'building', ['RXN-256']),
  // Account & money. An account with no money is offered it on the ticket's «Add money» step; with the bridge
  // the window opens on one card — money on Hyperliquid picked up, or one move from the wallet.
  switched('deposit', 'account', 'deposit', 'trading', 'live', 'building', ['RXN-18', 'RXN-68', 'RXN-208', 'RXN-238']),
  switched('withdraw', 'account', 'withdraw', 'trading', 'live', 'building', ['RXN-70']),
  // Sign in with an email and pay by card: merged behind `RXN_PRIVY`, off; early once a deployment that trades names it and the app.
  switched('email-card', 'account', 'email-card', 'privy', 'early', 'building', ['RXN-247']),
  switched('bridge', 'account', 'bridge', 'bridge', 'live', 'building', ['RXN-67']),
  // Elysium (99901) in the bridge: merged on the server behind `RXN_BRIDGE_ELYSIUM`, read on each ask, not in the build.
  switched('bridge-elysium', 'account', 'elysium', 'bridgeElysium', 'live', 'building', ['RXN-143', 'RXN-181']),
  switched('one-balance', 'account', 'unified', 'trading', 'live', 'building', ['RXN-137']),
  // Earn: the pools' figures and the person's own, read from Hyperliquid, behind `RXN_EARN`. Early once on:
  // deposits and stakes wait for their testnet proof.
  switched('earn', 'account', 'earn', 'earn', 'early', 'building', ['RXN-219']),
  // Trading
  switched('ticket', 'trading', 'orders', 'trading', 'live', 'practice', ['RXN-7', 'RXN-40']),
  // The simple ticket: with the new ticket on (`RXN_TICKET2`), real money trades in the new ticket and
  // the simple ticket opens only in Demo.
  unless(switched('simple-ticket', 'trading', 'simple', 'simple', 'live', 'building', ['RXN-103']), 'ticket2', 'practice'),
  live('guard', 'trading', 'guard', ['RXN-13']),
  live('calendar', 'trading', 'hours', ['RXN-13', 'RXN-82']),
  switched('smart-order', 'trading', 'smart', 'smart', 'live', 'building', ['RXN-104']),
  switched('day-limit', 'trading', 'day-limit', 'dayLimit', 'live', 'building', ['RXN-106']),
  // Markets
  live('markets', 'markets', 'classes', ['RXN-4', 'RXN-8', 'RXN-52']),
  live('market-picker', 'markets', 'picker', ['RXN-75', 'RXN-139']),
  switched('one-feed', 'markets', 'feed', 'oneFeed', 'live', 'building', ['RXN-184']),
  switched('playbooks', 'markets', 'playbooks', 'playbook', 'live', 'building', ['RXN-131']),
  // The market wire beside the chart: merged behind `RXN_WIRE`; live once rxn.gg has it on.
  switched('wire', 'markets', 'wire', 'wire', 'live', 'building', ['RXN-186']),
  // Levels on the terminal's chart: merged behind `RXN_LEVELS`, off; early once a deployment names it — the
  // person turns them on on the chart's bar.
  switched('chart-levels', 'markets', 'chart-levels', 'levels', 'early', 'building', ['RXN-283']),
  // The best venue's line: the professional ticket's alone — with the new ticket on (`RXN_TICKET2`) no ticket of
  // the site draws it, so it is code merged and not on the site.
  unless(switched('best-venue', 'markets', 'venue', 'bestVenue', 'live', 'building', ['RXN-105']), 'ticket2', 'building'),
  // Hyperliquid's own rules on a market: the hyperp mark, a venue's margin verdict, and every order of the terminal,
  // its bots, the keeper and MCP held to them before it is signed — merged behind `RXN_VENUE_RULES`, off. Early once it is on:
  // a way out goes reduce-only, an order that only opens on a dex closed to the account is refused; the ticket's own mark is not wired yet.
  switched('venue-rules', 'markets', 'venue-rules', 'venueRules', 'early', 'building', ['RXN-183']),
  planned('baskets', 'markets', 'baskets', ['RXN-108']),
  live('spot', 'markets', 'spot', ['RXN-27']),
  // Spot in the ticket: merged behind `RXN_SPOT_TRADE`; early once a deployment that trades names it, before the switch-on after the proof on testnet.
  switched('spot-ticket', 'markets', 'spot-ticket', 'spotTrade', 'early', 'building', ['RXN-109']),
  // rxn.gg/spot: merged behind its server switch `RXN_SPOT_PAGE` (and spot's trading code, `RXN_SPOT_TRADE`).
  switched('spot-page', 'markets', 'spot-page', 'spotPage', 'early', 'building', ['RXN-215']),
  // rxn.gg/spot as a spot market: merged behind its server switch `RXN_SPOT_PRO`, read only where the page stands.
  switched('spot-market', 'markets', 'spot-market', 'spotPro', 'early', 'building', ['RXN-266']),
  // What to trade now, rxn.gg/screener: a grid of live charts behind its server switch `RXN_SCREENER`; live
  // wherever a deployment names it (rxn.gg since 27.11).
  switched('screener', 'markets', 'screener', 'screener', 'live', 'building', ['RXN-282']),
  // The morning read of the market and the day's list, rxn.gg/today: merged behind its server switch `RXN_TODAY`, off;
  // early wherever a deployment names it, until it has been used on rxn.gg.
  switched('today', 'start', 'today', 'today', 'early', 'building', ['RXN-290']),
  // Elysium's own section: the radar, the checked swap and the board, merged behind `RXN_ELYSIUM_HUB`, read on each request.
  switched('elysium-hub', 'markets', 'elysium-hub', 'elysiumHub', 'early', 'building', ['RXN-220', 'RXN-144']),
  // Tools
  live('twap', 'tools', 'twap', ['RXN-7']),
  live('chase', 'tools', 'chase', ['RXN-38']),
  live('scale', 'tools', 'scale', ['RXN-38']),
  live('trailing', 'tools', 'trailing', ['RXN-38']),
  live('position-tools', 'tools', 'position', ['RXN-38']),
  live('scalp', 'tools', 'scalp', ['RXN-38']),
  switched('ladder', 'tools', 'ladder', 'ladder', 'live', 'building', ['RXN-134']),
  // The Scalp desk of trading ladders: the work done in the book, two schools of the mouse, keys and guards, merged behind
  // `RXN_DOM`.
  switched('dom', 'tools', 'dom', 'dom', 'live', 'building', ['RXN-134', 'RXN-267']),
  switched('multi-market', 'tools', 'multi', 'multi', 'live', 'building', ['RXN-134']),
  switched('desk-speed', 'tools', 'speed', 'speed', 'live', 'building', ['RXN-134']),
  switched('grid', 'tools', 'grid', 'grid', 'live', 'practice', ['RXN-66', 'RXN-86']),
  // The range that follows the price: in Demo always; live only where `RXN_GRID_FOLLOW` is on.
  switched('grid-follow', 'tools', 'grid-follow', 'gridFollow', 'live', 'practice', ['RXN-168']),
  // Portfolio
  live('portfolio', 'portfolio', 'history', ['RXN-62']),
  live('share', 'portfolio', 'share', ['RXN-23f', 'RXN-56', 'RXN-77']),
  // A trade's replay at its own link: merged behind `NEXT_PUBLIC_RXN_REPLAY`; live once rxn.gg has it on.
  switched('replay', 'portfolio', 'replay', 'replay', 'live', 'building', ['RXN-157']),
  // The stream overlay for OBS: merged behind `RXN_STREAM`; live once rxn.gg has it on.
  switched('stream', 'portfolio', 'stream', 'stream', 'live', 'building', ['RXN-164']),
  switched('fee-meter', 'portfolio', 'fee-meter', 'feeMeter', 'live', 'building', ['RXN-110']),
  switched('receipt', 'portfolio', 'receipt', 'trading', 'live', 'practice', ['RXN-111']),
  switched('algo-journal', 'portfolio', 'journal', 'trading', 'live', 'practice', ['RXN-112']),
  // The trader journal and the week's mirror: merged behind `RXN_JOURNAL`; live once rxn.gg has it on.
  switched('trader-journal', 'portfolio', 'trader-journal', 'journal', 'live', 'building', ['RXN-176']),
  // The trader journal's own page: behind `RXN_JOURNAL_PAGE`; early wherever a deployment names it (rxn.gg
  // since 27.11).
  switched('journal-page', 'portfolio', 'journal-page', 'journalPage', 'early', 'building', ['RXN-281']),
  // Where the money goes, on the journal's page: behind `RXN_JOURNAL_INSIGHT`, on the journal's page only.
  switched('journal-insight', 'portfolio', 'journal-insight', 'journalInsight', 'early', 'building', ['RXN-281']),
  // The journal's notes and trades on RXN's side, on every device: behind `RXN_JOURNAL_STORE`, apart from the page.
  switched('journal-notes', 'portfolio', 'journal-notes', 'journalStore', 'early', 'building', ['RXN-281']),
  switched('account-modes', 'portfolio', 'modes', 'accountMode', 'live', 'building', ['RXN-113']),
  switched('risk', 'portfolio', 'risk', 'risk', 'live', 'building', ['RXN-146']),
  // «My rules»: behind `RXN_PLAN`; the ticket keeps every rule, early while bots and agents do not take them yet.
  switched('my-rules', 'portfolio', 'my-rules', 'plan', 'early', 'building', ['RXN-174', 'RXN-175']),
  // The trend's three lights and the plan in the ticket: behind `RXN_PLAN` with «My rules»; early until a run on a live account.
  switched('plan-ticket', 'portfolio', 'plan', 'plan', 'early', 'building', ['RXN-175']),
  // The safety catch: behind `RXN_SAFETY` inside «My rules»; early until the operator has run it on rxn.gg.
  switched('safety', 'portfolio', 'safety', 'safety', 'early', 'building', ['RXN-286']),
  planned('workspaces', 'portfolio', 'teams', ['RXN-130']),
  // Predictions
  switched('hip4', 'predictions', 'hip4', 'predictions', 'live', 'building', ['RXN-12']),
  switched('agg', 'predictions', 'agg', 'agg', 'live', 'building', ['RXN-54', 'RXN-65']),
  // «Cash out» in «Mine»: a part or all of a held prediction sold, every fee shown first — in the clean tab
  // (`RXN_PREDICTIONS2`), in a build whose tab trades; live once on.
  switched('cash-out', 'predictions', 'cash-out', 'cashOut', 'live', 'building', ['RXN-249', 'RXN-224']),
  // Withdraw: from the person's own Polymarket wallet in «Mine», or from the AGG balance's card (`RXN_AGG_MONEY`);
  // live once either stands on the site.
  switched('agg-withdraw', 'predictions', 'agg-withdraw', 'aggWithdraw', 'live', 'building', ['RXN-248']),
  planned('event-hedge', 'predictions', 'hedge', ['RXN-107']),
  // An event's page: what is new, alerts on the chance and a perp against the bet — merged behind the server switch `RXN_PREDICT_EVENT`, read on each request.
  switched('event-page', 'predictions', 'event', 'predictEvent', 'live', 'building', ['RXN-250']),
  // The day's biggest win and loss over the storefront: merged behind the server switch `RXN_PREDICT_DAY`, read on each request.
  switched('predict-day', 'predictions', 'day', 'predictDay', 'live', 'building', ['RXN-263']),
  // An event's breakdown: what the bet is on, the price now, what it costs and what can go wrong — merged behind the build's switch `RXN_PREDICT_BRIEF`.
  switched('predict-brief', 'predictions', 'brief', 'predictBrief', 'live', 'building', ['RXN-303']),
  // The prediction screener, rxn.gg/predictions/screener: merged behind the server switch `RXN_PREDICT_SCREENER`, read on each request.
  switched('predict-screener', 'predictions', 'screener', 'predictScreener', 'live', 'building', ['RXN-302']),
  switched('radar', 'predictions', 'radar', 'radar', 'live', 'building', ['RXN-132']),
  // The ladder bot on outcome markets: Demo where its switch is on.
  switched('ladder-bot', 'predictions', 'ladder-bot', 'predictionsBots', 'practice', 'building', []),
  // …and live on Hyperliquid's own markets: real post-only buys through the ticket's order and RXN's key, behind
  // the server switch `RXN_PREDICT_BOTS_HL`, off; early once a deployment that trades on the tab names it.
  switched('ladder-bot-live', 'predictions', 'ladder-bot-live', 'predictBotsHl', 'early', 'building', ['RXN-299']),
  // Automation & bots
  // Early while `RXN_MONITOR=on` and the bot answers: Telegram linked from rxn.gg/portfolio with the wallet's signature.
  switched('monitor', 'automation', 'monitor', 'monitor', 'early', 'building', ['RXN-123', 'RXN-124']),
  // DCA and Trend, and the test on history before a bot starts: in Demo for everyone; with the autopilot of the
  // desktop app on, they run with money there — early access, as the autopilot itself.
  switched('dca-trend', 'automation', 'dca-trend', 'pilot', 'early', 'practice', ['RXN-85', 'RXN-87']),
  switched('backtest', 'automation', 'backtest', 'pilot', 'early', 'practice', ['RXN-85', 'RXN-87']),
  switched('autopilot', 'automation', 'autopilot', 'pilot', 'early', 'building', ['RXN-87', 'RXN-86']),
  // In Demo while `RXN_SENTENCE=on`: a bot from a sentence starts on paper; real money only through the autopilot's own switch.
  switched('sentence-bot', 'automation', 'sentence', 'sentence', 'practice', 'building', ['RXN-88']),
  // «Hold this plan for me»: the engine, the Demo runner and the card are merged; building until the card has its
  // place in Demo's ticket — then in Demo with «My rules» (`RXN_PLAN`). Real money waits for a signed mandate and an executor.
  building('hold-plan', 'automation', 'hold-plan', ['RXN-178']),
  inPractice('bots-next', 'automation', 'next-bots', ['RXN-89']),
  switched('shadow', 'automation', 'shadow', 'shadow', 'early', 'building', ['RXN-91']),
  planned('bot-market', 'automation', 'bot-market', ['RXN-90']),
  // Bots on RXN's server: stage 1 — a grid, a DCA and a market maker (its page behind `RXN_MM`) with the server's own key «RXN 24/7», sealed under the
  // deployment's secret, merged behind `RXN_BOTS_SERVER`, off; early once a deployment names it. The enclave is stage 2.
  switched('autopilot-server', 'automation', 'server', 'botsServer', 'early', 'building', ['RXN-92', 'RXN-237', 'RXN-308']),
  // rxn.gg/bots: every bot that runs, the grid's start and the ready grids — behind its server switch `RXN_BOTS_PAGE`.
  switched('bots-page', 'automation', 'bots-page', 'botsPage', 'live', 'building', ['RXN-217']),
  // Agents
  switched('agent-market', 'agents', 'market', 'agentMarket', 'live', 'building', ['RXN-61']),
  live('passport', 'agents', 'passport', ['RXN-61b']),
  switched('run-agent', 'agents', 'run', 'agents', 'early', 'building', ['RXN-19', 'RXN-61', 'RXN-153']),
  switched('publish', 'agents', 'publish', 'agentMarket', 'live', 'building', ['RXN-61']),
  switched('connect-agent', 'agents', 'connect', 'agentConnect', 'early', 'building', ['RXN-100']),
  // «Create agent» on rxn.gg/agents: drawn where an AI can take it — the hosted MCP or «Connect an agent»
  // (`lib/agents/hub.ts` `createOpenOf`); early once on, as the agents it starts.
  switched('agent-create', 'agents', 'create', 'agentCreate', 'early', 'building', ['RXN-218']),
  // The night watch: engine and MCP merged behind `RXN_MCP_REDUCE_ONLY`, off; the ticket's button is part two.
  building('watch', 'agents', 'watch', ['RXN-155']),
  switched('paper-agents', 'agents', 'paper', 'agentPackage', 'early', 'building', ['RXN-95']),
  // «Follow»: merged behind `RXN_FOLLOW`; early once it is on — a copy runs only in the desktop app, with the autopilot.
  switched('copy', 'agents', 'copy', 'follow', 'early', 'building', ['RXN-142', 'RXN-93']),
  // Arena
  switched('arena', 'arena', 'arena', 'arena', 'live', 'building', ['RXN-101']),
  // A bot's public page from its own fills, a copy in the browser and the shelf of top bots: merged behind `RXN_ARENA_BOTS`, off;
  // early once it is on. The author's share of RXN's fee on copies is 0 until a deployment sets one; nothing pays it yet.
  switched('bot-pages', 'arena', 'bots', 'arenaBots', 'early', 'building', ['RXN-260']),
  // The Demo league: RXN's own agents replayed on Hyperliquid's candles by the plan's bots — in Demo with the arena.
  // A paper record of a person's own agent kept by RXN's server is still not written.
  switched('practice-league', 'arena', 'practice', 'arena', 'practice', 'planned', ['RXN-101', 'RXN-102', 'RXN-153']),
  // Versus: people against RXN's agents each week, on one paper mandate — merged behind `RXN_VERSUS`, Demo once on.
  switched('versus', 'arena', 'versus', 'versus', 'practice', 'building', ['RXN-166']),
  planned('model-league', 'arena', 'models', ['RXN-101']),
  // Assistant
  switched('assistant', 'assistant', 'assistant', 'ai', 'early', 'building', ['RXN-76a1']),
  switched('credits', 'assistant', 'credits', 'ai', 'early', 'building', ['RXN-76a1']),
  // Phone & apps
  live('web-app', 'apps', 'web-app', ['RXN-28']),
  live('alerts', 'apps', 'alerts', ['RXN-28']),
  live('phone', 'apps', 'phone', ['RXN-114', 'RXN-158', 'RXN-201']),
  // Android & Solana Seeker app: live in the Solana dApp Store (1.1.1 live; 1.2.0 update signed).
  live('android', 'apps', 'android', ['RXN-29', 'RXN-115']),
  // Sign in with a Seeker or any Solana wallet: building until its own security review and a run on a real Seeker; early once `RXN_SEEKER_CONNECT=on`.
  switched('seeker-wallet', 'apps', 'seeker-wallet', 'seekerConnect', 'early', 'building', ['RXN-159']),
  // The Windows app: published unsigned — early until a code-signing certificate signs it.
  early('desktop', 'apps', 'desktop', ['RXN-11', 'RXN-134']),
  // The professional desk: order books, charts, tape, clusters, quotes, screener and alerts in windows
  // split, docked and linked by colour, pages, other monitors — behind `RXN_PRO_DESK`; early once on.
  switched('desk', 'apps', 'desk', 'proDesk', 'early', 'building', ['RXN-269', 'RXN-270', 'RXN-271', 'RXN-272']),
  // The bots with the terminal closed: merged behind `RXN_BOTS_AWAY`, off; early once it is on beside the autopilot.
  switched('bots-away', 'apps', 'window-closed', 'botsAway', 'early', 'building', ['RXN-169']),
  switched('telegram', 'apps', 'telegram', 'monitor', 'early', 'building', ['RXN-30', 'RXN-124']),
  // RXN's channel and chat: the bot answers in the chat from these docs once `RXN_TG_COMMUNITY=on` and the operator
  // made it the chat's admin; the channel itself is the operator's, posted by hand from rxn.gg/admin.
  switched('telegram-community', 'apps', 'telegram-community', 'community', 'early', 'building', ['RXN-161']),
  // Early once the operator's VAPID pair is in and `RXN_PUSH=on`: alerts with RXN closed, from the server's watch.
  switched('push', 'apps', 'push', 'push', 'early', 'building', ['RXN-28', 'RXN-124']),
  // One screen for every notification: merged behind `RXN_NOTIFY`, off; early once rxn.gg has it on.
  switched('notifications', 'apps', 'notifications', 'notify', 'early', 'building', ['RXN-187']),
  // Season & referrals
  // Built and merged; the season opens on the day the operator names (`RXN_SEASON_START`). Until then: «soon».
  switched('points', 'season', 'points', 'season', 'live', 'building', ['RXN-41']),
  switched('leaderboard', 'season', 'leaderboard', 'season', 'live', 'building', ['RXN-42']),
  // The trader score by address and each closed trade's receipt: merged behind `RXN_TRADER_SCORE`; live once rxn.gg has it on.
  switched('trader-score', 'season', 'score', 'traderScore', 'live', 'building', ['RXN-229']),
  // Closed trades of people who signed to show them: merged behind `RXN_HONEST_FEED`, on top of the trader score.
  switched('honest-feed', 'season', 'feed', 'honestFeed', 'live', 'building', ['RXN-230']),
  switched('referrals', 'season', 'referrals', 'partners', 'live', 'building', ['RXN-24', 'RXN-46', 'RXN-78']),
  // The partner's desk on rxn.gg/referrals: merged behind `RXN_PARTNER_DESK`; early once on — the weeks a statement
  // covers are its own figures, the days after it an estimate of the traders a statement has checked.
  switched('partner-desk', 'season', 'partner-desk', 'partnerDesk', 'early', 'building', ['RXN-259']),
  // Counted in shadow on real trades, never paid; the public register only when switched on.
  switched('rewards', 'season', 'rewards', 'rewards', 'early', 'building', ['RXN-14', 'RXN-127']),
  switched('competitions', 'season', 'competitions', 'competitions', 'early', 'building', ['RXN-129']),
  // The RXN Cup: volume through RXN opens a prize pool paid only from RXN's earned fee — merged behind
  // `RXN_CUP_POOL`, early once it is on.
  switched('rxn-cup', 'season', 'rxn-cup', 'cupPool', 'early', 'building', ['RXN-309']),
  // The Community Cup: communities' teams on one table — merged behind `RXN_CUP`, early once it is on.
  switched('cup', 'season', 'cup', 'cup', 'early', 'building', ['RXN-204', 'RXN-205', 'RXN-206']),
  // Daily Call: one question a day and the streak — merged behind `RXN_DAILY_CALL`, early once it is on.
  switched('daily-call', 'season', 'daily-call', 'daily', 'early', 'building', ['RXN-227']),
  // The forecasters' league: a chance named on live HIP-4 markets, scored by Brier — merged behind `RXN_FORECAST_LEAGUE`, early once it is on.
  switched('forecast-league', 'season', 'forecast-league', 'forecastLeague', 'early', 'building', ['RXN-228']),
  // Missions, XP and levels: Verify checks each fact on the server — merged behind `RXN_MISSIONS`, early once it is on.
  switched('missions', 'season', 'missions', 'missions', 'early', 'building', ['RXN-225']),
  // Leagues and the free RXN Challenge: merged behind `RXN_LEAGUES`, early once it is on. No prize named.
  switched('leagues', 'season', 'leagues', 'leagues', 'early', 'building', ['RXN-226', 'RXN-309']),
  // The monthly giveaway on X and the creator programme: merged behind `RXN_GIVEAWAY` and `RXN_CREATOR_PROGRAM`, off.
  switched('giveaway', 'partners', 'giveaway', 'giveaway', 'early', 'building', ['RXN-234']),
  switched('creator-programme', 'partners', 'creators', 'creatorProgram', 'early', 'building', ['RXN-234']),
  // The Rewards page: what works today on top, every card from its own page, behind `RXN_REWARDS_HUB`.
  switched('rewards-hub', 'season', 'rewards-hub', 'rewardsHub', 'live', 'building', ['RXN-219', 'RXN-241']),
  // For developers
  // rxn.gg/agents.md: a file of the site's own, no switch — what it says of each part follows that part's state.
  live('agents-md', 'developers', 'agents-md', ['RXN-148']),
  live('links', 'developers', 'links', ['RXN-19']),
  early('mcp', 'developers', 'mcp', ['RXN-19', 'RXN-94']),
  // Four ready answers for agents: merged behind `RXN_VERDICTS`; early once rxn.gg serves them at /v1.
  switched('verdicts', 'developers', 'verdicts', 'verdicts', 'early', 'building', ['RXN-149']),
  // A receipt on every answer and its public check: merged behind `RXN_RECEIPTS`; early once rxn.gg serves them.
  switched('receipts', 'agents', 'receipts', 'receipts', 'early', 'building', ['RXN-150']),
  // The hosted MCP server at rxn.gg/mcp: merged behind `RXN_MCP_HOSTED`; live once rxn.gg serves it.
  switched('hosted-mcp', 'developers', 'hosted', 'mcpHosted', 'live', 'building', ['RXN-96']),
  // The REST and its reference at /docs/api: every route described from its OpenAPI and run from the browser.
  switched('rest', 'developers', 'rest', 'publicApi', 'live', 'building', ['RXN-97', 'RXN-151']),
  switched('webhooks', 'developers', 'webhooks', 'publicApi', 'live', 'building', ['RXN-97']),
  // Elysium's five reads for agents: merged behind `RXN_ELYSIUM_READS`; early once rxn.gg serves them at /v1/elysium.
  switched('elysium', 'developers', 'elysium', 'elysium', 'early', 'building', ['RXN-141', 'RXN-181']),
  building('sdk', 'developers', 'sdk', ['RXN-98']),
  building('catalogs', 'developers', 'catalogs', ['RXN-20', 'RXN-99', 'RXN-148']),
  // Build an agent: the developer's path; its other steps are the agents' and the arena's features.
  building('agent-template', 'build', 'template', ['RXN-102']),
  switched('creator-page', 'build', 'creator', 'creators', 'live', 'building', ['RXN-102']),
  switched('open-code', 'build', 'open-code', 'creators', 'live', 'building', ['RXN-102']),
  // Skills, the agent's memory and the skill passport: merged behind `RXN_SKILLS`; early once rxn.gg serves them at /v1.
  switched('skills', 'build', 'skills', 'skills', 'early', 'building', ['RXN-154']),
  // Fees
  // The company's own watch of the builder account and DefiLlama's listing: merged, on the bot's tick once
  // `RXN_BUILDER_WATCH=on`.
  // Hyperliquid's referral discount: the first entry's step signed by the person's own wallet, and the prize fund
  // on the Rewards page — merged behind `RXN_HL_REFERRAL` with a code; early once a deployment names both.
  switched('hl-referral', 'fees', 'hl-referral', 'hlReferral', 'early', 'building', ['RXN-232']),
  // Cashback on trades through RXN: merged behind `RXN_CASHBACK` with its first day; live once a deployment names both.
  switched('cashback', 'fees', 'cashback', 'cashback', 'live', 'building', ['RXN-278']),
  // Hyperliquid's order priority from the Scalp desk: a fee of the venue's, burned — described among the fees.
  switched('desk-priority', 'fees', 'priority', 'priority', 'live', 'building', ['RXN-184']),
  building('builder-share', 'fees', 'builder-share', ['RXN-182']),
  switched('builder-watch', 'fees', 'builder-watch', 'builderWatch', 'live', 'building', ['RXN-140']),
  // Security
  switched('rxn-key', 'security', 'key', 'trading', 'live', 'building', ['RXN-6']),
  // For partners
  switched('widgets', 'partners', 'widgets', 'embed', 'live', 'building', ['RXN-128']),
  // A page for each HIP-3 venue with markets that trade: merged, and on rxn.gg once `RXN_DEX=on`.
  switched('dex-pages', 'partners', 'dex-pages', 'dex', 'live', 'building', ['RXN-130']),
];

/** The feature's state on this deployment. */
export function stateOf(feature: Feature, flags: Readonly<Record<string, boolean>>): FeatureState {
  if (!feature.flag) return feature.state;
  if (!(feature.flag.name in flags)) throw new Error(`docs: no switch named ${feature.flag.name}`);
  if (!flags[feature.flag.name]) return feature.state;
  if (feature.unless) {
    if (!(feature.unless.name in flags)) throw new Error(`docs: no switch named ${feature.unless.name}`);
    if (flags[feature.unless.name]) return feature.unless.state;
  }
  return feature.flag.on;
}

/**
 * The state of a step that needs several features at once («Live» on the developer's path is an agent connected
 * to its creator's own account and the arena's Live table it is ranked in): the least ready of theirs, in the map's order
 * — the step is Live only when every one is. Null when one is not in the registry.
 */
export function leastReadyOf(ids: string | readonly string[], flags: Readonly<Record<string, boolean>>): FeatureState | null {
  let worst: FeatureState | null = null;
  for (const id of typeof ids === 'string' ? [ids] : ids) {
    const feature = FEATURES.find((f) => f.id === id);
    if (!feature) return null;
    const state = stateOf(feature, flags);
    if (worst === null || FEATURE_STATES.indexOf(state) > FEATURE_STATES.indexOf(worst)) worst = state;
  }
  return worst;
}

/**
 * «AI agents» as one state on the whole site: the state of running an agent (`run-agent`), the one /docs/agents
 * shows beside «Run an agent». rxn.gg/status says it for its «AI agents» line (`lib/company/model.ts` `agentsReading`)
 * and /roadmap beside its line — never «Open» on one page, «Building» on another (`lib/agents/agents-state.test.mjs`).
 */
export const AGENTS_FEATURE = 'run-agent';
export function agentsStateOf(flags: Readonly<Record<string, boolean>>): FeatureState {
  return stateOf(FEATURES.find((f) => f.id === AGENTS_FEATURE)!, flags);
}

/** The feature a chapter's part describes, if it describes one. */
export function featureAt(chapter: DocSection, anchor: string): Feature | undefined {
  return FEATURES.find((f) => f.chapter === chapter && f.anchor === anchor);
}

/** The features in one state on this deployment, in the list's order. */
export function featuresIn(state: FeatureState, flags: Readonly<Record<string, boolean>>): Feature[] {
  return FEATURES.filter((f) => stateOf(f, flags) === state);
}

export const isFeatureState = (value: unknown): value is FeatureState => typeof value === 'string' && (FEATURE_STATES as readonly string[]).includes(value);
