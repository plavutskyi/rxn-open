/**
 * The risk of a whole account: one screen for every dex at once, HIP-3 included — what the account holds by
 * class, how far each position stands from its liquidation, what funding costs a day in dollars, and what a move of
 * −5/−10/−20 % (or as much up) of one class or of every price together would do, the cross margin of the account
 * counted whole.
 *
 * The figures an agent reads through RXN's verdicts are the screen's:
 *
 * - **Distance to liquidation and funding** — the arithmetic of `verdicts.ts` `positionRisk`: Hyperliquid's
 *   own liquidation price against the mark, and this hour's funding on the oracle notional (`best-venue.ts`
 *   `fundingFor`). Counted here, not imported: those modules reach the ticket's signing, and a page reaches this one
 *   (`tests/door.test.mjs`); `risk.test.mjs` holds the two the same, figure by figure.
 * - **Exposure by class** — each position's value at its mark, long and short apart, grouped by the class the caller
 *   files it under (RXN's one rule, `lib/market/classes.ts` `classOf`: the engine imports nothing of the app). Spot
 *   tokens count as long exposure; dollars (`RISK_DOLLARS`, the day limit's stablecoins) and outcome shares do not.
 *
 * The new arithmetic is the stress test, on Hyperliquid's rules (trading/margining, trading/liquidations,
 * trading/margin-tiers, «Account abstraction modes»):
 *
 * - **A pool** is the money cross positions share: a standard account's dex (its cross account), a unified account's
 *   margin token (one balance in spot for every dex on that token). What a pool may lose before Hyperliquid liquidates
 *   it — its **headroom** — is its cross value less the maintenance its cross positions need (`crossMarginSummary`
 *   less `crossMaintenanceMarginUsed`; a unified account's token: `tokenToAvailableAfterMaintenance`). When a pool's
 *   headroom goes below zero, every cross position on it is liquidated together, the ones the move did not touch too.
 * - **A move** of a class (or of all) by `m` changes each position's value by `side · value · m` and its maintenance by
 *   the margin tiers' own steps (`maintenanceAt`: half the initial margin at each tier's maximum leverage, tier by
 *   tier — the deduction Hyperliquid writes makes it continuous). The pool's headroom after the move is its headroom
 *   now, plus what its cross positions gained, less the maintenance they need more.
 * - **An isolated position** stands on its own margin: liquidated when the moved price passes Hyperliquid's own
 *   liquidation price for it.
 * - **Portfolio margin**: Hyperliquid liquidates the account, part by part, past a margin ratio of 0.95
 *   (`account-mode.ts` `PORTFOLIO_LIQUIDATION_RATIO`), and its docs give no liquidation price; the ratio's terms (the
 *   value each token counts for) are not served either. So neither a distance nor a liquidation under a move is said
 *   there: the ratio is, and what the move does to the account's value.
 *
 * Every figure is at the prices a move lands on, before anything is liquidated: a liquidated position may lose all the
 * margin behind it, and the result does not pretend to know how a liquidation would fill. Facts, never advice.
 *
 * `accountRisk` is the one function: from a public address's reads (`riskInputOf`) any screen or agent counts the same.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { PORTFOLIO_LIQUIDATION_RATIO, type AccountKind } from "./account-mode.ts";
import type { PerpAccount } from "./info.ts";
import type { MarginTier } from "./market.ts";

/** The scope of a move that is every price at once. */
export const ALL = "all";
/** The class of a market nobody filed: it still counts, under its own name. */
export const UNFILED = "other";
/** The stress test's moves, as fractions of the price: each down and up. */
export const STRESS_STEPS = [0.05, 0.1, 0.2] as const;
/** A first liquidation within the stress test's largest move is worth watching. */
export const RISK_WATCH = STRESS_STEPS[STRESS_STEPS.length - 1];
/** The furthest move a first liquidation is looked for: a price to zero, or doubled. */
export const BREAK_REACH = 1;
/**
 * Spot tokens that are dollars, never exposure: the day limit's stablecoins (`day-limit.ts` `DAY_STABLES`, a test holds
 * the two the same) — kept here, since that module reaches the ticket's signing and a page reaches this one.
 */
