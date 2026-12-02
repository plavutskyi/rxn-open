import { create } from 'zustand';
import { AGENT_NAME } from '../../engine/agent-key.ts';
import type { Cloid } from '../../engine/actions.ts';
import { offersOneBalance } from '../../engine/dex-money.ts';
import { dexOfCoin } from '../../engine/dexes.ts';
import { VaultReadError } from '../../engine/key-vault.ts';
import { newOperationId } from '../../engine/intent.ts';
import { RYNTRA_PERP_FEE_TENTHS_BPS } from '../../engine/market.ts';
import { BUILDER_ADDRESS } from '../docs.ts';
import { formatPrice, oracleOf } from '../market/hyperliquid.ts';
import { DAY_LIMIT, ONE_FEED, OUTCOME_BUY_FEE, PREDICTIONS, PRIORITY, SPOT_TRADE, VENUE_RULES } from '../network.ts';
import { hlFetch, hlFetchTick } from '../market/info.ts';
import { useSpot } from '../spot/store.ts';
import { priorityAnswered, priorityGoing, priorityInPlay, startPriorityFeed, ticketUsd, type PriorityAhead, type PriorityFeedDeps } from './priority-feed.ts';
import { onTwaps } from '../market/account-stream.ts';
import { followTrading, noteVenueRead, streamedAccountAt, twapsOnStream, watchAccountStream, withStreamedTwaps } from './account-stream.ts';
import { actionsSent, info, ownRequests } from './venue.ts';
import { useReceipts } from '../portfolio/receipts.ts';
import { useMarket } from '../market/store.ts';
import { chartFeed } from '../chart/feed.ts';
import { orderStarting } from '../speed/meter.ts';
import type { Eip1193 } from '../wallet/providers.ts';
import {
  dexAccountOf,
  readAccountAt,
  readApprovals,
  readDexAccount,
  readDexesHolding,
  fillsOfRead,
  readNewFills,
  readMarkets,
  readOutcomeHoldings,
  readOutcomeOrders,
  readMode,
  readOpenOrders,
  readSpot,
  readSpotPrices,
  readStanding,
  readTokenNames,
  readTwaps,
  collateralEntries,
  collateralOf,
  takeCollateral,
  USDC_TOKEN,
  type Approvals,
  type SpotState,
  type DexAccount,
  type PerpAccount,
  type AccountFill,
  type FillsRead,
  type PerpMarket,
  type ReadFor,
  type PerpOrder,
  type Profile,
  type TradeMarket,
  type TwapView,
} from './account.ts';
import type { SpotFill } from '../../engine/desk-risk.ts';
import { approveBuilder, approveKey, KEY_CHANGED_STORE, turnOff, type Outcome } from './approvals.ts';
import { venueIo } from './io.ts';
import { agentEndsAt, agentReady, agentReplaced, browserKeyHome, keyDaysChosen, loadAgent, rememberKeyDays, saveAgent, type KeyDays, type StoredAgent } from './key.ts';
import { forgetKeptAccount, keepAccount, keepMarkets, readKeptAccount, readKeptMarkets, type KeptAccount } from './kept-account.ts';
import { orderBuilder } from './order.ts';
import { livePromise, passiveRequest, sendWithPromise } from './promise.ts';
import { withRunNote } from '../portfolio/algo-runs.ts';
import { pressOf, scaleNoted, twapNoted, watchTwaps } from './algo-watch.ts';
import { builderRides, createTradeTools, exitId, guardOwed, guardPlan, guardViews, heldTerms, isGuardCloid, withTwapIds, type BuilderStanding, type DepthBook, type KnownTwap, type TradeTools } from './tools/index.ts';
import { heldOf } from './tools/day.ts';
import { UNANSWERED } from './tools/tools.ts';
import { GUARD_STORE, GuardPace, guardChoices, guardWanted, rememberGuard, type GuardChoices } from './guards.ts';
import { dayLimitFor } from './day-limit-kept.ts';
import type { BreakevenOrderRequest, ExitLadderRequest, OrderRequest, PanicOutcome, ScaleRequest, ToolOutcome, TrailingRequest, TwapOutcome, TwapRequest } from './tools/types.ts';
import { budgetWords, maySpend } from './algo/budget.ts';
import { moveBetween, moveLanded, moveToSpot, setOneBalance } from './transfer.ts';
import { marginDecides, mergeAccounts } from './unified.ts';
import { accountWorth } from '../../engine/account-worth.ts';
import type { OutcomeHoldings, OutcomeQuote, OutcomeRequest } from './tools/outcome.ts';
import type { SpotLive, SpotOutcome } from './tools/spot.ts';
import type { SpotRequest } from '../../engine/spot-order.ts';
import { marketWord, notSentWords, outcomeTradeWords, outcomeWords, problemWords, refusalWords, say, withRulesWords, type ToolAct } from './words.ts';
import { sharesHeldWords } from './shares-words.ts';
import { consentMissing } from './form.ts';
import { useForm } from './form-store.ts';

/**
 * Trading on the page, for the connected wallet: what the server says (the builder, the switch), what Hyperliquid says
 * (the account, its approvals, its open orders, its TWAPs, its fills), the key this browser keeps, and the person's
 * steps — turn trading on (the key, then the builder's ceiling: one or two signatures in the wallet), «Turn off», and
 * every trade through the trade tools (`tools/`): an order, a cancel, a move, a close, TP/SL on a position, margin, a
 * TWAP and «Panic». The tools are the same an agent will call; this store only gives them the key and the reads.
 *
 * The Guard: after every read of the account the page keeps each wanted market's Guard where it belongs — placed,
 * moved with the liquidation price, resized with the position — through the same tools, with the RXN key in this
 * browser; one keeper per browser (Web Locks), and after a refusal a longer wait for that market (`guards.ts`). Which
 * markets are wanted is the person's choice on this device; a market never chosen follows `GUARD.defaultOn`.
 *
 * Reads are paced to Hyperliquid's weights (`account.ts`): the balance and the open orders every five seconds while the
 * page is in view; whether the account exists and its rates once per wallet (and once more when money arrives); the
 * approvals once and after each approval; the fills once, then only what is new after each trade and when what is held
 * changed (20, not 20 and one more for each 20 of the newest 2 000) — or the day limit's own read of them, one
 * read for both, waited for while an algorithm paces it; the TWAPs once, after each TWAP action
 * and every half minute while one runs. Markets' ids and lots are read once in five minutes; their prices are the live
 * market data's. What failed to read is read again on the next tick; the server's word every five minutes and at every
 * order.
 *
 * HIP-3: a market of a HIP-3 dex («xyz:TSLA») trades on that dex's own margin. The page reads the dexes it trades
 * — Hyperliquid's own and each HIP-3 dex a ticket opened (`watch`, kept in this browser) — each with its account and,
 * while it holds money or orders, its open orders. `accounts` has each dex's account; `account` is all of them together
 * (every position; the dollars summed) for the account's facts and «Panic».
 */

export type Config = Readonly<{
  /** `RXN_PAUSED=close` on the server (or the engine's `1`): no new key, no new order — a close and «Turn off» still work. */
  open: boolean;
  builder: string | null;
  builderState: string;
  /** When the page read it (ms). */
  at: number;
}>;

export type Busy = null | 'key' | 'builder' | 'off' | 'order' | 'twap' | 'panic';

/** What the person's wallet is being asked, one at a time: a move of money or the account's mode. */
export type Signing = null | 'move' | 'mode';

/** Where one window tells the others that the account's mode changed: its balances read another way from then on. */
export const MODE_CHANGED_STORE = 'rxn.key.mode.v1';

/** Where the person stands: no account on Hyperliquid yet; trading paused; trading off; on but RXN's fee not approved; ready. */
export type Access = 'loading' | 'unfunded' | 'listed' | 'paused' | 'off' | 'replaced' | 'fee' | 'ready';

/** An open order the page is changing now: its line waits for Hyperliquid. */
export type Pending = 'cancelling' | 'sent';

type State = {
  owner: string | null;
  config: Config | null;
  listed: boolean;
  profile: Profile | null;
  /** The HIP-3 dexes the page trades beside Hyperliquid's own perps («xyz»). */
  dexes: readonly string[];
  /** Each dex's account, by its short name: «» — Hyperliquid's own; a unified account's with its token in spot (`unifiedDex`). */
  accounts: Readonly<Record<string, DexAccount>> | null;
  /** Every dex's account together: all positions, the dollars summed. */
  account: PerpAccount | null;
  /**
   * The account's spot balances as last read: a unified account's margin, and a standard account's money beside its
   * perps — a sale for USDC lands there. Read with the dexes; null until read.
   */
  spot: SpotState | null;
  /** Each spot token's price in USDC (`engine/account-worth.ts`), read while the account holds a token that needs one. */
  spotPrices: ReadonlyMap<number, number> | null;
  /** Open orders of every dex read. */
  orders: readonly PerpOrder[] | null;
  twaps: readonly TwapView[] | null;
  fills: readonly AccountFill[] | null;
  /** The spot pairs' fills of the same reads: what the pro desk's day counts beside the perpetuals'; null before the first read. */
  spotFills: readonly SpotFill[] | null;
  markets: readonly TradeMarket[] | null;
  agent: StoredAgent | null;
  /** The vault could not be read: never answered as «no key», so no new key is made over one that may be there. */
  vaultError: boolean;
  days: KeyDays;
  busy: Busy;
  /**
   * The wallet is open on a move or on the mode. Apart from `busy` on purpose: a wallet may stay open for as long
   * as the person leaves it, and an order, a close and the Guard never wait on it. Only a second such ask does.
   */
  signing: Signing;
  /** Exits under way, by market: `close:BTC`, `tpsl:BTC` — each waits only for itself. */
  working: Readonly<Record<string, true>>;
  pending: Readonly<Record<number, Pending>>;
  /** One-click trading from the chart and the book: no Review before an order. Off on every page load. */
  armed: boolean;
  /** Which wallet signature of «Enable trading» is open: 1 of 2, 2 of 2. */
  step: Readonly<{ at: number; of: number }> | null;
  /** The page waits out Hyperliquid's settling of this browser's last key change before asking the wallet. */
  settling: boolean;
  /**
   * The last word on a step or a trade, and the market it speaks of when it speaks of one. `warn` — a trade that went with
   * a warning beside it: said as one, not as good news and not as a refusal.
   */
  note: Readonly<{ text: string; ok: boolean; coin?: string; warn?: true }> | null;
  /** The spot balance and outcome shares (HIP-4): read while the Predictions tab is open and after its trades. */
  outcomes: OutcomeHoldings | null;
  /**
   * When the last move to spot left the page, taken or not answered (`toSpot`): for a while after it the ticket offers no
   * second move — Hyperliquid's reads may lag its answer, and a stale balance must never ask for the same dollars twice.
   */
  movedAt: number | null;
  /**
   * When the account's positions and orders were last read, on this machine's clock (null — not yet): the desk's limits
   * count the day only from a read this fresh — a hidden tab's clock reads nothing.
   */
  accountsAt: number | null;
  /** Whether that move was taken (true) or not answered (false). */
  movedOk: boolean | null;
  /** The account's resting orders on outcome markets — kept apart from the perps' `orders`. */
  outcomeOrders: readonly PerpOrder[] | null;
  /** The person's Guard choices on this device, by market. */
  guards: GuardChoices;
  /** Why the keeper could not set a market's Guard — said on its position, never as the page's note. */
  guardWords: Readonly<Record<string, string>>;
  /**
   * How many first reads of this wallet's account failed in a row: after a few the Seeker's steps say the account
   * could not be read, with a way to try again (`lib/wallet/solana/money.ts`). Nought once it is read, and for a new wallet.
   */
  startMisses: number;
  follow(owner: string | null): void;
  /**
   * The first read of this wallet tried again now, past its wait — a person's press where the account could not be read.
   * Nothing once it is read; a read under way is the one waited on.
   */
  readAgain(): Promise<void>;
  /** The market on screen is on this dex: a HIP-3 dex is traded from now on — its markets, account and orders read. */
  watch(dex: string): void;
  /** The venue's list of markets read now, with no wallet in: the ticket stands whole before one. */
  list(): void;
  setDays(days: number): void;
  setArmed(on: boolean): void;
  /** A word from the chart or the book that never reached the tools (a refusal before anything is signed); `coin` — the market it speaks of. */
  tell(text: string, ok?: boolean, coin?: string): void;
  /** A trade that went, with a warning to say beside it (the safety catch's): neither good news nor a refusal. */
  caution(text: string, coin?: string): void;
  enable(provider: Eip1193): Promise<void>;
  /** A working key in its last day: a new one for the days chosen, from its quiet line — the working key trades on until Hyperliquid takes the new one. */
  renew(provider: Eip1193): Promise<void>;
  off(provider: Eip1193): Promise<void>;
  /** Dollars from the perps to spot, signed by the wallet — what an outcome buy lacks in spot (`transfer.ts`). */
  toSpot(provider: Eip1193, usd: number): Promise<boolean>;
  /** Money between the account's own balances, signed by the wallet: what a market's ticket offers. `names` — both balances as the ticket says them. */
  moveMoney(provider: Eip1193, move: Readonly<{ from: string; to: string; token: string; cents: number; names: Readonly<{ from: string; to: string }> }>): Promise<boolean>;
  /** The whole account to one balance, signed by the wallet, on the person's word alone. */
  oneBalance(provider: Eip1193): Promise<boolean>;
  /**
   * Whether the margin the page holds may decide anything now: read under the mode Hyperliquid has at this moment, and
   * not just after a change. Asked before something is stopped for want of margin. False when the mode did not answer.
   */
  marginSure(): Promise<boolean>;
  /** `rest` — the smart order's Passive: the top it was pressed on; the tools price it from there (`placeOrder`). */
  /**
   * `priorityPx` — the price the order's review counted the Scalp desk's priority fee at: the fee written down is
   * counted at it too; `priorityReview` — what that review showed of the priority (null — none in play): the order never
   * leaves with more.
   */
  /**
   * `alone` — the order holds a lock of its own instead of the page's one: the pro order book's limits go side by side
   * (a second limit never waits for the first), and Panic or an open wallet still stops them.
   */
  place(request: OrderRequest, live?: Readonly<{ book?: DepthBook | null; priceAgeMs?: number | null; id?: `0x${string}`; rest?: Readonly<{ bid: number; ask: number }>; priorityPx?: number | null; priorityReview?: PriorityAhead | null; alone?: boolean }>): Promise<ToolOutcome | null>;
  /** Read the spot balance, the outcome shares and the outcome orders now (the Predictions tab). */
  readOutcomes(): Promise<void>;
  /** Spot: the spot balance read now — the outcome markets' reader, without their orders. */
  readSpotBalances(): Promise<void>;
  /** Buy or sell a perp's spot pair — the trade tools' `placeSpot`; the line after it, in the ticket's own words (`words`), stands on the perp's market (`perp`). */
  placeSpot(request: SpotRequest, live: SpotLive & Readonly<{ perp: string; words: (outcome: SpotOutcome) => string; alone?: boolean }>): Promise<SpotOutcome | null>;
  /** Cancel a resting spot order by Hyperliquid's id. */
  /** A resting spot order cancelled — or, with `more`, several of the pair's in one action (the pro order book's batch). */
  cancelSpot(request: Readonly<{ coin: string; asset: number; oid: number; perp: string; more?: readonly number[] }>): Promise<ToolOutcome | null>;
  /** Cancel a resting outcome order by Hyperliquid's id; `coin` — its side's `#` coin. */
  cancelOutcome(coin: string, oid: number): Promise<ToolOutcome | null>;
  /** A trade in an outcome market: buy Yes or No, or sell shares held — the trade tools' `placeOutcome`. `label` names the side in the line after it. */
  placeOutcome(request: OutcomeRequest, live: Readonly<{ quote: string; feeScale: number | null; label: string; book?: DepthBook | null; priceAgeMs?: number | null }>): Promise<(ToolOutcome & Readonly<{ quote: OutcomeQuote | null }>) | null>;
  cancel(coin: string, oid: number): Promise<ToolOutcome | null>;
  modify(coin: string, oid: number, price: number): Promise<ToolOutcome | null>;
  /** The market's position closed at the market, reduce-only: a share of it, or (`limit`) at most that many coins and only on that side. */
  close(coin: string, share?: number, limit?: Readonly<{ coins: number; side: 'long' | 'short' }>): Promise<ToolOutcome | null>;
  positionTpsl(coin: string, tp: number | null, sl: number | null): Promise<ToolOutcome | null>;
  /** The Guard of a market on or off — remembered for the market, set on its position at once when there is one. */
  setGuard(coin: string, on: boolean): Promise<ToolOutcome | null>;
  /** Dollars into (above zero) or out of an isolated position's margin. */
  margin(coin: string, usd: number): Promise<ToolOutcome | null>;
  twap(request: TwapRequest): Promise<TwapOutcome | null>;
  stopTwap(coin: string, twapId: number): Promise<TwapOutcome | null>;
  panic(): Promise<PanicOutcome | null>;
  /**
   * The page's one lock for a new order or a TWAP (`busy`) taken now, for what sends its order later (a chase's start,
   * `algo/store.ts`): the mark of this take. Asked only while `busy` is free.
   */
  takeLock(lock: 'order' | 'twap'): number;
  /** Lets go of the lock the take with this mark holds — nothing once a Panic took it, or another take after that. */
  freeLock(mark: number): void;
  /** The trade tools for this wallet and its key — what RXN's algorithms run on (`algo/store.ts`); null while the key is not here. */
  tools(): TradeTools | null;
  /**
   * Read the account and orders again now, as after a trade: true once both came back (Hyperliquid's own dex) — false
   * when the read failed, or was for another wallet: what is shown stays as read before, and is not taken for fresh.
   */
  reread(): Promise<boolean>;
  /** Whether trading is open by the server's word, read again at most every few seconds — an algorithm asks before an order that may open. */
  isOpen(): Promise<boolean | null>;
  /** A ladder of post-only limits, within the address's request budget. */
  scale(request: ScaleRequest, live?: Readonly<{ book?: DepthBook | null }>): Promise<ToolOutcome | null>;
  /** Hyperliquid's trailing stop on the whole position. */
  trailing(request: TrailingRequest): Promise<ToolOutcome | null>;
  /** TP or SL in parts on the whole position. */
  ladder(request: ExitLadderRequest): Promise<ToolOutcome | null>;
  /** The stop-loss to breakeven. */
  breakeven(coin: string): Promise<ToolOutcome | null>;
  /** One trade's own stop to the breakeven of the trade's own entry: that order, nothing else. */
  breakevenOrder(request: BreakevenOrderRequest): Promise<ToolOutcome | null>;
  /** The position turned round at the market: the other side, twice its size. */
  flip(coin: string): Promise<ToolOutcome | null>;
  /** The market's open orders cancelled (with `keepExits`, but those guarding the position). */
  /** Every order of a market but the Guard, in one action; `only` — just these of them (what a question listed). */
  cancelMarket(coin: string, keepExits: boolean, only?: readonly number[]): Promise<ToolOutcome | null>;
};

