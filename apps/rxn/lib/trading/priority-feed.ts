/**
 * What the Scalp desk's priority switch (`lib/speed/priority.ts`) needs from the trading code, and the one place
 * a priority is put on an order:
 *
 * - **The stake and the mode** — the connected account's staking balance (`delegatorSummary`: what is delegated and
 *   what is not, which pays the fee — RXN asks for 10 HYPE of each, `engine/priority.ts`) and its mode
 *   (`userAbstraction`: only a Standard account gains anything), weight 20 each, by the page's own reader, which gives
 *   them room in the minute like any list: read together when the switch comes on screen, again after an order that
 *   carried a priority, when the trading code sees the mode change — the mode read before is dropped at once, so no
 *   order rides on it meanwhile — and every few minutes while a rate is chosen — no oftener: a minute's weight is the
 *   trading's first. A read that fails or finds no room is tried again a little later, never in a loop. Each read is one
 *   owner's and lands only while that owner is still connected; another wallet starts with nothing read.
 * - **The whole account** — while a rate is chosen and the switch is in sight: Hyperliquid's count of the address's
 *   actions (`userRateLimit`), its ledger of the last three minutes (`userNonFundingLedgerUpdates`) and its TWAPs
 *   (`twapHistory`), read together with this page's own count of what it sent (`lib/trading/venue.ts`, `ownRequests`) —
 *   twice, `HOLD_PAIR_MS` apart, then every `HOLD_EVERY_MS` (`engine/priority-hold.ts`). Until two reads in a row say the
 *   account is quiet — no TWAP, no transfer of its own in the last minute, no action counted that this page did not
 *   send — no order carries a priority.
 * - **HYPE's price** — its spot pair's middle where the page has it, its perp's mark otherwise: the fee is converted at
 *   the spot mark, and before the order it is an estimate either way.
 * - **What the ticket's order is worth** — the size as typed, at the market's price now: the desk shows the fee on it.
 *
 * `priorityGoing` is the choice read back as an order leaves: only an immediate order the person places by hand,
 * standing alone — a market order, or a limit that is immediate-or-cancel, without TP or SL — only for the account holder whose
 * stake was read, and only when the engine's verdict on that very order says yes — and, where the person confirmed it in
 * a confirmation dialog, the verdict it showed too: the lower of the two rides (`engine/priority.ts` `lowerVerdict`). The order is
 * weighed at the terms it goes at: on a market with a position, the position's leverage (`atHeldTerms`, as the tools
 * send it) — on the very account read the order goes on: the store reads it the tools' way and lends it to their one read
 * of it (`lib/trading/store.ts`, only while a priority is in play — `priorityInPlay`). No order carries a priority while any action of this page that takes it off is on its way — the autopilot's
 * and «Follow»'s too, which sign with engines of their own (`lib/trading/venue.ts` `priorityOffOnPage`); it then goes
 * without, and the desk says why. Its fee — on that order, whatever its size: the ticket's, the book's or the chart's, at
 * the price its review showed where it had one — is counted against the balance while the order is out, and written
 * down only when Hyperliquid's answer says it took it (`priorityAnswered`, `engine/priority.ts` `priorityTaken`): on what
 * filled, not on the whole order (`priorityFilledCost`) — a fill known only by asking, which names no price, at the
 * order's price its fee was counted at as it left (`Rode.px`). Hyperliquid names no sum — what is written is RXN's count. An order stopped before it left writes nothing — it never
 * reached here. One that went without its priority after all (`dropped`) — Hyperliquid refused it and the engine sent it
 * again without, or an action that takes it off was on its way — gives its fee back, and the desk says why; after a
 * refusal the switch stays off and no read is asked for on that order's account. An algorithm's order, an order with
 * exits, a close, the Guard and «Panic» never pass through here: they go as they always did.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseAccountKind } from '../../engine/account-mode.ts';
import { lowerVerdict, parseStake, priorityBps, priorityFilledCost, priorityOfBps, priorityTaken, sizedNotional, type PriorityVerdict } from '../../engine/priority.ts';
import { accountRead, HOLD_EVERY_MS, HOLD_PAIR_MS, ledgerSince, type OwnRequests } from '../../engine/priority-hold.ts';
import type { PerpAccount } from '../../engine/info.ts';
import { priorityNow, priorityVerdict, usePriority, type Rode } from '../speed/priority.ts';
import type { ToolOutcome } from './tools/types.ts';
import { marginOf, requestOf, tradeLeverage, type TicketForm } from './form.ts';
import { atHeldTerms, heldTerms } from './tools/quote.ts';
import type { OrderRequest } from './tools/types.ts';
import { priorityOffOnPage } from './venue.ts';

/** While a rate is chosen and the switch is in sight, the balance is read again this often. */
export const BALANCE_EVERY_MS = 5 * 60_000;
/** After an order that carried a priority, the balance is read again this much later: the fee has been charged by then. */
export const BALANCE_AFTER_MS = 3_000;
/** After a read that failed — the venue busy, no room in the minute's weight — the next waits this long. */
export const BALANCE_RETRY_MS = 15_000;