export const RISK_DOLLARS: ReadonlySet<string> = new Set(["USDC", "USDH", "USDE", "USDT0", "USDT"]);
/** Nearer its liquidation than this share of the mark, a position is near it: the account read's 5 % (`lib/reads/account.ts` `LIQUIDATION_ALARM`, the bot's default alarm). */
export const RISK_ALARM = 0.05;

export type RiskMode = "standard" | "unified" | "portfolio";
export type RiskState = "none" | "clear" | "watch" | "near" | "ratio" | "partial";

/** A position as the risk counts it: `verdicts.ts` `RiskPositionInput`'s fields by the same names, its class and margin. */
export type RiskPerpInput = Readonly<{
  coin: string;
  /** Signed coins: above zero long, below zero short. */
  size: number;
  mark: number | null;
  oracle: number | null;
  /** Hyperliquid's own liquidation price for it; null — none (never liquidated on this margin) or not said. */
  liquidation: number | null;
  marginMode: "isolated" | "cross";
  /** The money a cross position shares with the others: its dex's cross account, or a unified account's one balance. */
  pool: string;
  maxLeverage: number;
  tiers: readonly MarginTier[] | null;
  /** This hour's funding rate, a fraction: positive — longs pay shorts; null — not known. */
  funding: number | null;
  /** The class of its market (RXN's: crypto, stocks, indices, commodities, fx …); null — nobody filed it. */
  cls: string | null;
  /** The margin it holds (`marginUsed`): an isolated position's own. */
  margin: number | null;
  /** Whether its market's terms were read (its tiers, its maximum leverage): without them a cross pool's maintenance under a move is not said. */
  terms?: boolean;
}>;

/** A spot token held: its value now in dollars and its class. */
export type RiskSpotInput = Readonly<{ coin: string; usd: number; cls: string | null }>;

/** A pool of cross margin and what it may lose before its cross positions are liquidated; null — not known. */
export type RiskPoolInput = Readonly<{ pool: string; headroom: number | null }>;

export type RiskInput = Readonly<{
  mode: RiskMode;
  /** The whole account's value — perps and spot — what a move is weighed against; null — not known. */
  accountValue: number | null;
  positions: readonly RiskPerpInput[];
  spot: readonly RiskSpotInput[];
  pools: readonly RiskPoolInput[];
  /**
   * Whether every venue the account may hold positions on was read; false — a venue (or the list of venues) did not
   * answer, so what was not read is never taken for none: the state is `partial` where it would say `clear` or `none`.
   */
  complete?: boolean;
}>;

/* ----------------------------------------------------------------------------------------------- the reads -- */

/** A market's terms now, as its dex's `metaAndAssetCtxs` gives them (`dexes.ts` `DexMarket` has every field). */
export type RiskMarket = Readonly<{ mark: number | null; oracle: number | null; maxLeverage: number; tiers: readonly MarginTier[] | null; fundingHourly: number | null }>;

export type RiskReads = Readonly<{
  /** `userAbstraction` as `account-mode.ts` `parseAccountKind` reads it. Another word is margined as standard. */
  mode: AccountKind | "other";
  /** Every dex's `clearinghouseState` (`info.ts` `parseAccount`): «» — Hyperliquid's own. A unified account's dex keeps its positions there. */
  accounts: Readonly<Record<string, PerpAccount>>;
  /** Unified: each dex's margin token (`collateralToken` of its meta; Hyperliquid's own is USDC, 0). */
  collateral?: ReadonlyMap<string, number>;
  /** Unified: what Hyperliquid leaves of each token after every isolated margin and every dex's cross maintenance (`parseAvailable`). */
  available?: ReadonlyMap<number, number> | null;
  /** Every market's terms by its coin («xyz:TSLA» for HIP-3); null — not read. */
  marketOf: (coin: string) => RiskMarket | null;
  /** The class each market is filed under; null — nobody filed it. */
  classOf: (coin: string) => string | null;
  /** The spot tokens held, with their value in dollars (null — no price) and class. */
  spot?: readonly Readonly<{ coin: string; usd: number | null; cls: string | null }>[];
  /** The account's value when the caller knows it better; otherwise every dex's value and the spot tokens'. */
  accountValue?: number | null;
  /** Whether every venue was read (`RiskInput.complete`); unsaid — it was. */
  complete?: boolean;
}>;