const CONFIG_EVERY_MS = 5 * 60_000;
/** How old the server's word may be when an algorithm asks whether trading is open. */
const OPEN_FRESH_MS = 3_000;
/** Where the account keeps its margin is read again this often, on its own clock — a trade's fresh config does not put it off. */
const MODE_EVERY_MS = 5 * 60_000;
const MARKETS_EVERY_MS = 5 * 60_000;
const TICK_MS = 5_000;
const TWAPS_EVERY_MS = 30_000;
/** Fills a change of what is held calls for, when the read failed: this long before the next try. */
const FILLS_RETRY_MS = 15_000;
/** The HIP-3 dexes this browser traded: read again on the next visit, so a position there is never out of sight. */
const DEXES_STORE = 'rxn.dexes.v1';
const DEX_NAME = /^[a-z0-9]{1,16}$/;
/** At most this many HIP-3 dexes are kept; past it the oldest one holding nothing makes room — never one holding money. */
const DEXES_KEPT = 16;
/** A HIP-3 dex holding nothing is read again only this often: a dozen idle dexes would otherwise cost a fifth of the weight. */
const IDLE_DEX_EVERY_MS = 30_000;
/**
 * A standard account's spot — its money beside the perps — is read this often on the clock, and on the next read after
 * any action of this page (a sale for USDC, a transfer): its value says the change within a tick.
 */
const SPOT_EVERY_MS = 30_000;
/**
 * Hyperliquid's spot balance can trail a fill or a cancel by a moment: the read right after an order may still show what
 * was held before it. Two more reads soon after, so a next order by share counts on what is held now, not 15 s on.
 */
const SPOT_SETTLE_READS_MS = [1_500, 4_000] as const;
/** The coins held in spot, the dollars aside: a spot trade always moves a coin's; null before spot was read. */
const spotCoinsKey = (spot: SpotState | null): string | null =>
  spot
    ? [...spot.balances]
        .filter(([token]) => token !== USDC_TOKEN)
        .map(([token, balance]) => `${token}:${balance.total}`)
        .sort()
        .join('|')
    : null;
/** The spot tokens' prices (weight 20) are read this often while the account holds a token its value needs one for. */
const PRICES_EVERY_MS = 60_000;

/**
 * What the account is worth (`engine/account-worth.ts`) — «Account value» in the account's window, on the desk's ticket
 * foot and on a phone's first screen: every dex's perps and the spot at its prices, a standard account's dollars on spot
 * among them. Null before the account was read.
 */
export function accountValueOf(state: Pick<State, 'accounts' | 'spot' | 'spotPrices'>): number | null {
  if (!state.accounts) return null;
  const dexes = Object.entries(state.accounts);
  /* The tokens a dex settles in count at a dollar, as its margin always did: USDC, and each dex's own collateral. */
  const dollars = [USDC_TOKEN, ...dexes.map(([dex, account]) => account.unified?.token ?? collateralOf(dex)).filter((token): token is number => token !== null)];
  return accountWorth({ dexes: dexes.map(([, account]) => account), spot: state.spot ? [...state.spot.balances.values()] : null, dollars, prices: state.spotPrices }).value;
}

function rememberedDexes(): readonly string[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(DEXES_STORE) ?? '[]');
    return Array.isArray(list) ? [...new Set(list.filter((dex): dex is string => typeof dex === 'string' && DEX_NAME.test(dex)))] : [];
  } catch {
    return [];
  }
}

/** A HIP-3 dex's account holds nothing: no money, no position — a unified account's, nothing of the dex's own. */
const idle = (account: DexAccount | undefined | null) => !!account && (account.unified ? account.unified.own : account.accountValue) <= 0 && account.positions.length === 0;

/**
 * The book the page holds for a market now, as the ticket's line reads it — what an order sent without the ticket's book
 * (a click on the book) is priced on. Only a book already held: a look starts no subscription. Null when the page
 * holds none: then no full price is promised.
 */
function heldBook(coin: string): (DepthBook & { time?: number }) | null {
  try {
    return chartFeed().peekBook?.(coin, 'full')?.book ?? null;
  } catch {
    return null;
  }
}

/** The dexes kept once `added` join: past the limit, the oldest idle ones go first — a dex holding money is never dropped. */
export function keptDexes(dexes: readonly string[], added: readonly string[], accounts: Readonly<Record<string, DexAccount>> | null): readonly string[] {
  const list = [...new Set([...dexes, ...added].filter((dex) => DEX_NAME.test(dex)))];
  while (list.length > DEXES_KEPT) {
    const drop = list.findIndex((dex) => !added.includes(dex) && idle(accounts?.[dex]));
    if (drop < 0) break;
    list.splice(drop, 1);
  }
  return list;
}

function rememberDexes(dexes: readonly string[]): void {
  try {
    window.localStorage.setItem(DEXES_STORE, JSON.stringify(dexes));
  } catch {
    /* Kept for this visit only. */
  }
}

export { mergeAccounts };

/** The account of the dex a coin trades on. */
export function accountFor(accounts: Readonly<Record<string, DexAccount>> | null, coin: string): DexAccount | null {
  return accounts?.[dexOfCoin(coin)] ?? null;
}

/**
 * After a first read that failed, the next waits longer each time: Hyperliquid's weight may be what ran out. The first
 * tries again soon: a wallet just connected waits on this read — the Seeker's steps say «reading your account»
 * until it lands — and the read that failed most often waited out a minute the page's own lists had filled, which a
 * moment later has room again. Only after that does the wait grow to the half minute and the minute it always had.
 */
export const START_AGAIN_MS: readonly number[] = [2_000, 5_000, 15_000, 30_000, 60_000];

/** How long the first read waits after this many failures in a row (one and on). */
export const startAgainMs = (failures: number): number => START_AGAIN_MS[Math.min(Math.max(failures, 1), START_AGAIN_MS.length) - 1]!;
const PAUSED_WORDS = () => say('store.paused');
/** The Guard's line when Hyperliquid did not answer the keeper's reading. */
const SILENT_GUARD = () => say('store.guardSilent');
const SILENT_WORDS = () => say('store.silent');

async function readConfig(): Promise<Config> {
  const response = await fetch('/api/trading?op=config', { cache: 'no-store' });
  if (!response.ok) throw new Error(String(response.status));
  const body = (await response.json()) as { open?: unknown; builder?: { address?: unknown } | null; builderState?: unknown };
  const address = typeof body.builder?.address === 'string' ? body.builder.address : null;
  return { open: body.open === true, builder: address, builderState: typeof body.builderState === 'string' ? body.builderState : 'UNKNOWN', at: Date.now() };
}