/** Whether an order may carry a priority at all: placed by hand, immediate, standing alone, on a perp. */
export function takesPriority(request: OrderRequest): boolean {
  if (request.algo || request.coin.startsWith('#')) return false;
  if (request.tp || request.sl || request.trigger) return false;
  return request.type === 'market' || (request.type === 'limit' && request.tif === 'Ioc');
}

/**
 * Whether the desk's priority is in play for this order of `owner` at all: one it may carry (`takesPriority`), the switch
 * on screen with a rate chosen, and the stake read for that very owner. Only then is the order weighed as it leaves —
 * `priorityGoing` gives no priority to any other; this only says whether to read the account it is weighed on.
 */
export function priorityInPlay(request: OrderRequest, owner: string | null): boolean {
  const state = usePriority.getState();
  return owner !== null && takesPriority(request) && state.shown >= 1 && state.bps > 0 && state.owner === owner.toLowerCase();
}

/**
 * What an order is worth, dollars: at its own price where it names one, at the market's otherwise — at the terms it goes
 * at: on a market where `account` holds a position, that position's leverage, as the tools send it (`atHeldTerms`).
 */
export function requestUsd(request: OrderRequest, marketPx: number | null, account: PerpAccount | null = null): number | null {
  const terms = account ? atHeldTerms(request, account) : request;
  return sizedNotional(terms.size, terms.leverage, terms.type === 'limit' && terms.price ? terms.price : marketPx);
}

/** The order's price its fee is counted at: its own where it names one, the market's otherwise — `requestUsd`'s. */
export function requestPx(request: OrderRequest, marketPx: number | null, account: PerpAccount | null = null): number | null {
  const terms = account ? atHeldTerms(request, account) : request;
  const px = terms.type === 'limit' && terms.price ? terms.price : marketPx;
  return px !== null && Number.isFinite(px) && px > 0 ? px : null;
}

/**
 * The order of `owner` with the priority the desk's switch gives it now — or as it is: no switch in sight, none chosen,
 * an order that takes none, a stake read for another account or not read, the account not seen quiet, or a balance that
 * does not cover its fee. Nothing is counted or written here: it only says.
 */
export function prioritized(request: OrderRequest, marketPx: number | null, owner: string | null, now: number = Date.now(), account: PerpAccount | null = null): OrderRequest {
  if (!takesPriority(request)) return request;
  const p = priorityNow(requestUsd(request, marketPx, account), owner, usePriority.getState(), now);
  return p === 0 || owner === null ? request : { ...request, priority: p };
}

/**
 * What else an order's way out of the page weighs its priority by: `account` — the account it trades on, whose position's
 * terms it goes at; `reviewed` — what its review showed before the person confirmed it (`priorityAhead`; null — the review
 * showed no priority in play), absent where there was no review; `onPage` — whether an action of this page that takes
 * the priority off is on its way (`lib/trading/venue.ts`).
 */
export type GoingTerms = Readonly<{ account?: PerpAccount | null; reviewed?: PriorityAhead | null; onPage?: (now: number) => boolean }>;

/**
 * The order as it leaves, at `at`: with the priority the switch gives it and that priority's fee (`ride`) — counted
 * against the balance while the order is out, never written down here — or as it was, with no fee. Never more than its
 * review showed; never while an action of this page that takes the priority off is on its way — then it goes without,
 * and the desk's last order says why.
 */