const finite = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n);
const positive = (n: number | null | undefined): n is number => finite(n) && n > 0;

/** `tokenToAvailableAfterMaintenance` of `spotClearinghouseState`: each token and what is left of it; null — not that shape. */
export function parseAvailable(body: unknown): ReadonlyMap<number, number> | null {
  const pairs = body && typeof body === "object" ? (body as { tokenToAvailableAfterMaintenance?: unknown }).tokenToAvailableAfterMaintenance : undefined;
  if (pairs === undefined) return new Map();
  if (!Array.isArray(pairs)) return null;
  const out = new Map<number, number>();
  for (const pair of pairs as unknown[]) {
    const token = Number(Array.isArray(pair) ? pair[0] : Number.NaN);
    const value = Number(Array.isArray(pair) ? pair[1] : Number.NaN);
    if (!Number.isSafeInteger(token) || token < 0 || !Number.isFinite(value)) return null;
    out.set(token, value);
  }
  return out;
}

/**
 * What a dex's cross account may lose before its cross positions are liquidated: its cross value less the maintenance
 * they need (`crossMarginSummary` less `crossMaintenanceMarginUsed`); null — either not said. The terminal's store weighs a
 * unified account's dex by its token's balance already, so there it is what Hyperliquid leaves of that token.
 */
export function crossHeadroom(account: Pick<PerpAccount, "crossValue" | "crossMaintenance">): number | null {
  return finite(account.crossValue) && finite(account.crossMaintenance) ? account.crossValue - account.crossMaintenance : null;
}

/** The pool a cross position of `dex` draws on: a unified account's margin token, a standard account's dex. */
export function poolOf(mode: RiskMode, dex: string, collateral?: ReadonlyMap<string, number>): string {
  if (mode !== "unified") return `dex:${dex}`;
  const token = collateral?.get(dex) ?? (dex === "" ? 0 : null);
  return token === null ? `dex:${dex}` : `token:${token}`;
}

/** The dex of a coin: «xyz» of «xyz:TSLA», «» of «BTC». */
const dexOf = (coin: string): string => (coin.indexOf(":") > 0 ? coin.slice(0, coin.indexOf(":")) : "");

/**
 * A public account's risk input from Hyperliquid's own answers: each dex's positions with their market's terms and
 * class, the pools of cross margin with their headroom, the spot tokens. A unified token's headroom is what Hyperliquid
 * leaves of it; a standard dex's, its cross value less its cross maintenance. A position whose market was not read
 * counts its own value and liquidation and nothing it would need of its market: its funding is not known, and neither is
 * what its pool keeps under a move (`terms`: false) — never a guess on either side.
 */
