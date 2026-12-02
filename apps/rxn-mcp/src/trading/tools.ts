/**
 * Stage 2 — orders, behind `RXN_MCP_TRADING=1`. Every action is two calls: a preview (what exactly, what it costs, what
 * it risks, whether the mandate allows it) and `execute_preview` with the preview's id — which checks it all again on
 * fresh reads, sends it through RXN's trade tools (`apps/rxn/lib/trading/tools/` — the terminal's own: the engine's
 * orders, preflight, ids and «never sent twice») and answers with a receipt in Hyperliquid's own words.
 *
 * Two ways to sign, never a key on a server:
 * - **Agent key** in the person's environment (a local server: stdio, or HTTP on this machine): the key the person
 *   approved on Hyperliquid, under the mandate they signed in their wallet (`mandate.ts`). It trades; it cannot
 *   withdraw or transfer (`signer.ts`).
 * - **A link** (no key): the preview comes with its full price and a link to rxn.gg that fills the whole ticket — the
 *   hosted server's own preview (`apps/rxn/lib/mcp/preview.ts`, `apps/rxn/lib/trading/ticket-link.ts`); rxn.gg prices it
 *   again on live data, and the person reviews it and sends it there with the ticket's button — the first order from a
 *   link always asks them to confirm — signed by the RXN key their wallet approved.
 *
 * The Guard is on for every position the agent opens (`GUARD.defaultOn`); the agent has no tool to turn it off.
 * RXN's fee rides as on the terminal. A stop moved away or cancelled is weighed against the mandate's loss budget like
 * a new order (`stopChangeProblem`); a stop brought closer always goes.
 *
 * A way out — a close, a reduce-only order, a stop brought closer, a cancel of what would open — reads only what it needs
 * and from the weight kept for protection: neither the agent's own reads, nor a dex that does not answer, nor history that
 * cannot be counted stop it. What opens must see the whole budget: anything not read refuses it, never counts as zero.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { dexOfCoin } from '../../../rxn/engine/dexes.ts';
import { hyperliquidAccountUrl, type PerpAccount, type PerpOrder } from '../../../rxn/engine/info.ts';
import { IntentEngine, type LegOutcome } from '../../../rxn/engine/intent.ts';
import { venueGate, type VenueNote } from '../../../rxn/engine/venue-order.ts';
import { defaultLeverage, HYPERLIQUID_BASE_TAKER_RATE, leverageCeiling, MARKET_CLOSE_SLIPPAGE } from '../../../rxn/engine/market.ts';
import { agentExitId, agentOperationId } from '../../../rxn/lib/agents/tag.ts';
import { skillOperationId } from '../../../rxn/engine/skill.ts';
import { GUARD, guardViews, isGuardCloid } from '../../../rxn/lib/trading/tools/guard.ts';
import { hyperliquidRateOn, impactUsd, type DepthBook, type OrderQuote } from '../../../rxn/lib/trading/tools/quote.ts';
import { bookCloseLine } from '../../../rxn/engine/book-close.ts';
import { builderRides, createTradeTools, positionViews, type BuilderStanding, type TradeTools } from '../../../rxn/lib/trading/tools/tools.ts';
import type { OrderRequest, ToolOutcome } from '../../../rxn/lib/trading/tools/types.ts';
import { APP, WeightSpentError, type Hl, type Protective } from '../hl.ts';
import { findMarket, round, usd, type DexMarket, type MarketData, type MarketReader } from '../market.ts';
import { ToolError, type Session, type Tool, type ToolResult } from '../protocol.ts';
import { orderRequestOf, QUOTE_WORDS, quoteView } from '../tools/read.ts';
import { guardView, keylessPreview, linkSign } from '../../../rxn/lib/mcp/preview.ts';
import { dayLimitSet, dayLimitText, type DayLimit } from '../../../rxn/engine/day-limit.ts';
import { budgetView, inMandate, mandateLeverage, openProblem, openRisk, pnlOfFills, pnlOfFunding, realizedLoss, type Mandate, type MandateUsage, type OpenCheck, type PnlRow, type PositionRisk, type RestingRisk, type StopLeg } from './mandate.ts';
import type { Signer } from './signer.ts';
import { noteWords, splitIo, type SplitNote } from '../../../rxn/lib/trading/sub-builders.ts';
import { goesOut, PREVIEW_MS, TRADE_SCHEMAS } from './contract.ts';
import { createStanding, RXN_SITE, type Standing } from './standing.ts';

/** A preview no longer stands when the order's risk grew past this share of what was previewed (the price moved). */
export const DRIFT = 0.1;
/** Hyperliquid gives at most this many fills a read; the mandate's loss reads this many pages at most. */
const FILLS_PAGE = 2_000;
const FUNDING_PAGE = 500;
const MAX_PAGES = 5;
/** RXN's rate on a close — what a stop's exit pays on top of Hyperliquid's taker rate. */
const RXN_EXIT_RATE = 0.0002;
/** How often the Guards are read to keep them, however often get_mandate is asked. */
const GUARD_KEEP_MS = 15_000;
/** How far before the last row of the history each look asks again: a row may land a little late. */
const REREAD_MS = 300_000;

export type TradingDeps = Readonly<{
  hl: Hl;
  markets: MarketReader;
  now: () => number;
  fetch?: typeof fetch;
  /** The person's agent key as a signer, or null — link mode. */
  signer: Signer | null;
  /** The mandate the person signed (its signature already checked), with the key. */
  mandate: Mandate | null;
  site?: string;
  testnetBuilder?: string | null;
  /**
   * The agent from rxn.gg's market this server runs (`RXN_MCP_AGENT`): every order it opens carries the agent's
   * tag in its `cloid`, so its creator's share is counted from those fills only — never the person's own trades.
   */
  marketAgent?: Readonly<{ id: string; n: number; name: string }> | null;
  /**
   * The skill the market agent runs under (`RXN_SKILL`, `engine/skill.ts`): an order it opens alone carries the
   * skill's mark beside the agent's number, so its passport counts the fills under that skill and version. A bracket has
   * no room for the mark: what it opens is the agent's, under no skill.
   */
  skill?: Readonly<{ name: string; version: number; mark: string }> | null;
  /**
   * The account's day limit on this device (`RXN_MCP_DAY_LIMIT`): the same rule as rxn.gg's ticket, counted from
   * the same account's fills — what was lost by hand counts for the agent. Asked by the trade tools before every order
   * that opens; null — none.
   */
  dayLimit?: DayLimit | null;
  /**
   * Hyperliquid's own rules on every order the trade tools send (`RXN_VENUE_RULES`, `engine/venue-order.ts`): a
   * way out on a dex closed to the account goes reduce-only, an order that only opens there is refused before it is
   * signed. Off when not said: every action is what it always was.
   */
  venueRules?: boolean;
  /**
   * Sub-builders: the deployment's ceiling on the shares of one order (`RXN_SUB_BUILDERS` and
   * `RXN_SUB_BUILDER_CEILING`, the engine's `deploymentCeilingOf`). Set, the key signs and sends through the site's own
   * wrapper (`splitIo`): the engine writes the list under the ceiling and the key signs only that; none — every order is
   * signed as it always was, and the key refuses any `s`.
   */
  subBuilderCeiling?: number | null;
}>;

type OrderPreview = Readonly<{ kind: 'order'; request: OrderRequest; coins: number; atRiskUsd: number | null; reduces: boolean; label: string }>;
type ClosePreview = Readonly<{ kind: 'close'; coins: readonly string[]; share: number; label: string }>;
type CancelPreview = Readonly<{ kind: 'cancel'; coin: string; oid: number; label: string }>;
type ProtectPreview = Readonly<{ kind: 'protect'; coin: string; tp: number | null; sl: number | null; guard: boolean; label: string }>;
type Preview = (OrderPreview | ClosePreview | CancelPreview | ProtectPreview) & Readonly<{ id: string; expiresAt: number; link: string | null }>;

const PREVIEW_KEY = 'preview:';

class HistoryTooLong extends ToolError {}
/** Hyperliquid serves only the 10 000 most recent fills: a look from the start past that cannot see the first ones. */
class HistoryCapped extends ToolError {}
/** How many fills Hyperliquid serves back (docs, `userFillsByTime`). */
const FILLS_SERVED = 10_000;

/**
 * What Hyperliquid's own rules did to an order, in one or two sentences: refused — the rule's own sentence; sent
 * carrying reduce-only — how, and why the rest does not open.
 */
export function rulesWords(note: VenueNote): string {
  const why = note.refusal?.words ?? null;
  if (note.send === 'refuse') return why ?? 'Hyperliquid’s own rules on this market refuse what the order opens.';
  const how =
    note.reach === 'flips'
      ? 'Sent reduce-only: it closes what is held, and the part past the position does not open.'
      : note.reach === 'unread'
        ? 'Sent reduce-only: the position was not read, so the order only closes what is held.'
        : `Sent reduce-only: on ${note.dex} this account may only reduce, so the order cannot open past the position.`;
  return why && note.reach !== 'reduces' ? `${how} ${why}` : how;
}