export function priorityGoing(request: OrderRequest, marketPx: number | null, owner: string | null, at: number = Date.now(), terms: GoingTerms = {}): Readonly<{ request: OrderRequest; ride: Rode | null }> {
  const account = terms.account ?? null;
  const riding = prioritized(request, marketPx, owner, at, account);
  if (riding === request || owner === null) return { request, ride: null };
  const state = usePriority.getState();
  const now = priorityVerdict(state, requestUsd(request, marketPx, account), at);
  /* The review the person confirmed: what it showed goes no higher as the order leaves — nothing in play, an order that
     takes none, a refusal said, or a verdict of no, and none rides. */
  const reviewed = terms.reviewed;
  const verdict = reviewed === undefined ? now : reviewed === null || !reviewed.takes || reviewed.declined ? null : lowerVerdict(reviewed.verdict, now);
  if (!verdict?.ok) return { request, ride: null };
  const ride: Rode = { owner: owner.toLowerCase(), bps: priorityBps(verdict.p), usd: verdict.usd, hype: verdict.hype, at, px: requestPx(request, marketPx, account) };
  /* Another action of this page that takes the priority off is out — the autopilot's leverage, «Follow»'s, a transfer:
     the order goes without, and no fee is counted. */
  if ((terms.onPage ?? priorityOffOnPage)(at)) {
    state.dropped(ride, 'ACTION');
    return { request, ride: null };
  }
  state.going(ride);
  return { request: { ...request, priority: verdict.p }, ride };
}

/**
 * What Hyperliquid's answer did to the fee of an order that left with a priority: taken — written down on what filled
 * (an order filled in part pays on that part; the cover counted as it left stays counted till a read holds it), and the
 * balance read again a moment later (`after`); sent without it after all — given back and said, a refusal turning the switch off
 * till the next read (`refused`); not known yet — left counted, and the balance read; anything else — refused, filled
 * nothing — given back, nothing written.
 */
export function priorityAnswered(ride: Rode, outcome: Pick<ToolOutcome, 'state' | 'legs' | 'priority'> | null, feed: Readonly<{ after?: () => void; refused?: () => void }> = {}): void {
  const state = usePriority.getState();
  /* Another wallet since: what was counted went with the one before. */
  if (state.owner !== ride.owner) return;
  if (outcome && priorityTaken(outcome)) {
    state.taken({ ...ride, ...priorityFilledCost({ p: priorityOfBps(ride.bps), usd: ride.usd, hype: ride.hype, px: ride.px ?? null }, outcome.legs) });
    feed.after?.();
    return;
  }
  const dropped = outcome?.priority && !outcome.priority.rode ? outcome.priority.dropped : null;
  if (dropped) {
    state.dropped(ride, dropped);
    if (dropped === 'REFUSED') feed.refused?.();
    return;
  }
  /* Hyperliquid's word on it is not in: it may have filled and charged — its cover stays counted until a read holds it. */
  if (outcome?.state === 'unknown' || outcome?.state === 'sent') {
    feed.after?.();
    return;
  }
  state.released(ride);
}

/**
 * What a priority would do on one order before it is confirmed: the rate chosen; whether this order takes one at all
 * (`takes` — an immediate order placed by hand, standing alone); and, where it does, the engine's verdict on that order.
 */
export type PriorityAhead = Readonly<{ bps: number; takes: true; verdict: PriorityVerdict; declined: boolean }> | Readonly<{ bps: number; takes: false; verdict: null; declined: boolean }>;

/**
 * What the desk's priority would do on this very order — of its own size, from the chart, the book or the ticket — said
 * before the person confirms it: null where no priority is in play (no rate chosen, the switch out of sight, another
 * account's stake, no wallet); an order that takes none — a resting limit, a stop, an order with exits — says so
 * (`takes: false`); else the rate and the engine's verdict on that order's worth at `marketPx`, at the terms it goes at on
 * `account` — the very one `priorityGoing` acts on as the order leaves at that price, and never exceeds: its fee when it
 * rides, why not when it does not;
 * `declined` — Hyperliquid refused the last one, and the switch is off till the next read.
 */
