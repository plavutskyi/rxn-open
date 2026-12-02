/**
 * Sub-builders: a part of RXN's builder fee paid by Hyperliquid itself, per order, to up to five other
 * addresses — the author a copy follows, the creator of an agent, the partner who brought the trader — with no payout
 * of RXN's own to make or to keep books for.
 *
 * What Hyperliquid's exchange endpoint says of an order's `builder` (hyperliquid.gitbook.io → for-developers/api/
 * exchange-endpoint, «Place an order», read 2026-11-13):
 *
 *     "builder": Optional({"b": "address", "f": Number, "s": Optional([{"b": "address", "s": Number}])})
 *
 * «s is an optional list of up to 5 sub-builders that receive part of the builder fee. In each entry b is the address,
 * which must be an existing user, and s is the share of the builder fee in units of 0.001% e.g. if s is 50000, half of
 * the builder fee is sent to that address. Shares must be positive and sum to at most 100%. The builder receives the
 * remainder». Nothing else is documented: not what a refused list answers, not how a fill's fee is rounded between the
 * addresses, not where a share is read afterwards. So this module keeps every limit itself, before the signature, and
 * calls its own division of a fee an estimate.
 *
 * - **The list** (`subBuilderList`): at most five entries, each an address and a whole share from 1 to 100 000 (the
 *   wire's units: 0.001 % of the builder fee), no address twice, 100 000 together at the most. A refusal names its
 *   reason (`SplitRefusal`); nothing is ever cut, scaled or rounded to make a list fit.
 * - **Units** (`unitsOfBps`, `unitsOfFraction`): a share said in basis points of the fee is exact — 1 bp is 10 units; a
 *   share said as a fraction is rounded **down** to a whole unit, so an address is never sent more than was said and the
 *   dust stays with the builder.
 * - **Who takes a share of this order** (`sharesOf`) — the one answer for the rest of the code: the claims of the
 *   author, the agent and the partner, each with the share the deployment set for it (there is no default here: a role
 *   with no share set takes nothing). A claim that cannot ride is left out with its reason and the others still go —
 *   an address Hyperliquid does not know as a user, or was not asked about (the order is never risked on a guess); the
 *   order's own account (a share of one's own fee would be a discount on it); the builder itself. One address under two
 *   roles is one entry with the shares added. Claims that together pass 100 % split nothing at all.
 * - **Shares past the ceiling stop what opens** (`shareSumHold`): when the claims that could ride come together
 *   to more than the deployment's ceiling (or the whole fee), an order that opens is not signed at all and the refusal
 *   says, in words, whose shares and by how much — sending it whole would leave the author, the agent or the partner
 *   without their share and nobody told. Exactly the ceiling rides; one unit past it is refused.
 * - **A way out never waits on shares** (`heldAction`, `exitIn`, `closesOnly`): a way out is an order that can only take
 *   away from what is held — reduce-only (a close, TP and SL on a position, a reduce-only limit, «Panic», a keeper's
 *   sweep), or a sale of spot or of an outcome's shares, where nothing not held can be sold. An action of ways out alone
 *   goes whole under the hold, the whole fee the builder's, and says so (`EXIT`) for the journal: a wrong setting of
 *   shares never keeps a position open. Ways out beside entries, each on its own (a grid's step), are **cut in two**
 *   (`exitSplit`): the ways out go as their own action, whole; the entries are held, each refused in words at its place
 *   in the answer (`answerOfSplit`). An entry tied to its own TP and SL (`normalTpsl`), or an order that opens among TP
 *   and SL on a position (`positionTpsl`), is never cut: the whole action is held. Only what opens is held.
 * - **On the wire** (`withSubBuilders`): `s` after `b` and `f`, each entry `b` then `s`, addresses in lower case — the
 *   order Hyperliquid hashes. Only a new order whose builder takes a fee carries it. **With nothing to add the action
 *   comes back as the very object it was**: an order of today is the same bytes, the same hash, the same signature.
 * - **The ceiling** (`shareCeilingOf`): the most every sub-builder of one order may take together, set by the deployment
 *   in whole basis points of the builder fee and always below the whole of it, so RXN keeps a part of every fee. There
 *   is no default: a deployment that sets none lets no order name a sub-builder, and every function here that writes or
 *   lets through a list takes the ceiling and refuses (`CEILING`) without one.
 * - **Only this module writes a list** (`signedSplitProblem`): the builder `withSubBuilders` writes is frozen and known
 *   to this module; the signer asks it before the trading key signs an `s`, so a list some other code put on an order —
 *   a caller's, a script's, an old copy's — is never signed.
 * - **The estimate** (`splitFee`): what each address would be sent from a builder fee, in micro-dollars, each share
 *   rounded down and the rest the builder's.
 *
 * The sizes of the shares and of the ceiling are not here and never will be: they are the deployment's to set.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isEvmAddress } from "./address.ts";
import { HIP3_ASSET_BASE, SPOT_ASSET_BASE } from "./dexes.ts";
import type { PackValue } from "./msgpack.ts";

/**
 * An action as Hyperliquid hashes it — a type and its fields. The shape the signer takes, said here in its own words so
 * that this module, which only counts and writes a list, reaches nothing of signing.
 */
