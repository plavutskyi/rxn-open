/**
 * What Hyperliquid's own rules say of a market and of an order on it, before anything is sent: one verdict
 * from the market's margin rule (`margin-rule.ts`), whether it is a hyperp (`hyperp.ts`) and the account's standing on
 * its dex (`dex-permit.ts`).
 *
 * The verdict stops only what Hyperliquid itself would refuse, and says why in one sentence: an order that opens on a
 * dex where the account is off the list or set to reduce-only, and an order that opens on cross margin where the market
 * takes isolated only. Nothing else changes: an order these rules do not name goes as it went before.
 *
 * **A way out is never refused.** An order on the side against the position held is never stopped here, whatever the
 * dex and the margin — one that only closes or reduces, and one that would turn the position over too: where the part past
 * the position may not open (the dex takes nothing that opens from this account, or the market takes no cross margin),
 * the order goes carrying reduce-only (`send: "reduceOnly"`, `venueWire`) — Hyperliquid cuts it at zero — and `rest`
 * says why what is past the position does not open. With the position not read, an order is never refused for these
 * rules either: it goes carrying reduce-only, so that it closes what is held and opens nothing; held nothing, Hyperliquid
 * refuses it. Only an order on the position's own side, or with nothing held, is refused — it can only open.
 * Where an order stands on the position is `orderReach` (`orderOpens`: whether it adds or would turn it over).
 *
 * Pure: no fetch, no clock. Relative imports only: `node --test` imports this module directly.
 */

import { dexPermit, permitRefusal, type DexPermit, type PermitRefusal, type StarStates } from "./dex-permit.ts";
import { crossRefusal, type MarginRefusal, type MarginRule } from "./margin-rule.ts";

/** What stands beside a market's name: at most one of the first two, and at most one of the last two. */
export type VenueMark = "hyperp" | "isolated" | "reduceOnly" | "notPermitted";

export type VenueRefusal = PermitRefusal | MarginRefusal;

/**
 * Where an order stands on the position held (`orderReach`): «reduceOnly» — it carries the flag, it cannot open;
 * «adds» — on the position's own side, or nothing is held: all of it opens; «reduces» — against the position and no
 * larger than it; «flips» — against the position and larger: it closes all of it, and the rest would open the other way;
 * «unread» — the position was not read.
 */
export type OrderReach = "reduceOnly" | "adds" | "reduces" | "flips" | "unread";

/**
 * The order asked of these rules: its margin, its reduce-only flag, and where it stands on the position held — `reach`
 * (`orderReach`); without it, `opening` says only whether it would open or add (true — read as «adds»).
 */
export type VenueOrder = Readonly<{ margin: "cross" | "isolated"; reduceOnly: boolean; opening: boolean; reach?: OrderReach }>;

/**
 * How the order asked goes: «asIs» — as it is; «reduceOnly» — carrying reduce-only, whatever its own flag (it closes or
 * reduces on a dex that takes nothing that opens from this account); «refuse» — not at all (`refusal` says why).
 */
export type VenueSend = "asIs" | "reduceOnly" | "refuse";

export type VenueVerdict = Readonly<{
  coin: string;
  rule: MarginRule;
  hyperp: boolean;
  permit: DexPermit;
  /** Whether cross margin may be chosen on this market at all. */
  cross: boolean;
  marks: readonly VenueMark[];
  /** The rule that stops the order asked, with its sentence; null — none of these rules stops it, or no order was asked. */
  refusal: VenueRefusal | null;
  /**
   * How the order asked goes; null — no order was asked. Never «refuse» for an order against the position held, nor for
   * one whose position was not read.
   */
  send: VenueSend | null;
  /**
   * Why what is past the position does not open — the order goes carrying reduce-only and Hyperliquid cuts it at zero:
   * the rule that would refuse that rest, with its sentence. Null — nothing of the order is cut by these rules.
   */
  rest: VenueRefusal | null;
  /** Where the order asked stands on the position held; null — no order was asked. */
  reach: OrderReach | null;
}>;

/** What the person is told of an order the rules changed or stopped (`venue-order.ts`): its market, how it went, and why. */
export type VenueNote = Readonly<{
  coin: string;
  dex: string;
  send: "reduceOnly" | "refuse";
  reach: OrderReach;
  /** The rule that refuses the order, or what is past the position; null — a close sent reduce-only on a dex closed to the account. */
  refusal: VenueRefusal | null;
  permit: DexPermit["state"];
  /**
   * Set on a refusal only where the rest of the action went without this order (`venue-order.ts`): its place in the
   * action as it was asked (0 — the first). Unset — the refusal stopped the action whole, or the order went.
   */
  leg?: number;
}>;

