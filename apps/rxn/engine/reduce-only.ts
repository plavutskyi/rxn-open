/**
 * The night watch: a mandate under which an agent may only make an account's risk smaller —
 * never larger, but for taking back a stop of its own where the person's order could open the other way past it. The
 * person signs it in their own wallet (EIP-712, no gas); RXN's bots' signer (`bot-sign.ts`,
 * `watchSignProblem`) checks every action of it here before the key is touched.
 *
 * **Five moves: four, and its own stop taken back while the person's order could open the other way.**
 * 1. `CANCEL_ENTRY` — cancel an order that would open or add (`isWatchEntry`): never one that stands against a held
 *    position — a stop, a take-profit or a limit that closes or reduces it — whatever its reduce-only flag and whether it
 *    is on the whole position or sized; never a leg that rides on an entry (a bracket's take-profit or stop, Hyperliquid's
 *    normalTpsl children — listed on their own and named in the entry's `children`), and never the rest of an entry part of
 *    which has filled while a stop or a take-profit may ride on it (`isWatchCancel`, `watchCancels` — what may go together).
 * 2. `PLACE_STOP` — place a stop on a held position: a reduce-only trigger at the market on the other side, at least 1 %
 *    under the mark (`stopGapMinBps`: nearer, the next tick fires it — a close past the close's band), its limit 5 to
 *    10 % past its trigger so that it fills when it fires (`watchStopLimit`).
 * 3. `TIGHTEN_STOP` — move a stop of a held position closer to the price: never away, never smaller, never with a limit
 *    nearer than before (a stop that would not fill is a stop removed), never within 1 % of the mark or past it, never
 *    into a take-profit or a limit; a stop on the whole position (Hyperliquid's position TP/SL, whatever size it shows)
 *    is not moved — a closer stop goes beside it. A stop it did not place, moved, carries the mark of a moved one
 *    (`watchCloid`, `MOVED_TAG`): it stays the person's.
 * 4. `CLOSE` — close a position whole or in part: reduce-only, now (IOC), within 5 % of the mark, never more than is held.
 *    Where Hyperliquid has just refused that close at the market for its oracle (`closeRefused`), the same close
 *    may rest on the book instead — reduce-only, within 1 % of the mark: the one way out such a book leaves. There, and
 *    only there, the watch may take off its own close left on the book before (`isOwnBookClose`): the same close tried
 *    again replaces it, and never stands beside it.
 * 5. `CANCEL_OWN_STOP` — cancel a stop the watch itself placed (`isOwnStop`) that stands against the position held — never
 *    with nothing held, nor on the position's own side — and only while, in the account the whole move leaves, the person
 *    has an order there that could open the other way: its stop could fire first and leave that order to open. Never a
 *    stop of the person's, nor one it moved for them, nor another watch's (`watchOwnStops`). Nor while not every TWAP of
 *    the person's was read (`twapsComplete`, `TWAPS_UNREAD`): the four moves above go on what was read, this one waits.
 *
 * **A way out is never refused for what the person's own orders could do** (the narrowed rule). A close, a stop
 * placed and a stop moved closer go whatever the person has resting on the other side: what those orders could open past
 * the position is theirs, the watch's reading names them (`mayOpen`), and the watch's own orders never open — each carries
 * reduce-only. On every walk of the mark, then, nothing is held the other way after such a move beyond what the person's
 * own orders could open from a flat account, and the risk without those orders is never higher.
 *
 * **Its cancels let nothing of the person's open the other way** (`MAY_OPEN`, `CANCEL_ALL`; the rule and its proof in
 * `watch-count.ts`). The rule is a list of orders, not a model of the market: on a market where, in the account as the cancel
 * leaves it, the person has an order that is not reduce-only and could open the other way (`mayOpen`) — on the other side
 * of the position held, a stop, a limit, a take-profit, a bracket's leg or what is left of a TWAP that runs, at whatever
 * size; with nothing held, on either side — the watch cancels no entry of theirs, and says why. With nothing held, then, it
 * cancels the person's entries on a market all at once or not at all (`CANCEL_ALL`), and never while a TWAP of theirs runs
 * there that is not reduce-only: no TWAP is the watch's to cancel. Where there is none, every order on the other side is
 * reduce-only or on the whole position and every one on the position's side adds: on every walk of the mark, every jump,
 * every order and every part the fills come in, either reading of what Hyperliquid has not shown, nothing is ever held the
 * other way after the move.
 *
 * **Its own stop taken back opens nothing that could not open before the move.** Every way the account can go without the
 * stop, it could go with it, the stop not filling — as when Hyperliquid takes a reduce-only trigger off a position that
 * closes (`reduceOnlyCanceled`). It is not «never more on the same walk»: the stop's fill can close the position, and
 * Hyperliquid then takes the person's reduce-only take-profit off with it, so that without the stop the same walk of the
 * mark may leave more held the other way than with it (case C1 of the paired test) — never more than the account could
 * reach before the move.
 *
 * Guaranteed for the watch's moves on the account as it is read before the signature; not for orders or TWAPs the person
 * places after it — a stop the watch placed or moved stays, and the watch may then cancel only the stops it placed.
 *
 * **The mark is Hyperliquid's.** Stops fire on the mark price, and a close is held to it: the caller passes the mark as
 * the account's own read gives it, never the book's middle and never a list a minute old.
 *
 * Every other action is refused before it is signed, with a code and one sentence a person reads (`WATCH_TYPES` for the
 * kind of action, `WATCH_REFUSALS` for what it would do): to open, to add, to cancel or loosen a stop, to change leverage,
 * to move margin, to transfer, to withdraw. The paired test (`reduce-only.test.mjs`) holds every action type the engine
 * knows to a decision here — a new one without it fails — and, on generated accounts, holds every move this lets go to
 * the account as the exchange would leave it, reduce-only flag or not: `accountRisk` never higher, no position larger or
 * turned, no stop gone or loosened (but its own, cancelled while the person's order could open), nothing filled past the
 * close's band — and the gate's every `MAY_OPEN` and `CANCEL_ALL` to the test's own list of the person's orders, exactly.
 *
 * **The line is RXN's, not the exchange's.** Hyperliquid cannot narrow an agent key: the key that may close may open too.
 * What holds the watch to its moves is this code in RXN's signer — the person is told so in one line. And a stop is
 * not a promise: in a fast market it fills worse than its price (`WATCH_TRUTH`).
 *
 * **Seen in every fill.** Each order the watch sends carries its own cloid tag, «rxnw» (`WATCH_TAG`) · the watch's id ·
 * a sequence · 00, or 01 on a stop of the person's it moved (`watchCloid`): its fills and its journal lines
 * (`watchJournalLine`) say it was the watch, never the person — and a stop it moved is never taken for one it placed.
 *
 * **Off by default.** The gate takes `enabled`: the caller passes its own switch (MCP: `RXN_MCP_REDUCE_ONLY`); off, every
 * action is refused (`OFF`) and the mandate is not one any server knows. A watch the person revoked (`revoked`, the
 * signed revocation of its id) is refused too.
 *
 * Pure — no fetch, no key, no viem: `lib/practice` reaches it for the paper night watch. Relative imports only:
 * `node --test` imports this module directly.
 */

import { marketNameAllowed } from "./allow.ts";
import { canonicalJson } from "./canonical-json.ts";
import { BOOK_CLOSE_BAND_BPS } from "./market.ts";
import { revokedKey, type MandateNetwork, type Revoked } from "./mandate.ts";
import { sha256Hex } from "./sha256.ts";
import { heldOn as heldOf, markOn as markOf, mayOpen, partlyFilled, sideOf, wholeOf } from "./watch-count.ts";

// ---------- The mandate ----------