export type WireAction = Readonly<{ type: string }> & Readonly<Record<string, PackValue>>;

/** The most sub-builders one order names. */
export const SPLIT_MAX = 5;
/** The whole builder fee in the wire's units of 0.001 %: 100 %. */
export const SHARE_WHOLE = 100_000;
/** The wire's units in one basis point of the fee. */
export const SHARE_UNITS_PER_BPS = 10;

/** One sub-builder as the wire carries it: `b` — the address, `s` — its share of the builder fee in units of 0.001 %. */
export type SubBuilderWire = Readonly<{ b: string; s: number }>;
/** An order's `builder` as the wire carries it; `s` only when a part of the fee goes elsewhere. */
export type BuilderWire = Readonly<{ b: string; f: number; s?: readonly SubBuilderWire[] }>;

export type SplitCode =
  /** More than five addresses. */
  | "COUNT"
  /** Not `0x` and 40 hex digits. */
  | "ADDRESS"
  /** Not a whole number of units from 1 to 100 000. */
  | "SHARE"
  /** The shares together pass 100 %. */
  | "SUM"
  /** One address named twice. */
  | "DUPLICATE"
  /** The builder named as its own sub-builder. */
  | "BUILDER"
  /** Two claims for one role. */
  | "ROLE"
  /** Not a new order. */
  | "NOT_ORDER"
  /** The order names no builder: there is no fee to share. */
  | "NO_CODE"
  /** The builder's fee on the order is 0: there is nothing to share. */
  | "NO_FEE"
  /** The order's builder already names sub-builders: a list is never written over. */
  | "ALREADY"
  /** The deployment set no ceiling, or the shares together pass it. */
  | "CEILING"
  /** Not a refusal: a way out past the ceiling, sent whole without sub-builders (`heldAction`). */
  | "EXIT";

/**
 * Shares held past a limit, as a person's language says them again: their sum and the limit in the wire's
 * units — the whole fee (100 000) for the sum's refusal — and whose they are, in the roles' fixed order.
 */
export type HeldShares = Readonly<{ sum: number; limit: number; roles: readonly ShareRole[] }>;

export type SplitRefusal = Readonly<{ code: SplitCode; words: string; shares?: HeldShares }>;

const no = (code: SplitCode, words: string): SplitRefusal => ({ code, words });

const isShare = (units: unknown): units is number => typeof units === "number" && Number.isInteger(units) && units >= 1 && units <= SHARE_WHOLE;

/* --------------------------------------------------------------- units -- */

/** A share said in basis points of the builder fee (0 to 10 000), in the wire's units: exact, 1 bp is 10 units. */
export function unitsOfBps(bps: number): number {
  if (!Number.isInteger(bps) || bps < 0 || bps > SHARE_WHOLE / SHARE_UNITS_PER_BPS) throw new Error("A share is whole basis points of the builder fee, 0 to 10 000.");
  return bps * SHARE_UNITS_PER_BPS;
}

/**
 * A share said as a fraction of the builder fee (0 to 1), in the wire's units, rounded **down**: a third is 33 333 and
 * the builder keeps the rest. What a float adds or loses below a millionth of a unit is not a part of the share (0.29 is
 * 29 000, never 28 999).
 */
export function unitsOfFraction(fraction: number): number {
  if (typeof fraction !== "number" || !Number.isFinite(fraction) || fraction < 0 || fraction > 1) throw new Error("A share is a fraction of the builder fee, 0 to 1.");
  return Math.min(SHARE_WHOLE, Math.floor(Math.round(fraction * SHARE_WHOLE * 1e6) / 1e6));
}

/* ------------------------------------------------------------- ceiling -- */

/**
 * The deployment's ceiling on the sub-builders of one order, from what it set: whole basis points of the builder fee,
 * 1 to 9 999 — never the whole fee, so the builder always keeps a part — in the wire's units (1 bp is 10). Anything
 * else — nothing, 0, 10 000, a fraction, a typo — is null: no ceiling, and no order names a sub-builder.
 */