export function riskInputOf(reads: RiskReads): RiskInput {
  const mode: RiskMode = reads.mode === "unified" ? "unified" : reads.mode === "portfolio" ? "portfolio" : "standard";
  const positions: RiskPerpInput[] = [];
  const pools = new Map<string, number | null>();
  for (const [dex, account] of Object.entries(reads.accounts)) {
    const pool = poolOf(mode, dex, reads.collateral);
    if (!pools.has(pool)) {
      /* A unified token's headroom is only Hyperliquid's own figure for it: a dex's state there says nothing of the money. */
      const token = pool.startsWith("token:") ? Number(pool.slice(6)) : null;
      const headroom = mode === "portfolio" ? null : mode === "unified" ? (token !== null ? (reads.available?.get(token) ?? null) : null) : crossHeadroom(account);
      pools.set(pool, headroom);
    }
    for (const p of account.positions) {
      if (p.size === 0) continue;
      const market = reads.marketOf(p.coin);
      const own = positive(p.value) ? p.value / Math.abs(p.size) : null;
      positions.push({
        coin: p.coin,
        size: p.size,
        mark: own ?? market?.mark ?? null,
        oracle: market?.oracle ?? null,
        /* Portfolio margin: Hyperliquid's docs give no liquidation price, so none is said, whatever a read carries. */
        liquidation: mode === "portfolio" ? null : p.liquidation,
        marginMode: p.leverage?.type === "cross" ? "cross" : "isolated",
        pool,
        maxLeverage: market?.maxLeverage ?? 1,
        tiers: market?.tiers ?? null,
        funding: market?.fundingHourly ?? null,
        cls: reads.classOf(p.coin),
        margin: p.margin,
        terms: market !== null,
      });
    }
  }
  /* A pool no cross position draws on says nothing of risk. */
  const used = new Set(positions.filter((p) => p.marginMode === "cross").map((p) => p.pool));
  const spot = (reads.spot ?? []).filter((t) => positive(t.usd) && !RISK_DOLLARS.has(t.coin.toUpperCase())).map((t) => ({ coin: t.coin, usd: t.usd!, cls: t.cls }));
  const spotUsd = (reads.spot ?? []).reduce((sum, t) => sum + (finite(t.usd) ? t.usd : 0), 0);
  const perpsUsd = Object.values(reads.accounts).reduce((sum, a) => sum + a.accountValue, 0);
  /* A unified or portfolio-margin account's money is its spot (the positions' PnL already in it): the dex states' own figures are not its value. */
  const accountValue = reads.accountValue !== undefined ? reads.accountValue : mode === "standard" ? perpsUsd + spotUsd : reads.spot === undefined ? null : spotUsd;
  return { mode, accountValue, positions, spot, pools: [...pools].filter(([pool]) => used.has(pool)).map(([pool, headroom]) => ({ pool, headroom })), complete: reads.complete ?? true };
}

/* ------------------------------------------------------------------------------------------- maintenance -- */

/**
 * The maintenance margin a position of this value needs (trading/margin-tiers): half the initial margin at each tier's
 * maximum leverage, the part of the value in each tier at that tier's rate — Hyperliquid's `notional · rate −
 * deduction`, whose deduction makes the steps continuous. Below the first tier's bound and without a table, the first
 * rate (`market.ts` `maxLeverageAt` reads it so).
 */
export function maintenanceAt(notional: number, marketMax: number, tiers: readonly MarginTier[] | null | undefined): number {
  if (!positive(notional)) return 0;
  const steps = tiers && tiers.length > 0 ? [...tiers].sort((a, b) => a.lowerBound - b.lowerBound) : [{ lowerBound: 0, maxLeverage: marketMax }];
  let total = 0;
  for (let i = 0; i < steps.length; i += 1) {
    const from = i === 0 ? 0 : steps[i]!.lowerBound;
    const to = i + 1 < steps.length ? steps[i + 1]!.lowerBound : Number.POSITIVE_INFINITY;
    if (notional <= from) break;
    total += (Math.min(notional, to) - from) / (2 * Math.max(1, steps[i]!.maxLeverage));
  }
  return total;
}

/* ------------------------------------------------------------------------------------------------ stress -- */

export type StressPool = Readonly<{
  pool: string;
  /** What it may lose now before its cross positions are liquidated, and after the move; null — not known. */
  headroom: number | null;
  after: number | null;
  /** Whether it holds after the move; null — not known. */
  holds: boolean | null;
}>;

