/**
 * Hyperliquid's order priority for an immediate order — what it is written as on the wire, what it costs and
 * what it buys, as Hyperliquid's docs say it (for-developers/api/priority-fees, read 2026-11-13):
 *
 * - an order action may carry `grouping: {"p": N}` in place of `"na"` — only when every order in it is immediate
 *   (`Ioc`), or every one is a post-only that does not only reduce, and none is on an outcome market. RXN sends it with
 *   immediate orders only;
 * - `N` is a rate: the fraction `N / 100 000 000` — so one basis point is 10 000, and eight are 80 000;
 * - for an immediate order the rate is charged on what fills, in HYPE at its spot mark price, from the account's staking
 *   balance that is not delegated — and burned. Nobody earns it: not Hyperliquid's validators, not a builder;
 * - from 0 to 8 bps it buys time, linearly: about 45 ms less from the send to the book for each basis point, as
 *   Hyperliquid measured on mainnet. Past 8 bps it only breaks ties among orders of the same moment, so RXN offers none.
 *
 * The conditions are on another page of Hyperliquid's docs (for-developers/api/optimizing-latency, item 6, read
 * 2026-11-14): the mempool's priority holds only for an account in Standard mode — on a unified account or under
 * portfolio margin the fee would be paid for nothing; «IOC and ALO priority fees require a minimum delegatable balance of
 * 10 HYPE»; and any action but `noop`, `scheduledCancel`, `cancel`, `cancelByCloid`, `order`, `modify` and `batchModify`
 * takes the priority off every action of the account while it is not yet committed (`PRIORITY_ACTIONS`).
 *
 * Under that balance Hyperliquid does not drop the priority — it refuses the whole action with one sentence,
 * `PRIORITY_REFUSAL` (testnet, 2026-11-14: every staking balance under 10 HYPE, delegated or not, in each mode; the same
 * order with no priority fills, and the refusal comes back before the action reaches a block). So the engine sends that
 * very order again without its priority, once, on that refusal alone (`intent.ts`).
 *
 * «Delegatable» is not yet seen above 10 HYPE on the exchange: it may be the staking balance not delegated (what could be
 * delegated now, and what pays the fee), what is delegated, or both together. Until it is seen, RXN asks for all of them
 * at once — at least 10 HYPE delegated, and at least 10 HYPE not delegated left after this order's fee and the fees of
 * orders not yet read back (`priorityFor`). A stricter rule than Hyperliquid's only takes a priority away; a looser one
 * would cost a refusal and the retry — never a lost order, never a fee paid twice.
 *
 * Whether the account is quiet enough for a priority to be promised at all is read of the whole account, not of one page
 * (`priority-hold.ts`): `priorityFor` takes that verdict, and a hold — or an account not read — is no priority.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { PriorityHold } from "./priority-hold.ts";

/** The rate's unit: `p / PRIORITY_SCALE` is the fraction of the notional charged. */
export const PRIORITY_SCALE = 100_000_000;
/** One basis point, in the wire's units. */
export const PRIORITY_PER_BP = 10_000;
/** Past this the rate buys no more time. */
export const PRIORITY_MAX_BPS = 8;
export const PRIORITY_MAX = PRIORITY_MAX_BPS * PRIORITY_PER_BP;
/** What a basis point buys, ms — Hyperliquid's own measure on mainnet, an estimate and never a promise. */
export const PRIORITY_MS_PER_BP = 45;
/** The rates the desk offers, bps. */
export const PRIORITY_STEPS_BPS = [1, 2, 4, 8] as const;
/**
 * How much more HYPE than the fee at the price now the balance must hold for a priority to ride: an immediate order may
 * fill up to its limit, a little past the price the fee was counted at, and HYPE's own price moves between the read and
 * the fill.
 */
export const PRIORITY_COVER = 1.1;
/** Hyperliquid's «minimum delegatable balance» for an IOC or ALO order to carry a priority, HYPE. */
export const PRIORITY_MIN_HYPE = 10;
/** What RXN asks to be delegated to validators: the whole minimum, while «delegatable» is not seen to count only the rest. */
export const PRIORITY_MIN_DELEGATED = PRIORITY_MIN_HYPE;
/**
 * What RXN asks to stay in the staking balance not delegated once this order's fee is paid: the whole minimum too, while
 * «delegatable» is not seen to count only what is delegated.
 */
export const PRIORITY_MIN_UNDELEGATED = PRIORITY_MIN_HYPE;
/**
 * How long after an order went its fee may not show yet in a staking balance read: a read that started this much later
 * has it; one that started sooner may not, and the fee is counted against the balance on top of it.
 */