export function shareCeilingOf(value: unknown): number | null {
  const text = typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
  if (!/^[0-9]{1,4}$/.test(text)) return null;
  const bps = Number(text);
  return bps >= 1 && bps < SHARE_WHOLE / SHARE_UNITS_PER_BPS ? unitsOfBps(bps) : null;
}

/**
 * The ceiling a process outside the page reads from its environment — RXN's MCP server, the Elysium keeper: the
 * deployment's switch for sub-builders («on», whatever the case) and its ceiling, the same two settings and the same rule
 * as the site's build (`lib/network.ts`). Without the switch, or with a ceiling that is not one, null: no order names a
 * sub-builder, and the key refuses any `s`.
 */
export function deploymentCeilingOf(enabled: unknown, ceiling: unknown): number | null {
  return typeof enabled === "string" && enabled.trim().toLowerCase() === "on" ? shareCeilingOf(ceiling) : null;
}

const isCeiling = (ceiling: unknown): ceiling is number => typeof ceiling === "number" && Number.isInteger(ceiling) && ceiling >= 0 && ceiling <= SHARE_WHOLE;

/** Why these shares cannot go under this ceiling — none set, or passed — or null when they can. */
function ceilingProblem(sum: number, ceiling: number | null | undefined): SplitRefusal | null {
  if (!isCeiling(ceiling)) return no("CEILING", "This deployment sets no ceiling for sub-builders: no order names one.");
  return sum > ceiling ? no("CEILING", `The shares together are at most ${ceiling} units, the deployment's ceiling; these are ${sum}.`) : null;
}

const ROLE_WORDS: Readonly<Record<ShareRole, string>> = { author: "the author", agent: "the agent’s creator", partner: "the partner" };

/** A share of the fee as a person reads it: 25 000 units is «25%», 33 333 is «33.333%». */
const percentOf = (units: number): string => `${units / (SHARE_WHOLE / 100)}%`;

const together = (names: readonly string[]): string => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/**
 * Why an order must not be signed at all because of its shares — or null when it may go. Under a ceiling the
 * deployment set, shares that come together to more than it (or to more than the whole fee) are never dropped to let the
 * order through whole: whoever they were set for would lose them without a word. The refusal says whose shares, how much
 * together and the ceiling, before any key is asked. Exactly the ceiling is not past it. With no ceiling set nothing is
 * held: such a deployment names no sub-builder on any order, on purpose.
 */
export function shareSumHold(sum: number, ceiling: number | null | undefined, roles: readonly ShareRole[] = []): SplitRefusal | null {
  if (!isCeiling(ceiling) || !Number.isFinite(sum) || sum <= ceiling) return null;
  const whose = SHARE_ROLES.filter((role) => roles.includes(role));
  const known = whose.map((role) => ROLE_WORDS[role]);
  const who = known.length > 1 ? "they" : known.length === 1 ? known[0] : "whoever they are for";
  /* Short enough to reach a person whole wherever an error is cut (an agent's tool answer keeps 200 characters). */
  const words = `Not signed: ${sharesPast(sum, ceiling, known)}. Sent without them, ${who} would lose the share unseen.`;
  const shares: HeldShares = { sum, limit: sum > SHARE_WHOLE ? SHARE_WHOLE : ceiling, roles: whose };
  return { ...no(sum > SHARE_WHOLE ? "SUM" : "CEILING", words), shares };
}

/** «shares of RXN’s builder fee for the author total 25.001%, over this deployment’s 25% ceiling». */
function sharesPast(sum: number, ceiling: number, known: readonly string[]): string {
  const whose = known.length > 0 ? `for ${together(known)}` : "on this order";
  const limit = sum > SHARE_WHOLE ? "the whole fee" : `this deployment’s ${percentOf(ceiling)} ceiling`;
  return `shares of RXN’s builder fee ${whose} total ${percentOf(sum)}, over ${limit}`;
}

/* ------------------------------------------------------------ a way out -- */

type WireOrder = Readonly<{ a?: unknown; b?: unknown; r?: unknown; c?: unknown }>;

/**
 * The first asset id of HIP-4's outcome sides: `100000000 + 10 · outcome + side` (the side's id Hyperliquid's own order
 * names). Far past every perp of a HIP-3 dex (`100000 + dex · 10000 + index`). The one place it is written: the code that
 * names a side reads it from here.
 */
export const OUTCOME_ASSET_BASE = 100_000_000;