/** The OFAC check of the address, by the server: listed or not — never a country. Unknown is not listed. */
async function readListed(address: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/trading?op=screen&address=${address.toLowerCase()}`, { cache: 'no-store' });
    const body = response.ok ? ((await response.json()) as { clear?: unknown }) : null;
    return body?.clear === false;
  } catch {
    return false;
  }
}

/** Where the person stands, from what is read. */
export function accessOf(state: Pick<State, 'owner' | 'config' | 'listed' | 'profile' | 'agent'>, now: number = Date.now()): Access {
  if (!state.owner || !state.config || !state.profile) return 'loading';
  if (state.listed) return 'listed';
  if (!state.profile.exists) return 'unfunded';
  if (!state.config.open) return 'paused';
  if (!agentReady(state.agent, state.profile.agents, now)) return agentReplaced(state.agent, state.profile.agents, now) ? 'replaced' : 'off';
  if (state.config.builder && orderBuilder(state.config.builder, state.profile.builderApproved) === null) return 'fee';
  return 'ready';
}

/** When the key here ends, as the account approved it, or null. */
export function keyEndsAt(state: Pick<State, 'profile' | 'agent'>): number | null {
  return state.profile ? agentEndsAt(state.agent, state.profile.agents) : null;
}

/** The approvals as they stand once a step was taken — what Hyperliquid will list in a moment. */
export function afterStep(approvals: Approvals, step: Readonly<{ key: StoredAgent } | { fee: true } | { off: true }>): Approvals {
  if ('key' in step) {
    const others = approvals.agents.filter((agent) => agent.name !== AGENT_NAME);
    return { ...approvals, agents: [...others, { name: AGENT_NAME, address: step.key.address, validUntil: step.key.validUntil }] };
  }
  if ('fee' in step) return { ...approvals, builderApproved: Math.max(approvals.builderApproved ?? 0, RYNTRA_PERP_FEE_TENTHS_BPS) };
  return { ...approvals, agents: approvals.agents.filter((agent) => agent.name !== AGENT_NAME) };
}

/** RXN's builder as it stands for the account: the server's paid builder and the ceiling the person approved. */
export function builderStanding(config: Config | null, profile: Profile | null): BuilderStanding {
  return config?.builder && profile ? { address: config.builder, approvedTenths: profile.builderApproved ?? 0 } : null;
}

/** A market as an order names it, with the live market data's prices laid over the venue's list where it has them. */
export function liveMarket<M extends PerpMarket>(market: M, ctx: Readonly<{ markPx: number; midPx: number | null; oraclePx: number; oracleMissing?: true; funding: number }> | undefined): M {
  if (!ctx) return market;
  // The venue's oracle or none — never the mark the day keeps in its place (`oracleOf`).
  return { ...market, mark: ctx.markPx, mid: ctx.midPx ?? ctx.markPx, oracle: oracleOf(ctx), fundingHourly: ctx.funding };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The TWAPs this browser started, by account: Hyperliquid says a TWAP's id only when it starts (its history does not), so
 * the page keeps it — to show «Stop» on a running one after a reload, and for «Panic» to stop it. A week at most.
 */
const TWAPS_STORE = 'rxn.twaps.v1';
const TWAPS_KEPT_MS = 7 * 86_400_000;

function knownTwaps(owner: string): readonly KnownTwap[] {
  try {
    const all = JSON.parse(window.localStorage.getItem(TWAPS_STORE) ?? '{}') as Record<string, KnownTwap[]>;
    const list = Array.isArray(all[owner]) ? all[owner] : [];
    return list.filter((t) => typeof t?.twapId === 'number' && Date.now() - t.at < TWAPS_KEPT_MS);
  } catch {
    return [];
  }
}

/**
 * The ids of the TWAPs RXN started for this account on this device and kept — what the bots' «Stop all» of the desktop app
 * may cancel (`lib/pilot/desktop.ts` `twapsToStop`), by the account as this store names it; a TWAP started
 * anywhere else is not among them.
 */
export function rxnTwapIds(owner: string): ReadonlySet<number> {
  return new Set(knownTwaps(owner).map((t) => t.twapId));
}

function rememberTwap(owner: string, twap: KnownTwap): void {
  try {
    const all = JSON.parse(window.localStorage.getItem(TWAPS_STORE) ?? '{}') as Record<string, KnownTwap[]>;
    all[owner] = [...knownTwaps(owner).filter((t) => t.twapId !== twap.twapId), twap].slice(-20);
    window.localStorage.setItem(TWAPS_STORE, JSON.stringify(all));
  } catch {
    /* Kept for this visit only: the history still shows it; «Stop» needs its id. */
  }
}

/** The dexes where a TWAP executed more since the read before: its slices filled on Hyperliquid. */
export function twapsFilled(before: readonly TwapView[] | null, after: readonly TwapView[] | null): readonly string[] {
  const was = new Map((before ?? []).map((t) => [`${t.coin}|${t.startedAt}|${t.side}`, t.executed]));
  return [...new Set((after ?? []).filter((t) => t.executed > (was.get(`${t.coin}|${t.startedAt}|${t.side}`) ?? 0)).map((t) => dexOfCoin(t.coin)))];
}

/** The account's TWAPs with the ids this browser knows. */
async function readKnownTwaps(owner: string): Promise<readonly TwapView[]> {
  return withTwapIds(await readTwaps(owner), knownTwaps(owner));
}

let timer: ReturnType<typeof setInterval> | null = null;
/** The feed of the Scalp desk's priority switch, once the store stands; null in a build without it. */
let priorityFeed: ReturnType<typeof startPriorityFeed> | null = null;
/** A market's price now as an order at the market is weighed: its mid, its mark, or what the socket last said. */
const priceNow = (coin: string): number | null => {
  const market = useMarket.getState();
  return market.ctx[coin]?.midPx ?? market.ctx[coin]?.markPx ?? market.mids[coin] ?? null;
};
let unlistenTabs: (() => void) | null = null;
let generation = 0;
/** The first read for a wallet: one at a time, and after a failure not again before `startAgainAt`. */
let starting: Promise<void> | null = null;
let startFailures = 0;
let startAgainAt = 0;
let marketsAt = 0;
/** When the last read of the list of markets began: the day limit's whole read keeps a minute from it (`dayQuiet`). */
let marketsStartedAt = 0;
/** How far from the page's read of the list of markets the day limit's whole read keeps: Hyperliquid weighs by the minute. */
const QUIET_MS = 60_000;
/** The dexes the list of markets was read for: a dex added since makes it read again. */
let marketsFor = '';
/** When each idle HIP-3 dex was last read, and when each dex's orders were. */
const idleReadAt = new Map<string, number>();
/** The dex of the market on screen: read every tick, idle or not — USDC moved to it on Hyperliquid shows within seconds. */
let focus = '';
const ordersReadAt = new Map<string, number>();
/** One read of the markets at a time; after a failed one, the list read before stands half a minute. */
let marketsReading: Readonly<{ key: string; read: Promise<readonly TradeMarket[]> }> | null = null;
let marketsFailedAt = 0;
const MARKETS_AGAIN_MS = 30_000;
/** A dex whose markets did not come is asked again this much later: a dex gone from the venue's list costs little. */
const MISSING_DEX_AGAIN_MS = 120_000;
let twapsAt = 0;
/** When the account's mode was last read (the start reads it with the standing). */
let modeReadAt = 0;
/** When the account's mode was last seen to change, here or in another window: its margin says nothing for a while after. */
let modeChangedAt = 0;
let tools: { key: string; tools: TradeTools } | null = null;
/**
 * The account an order with the desk's priority was weighed on, read by `place()` the very way the trade tools
 * read it — lent to the tools' one read of it as that order goes, so its fee and the order stand on the same read: the
 * position's leverage the fee is counted at is the one the order is sized at. Taken by the next read of the tools, whoever
 * asks; it stands only for that owner and dex and while no action of this page went since it was asked for. Null — none.
 */
let lentAccount: Readonly<{ owner: string; dex: string; account: DexAccount; actions: number }> | null = null;
const takeLent = (owner: string, dex: string): DexAccount | null => {
  const lent = lentAccount;
  lentAccount = null;
  return lent && lent.owner === owner && lent.dex === dex && lent.actions === actionsSent() ? lent.account : null;
};
/** When the page last read its dexes' accounts: the day limit's look takes them for its own while fresh. */
let accountsAt = 0;
/** When a standard account's spot was last read, and the count of the page's actions then (`SPOT_EVERY_MS`). */
let spotReadAt = 0;
let spotActions = -1;
/** When the spot tokens' prices were last asked for (`PRICES_EVERY_MS`). */
let pricesAt = 0;
let keeping = false;
const pace = new GuardPace();

/** One keeper per browser: the other tabs leave the Guards to it. Without Web Locks, this tab keeps them. */
async function alone(run: () => Promise<void>): Promise<void> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks) return run();
  await locks.request('rxn.guard.keeper', { ifAvailable: true }, async (lock) => {
    if (lock) await run();
  });
}

export const useTrading = create<State>((set, get) => {
  const mine = (owner: string, at: number) => get().owner === owner && generation === at;

  const dexKey = () => get().dexes.join(',');

  /**
   * The venue's list of markets — ids and lots, every dex traded — read once in five minutes and when a dex joins; prices
   * from the live market data. One read at a time; after a failure the list read before stands half a minute, and a dex
   * whose markets did not come is asked again half a minute later.
   */
  const markets = async (): Promise<readonly TradeMarket[]> => {
    const listed = get().markets;
    const key = dexKey();
    const due = !listed || Date.now() - marketsAt > MARKETS_EVERY_MS || marketsFor !== key;
    let list = listed;
    if (due && !(listed && Date.now() - marketsFailedAt < MARKETS_AGAIN_MS)) {
      try {
        /* A read in flight for other dexes is waited out, then the list is read for these: a dex never waits on a read
           that does not ask for it. What is set is what that read asked for. */
        if (marketsReading && marketsReading.key !== key) await marketsReading.read.catch(() => undefined);
        if (!marketsReading || marketsReading.key !== key) {
          const dexes = get().dexes;
          marketsStartedAt = Date.now();
          const reading = { key: dexes.join(','), read: readMarkets(dexes) };
          marketsReading = reading;
          void reading.read.then(
            (read) => {
              const missing = dexes.some((dex) => !read.some((m) => dexOfCoin(m.coin) === dex));
              marketsAt = missing ? Date.now() - MARKETS_EVERY_MS + MISSING_DEX_AGAIN_MS : Date.now();
              marketsFor = reading.key;
              set({ markets: read });
            },
            () => {
              marketsFailedAt = Date.now();
            },
          ).finally(() => {
            if (marketsReading === reading) marketsReading = null;
          });
        }
        list = await marketsReading!.read;
      } catch (error) {
        if (!listed) throw error;
      }
    }
    /* Every market's middle from the live list of mids: the chosen market's context alone is live, the others' a minute old. */
    const { ctx, mids } = useMarket.getState();
    return list!.map((market) => {
      const live = liveMarket(market, ctx[market.coin]);
      return mids[market.coin] ? { ...live, mid: mids[market.coin]! } : live;
    });
  };

  /** Panics run so far: a move that ends after one leaves Panic's words on screen. */
  let panics = 0;

  /**
   * The take of the page's one lock for a new order or a TWAP that holds it now, by its mark — each take its own. Only that
   * take lets it go: a Panic takes `busy` over an order in flight and frees it when done, and the next order's take after
   * it is that order's — never ended by the first one's end.
   */
  let held: Readonly<{ mark: number; lock: 'order' | 'twap' }> | null = null;
  let marks = 0;
  const takeLock = (lock: 'order' | 'twap', also: Partial<State> = {}): number => {
    marks += 1;
    held = { mark: marks, lock };
    set({ ...also, busy: lock });
    return marks;
  };
  const freeLock = (mark: number) => {
    if (held?.mark !== mark) return;
    const { lock } = held;
    held = null;
    /* A panic that started meanwhile keeps «panic». */
    if (get().busy === lock) set({ busy: null });
  };

  /** The outcome reads asked so far: only the newest answer is kept (`readOutcomes`). */
  let outcomeReads = 0;
  /** Whether an action left for the venue: not when nothing went (no account or key read) or it stopped before signing. */
  const wentOut = (outcome: ToolOutcome | null) => outcome !== null && outcome.state !== 'refused';
  /** The spot balance read again soon after an order or a cancel, for the same account only (`SPOT_SETTLE_READS_MS`). */
  const settleSpotBalances = () => {
    const owner = get().owner;
    if (!owner) return;
    const at = generation;
    for (const ms of SPOT_SETTLE_READS_MS) setTimeout(() => void (mine(owner, at) && get().readSpotBalances()), ms);
  };

  /** A dex's account as the trade tools read it: fresh, a trade's, Hyperliquid's clock seen on it learned by their engine. */
  const tradeAccount = async (owner: string, dex: string, engine: Pick<TradeTools['engine'], 'observeVenueTime'>): Promise<DexAccount> => {
    const { account, time } = await readDexAccount(owner, dex, get().profile?.mode ?? null, undefined, 'trade');
    if (ONE_FEED) noteVenueRead(owner, dex, time);
    if (time !== null) engine.observeVenueTime(time);
    return account;
  };

  /** The trade tools for this wallet and its key: made once per key, the engine's clock and ids kept between trades. */
  const toolsNow = (): TradeTools | null => {
    const { owner, agent } = get();
    if (!owner || !agent) return null;
    const key = `${owner}|${agent.address}`;
    if (tools?.key === key) return tools.tools;
    const made = createTradeTools({
      io: venueIo(agent),
      outcomes: PREDICTIONS === 'trade',
      /* RXN's fee on an outcome buy and sale: 0.05 % both ways only where the build names it. */
      outcomeBuyFee: OUTCOME_BUY_FEE,
      /* Spot in the ticket: only where the build names it; the account's own spot rates from its profile. */
      spot: SPOT_TRADE,
      /* Hyperliquid's own rules on every order: only where the build names them; off, every action as before. */
      venueRules: VENUE_RULES,
      /* …read as the page's own tick reads: never out of the reserve kept for a close, the Guard and Panic. */
      gateInfo: (body, signal) => info(body, signal, hlFetchTick),
      spotRates: () => ({ taker: get().profile?.spotTakerRate ?? null, maker: get().profile?.spotMakerRate ?? null }),
      /* The account's day limit on this device: asked before every order that opens, whatever sends it. */
      dayLimit: () => (DAY_LIMIT ? dayLimitFor(owner) : null),
      /* The dexes this page reads every tick stand for the day's look: it reads only the dexes the page does not. */
      daySeen: () => {
        const accounts = get().accounts;
        return accounts && get().owner === owner ? { at: accountsAt, held: heldOf(accounts) } : null;
      },
      /* The fills this page read on its own stand for the day's read while they reach back to where it stands: one read of the fills for both. */
      dayFills: () => (fillsRead?.owner === owner && get().owner === owner ? fillsRead.read : null),
      /* The day's whole read from midnight never weighs on the minute of the page's list of markets — every dex at once. */
      dayQuiet: (at) => at - marketsStartedAt >= QUIET_MS && marketsAt + MARKETS_EVERY_MS - at >= QUIET_MS,
      builder: () => builderStanding(get().config, get().profile),
      rates: () => ({ taker: get().profile?.takerRate ?? null, maker: get().profile?.makerRate ?? null }),
      dexes: () => get().dexes,
      reads: {
        markets,
        /* An order with the desk's priority goes on the read its fee was weighed on (`lentAccount`). */
        account: async (dex = '') => takeLent(owner, dex) ?? (await tradeAccount(owner, dex, made.engine)),
        orders: (dex = '') => readOpenOrders(owner, dex, undefined, 'trade'),
        twaps: () => readKnownTwaps(owner),
      },
    });
    tools = { key, tools: made };
    return made;
  };

  /** HIP-3 dexes join the ones the page reads — named by fills, found holding money, opened by a ticket — and are kept in this browser. */
  const join = (found: readonly string[]) => {
    const fresh = found.filter((dex) => dex !== '' && DEX_NAME.test(dex) && !get().dexes.includes(dex));
    if (fresh.length === 0) return false;
    const dexes = keptDexes(get().dexes, fresh, get().accounts);
    rememberDexes(dexes);
    set({ dexes });
    if (get().owner) void markets().catch(() => undefined);
    return true;
  };

  /**
   * Every dex's account and open orders: Hyperliquid's own must answer; a HIP-3 dex that does not keeps what was read of
   * it. A HIP-3 dex holding nothing is read once in half a minute; its orders only while it holds a position, has margin
   * in use or had orders — an empty dex has none to show.
   */
  /**
   * A dex's account: for the page's own tick the socket's word while it may stand for a read (`account-stream.ts` — fresh, and no action of this page since it came); the venue's own answer otherwise, and always
   * for a read that is not the tick's.
   */
  /* `purpose` — whose the read is (`account.ts`, `ReadFor`): a trade's — after an action, or for a Guard owed — asks /info out of the reserve; the page's never. */
  const accountAt = (owner: string, dex: string, tick: boolean, purpose: ReadFor): Promise<Readonly<{ account: PerpAccount; time: number | null }>> => {
    const said = ONE_FEED && tick ? streamedAccountAt(owner, dex, actionsSent()) : null;
    if (said) return Promise.resolve(said);
    const asked = readAccountAt(owner, dex, undefined, purpose);
    /* The venue's clock in its answer: no word of the socket older than it stands for a later tick. */
    return ONE_FEED ? asked.then((at) => (noteVenueRead(owner, dex, at.time), at)) : asked;
  };

  const readDexes = async (owner: string, eager = false, mode = get().profile?.mode ?? null, purpose: ReadFor = 'page'): Promise<Readonly<{ accounts: Record<string, DexAccount>; orders: readonly PerpOrder[] | null; time: number | null; spot: SpotState | null }>> => {
    const before = get().accounts ?? {};
    const shown = get().orders ?? [];
    const dexes = ['', ...get().dexes];
    /* The page's own tick (not `eager`) reads as fresh as a trade does. The reader's reserve is only a trade's (`account.ts`, `ReadFor`):
       the round after an action, or the tick's while a Guard is owed (`purpose` 'trade') — never the tick's otherwise, nor the read when a wallet connects. */
    const tick = !eager;
    /* A unified account's margin is in spot: read with the dexes, and it must answer as Hyperliquid's own dex must. A
       standard account's spot is its money beside the perps (a sale for USDC lands there), read for the account's value
       every half minute, on an eager read and after any action of this page; a read that fails keeps the last. */
    const actions = actionsSent();
    const spotDue = mode === 'unified' || eager || actions !== spotActions || Date.now() - spotReadAt >= SPOT_EVERY_MS;
    const spot = mode === 'unified' ? readSpot(owner, purpose) : spotDue ? readSpot(owner, purpose).catch(() => null) : Promise.resolve(null);
    spot.then(
      (read) => {
        if (!read) return;
        spotReadAt = Date.now();
        spotActions = actions;
      },
      () => undefined,
    );
    if (mode === 'unified') void readTokenNames();
    const read = await Promise.all(
      dexes.map(async (dex) => {
        if (dex === '') {
          const [{ account, time }, orders] = await Promise.all([accountAt(owner, '', tick, purpose), readOpenOrders(owner, '', undefined, purpose).catch(() => null)]);
          return { dex, account, time, orders };
        }
        const had = shown.filter((o) => dexOfCoin(o.coin) === dex);
        /* After a trade (`eager`) every dex is read at once: an idle one may have just been funded. */
        if (!eager && dex !== focus && idle(before[dex]) && had.length === 0 && Date.now() - (idleReadAt.get(dex) ?? 0) < IDLE_DEX_EVERY_MS) return { dex, account: before[dex] ?? null, time: null, orders: [] };
        const account: DexAccount | null = await accountAt(owner, dex, tick, purpose).then((at) => at.account).catch(() => before[dex] ?? null);
        if (idle(account)) idleReadAt.set(dex, Date.now());
        else idleReadAt.delete(dex);
        /* Its orders: every tick while it holds a position, margin in use or orders; with money alone, after a trade and
           once in half a minute — a resting order there is never out of sight long. */
        const own = account ? (account.unified ? account.unified.own : account.accountValue) : 0;
        const busy = account && (account.positions.length > 0 || (account.unified ? own > 0 : account.withdrawable < account.accountValue - 1e-9) || had.length > 0);
        const due = account && own > 0 && (eager || Date.now() - (ordersReadAt.get(dex) ?? 0) >= IDLE_DEX_EVERY_MS);
        if (!(busy || due)) return { dex, account, time: null, orders: [] };
        const orders = await readOpenOrders(owner, dex, undefined, purpose).catch(() => had);
        ordersReadAt.set(dex, Date.now());
        return { dex, account, time: null, orders };
      }),
    );
    const balances = await spot;
    const accounts: Record<string, DexAccount> = {};
    /* A dex kept from before (it did not answer, or idle) is already as it was shown — unless the account left unified
       mode since: a dex weighed by spot then waits for its next read rather than count the spot balance as its own. */
    for (const entry of read) {
      const account: DexAccount | null = entry.account;
      if (!account || (account.unified && mode !== 'unified')) continue;
      accounts[entry.dex] = account.unified ? account : dexAccountOf(account, entry.dex, mode, balances);
    }
    const mainOrders = read[0]!.orders;
    const orders = mainOrders === null ? null : read.flatMap((entry) => entry.orders ?? []);
    return { accounts, orders, time: read[0]!.time, spot: balances };
  };

  /**
   * The spot tokens' prices for the account's value: once a minute while the account holds a token that is not one of
   * the dollars a dex settles in (USOL left on spot, a token bought there); nothing read while it holds only dollars.
   */
  const readPrices = (owner: string, at: number) => {
    const { spot, accounts } = get();
    if (!spot || !accounts || Date.now() - pricesAt < PRICES_EVERY_MS) return;
    const dollars = new Set([USDC_TOKEN, ...Object.entries(accounts).map(([dex, account]) => account.unified?.token ?? collateralOf(dex))]);
    if (![...spot.balances.values()].some((balance) => balance.total !== 0 && !dollars.has(balance.token))) return;
    pricesAt = Date.now();
    void readSpotPrices().then(
      (prices) => {
        if (mine(owner, at)) set({ spotPrices: prices });
      },
      () => undefined,
    );
  };

  /** The page's last read of its fills, and whose: the next read goes on from its newest moment, and the day limit counts from it (`dayFills`). */
  let fillsRead: Readonly<{ owner: string; newest: number | null; read: FillsRead['read'] }> | null = null;
  /**
   * Everything for a new wallet, the server's word first. Nothing is set unless all of it was read; it is tried again —
   * one read at a time, 2, 5, 15, 30, then 60 seconds after each failure (`startAgainMs`): a wait no longer than the
   * tick's clock is kept by a timer of its own, a longer one by the tick.
   */
  const start = (owner: string, at: number): Promise<void> => {
    if (starting) return starting;
    if (Date.now() < startAgainAt) return Promise.resolve();
    let run: Promise<void> | null = null;
    run = (async () => {
      try {
        const config = await readConfig();
        /* Before the reads: the dexes its fills name and — where the venue lists few dexes — every dex holding money; and
           where the account keeps its margin (a unified account: in spot). */
        const [found, first, standing] = await Promise.all([readDexesHolding(owner).catch(() => null), readNewFills(owner, null).catch(() => null), readStanding(owner)]);
        const early = first?.fills ?? null;
        if (!mine(owner, at)) return;
        join([...(found ?? []), ...(early ?? []).map((f) => dexOfCoin(f.coin))]);
        /* The markets first: each dex's collateral token comes with them, and a unified account's dexes are weighed by it. */
        const [approvals, , twaps] = await Promise.all([readApprovals(owner, config.builder), markets().catch(() => null), readKnownTwaps(owner).catch(() => null)]);
        const dexes = await readDexes(owner, true, standing.mode);
        twapsAt = Date.now();
        modeReadAt = Date.now();
        if (mine(owner, at)) {
          accountsAt = Date.now();
          set({ accountsAt, config, profile: { ...standing, ...approvals }, accounts: dexes.accounts, account: mergeAccounts(dexes.accounts), ...(dexes.spot ? { spot: dexes.spot } : {}), orders: dexes.orders, fills: early, spotFills: first?.spot ?? null, twaps, startMisses: 0 });
          fillsRead = first ? { owner, newest: first.newest, read: first.read } : null;
          readPrices(owner, at);
        }
        startFailures = 0;
      } catch {
        if (!mine(owner, at)) return;
        startFailures += 1;
        const again = startAgainMs(startFailures);
        startAgainAt = Date.now() + again;
        set({ startMisses: startFailures });
        // The tick comes every five seconds: a try due by then does not wait for it — on a tab in sight, for this wallet.
        if (again <= TICK_MS)
          setTimeout(() => {
            const seen = typeof document === 'undefined' || document.visibilityState === 'visible';
            if (seen && mine(owner, at) && (!get().config || !get().profile)) void start(owner, at);
          }, again + 50);
      } finally {
        if (starting === run) starting = null;
      }
    })();
    starting = run;
    return run;
  };

  /**
   * The approvals after a step: Hyperliquid may list the change a moment later, so a read that does not show it yet is
   * asked again (three times, a little later each) before it counts; meanwhile the page shows the step as taken. Each
   * step's read sets only what that step changed (`pick`), so the key's read never undoes the fee's, nor the other way.
   */
  const approvalsAfter = async (owner: string, at: number, shows: (approvals: Approvals) => boolean, pick: (approvals: Approvals) => Partial<Approvals> = (approvals) => approvals) => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (attempt > 0) await wait(1_500 * attempt);
      if (!get().profile || !mine(owner, at)) return;
      try {
        const approvals = await readApprovals(owner, get().config?.builder ?? null);
        const profile = get().profile;
        if (!profile || !mine(owner, at)) return;
        if (shows(approvals) || attempt === 3) return set({ profile: { ...profile, ...pick(approvals) } });
      } catch {
        /* Asked again below; what is on screen stays. */
      }
    }
  };

  /**
   * The Guards kept where they belong, after a read of the account: the plan is made from what the page holds, and only
   * when it has a step does the tools' keeper read again and act — on the markets not waiting after a refusal, never on
   * one whose close or Guard tap is under way, never while an order, a TWAP or the panic runs. The key must be on here;
   * a paused RXN still keeps them (a Guard only reduces).
   */
  /** The Guard as the page last read the account: the person's choices, each position's view, and what is wanted. */
  const guardSight = (owner: string, list: readonly TradeMarket[], account: PerpAccount, orders: readonly PerpOrder[]) => {
    /* The person's choices as this browser keeps them now — another tab may have changed one a moment ago. */
    const guards = guardChoices(owner);
    const { ctx, mids } = useMarket.getState();
    /* Every market's middle from the live list of mids — the chosen market's context alone is live, the others' a minute old. */
    const marketOf = (coin: string) => {
      const m = list.find((x) => x.coin === coin);
      if (!m) return null;
      const live = liveMarket(m, ctx[coin]);
      return mids[coin] ? { ...live, mid: mids[coin]! } : live;
    };
    const wanted = (coin: string) => guardWanted(guards, coin);
    return { guards, wanted, views: guardViews(account, orders, marketOf) };
  };
  /**
   * Whether the tick reads as the Guard's own read: a position the Guard should stop and no stop standing — the
   * read that places it goes out of the reserve past the reader's ceiling, so a minute full to it never leaves a position
   * without its stop until the minute empties. Anything else, the tick leaves the reserve alone.
   */
  const guardReads = (owner: string): boolean => {
    const { agent, profile, account, orders, markets: list } = get();
    if (!agent || !profile || !account || !orders || !list || !agentReady(agent, profile.agents)) return false;
    const { views, wanted } = guardSight(owner, list, account, orders);
    return guardOwed(views, orders, wanted);
  };
  const keep = async (owner: string, at: number) => {
    const { agent, profile, account, orders, markets: list, busy, working } = get();
    if (keeping || busy || !agent || !profile || !account || !orders || !list || !agentReady(agent, profile.agents)) return;
    const { guards, wanted, views } = guardSight(owner, list, account, orders);
    if (JSON.stringify(guards) !== JSON.stringify(get().guards)) set({ guards });
    const now = Date.now();
    const urgent = (coin: string) => views.find((v) => v.coin === coin)?.urgent === true;
    const due = guardPlan(views, orders, wanted).filter((step) => pace.due(step.coin, now, step.kind !== 'move' || urgent(step.coin)) && !working[`close:${step.coin}`] && !working[`guard:${step.coin}`]);
    const t = toolsNow();
    if (due.length === 0 || !t) return;
    keeping = true;
    try {
      await alone(async () => {
        const coins = account.positions.filter((p) => p.size !== 0 && wanted(p.coin)).map((p) => p.coin);
        const only = [...new Set(due.map((step) => step.coin))];
        const kept = await t.keepGuards({ coins, only });
        if (!mine(owner, at)) return;
        const words = { ...get().guardWords };
        /* A market the fresh reading had nothing to do for: its old words go, and it rests half a minute — the page's
           plan and the fresh one may differ on a price at the edge, and each try is a read of every dex. A market whose
           dex did not answer says so and waits. */
        const stepped = new Set(kept.steps.map(({ step }) => step.coin));
        for (const coin of only) {
          if (stepped.has(coin)) continue;
          if (kept.unanswered.includes(dexOfCoin(coin))) {
            pace.failed(coin, Date.now());
            words[coin] = SILENT_GUARD();
          } else {
            pace.rest(coin, Date.now());
            delete words[coin];
          }
        }
        for (const { step, outcome } of kept.steps) {
          if (outcome.ok) {
            pace.went(step.coin, step.kind === 'move' ? Date.now() : null);
            delete words[step.coin];
          } else {
            pace.failed(step.coin, Date.now());
            words[step.coin] = outcomeWords(outcome, step.kind === 'cancel' ? 'guardOff' : 'guardOn', step.coin);
          }
        }
        set({ guardWords: words });
        /* The orders of the dexes it touched, read again; every other dex's stay as read. */
        const touched = [...new Set(kept.steps.map(({ step }) => dexOfCoin(step.coin)))];
        for (const dex of touched) {
          const fresh = await readOpenOrders(owner, dex, undefined, 'trade').catch(() => null);
          if (fresh && mine(owner, at)) set({ orders: [...(get().orders ?? []).filter((o) => dexOfCoin(o.coin) !== dex), ...fresh] });
        }
      });
    } catch {
      /* The keeper's read of the account failed (each step says its own end): the markets wait and say so. */
      const words = { ...get().guardWords };
      for (const step of due) {
        pace.failed(step.coin, Date.now());
        words[step.coin] = SILENT_GUARD();
      }
      if (mine(owner, at)) set({ guardWords: words });
    } finally {
      keeping = false;
    }
  };

  /** The trade tools of this wallet's key, when made: the day limit's day lives there. */
  const toolsForDay = () => (tools?.key.startsWith(`${get().owner}|`) ? tools.tools : null);
  /** What the account holds, market by market: a change nobody here made is a fill nobody here read — a TP, a stop, a liquidation. */
  const heldKey = (account: PerpAccount | null) => (account ? account.positions.map((p) => `${p.coin}:${p.size}`).sort().join('|') : null);
  /** A change of what is held was seen and its fills are not read yet — since when: a failed read tries again, not on every tick. */
  let fillsDue = false;
  let fillsDueAt = 0;
  let fillsTriedAt = 0;
  let fillsAsked = 0;
  /**
   * The fills read again — only what is new since the newest read, the newest 2 000 whole only when nothing is kept
   * (`readNewFills`). The newest read wins: an older answer arriving after it is let go.
   */
  const takeFills = async (owner: string, at: number) => {
    const asked = (fillsAsked += 1);
    const read = await readNewFills(owner, get().fills, fillsRead?.owner === owner ? fillsRead.newest : null, {}, get().spotFills);
    if (asked !== fillsAsked || !mine(owner, at)) return;
    fillsDue = false;
    fillsRead = { owner, newest: read.newest, read: read.read };
    /* New fills — a stop, a take-profit, the Guard, a liquidation that filled on Hyperliquid itself: on Hyperliquid by the
       time this read began, which holds them for the day limit too (`dayFills`). */
    if (read.added) toolsForDay()?.dayForget(read.read.at);
    set({ fills: read.fills, spotFills: read.spot });
    join(read.fills.map((f) => dexOfCoin(f.coin)));
  };

  /**
   * The day limit's own read of the account's fills, newer than the page's and reaching back to its newest:
   * taken as the page's own — one read of the fills for both, as the day takes the page's (`dayFills`). A read of the
   * page's own still on its way, older, is let go.
   */
  const takeDayFills = (owner: string, at: number) => {
    const read = toolsForDay()?.dayFillsRead() ?? null;
    const kept = get().fills;
    if (!read || !kept || fillsRead?.owner !== owner || read.at <= fillsRead.read.at || !mine(owner, at)) return;
    const taken = fillsOfRead(owner, kept, fillsRead.newest, read, get().spotFills);
    if (!taken) return;
    fillsAsked += 1;
    fillsRead = { owner, newest: taken.newest, read };
    if (fillsDue && read.at >= fillsDueAt) fillsDue = false;
    /* A spot fill alone is kept too: the read moved past it, and the next one starts after it. */
    if (taken.spotAdded) set({ spotFills: taken.spot });
    if (!taken.added) return;
    set({ fills: taken.fills });
    join(taken.fills.map((f) => dexOfCoin(f.coin)));
  };

  /** What to read again: the balance and the orders on the clock (or everything, while the first read has not landed), the fills after a trade and when what is held changed. */
  const refresh = async (what: 'tick' | 'trade' | 'twap'): Promise<boolean> => {
    const owner = get().owner;
    const at = generation;
    if (!owner) return false;
    /* Whether the account and its orders came back: what comes after the read (the Guard's `keep`) does not undo it. */
    let read = false;
    try {
      if (!get().config || !get().profile) {
        await start(owner, at);
        return mine(owner, at) && get().accounts !== null && get().orders !== null && accountsAt > 0;
      }
      if (Date.now() - (get().config?.at ?? 0) > CONFIG_EVERY_MS) {
        const config = await readConfig().catch(() => null);
        if (config && mine(owner, at)) set({ config });
      }
      /* Where the account keeps its margin: a switch on Hyperliquid is seen within minutes; a failed read waits its turn. */
      if (Date.now() - modeReadAt > MODE_EVERY_MS) {
        modeReadAt = Date.now();
        const mode = await readMode(owner).catch(() => null);
        const now = get().profile;
        if (mode && now && now.mode !== mode && mine(owner, at)) {
          modeChangedAt = Date.now();
          set({ profile: { ...now, mode } });
        }
      }
      /* The round after an action is a trade's read; the tick leaves the reserve alone — unless the Guard owes a stop on what the page last read: then it is the Guard's. */
      const { accounts, orders, time, spot } = await readDexes(owner, what !== 'tick', undefined, what !== 'tick' || guardReads(owner) ? 'trade' : 'page');
      if (!mine(owner, at)) return false;
      if (time !== null && tools?.key.startsWith(`${owner}|`)) tools.tools.engine.observeVenueTime(time);
      const account = mergeAccounts(accounts);
      const heldBefore = heldKey(get().account);
      if (heldBefore !== null && heldBefore !== heldKey(account)) {
        if (!fillsDue) fillsDueAt = Date.now();
        fillsDue = true;
        /* What is held changed and nobody here sent it: the day limit reads its new fills before the next order a person or an agent sends, an algorithm's step within `DAY_MOVED_MS`. */
        toolsForDay()?.dayForget();
      }
      /* The coins held in spot changed — a spot limit filled since: its fill is read too (the pro desk's day). */
      const coinsBefore = spotCoinsKey(get().spot);
      if (spot && coinsBefore !== null && coinsBefore !== spotCoinsKey(spot)) {
        if (!fillsDue) fillsDueAt = Date.now();
        fillsDue = true;
      }
      accountsAt = Date.now();
      set({ accountsAt, accounts, account, ...(spot ? { spot } : {}), orders: orders ?? get().orders });
      readPrices(owner, at);
      read = orders !== null;
      /* The list of markets when a dex joined, when none was read yet, and once in five minutes (a dex's markets retried in half a minute). */
      if (marketsFor !== dexKey() || !get().markets || Date.now() - marketsAt > MARKETS_EVERY_MS) void markets().catch(() => undefined);
      const profile = get().profile;
      /* While the socket tells of every running TWAP, their history is read when the socket says one began or ended, not on the clock. */
      const twapsDue = what === 'twap' || (get().twaps?.some((t) => t.running) && Date.now() - twapsAt > TWAPS_EVERY_MS && !(ONE_FEED && twapsOnStream(get().twaps)));
      if (twapsDue) {
        twapsAt = Date.now();
        const before = get().twaps;
        const twaps = await readKnownTwaps(owner).catch(() => before);
        /* A TWAP's slices filled since the last read: fills of RXN's own — the day limit reads them before the next order that opens. */
        const filled = twaps !== before ? twapsFilled(before, twaps) : [];
        if (filled.length > 0) toolsForDay()?.dayFilled(filled);
        if (mine(owner, at)) set({ twaps });
      }
      if (what !== 'tick') {
        /* A failed read waits its turn on the clock; what comes after (the Guard's `keep`) does not fall with it. */
        await takeFills(owner, at).catch(() => {
          fillsDue = true;
        });
      } else {
        takeDayFills(owner, at);
        /* While an algorithm's step asks the day limit, its read of what moved comes within `DAY_MOVED_MS`: the page waits for
           it, `FILLS_RETRY_MS` at most, rather than read the same fills itself. */
        const dayReads = toolsForDay()?.dayPacing() === true && Date.now() - fillsDueAt < FILLS_RETRY_MS;
        /* Beside the clock, never in its way: what comes after (the Guard's `keep`) does not wait on it or fall with it. */
        if (fillsDue && !dayReads && Date.now() - fillsTriedAt >= FILLS_RETRY_MS) {
          fillsTriedAt = Date.now();
          void takeFills(owner, at).catch(() => undefined);
        }
        if (profile && !profile.exists && account && account.accountValue > 0) {
          const standing = await readStanding(owner);
          if (mine(owner, at)) set({ profile: { ...profile, ...standing } });
        }
      }
      if (mine(owner, at)) await keep(owner, at);
    } catch {
      /* The next tick tries again; what is on screen stays as it was read. */
    }
    return read && mine(owner, at);
  };

  /* The socket's word on the account: each word kept with the page's count of actions at its coming, so the tick
     knows whether it may stand for a read (`accountAt`); and of its running TWAPs — what each has executed as it comes, the
     day limit told of their fills as a read of the history tells it, and the history read when the socket says one began
     or ended, no oftener than the clock would have read it. */
  if (ONE_FEED) {
    watchAccountStream(actionsSent);
    onTwaps((said) => {
      const before = get().twaps;
      if (!before || said.user !== get().owner?.toLowerCase()) return;
      const { twaps, changed } = withStreamedTwaps(before, said.dex, said.states);
      if (twaps !== before) {
        const filled = twapsFilled(before, twaps);
        if (filled.length > 0) toolsForDay()?.dayFilled(filled);
        set({ twaps });
      }
      if (changed && Date.now() - twapsAt > TWAPS_EVERY_MS) void refresh('twap');
    });
  }

  /**
   * One ask of the person's wallet at a time: the wallet asked, its word said, and only what landed read again. The wait
   * is `signing`, never `busy`: nothing that trades or protects a position stands behind an open wallet. What landed sets
   * `movedAt` as the wallet lets go, so a ticket never offers the same move again from the balance before it.
   */
  const byWallet = async (kind: Exclude<Signing, null>, run: (owner: string) => Promise<Outcome>, words: Readonly<{ done: () => string; short: () => string; after: () => Promise<unknown> }>): Promise<boolean> => {
    const { owner, busy, signing } = get();
    if (!owner || busy) return false;
    if (signing) {
      set({ note: { text: say('store.finishWallet'), ok: false } });
      return false;
    }
    const at = generation;
    const panicsBefore = panics;
    set({ signing: kind, note: null });
    let outcome: Outcome | null;
    try {
      outcome = await run(owner);
    } catch {
      /* Signed, then not sent (a build that does not trade): nothing moved. */
      outcome = null;
    }
    /* Another wallet came in meanwhile: `follow` cleared what this one held. */
    if (!mine(owner, at)) return false;
    const landed = moveLanded(outcome);
    set({ signing: null, ...(landed ? { movedAt: Date.now(), movedOk: outcome?.ok ?? false } : {}) });
    /* A Panic that ran while the wallet asked keeps its words on screen; the balances still say what the move did. */
    if (panics === panicsBefore) {
      if (outcome === null) set({ note: { text: say('store.moveNotSent'), ok: false } });
      /* Hyperliquid calls a transfer it cannot pay a «withdrawal»: said as what it is. */
      else if (!outcome.ok && outcome.reason === 'REFUSED' && /insufficient balance/i.test(outcome.detail ?? '')) set({ note: { text: words.short(), ok: false } });
      else tellOutcome(outcome, words.done());
    }
    /* Declined, refused, not sent: nothing changed, so nothing to wait for. Taken or not answered, the balances say what happened. */
    if (!landed) return false;
    await words.after();
    return mine(owner, at) && (outcome?.ok ?? false);
  };

  /** The mode was just asked to change here: this window's margin waits, and the others hear of it. */
  const modeChanged = (owner: string) => {
    modeChangedAt = Date.now();
    try {
      window.localStorage.setItem(MODE_CHANGED_STORE, JSON.stringify({ owner, at: modeChangedAt }));
    } catch {
      /* A window that cannot hear reads the mode on its own clock, and `marginSure` before it stops anything. */
    }
  };

  /**
   * The account's mode after a change: Hyperliquid may say it a moment later, so a read that does not show it yet is asked
   * again, a little later each. Not shown by then (or not answered): the next tick reads it, and the balances follow.
   */
  const modeAfter = async (owner: string, at: number) => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (attempt > 0) await wait(1_500 * attempt);
      const mode = await readMode(owner).catch(() => null);
      const profile = get().profile;
      if (!profile || !mine(owner, at)) return;
      if (mode && mode !== profile.mode) set({ profile: { ...profile, mode } });
      if (mode === 'unified') break;
    }
    modeReadAt = get().profile?.mode === 'unified' ? Date.now() : 0;
    await refresh('trade');
  };

  /** The key this browser keeps for the account, as the vault has it now. */
  const loadKey = async (owner: string, at: number) => {
    try {
      const agent = await loadAgent(owner);
      if (mine(owner, at)) set({ agent, vaultError: false });
    } catch (error) {
      if (mine(owner, at)) set({ agent: null, vaultError: error instanceof VaultReadError });
    }
  };

  /**
   * The page goes on from the account the page before it kept for the tab (`kept-account.ts`), in the place of the
   * first read of a wallet (`start`): switching Perpetuals · Spot opens a new page, and its ticket stands at once
   * instead of «Reading your account…». The first read asks for the whole account — its role, fees, approvals, fills and
   * TWAPs, a third of what Hyperliquid lets one address ask in a minute — so two or three switches in a row left the
   * next page waiting for room in that minute, tens of seconds. A page that goes on reads what its clock reads anyway:
   * the balance and the orders at once (a light read), the fills on a later tick, the rest at its own pace.
   *
   * Shown only once the vault's key is known — a kept account without its key would say «Enable trading» for a moment —
   * and only while this page has read nothing itself. A page with no kept account reads the whole of it, as before; one
   * whose kept account could not be shown is read by the clock's first tick (`refresh`).
   */
  const showKept = (owner: string, at: number, kept: KeptAccount) => {
    if (!mine(owner, at) || get().config || get().profile) return;
    accountsAt = kept.at;
    twapsAt = Date.now();
    modeReadAt = kept.at;
    /* The fills are owed, and asked for by a tick after `FILLS_RETRY_MS`: a page left sooner never asks for them. */
    fillsDue = true;
    fillsDueAt = Date.now();
    fillsTriedAt = Date.now();
    set({ accountsAt: kept.at, config: kept.config, profile: kept.profile, accounts: kept.accounts, account: kept.account, spot: kept.spot, orders: kept.orders, twaps: kept.twaps as State['twaps'] });
    void refresh('tick');
  };

  /**
   * «Renew» that Hyperliquid did not answer: the new key stays in the vault while the account's list may still show it.
   * When the list shows only the working key, Hyperliquid never took the new one — the working key goes back in the
   * vault and trades on to its own end.
   */
  const renewUnanswered = async (owner: string, at: number, working: StoredAgent) => {
    const fresh = get().agent;
    await approvalsAfter(owner, at, (approvals) => fresh !== null && approvals.agents.some((a) => a.address === fresh.address), (approvals) => ({ agents: approvals.agents }));
    const listed = get().profile?.agents ?? [];
    if (!mine(owner, at) || !fresh || fresh.address === working.address || listed.some((a) => a.address === fresh.address) || !listed.some((a) => a.address === working.address)) return;
    if (await saveAgent(working)) await loadKey(owner, at);
  };

  /** Show a step as taken at once; Hyperliquid's list confirms it a moment later. */
  const taken = (step: Parameters<typeof afterStep>[1]) => {
    const profile = get().profile;
    if (profile) set({ profile: { ...profile, ...afterStep(profile, step) } });
  };

  /** The server's word read again before a step: the builder now, and whether trading is open. */
  const freshConfig = async (owner: string, at: number): Promise<Config | null> => {
    const config = await readConfig().catch(() => get().config);
    if (config && mine(owner, at)) set({ config });
    return config;
  };

  const tellOutcome = (outcome: Outcome<unknown>, done: string) => set({ note: outcome.ok ? { text: done, ok: true } : { text: refusalWords(outcome.reason, outcome.detail), ok: false } });

  /** A price as the market writes it, for the words after a trade. */
  const priceOf = (coin: string) => (value: number) => {
    const asset = useMarket.getState().known[coin];
    return asset ? formatPrice(value, asset.szDecimals) : String(value);
  };

  /**
   * One trade through the tools: the key and the account checked, the server's switch read again for anything that may
   * open, the outcome said in a line, the account and orders read again after. A way out (a cancel, a close, TP/SL on a
   * position, stopping a TWAP) goes paused too, and never waits for another trade: a new order or a TWAP holds the page's
   * one `busy` lock, a close or TP/SL only its own market's (`working`), a cancel or a move only its order's (`pending`).
   */
  const trade = async <T extends ToolOutcome>(input: Readonly<{ act: ToolAct; coin: string; opens: boolean; lock?: 'order' | 'twap' | 'alone'; key?: string; pending?: number; timed?: readonly string[]; words?: (outcome: T) => string; run: (t: TradeTools) => Promise<T> }>): Promise<T | null> => {
    const { owner, agent, profile } = get();
    const t = toolsNow();
    if (!owner || !agent || !profile || !t) {
      /* The account or the key is not read yet: nothing goes, and the person is told so — never a silence after a press. */
      if (owner) set({ note: { text: notSentWords(), ok: false, coin: input.coin } });
      return null;
    }
    /* An order alone (the pro order book's) waits for no other order — only Panic and an open wallet stop it. */
    const busyNow = get().busy;
    if (input.lock && busyNow && !(input.lock === 'alone' && (busyNow === 'order' || busyNow === 'twap'))) {
      set({ note: { text: busyNow === 'panic' ? problemWords('HALTED') : busyNow === 'order' || busyNow === 'twap' ? say('store.waitOrder') : say('store.finishWallet'), ok: false } });
      return null;
    }
    if (input.key && get().working[input.key]) return null;
    const at = generation;
    const mark = input.lock && input.lock !== 'alone' ? takeLock(input.lock, { note: null }) : null;
    /* The Scalp desk's meter (`RXN_SPEED`): a new order a press sent, under the ids it names (`timed`), is timed
       while this run is out — only that order. */
    const timed = (input.lock === 'order' || input.lock === 'alone') && input.timed ? orderStarting(input.timed) : null;
    if (input.key) set({ working: { ...get().working, [input.key]: true } });
    if (input.pending !== undefined) set({ pending: { ...get().pending, [input.pending]: input.act === 'cancel' ? 'cancelling' : 'sent' } });
    let outcome: T | null = null;
    try {
      if (input.opens) {
        /* An order alone goes on the server's word the page already holds — the press waits for no read; the word is
           read again beside it, for the next press. Any other order waits for the read. */
        const held = input.lock === 'alone' ? get().config : null;
        const again = freshConfig(owner, at);
        if (held) void again.catch(() => undefined);
        const config = held ?? (await again);
        if (!config?.open) {
          if (mine(owner, at)) set({ note: { text: PAUSED_WORDS(), ok: false } });
          return null;
        }
      }
      outcome = await input.run(t);
      if (mine(owner, at)) set({ note: { text: withRulesWords(outcome, input.words ? input.words(outcome) : outcomeWords(outcome, input.act, input.coin, priceOf(input.coin))), ok: outcome.ok, coin: input.coin } });
    } catch (error) {
      /* What throws never reached Hyperliquid: a read before the signature, or the signature itself (the engine never
         throws for the venue's sake — a silence is asked about, never thrown). */
      /* An order held for RXN's fee shares is said as such, in the page's language: a way out is never held. */
      if (mine(owner, at)) set({ note: { text: sharesHeldWords(error) ?? (error instanceof Error && /main window/.test(error.message) ? say('store.mainWindow') : notSentWords()), ok: false, coin: input.coin } });
    } finally {
      timed?.settle();
      if (mine(owner, at)) {
        /* Only its own take of the lock: a panic that started meanwhile keeps «panic», and an order that took the lock after
           the panic keeps it while it flies. */
        if (mark !== null) freeLock(mark);
        if (input.key) {
          const { [input.key]: _, ...rest } = get().working;
          set({ working: rest });
        }
        if (input.pending !== undefined) {
          const { [input.pending]: _, ...rest } = get().pending;
          set({ pending: rest });
        }
      }
    }
    /* The account and the orders read again after — awaited by every caller but an order alone (the pro order book’s): a
       scalper’s press is answered as soon as Hyperliquid answers it, the read following on its own; a second or more of
       reads before the answer read as an order that had not gone. */
    if (mine(owner, at)) {
      const again = refresh(input.act === 'twap' || input.act === 'twapCancel' ? 'twap' : 'trade');
      if (input.lock === 'alone') void again.catch(() => undefined);
      else await again;
    }
    return outcome;
  };

  /* The list of markets the tab's last page read (`kept-account.ts`): this page's ticket draws on it at once — with a
     wallet or without — instead of waiting for the list on a minute already spent. This page's own read of the list is
     still owed (`marketsAt` at nought) and takes its place. */
  const dexesNow = typeof window === 'undefined' ? [] : rememberedDexes();
  const listedBefore = typeof window === 'undefined' ? null : readKeptMarkets(dexesNow.join(','));
  if (listedBefore) takeCollateral(listedBefore.collateral);

  return {
    owner: null,
    config: null,
    listed: false,
    profile: null,
    dexes: dexesNow,
    accounts: null,
    account: null,
    spot: null,
    spotPrices: null,
    orders: null,
    twaps: null,
    fills: null,
    spotFills: null,
    markets: listedBefore ? (listedBefore.list as readonly TradeMarket[]) : null,
    agent: null,
    vaultError: false,
    days: keyDaysChosen(null),
    busy: null,
    signing: null,
    working: {},
    pending: {},
    armed: false,
    step: null,
    settling: false,
    note: null,
    outcomes: null,
    movedAt: null,
    accountsAt: null,
    movedOk: null,
    outcomeOrders: null,
    guards: {},
    guardWords: {},
    startMisses: 0,

    follow(owner) {
      const next = owner?.toLowerCase() ?? null;
      if (next === get().owner) return;
      generation += 1;
      const at = generation;
      if (timer) clearInterval(timer);
      timer = null;
      unlistenTabs?.();
      unlistenTabs = null;
      starting = null;
      startFailures = 0;
      startAgainAt = 0;
      tools = null;
      pace.clear();
      modeChangedAt = 0;
      spotReadAt = 0;
      spotActions = -1;
      pricesAt = 0;
      set({ owner: next, startMisses: 0, listed: false, profile: null, accounts: null, account: null, spot: null, spotPrices: null, orders: null, twaps: null, fills: null, spotFills: null, outcomes: null, movedAt: null, accountsAt: null, movedOk: null, outcomeOrders: null, agent: null, vaultError: false, busy: null, signing: null, working: {}, pending: {}, armed: false, step: null, note: null, guards: next ? guardChoices(next) : {}, guardWords: {}, days: keyDaysChosen(browserKeyHome().local) });
      /* A wallet disconnected: its account is not kept for whoever connects next in this tab. */
      if (!next) return forgetKeptAccount();
      /* The account this tab's last page kept for this wallet: the page goes on from it; with none, the whole is read. */
      const kept = readKeptAccount(next);
      void loadKey(next, at).then(() => kept && showKept(next, at, kept));
      void readListed(next).then((listed) => mine(next, at) && set({ listed }));
      if (!kept) void start(next, at);
      timer = setInterval(() => {
        if (document.visibilityState === 'visible') void refresh('tick');
      }, TICK_MS);
      // Another tab of this browser turned the key on or off: this one takes the vault's key and the account's list again.
      // Another tab turned a Guard on or off: this one takes the choice, so two tabs never undo each other.
      const onStorage = (event: StorageEvent) => {
        if (event.key === GUARD_STORE && mine(next, at)) return void set({ guards: guardChoices(next) });
        if (event.key === MODE_CHANGED_STORE) {
          const said = (() => {
            try {
              return JSON.parse(event.newValue ?? 'null') as { owner?: unknown } | null;
            } catch {
              return null;
            }
          })();
          if (said?.owner === next && mine(next, at)) {
            modeChangedAt = Date.now();
            void modeAfter(next, at);
          }
          return;
        }
        if (event.key !== KEY_CHANGED_STORE || !mine(next, at)) return;
        void loadKey(next, at);
        void approvalsAfter(next, at, () => true);
      };
      /* Back to the tab: the account is read at once — its clock read nothing while it was hidden, and the desk's limits
         count the day only from a fresh read. */
      const onShown = () => {
        if (document.visibilityState === 'visible' && mine(next, at)) void refresh('tick');
      };
      window.addEventListener('storage', onStorage);
      document.addEventListener('visibilitychange', onShown);
      unlistenTabs = () => {
        window.removeEventListener('storage', onStorage);
        document.removeEventListener('visibilitychange', onShown);
      };
    },

    readAgain() {
      const owner = get().owner;
      if (!owner || (get().config && get().profile)) return Promise.resolve();
      startAgainAt = 0;
      return start(owner, generation);
    },

    list() {
      void markets().catch(() => undefined);
    },

    watch(dex) {
      /* The market on screen is on this dex (`''` — Hyperliquid's own): read every tick; a new dex — its markets now, its account and orders with them. */
      focus = dex;
      if (dex !== '' && join([dex]) && get().owner && get().profile) void refresh('tick');
    },

    setDays(days) {
      rememberKeyDays(browserKeyHome().local, days);
      set({ days: keyDaysChosen({ getItem: () => String(days) }) });
    },

    setArmed(on) {
      set({ armed: on && accessOf(get()) === 'ready' });
    },

    caution(text, coin) {
      set({ note: coin === undefined ? { text, ok: true, warn: true } : { text, ok: true, coin, warn: true } });
    },

    tell(text, ok = false, coin) {
      set({ note: coin === undefined ? { text, ok } : { text, ok, coin } });
    },

    async enable(provider) {
      const { owner, profile, days, busy, signing } = get();
      if (!owner || !profile || busy) return;
      /* The wallet is open on one balance, offered beside this step: one ask of it at a time. */
      if (signing) return void set({ note: { text: say('store.finishWallet'), ok: false } });
      const at = generation;
      set({ busy: 'key', note: null });
      const config = await freshConfig(owner, at);
      if (!mine(owner, at)) return;
      if (!config?.open) return void set({ busy: null, note: { text: PAUSED_WORDS(), ok: false } });
      const needKey = !agentReady(get().agent, profile.agents);
      const needFee = config.builder !== null && orderBuilder(config.builder, profile.builderApproved) === null;
      const of = (needKey ? 1 : 0) + (needFee ? 1 : 0);
      if (needKey) {
        set({ step: { at: 1, of } });
        const outcome = await approveKey({ provider, owner, days, onWait: () => set({ settling: true }) });
        set({ settling: false });
        if (!mine(owner, at)) return;
        // The vault's key whatever happened: a new one when taken, the one it kept when Hyperliquid did not answer.
        await loadKey(owner, at);
        if (!outcome.ok) {
          tellOutcome(outcome, '');
          set({ busy: null, step: null });
          if (outcome.reason === 'SILENT') void approvalsAfter(owner, at, () => true);
          return;
        }
        taken({ key: outcome.value });
        void approvalsAfter(owner, at, (approvals) => approvals.agents.some((agent) => agent.address === outcome.value.address), (approvals) => ({ agents: approvals.agents }));
      }
      if (needFee && config.builder) {
        set({ busy: 'builder', step: { at: of, of } });
        const outcome = await approveBuilder({ provider, owner, builder: config.builder });
        if (!mine(owner, at)) return;
        if (outcome.ok) {
          taken({ fee: true });
          void approvalsAfter(owner, at, (approvals) => orderBuilder(config.builder, approvals.builderApproved) !== null, (approvals) => ({ builderApproved: approvals.builderApproved }));
        } else {
          tellOutcome(outcome, '');
        }
      }
      set({ busy: null, step: null });
      if (accessOf(get()) === 'ready') set({ note: { text: say('store.on'), ok: true } });
    },

    async renew(provider) {
      const { owner, profile, agent, days, busy, signing } = get();
      if (!owner || !profile || busy) return;
      if (signing) return void set({ note: { text: say('store.finishWallet'), ok: false } });
      /* Only a working key is renewed from its line; one that has ended is turned on again as any other. */
      if (!agent || !agentReady(agent, profile.agents)) return get().enable(provider);
      const at = generation;
      set({ busy: 'key', step: { at: 1, of: 1 }, note: null });
      const config = await freshConfig(owner, at);
      if (!mine(owner, at)) return;
      if (!config?.open) return void set({ busy: null, step: null, note: { text: PAUSED_WORDS(), ok: false } });
      const outcome = await approveKey({ provider, owner, days, keep: agent, onWait: () => set({ settling: true }) });
      set({ settling: false });
      if (!mine(owner, at)) return;
      // The vault's key whatever happened: the new one when taken, the working one back when not.
      await loadKey(owner, at);
      set({ busy: null, step: null });
      if (!outcome.ok) {
        tellOutcome(outcome, '');
        if (outcome.reason === 'SILENT') void renewUnanswered(owner, at, agent);
        return;
      }
      taken({ key: outcome.value });
      set({ note: { text: say('store.renewed', { count: days }), ok: true } });
      void approvalsAfter(owner, at, (approvals) => approvals.agents.some((a) => a.address === outcome.value.address), (approvals) => ({ agents: approvals.agents }));
    },

    async off(provider) {
      const { owner, busy } = get();
      if (!owner || busy) return;
      const at = generation;
      set({ busy: 'off', note: null, armed: false });
      const outcome = await turnOff({ provider, owner, onWait: () => set({ settling: true }) });
      set({ settling: false });
      if (!mine(owner, at)) return;
      await loadKey(owner, at);
      tellOutcome(outcome, say('store.off'));
      set({ busy: null });
      if (outcome.ok) taken({ off: true });
      void approvalsAfter(owner, at, () => true);
    },

    toSpot(provider, usd) {
      const words = { usd: `$${usd.toFixed(2)}` };
      return byWallet('move', (owner) => moveToSpot({ provider, owner, usd }), {
        done: () => say('store.moved', words),
        short: () => say('store.moveShort', words),
        after: () => Promise.all([get().readOutcomes(), get().reread()]),
      });
    },

    moveMoney(provider, move) {
      const words = { usd: `$${(move.cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, ...move.names };
      return byWallet('move', (owner) => moveBetween({ provider, owner, from: move.from, to: move.to, token: move.token, cents: move.cents }), {
        done: () => say('store.movedTo', words),
        short: () => say('store.moveShortFrom', words),
        after: () => get().reread(),
      });
    },

    oneBalance(provider) {
      const { owner, profile, config } = get();
      const builders = [BUILDER_ADDRESS, config?.builder];
      if (!owner || !profile || !offersOneBalance({ owner, mode: profile.mode, exists: profile.exists, builders })) return Promise.resolve(false);
      const at = generation;
      return byWallet('mode', (who) => setOneBalance({ provider, owner: who, builders }), {
        done: () => say('store.oneBalance'),
        short: () => say('store.moveNotSent'),
        after: () => {
          modeChanged(owner);
          return modeAfter(owner, at);
        },
      });
    },

    async marginSure() {
      const { owner, profile } = get();
      if (!owner || !profile) return false;
      const at = generation;
      const mode = await readMode(owner).catch(() => null);
      const known = get().profile;
      if (!known || !mine(owner, at)) return false;
      if (marginDecides({ known: known.mode, now: mode, changedAt: modeChangedAt, at: Date.now() })) return true;
      /* Hyperliquid has another mode than the page: read it so, and what was read under the old one goes. */
      if (mode !== null && mode !== known.mode) {
        modeChangedAt = Date.now();
        modeReadAt = Date.now();
        set({ profile: { ...known, mode } });
        await refresh('trade');
      }
      return false;
    },

    place(request, live) {
      /* The account holder at the press: the Scalp desk's priority is weighed for this account only, as the order leaves. */
      const payer = get().owner;
      /* Above 20× the person's word on liquidation comes first — from the ticket, the chart and the book alike; an order on
         a held market goes at the position's own leverage, so that is the one weighed. */
      const leverage = heldTerms(get().account, request.coin)?.leverage ?? request.leverage;
      if (consentMissing({ ...request, leverage }, useForm.getState().consent)) {
        set({ note: { text: problemWords('CONSENT'), ok: false } });
        return Promise.resolve(null);
      }
      /* The order's ids, made before it goes: its own (the caller's, or a new one), and the exits' an order with TP and SL
         goes under. The Scalp desk's meter times this order by them; an algorithm's order is timed, if at all,
         by its own start. */
      const id = live?.id ?? newOperationId();
      const exits = request.tp || request.sl ? exitId() : undefined;
      return trade({
        act: 'order',
        coin: request.coin,
        opens: request.reduceOnly !== true,
        lock: live?.alone ? 'alone' : 'order',
        timed: request.algo ? undefined : exits ? [id, exits] : [id],
        run: async (t) => {
          const market = (await markets()).find((m) => m.coin === request.coin);
          /* The ticket's promise at the press: counted as the ticket counts it and kept under the order's id before
             the order goes — the exits' id too, which an order with TP and SL goes under. Never in the order's way: a promise
             that cannot be made or kept is dropped and the order goes as it would have. An algorithm's order keeps none.
             Without the ticket's book (a click on the book) the one the page holds is priced. The smart order's Passive
             (`rest`) is counted at the price the tools send it at: `passiveRequest`, the same top and middle. */
          const book = live?.book !== undefined ? live.book : null;
          const receipts = useReceipts.getState();
          return sendWithPromise({
            make: () => {
              const { owner, profile, config, accounts } = get();
              if (!market || !owner || request.algo) return null;
              const sent = live?.rest ? passiveRequest(request, live.rest, market) : request;
              if (!sent) return null;
              return livePromise({ id, alt: exits ? [exits] : [], owner, request: sent, market, account: accountFor(accounts, request.coin), taker: profile?.takerRate ?? null, maker: profile?.makerRate ?? null, builderRides: builderRides(builderStanding(config, profile)), builderCounted: config === null || config.builder !== null, book: book ?? heldBook(request.coin), at: Date.now() });
            },
            keep: (promise) => receipts.keep(promise),
            settle: (id, answer) => receipts.settle(id, answer),
            send: async (promise) => {
              /* The desk's priority, read as the order leaves — on an immediate order placed by hand, where its
                 switch (on screen, a rate chosen, the stake, the whole account seen quiet, a balance that covers the fee)
                 gives it one, at the price its review counted the fee at, at the position's terms, never above what the
                 review showed, and never while another action of this page that takes it off is out. Its fee is counted
                 while it is out and written down only once Hyperliquid took it; an order stopped before this moment never
                 reaches here. The account it is weighed on is read here, the tools' own way, and lent to the tools' one
                 read of it (`lentAccount`): they take it as `placeOrder` starts, before anything there waits — the fee and
                 the order stand on one read. With no priority in play nothing is read here: the order goes as it did. */
              const dex = dexOfCoin(request.coin);
              const asked = actionsSent();
              const weighed = PRIORITY && market && payer && priorityInPlay(request, payer) ? await tradeAccount(payer, dex, t.engine).catch(() => null) : null;
              const going = weighed && payer ? priorityGoing(request, live?.priorityPx ?? priceNow(request.coin), payer, Date.now(), { account: weighed, ...(live && 'priorityReview' in live ? { reviewed: live.priorityReview ?? null } : {}) }) : { request, ride: null };
              lentAccount = weighed && payer ? { owner: payer, dex, account: weighed, actions: asked } : null;
              const placing = t.placeOrder(going.request, { market, book: live?.book, priceAgeMs: live?.priceAgeMs ?? null, id: promise ? (promise.id as Cloid) : id, exitId: exits, rest: live?.rest });
              lentAccount = null;
              const outcome = await placing;
              if (going.ride) priorityAnswered(going.ride, outcome, { after: () => priorityFeed?.after(), refused: () => priorityFeed?.refused() });
              return outcome;
            },
          });
        },
      });
    },

    async readOutcomes() {
      const owner = get().owner;
      if (!owner) return;
      const at = generation;
      /* Only the newest read is kept: a poll that started before a trade never puts back what the trade changed. */
      const ask = ++outcomeReads;
      const [read, orders] = await Promise.all([readOutcomeHoldings(owner).catch(() => null), readOutcomeOrders(owner).catch(() => null)]);
      if (!mine(owner, at) || ask !== outcomeReads) return;
      if (read) set({ outcomes: read });
      if (orders) set({ outcomeOrders: orders });
    },

    async readSpotBalances() {
      const owner = get().owner;
      if (!owner) return;
      const at = generation;
      /* Only the newest read is kept, as the outcome markets' own: a poll that started before a trade never puts back what it changed. */
      const ask = ++outcomeReads;
      const read = await readOutcomeHoldings(owner).catch(() => null);
      if (mine(owner, at) && ask === outcomeReads && read) set({ outcomes: read });
    },

    async placeSpot(request, live) {
      /* Spot trades open only where the build names it (`RXN_SPOT_TRADE`) — whoever asks. */
      if (!SPOT_TRADE) return null;
      const { perp, words, alone, ...pair } = live;
      const outcome = await trade<SpotOutcome>({
        act: 'order',
        coin: perp,
        /* A buy opens: it waits for an open RXN (`RXN_PAUSED`); a sale of a token held adds no risk and goes paused too. */
        opens: request.side === 'buy',
        lock: alone ? 'alone' : 'order',
        words,
        run: (t) => t.placeSpot(request, pair),
      });
      await get().readSpotBalances();
      /* The venue's balance can trail a fill: read again soon — only once the order went (signed and sent). */
      if (wentOut(outcome)) settleSpotBalances();
      return outcome;
    },

    async cancelSpot(request) {
      const outcome = await trade({ act: 'cancel', coin: request.perp, opens: false, pending: request.oid, run: (t) => t.cancelSpot(request) });
      await get().readSpotBalances();
      if (wentOut(outcome)) settleSpotBalances();
      return outcome;
    },

    async cancelOutcome(coin, oid) {
      const n = Number(coin.slice(1));
      const outcome = await trade({ act: 'cancel', coin, opens: false, pending: oid, words: (o) => (o.ok ? say('outcome.cancelled') : outcomeWords(o, 'cancel', coin)), run: (t) => t.cancelOutcome({ outcome: Math.floor(n / 10), side: n % 10 === 1 ? 1 : 0, oid }) });
      await get().readOutcomes();
      return outcome;
    },

    async placeOutcome(request, live) {
      /* Outcome trades open only where the build's Predictions tab trades (`RXN_PREDICTIONS=trade`) — whoever asks. */
      if (PREDICTIONS !== 'trade') {
        set({ note: { text: say('outcomeProblem.NOT_ENABLED'), ok: false } });
        return null;
      }
      const outcome = await trade<ToolOutcome & Readonly<{ quote: OutcomeQuote | null }>>({
        act: 'order',
        coin: `#${request.outcome * 10 + request.side}`,
        /* A buy opens: it waits for an open RXN (`RXN_PAUSED`); a sale of shares held only reduces and goes paused too. */
        opens: request.action === 'buy',
        lock: 'order',
        words: (o) => outcomeTradeWords(o, request.action, live.label),
        run: (t) => t.placeOutcome(request, { quote: live.quote, feeScale: live.feeScale, book: live.book, priceAgeMs: live.priceAgeMs ?? null }),
      });
      await get().readOutcomes();
      return outcome;
    },

    cancel(coin, oid) {
      /* The Guard's × turns it off for the market — cancelled alone, the keeper would place it again. */
      if (get().orders?.some((o) => o.oid === oid && isGuardCloid(o.cloid))) return get().setGuard(coin, false);
      return trade({ act: 'cancel', coin, opens: false, pending: oid, run: (t) => t.cancelOrder({ coin, oid }) });
    },

    async modify(coin, oid, price) {
      /* The order keeps its `cloid` when moved: its receipt is told, so the new price is never taken for the book's move. */
      const cloid = get().orders?.find((o) => o.oid === oid)?.cloid ?? null;
      const outcome = await trade({ act: 'modify', coin, opens: false, pending: oid, run: (t) => t.modifyOrder({ coin, oid, price }) });
      if (outcome?.ok && cloid) {
        try {
          useReceipts.getState().moved(cloid);
        } catch {
          /* A device that keeps nothing: the move stands without its receipt's word. */
        }
      }
      return outcome;
    },

    close(coin, share = 1, limit) {
      return trade({ act: 'close', coin, opens: false, key: `close:${coin}`, run: (t) => t.closePosition(limit ? { coin, share, coins: limit.coins, side: limit.side } : { coin, share }) });
    },

    positionTpsl(coin, tp, sl) {
      return trade({ act: 'tpsl', coin, opens: false, key: `tpsl:${coin}`, run: (t) => t.setPositionTpsl({ coin, tp, sl }) });
    },

    setGuard(coin, on) {
      const owner = get().owner;
      if (!owner) return Promise.resolve(null);
      pace.went(coin);
      const { [coin]: _, ...words } = get().guardWords;
      set({ guards: rememberGuard(owner, coin, on), guardWords: words });
      /* With no position and no Guard standing, the choice waits for the next position here. */
      const held = get().account?.positions.some((p) => p.coin === coin && p.size !== 0) === true;
      const standing = get().orders?.some((o) => o.coin === coin && isGuardCloid(o.cloid)) === true;
      if (!held && !standing) return Promise.resolve(null);
      return trade({ act: on ? 'guardOn' : 'guardOff', coin, opens: false, key: `guard:${coin}`, run: (t) => t.setGuard({ coin, on }) });
    },

    margin(coin, usd) {
      /* Margin in only moves the liquidation away and goes paused too; margin out waits for an open RXN. */
      return trade({ act: 'margin', coin, opens: usd < 0, key: `margin:${coin}`, run: (t) => t.adjustMargin({ coin, usd }) });
    },

    twap(request) {
      const owner = get().owner;
      const leverage = heldTerms(get().account, request.coin)?.leverage ?? request.leverage ?? 1;
      if (consentMissing({ leverage, reduceOnly: request.reduceOnly }, useForm.getState().consent)) {
        set({ note: { text: problemWords('CONSENT'), ok: false } });
        return Promise.resolve(null);
      }
      return trade({
        act: 'twap',
        coin: request.coin,
        opens: request.reduceOnly !== true,
        lock: 'twap',
        run: async (t) => {
          /* The algorithm journal notes the run beside the TWAP — never in its way (`withRunNote`). */
          const outcome = await withRunNote({ before: () => pressOf(get(), request.coin), send: () => t.placeTwap(request), after: (press, o) => twapNoted(press, request, o) });
          if (owner && outcome.ok && outcome.twapId !== null && outcome.size) rememberTwap(owner, { twapId: outcome.twapId, coin: request.coin, side: request.side, size: Number(outcome.size), minutes: request.minutes, at: Date.now() });
          return outcome;
        },
      });
    },

    stopTwap(coin, twapId) {
      return trade({ act: 'twapCancel', coin, opens: false, run: (t) => t.cancelTwap({ coin, twapId }) });
    },

    /** Everything flat in one go: works paused too — it only ever reduces. */
    async panic() {
      const { owner, agent, profile } = get();
      const t = toolsNow();
      if (!owner || !agent || !profile || !t || get().busy === 'panic') return null;
      const at = generation;
      set({ busy: 'panic', note: null, armed: false });
      panics += 1;
      let outcome: PanicOutcome | null = null;
      try {
        outcome = await t.panic();
        /* A dex the panic found holding money is read from now on. */
        join(outcome.dexes);
        /* Outcome markets' resting orders (HIP-4) go too — nothing new fills; shares held are not positions and stay. */
        /* Its own step: whatever becomes of it, the perps' words above stay the perps'. */
        let resting: readonly PerpOrder[] | null = null;
        let outcomesLeft = false;
        try {
          resting = await readOutcomeOrders(owner);
          if (resting.length > 0) outcomesLeft = !(await t.cancelOutcomes(resting.map((o) => ({ outcome: Math.floor(Number(o.coin.slice(1)) / 10), side: Number(o.coin.slice(1)) % 10 === 1 ? (1 as const) : (0 as const), oid: o.oid })))).ok;
        } catch {
          /* A read that failed says nothing of outcome orders where the build has no Predictions to hold any. */
          outcomesLeft = PREDICTIONS !== 'off';
        }
        const failed = outcome.steps.find((step) => !step.outcome.ok);
        const silent = outcome.missing.filter((m) => m.startsWith(UNANSWERED)).map((m) => (m === `${UNANSWERED} Hyperliquid` ? say('panic.ownPerps') : m.slice(UNANSWERED.length + 1)));
        const twapsLeft = outcome.missing.filter((m) => m.startsWith('TWAP'));
        /* The tools name a TWAP by its coin; TWAPs not read at all are said in the page's words. */
        const twapNames = twapsLeft.map((m) => (m === 'TWAPs (not read)' ? say('panic.twapsUnread') : m));
        const words = outcome.ok
          ? say('panic.flat', { closed: outcome.closed.length ? 'some' : 'none', markets: outcome.closed.map(marketWord).join(', '), twaps: outcome.twapsStopped })
          : silent.length
            ? say('panic.silent', { dexes: silent.join(', '), twaps: twapsLeft.length ? 'yes' : 'no' })
            : outcome.open.length
              ? (outcome.onBook ?? []).some((b) => b.state === 'resting') && outcome.open.every((coin) => outcome!.onBook!.some((b) => b.coin === coin && b.state === 'resting'))
                ? say('panic.onBook', { markets: outcome.open.map(marketWord).join(', ') })
                : say('panic.open', { markets: outcome.open.map(marketWord).join(', ') })
            : twapsLeft.length
              ? say('panic.twapsLeft', { twaps: twapNames.join(', ') })
              : outcome.missing.length
                ? say('panic.noPrice', { markets: outcome.missing.map(marketWord).join(', ') })
              : failed
                ? outcomeWords(failed.outcome, failed.step === 'close' ? 'close' : failed.step === 'twap' ? 'twapCancel' : 'cancel', '')
                : problemWords('');
        if (mine(owner, at)) set({ note: { text: outcomesLeft ? say('panic.outcomesLeft', { words, where: PREDICTIONS !== 'off' ? 'predictions' : 'hyperliquid' }) : words, ok: outcome.ok && !outcomesLeft } });
        if (resting && resting.length > 0) void get().readOutcomes();
      } catch {
        if (mine(owner, at)) set({ note: { text: SILENT_WORDS(), ok: false } });
      } finally {
        if (mine(owner, at)) set({ busy: null });
      }
      if (mine(owner, at)) await refresh('twap');
      return outcome;
    },

    takeLock: (lock) => takeLock(lock),
    freeLock: (mark) => freeLock(mark),

    tools: () => toolsNow(),

    reread: () => refresh('trade'),

    async isOpen() {
      const owner = get().owner;
      if (!owner) return false;
      if (Date.now() - (get().config?.at ?? 0) < OPEN_FRESH_MS) return get().config?.open === true;
      /* The server's word read now; not read — null, never «closed» nor «open». */
      const config = await readConfig().catch(() => null);
      if (!config) return null;
      if (mine(owner, generation)) set({ config });
      return config.open;
    },

    scale(request, live) {
      const leverage = heldTerms(get().account, request.coin)?.leverage ?? request.leverage;
      if (consentMissing({ leverage, reduceOnly: request.reduceOnly }, useForm.getState().consent)) {
        set({ note: { text: problemWords('CONSENT'), ok: false } });
        return Promise.resolve(null);
      }
      return trade({
        act: 'scale',
        coin: request.coin,
        opens: request.reduceOnly !== true,
        lock: 'order',
        run: async (t) => {
          /* An algorithm spends the address's requests only above the reserve kept for the Guard and Panic: one for each
             rung and one for the leverage. */
          const budget = maySpend({ limit: await t.rateLimit(), spent: 0 }, request.count + 1);
          if (!budget.ok) return { ok: false, state: 'refused', id: null, problems: [budget.code], legs: [], detail: budgetWords(budget) } satisfies ToolOutcome;
          const market = (await markets()).find((m) => m.coin === request.coin);
          /* The algorithm journal notes the ladder's run beside it — never in its way (`withRunNote`). */
          /* The ticket's DCA orders are a trade's, each rung under its own id: no algorithm's run of their own. */
          if (request.exits) return t.placeScale(request, { market, book: live?.book });
          return withRunNote({ before: () => pressOf(get(), request.coin, live?.book), send: () => t.placeScale(request, { market, book: live?.book }), after: (press, o) => scaleNoted(press, request, o) });
        },
        words: (o) => (o.problems[0]?.startsWith('BUDGET') && o.detail ? o.detail : outcomeWords(o, 'scale', request.coin)),
      });
    },

    trailing(request) {
      return trade({ act: 'trailing', coin: request.coin, opens: false, key: `tpsl:${request.coin}`, run: (t) => t.placeTrailing(request) });
    },

    ladder(request) {
      return trade({ act: 'ladder', coin: request.coin, opens: false, key: `tpsl:${request.coin}`, run: (t) => t.setExitLadder(request) });
    },

    breakeven(coin) {
      return trade({ act: 'breakeven', coin, opens: false, key: `tpsl:${coin}`, run: (t) => t.breakeven({ coin }) });
    },

    breakevenOrder(request) {
      return trade({ act: 'breakeven', coin: request.coin, opens: false, key: `tpsl:${request.coin}`, run: (t) => t.breakevenOrder(request) });
    },

    flip(coin) {
      const held = heldTerms(get().account, coin);
      /* The word on liquidation above 20×, at the position's own leverage; the size is read by the tools, fresh. */
      if (held && consentMissing({ leverage: held.leverage, reduceOnly: false }, useForm.getState().consent)) {
        set({ note: { text: problemWords('CONSENT'), ok: false } });
        return Promise.resolve(null);
      }
      return trade({ act: 'order', coin, opens: true, lock: 'order', run: (t) => t.flipPosition({ coin }) });
    },

    cancelMarket(coin, keepExits, only) {
      return trade({ act: 'cancelMarket', coin, opens: false, key: `cancel:${coin}`, run: (t) => t.cancelMarketOrders({ coin, keepExits, only }) });
    },
  };
});