/** What a person signs for a night watch: whose account, which key, which markets, until when. No budget: it only reduces. */
export type ReduceOnlyMandate = Readonly<{
  kind: "reduce-only";
  account: string;
  agent: string;
  network: MandateNetwork;
  chainId: number;
  markets: readonly string[];
  issuedAt: number;
  validUntil: number;
}>;

export type SignedReduceOnlyMandate = ReduceOnlyMandate & Readonly<{ signature: string }>;

export const REDUCE_ONLY = {
  maxMarkets: 10,
  maxDays: 30,
  defaultDays: 7,
  /** A close is priced within this of the mark: further is not a close but a giveaway in a thin book. */
  closeBandBps: 500,
  /**
   * How far from the mark a close may rest on the book — only right after Hyperliquid refused this market's close at the
   * market for its oracle (`WatchGate.closeRefused`): near enough to be the close the person asked for at the
   * book's own price, never a take-profit set further off.
   */
  closeRestBandBps: BOOK_CLOSE_BAND_BPS,
  /**
   * How far past its trigger the limit of a stop the watch sends sits: at least as far as a close may go — nearer, a
   * fast market leaves it standing, and a stop that does not fill is a stop removed — and at most Hyperliquid's own reach
   * for a triggered market order (`ticket.ts`, `TRIGGER_SLIPPAGE`), past which it is a giveaway. A stop it moves keeps a
   * limit no nearer than before. Written here, not imported: Practice reaches this file and nothing of the ticket's
   * (`tests/door.test.mjs`); the paired test holds the two equal.
   */
  stopReachMinBps: 500,
  stopReachMaxBps: 1_000,
  /**
   * How far from the mark a stop the watch places or moves sits at least. Nearer, the next tick of the mark fires it at
   * once and it fills up to its reach past the trigger — a close twice as far as the close's band, and past every check
   * a close has. A stop this far waits for the market to move: it is a stop, not a close in disguise.
   */
  stopGapMinBps: 100,
  /**
   * RXN's builder fee on an order of the watch's, in tenths of a bp: at most its rate on an order that takes (`ticket.ts`,
   * `RYNTRA_FEE_TENTHS.order` — the paired test holds the two equal).
   */
  builderTenthsMax: 20,
  /** The words the wallet shows in the mandate itself, signed with it. */
  scope: "Only reduces risk: cancels orders that open, places and tightens stops, closes reduce-only; while an order of yours could open the other way, makes no move that leaves it so but cancelling its own stops. Never opens, adds, loosens or removes your stops, changes leverage or moves money.",
} as const;

/** The one line of truth a person reads beside the switch. */
export const WATCH_TRUTH = "RXN holds this line, not the exchange: Hyperliquid cannot limit an agent key, so RXN’s signer refuses everything but the watch’s moves. A stop can fill worse than its price in a fast market.";

const DAY = 86_400_000;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export type ReduceOnlyProblem = Readonly<{ code: string; words: string }>;
const no = (code: string, words: string): ReduceOnlyProblem => ({ code, words });

/** A watch's mandate as a person is about to sign it: the days from now, cut at the end of the key's approval. */
export function draftReduceOnly(input: Readonly<{ account: string; agent: string; network: MandateNetwork; chainId: number; markets: readonly string[]; now: number; days?: number; keyValidUntil?: number | null }>): ReduceOnlyMandate {
  const end = input.now + (input.days ?? REDUCE_ONLY.defaultDays) * DAY;
  return {
    kind: "reduce-only",
    account: input.account.toLowerCase(),
    agent: input.agent.toLowerCase(),
    network: input.network,
    chainId: input.chainId,
    markets: [...new Set(input.markets)],
    issuedAt: input.now,
    validUntil: typeof input.keyValidUntil === "number" ? Math.min(end, input.keyValidUntil) : end,
  };
}

/** The rules of a watch's mandate, signed or not — a code and its words, or null. */
export function reduceOnlyMandateProblem(m: ReduceOnlyMandate): ReduceOnlyProblem | null {
  if (m?.kind !== "reduce-only") return no("KIND", "This is not a reduce-only mandate.");
  if (!ADDRESS.test(m.account) || !ADDRESS.test(m.agent)) return no("ADDRESS", "account and agent must be addresses: 0x and 40 hex characters.");
  if (m.account.toLowerCase() === m.agent.toLowerCase()) return no("ADDRESS", "The watch’s key must not be the account itself.");
  if (m.network !== "mainnet" && m.network !== "testnet") return no("NETWORK", "network must be mainnet or testnet.");
  if (!Number.isSafeInteger(m.chainId) || m.chainId <= 0) return no("CHAIN", "chainId must be the chain the wallet signs on.");
  if (!Array.isArray(m.markets) || m.markets.length === 0 || m.markets.length > REDUCE_ONLY.maxMarkets) return no("MARKETS", `From 1 to ${REDUCE_ONLY.maxMarkets} markets.`);
  if (new Set(m.markets).size !== m.markets.length) return no("MARKETS", "A market is named twice.");
  if (m.markets.some((c) => typeof c !== "string" || !marketNameAllowed(c))) return no("MARKETS", "A market is not on the engine’s list: never «*», never a dex the engine does not name.");
  if (!Number.isSafeInteger(m.issuedAt) || !Number.isSafeInteger(m.validUntil)) return no("TIME", "Times are whole ms.");
  if (m.validUntil <= m.issuedAt) return no("TIME", "validUntil must come after issuedAt.");
  if (m.validUntil - m.issuedAt > REDUCE_ONLY.maxDays * DAY) return no("TIME", `A watch lasts ${REDUCE_ONLY.maxDays} days at most.`);
  return null;
}

/**
 * The EIP-712 typed data a wallet signs: «RXN Mandate» version 1, as the agent's mandate — but its own primary type,
 * `ReduceOnly`, so a signature of one is never read as the other — with the scope written out in what is signed.
 */
export function reduceOnlyTypedData(m: ReduceOnlyMandate) {
  return {
    domain: { name: "RXN Mandate", version: "1", chainId: m.chainId },
    types: {
      ReduceOnly: [
        { name: "account", type: "address" },
        { name: "agent", type: "address" },
        { name: "network", type: "string" },
        { name: "scope", type: "string" },
        { name: "markets", type: "string" },
        { name: "validUntil", type: "uint64" },
        { name: "issuedAt", type: "uint64" },
      ],
    },
    primaryType: "ReduceOnly" as const,
    message: {
      account: m.account.toLowerCase(),
      agent: m.agent.toLowerCase(),
      network: m.network === "mainnet" ? "Mainnet" : "Testnet",
      scope: REDUCE_ONLY.scope,
      markets: m.markets.join(","),
      validUntil: BigInt(m.validUntil),
      issuedAt: BigInt(m.issuedAt),
    },
  };
}

/** The typed data as `eth_signTypedData_v4` takes it: JSON with its domain's type, the 64-bit times as decimals. */
export function reduceOnlyTypedDataJson(m: ReduceOnlyMandate): string {
  const t = reduceOnlyTypedData(m);
  return JSON.stringify(
    {
      types: { EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }], ...t.types },
      domain: t.domain,
      primaryType: t.primaryType,
      message: { ...t.message, validUntil: String(t.message.validUntil), issuedAt: String(t.message.issuedAt) },
    },
    null,
    2,
  );
}

/** The watch's id: 8 bytes of the sha256 of its mandate — in every cloid it sends, and what a revocation names. */
export function watchIdOf(m: ReduceOnlyMandate): string {
  const { kind, account, agent, network, chainId, markets, issuedAt, validUntil } = m;
  return sha256Hex(canonicalJson({ kind, account: account.toLowerCase(), agent: agent.toLowerCase(), network, chainId, markets, issuedAt, validUntil })).slice(0, 18);
}

/** Where the watch's key signs: a mandate for another network, key or chain is refused. */
export type WatchVenue = Readonly<{ network: MandateNetwork; agent: string; chainId: number }>;

