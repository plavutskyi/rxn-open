'use client';

import dynamic from 'next/dynamic';

/**
 * The one door to trading code — the wallet, the RXN key, the builder fee, the ticket, the chart's trading layer. Every
 * condition below is written out, not imported: `next.config.ts` always defines the variable («on» or «off», from
 * `RXN_PAUSED` — `lib/network.ts` `tradingOf`), so in a build that does not trade each is the constant `false` and the
 * bundler drops the branch together with its chunks. Such a build — rxn.gg's preview, or a paused mainnet — carries no
 * trading code at all and keeps «Trading opens soon».
 *
 * Nothing outside `components/trading/` imports trading code but through here (`tests/door.test.mjs`).
 */

/** Starts the wallet's discovery and follows the connected account; draws nothing. */
export const TradingRoot = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./Root'), { ssr: false }) : null;

/** The header's wallet: «Connect wallet», then the network and the account. */
export const WalletDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./WalletButton'), { ssr: false }) : null;
/** The terminal's connected wallet handed to the Community Cup's cards: its join and a winner's claim sign with it. */
export const CupSignerDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./CupSigner'), { ssr: false }) : null;

/** The ticket: the steps to turn trading on, then one market order. */
export const TradeDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./TradePanel'), { ssr: false }) : null;

/**
 * The new ticket: Long | Short, Market | Limit | More, the amount with its shares and the switches — in place of
 * the simple and the professional tickets, only where the build trades and names it (`RXN_TICKET2`).
 */
export const Trade2Door = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_TICKET2 === 'on' ? dynamic(() => import('./Trade2Panel'), { ssr: false }) : null;

/** Demo's TWAP with RXN's own choice: a build that trades, and its own switch (`RXN_OWN_ALGOS`). */
export const PracticeTwapDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on' ? dynamic(() => import('./PracticeTwap'), { ssr: false }) : null;

/** RXN's own TWAPs and trailing stops as the Bots cards, with their Stop: a build that trades, and their switch (`RXN_OWN_ALGOS`). */
export const OwnCardsDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on' ? dynamic(() => import('./OwnCards'), { ssr: false }) : null;

/** RXN's own algorithms running in Demo, handed to Demo's Bots tab with their Stop: the same build and switch. */
export const OwnRunsMirrorDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on' ? dynamic(() => import('./OwnRunsMirror'), { ssr: false }) : null;

/** The simple ticket's foot on the desk: the account's balance and «Deposit», or the line that connecting shows them. */
export const AccountFootDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./AccountFoot'), { ssr: false }) : null;

/** The chart with its trading layer: orders, the position, the ticket's draft, and what a click or a drag drafts. */
export const ChartDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./TradingChart'), { ssr: false }) : null;

/** A phone's strip of the open position on the market on screen, over Long and Short, with its Close. */
export const PhonePositionDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./PhonePosition'), { ssr: false }) : null;

/** A phone's count of the account's open positions on every market, beside its «Positions» tab. */
export const PhoneCountDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./PhoneCount'), { ssr: false }) : null;

/** A phone's card of the account's money at the top of Me's sheet: its value, «Deposit» and «Withdraw». */
export const PhoneMoneyDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./PhoneMoney'), { ssr: false }) : null;

/** The Bots page's live parts: what runs on the account, each with its Stop, and the live grid's start. */
export const BotsLiveDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./BotsLive'), { ssr: false }) : null;

/** Positions, orders, TWAPs, fills and «Panic»; with `account`, the phone's Account — the wallet above them. */
export const PositionsDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./Positions'), { ssr: false }) : null;

/**
 * The pro order books' live hand: what a book places, moves and cancels goes through the trading store, as the
 * terminal's own orders go; it draws nothing. Only where the build trades: elsewhere the books trade in Demo only.
 */
export const ProDomHandDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./ProDomHand'), { ssr: false }) : null;

/** The scalper's desk with its keys: Shift B / Shift S at the market, Shift C close, Shift X cancel — through the chart's hand. */
export const ScalpDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./ScalpKeysDesk'), { ssr: false }) : null;
/**
 * The desk of trading ladders' live hand (`RXN_DOM`): it stands once for the desk, outside every ladder's window, so a
 * ladder of its own window trades as the chart's market's does.
 */
export const ScalpDomDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_DOM === 'on' ? dynamic(() => import('./ScalpDom'), { ssr: false }) : null;

/** «Stream» beside the market: the connected account's overlay link for OBS — only where the build has the overlay (`RXN_STREAM`). */
export const StreamDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_STREAM === 'on' ? dynamic(() => import('./StreamButton'), { ssr: false }) : null;

/** The Journal: the connected account's receipts — what each ticket promised beside what filled. */
export const JournalDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./Journal'), { ssr: false }) : null;

/** The calendar's alerts: what is coming for the market on the desk and for every market held. */
export const AlertsDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./Alerts'), { ssr: false }) : null;

/** rxn.gg/desktop: the desktop app's ask — connect, sign — answered by the wallet in the person's browser. */
export const DesktopDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./DesktopAsk'), { ssr: false }) : null;

