/**
 * Hyperliquid's vaults on rxn.gg/earn: HLP — Hyperliquid's own vault — and the vaults its traders lead. What a
 * vault earned, how long a deposit stays locked, what a deposit or a withdrawal asks of the wallet. The page and the
 * reads only carry what this module says: no figure of a pool is worked out anywhere else.
 *
 * - **Yield** is what the vault earned over a window, chained step by step from Hyperliquid's own two lines of it
 *   (`vaultDetails` → `portfolio`): each step's PnL over the value the step started with, multiplied through. Money
 *   coming in or going out moves the value line but not the PnL line, so a big deposit is never read as a gain. A year
 *   is that window's growth × 365 ÷ its days, without compounding — what the last 30 days would make if they repeated,
 *   said as such: never a promise. A loss is said the same way, with its sign.
 * - **The leader's share.** A trader's vault pays its leader a share of the profit (`leaderCommission`, 10 % by
 *   Hyperliquid's rules); a depositor's figure is the vault's growth less it. A loss carries no share. HLP pays none.
 * - **Locks.** A deposit can leave HLP four days after it came in, a trader's vault one day after (Hyperliquid's docs);
 *   the venue says each deposit's own moment (`lockedUntilTimestamp`, `lockupUntil`), and that moment rules.
 * - **Deposit and withdraw** are one action, `vaultTransfer`: an L1 action of the account (fields `type`, `vaultAddress`,
 *   `isDeposit`, `usd` — dollars × 1e6 as a whole number, in that order, as Hyperliquid's Python SDK builds it). An L1
 *   action is signed under the `Exchange` domain with chain id 1337 (`VAULT_TRANSFER_SIGNING`), and a browser wallet
 *   signs typed data only for the chain it is on — none runs on 1337 — so the person's own wallet cannot sign it from a
 *   page. The one signer a page holds that Hyperliquid may take it from is the account's approved trading key; whether
 *   it does is a testnet question, and until it is answered the RXN trading key refuses it (`allow.ts` `NEVER`,
 *   `signing.ts`) and no button asks for it.
 * - **The vault's lock is one per person.** Each deposit moves the person's one `lockedUntilTimestamp` for that vault:
 *   a new deposit locks the whole sum again, the old money with it.
 *
 * Sources: https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/vaults (leader: 10 % of profit, at least 5 % of the
 * vault), …/hypercore/vaults/protocol-vaults (HLP: 4-day lock-up), …/hypercore/vaults/for-vault-depositors (1-day
 * lock-up), …/for-developers/api/exchange-endpoint#deposit-or-withdraw-from-a-vault, …/for-developers/api/info-endpoint
 * (#retrieve-details-for-a-vault, #retrieve-a-users-vault-deposits); hyperliquid-python-sdk `Exchange.vault_usd_transfer`
 * and its testnet example `basic_vault_transfer.py`.
 *
 * Pure: no fetch, no clock. Relative imports only: `node --test` imports this module directly.
 */

import { parseHistory, type History, type Series } from "./account-history.ts";
import { unstakeableNow, type Delegation, type StakeSummary } from "./stake.ts";

export const DAY_MS = 86_400_000;

/** HLP's lock-up: a deposit leaves four days after it came in. */
export const HLP_LOCK_DAYS = 4;
/** A trader's vault: one day. */
export const VAULT_LOCK_DAYS = 1;
/** The leader of a trader's vault takes this share of the profit. */
export const LEADER_PROFIT_SHARE = 0.1;
/** …and keeps at least this share of the vault. */
export const LEADER_MIN_SHARE = 0.05;

/** The window a yield is read over: Hyperliquid's own 30 days. */
export const YIELD_WINDOW = "month" as const;
/** A window shorter than a week says too little for a yearly figure. */
export const MIN_YIELD_DAYS = 7;

const ADDRESS = /^0x[0-9a-f]{40}$/;
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const addressOf = (value: unknown): string | null => {
  const a = typeof value === "string" ? value.toLowerCase() : "";
  return ADDRESS.test(a) ? a : null;
};