/** Whether a watch stands now: in time, on this venue, not revoked (`revocationTypedData` of `mandate.ts` on its id). */
export function reduceOnlyLive(m: ReduceOnlyMandate, now: number, revoked: Revoked = new Set(), on?: WatchVenue): ReduceOnlyProblem | null {
  const own = reduceOnlyMandateProblem(m);
  if (own) return own;
  if (on) {
    if (m.network !== on.network) return no("NETWORK", `The mandate is for ${m.network}; this signer trades on ${on.network}.`);
    if (m.agent.toLowerCase() !== on.agent.toLowerCase()) return no("AGENT", "The mandate names another key than the one that signs.");
    if (m.chainId !== on.chainId) return no("CHAIN", "The mandate was signed for another chain.");
  }
  if (revoked.has(revokedKey(m.account, watchIdOf(m)))) return no("REVOKED", "The person revoked this watch.");
  if (now >= m.validUntil) return no("ENDED", "The watch’s mandate has ended: the person signs a new one to go on.");
  if (m.issuedAt > now + 300_000) return no("FUTURE", "The mandate is dated in the future.");
  return null;
}

// ---------- The watch's tag ----------

/** «rxnw» in hex: the night watch's cloid tag. */
export const WATCH_TAG = "72786e77";
const CLOID = /^0x[0-9a-f]{32}$/;
const WATCH_ID = /^0x[0-9a-f]{16}$/;
export const WATCH_SEQ_MAX = 0xff_ffff;

/** The last byte of a watch's cloid: 00 — an order it placed; 01 — a stop of the person's (or another watch's) it moved. */
const PLACED = "00";
const MOVED = "01";

/**
 * The cloid of the watch's n-th order: «rxnw» · its id · the sequence · 00 — or, `moved`, 01: a stop it moved that it did
 * not place, which stays the person's and is never cancelled as the watch's own (`isOwnStop`, `MOVED_TAG`).
 */
export function watchCloid(watchId: string, seq: number, moved = false): `0x${string}` {
  if (!WATCH_ID.test(watchId)) throw new Error("A watch's id is 0x and 16 hex digits.");
  if (!Number.isInteger(seq) || seq < 1 || seq > WATCH_SEQ_MAX) throw new Error("A watch's sequence is 1 to 16 777 215.");
  return `0x${WATCH_TAG}${watchId.slice(2)}${seq.toString(16).padStart(6, "0")}${moved ? MOVED : PLACED}`;
}

/** Whether a cloid is a night watch's — and, given its id, that watch's. */
export function isWatchCloid(cloid: unknown, watchId?: string): boolean {
  if (typeof cloid !== "string") return false;
  const c = cloid.toLowerCase();
  if (!CLOID.test(c) || !c.startsWith(`0x${WATCH_TAG}`)) return false;
  return watchId === undefined || c.slice(10, 26) === watchId.toLowerCase().slice(2);
}

/** Whether a cloid is this watch's and marks a stop it moved for the person (01), not one it placed. */
export function isWatchMovedCloid(cloid: unknown, watchId: string): boolean {
  return isWatchCloid(cloid, watchId) && (cloid as string).toLowerCase().endsWith(MOVED);
}

/**
 * Whether an order is a stop this watch placed itself: its cloid this watch's and marked placed (00), a reduce-only
 * stop-loss trigger, not on the whole position. The one kind of stop the watch may cancel (`CANCEL_OWN_STOP`) — and that
 * only against the position held, while the person's order could open the other way (`watchOwnStops`).
 */
export function isOwnStop(o: WatchOrder, watchId: string): boolean {
  return isWatchCloid(o.cloid, watchId) && (o.cloid as string).toLowerCase().endsWith(PLACED) && o.reduceOnly && !o.positionTpsl && o.trigger?.tpsl === "sl";
}

/**
 * Whether an order is a close this watch left on the book after Hyperliquid refused it at the market for its oracle
 *: its cloid this watch's and marked placed (00), reduce-only, a limit that rests — never a trigger, a TWAP or
 * the person's. The watch takes it off only to put the same close back in its place (`closeRefused`).
 */
export function isOwnBookClose(o: WatchOrder, watchId: string): boolean {
  return isWatchCloid(o.cloid, watchId) && (o.cloid as string).toLowerCase().endsWith(PLACED) && o.reduceOnly && !o.positionTpsl && o.trigger === null && !o.twap;
}

/** The fills of a watch (or of any watch): what it did, read back from Hyperliquid's own fills. */
export function watchFills<F extends Readonly<{ cloid?: string | null }>>(fills: readonly F[], watchId?: string): readonly F[] {
  return fills.filter((f) => isWatchCloid(f.cloid, watchId));
}

// ---------- What the watch sees ----------

/** An order resting on Hyperliquid, as the watch reads it. */
export type WatchOrder = Readonly<{
  oid: number;
  cloid: string | null;
  coin: string;
  isBuy: boolean;
  size: number;
  /** The limit; for a trigger, the furthest from its trigger it may fill — past it a fired stop does not fill. */
  limitPx: number;
  reduceOnly: boolean;
  /**
   * On the whole position (Hyperliquid's position TP/SL): with size 0 it closes whatever is held when it fires. Whatever
   * size it shows, the watch never moves it (`STOP_SMALLER`).
   */
  positionTpsl: boolean;
  trigger: Readonly<{ px: number; tpsl: "sl" | "tp"; isMarket: boolean }> | null;
  /** Its size when placed (Hyperliquid's `origSz`): above `size`, part of it has filled. Left out — none has. */
  originalSize?: number;
  /**
   * The take-profit and the stop that ride on it (a bracket's legs, Hyperliquid's normalTpsl `children`): Hyperliquid lists
   * each on its own too, reduce-only, and takes them off when it is cancelled (testnet, 01.11). They
   * wait for its fill and stand for what of it fills — not for what was held before: never a stop of the position
   * (`isWatchLeg`); one that is not reduce-only is in the list of what may open (`mayOpen`) as any order is.
   * The watch never cancels or moves one, and never cancels the rest of an entry part of which has filled while one may
   * ride on it (`legsAtStake`).
   */
  legs?: readonly WatchOrder[];
  /**
   * A TWAP of the person's that may still send on Hyperliquid (`watchTwapOrders`; read by `twap-state.ts` from its
   * history and its stream of running TWAPs) — running, waiting for its trigger, or held at its price bound, which
   * holds a TWAP and no longer ends it — its size what is left of it to send, its id Hyperliquid's when known. No order
   * on the book — its slices go at the market until it ends — so it has no limit and no trigger, and its `oid` is below
   * zero: no order of Hyperliquid's is taken for it. Not reduce-only, it is in the list of what may open (`mayOpen`) as
   * any order is; the watch never cancels or moves it (`twapCancel` is never signed), and it is no entry the watch may
   * cancel (`isWatchEntry`).
   */
  twap?: Readonly<{ id: number | null }>;
}>;

/**
 * A TWAP of the person's: its market, side, size and what of it was sent, its flag, and whether it may still send
 * (`running`) — one that waits for its trigger or is held at its price bound may. What was sent is the count of
 * Hyperliquid's stream of running TWAPs where it was read; its history alone says 0 until a TWAP ends (`twap-state.ts`).
 */
export type WatchTwap = Readonly<{ twapId: number | null; coin: string; isBuy: boolean; size: number; executed: number; reduceOnly: boolean; running: boolean }>;

/**
 * The person's TWAPs that run, as orders that rest (`twap`): each on its own side with what is left of it to send — a
 * TWAP is no order on the book, but its slices fill at the market until it ends, so while it runs it may open as any
 * order may. A TWAP that ended, or sent whole, is none. `price` — the market's mark, to count what one that adds would
 * open (`accountRisk`); unread, nothing. Ids below zero, one each.
 */