/** The dex of a market: «xyz» of «xyz:TSLA»; «» for Hyperliquid's own perps. */
const dexOf = (coin: string): string => (coin.includes(":") ? coin.slice(0, coin.indexOf(":")) : "");

export function venueVerdict(input: Readonly<{ coin: string; rule: MarginRule; hyperp: boolean; states: StarStates | null; permissioned?: ReadonlySet<string> | null; order?: VenueOrder | null }>): VenueVerdict {
  const permit = dexPermit({ dex: dexOf(input.coin), states: input.states, permissioned: input.permissioned });
  const marks: VenueMark[] = [];
  if (input.hyperp) marks.push("hyperp");
  else if (input.rule !== "normal") marks.push("isolated");
  if (permit.state === "reduceOnly") marks.push("reduceOnly");
  else if (permit.state === "removed" || permit.state === "notApproved") marks.push("notPermitted");
  const base = { coin: input.coin, rule: input.rule, hyperp: input.hyperp, permit, cross: input.rule === "normal", marks };
  const order = input.order ?? null;
  if (!order) return { ...base, refusal: null, send: null, rest: null, reach: null };
  /* An order that carries reduce-only cannot open: it is a way out, whatever the caller said of it. */
  const reach: OrderReach = order.reduceOnly ? "reduceOnly" : (order.reach ?? (order.opening ? "adds" : "reduces"));
  if (reach === "reduceOnly") return { ...base, refusal: null, send: "asIs", rest: null, reach };
  /* What would stop the part of it that opens: the account's standing first (off the list, Hyperliquid refuses an order
     that opens whatever its margin), then the market's margin. */
  const stops = permitRefusal(permit, { reduceOnly: false, opening: true }) ?? crossRefusal({ rule: input.rule, margin: order.margin, opening: true });
  if (reach === "adds") return { ...base, refusal: stops, send: stops ? "refuse" : "asIs", rest: null, reach };
  /* Against the position (or the position unread): what closes always goes. Where the dex takes nothing that opens from
     this account, even a plain close goes carrying reduce-only; where the part past the position — or, unread, any part —
     may not open, the order goes carrying reduce-only and Hyperliquid cuts it at the position. */
  if (reach === "reduces") return { ...base, refusal: null, send: permit.open ? "asIs" : "reduceOnly", rest: null, reach };
  return { ...base, refusal: null, send: stops ? "reduceOnly" : "asIs", rest: stops, reach };
}

/**
 * Where an order stands on the position held now (`held` — signed coins: above zero long, below short; null — not read):
 * one that carries reduce-only never opens; with nothing held any order opens whole; on the position's own side it adds;
 * on the other side it only reduces while it is no larger than what is held — larger, it turns the position over.
 */
export function orderReach(input: Readonly<{ held: number | null; isBuy: boolean; size: number; reduceOnly: boolean }>): OrderReach {
  if (input.reduceOnly) return "reduceOnly";
  if (input.held === null || !Number.isFinite(input.held)) return "unread";
  if (!(Math.abs(input.held) > 0)) return "adds";
  if (input.held > 0 === input.isBuy) return "adds";
  return input.size > Math.abs(input.held) + 1e-12 ? "flips" : "reduces";
}

/**
 * Whether an order would open or add, on the position held now (`held` — signed coins: above zero long, below short):
 * with nothing held, any order opens; on the position's own side it adds; on the other side it only reduces while it is
 * no larger than what is held — larger, the rest would open the other way. One that carries reduce-only never opens.
 */
export function orderOpens(input: Readonly<{ held: number; isBuy: boolean; size: number; reduceOnly: boolean }>): boolean {
  const reach = orderReach(input);
  return reach === "adds" || reach === "flips";
}

/**
 * An order's wire as the verdict sends it: carrying reduce-only where the verdict says so (`r: true`), as it is where it
 * goes as it is — null where it does not go at all. The wire's other fields stay as they are.
 */
export function venueWire<W extends Readonly<{ r: boolean }>>(wire: W, verdict: Pick<VenueVerdict, "send">): W | null {
  if (verdict.send === "refuse") return null;
  if (verdict.send === "reduceOnly" && !wire.r) return { ...wire, r: true };
  return wire;
}