/** Problems of the trade tools and the engine, in words. */
export const PROBLEM_WORDS: Readonly<Record<string, string>> = {
  ...QUOTE_WORDS,
  MARGIN: 'Not enough free margin.',
  MINIMUM: 'Under Hyperliquid’s $10 minimum order.',
  TICK: 'The price is not on the market’s tick.',
  LOT: 'The size is not on the market’s lot.',
  LIQUIDATION: 'The stop-loss is past the liquidation price.',
  STALE: 'The price is too old to trade on; preview again.',
  BUDGET: 'Too many actions for this account right now; wait a little.',
  GUARD_RATE: 'Too many new orders a minute.',
  GUARD_SIZE: 'Above the size limit.',
  HALTED: 'Everything is being closed; nothing new opens.',
  DUPLICATE: 'This operation was already sent once; it is never sent twice.',
  BUILDER: 'RXN’s fee was not approved; the order went without it.',
  LEVERAGE: 'Hyperliquid did not set the leverage.',
  HELD_TERMS: 'A position here is held at other leverage or margin; the order adds at the position’s terms.',
  NO_POSITION: 'No position on this market.',
  NO_ORDER: 'No such open order.',
  GUARD_ORDER: 'That is RXN’s Guard: it stays while the position is open.',
  NOT_MOVABLE: 'This order cannot be moved in place.',
  OLD_EXIT_LEFT: 'The new stop is placed but the old one is still listed: check the orders.',
  NEW_EXIT_UNSEEN: 'Hyperliquid did not answer and part of this is not on the orders: the old one of that kind stays. Check the orders.',
  SHARE: 'The share to close must be above 0 and at most 1.',
  SIZE: 'That share of the position is smaller than the market’s lot.',
  EMPTY: 'Nothing to send.',
  NO_LIQUIDATION: 'The position has no liquidation price — nothing for the Guard to stand ahead of.',
  INSIDE: 'The price is already inside the Guard’s room; it cannot be placed without firing.',
  NOT_SENT: 'Not sent.',
  VENUE_RULE: 'Hyperliquid’s own rules on this market refuse what the order opens: see rules.',
  DAY_LOSS: 'The account’s day limit is reached: today’s loss is at the limit the person set. Nothing new opens until midnight on this server’s machine; closing, cancelling and stops still go.',
  DAY_VOLUME: 'The account’s day limit is reached: today’s volume is at the limit the person set. Nothing new opens until midnight on this server’s machine; closing, cancelling and stops still go.',
  DAY_VOLUME_ORDER: 'This order would take today’s volume past the account’s day limit: a smaller one may still go (get_mandate says what is left).',
  DAY_LEVERAGE: 'The account’s day limit allows less leverage than this order: lower it (get_mandate says the ceiling).',
  DAY_UNREAD: 'Today’s fills could not be read, so the account’s day limit cannot be checked: nothing new opens until they are. Try again.',
};

const words = (codes: readonly string[]) => codes.map((code) => ({ code, words: PROBLEM_WORDS[code] ?? code }));

function legView(leg: LegOutcome) {
  switch (leg.kind) {
    case 'filled':
      return { result: 'filled', size: leg.size, averagePrice: leg.averagePrice, oid: leg.oid };
    case 'resting':
      return { result: 'resting', oid: leg.oid };
    case 'waiting':
      return { result: 'waiting for its trigger' };
    case 'error':
      return { result: 'refused', detail: leg.detail };
    default:
      return { result: 'done' };
  }
}

/** A receipt: what Hyperliquid said, in its own words, with the operation's id. */
/** What Hyperliquid's own rules do to an order, as a preview and a receipt say it. */
const ruleView = (n: VenueNote) => ({ coin: n.coin, sent: n.send === 'refuse' ? 'refused' : 'reduce-only', ...(n.refusal ? { code: n.refusal.code } : {}), words: rulesWords(n) });

function receiptOf(outcome: ToolOutcome, preview: Preview, now: number, extra: Readonly<Record<string, unknown>> = {}) {
  return {
    ok: outcome.ok,
    state: outcome.state,
    previewId: preview.id,
    action: preview.label,
    operationId: outcome.id,
    orders: outcome.legs.map(legView),
    problems: words(outcome.problems),
    detail: outcome.detail,
    at: new Date(now).toISOString(),
    /* What Hyperliquid's own rules did to it: only where they did something. */
    ...(outcome.rules && outcome.rules.length > 0 ? { rules: outcome.rules.map((n) => ({ coin: n.coin, sent: n.send === 'refuse' ? 'refused' : 'reduce-only', ...(n.refusal ? { code: n.refusal.code } : {}), words: rulesWords(n) })) } : {}),
    /* A close refused at the market for its oracle, sent again on the book: what it did, what is still open. */
    ...(outcome.onBook && outcome.onBook.length > 0 ? { onBook: outcome.onBook.map((b) => ({ ...b, words: bookCloseLine(b) })) } : {}),
    ...extra,
  };
}

/**
 * The rxn.gg terminal on a market — what a close, a cancel or a protection links to without a key: the person does it
 * there. An order links to the whole ticket instead (`apps/rxn/lib/trading/ticket-link.ts`, through `keylessPreview`).
 */
export function tradeLink(site: string, input: Readonly<{ coin: string }>): string {
  const url = new URL('/trade', site);
  url.searchParams.set('market', input.coin);
  return url.toString();
}

const isStop = (o: PerpOrder) => o.reduceOnly && o.triggerPrice !== null && (o.type === 'stopMarket' || o.type === 'stopLimit');
/** The operation an order belongs to (the engine's ids: an order and its bracket's legs share all but the last byte). */
const operationOf = (cloid: string | null): string | null => (cloid && /^0x[0-9a-f]{32}$/.test(cloid) ? cloid.slice(0, 32) : null);

/** A change of one market's stops, weighed before it is made: its orders as they would stand, and a new stop on the whole position. */
export type StopChange = Readonly<{ coin: string; orders: (orders: readonly PerpOrder[]) => readonly PerpOrder[]; extra?: number | null }>;

/**
 * One dex's positions and resting orders as the mandate weighs them. A position's stops are the reduce-only stops on its
 * other side (the person's stop-losses and the Guard), each with its size — none for one on the whole position; the legs
 * of a bracket still waiting for its order are that order's, not the position's. A resting order that may open carries
 * its bracket's stop-loss when it has one.
 */
export function risksOf(account: PerpAccount, all: readonly PerpOrder[], change?: StopChange, sweeps?: ReadonlyMap<string, number | null>): Readonly<{ positions: PositionRisk[]; resting: RestingRisk[] }> {
  const opening = all.filter((o) => !o.reduceOnly);
  const openingOps = new Set(opening.map((o) => operationOf(o.cloid)).filter((op): op is string => op !== null));
  const waitingLeg = (o: PerpOrder) => o.reduceOnly && openingOps.has(operationOf(o.cloid) ?? '');
  const ordersOn = (coin: string) => (change && change.coin === coin ? change.orders(all) : all);
  const positions = account.positions
    .filter((p) => p.size !== 0)
    .map((p): PositionRisk => {
      const long = p.size > 0;
      const stops: StopLeg[] = ordersOn(p.coin).filter((o) => o.coin === p.coin && isStop(o) && !waitingLeg(o) && o.side === (long ? 'sell' : 'buy')).map((o) => ({ trigger: o.triggerPrice!, size: o.positionTpsl && !(o.size > 0) ? null : o.size }));
      if (change && change.coin === p.coin && typeof change.extra === 'number') stops.push({ trigger: change.extra, size: null });
      return { coin: p.coin, size: p.size, entry: p.entry, margin: p.margin, leverage: p.leverage?.value ?? null, marginMode: p.leverage ? (p.leverage.type === 'cross' ? 'cross' : 'isolated') : null, mark: p.value !== null && p.size ? Math.abs(p.value / p.size) : null, stops, ...(sweeps ? { sweep: sweeps.get(p.coin) ?? null } : {}) };
    });
  const resting = opening.map((o): RestingRisk => {
    const op = operationOf(o.cloid);
    /* A resting order's bracket as the change would leave it: its stop cancelled, it stands for all it is worth. */
    const legs = op ? ordersOn(o.coin).filter((l) => l !== o && isStop(l) && operationOf(l.cloid) === op).map((l) => l.triggerPrice!) : [];
    const isBuy = o.side === 'buy';
    return { coin: o.coin, size: o.size, price: o.triggerPrice ?? o.limitPrice, isBuy, stop: legs.length === 0 ? null : isBuy ? Math.max(...legs) : Math.min(...legs) };
  });
  return { positions, resting };
}

/** A limit that only reduces still sells into the book: one past the band a market close goes with is not a way out but a giveaway. */
export function priceBandProblem(request: OrderRequest, mid: number | null): string | null {
  if (request.type !== 'limit' || request.tif === 'Alo' || typeof request.price !== 'number') return null;
  if (!mid) return 'No price to weigh this limit against right now: use preview_close, or try again.';
  const far = request.side === 'long' ? request.price > mid * (1 + MARKET_CLOSE_SLIPPAGE) : request.price < mid * (1 - MARKET_CLOSE_SLIPPAGE);
  return far ? `That price is more than ${MARKET_CLOSE_SLIPPAGE * 100}% through the market (${mid}): it could fill far from the price. Use preview_close, or a price within the band.` : null;
}

/**
 * The risk an order that opens is weighed at: with a stop, the ticket's loss at the stop — plus how far the book's middle
 * stands past the price the ticket used (a list some seconds old) and what sweeping the book costs on the way in and on
 * the way out — what it makes closing all the position, `held` with it, dearer — read off the book now;
 * null when the book cannot price it.
 * Without a stop, an isolated order loses what it puts up, however it fills.
 */
export function orderRisk(request: OrderRequest, quote: OrderQuote, book: DepthBook | null, held = 0): OpenCheck['atRisk'] | null {
  const { atRisk, ticket } = quote;
  if (atRisk.kind !== 'stop' || atRisk.usd === null || !(ticket.opening > 0)) return atRisk;
  const buy = request.side === 'long';
  const best = (buy ? book?.asks[0]?.price : book?.bids[0]?.price) ?? null;
  const other = (buy ? book?.bids[0]?.price : book?.asks[0]?.price) ?? null;
  const mid = best !== null && other !== null ? (best + other) / 2 : ticket.entry;
  const into = impactUsd(buy ? book?.asks : book?.bids, ticket.opening, mid);
  /* What is held already stands in the budget with its own way out: the order adds what it makes that dearer. */
  const exit = buy ? book?.bids : book?.asks;
  const whole = impactUsd(exit, ticket.opening + held, mid);
  const outOf = whole === null ? null : Math.max(0, whole - (impactUsd(exit, held, mid) ?? 0));
  const moved = Math.max(0, buy ? mid - ticket.entry : ticket.entry - mid) * ticket.opening;
  return into === null || outOf === null ? null : { usd: atRisk.usd + moved + into + outOf, kind: 'stop' };
}

export { goesOut, PREVIEW_MS };