export type Stress = Readonly<{
  /** `ALL` or a class. */
  scope: string;
  /** The move, a signed fraction of the price: −0.1 — ten percent down. */
  move: number;
  /** What the account's value changes by at the moved prices: positions and spot tokens. */
  changeUsd: number;
  /** The change over the account's value now; null — the value not known or not above zero. */
  share: number | null;
  /** The account's value at the moved prices; null — its value now not known or not above zero (nothing to move from). */
  valueAfter: number | null;
  /** The positions liquidated at the moved prices — an isolated one past its price, every cross one of a pool that does not hold. */
  liquidated: readonly string[];
  /** The positions whose fate is not said: a pool of unknown headroom, portfolio margin. */
  unsaid: readonly string[];
  pools: readonly StressPool[];
}>;

const hits = (scope: string, cls: string | null) => scope === ALL || (cls ?? UNFILED) === scope;
const sideOf = (size: number) => (size > 0 ? 1 : -1);
const notionalOf = (p: RiskPerpInput): number | null => (positive(p.mark) ? Math.abs(p.size) * p.mark : null);

/** What a move of `scope`'s prices by `move` does: the account's value after, which pools hold and what is liquidated. */
export function stressOf(input: RiskInput, scope: string, move: number): Stress {
  if (!finite(move) || move <= -1) throw new Error("A move is a fraction of the price above −1.");
  let changeUsd = 0;
  for (const p of input.positions) {
    const n = notionalOf(p);
    if (n !== null && hits(scope, p.cls)) changeUsd += sideOf(p.size) * n * move;
  }
  for (const t of input.spot) if (hits(scope, t.cls)) changeUsd += t.usd * move;

  const liquidated = new Set<string>();
  const unsaid = new Set<string>();
  if (input.mode === "portfolio") {
    for (const p of input.positions) if (hits(scope, p.cls)) unsaid.add(p.coin);
  }
  const pools: StressPool[] = [];
  for (const { pool, headroom } of input.mode === "portfolio" ? [] : input.pools) {
    const cross = input.positions.filter((p) => p.marginMode === "cross" && p.pool === pool);
    let after = headroom;
    let touched = false;
    for (const p of cross) {
      const n = notionalOf(p);
      if (!hits(scope, p.cls)) continue;
      touched = true;
      if (n === null || p.terms === false) {
        after = null;
        continue;
      }
      const moved = n * (1 + move);
      const need = maintenanceAt(moved, p.maxLeverage, p.tiers) - maintenanceAt(n, p.maxLeverage, p.tiers);
      if (after !== null) after += sideOf(p.size) * n * move - need;
    }
    const holds = after === null ? null : after >= 0;
    pools.push({ pool, headroom, after, holds });
    /* The cross positions of a pool go together: the ones the move did not touch with the ones it did. */
    if (holds === false) for (const p of cross) liquidated.add(p.coin);
    else if (holds === null && touched) for (const p of cross) unsaid.add(p.coin);
  }
  if (input.mode !== "portfolio") {
    for (const p of input.positions) {
      if (p.marginMode !== "isolated" || !hits(scope, p.cls)) continue;
      if (!positive(p.mark)) {
        unsaid.add(p.coin);
        continue;
      }
      const price = p.mark * (1 + move);
      if (positive(p.liquidation) && (p.size > 0 ? price <= p.liquidation : price >= p.liquidation)) liquidated.add(p.coin);
    }
  }
  for (const coin of liquidated) unsaid.delete(coin);
  const value = positive(input.accountValue) ? input.accountValue : null;
  return {
    scope,
    move,
    changeUsd,
    share: value !== null ? changeUsd / value : null,
    valueAfter: value !== null ? value + changeUsd : null,
    liquidated: [...liquidated],
    unsaid: [...unsaid],
    pools,
  };
}

/* ------------------------------------------------------------------------------------- the first liquidation -- */

export type Break = Readonly<{
  scope: string;
  /** −1 — prices fall; 1 — they rise. */
  direction: -1 | 1;
  /** The smallest move of `scope`'s prices that liquidates anything, signed; null — none within `BREAK_REACH`, or not said. */
  move: number | null;
  /** What it liquidates first. */
  coins: readonly string[];
}>;