/**
 * Whether a wire order can only take away from what the account holds — a way out: reduce-only (`r: true`),
 * or a sale on a market where nothing can be sold that is not held: a spot pair (`10000 + index`) and an outcome's side
 * (HIP-4, `OUTCOME_ASSET_BASE` and past it). Neither has shorts nor reduce-only: selling there is selling shares or coins
 * the account owns, and Hyperliquid refuses a sale of what is not there, as it refuses a reduce-only order with nothing
 * to reduce. A buy anywhere, and any perp order without `r`, may open.
 */
export function closesOnly(order: unknown): boolean {
  const o = order as WireOrder | null;
  if (!o || typeof o !== "object") return false;
  if (o.r === true) return true;
  const asset = o.a;
  if (o.b !== false || typeof asset !== "number" || !Number.isSafeInteger(asset)) return false;
  return (asset >= SPOT_ASSET_BASE && asset < HIP3_ASSET_BASE) || asset >= OUTCOME_ASSET_BASE;
}

/**
 * What of a new-order action closes: «all» — every order of it only takes away (`closesOnly`: a close, TP and
 * SL on a position, a reduce-only limit, «Panic», a keeper's sweep, a sale of spot or of an outcome's shares); «some» —
 * orders that only take away stand beside orders that open, each on its own (`na`, or a priority's grouping: a grid's
 * step); «none» — nothing takes away, the action is no new order, or the grouping ties its orders together: an entry's
 * own TP and SL (`normalTpsl`) guard only what it opens, and TP and SL on a position (`positionTpsl`) are sized to it as
 * one — such an action is never cut (`heldAction`).
 */
export function exitIn(action: WireAction): "all" | "some" | "none" {
  const a = action as Readonly<{ type?: unknown; orders?: unknown; grouping?: unknown }>;
  if (a?.type !== "order" || !Array.isArray(a.orders) || a.orders.length === 0) return "none";
  const closing = (a.orders as readonly unknown[]).filter(closesOnly).length;
  if (closing === a.orders.length) return "all";
  return closing > 0 && standsAlone(a.grouping) ? "some" : "none";
}

/** A grouping whose orders each stand on their own: `na`, or a priority's (`{ p }`). */
const standsAlone = (grouping: unknown): boolean => grouping === "na" || (grouping !== null && typeof grouping === "object");

/** An action of a few of the orders of another, at their places in it: every other field as it was. */
export type ActionPart = Readonly<{ action: WireAction; legs: readonly number[] }>;

/**
 * A new-order action where ways out stand beside entries each on its own (`exitIn` «some»), cut in two: `exits` — the
 * orders that only take away, `entries` — the rest; each keeps its orders' own fields and ids (`c`) and every other field
 * of the action (its grouping, its builder) — and the place each order had (`legs`), so the answer to the part that goes
 * is read back at the places of the whole (`answerOfSplit`). Null for any other action: one that is all ways out or all
 * entries is not cut, and one whose grouping ties its orders together (`normalTpsl`, `positionTpsl`) never is.
 */
export function exitSplit(action: WireAction): Readonly<{ exits: ActionPart; entries: ActionPart }> | null {
  if (exitIn(action) !== "some") return null;
  const orders = (action as unknown as Readonly<{ orders: readonly unknown[] }>).orders;
  const part = (want: boolean): ActionPart => {
    const legs = orders.flatMap((order, leg) => (closesOnly(order) === want ? [leg] : []));
    return { action: { ...action, orders: legs.map((leg) => orders[leg] as PackValue) }, legs };
  };
  return { exits: part(true), entries: part(false) };
}

export type HeldAction = Readonly<
  | { go: false; held: SplitRefusal }
  | { go: true; released: SplitRefusal }
  | {
      /** The ways out go as their own action, whole; the entries are held. */
      go: "exits";
      /** What is signed and sent: the ways out alone, at their places in the whole (`legs`). */
      exits: ActionPart;
      /** What is held: the entries, at their places, refused in the words of `held`. */
      entries: ActionPart;
      released: SplitRefusal;
      held: SplitRefusal;
    }
>;

/** «1 order that closes», «2 orders that close». */
const ordersThat = (n: number, verb: string): string => (n === 1 ? `1 order that ${verb}s` : `${n} orders that ${verb}`);