/* ----------------------------------------------------------------- yield -- */

export type Growth = Readonly<{
  /** The window's growth: 0.012 is +1.2 %. */
  growth: number;
  /** Days between the window's first and last sample. */
  days: number;
  /** The deepest fall of the chained line from a high before it, as a share of that high: zero or more. */
  deepestFall: number;
  /** The chained line itself, from 1: what a dollar in at the window's start was worth at each sample. */
  line: Series;
}>;

/**
 * The window's growth chained from its two lines: each step's PnL change over the value the step started with. A step
 * that starts empty (no money in the vault) earns nothing and is skipped. Null when fewer than two samples line up.
 */
export function chainedGrowth(value: Series, pnl: Series): Growth | null {
  const pnlAt = new Map(pnl.map(([at, v]) => [at, v]));
  const points = value.filter(([at]) => pnlAt.has(at));
  if (points.length < 2) return null;
  let worth = 1;
  let peak = 1;
  let deepestFall = 0;
  const line: (readonly [number, number])[] = [[points[0]![0], 1]];
  for (let i = 1; i < points.length; i += 1) {
    const [before, start] = points[i - 1]!;
    const [at] = points[i]!;
    if (start > 0) worth *= Math.max(0, 1 + (pnlAt.get(at)! - pnlAt.get(before)!) / start);
    line.push([at, worth]);
    peak = Math.max(peak, worth);
    deepestFall = Math.max(deepestFall, peak > 0 ? (peak - worth) / peak : 0);
  }
  return { growth: worth - 1, days: (points.at(-1)![0] - points[0]![0]) / DAY_MS, deepestFall, line };
}

/** A depositor's share of a growth: the leader's share comes off a gain; a loss is the depositor's whole. */
export const depositorGrowth = (growth: number, leaderCommission: number): number => (growth > 0 ? growth * (1 - Math.min(1, Math.max(0, leaderCommission))) : growth);

/** A window's growth as a year: × 365 ÷ days, no compounding. Null for a window under `MIN_YIELD_DAYS`. */
export const perYear = (growth: number, days: number): number | null => (days >= MIN_YIELD_DAYS ? (growth * 365) / days : null);

export type VaultYield = Readonly<{
  /** The depositor's growth over the window, the leader's share taken off. */
  window: number;
  /** The same as a year, as `perYear` says it; null for a short window. */
  year: number | null;
  days: number;
  deepestFall: number;
}>;

/** A vault's yield over Hyperliquid's 30 days, for its depositors. Null when the window does not line up. */
export function vaultYield(history: History, leaderCommission: number): VaultYield | null {
  const w = history[YIELD_WINDOW];
  const g = chainedGrowth(w.value, w.pnl);
  if (!g) return null;
  const window = depositorGrowth(g.growth, leaderCommission);
  return { window, year: perYear(window, g.days), days: g.days, deepestFall: g.deepestFall };
}

/* --------------------------------------------------------------- a vault -- */

export type Follower = Readonly<{
  /** The person's money in the vault now. */
  equity: number;
  /** What it made since it came in. */
  allTimePnl: number;
  /** The moment it may leave. */
  lockedUntil: number;
}>;

export type Vault = Readonly<{
  name: string;
  address: string;
  leader: string;
  /** The vault's money now: the newest point of its value line. */
  tvl: number;
  history: History;
  /** Hyperliquid's own yearly figure, as it says it — shown nowhere but kept for the reads' check. */
  apr: number | null;
  /** The leader's own share of the vault. */
  leaderFraction: number;
  /** The leader's share of the profit. */
  leaderCommission: number;
  followers: number;
  /** What can leave the vault at once without the leader closing positions. */
  maxWithdrawable: number;
  isClosed: boolean;
  allowDeposits: boolean;
  /** `normal` — a trader's vault; `parent` — HLP and its kind; `child` — a part of one. */
  relationship: "normal" | "parent" | "child";
  /** The first moment the vault's value line knows: its age. */
  since: number | null;
  /** The person's own place in it, when the read named them. */
  follower: Follower | null;
}>;