export function watchTwapOrders(twaps: readonly WatchTwap[], price: (coin: string) => number | null = () => null): readonly WatchOrder[] {
  const out: WatchOrder[] = [];
  for (const t of twaps) {
    const left = t.size - t.executed;
    if (!t.running || !(left > 1e-12)) continue;
    out.push({ oid: -(out.length + 1), cloid: null, coin: t.coin, isBuy: t.isBuy, size: left, limitPx: price(t.coin) ?? 0, reduceOnly: t.reduceOnly, positionTpsl: false, trigger: null, twap: { id: t.twapId } });
  }
  return out;
}

/** A position: its coins, signed (above zero long), and Hyperliquid's mark now — null when not read. */
export type WatchPosition = Readonly<{ coin: string; coins: number; mark: number | null }>;

export type WatchView = Readonly<{ positions: readonly WatchPosition[]; orders: readonly WatchOrder[] }>;

/** A market the signer knows: its asset index and its name. */
export type WatchMarket = Readonly<{ asset: number; coin: string }>;

/**
 * Whether an order stands against the position held on its market — a stop, a take-profit or a limit on the other side,
 * which closes or reduces it when it fills — whatever its reduce-only flag, sized or on the whole position.
 */
export function againstHeld(view: WatchView, o: WatchOrder): boolean {
  const held = heldOf(view, o.coin);
  return held !== 0 && o.isBuy === held < 0;
}

/**
 * Whether an order would open or add: not reduce-only and not against a held position — the only kind the watch cancels.
 * A TWAP of the person's is none: it may open, but it is theirs (`twap`).
 */
export function isWatchEntry(view: WatchView, o: WatchOrder): boolean {
  return !o.reduceOnly && !againstHeld(view, o) && !o.twap;
}

/** The orders that would open or add — on one market, or on all. */
export function watchEntries(view: WatchView, coin?: string): readonly WatchOrder[] {
  return view.orders.filter((o) => (coin === undefined || o.coin === coin) && isWatchEntry(view, o));
}

/**
 * Whether cancelling the rest of an entry could take a stop or a take-profit off what of it has filled: part of it has
 * filled, and a leg rides on it (shown under it) — or one of the person's own sized reduce-only triggers stands against
 * the position on its market, which may be its leg shown on its own. Hyperliquid may take an order's legs with it.
 */
export function legsAtStake(view: WatchView, o: WatchOrder): boolean {
  if (!partlyFilled(o)) return false;
  if ((o.legs ?? []).length > 0) return true;
  return view.orders.some((x) => x.coin === o.coin && x.oid !== o.oid && x.trigger !== null && x.reduceOnly && !x.positionTpsl && !isWatchCloid(x.cloid) && againstHeld(view, x));
}

/** The account once these orders are cancelled — and with an entry, the legs riding on it: Hyperliquid takes them with it. */
function afterCancel(view: WatchView, gone: readonly WatchOrder[]): WatchView {
  const oids = new Set(gone.map((o) => o.oid));
  const legs = new Set(gone.flatMap((o) => (o.legs ?? []).map((l) => l.oid)));
  return { ...view, orders: view.orders.filter((o) => !oids.has(o.oid) && !legs.has(o.oid)) };
}

/**
 * Whether cancelling these entries leaves the person an order that could open the other way (`mayOpen`, on the account
 * the cancel leaves — their legs go with them): with a position held, the other side of it (`MAY_OPEN`); with nothing
 * held, either side (`CANCEL_ALL`: the person's entries there go all at once or not at all).
 */
function cancelRule(view: WatchView, gone: readonly WatchOrder[]): "MAY_OPEN" | "CANCEL_ALL" | null {
  const after = afterCancel(view, gone);
  for (const coin of new Set(gone.map((o) => o.coin))) {
    const side = sideOf(view, coin);
    if (mayOpen(after, coin, side)) return side === null ? "CANCEL_ALL" : "MAY_OPEN";
  }
  return null;
}

/**
 * Why the watch may not cancel these orders together — the code the gate refuses it with (`watchCheck`: a leg, a stop or
 * an exit, an entry part of which has filled under its legs, an order of the person's left that could open the other way)
 * — or null when it may.
 */
export function watchCancelProblem(view: WatchView, orders: readonly WatchOrder[]): string | null {
  for (const o of orders) {
    if (isWatchLeg(view, o)) return "LEG";
    if (!isWatchEntry(view, o)) return o.trigger?.tpsl === "sl" ? "STOP_REMOVE" : "CLOSE_CANCEL";
    if (legsAtStake(view, o)) return "ENTRY_LEGS";
  }
  return orders.length === 0 ? null : cancelRule(view, orders);
}

/** Whether the watch may cancel this order on its own (`watchCancelProblem`). */
export function isWatchCancel(view: WatchView, o: WatchOrder): boolean {
  return watchCancelProblem(view, [o]) === null;
}

/**
 * The orders the watch may cancel together — on one market, or on all: on each market, every order that would open or add
 * with no leg at stake, all at once, when that leaves the person no order that could open the other way (`cancelRule`);
 * else none there. With a position held and such an order of theirs, none goes; with nothing held, all of them or none.
 * The one list a tool offers and marks cancellable — what `preview_cancel_entry` without an oid cancels.
 */
export function watchCancels(view: WatchView, coin?: string): readonly WatchOrder[] {
  const out: WatchOrder[] = [];
  for (const c of coin === undefined ? new Set(view.orders.map((o) => o.coin)) : [coin]) {
    const can = watchEntries(view, c).filter((o) => !isWatchLeg(view, o) && !legsAtStake(view, o));
    if (can.length > 0 && cancelRule(view, can) === null) out.push(...can);
  }
  return out;
}

/**
 * Whether the watch may cancel these stops of its own — with `gone`, the entries the same move cancels
 * (`CANCEL_OWN_STOP`): each one it placed (`isOwnStop`), not a leg, standing against the position held — never with
 * nothing held, nor on the position's own side, where it covers nothing the person holds — and each only while, in the
 * account the whole move leaves (`afterCancel`), the person has an order on its market that could open the other way.
 */
function ownStopsGo(view: WatchView, watchId: string, own: readonly WatchOrder[], gone: readonly WatchOrder[] = []): boolean {
  const after = afterCancel(view, [...gone, ...own]);
  return own.every((o) => isOwnStop(o, watchId) && !isWatchLeg(view, o) && againstHeld(view, o) && mayOpen(after, o.coin, sideOf(view, o.coin)));
}

/**
 * The stops the watch placed itself that it may cancel now (`CANCEL_OWN_STOP`) — on one market, or on all: on each market,
 * those against the position held, all at once, where the person has an order that could open the other way (`mayOpen`)
 * in the account their cancel leaves; elsewhere a stop of its own stays as any stop does. The one list `get_watch` marks
 * cancellable — what `preview_cancel_own_stop` without an oid cancels — by the gate's own reading (`ownStopsGo`).
 */
export function watchOwnStops(view: WatchView, watchId: string, coin?: string): readonly WatchOrder[] {
  const out: WatchOrder[] = [];
  for (const c of coin === undefined ? new Set(view.orders.map((o) => o.coin)) : [coin]) {
    const mine = view.orders.filter((o) => o.coin === c && isOwnStop(o, watchId) && !isWatchLeg(view, o) && againstHeld(view, o));
    if (mine.length > 0 && ownStopsGo(view, watchId, mine)) out.push(...mine);
  }
  return out;
}

/** Whether an order is a leg that rides on an entry — named in its `legs` — by its id, or as `match` names it. */
export function isWatchLeg(view: WatchView, o: Pick<WatchOrder, "oid"> | ((leg: WatchOrder) => boolean)): boolean {
  const match = typeof o === "function" ? o : (leg: WatchOrder) => leg.oid === o.oid;
  return view.orders.some((p) => (p.legs ?? []).some(match));
}