/** The scan's step: a move found to within it, then narrowed to a hundredth of a basis point. */
const SCAN = 0.002;
/** Two counts of one move closer than this (a tenth of a percent) are the same move. */
const SAME_MOVE = 0.001;

/**
 * The smallest move of `scope`'s prices, down or up, that liquidates anything — a scan outward from no move, then
 * narrowed by halves: a move that holds and one that does not, a basis point apart and closer. Already liquidated
 * now — 0. Portfolio margin, or nothing whose fate can be said — none.
 */
export function breakOf(input: RiskInput, scope: string, direction: -1 | 1): Break {
  const none = { scope, direction, move: null, coins: [] };
  if (input.mode === "portfolio") return none;
  const fails = (m: number) => stressOf(input, scope, direction * m).liquidated;
  const now = fails(0);
  if (now.length > 0) return { scope, direction, move: 0, coins: now };
  const reach = direction < 0 ? BREAK_REACH - 1e-6 : BREAK_REACH;
  let held = 0;
  for (let m = SCAN; m <= reach + 1e-12; m = Math.min(reach, m + SCAN)) {
    if (fails(m).length > 0) {
      let lost = m;
      while (lost - held > 1e-6) {
        const mid = (held + lost) / 2;
        if (fails(mid).length > 0) lost = mid;
        else held = mid;
      }
      return { scope, direction, move: direction * lost, coins: fails(lost) };
    }
    held = m;
    if (m >= reach) break;
  }
  return none;
}

/* ----------------------------------------------------------------------------------------------- the account -- */

/** A position as the screen shows it: `verdicts.ts` `RiskPosition`'s figures by the same names, and its class and dex. */
export type RiskRow = Readonly<{
  coin: string;
  side: "long" | "short";
  coins: number;
  marginMode: "isolated" | "cross";
  pool: string;
  /** Its value at the mark. */
  notional: number | null;
  mark: number | null;
  liquidation: number | null;
  /** How far the mark may move against it before its liquidation, a fraction of the mark; null without a liquidation. */
  distance: number | null;
  /** This hour's funding on it: above zero — it pays; null — not known. */
  fundingHourlyUsd: number | null;
  /** This hour's funding for a day. */
  fundingDailyUsd: number | null;
  /** Nearer its liquidation than the alarm. */
  near: boolean;
  /** Its class; `UNFILED` when nobody filed it. */
  cls: string;
  /** Its dex: «» — Hyperliquid's own. */
  dex: string;
}>;

/** Funding on it this hour: the rate on its value at the oracle (the mark without one) — a long pays a positive rate. */
function fundingHourlyOf(p: RiskPerpInput): number | null {
  const price = positive(p.oracle) ? p.oracle : p.mark;
  const coins = Math.abs(p.size);
  if (!finite(p.funding) || !positive(coins) || !positive(price)) return null;
  return coins * price * (p.size > 0 ? p.funding : -p.funding);
}

/** One position as the screen shows it: its value, its distance to Hyperliquid's liquidation price, its funding. */
export function riskRowOf(p: RiskPerpInput, alarm: number = RISK_ALARM): RiskRow {
  const side = p.size > 0 ? "long" : "short";
  const coins = Math.abs(p.size);
  const mark = positive(p.mark) ? p.mark : null;
  const liquidation = positive(p.liquidation) ? p.liquidation : null;
  const distance = liquidation !== null && mark !== null ? Math.max(0, (sideOf(p.size) * (mark - liquidation)) / mark) : null;
  const fundingHourlyUsd = fundingHourlyOf(p);
  return { coin: p.coin, side, coins, marginMode: p.marginMode, pool: p.pool, notional: mark !== null ? coins * mark : null, mark, liquidation, distance, fundingHourlyUsd, fundingDailyUsd: fundingHourlyUsd === null ? null : fundingHourlyUsd * 24, near: distance !== null && distance < alarm, cls: p.cls ?? UNFILED, dex: dexOf(p.coin) };
}