function followerOf(raw: unknown): Follower | null {
  const f = record(raw);
  const equity = num(f?.vaultEquity);
  const allTimePnl = num(f?.allTimePnl);
  const lockedUntil = num(f?.lockupUntil);
  return equity === null || allTimePnl === null || lockedUntil === null ? null : { equity, allTimePnl, lockedUntil };
}

/** `vaultDetails`, checked: anything not the venue's shape is null — never zeros. */
export function parseVault(raw: unknown): Vault | null {
  const v = record(raw);
  const address = addressOf(v?.vaultAddress);
  const leader = addressOf(v?.leader);
  const history = parseHistory(v?.portfolio);
  const leaderFraction = num(v?.leaderFraction);
  const leaderCommission = num(v?.leaderCommission);
  const relationship = record(v?.relationship)?.type;
  if (!v || typeof v.name !== "string" || !address || !leader || !history || leaderFraction === null || leaderCommission === null) return null;
  if (relationship !== "normal" && relationship !== "parent" && relationship !== "child") return null;
  if (typeof v.isClosed !== "boolean" || typeof v.allowDeposits !== "boolean") return null;
  const tvl = history.day.value.at(-1)?.[1] ?? history.allTime.value.at(-1)?.[1] ?? null;
  if (tvl === null) return null;
  return {
    name: v.name.trim().slice(0, 80),
    address,
    leader,
    tvl: Math.max(0, tvl),
    history,
    apr: num(v.apr),
    leaderFraction,
    leaderCommission,
    followers: Array.isArray(v.followers) ? v.followers.length : 0,
    maxWithdrawable: Math.max(0, num(v.maxWithdrawable) ?? 0),
    isClosed: v.isClosed,
    allowDeposits: v.allowDeposits,
    relationship,
    since: history.allTime.value[0]?.[0] ?? null,
    follower: v.followerState === null || v.followerState === undefined ? null : followerOf(v.followerState),
  };
}

/** Whether the vault takes money now. */
export const openForDeposits = (vault: Pick<Vault, "isClosed" | "allowDeposits">): boolean => vault.allowDeposits && !vault.isClosed;

/** A vault's lock in days: HLP's four, a trader's one. */
export const lockDaysOf = (vault: Pick<Vault, "relationship">): number => (vault.relationship === "parent" ? HLP_LOCK_DAYS : VAULT_LOCK_DAYS);

/* ------------------------------------------------------- traders' vaults -- */

/** What a trader's vault must show before the page ranks it: real money, a month of history, open, the leader's stake. */
export const TRADER_BAR = { minTvl: 100_000, minDays: 30 } as const;

export type TraderVault = Readonly<{ vault: Vault; yield: VaultYield }>;

/**
 * Traders' vaults as the page lists them: every one that clears `TRADER_BAR` — a trader's own vault (no HLP, no part of
 * one), open, with at least the leader's 5 %, money and a month behind it — the biggest first, whatever its last 30
 * days were. Ordered by size, never by result: a vault that lost money stands in the list exactly as one that made it.
 * The same order for a tie: the address.
 */
export function traderVaults(vaults: readonly Vault[], now: number, bar: Readonly<{ minTvl: number; minDays: number }> = TRADER_BAR): readonly TraderVault[] {
  const out: TraderVault[] = [];
  for (const vault of vaults) {
    if (vault.relationship !== "normal" || !openForDeposits(vault)) continue;
    if (vault.leaderFraction < LEADER_MIN_SHARE || vault.tvl < bar.minTvl) continue;
    if (vault.since === null || now - vault.since < bar.minDays * DAY_MS) continue;
    const y = vaultYield(vault.history, vault.leaderCommission);
    if (!y || y.year === null) continue;
    out.push({ vault, yield: y });
  }
  return out.sort((a, b) => b.vault.tvl - a.vault.tvl || a.vault.address.localeCompare(b.vault.address));
}