/** Whether an order is a stop of a held position: a stop-loss trigger against it, reduce-only or not, sized or whole. */
export function isWatchStop(view: WatchView, o: WatchOrder): boolean {
  return o.trigger !== null && o.trigger.tpsl === "sl" && againstHeld(view, o) && !isWatchLeg(view, o);
}

/** Whether a stop fills when it fires: its limit at its trigger or past it (a long's at or under it). */
const fillsWhenFired = (o: WatchOrder) => o.trigger !== null && (o.isBuy ? o.limitPx >= o.trigger.px : o.limitPx <= o.trigger.px);

/** Whether a stop's trigger sits at least `stopGapMinBps` from the mark, on the side it should: under it for a long. */
function gapHolds(long: boolean, px: number, mark: number): boolean {
  const gap = REDUCE_ONLY.stopGapMinBps / 10_000;
  return long ? px <= mark * (1 - gap) * (1 + 1e-9) : px >= mark * (1 + gap) * (1 - 1e-9);
}

/**
 * The limit the watch puts on a stop it sends: Hyperliquid's own reach for a triggered market order past its trigger
 * (`stopReachMaxBps`) — and, for a stop it moves, never nearer than the limit it had (`old`), so the stop it leaves
 * fills on every path the one it replaces did. A number: the caller writes it as a price.
 */
export function watchStopLimit(input: Readonly<{ trigger: number; isBuy: boolean; old?: number | null }>): number {
  const reach = REDUCE_ONLY.stopReachMaxBps / 10_000;
  const own = input.isBuy ? input.trigger * (1 + reach) : input.trigger * (1 - reach);
  if (typeof input.old !== "number" || !(input.old > 0)) return own;
  return input.isBuy ? Math.max(input.old, own) : Math.min(input.old, own);
}

/** A price a wire writes in five significant figures: a bound of the reach is held to within this. */
const ROUNDING = 1e-3;

/** Whether a stop's limit is one the watch sends: within its reach past the trigger, never nearer than `old`'s. */
function reachHolds(isBuy: boolean, trigger: number, limit: number, old: number | null): boolean {
  const min = REDUCE_ONLY.stopReachMinBps / 10_000;
  const max = REDUCE_ONLY.stopReachMaxBps / 10_000;
  if (isBuy) {
    const near = trigger * (1 + min) * (1 - ROUNDING);
    const far = trigger * (1 + max) * (1 + ROUNDING);
    return old === null ? limit >= near && limit <= far : limit >= Math.max(old, near) && limit <= Math.max(old, far);
  }
  const near = trigger * (1 - min) * (1 + ROUNDING);
  const far = trigger * (1 - max) * (1 - ROUNDING);
  return old === null ? limit <= near && limit >= far : limit <= Math.min(old, near) && limit >= Math.min(old, far);
}

/**
 * The account's risk as the watch counts it, in dollars — the sum the property test holds to never rising after a move:
 * - a position's part a stop covers: the stop's distance from the mark (nothing when it would fire now), at most the mark —
 *   stops nearest first, each covering its own size, one on the whole position all of it. A stop is any stop-loss
 *   trigger against the position, reduce-only or not — but only one whose limit lets it fill when it fires (a stop that
 *   cannot fill covers nothing), and never a bracket's leg, which waits for its entry (`isWatchLeg`);
 * - its part no stop covers: its whole notional at the mark;
 * - the person's orders against it that are not reduce-only, past what is held: they would open the other way — what is
 *   left of a TWAP that runs among them;
 * - every order that would open or add (`isWatchEntry`), and every TWAP that would: its notional at its own price — a
 *   TWAP's, the mark it was read with.
 * A position whose mark was not read counts as nothing: the watch places no stop and closes nothing there (`MARK_UNREAD`).
 */
export function accountRisk(view: WatchView, covers: (coin: string) => boolean = () => true): number {
  let risk = 0;
  for (const p of view.positions) {
    const held = Math.abs(p.coins);
    if (!(held > 0) || !covers(p.coin) || p.mark === null || !(p.mark > 0)) continue;
    const long = p.coins > 0;
    const against = view.orders.filter((o) => o.coin === p.coin && o.isBuy === !long);
    const stops = against.filter((o) => o.trigger?.tpsl === "sl" && fillsWhenFired(o) && !isWatchLeg(view, o)).sort((a, b) => (long ? b.trigger!.px - a.trigger!.px : a.trigger!.px - b.trigger!.px));
    let left = held;
    for (const s of stops) {
      if (left <= 1e-12) break;
      const take = Math.min(left, wholeOf(s) ? held : s.size);
      const away = long ? p.mark - s.trigger!.px : s.trigger!.px - p.mark;
      risk += Math.min(p.mark, Math.max(0, away)) * take;
      left -= take;
    }
    risk += Math.max(0, left) * p.mark;
    const opening = against.filter((o) => !o.reduceOnly && !wholeOf(o)).reduce((sum, o) => sum + o.size, 0);
    risk += Math.max(0, opening - held) * p.mark;
  }
  for (const o of view.orders) if (covers(o.coin) && !o.reduceOnly && !againstHeld(view, o)) risk += Math.abs(o.size) * (o.trigger?.px ?? o.limitPx);
  return risk;
}

// ---------- Every action, decided ----------

/** The moves a watch makes: four — and its own stops cancelled while the person's order could open the other way. */
export const WATCH_MOVES = ["CANCEL_ENTRY", "PLACE_STOP", "TIGHTEN_STOP", "CLOSE", "CANCEL_OWN_STOP"] as const;
export type WatchMove = (typeof WATCH_MOVES)[number];

export type WatchDecision = Readonly<{ allow: boolean; code: string; words: string }>;
const yes = (code: string, words: string): WatchDecision => ({ allow: true, code, words });
const never = (code: string, words: string): WatchDecision => ({ allow: false, code, words });

const MONEY = "The watch never moves money: no transfer, no send, no vault, no sub-account.";
const ACCOUNT = "The watch never changes the account: no approvals, no new accounts, no settings.";

/**
 * Every action type of the engine — what the trading key may sign (`signing.ts`, `AGENT_ACTION_FIELDS`), what a bot
 * never signs (`allow.ts`, `NEVER`), what only the person's wallet signs (`USER_SIGNED`, `withdraw.ts`, `dex-money.ts`) —
 * and whether a watch may send it. An allowed kind is still checked order by order (`watchCheck`).
 */
export const WATCH_TYPES: Readonly<Record<string, WatchDecision>> = {
  order: yes("ORDER", "Only a reduce-only stop on a held position, or a reduce-only close now."),
  cancel: yes("CANCEL", "Only an order that would open or add, or a stop the watch placed itself: nothing of the person’s against a position."),
  cancelByCloid: yes("CANCEL", "Only an order that would open or add, or a stop the watch placed itself: nothing of the person’s against a position."),
  modify: yes("MODIFY", "Only a stop moved closer to the price — never away, never smaller, its limit never nearer."),
  batchModify: never("BATCH", "The watch moves one stop at a time, so each move is checked on its own."),
  updateLeverage: never("LEVERAGE", "The watch never changes leverage: raising it adds risk, and lowering it is the person’s call."),
  updateIsolatedMargin: never("MARGIN", "The watch never moves margin: taking it out brings liquidation closer, putting it in moves money."),
  trailingStop: never("TRAILING", "The watch places no trailing stop: it lives on Hyperliquid and moves by itself, past RXN’s check."),
  twapOrder: never("TWAP", "The watch sends no TWAP: a TWAP can open, and runs on Hyperliquid past RXN’s check."),
  twapCancel: never("TWAP", "The watch touches no TWAP: it is the person’s."),
  usdSend: never("TRANSFER", MONEY),
  spotSend: never("TRANSFER", MONEY),
  sendAsset: never("TRANSFER", MONEY),
  agentSendAsset: never("TRANSFER", MONEY),
  usdClassTransfer: never("TRANSFER", MONEY),
  vaultTransfer: never("TRANSFER", MONEY),
  subAccountTransfer: never("TRANSFER", MONEY),
  subAccountSpotTransfer: never("TRANSFER", MONEY),
  sendToEvmWithData: never("TRANSFER", MONEY),
  cDeposit: never("TRANSFER", MONEY),
  cDeposit2: never("TRANSFER", MONEY),
  tokenDelegate: never("TRANSFER", MONEY),
  withdraw: never("WITHDRAW", "The watch never withdraws: only the person’s wallet takes money out."),
  withdraw3: never("WITHDRAW", "The watch never withdraws: only the person’s wallet takes money out."),
  cWithdraw: never("WITHDRAW", "The watch never withdraws: only the person’s wallet takes money out."),
  createSubAccount: never("ACCOUNT", ACCOUNT),
  createVault: never("ACCOUNT", ACCOUNT),
  approveAgent: never("ACCOUNT", ACCOUNT),
  approveBuilderFee: never("ACCOUNT", ACCOUNT),
  agentSetAbstraction: never("ACCOUNT", ACCOUNT),
  userSetAbstraction: never("ACCOUNT", ACCOUNT),
  setReferrer: never("ACCOUNT", ACCOUNT),
  scheduleCancel: never("SCHEDULE", "The watch sets no timed cancel-all: it would cancel the stops too."),
  reserveRequestWeight: never("ACCOUNT", ACCOUNT),
  noop: never("NOOP", "The watch sends nothing that does nothing: a no-op would only burn a nonce."),
};