/**
 * What becomes of an action whose shares are held (`shareSumHold`) — **a way out never waits on shares**, and
 * what opens never goes without them.
 *
 * - Nothing of it closes (`exitIn` «none»): held — not signed, the refusal in words, as ever. So is an entry with its own
 *   TP and SL (`normalTpsl`): its legs that reduce guard only what it opens, and sent alone they would stand on whatever
 *   the account holds instead; and TP and SL on a position (`positionTpsl`) beside an order that opens — sized to the
 *   position as one, they are never cut. Neither is a way out of anything held now.
 * - Every order closes (`exitIn` «all»): it goes whole — no sub-builder, the whole fee the builder's — and the release is
 *   said for the journal (`EXIT`). Held, a position could not be closed, stopped or cut until the deployment's shares
 *   were set right.
 * - Ways out beside entries, each on its own (`exitIn` «some»: a grid's step): **cut in two** (`exitSplit`). The ways out
 *   go first as an action of their own, whole and said so (`EXIT`); the entries are a second action under the same rule
 *   as any — past the ceiling, held, with the refusal in words (`held`). A way out never waits on an entry nor falls with
 *   it, and no entry rides beside a way out without its shares: an order marked reduce-only that reduces nothing is
 *   refused by Hyperliquid, never a pass for the order next to it.
 */
export function heldAction(action: WireAction, held: SplitRefusal): HeldAction {
  const exits = exitIn(action);
  if (exits === "none") return { go: false, held };
  const shares = held.shares;
  const past = shares ? sharesPast(shares.sum, shares.limit, shares.roles.map((role) => ROLE_WORDS[role])) : "shares of RXN’s builder fee past the limit";
  const Past = `${past[0].toUpperCase()}${past.slice(1)}`;
  const withShares = shares ? { shares } : {};
  if (exits === "all") return { go: true, released: { code: "EXIT", words: `Sent whole: a way out never waits on shares. ${Past}, and none of them rides on it.`, ...withShares } };
  const split = exitSplit(action)!;
  /* The entries alone are under the same rule as any action: nothing of them closes, so they are held. */
  const second = heldAction(split.entries.action, held);
  const refusal = second.go === false ? second.held : held;
  const opens = split.entries.legs.length;
  const words = `Sent apart: a way out never waits on shares. ${ordersThat(split.exits.legs.length, "close")} went whole, without them; ${ordersThat(opens, "open")} ${opens === 1 ? "was" : "were"} held: ${past}.`;
  return { go: "exits", exits: split.exits, entries: split.entries, released: { code: "EXIT", words, ...withShares }, held: refusal };
}

/**
 * The status a leg is given when the answer cannot say which order it speaks of (`answerOfSplit`): still to be known —
 * read, like a bracket's leg that waits, as an order whose fate is asked for later by its id, never as one that rests,
 * filled or was refused — with the reason in words.
 */
export type UnreadLeg = Readonly<{ waitingForFill: Readonly<{ unread: string }> }>;

/** The words of a leg the answer cannot be placed on: how many statuses came for how many orders sent. */
export function unreadWords(statuses: number, sent: number): string {
  return `Not known: Hyperliquid answered ${statuses} ${statuses === 1 ? "status" : "statuses"} for ${sent} ${sent === 1 ? "order" : "orders"} sent, so which is which cannot be read — ask for this order by its id.`;
}

/**
 * Hyperliquid's answer to the ways out of a cut action (`heldAction` «exits»), read back as the answer to the whole: each
 * status at its order's place in the whole, and each held entry at its own place refused in `words` — the answer a reader
 * of the whole, leg by leg, takes for what it is: these went, those did not. A list of statuses that is not one for each
 * order sent is never read at places it does not name: every order sent is still to be known (`UnreadLeg`, asked for by
 * its id), every held entry refused in `words` as ever — it never went. An answer that is not a list of statuses — a
 * refusal of the whole, no answer — is given back as it came: nothing in it is about one order.
 */
export function answerOfSplit(body: unknown, total: number, sent: readonly number[], words: string): unknown {
  const answer = body as Readonly<{ status?: unknown; response?: Readonly<{ type?: unknown; data?: Readonly<{ statuses?: unknown }> }> }> | null;
  const statuses = answer?.status === "ok" ? answer.response?.data?.statuses : undefined;
  if (!Array.isArray(statuses) || !Number.isSafeInteger(total) || total < sent.length) return body;
  const whole: unknown[] = Array.from({ length: total }, () => ({ error: words }));
  if (statuses.length === sent.length) sent.forEach((leg, n) => (whole[leg] = statuses[n]));
  else {
    const unread: UnreadLeg = { waitingForFill: { unread: unreadWords(statuses.length, sent.length) } };
    for (const leg of sent) whole[leg] = unread;
  }
  return { ...answer, response: { ...answer!.response, data: { ...answer!.response!.data, statuses: whole } } };
}

/* ---------------------------------------------------------------- list -- */