/* The account as each read of it lands, kept for the tab's next page (`kept-account.ts`) under the moment it was read —
   and the list of markets as this page read it (`marketsAt` above nought: never a list this page only took over). */
if (typeof window !== 'undefined')
  useTrading.subscribe((now, before) => {
    if (now.accountsAt !== before.accountsAt) keepAccount(now);
    if (now.markets !== before.markets && now.markets && marketsAt > 0) keepMarkets({ at: marketsAt, for: marketsFor, list: now.markets, collateral: collateralEntries() });
  });

/* The algorithm journal reads the account's TWAPs as they are read: what each executed, its end. Never in their way. */
watchTwaps(useTrading);

/* The market's socket follows the connected account: its owner, and the dexes of its live TWAPs. */
if (ONE_FEED && typeof window !== 'undefined') followTrading(useTrading);

/* The Scalp desk's priority switch is told what only the trading code knows, while it is on screen: the
   account's stake and mode, HYPE's price — its spot pair's middle, or its perp's mark — and what the ticket's order is worth. */
export function priorityFeedDeps(): PriorityFeedDeps {
  return {
    owner: () => useTrading.getState().owner,
    summary: (user) => info({ type: 'delegatorSummary', user: user.toLowerCase() }, undefined, hlFetch),
    abstraction: (user) => info({ type: 'userAbstraction', user: user.toLowerCase() }, undefined, hlFetch),
    /* The whole account (`engine/priority-hold.ts`), read fresh — never an answer kept from before an action. */
    rateLimit: (user) => info({ type: 'userRateLimit', user: user.toLowerCase() }),
    ledger: (user, since) => info({ type: 'userNonFundingLedgerUpdates', user: user.toLowerCase(), startTime: Math.max(0, Math.floor(since)) }),
    twaps: (user) => info({ type: 'twapHistory', user: user.toLowerCase() }),
    own: () => ownRequests(),
    /* Hyperliquid's clock as the trade tools last saw it — on their reads and the page's tick, which feeds their engine
       once they stand (made here if need be): a transfer's time in the ledger is weighed against it, and without it no
       priority is promised (`CLOCK`). */
    venueNow: () => useTrading.getState().tools()?.engine.venueNow() ?? null,
    modeHint: () => useTrading.getState().profile?.mode ?? null,
    hypePx: () => {
      const spot = useSpot.getState();
      const pair = spot.pairs.get('HYPE');
      return (pair ? (spot.mids[pair.coin] ?? pair.mid) : null) ?? priceNow('HYPE');
    },
    ticketUsd: () => {
      const { markets, accounts } = useTrading.getState();
      const coin = useMarket.getState().coin;
      return ticketUsd({ form: useForm.getState().form, coin, market: markets?.find((m) => m.coin === coin) ?? null, account: accountFor(accounts, coin), price: priceNow(coin) });
    },
    onChange: (listener) => {
      const offs = [
        useTrading.subscribe((now, before) => (now.owner !== before.owner || now.markets !== before.markets || now.accounts !== before.accounts || now.profile?.mode !== before.profile?.mode) && listener()),
        useForm.subscribe((now, before) => now.form !== before.form && listener()),
        useMarket.subscribe((now, before) => (now.coin !== before.coin || now.ctx !== before.ctx) && listener()),
        useSpot.subscribe((now, before) => now.mids !== before.mids && listener()),
      ];
      return () => offs.forEach((off) => off());
    },
  };
}
if (PRIORITY && typeof window !== 'undefined') priorityFeed = startPriorityFeed(priorityFeedDeps());