export const PRIORITY_SETTLE_MS = 3_000;
/** The actions that keep an account's priority while they are not yet committed (optimizing-latency, item 6). */
export const PRIORITY_ACTIONS: ReadonlySet<string> = new Set(["noop", "scheduledCancel", "cancel", "cancelByCloid", "order", "modify", "batchModify"]);
/** Hyperliquid's whole answer to an action whose priority the account's balance does not allow (testnet, 2026-11-14). */
export const PRIORITY_REFUSAL = "Insufficient delegatable balance for priority order";

/** A rate in the wire's units from basis points; 0 for anything that is not a rate RXN sends (none, a fraction of a unit, past 8 bps). */
export function priorityOfBps(bps: number): number {
  if (!Number.isFinite(bps) || bps <= 0 || bps > PRIORITY_MAX_BPS) return 0;
  const p = Math.round(bps * PRIORITY_PER_BP);
  return validPriority(p) ? p : 0;
}

/** Whether `p` is a rate RXN sends: a whole number of units, above none and no more than 8 bps. */
export function validPriority(p: unknown): p is number {
  return typeof p === "number" && Number.isSafeInteger(p) && p > 0 && p <= PRIORITY_MAX;
}

/** A rate as basis points. */
export const priorityBps = (p: number): number => p / PRIORITY_PER_BP;

type OrderOf = Readonly<{ coin: string; kind: Readonly<{ limit: Readonly<{ tif: string }> }> | Readonly<{ trigger: unknown }> }>;

/**
 * Whether these orders may carry a priority as RXN sends it: one action of immediate orders standing alone (`"na"` — an
 * order with its TP and SL is a group of its own, and a trigger is not immediate), none on an outcome market (`#…`).
 */
export function priorityFits(orders: readonly OrderOf[], grouping: string): boolean {
  return grouping === "na" && orders.length > 0 && orders.every((order) => "limit" in order.kind && order.kind.limit.tif === "Ioc" && !order.coin.startsWith("#"));
}

/** An action's `grouping` on the wire: `{"p": N}` for orders that fit and a valid rate; otherwise the grouping as it was. */
export function wireGrouping(spec: Readonly<{ orders: readonly OrderOf[]; grouping: string; priority?: number | null }>): string | Readonly<{ p: number }> {
  return validPriority(spec.priority) && priorityFits(spec.orders, spec.grouping) ? { p: spec.priority } : spec.grouping;
}

/** What a priority costs on `notionalUsd` filled: dollars, and HYPE at `hypePx` (null without a price). */
export function priorityCost(notionalUsd: number, p: number, hypePx: number | null): Readonly<{ usd: number; hype: number | null }> {
  const usd = validPriority(p) && Number.isFinite(notionalUsd) && notionalUsd > 0 ? (notionalUsd * p) / PRIORITY_SCALE : 0;
  return { usd, hype: hypePx !== null && Number.isFinite(hypePx) && hypePx > 0 ? usd / hypePx : null };
}

/**
 * The most an order may fill, dollars, from how its size is said: coins at a price, or the margin it may take at its
 * leverage (the margin holds the fees too, so it fills a little less). Null where the size follows from a stop — such an
 * order goes with its exits and never carries a priority — or where the figures are not figures.
 */