/** An outcome market's ticket: only where the build trades and its Predictions tab trades too (`RXN_PREDICTIONS=trade`). */
export const PredictionTicketDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade' ? dynamic(() => import('./PredictionTicket'), { ssr: false }) : null;

/**
 * Spot in the ticket: the spot pair's ticket, and «Perp · Spot» over the perp's — only where the build trades
 * and names it (`RXN_SPOT_TRADE`).
 */
export const SpotTicketDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_SPOT_TRADE === 'on' ? dynamic(() => import('./SpotTicket'), { ssr: false }) : null;
export const SpotSwitchDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_SPOT_TRADE === 'on' ? dynamic(() => import('./SpotSwitch'), { ssr: false }) : null;

/**
 * rxn.gg/spot: the spot pair's own ticket — Buy | Sell, Market | Limit, the amount with its shares, what you get
 * and the fee — only where the build trades spot (`RXN_SPOT_TRADE`); the page itself stands behind its server switch
 * (`lib/spot/switch.ts`).
 */
export const SpotPageDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_SPOT_TRADE === 'on' ? dynamic(() => import('./SpotPageTicket'), { ssr: false }) : null;

/**
 * rxn.gg/spot as the spot market (`RXN_SPOT_PRO`): the person's own account on it — the ticket with its first
 * steps, and under the chart the spot balances, orders, history and transfers — only where the build trades spot.
 */
export const SpotProDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_SPOT_TRADE === 'on' ? dynamic(() => import('./SpotProLive'), { ssr: false }) : null;

/**
 * «My rules»: the ticket's line, the portfolio's card and a phone's Me, each opening the one screen — only where
 * the build trades and names it (`RXN_PLAN`).
 */
export const RulesDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_PLAN === 'on' ? dynamic(() => import('./Rules'), { ssr: false }) : null;

/**
 * «Plan first» in the ticket: the trend's three lights beside Long and Short, and the plan card with the person's
 * own rules before the button — only where the build trades and names `RXN_PLAN`, as «My rules» does.
 */
export const LightsDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_PLAN === 'on' ? dynamic(() => import('./PlanLights'), { ssr: false }) : null;
export const PlanDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_PLAN === 'on' ? dynamic(() => import('./Plan'), { ssr: false }) : null;

/** The same rules for every order sent from outside the ticket — the book, the chart, a key, a flip: started with the trading screen. */
export const PlanKeeperDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_PLAN === 'on' ? dynamic(() => import('./PlanKeeper'), { ssr: false }) : null;

/** rxn.gg/bridge: Relay's swaps and bridges in the person's own wallets — only where the build offers the page (`RXN_BRIDGE`). */
export const BridgeDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_BRIDGE === 'on' ? dynamic(() => import('./Bridge'), { ssr: false }) : null;

/**
 * rxn.gg/autopilot: the person's bots on their account, «Stop all», the five steps — only where the build trades
 * and names it (`RXN_PILOT`), or names shadow (`RXN_SHADOW`): the same five steps ending in a paper executor.
 */
export const PilotDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && (process.env.NEXT_PUBLIC_RXN_PILOT === 'on' || process.env.NEXT_PUBLIC_RXN_SHADOW === 'on') ? dynamic(() => import('./Autopilot'), { ssr: false }) : null;

/**
 * «Follow»: the follower's signature and start, and their copies' cards with a leader's own «Copyable» — only
 * where the build trades and names `RXN_FOLLOW` and the autopilot's `RXN_PILOT`: a copy runs where the autopilot drives (the desktop app).
 */
export const FollowSignDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_FOLLOW === 'on' && process.env.NEXT_PUBLIC_RXN_PILOT === 'on' ? dynamic(() => import('./FollowSign'), { ssr: false }) : null;
export const FollowRunsDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_FOLLOW === 'on' && process.env.NEXT_PUBLIC_RXN_PILOT === 'on' ? dynamic(() => import('./FollowRuns'), { ssr: false }) : null;

/** rxn.gg/agents/connect: the person's own agent by its key's address — the key approved, its limits signed, its keys listed. */
export const AgentConnectDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./AgentConnect'), { ssr: false }) : null;

/** An AGG event's sign-in and order: the person's wallet signs AGG's sign-in; the order is the person's own click on Review. */
export const AggTradeDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./AggTrade'), { ssr: false }) : null;

/** The person's own Polymarket wallet on «Mine»: what it holds and «Withdraw» to their own wallet on Polygon. */
export const PolyWalletDoor = process.env.NEXT_PUBLIC_RXN_TRADING === 'on' ? dynamic(() => import('./PolyWallet'), { ssr: false }) : null;

/** Direct Polymarket Protocol V2 ticket: live quote in read mode, full gasless V2 execution in trade mode. */
export const PolymarketTicketDoor =
  process.env.NEXT_PUBLIC_RXN_TRADING === 'on' &&
  (process.env.NEXT_PUBLIC_RXN_PREDICT_POLYMARKET === 'read' || process.env.NEXT_PUBLIC_RXN_PREDICT_POLYMARKET === 'trade')
    ? dynamic(() => import('./PolymarketTicket'), { ssr: false })
    : null;