export type SubBuilderList =
  | Readonly<{ ok: true; list: readonly SubBuilderWire[]; /** What stays with the builder, in the wire's units. */ builderUnits: number }>
  | (Readonly<{ ok: false }> & SplitRefusal);

/**
 * The list an order may carry, held to Hyperliquid's limits before anything is signed: at most five entries, each an
 * address (written back in lower case) and a whole share from 1 to 100 000, no address twice, never the builder itself
 * (when it is said), 100 000 together at the most. Nothing is cut or scaled to fit — a list that does not fit is refused
 * with its reason. An empty list is a list: the whole fee stays with the builder.
 */
export function subBuilderList(entries: readonly Readonly<{ b: unknown; s: unknown }>[], builder: string | null = null): SubBuilderList {
  const refuse = (code: SplitCode, words: string): SubBuilderList => ({ ok: false, ...no(code, words) });
  if (!Array.isArray(entries)) return refuse("COUNT", "Sub-builders are a list.");
  if (entries.length > SPLIT_MAX) return refuse("COUNT", `An order names at most ${SPLIT_MAX} sub-builders; this one names ${entries.length}.`);
  const list: SubBuilderWire[] = [];
  const seen = new Set<string>();
  let sum = 0;
  for (const entry of entries) {
    const address = entry?.b;
    if (!isEvmAddress(address)) return refuse("ADDRESS", "A sub-builder is an address: 0x and 40 hex digits.");
    const b = address.toLowerCase();
    if (!isShare(entry.s)) return refuse("SHARE", `A share is a whole number of units of 0.001 %, 1 to ${SHARE_WHOLE}.`);
    if (builder !== null && b === builder.toLowerCase()) return refuse("BUILDER", "The builder is never its own sub-builder: what is not shared is already its.");
    if (seen.has(b)) return refuse("DUPLICATE", "One address is named once.");
    seen.add(b);
    sum += entry.s;
    list.push({ b, s: entry.s });
  }
  if (sum > SHARE_WHOLE) return refuse("SUM", `The shares together are at most ${SHARE_WHOLE} units (100 %); these are ${sum}.`);
  return { ok: true, list, builderUnits: SHARE_WHOLE - sum };
}

/* ------------------------------------------------- who takes a share -- */

/** Whose share it is: the author a copy follows, the creator of the agent that placed the order, the trader's partner. */
export type ShareRole = "author" | "agent" | "partner";
/** The roles in the order their entries are written — fixed, so the same order always gives the same bytes. */
export const SHARE_ROLES: readonly ShareRole[] = ["author", "agent", "partner"];

export type ShareClaim = Readonly<{
  role: ShareRole;
  /** Who is paid. */
  address: string;
  /** The role's share of the builder fee in the wire's units, as the deployment set it; null — none is set, and none is assumed. */
  units: number | null;
  /** Whether Hyperliquid knows the address as a user: read and it does, read and it does not, or null — not read. */
  user: boolean | null;
}>;

export type OrderShares = Readonly<{
  /** The account whose order it is. */
  account: string;
  /** RXN's builder on the order. */
  builder: string;
  claims: readonly ShareClaim[];
  /** The most the shares may take together, in the wire's units (`shareCeilingOf`); none — no share rides. */
  ceiling?: number | null;
}>;

export type ShareSkipCode =
  /** No share is set for the role. */
  | "NO_SHARE"
  /** The share set is not a whole number of units from 1 to 100 000. */
  | "SHARE"
  | "ADDRESS"
  /** Hyperliquid does not know the address as a user. */
  | "NOT_A_USER"
  /** Hyperliquid was not asked about the address. */
  | "UNREAD"
  /** The address is the order's own account. */
  | "OWN_ORDER"
  /** The address is the builder. */
  | "BUILDER";

export type ShareSkip = Readonly<{ role: ShareRole; code: ShareSkipCode; words: string }>;

export type SharesAnswer = Readonly<{
  /** What the order carries; empty — it goes as it always has. */
  list: readonly SubBuilderWire[];
  /** Who takes what, role by role — a role whose address another role shares is still named. */
  paid: readonly Readonly<{ role: ShareRole; address: string; units: number }>[];
  /** The claims left out, each with its reason; the others still go. */
  skipped: readonly ShareSkip[];
  /** Why nothing is split at all, when the claims cannot go together. */
  refused: SplitRefusal | null;
  /** What stays with the builder, in the wire's units. */
  builderUnits: number;
  /**
   * Why the order must not be signed at all (`shareSumHold`): the claims that could ride pass the deployment's ceiling
   * or the whole fee together. Set only beside `refused`; null — the order may go, with its list or whole.
   */
  held: SplitRefusal | null;
}>;