const pct = (bps: number) => `${bps / 100} %`;

/** Why a move is refused, by what it would do — each with its sentence. */
export const WATCH_REFUSALS: Readonly<Record<string, string>> = {
  OFF: "The night watch is switched off on this signer.",
  UNKNOWN: "The watch signs no action it does not know.",
  OPEN: "The watch never opens a position.",
  ADD: "The watch never adds to a position.",
  NOT_REDUCE_ONLY: "Every order the watch sends is reduce-only: one that is not could open the other way.",
  NO_POSITION: "Nothing is held on this market: there is nothing to stop or close.",
  STOP_REMOVE: "The watch never cancels the person’s stop, reduce-only or not, sized or whole — its own only on a position while their order could open.",
  CLOSE_CANCEL: "The watch never cancels an order that closes or reduces a position, nor one the person set reduce-only.",
  STOP_LOOSER: "The watch moves a stop only closer to the price, never away.",
  STOP_SMALLER: "A stop the watch moves never covers less: one on the whole position stays, and a closer stop goes beside it.",
  STOP_KIND: "A stop stays a stop at the market: never a take-profit, never a limit.",
  STOP_LIMIT: "The watch’s stop goes at the market when it fires, so it is not left standing past its price.",
  STOP_REACH: `A stop’s limit sits ${REDUCE_ONLY.stopReachMinBps / 100} to ${pct(REDUCE_ONLY.stopReachMaxBps)} past its trigger and never nearer than before, so the stop fills when it fires.`,
  STOP_FIRES: `A stop sits at least ${pct(REDUCE_ONLY.stopGapMinBps)} from the mark: nearer or past it, it fires at once — a close past the close’s band.`,
  MODIFY_ENTRY: "The watch never changes an order that would open: it may only cancel it.",
  MODIFY_OTHER: "The watch moves stops at the market only: a take-profit, a stop-limit or a close stays as the person set it.",
  TAKE_PROFIT: "The watch places no take-profit: where to take a gain is the person’s call.",
  CLOSE_RESTS: "A close goes now (IOC): one left resting is a take-profit, unless Hyperliquid just refused it at the market for its oracle.",
  CLOSE_REST_BAND: `A close left on the book sits within ${REDUCE_ONLY.closeRestBandBps / 100} % of the mark: further off it is a take-profit, the person’s call.`,
  CLOSE_BAND: `A close is priced within ${pct(REDUCE_ONLY.closeBandBps)} of the mark: further is a giveaway in a thin book.`,
  CLOSE_SIZE: "A close is never larger than what is held: the rest could open the other way.",
  MAY_OPEN: "No entry is cancelled while an order of the person’s that is not reduce-only could open the other way: exits still go.",
  CANCEL_ALL: "With nothing held, the watch cancels the person’s orders here that are not reduce-only all at once or none: one left could open.",
  MOVED_TAG: "A stop the watch moves but did not place carries the mark of a moved one: it stays the person’s, never cancelled as the watch’s.",
  ENTRY_LEGS: "Part of this entry has filled and a stop or take-profit may ride on it: cancelling the rest could take them off what filled.",
  LEG: "A stop or take-profit that rides on an entry stays as the person set it: the watch neither cancels nor moves it.",
  MARK_UNREAD: "The mark was not read: the watch places no stop and closes nothing it cannot price.",
  TWAPS_UNREAD: "Not every TWAP of the person’s was read: the watch keeps its own stops — closing, stopping and cancelling an entry still go.",
  TWAPS_BLIND: "Neither the TWAP history nor its stream was read: the watch cancels no entry blind — closing and stopping still go.",
  UNKNOWN_ORDER: "Hyperliquid has not shown this order: the watch touches nothing blind.",
  NO_TAG: "Every order the watch sends carries its own tag, so each of its fills is seen.",
  BUILDER: `An order names RXN’s builder or none, at ${REDUCE_ONLY.builderTenthsMax / 10} bps at most.`,
  GROUPING: "The watch’s orders go on their own: grouped on the whole position or with an entry, one could replace the person’s.",
  MARKET: "This market is not in the watch’s mandate.",
  UNKNOWN_MARKET: "The signer does not know this market.",
  SHAPE: "The action is not in the shape the key signs.",
};

export type WatchGate = Readonly<{
  /** The signer's switch: off — nothing signs under a watch. */
  enabled: boolean;
  mandate: ReduceOnlyMandate;
  now: number;
  /** The watches the person revoked (`revokedKey(account, watchId)`), read right before this signature. */
  revoked?: Revoked;
  venue?: WatchVenue;
  markets: readonly WatchMarket[];
  /** The account as Hyperliquid showed it right before this signature. */
  view: WatchView;
  /** RXN's builder: the only one an order may name. */
  builder: string | null;
  /**
   * Whether the person's TWAPs were read at all — neither their history nor their stream (`twapsRead`, `history: false`
   * and `sent: "unread"`): a TWAP that runs could open the other way once an entry goes, so no entry is cancelled
   * (`TWAPS_BLIND`). Every way out still goes. Left out — they were read.
   */
  twapsBlind?: boolean;
  /**
   * Whether every TWAP of the person's that may still send is in `view` (`twap-state.ts`, `twapsRead`); left out — it is.
   * Not complete, every way out still goes on what was read; only its own stops the watch keeps (`TWAPS_UNREAD`): taking
   * one off is the one move that leaves the position less covered.
   */
  twapsComplete?: boolean;
  /**
   * The markets whose close at the market Hyperliquid refused just now for its oracle («Price too far from oracle»,
   * `book-close.ts`) — told by the signer's own caller, which saw that answer to the watch's own close. There,
   * and only there, a close may rest on the book: reduce-only, no larger than held, within `closeRestBandBps` of the mark.
   */
  closeRefused?: readonly string[];
}>;

export type WatchCheck = Readonly<{ ok: true; moves: readonly WatchMove[] }> | (Readonly<{ ok: false }> & ReduceOnlyProblem);

const refuse = (code: string, words = WATCH_REFUSALS[code] ?? code): WatchCheck => ({ ok: false, code, words });

type Trigger = Readonly<{ isMarket: boolean; triggerPx: string; tpsl: string }>;
type Wire = Readonly<{ a: number; b: boolean; p: string; s: string; r: boolean; t: Readonly<{ limit?: Readonly<{ tif: string }>; trigger?: Trigger }>; c?: string }>;
type Action = Readonly<{ type?: unknown }> & Readonly<Record<string, unknown>>;