export function priorityAhead(request: OrderRequest, marketPx: number | null, owner: string | null, now: number = Date.now(), account: PerpAccount | null = null): PriorityAhead | null {
  const state = usePriority.getState();
  if (owner === null || state.shown < 1 || !(state.bps > 0) || state.owner !== owner.toLowerCase()) return null;
  const declined = state.declined !== null;
  if (!takesPriority(request)) return { bps: state.bps, takes: false, verdict: null, declined };
  return { bps: state.bps, takes: true, verdict: priorityVerdict(state, requestUsd(request, marketPx, account), now), declined };
}

/** What the ticket's order is worth now, dollars: its size as typed, whatever kind of order the ticket is on — the desk's keys send that size at the market. Null without a size, or with a size by risk. */
export function ticketUsd(input: Readonly<{ form: TicketForm; coin: string; market: Readonly<{ coin: string; maxLeverage: number; isolatedOnly: boolean }> | null; account: PerpAccount | null; price: number | null }>): number | null {
  if (!input.market) return null;
  const held = heldTerms(input.account, input.coin);
  const request = requestOf({ ...input.form, kind: 'market', tpsl: false }, input.coin, 'long', tradeLeverage(input.form, input.market, held), marginOf(input.form, input.market, held));
  return request ? requestUsd(request, input.price) : null;
}

/** What the feed reads of the page: all of it comes in, so the same code runs under `node --test`. */
export type PriorityFeedDeps = Readonly<{
  /** The connected account that trades, or null. */
  owner: () => string | null;
  /** The account's staking summary (`{ type: 'delegatorSummary', user }`). */
  summary: (user: string) => Promise<unknown>;
  /** The account's mode (`{ type: 'userAbstraction', user }`). */
  abstraction: (user: string) => Promise<unknown>;
  /** The account's mode as the trading code last read it (`standard`, `unified`), or null: when it changes, the mode is read again here. */
  modeHint?: () => string | null;
  /** The whole account (`engine/priority-hold.ts`): Hyperliquid's count of its actions (`{ type: 'userRateLimit', user }`). */
  rateLimit: (user: string) => Promise<unknown>;
  /** Its ledger since `since` (`{ type: 'userNonFundingLedgerUpdates', user, startTime }`). */
  ledger: (user: string, since: number) => Promise<unknown>;
  /** Its TWAPs (`{ type: 'twapHistory', user }`). */
  twaps: (user: string) => Promise<unknown>;
  /** This page's own requests to Hyperliquid so far: what left, and what came back. */
  own: () => OwnRequests;
  /** Hyperliquid's clock now as the trading code last saw it, or null: a transfer's time in the ledger is weighed against it. */
  venueNow?: () => number | null;
  hypePx: () => number | null;
  ticketUsd: () => number | null;
  /** Calls back when the account holder, the ticket or the prices may have changed; returns its stop. */
  onChange: (listener: () => void) => () => void;
  now?: () => number;
  timers?: Readonly<{ set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void }>;
}>;

/**
 * Feeds the desk's switch while one is on screen; returns its stop, `after` — an order with a priority just went — and
 * `refused`: Hyperliquid refused that priority, so the read `after` asked for is not made; the next is the switch's own.
 */