const SKIP_WORDS: Readonly<Record<ShareSkipCode, string>> = {
  NO_SHARE: "No share is set for this role.",
  SHARE: `The share set for this role is not a whole number of units of 0.001 %, 1 to ${SHARE_WHOLE}.`,
  ADDRESS: "The address is not 0x and 40 hex digits.",
  NOT_A_USER: "Hyperliquid does not know this address as a user.",
  UNREAD: "Hyperliquid was not asked whether this address is a user.",
  OWN_ORDER: "The address is the order’s own account: a share of one’s own fee is a discount on it.",
  BUILDER: "The address is the builder: what is not shared is already its.",
};

/**
 * Who takes a share of this order — the one answer for every caller. Each role's claim is taken or left out on its own
 * (`skipped`, with the reason): a role with no share set, a bad share or address, an address Hyperliquid does not know
 * as a user or was not asked about, the order's own account, the builder. What is left is written in the roles' fixed
 * order, one address once — the same address under two roles gets both shares in one entry. Claims that together pass
 * 100 % or the deployment's ceiling, claims under no ceiling at all, or two claims for one role, split nothing: `refused`
 * says why. Under no ceiling, or for two claims of one role, the order goes with the whole fee the builder's; past a
 * ceiling that is set, `held` says the order does not go at all (`shareSumHold`).
 */
export function sharesOf(order: OrderShares): SharesAnswer {
  const none = (refused: SplitRefusal | null, skipped: readonly ShareSkip[], held: SplitRefusal | null = null): SharesAnswer => ({ list: [], paid: [], skipped, refused, builderUnits: SHARE_WHOLE, held });
  const roles = order.claims.map((claim) => claim.role);
  if (roles.some((role) => !SHARE_ROLES.includes(role)) || new Set(roles).size !== roles.length) return none(no("ROLE", "One claim a role: the author, the agent, the partner."), []);
  const account = String(order.account).toLowerCase();
  const builder = String(order.builder).toLowerCase();
  const skipped: ShareSkip[] = [];
  const paid: { role: ShareRole; address: string; units: number }[] = [];
  for (const role of SHARE_ROLES) {
    const claim = order.claims.find((entry) => entry.role === role);
    if (!claim) continue;
    const skip = (code: ShareSkipCode) => void skipped.push({ role, code, words: SKIP_WORDS[code] });
    if (claim.units === null) skip("NO_SHARE");
    else if (!isShare(claim.units)) skip("SHARE");
    else if (!isEvmAddress(claim.address)) skip("ADDRESS");
    else if (claim.address.toLowerCase() === account) skip("OWN_ORDER");
    else if (claim.address.toLowerCase() === builder) skip("BUILDER");
    else if (claim.user === false) skip("NOT_A_USER");
    else if (claim.user !== true) skip("UNREAD");
    else paid.push({ role, address: claim.address.toLowerCase(), units: claim.units });
  }
  const merged: { b: string; s: number }[] = [];
  for (const take of paid) {
    const same = merged.find((entry) => entry.b === take.address);
    if (same) same.s += take.units;
    else merged.push({ b: take.address, s: take.units });
  }
  /* Two roles of one address can pass 100 % in one entry: that is the sum's refusal, not a bad share. */
  const sum = merged.reduce((total, entry) => total + entry.s, 0);
  /* Shares that could ride, past the ceiling the deployment set: the order stops rather than goes without them. */
  const held = shareSumHold(sum, order.ceiling, paid.map((take) => take.role));
  if (sum > SHARE_WHOLE) return none(held ?? no("SUM", `The shares together are at most ${SHARE_WHOLE} units (100 %); these are ${sum}.`), skipped, held);
  const checked = subBuilderList(merged, builder);
  if (!checked.ok) return none(no(checked.code, checked.words), skipped);
  if (merged.length > 0) {
    const over = ceilingProblem(sum, order.ceiling);
    if (over) return none(held ?? over, skipped, held);
  }
  return { list: checked.list, paid, skipped, refused: null, builderUnits: checked.builderUnits, held: null };
}

/* ------------------------------------------------------------ the wire -- */

type OrderAction = WireAction & Readonly<{ builder?: BuilderWire }>;

/**
 * Why this action cannot carry this list — or null when it can. Only a new order whose builder takes a fee carries
 * sub-builders; a builder that already names some is never written over; the list itself is held to `subBuilderList`,
 * and its shares together to the deployment's ceiling — with none, no list is carried.
 */