export type ClassRow = Readonly<{
  cls: string;
  positions: number;
  /** Long and short value at the mark, spot tokens among the long; net — long less short; gross — both. */
  long: number;
  short: number;
  net: number;
  gross: number;
  /** Its gross over the account's gross. */
  share: number;
  /** Its positions' funding a day at this hour's rates: above zero — paid; those not known left out, and counted. */
  fundingDailyUsd: number;
  fundingUnknown: number;
}>;

export type AccountRisk = Readonly<{
  mode: RiskMode;
  /**
   * `none` — no position; `ratio` — portfolio margin, liquidated by the account's ratio; `near` — a first liquidation
   * within the alarm; `watch` — within the stress test's largest move; `clear` — further, or none, and every position's
   * fate was counted; `partial` — it would be `clear` or `none`, but a venue was not read, or a position's fate under a move
   * cannot be counted (`unknown`): what was not read is never said to be clear.
   */
  state: RiskState;
  /**
   * The positions whose liquidation under a move cannot be counted — their pool's headroom or their market's terms not
   * read, no mark: within reach, not said either way. Empty — every one was counted (and on portfolio margin, where no
   * liquidation price is ever said).
   */
  unknown: readonly string[];
  /** The first liquidation: the smallest move of one position alone (its distance) or of a class or all together; null — none within reach, or not said. */
  room: Readonly<{ move: number; scope: string; coins: readonly string[]; by: "position" | "together" }> | null;
  /** Portfolio margin: the ratio past which the account can be liquidated; null otherwise. */
  ratio: number | null;
  alarm: number;
  accountValue: number | null;
  positions: readonly RiskRow[];
  classes: readonly ClassRow[];
  total: Readonly<{
    positions: number;
    long: number;
    short: number;
    net: number;
    gross: number;
    spotUsd: number;
    fundingDailyUsd: number;
    fundingUnknown: number;
    near: number;
    nearest: Readonly<{ coin: string; distance: number }> | null;
  }>;
  /** Every scope (all, then each class held) moved by every step, down then up. */
  stress: readonly Stress[];
  /** Every scope's first liquidation, down then up. */
  breaks: readonly Break[];
}>;

/**
 * The account's risk: its positions (`riskRowOf` — distance, funding), exposure by class, the stress test of every
 * scope and step, each scope's first liquidation, and one state for a chip. `alarm` — the distance under which a
 * position is near its liquidation (`RISK_ALARM`). `grid: false` — the stress grid is left empty: a chip that needs only
 * the state and the first liquidation does not count thirty moves it never shows.
 */