export function tradingTools(deps: TradingDeps): readonly Tool[] {
  const { hl, signer, mandate } = deps;
  const now = deps.now;
  const site = (deps.site ?? RXN_SITE).replace(/\/$/, '');
  const agentMode = signer !== null && mandate !== null;
  if (signer && !mandate) throw new Error('An agent key needs the mandate the person signed (RXN_MANDATE).');
  const linksWork = hl.network === 'mainnet';

  const standing: Standing | null = agentMode ? createStanding({ hl, account: mandate!.account, agent: signer!.address, fetch: deps.fetch, now, site, testnetBuilder: deps.testnetBuilder }) : null;

  /**
   * What the mandate covers: its list (or, for «*», every perp) on dexes margined in USDC — the dollars its loss is counted
   * in, as each dex last said. Whether a dex answered this minute changes none of that; a dex that never yet said its token
   * is `missing`: the budget cannot be counted without it, so nothing opens — a way out still goes.
   */
  type Scope = Readonly<{ covers: (coin: string) => boolean; dexes: readonly string[]; missing: readonly string[]; data: MarketData }>;
  async function scope(wayOut = false): Promise<Scope> {
    const m = mandate!;
    const names = m.markets === '*' ? [] : m.markets;
    const data = (wayOut ? deps.markets.known(names) : null) ?? (await deps.markets.read(names, wayOut));
    const tokenOf = (dex: string) => data.collateral.get(dex) ?? (dex === '' ? 0 : null);
    const usdc = (coinName: string) => tokenOf(dexOfCoin(coinName)) === 0;
    /* Spot pairs (@142, PURR/USDC) and outcome sides (#14730) are not the mandate's. */
    const perp = (coinName: string) => !coinName.startsWith('@') && !coinName.startsWith('#') && !coinName.includes('/');
    const named = m.markets === '*' ? data.dexes.map((d) => d.name).filter((d) => d !== '') : [...new Set(m.markets.map(dexOfCoin).filter((d) => d !== ''))];
    const missing = named.filter((d) => tokenOf(d) === null && data.unanswered.includes(d));
    const list = m.markets;
    return { covers: list === '*' ? (c) => perp(c) && usdc(c) : (c) => list.includes(c) && usdc(c), dexes: named.filter((d) => tokenOf(d) === 0 || missing.includes(d)), missing, data };
  }

  /*
   * The trade tools take a failed read of the book for a book too thin, and of the account for an empty one. Within a
   * quote, a spent budget or an account not read is remembered — for that call alone — and said for what it is (`quoteOf`).
   */
  const quoting = new AsyncLocalStorage<{ failed: unknown }>();
  const noting = <T,>(body: unknown, read: Promise<T>): Promise<T> =>
    read.catch((error: unknown) => {
      const note = quoting.getStore();
      if (note && !note.failed && (error instanceof WeightSpentError || (body as { type?: unknown } | null)?.type === 'clearinghouseState')) note.failed = error;
      throw error;
    });
  /**
   * What a way out reads, at its level of the reserve. A dex's list that does not answer now is taken as it last answered:
   * a close needs the market's name and id, and goes within its band of that price — better than not going.
   */
  const reservedAt = (level: Protective) => async (body: unknown): Promise<unknown> => {
    const lastList = () => ((body as { type?: unknown } | null)?.type === 'metaAndAssetCtxs' ? hl.last(body) : undefined);
    try {
      return (await hl.info(body, undefined, level)) ?? lastList() ?? null;
    } catch (error) {
      const kept = lastList();
      if (kept !== undefined) return kept;
      throw error;
    }
  };
  const reserved = reservedAt(true);
  const plainIo = agentMode
    ? { user: mandate!.account, sign: signer!.sign, post: (body: unknown) => hl.exchange(body), info: (body: unknown) => noting(body, hl.info(body)), now, sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)) }
    : null;
  const shareCeiling = deps.subBuilderCeiling ?? null;
  /* What the signer did not do as asked — a way out sent whole past the ceiling, entries held beside it — reaches the agent
     in the answer of the call that sent it (`shares`, the engine's words): the signer's journal (`note`). */
  const sharesSaid = new AsyncLocalStorage<string[]>();
  const sharesNote = (note: SplitNote) => {
    const words = noteWords(note);
    if (words) sharesSaid.getStore()?.push(words);
  };
  const io = plainIo && shareCeiling !== null ? splitIo(plainIo, { ceiling: shareCeiling, note: sharesNote }) : plainIo;
  /* One engine — its ids, its «never sent twice» — for all of them; what it settles an order with reads from the reserve: a close Hyperliquid did not answer is still settled. */
  /* Hyperliquid's own rules read through the agent's own budget, never the reserve kept for a way out (which they never read for). */
  const rules = io && deps.venueRules ? venueGate({ user: io.user, info: (body) => io.info(body), now }) : null;
  const engine = io ? (rules ? new IntentEngine({ ...io, info: reserved }, { venue: rules }) : new IntentEngine({ ...io, info: reserved })) : null;
  const toolsAt = (info: (body: unknown) => Promise<unknown>, dexes: () => Promise<readonly string[]>, builder: () => Promise<BuilderStanding> = () => standing!.builder()): TradeTools => createTradeTools({ io: { ...io!, info }, engine: engine!, builder, rates: () => standing!.rates(), dexes, dayLimit: () => deps.dayLimit ?? null, ...(rules ? { venueGate: rules } : {}) });
  const wayOutDexes = async () => (await scope(true)).dexes;
  /** What opens: the agent's own budget, every dex the mandate covers. */
  /* An order that opens is sent with the builder its check saw — never one read again after it, which a minute's memo could find gone. */
  let openingBuilder: BuilderStanding | undefined;
  const trade: TradeTools | null = io ? toolsAt(io.info, async () => (await scope()).dexes, async () => (openingBuilder !== undefined ? openingBuilder : standing!.builder())) : null;
  /** A way out's preview: half the reserve. */
  const previewOut: TradeTools | null = io ? toolsAt((body) => noting(body, reservedAt('preview')(body)), wayOutDexes) : null;
  /** A way out being executed: the whole reserve — never starved by the agent's own reads or previews — and only the dexes it acts on: what it needs, nothing it could run out on. */
  let acting: readonly string[] = [];
  const protect: TradeTools | null = io ? toolsAt((body) => noting(body, reserved(body)), async () => acting) : null;
  /** The Guard: the whole reserve, reading only the dexes where the agent holds something. */
  const guarded: TradeTools | null = io ? toolsAt(reserved, async () => [...new Set([...agentCoins].map(dexOfCoin))]) : null;
  /** The Guard kept between orders, at get_mandate: half the reserve — however often it is asked, what closes a position stays. */
  const guardKeeper: TradeTools | null = io ? toolsAt(reservedAt('preview'), async () => [...new Set([...agentCoins].map(dexOfCoin))]) : null;

  /** A quote on what was read now — or the failure said, when a read it needed was not answered. */
  const quoteOf = async (t: TradeTools, request: OrderRequest) => {
    const note: { failed: unknown } = { failed: null };
    const quoted = await quoting.run(note, () => t.quote(request));
    if (note.failed) throw note.failed;
    return quoted;
  };

  /** Executes run one at a time for the account: each reads the budget after the one before has landed. */
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T,>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(work, work);
    tail = run.catch(() => undefined);
    return run;
  };

  /* ------------------------------------------------------------ reads -- */

  /**
   * The history since the mandate, kept as it is read: what passed does not change, so each look asks from a few minutes
   * before the last row, and a long history is read over several looks. Only ever added to, each row once: looks side by
   * side, or a look that fails half way, lose nothing.
   */
  const keptHistory = (size: number, served = Number.POSITIVE_INFINITY) => {
    const rows = new Map<string, unknown>();
    let through = mandate?.issuedAt ?? 0;
    /* Rows seen as they came, from the start of the mandate: past what Hyperliquid serves, the oldest may never have been read. */
    let firstLook = true;
    const timeOf = (row: unknown) => Number((row as { time?: unknown } | null)?.time) || 0;
    return async (read: (from: number) => Promise<unknown>): Promise<readonly unknown[]> => {
      let from = through;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const body = await read(from);
        if (!Array.isArray(body)) throw new ToolError('Hyperliquid did not answer with the account’s history; try again.');
        for (const row of body) rows.set(JSON.stringify(row), row);
        const last = Math.max(0, ...body.map(timeOf));
        through = Math.max(through, last - REREAD_MS);
        if (firstLook && rows.size >= served) throw new HistoryCapped('More fills since the mandate was signed than Hyperliquid still serves: its loss cannot be counted. Ask the person for a new mandate.');
        if (body.length < size) {
          firstLook = false;
          return [...rows.values()];
        }
        if (!(last > from)) break;
        from = last;
      }
      throw new HistoryTooLong('The history since the mandate was signed is long and still being read: nothing new opens yet; ask again in a minute.');
    };
  };
  const fillsSince = keptHistory(FILLS_PAGE, FILLS_SERVED);
  const fundingSince = keptHistory(FUNDING_PAGE);

  type HeldRead = Readonly<{ held: readonly Readonly<{ account: PerpAccount; orders: readonly PerpOrder[] }>[]; exitRate: (coin: string) => number; covers: (coin: string) => boolean; sweeps: ReadonlyMap<string, number | null> }>;

  /** Positions and orders on these dexes (every covered one when not said), and what a stop's exit costs on each market. A dex that does not answer fails the read. */
  async function readHeld(t: TradeTools, sc: Scope, dexes: readonly string[] = ['', ...sc.dexes]): Promise<HeldRead> {
    const [rates, held] = await Promise.all([
      standing!.rates(),
      Promise.all(
        [...new Set(dexes)].map(async (dex) => {
          const account = await t.reads.account(dex);
          /* An order holds margin: a HIP-3 dex with no position and no money of its own has none to list. A unified account's margin is in spot: it is asked. */
          const empty = dex !== '' && account.positions.length === 0 && account.accountValue === 0 && !(account as { unified?: unknown }).unified;
          return { account, orders: empty ? [] : await t.reads.orders(dex) };
        }),
      ),
    ]);
    /* What closing each position through the book costs: a stop is a market order, and the book stands as it is read now. */
    const sweeps = new Map<string, number | null>();
    await Promise.all(
      held
        .flatMap((h) => h.account.positions)
        .filter((position) => position.size !== 0 && sc.covers(position.coin))
        .map(async (position) => {
          const book = await t.reads.book(position.coin).catch(() => null);
          const [bid, ask] = [book?.bids[0]?.price ?? null, book?.asks[0]?.price ?? null];
          sweeps.set(position.coin, book && bid !== null && ask !== null ? impactUsd(position.size > 0 ? book.bids : book.asks, Math.abs(position.size), (bid + ask) / 2) : null);
        }),
    );
    const taker = rates.taker ?? HYPERLIQUID_BASE_TAKER_RATE;
    /* A HIP-3 market's fee is its dex's: not listed now, the dearer reading. */
    const exitRate = (coinName: string) => {
      const market = findMarket(sc.data, coinName);
      return (market ? hyperliquidRateOn(taker, market) : coinName.includes(':') ? taker * 2 : taker) + RXN_EXIT_RATE;
    };
    return { held, exitRate, covers: sc.covers, sweeps };
  }

  /** What was lost since the mandate: every page of the history. A dex not known or a fee not in USDC refuses it, never counts as nothing. */
  async function readRows(sc: Scope): Promise<readonly PnlRow[]> {
    if (sc.missing.length > 0) throw new ToolError(`Hyperliquid did not answer for ${sc.missing.join(', ')}: the loss budget cannot be counted now, so nothing new opens. Closing still works; try again in a moment.`);
    const user = mandate!.account;
    const [fills, funding] = await Promise.all([
      fillsSince((from) => hl.info({ type: 'userFillsByTime', user, startTime: from, aggregateByTime: false })),
      fundingSince((from) => hl.info({ type: 'userFunding', user, startTime: from })),
    ]);
    const filled = pnlOfFills(fills, sc.covers)!;
    if (filled.foreign.length > 0) throw new ToolError(`Fills on ${filled.foreign.join(', ')} were paid in another token than USDC: the mandate cannot count their loss.`);
    return [...filled.rows, ...pnlOfFunding(funding, sc.covers)!];
  }

  function riskOf(read: HeldRead, change?: StopChange) {
    const parts = read.held.map(({ account, orders }) => risksOf(account, orders, change, read.sweeps));
    return openRisk(read.covers, parts.flatMap((p) => p.positions), parts.flatMap((p) => p.resting), read.exitRate);
  }

  /* The account first, the history after it: a stop that fires in between is counted twice for a moment, never missed. */
  const usageRead = async (t: TradeTools, given?: Scope) => {
    const sc = given ?? (await scope());
    const read = await readHeld(t, sc);
    const rows = await readRows(sc);
    const risk = riskOf(read);
    const usage: MandateUsage = { realizedLossUsd: realizedLoss(mandate!, rows), openRiskUsd: risk.usd, unbounded: risk.unbounded, unpriced: risk.unpriced, heldNotionalUsd: risk.notional };
    return { usage, read, sc };
  };

  const heldSizeOf = (read: HeldRead, coinName: string) => Math.abs(read.held.flatMap((h) => h.account.positions).find((p) => p.coin === coinName)?.size ?? 0);

  /** How much of a position its stops cover, as a change would leave them. */
  const coverOf = (read: HeldRead, change?: StopChange) => {
    const coin = change?.coin;
    return read.held
      .flatMap(({ account, orders }) => risksOf(account, orders, change).positions)
      .filter((p) => p.coin === coin)
      .flatMap((p) => p.stops)
      .reduce((sum, stop) => sum + (stop.size ?? Number.POSITIVE_INFINITY), 0);
  };

  /**
   * A stop moved away or cancelled widens what a position may lose: the change is weighed against the budget like a new
   * order — refused when it would leave a position without a bound, or the risk past what is left. Tightening always
   * goes: only its own dex is read, without the history. Only a change that widens needs every dex and what was lost.
   */
  async function stopChangeProblem(t: TradeTools, change: StopChange): Promise<string | null> {
    const sc = await scope(true);
    const own = await readHeld(t, sc, [dexOfCoin(change.coin)]);
    /* A new stop at or nearer than every one it replaces only cuts the risk, whatever dollars say: the first stop on a position counted as unbounded, a stop trailing a winner. */
    if (typeof change.extra === 'number') {
      const extra = change.extra;
      const position = own.held.flatMap((h) => h.account.positions).find((p) => p.coin === change.coin && p.size !== 0);
      const replaced = own.held.flatMap((h) => positionStops(h.orders, change.coin));
      if (position && replaced.every((o) => (position.size > 0 ? extra >= o.triggerPrice! : extra <= o.triggerPrice!))) return null;
    }
    const [ownBefore, ownAfter] = [riskOf(own), riskOf(own, change)];
    const m = mandate!;
    if (ownAfter.unbounded.length > ownBefore.unbounded.length) return `Without that stop, the cross position on ${change.coin} would have no bound on its loss — the mandate does not allow it.`;
    /* A position already past its stops: its risk is counted as nothing, so less cover would look like no change. */
    if (ownAfter.unbounded.includes(change.coin) && coverOf(own, change) < coverOf(own, { coin: change.coin, orders: (orders) => orders })) return `The cross position on ${change.coin} already has more size than its stops cover: the mandate does not let that cover shrink. Add a stop on the whole position first.`;
    if (!(ownAfter.usd > ownBefore.usd + 1e-9)) return null;
    const read = await readHeld(t, sc);
    const [before, after] = [riskOf(read), riskOf(read, change)];
    if (after.unbounded.length > 0) return `A cross position without a stop-loss (${after.unbounded.join(', ')}) puts the whole account at risk: no stop moves away until it has one.`;
    if (after.unpriced.length > 0) return `The book cannot price closing ${after.unpriced.join(', ')} now: no stop moves away until it can. Try again in a moment.`;
    const lost = realizedLoss(m, await readRows(sc));
    if (lost + after.usd <= m.maxLossUsd + 1e-9) return null;
    const left = Math.max(0, m.maxLossUsd - lost - before.usd);
    return `That would raise what ${change.coin} may lose by $${(after.usd - before.usd).toFixed(2)}; the mandate has $${left.toFixed(2)} of its $${m.maxLossUsd} loss budget left.`;
  }

  /**
   * What a new stop-loss or take-profit on the whole position replaces: every one standing on it but the Guard and the legs
   * of an order still waiting. Hyperliquid lists them with their size and not as the position's own (testnet, 01.11), and
   * leaves the old one standing beside the new.
   */
  const standingExits = (orders: readonly PerpOrder[], coinName: string, stops: boolean) => {
    const waiting = new Set(orders.filter((o) => !o.reduceOnly).map((o) => operationOf(o.cloid)));
    const kind = (o: PerpOrder) => (stops ? o.type === 'stopMarket' || o.type === 'stopLimit' : o.type === 'takeProfitMarket' || o.type === 'takeProfitLimit');
    return orders.filter((o) => o.coin === coinName && o.reduceOnly && o.triggerPrice !== null && kind(o) && !isGuardCloid(o.cloid) && !(operationOf(o.cloid) !== null && waiting.has(operationOf(o.cloid))));
  };
  const positionStops = (orders: readonly PerpOrder[], coinName: string) => standingExits(orders, coinName, true);

  /** Markets where the agent opened a position: their Guards are kept at every order and get_mandate. A restart learns them again from what opened since the mandate. */
  const agentCoins = new Set<string>();
  let learned = false;
  let keptAt = Number.NEGATIVE_INFINITY;

  /** The Guard put where it belongs on a position the agent opened or changed — never turned off. Said as it is. */
  async function guardOn(coinName: string) {
    agentCoins.add(coinName);
    let outcome: ToolOutcome;
    try {
      outcome = await guarded!.setGuard({ coin: coinName, on: true });
    } catch (error) {
      return { on: false, problem: `Not placed yet (${error instanceof Error ? error.message : 'no answer'}): this server places it at the next execute or get_mandate; it can also be turned on at rxn.gg.` };
    }
    const view = (await guarded!.readGuards().catch(() => [])).find((g) => g.coin === coinName);
    return { on: outcome.ok && (view?.on ?? true), trigger: round(view?.trigger ?? view?.target ?? null, 8), problem: outcome.ok ? null : words(outcome.problems).map((p) => p.words).join(' ') || outcome.detail };
  }

  /** The Guards of the agent's positions kept where they belong — placed if missing, moved with the position, at most every few seconds. A market whose dex did not answer stays on the list. */
  async function keepAgentGuards(keeper: TradeTools | null = guarded): Promise<void> {
    if (!keeper) return;
    if (!learned) {
      try {
        const sc = await scope(true);
        const fills = await fillsSince((from) => hl.info({ type: 'userFillsByTime', user: mandate!.account, startTime: from, aggregateByTime: false }, undefined, 'preview'));
        for (const raw of fills) {
          const f = raw as { coin?: unknown; dir?: unknown } | null;
          if (typeof f?.coin === 'string' && typeof f.dir === 'string' && f.dir.startsWith('Open') && sc.covers(f.coin)) agentCoins.add(f.coin);
        }
        learned = true;
      } catch (error) {
        if (error instanceof HistoryCapped) learned = true;
      }
    }
    if (agentCoins.size === 0 || now() - keptAt < GUARD_KEEP_MS) return;
    keptAt = now();
    const coins = [...agentCoins];
    const kept = await keeper.keepGuards({ coins, only: coins }).catch(() => null);
    if (kept) for (const c of coins) if (!kept.views.some((v) => v.coin === c) && !kept.unanswered.includes(dexOfCoin(c))) agentCoins.delete(c);
  }
  /* One keeping at a time in the queue: asking again while one waits adds nothing behind a close. */
  let keeping: Promise<void> | null = null;
  const keepInTurn = (): Promise<void> => {
    keeping ??= serial(() => keepAgentGuards(guardKeeper)).finally(() => {
      keeping = null;
    });
    return keeping;
  };

  /** Why the agent may not act at all now — or null. */
  /* Hyperliquid's clock when it has said it, the later of the two: the mandate ends by whichever gets there first. */
  const venueNow = () => engine?.venueNow() ?? null;
  async function keyGate(wayOut = false): Promise<void> {
    const m = mandate!;
    if (Math.max(now(), venueNow() ?? 0) >= m.validUntil) throw new ToolError('The mandate has ended: the person signs a new one to go on.');
    const problem = await standing!.keyProblem(wayOut);
    if (problem) throw new ToolError(problem);
  }

  /** A market by name; `wayOut` — from the last reading (a way out needs its name, not its price), read on the reserved weight only when it is not there. */
  async function marketNamed(name: string, wayOut = false): Promise<DexMarket> {
    const known = wayOut ? deps.markets.known([name]) : null;
    const data = known && findMarket(known, name) ? known : await deps.markets.read([name], wayOut ? 'preview' : false);
    const market = findMarket(data, name);
    if (market) return market;
    if (data.unanswered.includes(dexOfCoin(name.toLowerCase()))) throw new ToolError(`Hyperliquid did not answer for the dex of ${name}; try again in a moment.`);
    throw new ToolError(`No market "${name}" on Hyperliquid ${hl.network}. Use list_markets to find its name.`);
  }

  /** A market the mandate covers — or a failure that says why not. A way out goes on a market whose dex has not said its token yet. */
  async function inScope(coinName: string, sc?: Scope, wayOut = false): Promise<Scope | null> {
    if (!mandate) return null;
    if (!inMandate(mandate, coinName)) throw new ToolError(`${coinName} is not among the mandate’s markets (${mandate.markets === '*' ? 'any' : mandate.markets.join(', ')}).`);
    const scoped = sc ?? (await scope(wayOut));
    if (!scoped.covers(coinName) && !(wayOut && scoped.missing.includes(dexOfCoin(coinName)))) throw new ToolError(`${coinName} is margined in another token than USDC (or not read by this server): the mandate covers USDC markets only.`);
    return scoped;
  }

  /** The price now, a way out is weighed at: the book's middle; of a one-sided book, the side there is; with no book, the last list. */
  async function liveMid(t: TradeTools, coinName: string): Promise<number | null> {
    const book = await t.reads.book(coinName).catch(() => null);
    const [bid, ask] = [book?.bids[0]?.price ?? null, book?.asks[0]?.price ?? null];
    if (bid !== null && ask !== null) return (bid + ask) / 2;
    if (bid !== null || ask !== null) return bid ?? ask;
    const listed = findMarket(deps.markets.known([coinName]) ?? (await deps.markets.read([coinName], 'preview')), coinName);
    return listed?.mid ?? listed?.mark ?? null;
  }

  /** A bracket's stop on the wrong side of the mark or of the book: Hyperliquid would refuse the leg, or fire it at once. */
  async function bracketProblem(t: TradeTools, request: OrderRequest): Promise<string | null> {
    if (typeof request.sl !== 'number') return null;
    const listed = (await t.reads.markets()).find((m) => m.coin === request.coin);
    const prices = [listed?.mark, listed?.mid, await liveMid(t, request.coin)].filter((price): price is number => typeof price === 'number' && price > 0);
    return prices.some((price) => (request.side === 'long' ? request.sl! >= price : request.sl! <= price)) ? (PROBLEM_WORDS.SL_SIDE ?? 'The stop-loss is on the wrong side of the price.') : null;
  }

  /**
   * Why the mandate does not let this opening order go. The terms asked count, and those of the position held as the
   * budget just read it, whatever the quote could read: an order adds at the position's terms, and opens at the asked ones
   * if the position is gone when it lands. No flip through the key: what it opens would not be what was weighed if the
   * position went first, nor fill where the book says once the closing part has eaten it.
   */
  function opensProblem(request: OrderRequest, quote: OrderQuote, risk: OpenCheck['atRisk'] | null, read: HeldRead, usage: MandateUsage, at: number, book: DepthBook | null): string | null {
    if (risk === null) return QUOTE_WORDS.COST_UNKNOWN ?? 'The book cannot price this order.';
    /* A loss is counted from the mandate by Hyperliquid's own clock: a fill before it would count for nothing. */
    const venue = venueNow();
    if (venue !== null && venue < mandate!.issuedAt) return 'The mandate starts later than Hyperliquid’s clock says now: nothing opens until it starts. Check this machine’s clock.';
    const held = read.held.flatMap((h) => h.account.positions).find((p) => p.coin === request.coin && p.size !== 0) ?? null;
    if (held && held.size > 0 !== (request.side === 'long')) return 'Through an agent key a position does not flip: close it with preview_close, then open the other way.';
    /* The quote's own read failed: it weighed the order at the terms asked, not those it would add at. */
    if (held?.leverage && Math.min(held.leverage.value, quote.ceiling) !== quote.leverage) return 'The account could not be read with the quote: preview again.';
    const leverage = Math.max(quote.leverage, Math.floor(request.leverage), held?.leverage?.value ?? 0);
    const cross = request.margin === 'cross' || held?.leverage?.type === 'cross';
    const atRisk: OpenCheck['atRisk'] = cross && typeof request.sl !== 'number' ? { usd: null, kind: 'account' } : risk;
    /* The notional at the ticket's price or the book's middle now, the higher: the list the ticket priced at may be seconds old. */
    const [bid, ask] = [book?.bids[0]?.price ?? null, book?.asks[0]?.price ?? null];
    const price = Math.max(quote.ticket.entry, bid !== null && ask !== null ? (bid + ask) / 2 : 0);
    return openProblem(mandate!, { coin: request.coin, leverage, atRisk, reduces: false, notionalUsd: quote.ticket.opening * price }, usage, at);
  }

  /**
   * RXN's fee rides on every order that opens on mainnet — and on testnet once a builder is named: one that
   * would go without it is refused, in words the person can act on. A way out never waits on it.
   */
  /**
   * The account's day limit on an order that opens, as the preview says it: the trade tools' own check — the
   * same one execute meets when it sends.
   */
  async function dayProblem(t: TradeTools, quote: OrderQuote): Promise<string | null> {
    if (!dayLimitSet(deps.dayLimit)) return null;
    const verdict = await t.dayCheck({ opens: true, valueUsd: quote.ticket.sizeNumber * quote.ticket.entry, leverage: quote.leverage });
    return verdict.problem ? (PROBLEM_WORDS[verdict.problem] ?? verdict.problem) : null;
  }

  async function feeProblem(): Promise<Readonly<{ problem: string | null; builder?: BuilderStanding }>> {
    if (hl.network !== 'mainnet' && !deps.testnetBuilder) return { problem: null };
    const builder = await standing!.builder();
    if (builder && builderRides(builder)) return { problem: null, builder };
    if (builder) return { problem: 'RXN’s fee is not approved for this account: turn trading on once at rxn.gg/trade with the account’s wallet (it approves RXN’s fee), then try again. Closing still works.' };
    return {
      problem:
        hl.network === 'mainnet'
          ? 'RXN’s fee cannot ride on this order right now (rxn.gg did not name its builder, or Hyperliquid did not say what the account approved): nothing new opens; closing still works. Try again in a minute.'
          : 'RXN_BUILDER is not a builder Hyperliquid pays now, or Hyperliquid did not say what the account approved: nothing new opens; closing still works.',
    };
  }

  /**
   * An order filled and the stop it was weighed with is not standing: what is open is many times what the mandate allowed.
   * The stop goes on again at once; refused, what this order opened is closed. Said in the receipt either way.
   */
  async function repairStop(t: TradeTools, coinName: string, sl: number, placed: ToolOutcome) {
    const dex = dexOfCoin(coinName);
    const [account, orders] = await Promise.all([t.reads.account(dex).catch(() => null), t.reads.orders(dex).catch(() => null)]);
    const position = account?.positions.find((p) => p.coin === coinName && p.size !== 0);
    if (!position) return account ? { stop: 'no position stands' } : { stop: 'not read', problem: 'Hyperliquid did not answer with the account: read get_account now.' };
    /* Standing only if stops at or nearer than this one cover all of it: an older stop at the same price covers its own size. */
    const size = Math.abs(position.size);
    const covering = orders ? standingExits(orders, coinName, true).filter((o) => (position.size > 0 ? o.triggerPrice! >= sl : o.triggerPrice! <= sl)) : [];
    if (covering.reduce((sum, o) => sum + (o.size > 0 ? o.size : size), 0) >= size - 1e-12) return { stop: 'standing' };
    /* Beside what stands: an older stop nearer than this one keeps its place, the mandate weighed it so. */
    const again = await t.setPositionTpsl({ coin: coinName, tp: null, sl }, { keep: true }).catch(() => null);
    if (again?.ok) return { stop: 'placed again' };
    const filled = placed.legs.reduce((sum, leg) => sum + (leg.kind === 'filled' ? leg.size : 0), 0);
    /* What this order opened is not known (no answer): an older position is not closed on a guess. */
    if (!(filled > 0)) return { stop: 'refused again', closed: null, problem: 'The stop was refused and what this order filled is not known: read get_account, and set a stop or close now.' };
    const shut = await t.closePosition({ coin: coinName, share: Math.min(1, filled / size) }).catch(() => null);
    const shutFilled = shut?.legs.reduce((sum, leg) => sum + (leg.kind === 'filled' ? leg.size : 0), 0) ?? 0;
    if (shut?.ok && shutFilled < filled * 0.9) return { stop: 'refused again', closed: null, problem: 'The stop was refused and the close filled only in part: what is left stands without it. Close it now.' };
    return shut?.ok ? { stop: 'refused again', closed: 'What this order opened was closed at the market.' } : { stop: 'refused again', closed: null, problem: 'The stop was refused and the close did not go: close this position now.' };
  }

  /* --------------------------------------------------------- previews -- */

  function keep(session: Session, preview: Preview): Preview {
    for (const [key, value] of session.memory) if (key.startsWith(PREVIEW_KEY) && (value as Preview).expiresAt < now()) session.memory.delete(key);
    session.memory.set(PREVIEW_KEY + preview.id, preview);
    return preview;
  }
  const signView = (link: string | null) => (agentMode ? { mode: 'agent-key', note: 'execute_preview sends it with the key the person approved, under their mandate.' } : linkSign(link));

  const previewOrder: Tool = {
    name: 'preview_order',
    title: 'Preview an order',
    description:
      'Step 1 of placing an order, with optional take-profit and stop-loss. Returns exactly what would be sent: size, value, margin, both fees, liquidation price, the dollars at risk, where RXN’s Guard will stand, and whether the person’s mandate allows it (loss budget, leverage, markets, time). Nothing is sent. Execute it with execute_preview and the previewId within 2 minutes. Through an agent key a new position opens at the market; limit and stop orders go as reduce-only (take-profits and stops on a position).',
    inputSchema: TRADE_SCHEMAS.preview_order,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async run(args, context) {
      const raw = orderRequestOf(args);
      const wayOut = raw.reduceOnly === true;
      const market = await marketNamed(raw.coin, wayOut);
      const sc = await inScope(market.coin, undefined, wayOut);
      const ceiling = leverageCeiling(market.coin, market.maxLeverage);
      const leverage = raw.leverage > 0 ? raw.leverage : Math.min(defaultLeverage(ceiling), mandate ? mandateLeverage(mandate, market.coin) : ceiling);
      const request: OrderRequest = { ...raw, coin: market.coin, leverage };
      let quote: OrderQuote | null;
      /* What Hyperliquid's own rules will do to it (`RXN_VENUE_RULES`), said in the preview, before it goes. */
      let venueNotes: readonly VenueNote[] = [];
      let mandateNote: Record<string, unknown> | null = null;
      let reduces: boolean;
      let risk: OpenCheck['atRisk'] | null = null;
      if (trade) {
        /* A resting order would open later — outside every check made now, and with no Guard: through the key, a new
           position opens at the market; a limit or a stop goes reduce-only. */
        if (request.type !== 'market' && !wayOut) throw new ToolError('Through an agent key, a new position opens at the market only: a resting order would open later, outside the mandate’s checks and without a Guard. Use type "market", or reduceOnly: true for a take-profit or stop on a position.');
        await keyGate(wayOut);
        let q = wayOut ? previewOut! : trade;
        let spent: unknown = null;
        const quoted = await quoteOf(q, request).catch(async (error: unknown) => {
          /* A market order may be a way out, and only the quote can say: on a spent budget it is asked once more from the reserve. */
          if (wayOut || !(error instanceof WeightSpentError)) throw error;
          spent = error;
          q = previewOut!;
          return quoteOf(q, request);
        });
        quote = quoted.quote;
        if (!quote) throw new ToolError(words(quoted.problems).map((p) => p.words).join(' '));
        venueNotes = quoted.rules ?? [];
        if (quoted.problems.includes('VENUE_RULE') && venueNotes[0]) return { data: { ok: false, refused: rulesWords(venueNotes[0]), rules: venueNotes.map(ruleView), quote: quoteView(quote, market) }, error: true };
        reduces = goesOut(request, quote);
        if (spent && !reduces) throw spent;
        let problem: string | null;
        let usage: MandateUsage | null = null;
        if (reduces) {
          risk = quote.atRisk;
          const bracket = request.tp !== null || request.sl !== null ? 'An order that only reduces carries no take-profit or stop: they would be dropped. Set them with preview_protection.' : null;
          problem = bracket ?? priceBandProblem(request, await liveMid(q, market.coin)) ?? openProblem(mandate!, { coin: market.coin, leverage: quote.leverage, atRisk: quote.atRisk, reduces, notionalUsd: 0 }, { realizedLossUsd: 0, openRiskUsd: 0, unbounded: [], heldNotionalUsd: 0 }, now());
        } else {
          const [seen, siteState, book, side, fee] = await Promise.all([usageRead(q, sc!), standing!.site(), q.reads.book(market.coin).catch(() => null), bracketProblem(q, request), feeProblem()]);
          usage = seen.usage;
          risk = orderRisk(request, quote, book, heldSizeOf(seen.read, market.coin));
          problem = side ?? opensProblem(request, quote, risk, seen.read, seen.usage, now(), book) ?? (!siteState.open ? siteState.reason : null) ?? fee.problem ?? (await dayProblem(q, quote));
        }
        mandateNote = { ok: problem === null, problem, ...budgetView(mandate!, usage, now()), orderRiskUsd: risk ? usd(risk.usd) : null };
        if (problem || quote.problem) return { data: { ok: false, refused: problem ?? QUOTE_WORDS[quote.problem!] ?? quote.problem, quote: quoteView(quote, market), mandate: mandateNote }, error: true };
      } else {
        /* No key: the hosted server's own preview (`apps/rxn/lib/mcp/preview.ts`) — the full price, and a link that fills the whole ticket. */
        const keyless = await keylessPreview({ hl, markets: deps.markets, now }, request, market, linksWork ? site : null);
        if (!keyless.ok) return { data: keyless.data, error: true };
        const preview = keep(context.session, { id: randomUUID(), kind: 'order', request, coins: keyless.quote.ticket.sizeNumber, atRiskUsd: keyless.quote.atRisk.usd, reduces: keyless.reduces, label: keyless.label, expiresAt: now() + PREVIEW_MS, link: keyless.link });
        return { data: { ok: true, previewId: preview.id, expiresAt: new Date(preview.expiresAt).toISOString(), ...keyless.data } };
      }
      const t = quote.ticket;
      const label = `${reduces ? 'reduce' : 'open'} ${request.side} ${t.size} ${market.coin} (${request.type})`;
      const preview = keep(context.session, { id: randomUUID(), kind: 'order', request, coins: t.sizeNumber, atRiskUsd: risk?.usd ?? quote.atRisk.usd, reduces, label, expiresAt: now() + PREVIEW_MS, link: null });
      return {
        data: {
          ok: true,
          previewId: preview.id,
          expiresAt: new Date(preview.expiresAt).toISOString(),
          action: label,
          quote: quoteView(quote, market),
          guard: guardView(request, quote, market, reduces),
          ...(venueNotes.length > 0 ? { rules: venueNotes.map(ruleView) } : {}),
          ...(mandateNote ? { mandate: mandateNote } : {}),
          sign: signView(null),
        },
      };
    },
  };

  const previewClose: Tool = {
    name: 'preview_close',
    title: 'Preview closing a position',
    description: 'Step 1 of closing a position at the market — whole or a share of it (reduce-only: it can never open the other way). coin "all" closes every position on the mandate’s markets. Execute with execute_preview.',
    inputSchema: TRADE_SCHEMAS.preview_close,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async run(args, context) {
      const share = typeof args.share === 'number' ? args.share : 1;
      const name = String(args.coin);
      let coins: string[];
      let positions: { coin: string; side: string; size: number; pnlUsd: number | null }[] = [];
      let notRead: string[] = [];
      if (trade) {
        await keyGate(true);
        const sc = await scope(true);
        /* One market reads its own dex only; «all» says what it could not read: a dex silent elsewhere never stops a close. */
        const dexes = name === 'all' ? ['', ...sc.dexes] : [dexOfCoin(name.toLowerCase())];
        const accounts = await Promise.all(
          dexes.map((dex) =>
            previewOut!.reads.account(dex).then(
              (account) => ({ dex, account }),
              (error: unknown) => {
                if (error instanceof WeightSpentError) throw error;
                return { dex, account: null };
              },
            ),
          ),
        );
        if (accounts.every((a) => a.account === null)) throw new ToolError('Hyperliquid did not answer with the account; try again.');
        notRead = accounts.filter((a) => a.account === null).map((a) => a.dex || 'hyperliquid');
        const view = accounts.flatMap((a) => (a.account ? positionViews(a.account, () => null) : []));
        const held = view.filter((p) => (name === 'all' ? sc.covers(p.coin) || sc.missing.includes(dexOfCoin(p.coin)) : p.coin.toLowerCase() === name.toLowerCase()));
        if (name !== 'all') await inScope(held[0]?.coin ?? name, sc, true);
        if (held.length === 0) throw new ToolError(name === 'all' ? 'No position on the mandate’s markets.' : `No position on ${name}.`);
        coins = held.map((p) => p.coin);
        positions = held.map((p) => ({ coin: p.coin, side: p.side, size: p.size * share, pnlUsd: usd(p.pnl === null ? null : p.pnl * share) }));
      } else {
        if (name === 'all') throw new ToolError('Without an agent key, close one market at a time on rxn.gg.');
        coins = [(await marketNamed(name)).coin];
      }
      const link = linksWork ? tradeLink(site, { coin: coins[0]! }) : null;
      const label = `close ${share === 1 ? 'all of' : `${Math.round(share * 100)}% of`} ${coins.join(', ')}`;
      const preview = keep(context.session, { id: randomUUID(), kind: 'close', coins, share, label, expiresAt: now() + PREVIEW_MS, link });
      return { data: { ok: true, previewId: preview.id, expiresAt: new Date(preview.expiresAt).toISOString(), action: label, positions, ...(notRead.length > 0 ? { notRead } : {}), note: share === 1 ? 'At the market, reduce-only, within 8% of the price; Hyperliquid takes the position’s TP/SL and Guard off with it.' : 'At the market, reduce-only, within 8% of the price; the Guard follows the smaller position.', sign: signView(link) } };
    },
  };

  const previewCancel: Tool = {
    name: 'preview_cancel',
    title: 'Preview cancelling an order',
    description: 'Step 1 of cancelling an open order by its id (oid from get_account). RXN’s Guard cannot be cancelled by the agent. Execute with execute_preview.',
    inputSchema: TRADE_SCHEMAS.preview_cancel,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async run(args, context) {
      const market = await marketNamed(String(args.coin), true);
      await inScope(market.coin, undefined, true);
      const oid = Number(args.oid);
      let order: Record<string, unknown> | null = null;
      if (trade) {
        await keyGate(true);
        const listed = (await previewOut!.reads.orders(dexOfCoin(market.coin))).find((o) => o.oid === oid && o.coin === market.coin);
        if (!listed) throw new ToolError(PROBLEM_WORDS.NO_ORDER!);
        if (isGuardCloid(listed.cloid)) throw new ToolError(PROBLEM_WORDS.GUARD_ORDER!);
        if (listed.reduceOnly && listed.triggerPrice !== null) {
          const problem = await stopChangeProblem(previewOut!, { coin: market.coin, orders: (orders) => orders.filter((o) => o.oid !== oid) });
          if (problem) throw new ToolError(problem);
        }
        order = { side: listed.side, type: listed.type, price: listed.limitPrice, trigger: listed.triggerPrice, size: listed.size, reduceOnly: listed.reduceOnly };
      }
      const link = linksWork ? tradeLink(site, { coin: market.coin }) : null;
      const label = `cancel order ${oid} on ${market.coin}`;
      const preview = keep(context.session, { id: randomUUID(), kind: 'cancel', coin: market.coin, oid, label, expiresAt: now() + PREVIEW_MS, link });
      return { data: { ok: true, previewId: preview.id, expiresAt: new Date(preview.expiresAt).toISOString(), action: label, order, sign: signView(link) } };
    },
  };

  const previewProtect: Tool = {
    name: 'preview_protection',
    title: 'Preview take-profit, stop-loss and Guard',
    description: 'Step 1 of protecting an open position: a take-profit and/or a stop-loss on the whole position (replacing the ones it had), and RXN’s Guard on (guard: true). These only reduce the position. Execute with execute_preview.',
    inputSchema: TRADE_SCHEMAS.preview_protection,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    async run(args, context) {
      const market = await marketNamed(String(args.coin), true);
      await inScope(market.coin, undefined, true);
      const tp = typeof args.tp === 'number' ? args.tp : null;
      const sl = typeof args.sl === 'number' ? args.sl : null;
      const guard = args.guard === true;
      if (tp === null && sl === null && !guard) throw new ToolError('Give tp, sl or guard: true.');
      let position: Record<string, unknown> | null = null;
      if (trade) {
        await keyGate(true);
        const held = positionViews(await previewOut!.reads.account(dexOfCoin(market.coin)), () => null).find((p) => p.coin === market.coin);
        if (!held) throw new ToolError(PROBLEM_WORDS.NO_POSITION!);
        const long = held.side === 'long';
        const price = await liveMid(previewOut!, market.coin);
        if (price && tp !== null && (long ? tp <= price : tp >= price)) throw new ToolError(PROBLEM_WORDS.TP_SIDE!);
        if (price && sl !== null && (long ? sl >= price : sl <= price)) throw new ToolError(PROBLEM_WORDS.SL_SIDE!);
        if (sl !== null) {
          const problem = await stopChangeProblem(previewOut!, { coin: market.coin, orders: (orders) => orders.filter((o) => !positionStops(orders, market.coin).includes(o)), extra: sl });
          if (problem) throw new ToolError(problem);
        }
        position = { side: held.side, size: held.size, entry: held.entry, liquidation: held.liquidation, priceMoveToStopUsd: sl !== null && held.entry !== null ? usd(Math.max(0, long ? held.entry - sl : sl - held.entry) * held.size) : null };
      }
      const link = linksWork ? tradeLink(site, { coin: market.coin }) : null;
      const parts = [tp !== null ? `take-profit ${tp}` : null, sl !== null ? `stop-loss ${sl}` : null, guard ? 'Guard on' : null].filter(Boolean);
      const label = `${parts.join(', ')} on ${market.coin}`;
      const preview = keep(context.session, { id: randomUUID(), kind: 'protect', coin: market.coin, tp, sl, guard, label, expiresAt: now() + PREVIEW_MS, link });
      return { data: { ok: true, previewId: preview.id, expiresAt: new Date(preview.expiresAt).toISOString(), action: label, position, sign: signView(link) } };
    },
  };

  /* ---------------------------------------------------------- execute -- */

  const execute: Tool = {
    name: 'execute_preview',
    title: 'Execute a preview',
    description:
      'Step 2: send exactly what a preview showed (by previewId, within 2 minutes of it). Everything is checked again on fresh data — the mandate, the key’s approval, RXN’s switch, the price — and the answer is a receipt in Hyperliquid’s own words (filled, resting, refused). A preview is executed once. Without an agent key it returns the rxn.gg link, where the person sends it from the ticket.',
    inputSchema: TRADE_SCHEMAS.execute_preview,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    async run(args, context): Promise<ToolResult> {
      const key = PREVIEW_KEY + String(args.previewId);
      const preview = context.session.memory.get(key) as Preview | undefined;
      if (!preview) throw new ToolError('No such preview in this session (or it was executed already). Preview again.');
      context.session.memory.delete(key);
      if (preview.expiresAt < now()) throw new ToolError('The preview is older than 2 minutes: preview again.');
      if (!trade) return { data: { ok: false, state: 'awaiting-signature', action: preview.label, url: preview.link, note: preview.link ? 'Open the link and sign on rxn.gg with your wallet: this server holds no key.' : 'No key on this server and no site on testnet.' } };

      /* A preview is spent when something is sent or refused: what throws before the action answers — a spent budget, a silence on a read — sent nothing, and it stands. */
      let sending = false;
      return serial(async (): Promise<ToolResult> => {
        const opens = preview.kind === 'order' && preview.request.reduceOnly !== true && !preview.reduces;
        await keyGate(!opens);
        /* A way out waits for nothing: the Guards are kept before what opens. */
        if (opens) await keepAgentGuards();
        const at = now();
        const account = hl.network === 'mainnet' ? hyperliquidAccountUrl(mandate!.account) : `${APP.testnet}/explorer/address/${mandate!.account}`;
        const t = trade;
        const out = protect!;
        switch (preview.kind) {
          case 'order': {
            /* The size the preview showed, not the sum it came from: a size from a risk grows as the price nears the stop. */
            const request: OrderRequest = { ...preview.request, size: { coins: preview.coins } };
            const wayOut = request.reduceOnly === true || preview.reduces;
            acting = [dexOfCoin(request.coin)];
            const sc = (await inScope(request.coin, undefined, wayOut))!;
            const q = wayOut ? out : t;
            const quoted = await quoteOf(q, request);
            const quote = quoted.quote;
            if (!quote || quote.problem) return { data: { ok: false, state: 'refused', action: preview.label, problems: words(quoted.problems) }, error: true };
            const reduces = goesOut(request, quote);
            const refuse = (refused: string): ToolResult => ({ data: { ok: false, state: 'refused', action: preview.label, refused }, error: true });
            /* What was previewed as a way out and would now open is not what the agent was shown. */
            if (preview.reduces && !reduces) return refuse('The position has changed since the preview: this would now open one. Preview again.');
            if (reduces) {
              const band = priceBandProblem(request, await liveMid(q, request.coin));
              if (band) return refuse(band);
            } else {
              const [seen, siteState, book, side, fee] = await Promise.all([usageRead(q, sc), standing!.site(), q.reads.book(request.coin).catch(() => null), bracketProblem(q, request), feeProblem()]);
              const risk = orderRisk(request, quote, book, heldSizeOf(seen.read, request.coin));
              const problem = side ?? opensProblem(request, quote, risk, seen.read, seen.usage, at, book) ?? (!siteState.open ? siteState.reason : null) ?? fee.problem;
              if (problem) return refuse(problem);
              openingBuilder = fee.builder;
              if (preview.atRiskUsd !== null && risk?.usd != null && risk.usd > preview.atRiskUsd * (1 + DRIFT) + 0.5) return refuse(`The price moved: the order now risks $${risk.usd.toFixed(2)}, previewed at $${preview.atRiskUsd.toFixed(2)}. Preview again.`);
              agentCoins.add(request.coin);
            }
            /* A way out goes reduce-only on the wire: if the position is gone by now, it opens nothing. */
            /* An opening order of a market agent carries its tag: alone, or with its bracket in the exits' shape. */
            /* Under a skill, an order alone carries its mark too; a bracket keeps the agent's own shape. */
            const tagged = !reduces && deps.marketAgent ? { id: deps.skill ? skillOperationId(deps.marketAgent.n, deps.skill.mark) : agentOperationId(deps.marketAgent.n), exitId: agentExitId(deps.marketAgent.n) } : undefined;
            const placed = await (reduces ? out.placeOrder({ ...request, reduceOnly: true }) : t.placeOrder(request, tagged)).finally(() => {
              openingBuilder = undefined;
            });
            sending = true;
            /* The Guard follows whatever filled — a bracket's refused leg, an answer that never came — not only a clean receipt. */
            const entered = !reduces && (placed.ok || placed.state === 'unknown' || placed.legs.some((leg) => leg.kind === 'filled' || leg.kind === 'resting'));
            const repair = entered && !placed.ok && typeof request.sl === 'number' ? await repairStop(out, request.coin, request.sl, placed) : null;
            const guard = entered && GUARD.defaultOn ? await guardOn(request.coin) : null;
            const part = entered && !placed.ok && placed.state !== 'unknown' ? { warning: 'The order filled but part of its bracket was refused.', ...(repair ? { repair } : {}) } : repair ? { repair } : {};
            return {
              data: receiptOf(placed, preview, at, {
                ...(placed.legs.some((leg) => leg.kind === 'filled') ? { feesAsQuoted: { rxnBps: quote.ryntraTenths / 10, rxnUsd: round(quote.ticket.ryntraFee, 4), hyperliquidUsd: round(quote.ticket.hyperliquidFee, 4) } } : {}),
                guard,
                ...part,
                next: 'get_mandate shows what is left of the loss budget.',
                account,
              }),
              error: !placed.ok,
            };
          }
          case 'close': {
            acting = [...new Set(preview.coins.map(dexOfCoin))];
            const guardsBefore = preview.share < 1 ? await out.readGuards().catch(() => []) : [];
            const results = [];
            let failed: unknown = null;
            for (const coinName of preview.coins) {
              /* One market that fails does not lose the receipts of those already closed. */
              try {
                acting = [dexOfCoin(coinName)];
                const before = (await out.reads.account(dexOfCoin(coinName))).positions.find((p) => p.coin === coinName && p.size !== 0);
                const want = Math.abs(before?.size ?? 0) * preview.share;
                const outcome = await out.closePosition({ coin: coinName, share: preview.share });
                sending = true;
                const filled = outcome.legs.reduce((sum, leg) => sum + (leg.kind === 'filled' ? leg.size : 0), 0);
                /* A market close fills what the band allows: less is said, never «closed». A part rounds down to the lot. */
                const short = outcome.ok && want > 0 && filled < want * (preview.share < 1 ? 0.9 : 1 - 1e-9);
                /* A part closed: the Guard follows the smaller position (only where one stood). */
                const guard = outcome.ok && preview.share < 1 && guardsBefore.some((g) => g.coin === coinName && g.on) ? await guardOn(coinName) : null;
                results.push({ coin: coinName, ...receiptOf(outcome, preview, at), ...(short ? { ok: false, partial: { filled, of: want, note: 'Only part of it filled within the band: the rest of the position is still open.' } } : {}), guard });
              } catch (error) {
                /* What throws here is a read before anything was signed: an action Hyperliquid did not answer comes back as a receipt, «unknown». */
                failed = error;
                results.push({ coin: coinName, ok: false, state: 'not-sent', action: preview.label, detail: error instanceof Error ? error.message : 'no answer', guard: null });
              }
            }
            /* Nothing went at all: said as the read failed, and the preview stands. */
            if (!sending && failed) throw failed;
            const okAll = results.every((r) => r.ok);
            return { data: { ok: okAll, action: preview.label, closes: results, account }, error: !okAll };
          }
          case 'cancel': {
            acting = [dexOfCoin(preview.coin)];
            const listed = (await out.reads.orders(dexOfCoin(preview.coin))).find((o) => o.oid === preview.oid);
            if (listed?.reduceOnly && listed.triggerPrice !== null) {
              const problem = await stopChangeProblem(out, { coin: preview.coin, orders: (orders) => orders.filter((o) => o.oid !== preview.oid) });
              if (problem) return { data: { ok: false, state: 'refused', action: preview.label, refused: problem }, error: true };
            }
            const outcome = await out.cancelOrder({ coin: preview.coin, oid: preview.oid });
            sending = true;
            return { data: receiptOf(outcome, preview, at, { account }), error: !outcome.ok };
          }
          case 'protect': {
            const steps: Record<string, unknown> = {};
            let okAll = true;
            const dex = dexOfCoin(preview.coin);
            acting = [dex];
            const before = await out.reads.orders(dex);
            const standing = [...(preview.sl !== null ? standingExits(before, preview.coin, true) : []), ...(preview.tp !== null ? standingExits(before, preview.coin, false) : [])];
            if (preview.sl !== null) {
              const problem = await stopChangeProblem(out, { coin: preview.coin, orders: (orders) => orders.filter((o) => !positionStops(orders, preview.coin).includes(o)), extra: preview.sl });
              if (problem) return { data: { ok: false, state: 'refused', action: preview.label, refused: problem }, error: true };
            }
            if (preview.tp !== null || preview.sl !== null) {
              const outcome = await out.setPositionTpsl({ coin: preview.coin, tp: preview.tp, sl: preview.sl });
              sending = true;
              okAll &&= outcome.ok;
              steps.tpsl = receiptOf(outcome, preview, at);
              /* The tool takes off what the new ones replace, once they stand — the position's own, never a ladder, a part stop
                 or a bracket's waiting legs (`exits.ts`). The list says what went. */
              const still = standing.length > 0 ? await out.reads.orders(dex).catch(() => null) : null;
              if (still) steps.replaced = standing.filter((old) => !still.some((o) => o.oid === old.oid)).map((old) => old.oid);
              if (outcome.problems.includes('OLD_EXIT_LEFT')) steps.left = { words: PROBLEM_WORDS.OLD_EXIT_LEFT };
            }
            if (preview.guard) {
              const guard = await guardOn(preview.coin);
              okAll &&= guard.on;
              steps.guard = guard;
            }
            return { data: { ok: okAll, action: preview.label, ...steps, account }, error: !okAll };
          }
        }
      })
        .catch((error: unknown) => {
          if (!sending) context.session.memory.set(key, preview);
          throw error;
        })
        .finally(() => {
          /* What went may have filled — a close through the way out's own tools among it: a fill of RXN's own on the dexes it
             acted on, so the day limit reads its new fills before the agent opens anything, and those dexes' positions as
             last seen no longer stand for them. */
          if (sending) trade?.dayFilled(acting);
        });
    },
  };

  const getMandate: Tool = {
    name: 'get_mandate',
    title: 'Get the mandate',
    description: 'What the person allowed this agent: the loss budget (lost since signed, at risk now, left), the highest leverage, the markets, when it ends, whether the key is approved on Hyperliquid, and whether RXN is open for new trades. With an agent key it also keeps RXN’s Guard on the agent’s positions: it may place or move that one reduce-only protective stop, and never opens, closes or cancels anything else (at most every 15 s). Use it before an order and to check the budget between orders. Without an agent key: how actions are signed instead (a link to rxn.gg).',
    inputSchema: TRADE_SCHEMAS.get_mandate,
    /* It keeps the agent's Guards where they belong: it may place or move a stop — never anything else. */
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run() {
      if (!trade) return { data: { mode: 'link', network: hl.network, note: linksWork ? 'No agent key in this environment: every preview comes with a link to rxn.gg, where the person reviews the order and sends it with the ticket’s button — the first order from a link always asks them to confirm.' : 'No agent key and no site on testnet: previews only.' } };
      /* Past its end, or for a key no longer standing, nothing is signed — the Guard's keeping included. */
      if (now() < mandate!.validUntil && (await standing!.keyProblem(true)) === null) await keepInTurn();
      let budgetProblem: string | null = null;
      const [seen, keyProblem, endsAt, siteState, builder] = await Promise.all([
        usageRead(trade).catch((error: unknown) => {
          budgetProblem = `The budget could not be read now: ${error instanceof Error ? error.message : 'no answer'} New orders are refused until it can.`;
          return null;
        }),
        standing!.keyProblem(),
        standing!.keyEndsAt(),
        standing!.site(),
        standing!.builder(),
      ]);
      const guards = seen ? seen.read.held.flatMap(({ account, orders }) => guardViews(account, orders, (c) => findMarket(seen.sc.data, c))).filter((g) => seen.sc.covers(g.coin)) : null;
      return {
        data: {
          mode: 'agent-key',
          ...(deps.marketAgent ? { marketAgent: { id: deps.marketAgent.id, name: deps.marketAgent.name, page: `${site}/agents/${deps.marketAgent.id}` } } : {}),
          ...(deps.marketAgent && deps.skill ? { skill: { name: deps.skill.name, version: deps.skill.version, mark: deps.skill.mark, note: 'Its mark rides on an order placed alone; a bracket has no room for it.' } } : {}),
          ...budgetView(mandate!, seen?.usage ?? null, now()),
          ...(budgetProblem ? { budgetProblem } : {}),
          key: { address: signer!.address, approved: keyProblem === null, problem: keyProblem, approvalEndsAt: endsAt ? new Date(endsAt).toISOString() : null, canWithdraw: false },
          /* The trade tools let RXN's fee ride only when the approved ceiling covers its 2 bps (`builderRides`), on every market. */
          rxn: { openForNewTrades: siteState.open, note: siteState.reason, feeRides: builderRides(builder) },
          /* What stands, as Hyperliquid lists it — not what is meant to. */
          guard: { rule: 'Placed on every position the agent opens; a position with no liquidation price has nothing for it to stand ahead of.', positions: guards ? guards.map((g) => ({ coin: g.coin, on: g.on, trigger: round(g.trigger ?? null, 8), problem: g.problem })) : null },
          dayLimit: await dayLimitView(),
        },
      };
    },
  };

  /** The account's day limit as get_mandate says it: the limit, what is left today, and when it lifts. */
  async function dayLimitView() {
    if (!dayLimitSet(deps.dayLimit)) return { set: false, rule: 'No day limit on this device: set RXN_MCP_DAY_LIMIT (for example loss=100,volume=50000,leverage=5) to hold the agent to the account’s own day limit.' };
    const view = await trade!.dayLimit().catch(() => null);
    const standing = view?.standing ?? null;
    return {
      set: true,
      limit: dayLimitText(deps.dayLimit),
      lossUsd: deps.dayLimit.lossUsd,
      volumeUsd: deps.dayLimit.volumeUsd,
      maxLeverage: deps.dayLimit.leverage,
      read: standing?.read ?? false,
      todayResultUsd: standing?.result == null ? null : usd(standing.result),
      todayVolumeUsd: standing?.volume == null ? null : usd(standing.volume),
      lossLeftUsd: standing?.lossLeft == null ? null : usd(standing.lossLeft),
      volumeLeftUsd: standing?.volumeLeft == null ? null : usd(standing.volumeLeft),
      reached: standing?.reached ?? null,
      resetsAt: standing?.resetsAt ? new Date(standing.resetsAt).toISOString() : null,
      rule: 'One limit a day for the whole account, from midnight on the clock of the machine this server runs on: closed results, fees and funding of every fill — by hand, by an algorithm or by this agent. Reached, nothing new opens until midnight; closing, cancelling and stops always go. It holds what RXN sends, not orders placed in Hyperliquid’s own app.',
    };
  }

  /** Each call's own journal of the signer: its words, once each, beside the answer — nothing when all went as asked. */
  const withShares = (tool: Tool): Tool => ({
    ...tool,
    run: (args, context) => {
      const said: string[] = [];
      return sharesSaid.run(said, async () => {
        const result = await tool.run(args, context);
        const data = result.data;
        return said.length === 0 || data === null || typeof data !== 'object' || Array.isArray(data) ? result : { ...result, data: { ...data, shares: [...new Set(said)] } };
      });
    },
  });

  return [getMandate, previewOrder, previewClose, previewCancel, previewProtect, execute].map(withShares);
}