export function startPriorityFeed(deps: PriorityFeedDeps): Readonly<{ stop: () => void; after: () => void; refused: () => void }> {
  const now = deps.now ?? Date.now;
  const timers = deps.timers ?? { set: (run, ms) => setTimeout(run, ms), clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) };
  let stopped = false;
  let readFor: string | null = null;
  let readAt = 0;
  /** The trading code's word on the mode when it was last read here. */
  let hintAt: string | null = null;
  /** Not before this moment is the balance asked for again after a read that failed. */
  let againAt = 0;
  let reading = false;
  let timer: unknown = null;
  /** The whole account: being read now; not asked again before this moment after a read that failed. */
  let holding = false;
  let holdAgainAt = 0;

  const read = async (owner: string) => {
    if (reading) return;
    reading = true;
    readFor = owner;
    readAt = now();
    const asked = readAt;
    const hint = deps.modeHint?.() ?? null;
    hintAt = hint;
    let stale = false;
    try {
      const [summary, abstraction] = await Promise.all([deps.summary(owner), deps.abstraction(owner)]);
      const stake = parseStake(summary);
      const mode = parseAccountKind(abstraction);
      if (!stake || !mode) throw new Error('not read');
      /* The trading code saw the mode change while this read was out: what it says may be the old mode — asked again. */
      stale = (deps.modeHint?.() ?? null) !== hint;
      if (stale) readAt = 0;
      else if (!stopped && deps.owner() === owner) usePriority.getState().staked(owner, { ...stake, mode: mode.kind }, asked);
    } catch {
      /* Not read: the switch stays as it was — off for a balance never read — and it is asked again a little later. */
      readAt = 0;
      againAt = now() + BALANCE_RETRY_MS;
    } finally {
      reading = false;
    }
    /* Another wallet came while this one's read was out: its own is asked for now, not at the next change. */
    const next = deps.owner();
    if (!stopped && next !== null && (next !== owner || stale)) look();
  };

  /** The whole account, read at once: Hyperliquid's count of its actions, its ledger, its TWAPs — and this page's own count around them. */
  const readHold = async (owner: string) => {
    if (holding) return;
    holding = true;
    const askedAt = now();
    const venueAt = deps.venueNow?.() ?? null;
    const ownAtAsk = deps.own();
    try {
      const [rateLimit, ledger, twaps] = await Promise.all([deps.rateLimit(owner), deps.ledger(owner, ledgerSince(askedAt, venueAt)), deps.twaps(owner)]);
      const read = accountRead({ user: owner, askedAt, answeredAt: now(), venueAt, rateLimit, ledger, twapHistory: twaps, ownAtAsk, ownAtAnswer: deps.own() });
      if (!read) throw new Error('not read');
      if (!stopped && deps.owner() === owner) usePriority.getState().seen(owner, read);
    } catch {
      /* Not read: what the account does is not known — no priority — and it is asked again a little later. */
      holdAgainAt = now() + BALANCE_RETRY_MS;
    } finally {
      holding = false;
    }
  };

  const look = () => {
    if (stopped) return;
    const state = usePriority.getState();
    /* No switch on screen: nothing is read and nothing is counted — a priority rides nowhere then. */
    if (state.shown < 1) return;
    const owner = deps.owner();
    state.feed({ owner, hypePx: deps.hypePx(), ticketUsd: deps.ticketUsd() });
    if (owner === null) return;
    /* A new account at once; a mode the trading code saw change; a stake not read yet, or — while a rate is chosen — one
       read too long ago, unless a read just failed. */
    const hinted = readFor === owner && (deps.modeHint?.() ?? null) !== hintAt;
    /* The trading code saw the mode change: the one read before no longer stands — no order rides on it till read again. */
    if (hinted) usePriority.getState().unmode();
    if (readFor !== owner || (now() >= againAt && (readAt === 0 || hinted || (state.bps > 0 && now() - readAt >= BALANCE_EVERY_MS)))) void read(owner);
    /* The whole account, only while a rate is chosen: the first read at once, the second soon after, then on the clock. */
    const reads = usePriority.getState().reads;
    const owned = usePriority.getState().owner === owner.toLowerCase();
    if (state.bps > 0 && owned && now() >= holdAgainAt && (reads.length === 0 || now() - reads[0]!.askedAt >= (reads.length < 2 ? HOLD_PAIR_MS : HOLD_EVERY_MS))) void readHold(owner);
  };

  const offChange = deps.onChange(look);
  let rate = usePriority.getState().bps;
  let shown = usePriority.getState().shown;
  const offStore = usePriority.subscribe((state) => {
    if (state.shown === shown && state.bps === rate) return;
    rate = state.bps;
    shown = state.shown;
    look();
  });
  look();

  return {
    stop: () => {
      stopped = true;
      offChange();
      offStore();
      if (timer !== null) timers.clear(timer);
    },
    after: () => {
      if (stopped) return;
      if (timer !== null) timers.clear(timer);
      timer = timers.set(() => {
        timer = null;
        const owner = deps.owner();
        if (owner !== null) void read(owner);
      }, BALANCE_AFTER_MS);
    },
    refused: () => {
      if (timer !== null) timers.clear(timer);
      timer = null;
    },
  };
}