const DECIMAL = /^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$/;
const WIRE_KEYS = ["a", "b", "p", "s", "r", "t"];
const isRecord = (x: unknown): x is Readonly<Record<string, unknown>> => !!x && typeof x === "object" && !Array.isArray(x);
const keysAre = (x: Readonly<Record<string, unknown>>, keys: readonly string[]) => Object.keys(x).length === keys.length && keys.every((k, i) => Object.keys(x)[i] === k);

/**
 * Whether an order is in the shape the key signs and Hyperliquid reads, field by field: `a` an asset index, `b` and `r`
 * true or false — nothing a comparison could read as the other side — `p` and `s` plain decimals, `t` exactly a limit
 * or a trigger, `c` a cloid when there is one. The gate reads no other order.
 */
function isWire(o: unknown): o is Wire {
  if (!isRecord(o)) return false;
  if (!keysAre(o, "c" in o ? [...WIRE_KEYS, "c"] : WIRE_KEYS)) return false;
  if (!Number.isSafeInteger(o.a) || (o.a as number) < 0 || typeof o.b !== "boolean" || typeof o.r !== "boolean") return false;
  if (typeof o.p !== "string" || !DECIMAL.test(o.p) || typeof o.s !== "string" || !DECIMAL.test(o.s)) return false;
  if ("c" in o && (typeof o.c !== "string" || !CLOID.test(o.c))) return false;
  const t = o.t;
  if (!isRecord(t)) return false;
  if (keysAre(t, ["limit"])) return isRecord(t.limit) && keysAre(t.limit, ["tif"]) && (t.limit.tif === "Gtc" || t.limit.tif === "Ioc" || t.limit.tif === "Alo");
  if (!keysAre(t, ["trigger"]) || !isRecord(t.trigger)) return false;
  const g = t.trigger;
  return keysAre(g, ["isMarket", "triggerPx", "tpsl"]) && typeof g.isMarket === "boolean" && typeof g.triggerPx === "string" && DECIMAL.test(g.triggerPx) && (g.tpsl === "sl" || g.tpsl === "tp");
}

/** What the watch would do with this action, move by move — or why it does not go. */
export function watchCheck(action: unknown, gate: WatchGate): WatchCheck {
  if (!gate.enabled) return refuse("OFF");
  const live = reduceOnlyLive(gate.mandate, gate.now, gate.revoked, gate.venue);
  if (live) return { ok: false, ...live };
  const a = (action && typeof action === "object" ? action : {}) as Action;
  const type = typeof a.type === "string" ? a.type : "";
  const kind = Object.hasOwn(WATCH_TYPES, type) ? WATCH_TYPES[type]! : null;
  if (!kind) return refuse("UNKNOWN", `The watch signs no action it does not know («${type || String(a.type)}»).`);
  if (!kind.allow) return refuse(kind.code, kind.words);
  const watchId = watchIdOf(gate.mandate);
  switch (type) {
    case "cancel":
    case "cancelByCloid": {
      const cancels = a.cancels;
      if (!Array.isArray(cancels) || cancels.length === 0) return refuse("SHAPE");
      const moves: WatchMove[] = [];
      const gone: WatchOrder[] = [];
      const own: WatchOrder[] = [];
      for (const c of cancels as readonly unknown[]) {
        if (!isRecord(c)) return refuse("SHAPE");
        const asset = type === "cancel" ? c.a : c.asset;
        if (!Number.isSafeInteger(asset) || (type === "cancel" ? !Number.isSafeInteger(c.o) : typeof c.cloid !== "string")) return refuse("SHAPE");
        const named = (o: WatchOrder) => (type === "cancel" ? o.oid === c.o : o.cloid?.toLowerCase() === (c.cloid as string).toLowerCase());
        const order = gate.view.orders.find(named);
        if (!order) return refuse(isWatchLeg(gate.view, named) ? "LEG" : "UNKNOWN_ORDER");
        const market = marketCheck(gate, asset, order.coin);
        if (market) return market;
        if (isWatchLeg(gate.view, order)) return refuse("LEG");
        /* A TWAP of the person's is theirs: the watch never cancels it, by whatever id it stands under here. */
        if (order.twap) return refuse("TWAP", WATCH_TYPES.twapCancel!.words);
        /* Its own close left on the book: off only where Hyperliquid just refused this close at the market for its
           oracle — the same close goes back in its place, one on the position. Anywhere else it is a close, and stays. */
        if (isOwnBookClose(order, watchId) && (gate.closeRefused ?? []).includes(order.coin)) {
          moves.push("CLOSE");
          continue;
        }
        /* A stop the watch placed itself: cancelled only against the position held, and only while the person has an order
           that could open the other way in the account the whole move leaves (below) — it could fire first and leave that
           order to open; elsewhere it stays as every stop does. */
        if (isOwnStop(order, watchId)) {
          if (!againstHeld(gate.view, order)) return refuse("STOP_REMOVE");
          own.push(order);
          moves.push("CANCEL_OWN_STOP");
          continue;
        }
        /* An order against the position closes or reduces it, whatever its flag: never cancelled. A reduce-only one left on
           a market without a position, or on its own side, is the person's: it stays too. */
        if (!isWatchEntry(gate.view, order)) return refuse(order.trigger?.tpsl === "sl" ? "STOP_REMOVE" : "CLOSE_CANCEL");
        /* The rest of an entry part of which has filled: its legs may go with it, off what filled. */
        if (legsAtStake(gate.view, order)) return refuse("ENTRY_LEGS");
        gone.push(order);
        moves.push("CANCEL_ENTRY");
      }
      /* No cancel that leaves the person an order that could open the other way (`cancelRule`) — and no stop of its own
         cancelled where the account the whole move leaves has none (`ownStopsGo`). */
      if (gone.length > 0 && gate.twapsBlind === true) return refuse("TWAPS_BLIND");
      const rule = gone.length === 0 ? null : cancelRule(gate.view, gone);
      if (rule) return refuse(rule);
      if (own.length > 0 && !ownStopsGo(gate.view, watchId, own, gone)) return refuse("STOP_REMOVE");
      if (own.length > 0 && gate.twapsComplete === false) return refuse("TWAPS_UNREAD");
      return { ok: true, moves };
    }
    case "modify": {
      const target = a.oid;
      const named = (o: WatchOrder) => (typeof target === "number" ? o.oid === target : typeof target === "string" && o.cloid?.toLowerCase() === target.toLowerCase());
      const old = gate.view.orders.find(named);
      if (!old) return refuse(isWatchLeg(gate.view, named) ? "LEG" : "UNKNOWN_ORDER");
      if (isWatchLeg(gate.view, old)) return refuse("LEG");
      if (old.twap) return refuse("TWAP", WATCH_TYPES.twapCancel!.words);
      const order = a.order;
      if (!isWire(order)) return refuse("SHAPE");
      const market = marketCheck(gate, order.a, old.coin);
      if (market) return market;
      const held = heldOf(gate.view, old.coin);
      if (!againstHeld(gate.view, old)) return refuse(!old.reduceOnly ? "MODIFY_ENTRY" : held === 0 ? "NO_POSITION" : "MODIFY_OTHER");
      if (!old.trigger || old.trigger.tpsl !== "sl" || !old.trigger.isMarket) return refuse("MODIFY_OTHER");
      if (!isWatchCloid(order.c, watchId)) return refuse("NO_TAG");
      /* A stop it did not place stays the person's when moved: marked so, it is never cancelled as the watch's own. */
      if (!isOwnStop(old, watchId) && !isWatchMovedCloid(order.c, watchId)) return refuse("MOVED_TAG");
      if (order.r !== true) return refuse("NOT_REDUCE_ONLY");
      const trigger = order.t.trigger;
      if (!trigger || trigger.tpsl !== "sl" || order.b !== old.isBuy) return refuse("STOP_KIND");
      if (trigger.isMarket !== true) return refuse("STOP_LIMIT");
      const px = Number(trigger.triggerPx);
      const size = Number(order.s);
      const limit = Number(order.p);
      if (!(px > 0) || !(size > 0) || !(limit > 0)) return refuse("SHAPE");
      const long = held > 0;
      /* A stop on the whole position closes whatever is held: a sized one in its place covers less the moment more is held.
         Hyperliquid's position TP/SL is on the whole position whatever size it shows: never moved. */
      if (old.positionTpsl || size + 1e-12 < old.size) return refuse("STOP_SMALLER");
      /* The account as the move leaves it: the stop in its place, reduce-only. An order of the person's left that could open
         the other way — none of the watch's moves goes. */
      /* A stop moved closer is a way out: it goes whatever the person's own orders could open past it (`mayOpen` names
         them in the watch's reading; they are the person's, never the watch's). */
      const mark = markOf(gate.view, old.coin);
      if (mark === null || !(mark > 0)) return refuse("MARK_UNREAD");
      if (!gapHolds(long, px, mark)) return refuse("STOP_FIRES");
      if (long ? px < old.trigger.px - 1e-12 : px > old.trigger.px + 1e-12) return refuse("STOP_LOOSER");
      if (!reachHolds(old.isBuy, px, limit, old.limitPx)) return refuse("STOP_REACH");
      return { ok: true, moves: ["TIGHTEN_STOP"] };
    }
    case "order": {
      const orders = a.orders;
      if (!Array.isArray(orders) || orders.length === 0) return refuse("SHAPE");
      /* Grouped on the whole position or with an entry, an order of the watch's could take the place of one the person set. */
      if (a.grouping !== "na") return refuse("GROUPING");
      if (a.builder !== undefined) {
        const builder = a.builder;
        if (!gate.builder || !isRecord(builder) || !keysAre(builder, ["b", "f"]) || typeof builder.b !== "string" || builder.b.toLowerCase() !== gate.builder.toLowerCase()) return refuse("BUILDER");
        if (!Number.isSafeInteger(builder.f) || (builder.f as number) < 0 || (builder.f as number) > REDUCE_ONLY.builderTenthsMax) return refuse("BUILDER");
      }
      /* Each order is checked on the account as the ones before it in this action leave it — a close as filled whole. */
      let view = gate.view;
      const moves: WatchMove[] = [];
      for (const o of orders as readonly unknown[]) {
        if (!isWire(o)) return refuse("SHAPE");
        const known = gate.markets.find((m) => m.asset === o.a);
        if (!known) return refuse("UNKNOWN_MARKET");
        const market = marketCheck(gate, o.a, known.coin);
        if (market) return market;
        const held = heldOf(view, known.coin);
        if (o.r !== true) return refuse(held === 0 ? "OPEN" : o.b === held > 0 ? "ADD" : "NOT_REDUCE_ONLY");
        if (held === 0) return refuse("NO_POSITION");
        if (o.b === held > 0) return refuse("ADD");
        if (!isWatchCloid(o.c, watchId)) return refuse("NO_TAG");
        const size = Number(o.s);
        const price = Number(o.p);
        if (!(size > 0) || !(price > 0)) return refuse("SHAPE");
        const long = held > 0;
        /* A stop and a close are ways out: they go whatever the person's own orders on the other side could open past the
           position — those are the person's, the watch's reading names them (`mayOpen`), and only its cancels wait on them. */
        const mark = markOf(view, known.coin);
        const trigger = o.t.trigger;
        if (trigger) {
          if (trigger.tpsl !== "sl") return refuse("TAKE_PROFIT");
          if (trigger.isMarket !== true) return refuse("STOP_LIMIT");
          const px = Number(trigger.triggerPx);
          if (!(px > 0)) return refuse("SHAPE");
          if (mark === null || !(mark > 0)) return refuse("MARK_UNREAD");
          if (!gapHolds(long, px, mark)) return refuse("STOP_FIRES");
          if (!reachHolds(o.b, px, price, null)) return refuse("STOP_REACH");
          moves.push("PLACE_STOP");
        } else {
          /* A close that rests is a take-profit — but for the one way out left when Hyperliquid refuses this market's close at
             the market for its oracle: the same close on the book, near the mark. */
          const rests = o.t.limit?.tif !== "Ioc";
          if (rests && !(gate.closeRefused ?? []).includes(known.coin)) return refuse("CLOSE_RESTS");
          if (mark === null || !(mark > 0)) return refuse("MARK_UNREAD");
          if (Math.abs(price - mark) / mark > REDUCE_ONLY.closeBandBps / 10_000 + 1e-12) return refuse("CLOSE_BAND");
          if (rests && Math.abs(price - mark) / mark > REDUCE_ONLY.closeRestBandBps / 10_000 + 1e-12) return refuse("CLOSE_REST_BAND");
          if (size > Math.abs(held) * (1 + 1e-9)) return refuse("CLOSE_SIZE");
          moves.push("CLOSE");
        }
        view = afterOrder(view, known.coin, o, view.orders.reduce((max, x) => Math.max(max, x.oid), 0) + 1);
      }
      return { ok: true, moves };
    }
  }
  return refuse("UNKNOWN");
}