export function sizedNotional(size: Readonly<{ coins: number }> | Readonly<{ margin: number }> | Readonly<{ risk: number }>, leverage: number, price: number | null): number | null {
  const value = "coins" in size ? (price !== null ? size.coins * price : Number.NaN) : "margin" in size ? size.margin * leverage : Number.NaN;
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** About how much sooner an immediate order reaches the book at this rate, ms. */
export function prioritySoonerMs(p: number): number {
  return validPriority(p) ? Math.round(priorityBps(Math.min(p, PRIORITY_MAX)) * PRIORITY_MS_PER_BP) : 0;
}

/**
 * Why a priority does not ride: no rate chosen; the stake, the account's mode or HYPE's price not read; an account not
 * in Standard mode (`MODE`); a staking balance short of what RXN asks — 10 HYPE delegated and 10 not (`STAKE`); the
 * account not seen quiet (`HELD`, with the reason — `priority-hold.ts`); no size to count the fee on; a balance not
 * delegated that the fee would take below 10 (`SHORT`).
 */
export type PriorityVerdict =
  | Readonly<{ ok: true; p: number; usd: number; hype: number }>
  | Readonly<{ ok: false; why: "OFF" | "UNREAD" | "MODE" | "STAKE" | "SHORT" | "NO_SIZE"; usd: number; hype: number | null }>
  | Readonly<{ ok: false; why: "HELD"; hold: Exclude<PriorityHold, null>; usd: number; hype: number | null }>;

/** The account's mode as `account-mode.ts` reads it (`parseAccountKind(...).kind`); null — not read. */
export type PriorityMode = "standard" | "unified" | "portfolio" | "other" | null;

/**
 * Whether a priority rides on an order of `notionalUsd`, and its fee: only with HYPE's price, the stake and the account's
 * mode all read; only for an account in Standard mode; only with `PRIORITY_MIN_DELEGATED` HYPE delegated; only on an
 * account seen quiet (`hold` null — `priority-hold.ts`; left out, it is not known, and no priority is promised); and —
 * once the fees still in flight (`pendingHype`) and this one with room to spare (`PRIORITY_COVER`) are paid — with
 * `PRIORITY_MIN_UNDELEGATED` HYPE not delegated. `undelegated`, `delegated` — HYPE of the staking balance, as
 * `delegatorSummary` answers; null — not read. `pendingHype` — the fees of orders that went with a priority since that
 * balance was read and may not be in it yet (`unreadFees`).
 */
export function priorityFor(input: Readonly<{ p: number; notionalUsd: number | null; hypePx: number | null; undelegated: number | null; delegated: number | null; mode: PriorityMode; pendingHype?: number; hold?: PriorityHold }>): PriorityVerdict {
  if (!validPriority(input.p)) return { ok: false, why: "OFF", usd: 0, hype: null };
  const notional = input.notionalUsd !== null && Number.isFinite(input.notionalUsd) && input.notionalUsd > 0 ? input.notionalUsd : null;
  const cost = priorityCost(notional ?? 0, input.p, input.hypePx);
  const read = (value: number | null): value is number => value !== null && Number.isFinite(value);
  if (!read(input.undelegated) || !read(input.delegated) || input.mode === null || cost.hype === null) return { ok: false, why: "UNREAD", ...cost };
  if (input.mode !== "standard") return { ok: false, why: "MODE", ...cost };
  if (!stakeAllows({ undelegated: input.undelegated, delegated: input.delegated, pendingHype: input.pendingHype })) return { ok: false, why: "STAKE", ...cost };
  /* The whole account, as read: a hold — or nothing read — is no priority. */
  const hold = input.hold === undefined ? "UNREAD" : input.hold;
  if (hold !== null) return { ok: false, why: "HELD", hold, ...cost };
  const free = input.undelegated - pendingOf(input.pendingHype);
  if (notional === null) return { ok: false, why: "NO_SIZE", ...cost };
  if (free - cost.hype * PRIORITY_COVER < PRIORITY_MIN_UNDELEGATED) return { ok: false, why: "SHORT", ...cost };
  return { ok: true, p: input.p, usd: cost.usd, hype: cost.hype };
}

/** A fee in flight, HYPE: one that is not a figure is never taken for none. */
const pendingOf = (pendingHype: number | undefined): number => (pendingHype === undefined ? 0 : Number.isFinite(pendingHype) ? Math.max(0, pendingHype) : Number.POSITIVE_INFINITY);

/**
 * Whether a staking balance holds what RXN asks for a priority at all, before any order: `PRIORITY_MIN_DELEGATED` HYPE
 * delegated, and `PRIORITY_MIN_UNDELEGATED` not delegated once the fees in flight are paid.
 */
export function stakeAllows(input: Readonly<{ undelegated: number; delegated: number; pendingHype?: number }>): boolean {
  return input.delegated >= PRIORITY_MIN_DELEGATED && input.undelegated - pendingOf(input.pendingHype) >= PRIORITY_MIN_UNDELEGATED;
}

/** A priority's fee counted when its order went: HYPE, and when. */
export type PrioritySpend = Readonly<{ hype: number; at: number }>;

/**
 * The fees of orders that went with a priority which a staking balance read that started at `readAt` may not hold yet,
 * HYPE, with room to spare: every one that went less than `PRIORITY_SETTLE_MS` before that read, or after it. With no
 * read (`readAt` null) every fee counts. Two orders a moment apart never count their cover from the same balance twice.
 */
export function unreadFees(spends: readonly PrioritySpend[], readAt: number | null): number {
  return spends.reduce((sum, spend) => (readAt === null || spend.at + PRIORITY_SETTLE_MS > readAt ? sum + (Number.isFinite(spend.hype) && spend.hype > 0 ? spend.hype * PRIORITY_COVER : 0) : sum), 0);
}

/**
 * Whether Hyperliquid's answer refused the whole action for its priority — and nothing else: `status` «err» and its
 * words, exactly. An order of the action refused on its own (a status in `statuses`) is not this answer.
 */
export function isPriorityRefusal(body: unknown): boolean {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const answer = body as Record<string, unknown>;
  return answer.status === "err" && answer.response === PRIORITY_REFUSAL;
}

/**
 * Whether Hyperliquid took the priority of an order that went — and so charged its fee: the order went with it (the
 * engine's note says it rode), Hyperliquid answered or was asked and said the action stands (`confirmed`), and some of
 * it filled — the fee is a share of what fills. A refusal, an order sent again without its priority, one that did not
 * fill, or one whose end is not known yet charged nothing known: none of them is a fee taken.
 */
export function priorityTaken(outcome: Readonly<{ state: string; legs: readonly Readonly<{ kind: string }>[]; priority?: Readonly<{ rode: boolean }> }>): boolean {
  return outcome.priority?.rode === true && outcome.state === "confirmed" && outcome.legs.some((leg) => leg.kind === "filled");
}

/**
 * What filled of an order, dollars: the size and average price of each order of the action Hyperliquid says filled. A
 * fill known only by asking (`orderStatus` after Hyperliquid did not answer) names its size and no average price: it is
 * priced at `px` — the price the order's fee was counted at as it left — where one is given. Null where a fill names no
 * size, or no price and none is given — what filled is not known then.
 */
export function filledUsd(legs: readonly Readonly<{ kind: string; size?: number; averagePrice?: number }>[], px: number | null = null): number | null {
  const fallback = px !== null && Number.isFinite(px) && px > 0 ? px : Number.NaN;
  let sum = 0;
  for (const leg of legs) {
    if (leg.kind !== "filled") continue;
    const average = leg.averagePrice !== undefined && Number.isFinite(leg.averagePrice) && leg.averagePrice > 0 ? leg.averagePrice : fallback;
    const value = (leg.size ?? Number.NaN) * average;
    if (!Number.isFinite(value) || !(value > 0)) return null;
    sum += value;
  }
  return sum > 0 ? sum : null;
}

/**
 * The fee to write down for an order whose priority Hyperliquid took (`priorityTaken`): the rate on what filled, at the
 * HYPE price the order's fee was counted at as it left (`went` — that fee, the rate, and `px`, the order's price it was
 * counted at). Hyperliquid's answer names no sum: this is RXN's count. An immediate order that filled in part pays on that
 * part — also when the fill is known only by asking, by its size at `px`; where what filled is not known, the fee counted
 * as it left — the most it could be — stands.
 */
export function priorityFilledCost(went: Readonly<{ p: number; usd: number; hype: number; px?: number | null }>, legs: readonly Readonly<{ kind: string; size?: number; averagePrice?: number }>[]): Readonly<{ usd: number; hype: number }> {
  const filled = filledUsd(legs, went.px ?? null);
  if (filled === null || !validPriority(went.p)) return { usd: went.usd, hype: went.hype };
  const hypePx = went.hype > 0 && went.usd > 0 ? went.usd / went.hype : null;
  const cost = priorityCost(filled, went.p, hypePx);
  return { usd: cost.usd, hype: cost.hype ?? went.hype };
}

/**
 * The lower of two verdicts on the same order — what its review said before the person confirmed it (`said`), and what
 * holds as it leaves (`now`): either says no — no; both yes — the lower rate, its fee counted on the order as it leaves.
 * An order never leaves with more priority, or a fee, than the person was shown.
 */
export function lowerVerdict(said: PriorityVerdict, now: PriorityVerdict): PriorityVerdict {
  if (!said.ok) return said;
  if (!now.ok || now.p <= said.p) return now;
  const share = said.p / now.p;
  return { ok: true, p: said.p, usd: now.usd * share, hype: now.hype * share };
}

/** Whether an action of this type keeps the account's priority while it is not committed — false for any other type. */
export const keepsPriority = (type: unknown): boolean => typeof type === "string" && PRIORITY_ACTIONS.has(type);

/** The account's staking balance, HYPE, from the answer to `{ type: "delegatorSummary" }`: what is delegated and what is not; null when it is not that answer. */
export function parseStake(body: unknown): Readonly<{ delegated: number; undelegated: number }> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const field = (raw: unknown): number | null => {
    if (typeof raw !== "string" && typeof raw !== "number") return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  };
  const delegated = field((body as Record<string, unknown>).delegated);
  const undelegated = field((body as Record<string, unknown>).undelegated);
  return delegated === null || undelegated === null ? null : { delegated, undelegated };
}