export function splitProblem(action: WireAction, list: readonly SubBuilderWire[], ceiling: number | null = null): SplitRefusal | null {
  if (action?.type !== "order") return no("NOT_ORDER", "Only a new order names sub-builders.");
  const builder = (action as OrderAction).builder;
  if (builder === undefined || builder === null || typeof builder !== "object") return no("NO_CODE", "The order names no builder: there is no fee to share.");
  if ("s" in builder) return no("ALREADY", "The order’s builder already names sub-builders.");
  if (!Number.isInteger(builder.f) || builder.f <= 0) return no("NO_FEE", "The builder’s fee on this order is 0: there is nothing to share.");
  const checked = subBuilderList(list, typeof builder.b === "string" ? builder.b : null);
  if (!checked.ok) return no(checked.code, checked.words);
  return ceilingProblem(SHARE_WHOLE - checked.builderUnits, ceiling);
}

/** Every builder `withSubBuilders` wrote: frozen, so what is here is what was checked. */
const written = new WeakSet<object>();

/**
 * Why the trading key must not sign this order's `builder` — or null when it may: a builder with no `s` is not this
 * module's to judge; one with an `s` is signed only when the deployment sets a ceiling and the builder is the very
 * object `withSubBuilders` wrote under it. A list put on an order anywhere else — however well formed — is refused.
 */
export function signedSplitProblem(builder: unknown, ceiling: number | null): string | null {
  if (builder === null || typeof builder !== "object" || !("s" in builder)) return null;
  if (!isCeiling(ceiling)) return "This deployment lets no order name sub-builders.";
  if (!written.has(builder)) return "An order names sub-builders only as the engine writes them.";
  const s = (builder as BuilderWire).s;
  const checked = subBuilderList(Array.isArray(s) ? s : [{ b: null, s: null }], typeof (builder as BuilderWire).b === "string" ? (builder as BuilderWire).b : null);
  if (!checked.ok) return checked.words;
  return ceilingProblem(SHARE_WHOLE - checked.builderUnits, ceiling)?.words ?? null;
}

/**
 * The order with its builder's sub-builders, as Hyperliquid hashes it: `s` after `b` and `f`, every entry `b` then `s`,
 * addresses in lower case, every other field where it was. **An empty list gives back the very action it was given** —
 * no copy, no field, not a byte: an order with nobody to share with is the order of every day before. Throws what
 * `splitProblem` says when the action cannot carry the list under the ceiling: ask it first where an order must go
 * either way. The builder written is frozen and the only kind the trading key signs an `s` on (`signedSplitProblem`).
 */
export function withSubBuilders<A extends WireAction>(action: A, list: readonly SubBuilderWire[], ceiling: number | null = null): A {
  if (list.length === 0) return action;
  const problem = splitProblem(action, list, ceiling);
  if (problem) throw new Error(problem.words);
  const builder = (action as OrderAction).builder as BuilderWire;
  const s = Object.freeze(list.map((entry) => Object.freeze({ b: entry.b.toLowerCase(), s: entry.s })));
  const wrote = Object.freeze({ b: builder.b, f: builder.f, s });
  written.add(wrote);
  return { ...action, builder: wrote };
}

/** The sub-builders an action names: its builder's `s` on a new order, or none. */
export function subBuildersOf(action: WireAction): readonly SubBuilderWire[] {
  if (action?.type !== "order") return [];
  const s = (action as OrderAction).builder?.s;
  return Array.isArray(s) ? s : [];
}

/* ------------------------------------------------------------ estimate -- */

export type FeeSplit = Readonly<{
  /** Each address's part, in the list's order, micro-dollars. */
  parts: readonly Readonly<{ b: string; micro: number }>[];
  /** What stays with the builder: the fee less every part. */
  builderMicro: number;
}>;

/**
 * What each address would be sent from a builder fee, in whole micro-dollars: each share of the fee rounded **down**,
 * the rest the builder's — so the parts never add up to more than the fee. An estimate: Hyperliquid divides the fee
 * itself and does not publish how it rounds.
 */
export function splitFee(feeMicro: number, list: readonly SubBuilderWire[]): FeeSplit {
  if (!Number.isSafeInteger(feeMicro) || feeMicro < 0) throw new Error("A fee is whole micro-dollars, never below zero.");
  const checked = subBuilderList(list);
  if (!checked.ok) throw new Error(checked.words);
  const fee = BigInt(feeMicro);
  const parts = checked.list.map((entry) => ({ b: entry.b, micro: Number((fee * BigInt(entry.s)) / BigInt(SHARE_WHOLE)) }));
  return { parts, builderMicro: feeMicro - parts.reduce((sum, part) => sum + part.micro, 0) };
}