/** Why the watch will not sign this action — a code and its sentence — or null when it is one of its moves. */
export function watchActionProblem(action: unknown, gate: WatchGate): ReduceOnlyProblem | null {
  const check = watchCheck(action, gate);
  return check.ok ? null : { code: check.code, words: check.words };
}

function marketCheck(gate: WatchGate, asset: unknown, coin: string): WatchCheck | null {
  const known = gate.markets.find((m) => m.asset === asset);
  if (!known || known.coin !== coin) return refuse("UNKNOWN_MARKET");
  if (!gate.mandate.markets.includes(coin)) return refuse("MARKET", `${coin} is not in the watch’s mandate.`);
  return null;
}

/**
 * The account after one order the gate let go, as the next order of the same action is checked on it: a stop rests; a
 * close is counted as filled whole — the most it can take from the position, never more than is held (`CLOSE_SIZE`).
 */
function afterOrder(view: WatchView, coin: string, o: Wire, oid: number): WatchView {
  const g = o.t.trigger;
  if (g) {
    const stop: WatchOrder = { oid, cloid: o.c ?? null, coin, isBuy: o.b, size: Number(o.s), limitPx: Number(o.p), reduceOnly: true, positionTpsl: false, trigger: { px: Number(g.triggerPx), tpsl: "sl", isMarket: true } };
    return { ...view, orders: [...view.orders, stop] };
  }
  const held = heldOf(view, coin);
  const take = Math.min(Math.abs(held), Number(o.s));
  return { ...view, positions: view.positions.map((p) => (p.coin === coin ? { ...p, coins: held > 0 ? held - take : held + take } : p)) };
}

// ---------- The journal ----------

/** One line of the watch's journal: what it planned, and what became of it — signed, or refused and why. */
export type WatchJournalLine = Readonly<{
  at: number;
  watchId: string;
  coin: string | null;
  plan: string;
  fact: "signed" | "refused" | "filled" | "missed";
  moves: readonly WatchMove[];
  code: string | null;
  words: string | null;
  cloid: string | null;
}>;

/** The journal line of an action the watch asked its signer for. */
export function watchJournalLine(input: Readonly<{ at: number; mandate: ReduceOnlyMandate; coin: string | null; plan: string; check: WatchCheck; cloid?: string | null }>): WatchJournalLine {
  const { check } = input;
  return {
    at: input.at,
    watchId: watchIdOf(input.mandate),
    coin: input.coin,
    plan: input.plan,
    fact: check.ok ? "signed" : "refused",
    moves: check.ok ? check.moves : [],
    code: check.ok ? null : check.code,
    words: check.ok ? null : check.words,
    cloid: input.cloid ?? null,
  };
}