export function accountRisk(input: RiskInput, alarm: number = RISK_ALARM, options: Readonly<{ grid?: boolean }> = {}): AccountRisk {
  const positions: RiskRow[] = input.positions.filter((p) => p.size !== 0).map((p) => riskRowOf(p, alarm));
  const known = positions.filter((p) => p.fundingHourlyUsd !== null);
  const fundingHourlyUsd = known.reduce((sum, p) => sum + p.fundingHourlyUsd!, 0);
  const nearest = positions.filter((p) => p.distance !== null).reduce<Readonly<{ coin: string; distance: number }> | null>((best, p) => (best === null || p.distance! < best.distance ? { coin: p.coin, distance: p.distance! } : best), null);

  const byClass = new Map<string, { positions: number; long: number; short: number; funding: number; unknown: number }>();
  const bucket = (cls: string) => byClass.get(cls) ?? byClass.set(cls, { positions: 0, long: 0, short: 0, funding: 0, unknown: 0 }).get(cls)!;
  for (const p of positions) {
    const b = bucket(p.cls);
    b.positions += 1;
    if (p.notional !== null) (p.side === "long" ? (b.long += p.notional) : (b.short += p.notional));
    if (p.fundingDailyUsd === null) b.unknown += 1;
    else b.funding += p.fundingDailyUsd;
  }
  for (const t of input.spot) bucket(t.cls ?? UNFILED).long += t.usd;
  const gross = [...byClass.values()].reduce((sum, b) => sum + b.long + b.short, 0);
  const classes: ClassRow[] = [...byClass]
    .map(([cls, b]) => ({ cls, positions: b.positions, long: b.long, short: b.short, net: b.long - b.short, gross: b.long + b.short, share: gross > 0 ? (b.long + b.short) / gross : 0, fundingDailyUsd: b.funding, fundingUnknown: b.unknown }))
    .sort((a, b) => b.gross - a.gross || a.cls.localeCompare(b.cls));

  const scopes = [ALL, ...classes.map((c) => c.cls)];
  const stress = options.grid === false ? [] : scopes.flatMap((scope) => [...STRESS_STEPS.map((s) => -s), ...STRESS_STEPS].map((move) => stressOf(input, scope, move)));
  const breaks = scopes.flatMap((scope) => ([-1, 1] as const).map((direction) => breakOf(input, scope, direction)));

  type Room = NonNullable<AccountRisk["room"]>;
  let room: Room | null = null;
  for (const p of positions) {
    if (p.distance === null) continue;
    const move = p.side === "long" ? -p.distance : p.distance;
    if (room === null || Math.abs(move) < Math.abs(room.move)) room = { move, scope: p.coin, coins: [p.coin], by: "position" };
  }
  for (const b of breaks) {
    if (b.move === null || (room !== null && Math.abs(b.move) >= Math.abs(room.move))) continue;
    /* One position alone in its scope is the same move as its own distance, counted two ways: said as the position's. */
    if (room?.by === "position" && b.coins.length === 1 && b.coins[0] === room.coins[0] && Math.abs(b.move - room.move) < SAME_MOVE) continue;
    room = { move: b.move, scope: b.scope, coins: b.coins, by: "together" };
  }

  /*
   * The positions whose fate a move cannot say (a pool of unknown headroom, a market's terms not read, no mark): looked for
   * at the furthest move either way, where every position is touched. Portfolio margin says no liquidation at all.
   */
  const unknown = input.mode === "portfolio" ? [] : [...new Set([...stressOf(input, ALL, -(BREAK_REACH - 1e-6)).unsaid, ...stressOf(input, ALL, BREAK_REACH).unsaid])];
  const seen: RiskState = positions.length === 0 ? "none" : input.mode === "portfolio" ? "ratio" : room === null ? "clear" : Math.abs(room.move) < alarm ? "near" : Math.abs(room.move) < RISK_WATCH ? "watch" : "clear";
  /*
   * What was not read is never taken for none: an account clear of what was read is not said to be clear — a venue not
   * read, or a position whose liquidation cannot be counted. `near` and `watch` stand: what was counted is so already.
   */
  const state: RiskState = (input.complete === false || unknown.length > 0) && (seen === "clear" || seen === "none") ? "partial" : seen;
  const long = classes.reduce((sum, c) => sum + c.long, 0);
  const short = classes.reduce((sum, c) => sum + c.short, 0);
  return {
    mode: input.mode,
    state,
    unknown,
    room,
    ratio: input.mode === "portfolio" ? PORTFOLIO_LIQUIDATION_RATIO : null,
    alarm,
    accountValue: input.accountValue,
    positions,
    classes,
    total: {
      positions: positions.length,
      long,
      short,
      net: long - short,
      gross,
      spotUsd: input.spot.reduce((sum, t) => sum + t.usd, 0),
      fundingDailyUsd: fundingHourlyUsd * 24,
      fundingUnknown: positions.length - known.length,
      near: positions.filter((p) => p.near).length,
      nearest,
    },
    stress,
    breaks,
  };
}

/** One scope's stress at one move, from the account's grid. */
export function stressAt(risk: AccountRisk, scope: string, move: number): Stress | null {
  return risk.stress.find((s) => s.scope === scope && Math.abs(s.move - move) < 1e-12) ?? null;
}