export type TraderVaultsSummary = Readonly<{
  /** How many vaults are listed. */
  count: number;
  /** How many made money for their depositors over the last 30 days. */
  gained: number;
  /** The middle vault's last 30 days for a depositor, the leader's share off — not a year: a month of one trader is no rate. */
  median: number;
}>;

/** What the listed vaults did over the last 30 days, in one line: the median and how many gained. Null for none. */
export function traderVaultsSummary(listed: readonly TraderVault[]): TraderVaultsSummary | null {
  if (!listed.length) return null;
  const windows = listed.map((v) => v.yield.window).sort((a, b) => a - b);
  const mid = Math.floor(windows.length / 2);
  const median = windows.length % 2 ? windows[mid]! : (windows[mid - 1]! + windows[mid]!) / 2;
  return { count: listed.length, gained: windows.filter((w) => w > 0).length, median };
}

/* ------------------------------------------------------------------ risk -- */

export type RiskWord = "low" | "medium" | "high";

/**
 * A pool's risk in one word — the same word on its card and wherever else the pool is named:
 * - HLP (medium): it makes markets and takes over liquidations — a sharp move can cost it, and money leaves only four
 *   days after the latest deposit;
 * - staking HYPE (medium): no market trades the stake, but it is HYPE — its dollar worth moves with HYPE's price, a
 *   jailed validator earns nothing, and leaving takes a day off the validator and seven more in Hyperliquid's queue,
 *   while the price keeps moving;
 * - a trader's vault (high): one person trading with leverage; what it made last month says nothing of the next.
 */
export const POOL_RISK = { hlp: "medium", stake: "medium", vaults: "high" } as const satisfies Readonly<Record<string, RiskWord>>;

/* ---------------------------------------------------- the person's money -- */

export type Deposit = Readonly<{ vault: string; equity: number; lockedUntil: number }>;

/** `userVaultEquities`, checked: each vault's equity and when it may leave. Null when not that shape. */
export function parseDeposits(raw: unknown): readonly Deposit[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Deposit[] = [];
  for (const row of raw) {
    const r = record(row);
    const vault = addressOf(r?.vaultAddress);
    const equity = num(r?.equity);
    const lockedUntil = num(r?.lockedUntilTimestamp);
    if (!vault || equity === null || lockedUntil === null) return null;
    out.push({ vault, equity: Math.max(0, equity), lockedUntil });
  }
  return out;
}

/** Whether a deposit may leave at `now`. */
export const unlocked = (lockedUntil: number, now: number): boolean => lockedUntil <= now;

/* ------------------------------------------------------- deposit, withdraw -- */

/** Cents as the wire's whole micro-dollars: `usd` is dollars × 1e6. */
export const microsOf = (cents: number): number => cents * 10_000;

export type VaultTransfer = Readonly<{ type: "vaultTransfer"; vaultAddress: string; isDeposit: boolean; usd: number }>;

/**
 * How `vaultTransfer` is signed: an L1 action, under the `Exchange` domain on chain id 1337 (`signing.ts` `l1TypedData`;
 * the TypeScript SDK's `vaultTransfer` — «Signing: L1 Action»). A browser wallet refuses typed data for a chain it is
 * not on, so only a key the page holds could sign it; staking's three actions are signed by the wallet on its own chain
 * (`stake.ts`).
 */
export const VAULT_TRANSFER_SIGNING = { kind: "l1", domain: "Exchange", chainId: 1337 } as const;

/** The `vaultTransfer` action, in the SDK's field order (the order its msgpack bytes, and so its hash, are made in). */
export function vaultTransferAction(input: Readonly<{ vault: string; deposit: boolean; cents: number }>): VaultTransfer {
  const vault = addressOf(input.vault);
  if (!vault) throw new Error("A vault transfer names a vault: 0x and 40 hex digits.");
  if (!Number.isSafeInteger(input.cents) || input.cents <= 0) throw new Error("A vault transfer moves whole cents, more than none.");
  return { type: "vaultTransfer", vaultAddress: vault, isDeposit: input.deposit, usd: microsOf(input.cents) };
}

