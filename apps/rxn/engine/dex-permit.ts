/**
 * Who may trade on a HIP-3 dex that keeps a list: a deployer may run its dex with an allow-list («HIP-3*»), and
 * may set an approved account to reduce-only there. This file reads an account's standing on such dexes and says, before
 * an order is sent, where Hyperliquid would refuse it — and why, in one sentence.
 *
 * - **The read** is `userStarState`: for each such dex where the account has ever been approved, its state —
 *   `isReduceOnly`, `isBackstopLiquidatorDepositAllowed` — or null where the approval was removed since. Hyperliquid
 *   answers it as a list of `[dex, state]` pairs; its documentation shows an object keyed by dex — both are read.
 * - **Which dexes keep a list** no read says outright. A dex is known to keep one when the account's own state names
 *   it, or when its entry in `perpDexs` grants a sub-deployer one of the list's own operations (`{ "hip3Star": … }`,
 *   which only such a dex accepts). A dex neither names is treated as open: the engine refuses nothing Hyperliquid has
 *   not said it refuses.
 * - **The verdict** (`dexPermit`): «approved» — orders go; «reduceOnly» — only orders that carry reduce-only (and
 *   cancels); «removed» and «notApproved» — nothing that opens. An order that only closes or reduces is never refused
 *   here, whether it carries reduce-only or not: a way out is never blocked. Where the dex takes no order that opens,
 *   such an order goes carrying reduce-only (`venue-rules.ts`, `venueWire`), so it cannot open past the position.
 * - **Not read** («unread»): `userStarState` not read, or — on a dex the account's state does not name — `perpDexs` not
 *   read (`permissioned: null`), so whether the dex keeps a list is not known. Either failure, quick or a read that never
 *   answered, is the same «unread»: this file refuses nothing for it and says it was not read. What a caller does with an
 *   unread standing is its own rule, the same for both failures: the site sends the order and Hyperliquid answers it
 *   (`venueGate`); the Elysium keeper, which signs with no one watching, opens nothing on it (`VENUE_UNREAD`). A way out
 *   reads none of it on either path.
 *
 * On 13.11.2026 such dexes exist on testnet only (the documentation: «testnet-only»); mainnet answers the same read with
 * an empty list.
 *
 * Pure: no fetch, no clock. Relative imports only: `node --test` imports this module directly.
 */

/** An account's state on one dex that keeps a list. */
export type StarState = Readonly<{ reduceOnly: boolean; liquidatorDeposit: boolean }>;

/** By dex: its state — or null, the approval removed. A dex not in the map: the account was never approved there. */
export type StarStates = ReadonlyMap<string, StarState | null>;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const DEX_NAME = /^[a-z0-9]{1,16}$/;

function stateOf(raw: unknown): StarState | null | undefined {
  if (raw === null) return null;
  const state = record(raw);
  if (!state || typeof state.isReduceOnly !== "boolean") return undefined;
  return { reduceOnly: state.isReduceOnly, liquidatorDeposit: state.isBackstopLiquidatorDepositAllowed === true };
}

/**
 * `userStarState`: the account's state on each dex that names it. Null — not that answer: an unread state is never an
 * empty one. A dex whose entry cannot be read fails the whole read for the same reason.
 */
export function parseUserStarState(body: unknown): StarStates | null {
  const states = record(body)?.dexToState;
  const pairs: unknown[] | null = Array.isArray(states) ? states : record(states) ? Object.entries(states as Record<string, unknown>) : null;
  if (!pairs) return null;
  const out = new Map<string, StarState | null>();
  for (const pair of pairs) {
    if (!Array.isArray(pair) || pair.length < 2 || typeof pair[0] !== "string" || !DEX_NAME.test(pair[0])) return null;
    const state = stateOf(pair[1]);
    if (state === undefined) return null;
    out.set(pair[0], state);
  }
  return out;
}

/** The dexes `perpDexs` shows to keep a list: one of their sub-deployer grants names an operation of the list. */
export function permissionedDexes(perpDexs: unknown): ReadonlySet<string> {
  const out = new Set<string>();
  if (!Array.isArray(perpDexs)) return out;
  for (const raw of perpDexs) {
    const entry = record(raw);
    if (!entry || typeof entry.name !== "string" || !DEX_NAME.test(entry.name) || !Array.isArray(entry.subDeployers)) continue;
    if (entry.subDeployers.some((grant) => Array.isArray(grant) && typeof record(grant[0])?.hip3Star === "string")) out.add(entry.name);
  }
  return out;
}

export type DexPermitState = "own" | "open" | "approved" | "reduceOnly" | "removed" | "notApproved" | "unread";

export type DexPermit = Readonly<{
  dex: string;
  state: DexPermitState;
  /** Whether an order that opens or adds may go there. */
  open: boolean;
  /** One sentence for the person; null where there is nothing to say (Hyperliquid's own perps, an open dex, approved). */
  words: string | null;
}>;

/**
 * An account's standing on a dex. `states` null — `userStarState` was not read; `permissioned` — the dexes known to keep
 * a list (`permissionedDexes`); null — `perpDexs` was not read: a dex the states do not name is «unread», never «open».
 */
export function dexPermit(input: Readonly<{ dex: string; states: StarStates | null; permissioned?: ReadonlySet<string> | null }>): DexPermit {
  const { dex, states } = input;
  if (dex === "") return { dex, state: "own", open: true, words: null };
  if (states === null) return { dex, state: "unread", open: true, words: `Whether this account may trade on ${dex} was not read: Hyperliquid decides when the order arrives.` };
  if (states.has(dex)) {
    const state = states.get(dex) ?? null;
    if (state === null) return { dex, state: "removed", open: false, words: `${dex} takes orders only from accounts its deployer approved, and this account’s approval was removed.` };
    if (state.reduceOnly) return { dex, state: "reduceOnly", open: false, words: `This account is set to reduce-only on ${dex}: Hyperliquid takes only orders that reduce a position there.` };
    return { dex, state: "approved", open: true, words: null };
  }
  if (input.permissioned?.has(dex)) return { dex, state: "notApproved", open: false, words: `${dex} takes orders only from accounts its deployer approved, and this account is not on its list.` };
  if (input.permissioned === null) return { dex, state: "unread", open: true, words: `Whether ${dex} keeps a list of approved accounts was not read: Hyperliquid decides when the order arrives.` };
  return { dex, state: "open", open: true, words: null };
}

export type PermitRefusal = Readonly<{ code: "NOT_PERMITTED" | "REDUCE_ONLY"; words: string }>;

/**
 * Why an order does not go on this dex for this account — or null. `reduceOnly` is the order's own flag: on a dex where
 * the account is set to reduce-only Hyperliquid takes only orders that carry it. `opening` — whether the order would open
 * or add: one that only closes or reduces is never refused here, its flag set or not (it goes carrying reduce-only).
 */
export function permitRefusal(permit: DexPermit, order: Readonly<{ reduceOnly: boolean; opening: boolean }>): PermitRefusal | null {
  if (permit.open || order.reduceOnly || !order.opening || permit.words === null) return null;
  return { code: permit.state === "reduceOnly" ? "REDUCE_ONLY" : "NOT_PERMITTED", words: permit.words };
}