/**
 * Why a transfer cannot go, or null when it can:
 * - `closed` — the vault takes no deposits now;
 * - `balance` — more than the account has free (a deposit) or than the person has in the vault (a withdrawal);
 * - `locked` — the deposit's lock has not run out yet;
 * - `vault` — more than the vault can pay out at once: the leader must close positions first;
 * - `unread` — what it rests on was not read.
 */
export type TransferProblem = "closed" | "balance" | "locked" | "vault" | "unread";

export function depositProblem(cents: number, input: Readonly<{ free: number | null; vault: Pick<Vault, "isClosed" | "allowDeposits"> | null }>): TransferProblem | null {
  if (!input.vault || input.free === null) return "unread";
  if (!openForDeposits(input.vault)) return "closed";
  return cents <= Math.floor(Math.round(input.free * 1e8) / 1e6) ? null : "balance";
}

export function withdrawProblem(cents: number, input: Readonly<{ deposit: Deposit | null; maxWithdrawable: number | null; now: number }>): TransferProblem | null {
  if (!input.deposit || input.maxWithdrawable === null) return "unread";
  if (!unlocked(input.deposit.lockedUntil, input.now)) return "locked";
  if (cents > Math.floor(Math.round(input.deposit.equity * 1e8) / 1e6)) return "balance";
  return cents > Math.floor(Math.round(input.maxWithdrawable * 1e8) / 1e6) ? "vault" : null;
}

/* ------------------------------------------------------------ the tiles -- */

export type EarnTiles = Readonly<{
  /** The person's money in Earn now: the vaults' equity, and every HYPE in staking at its price. */
  deposits: number;
  /** What it made: each vault's all-time PnL for the person, and the staking rewards at today's price. */
  earned: number;
  /** What can start leaving now: vault money past its lock, and HYPE that can leave staking (it arrives seven days later). */
  withdrawNow: number;
  /** A part was not read (a vault's own figures, HYPE's price): the tiles say less than there is, and the page says so. */
  partial: boolean;
}>;

/**
 * The page's three tiles from the person's reads. A part not read is left out and marks the tiles partial — never
 * counted as zero without saying so. Staked HYPE is valued at `hypePrice`; without one it is left out.
 */
export function earnTiles(input: Readonly<{
  deposits: readonly Deposit[];
  /** Each deposit's vault as read with the person named (`vaultDetails` with `user`): their PnL there. */
  followers: ReadonlyMap<string, Follower | null>;
  stake: StakeSummary | null;
  delegations: readonly Delegation[] | null;
  rewardsHype: number | null;
  hypePrice: number | null;
  now: number;
}>): EarnTiles {
  let deposits = 0;
  let earned = 0;
  let withdrawNow = 0;
  let partial = false;
  for (const d of input.deposits) {
    deposits += d.equity;
    if (unlocked(d.lockedUntil, input.now)) withdrawNow += d.equity;
    const follower = input.followers.get(d.vault);
    if (follower) earned += follower.allTimePnl;
    else partial = true;
  }
  const staked = input.stake ? input.stake.delegated + input.stake.undelegated + input.stake.pending : 0;
  const price = input.hypePrice !== null && Number.isFinite(input.hypePrice) && input.hypePrice > 0 ? input.hypePrice : null;
  if (!input.stake || !input.delegations || input.rewardsHype === null) partial = true;
  if (input.stake && (staked > 0 || (input.rewardsHype ?? 0) > 0)) {
    if (price === null) partial = true;
    else {
      deposits += staked * price;
      earned += (input.rewardsHype ?? 0) * price;
      if (input.delegations) withdrawNow += unstakeableNow(input.stake, input.delegations, input.now) * price;
    }
  }
  return { deposits, earned, withdrawNow, partial };
}
