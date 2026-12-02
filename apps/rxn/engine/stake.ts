/**
 * Staking HYPE on rxn.gg/earn: backing one of the validators that run Hyperliquid, for rewards in HYPE.
 *
 * - **The rate.** Hyperliquid sets the yearly reward rate from how much HYPE is staked: inversely proportional to the
 *   square root of the total, about 2.37 % a year at 400 million staked (its docs, «Staking»). So the rate here is
 *   2.37 % × √(400 000 000 ÷ staked), the total read from Hyperliquid's own validator list. A validator keeps its
 *   commission of what its delegators earn: a delegator's rate is that less the commission. The page says the rate after
 *   a typical validator's commission — the median among the active ones not jailed — and names both parts.
 * - **Rewards** accrue every minute, are paid each day, and are delegated again to the same validator (compounded).
 *   A jailed validator earns nothing for its delegators while jailed.
 * - **Locks.** A delegation stays with its validator at least a day (`lockedUntilTimestamp`); HYPE leaving staking for
 *   the spot balance waits seven days in Hyperliquid's queue, and an account has at most five withdrawals in that queue
 *   at once (`MAX_PENDING_WITHDRAWALS`, `delegatorSummary.nPendingWithdrawals`).
 * - **Two steps each way.** Staking is `cDeposit` (spot → the account's staking balance, undelegated) then
 *   `tokenDelegate` (that balance → a validator); leaving is `tokenDelegate` with `isUndelegate` then `cWithdraw`. Each
 *   is its own signature, so the first can land and the second not (the wallet closed, the page left): the HYPE then
 *   waits undelegated in staking, earning nothing. The plans (`stakePlan`, `unstakePlan`) start from what is there —
 *   undelegated HYPE is delegated before any more comes from spot, and is queued out before any delegation is undone.
 * - **Three actions, all signed by the person's wallet** as EIP-712 under `HyperliquidSignTransaction`: `cDeposit`
 *   (spot → staking), `tokenDelegate` (to a validator, or back with `isUndelegate`), `cWithdraw` (staking → spot, the
 *   seven-day queue). `wei` is HYPE × 1e8 as a whole number. The types and their field order are the SDKs': the Python
 *   SDK's `TOKEN_DELEGATE_TYPES` and the TypeScript SDK's `CDepositTypes` and `CWithdrawTypes`. The RXN trading key
 *   never signs any of them (`allow.ts`, `signing.ts`).
 *
 * Sources: https://hyperliquid.gitbook.io/hyperliquid-docs/hypercore/staking;
 * …/for-developers/api/exchange-endpoint (#deposit-into-staking, #withdraw-from-staking,
 * #delegate-or-undelegate-stake-from-validator); …/for-developers/api/info-endpoint#query-a-users-staking-delegations;
 * hyperliquid-python-sdk `Info.user_staking_summary`, `Info.user_staking_delegations`, `Info.user_staking_rewards`.
 *
 * Pure: no fetch, no clock. Relative imports only: `node --test` imports this module directly.
 */

/** What Hyperliquid's own signatures call the network; the same words as `signing.ts`, kept here so a page reaching these figures reaches nothing of signing. */
export type HyperliquidChain = "Mainnet" | "Testnet";
type Hex = `0x${string}`;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export const DAY_MS = 86_400_000;

/** HYPE's whole units on the wire: `wei` is HYPE × 1e8. */
export const HYPE_DECIMALS = 8;
const WEI_PER_HYPE = 10 ** HYPE_DECIMALS;
/** All the HYPE there will ever be: a total staked above it is not a read of HYPE. */
export const HYPE_SUPPLY = 1_000_000_000;

/** A delegation stays with its validator at least this long. */
export const DELEGATION_LOCK_DAYS = 1;
/** HYPE leaving staking waits this long before it reaches the spot balance. */
export const UNSTAKE_QUEUE_DAYS = 7;
/** An account has at most this many withdrawals from staking waiting in the queue at once. */
export const MAX_PENDING_WITHDRAWALS = 5;

/** The rate Hyperliquid names for one total: 2.37 % a year at 400 million HYPE staked. */
export const RATE_ANCHOR = { staked: 400_000_000, rate: 0.0237 } as const;

/** The yearly reward rate at a total staked: inversely proportional to its square root. Null for no stake. */
export const stakingRate = (stakedHype: number): number | null => (Number.isFinite(stakedHype) && stakedHype > 0 ? RATE_ANCHOR.rate * Math.sqrt(RATE_ANCHOR.staked / stakedHype) : null);

/** A delegator's rate with a validator: the rate less its commission. */
export const delegatorRate = (rate: number, commission: number): number => rate * (1 - Math.min(1, Math.max(0, commission)));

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

/* ------------------------------------------------------------ validators -- */

export type Validator = Readonly<{
  address: string;
  name: string;
  /** HYPE staked with it. */
  stake: number;
  isJailed: boolean;
  isActive: boolean;
  /** Its share of its delegators' rewards: 0.05 is 5 %. */
  commission: number;
  /** The share of the last 30 days it was up; null when not said. */
  uptime: number | null;
}>;

/**
 * `validatorSummaries`, checked. `stake` comes as a whole number of the token's smallest units (HYPE × 1e8); a list
 * whose total would be more HYPE than exists is not that, and is no read. Null — not the venue's shape.
 */
export function parseValidators(raw: unknown): readonly Validator[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Validator[] = [];
  for (const row of raw) {
    const v = record(row);
    const address = addressOf(v?.validator);
    const wei = num(v?.stake);
    const commission = num(v?.commission);
    if (!v || !address || wei === null || wei < 0 || commission === null || commission < 0 || commission > 1) return null;
    if (typeof v.isJailed !== "boolean" || typeof v.isActive !== "boolean") return null;
    const month = Array.isArray(v.stats) ? v.stats.find((s) => Array.isArray(s) && s[0] === "month") : undefined;
    const uptime = Array.isArray(month) ? num(record(month[1])?.uptimeFraction) : null;
    out.push({ address, name: typeof v.name === "string" ? v.name.trim().slice(0, 60) : "", stake: wei / WEI_PER_HYPE, isJailed: v.isJailed, isActive: v.isActive, commission, uptime });
  }
  const total = out.reduce((sum, v) => sum + v.stake, 0);
  return total > HYPE_SUPPLY ? null : out;
}

/** The validators a person can back and earn with: active, not jailed. */
export const earningValidators = (validators: readonly Validator[]): readonly Validator[] => validators.filter((v) => v.isActive && !v.isJailed);

const median = (values: readonly number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

export type StakeYield = Readonly<{
  /** HYPE staked in all. */
  staked: number;
  /** Hyperliquid's rate at that total, before any commission. */
  rate: number;
  /** The median commission of the validators a person can back. */
  commission: number;
  /** A delegator's rate at that commission. */
  year: number;
  /** How many validators a person can back. */
  validators: number;
}>;

/** What staking pays now, from the validator list. Null when no validator can be backed or the total is not read. */
export function stakeYield(validators: readonly Validator[]): StakeYield | null {
  const staked = validators.reduce((sum, v) => sum + v.stake, 0);
  const rate = stakingRate(staked);
  const earning = earningValidators(validators);
  const commission = median(earning.map((v) => v.commission));
  if (rate === null || commission === null) return null;
  return { staked, rate, commission, year: delegatorRate(rate, commission), validators: earning.length };
}

/* ---------------------------------------------------- the person's stake -- */

export type StakeSummary = Readonly<{
  /** HYPE delegated to validators. */
  delegated: number;
  /** HYPE in staking, not delegated: it can start the queue to spot now. */
  undelegated: number;
  /** HYPE in the seven-day queue to spot. */
  pending: number;
  /** How many withdrawals wait in that queue: at most `MAX_PENDING_WITHDRAWALS`. */
  pendingWithdrawals: number;
}>;

/** `delegatorSummary`, checked. Null — not that shape. */
export function parseStakeSummary(raw: unknown): StakeSummary | null {
  const s = record(raw);
  const delegated = num(s?.delegated);
  const undelegated = num(s?.undelegated);
  const pending = num(s?.totalPendingWithdrawal);
  const pendingWithdrawals = num(s?.nPendingWithdrawals);
  if (delegated === null || undelegated === null || pending === null || pendingWithdrawals === null || !Number.isInteger(pendingWithdrawals)) return null;
  return { delegated: Math.max(0, delegated), undelegated: Math.max(0, undelegated), pending: Math.max(0, pending), pendingWithdrawals: Math.max(0, pendingWithdrawals) };
}

export type Delegation = Readonly<{ validator: string; hype: number; lockedUntil: number }>;

/** `delegations`, checked. Null — not that shape. */
export function parseDelegations(raw: unknown): readonly Delegation[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Delegation[] = [];
  for (const row of raw) {
    const d = record(row);
    const validator = addressOf(d?.validator);
    const hype = num(d?.amount);
    const lockedUntil = num(d?.lockedUntilTimestamp);
    if (!validator || hype === null || lockedUntil === null) return null;
    out.push({ validator, hype: Math.max(0, hype), lockedUntil });
  }
  return out;
}

/** `delegatorRewards`, summed: every reward the account was paid in HYPE, as a delegator or as a validator. Null — not that shape. */
export function rewardsEarned(raw: unknown): number | null {
  if (!Array.isArray(raw)) return null;
  let sum = 0;
  for (const row of raw) {
    const amount = num(record(row)?.totalAmount);
    if (amount === null) return null;
    sum += amount;
  }
  return sum;
}

/**
 * HYPE that can start leaving staking now: what is not delegated, and every delegation whose day has run out. It reaches
 * the spot balance seven days after it starts.
 */
export function unstakeableNow(summary: StakeSummary, delegations: readonly Delegation[], now: number): number {
  return summary.undelegated + delegations.reduce((sum, d) => sum + (d.lockedUntil <= now ? d.hype : 0), 0);
}

/* --------------------------------------------------------------- actions -- */

/** HYPE typed — digits, one point, up to eight places — as whole wei; null when it is not one or is nothing. */
export function weiOf(text: string): number | null {
  const m = text.trim().match(/^(\d{1,10})(?:\.(\d{0,8}))?$/);
  if (!m) return null;
  const wei = Number(m[1]) * WEI_PER_HYPE + Number((m[2] ?? "").padEnd(HYPE_DECIMALS, "0") || "0");
  return Number.isSafeInteger(wei) && wei > 0 ? wei : null;
}

/** Wei of a HYPE figure, rounded down: never more than the account holds. */
export const weiDown = (hype: number): number => Math.max(0, Math.floor(Math.round(hype * 1e10) / 100));

type Field = Readonly<{ name: string; type: string }>;

/** The three staking actions' EIP-712 types, field for field as the SDKs name them. */
export const STAKE_SIGNED = {
  cDeposit: {
    primaryType: "HyperliquidTransaction:CDeposit",
    fields: [
      { name: "hyperliquidChain", type: "string" },
      { name: "wei", type: "uint64" },
      { name: "nonce", type: "uint64" },
    ],
  },
  tokenDelegate: {
    primaryType: "HyperliquidTransaction:TokenDelegate",
    fields: [
      { name: "hyperliquidChain", type: "string" },
      { name: "validator", type: "address" },
      { name: "wei", type: "uint64" },
      { name: "isUndelegate", type: "bool" },
      { name: "nonce", type: "uint64" },
    ],
  },
  cWithdraw: {
    primaryType: "HyperliquidTransaction:CWithdraw",
    fields: [
      { name: "hyperliquidChain", type: "string" },
      { name: "wei", type: "uint64" },
      { name: "nonce", type: "uint64" },
    ],
  },
} as const satisfies Readonly<Record<string, Readonly<{ primaryType: string; fields: readonly Field[] }>>>;

export type StakeKind = keyof typeof STAKE_SIGNED;

type Signed = Readonly<{ signatureChainId: Hex; hyperliquidChain: HyperliquidChain; nonce: number }>;
export type CDeposit = Signed & Readonly<{ type: "cDeposit"; wei: number }>;
export type CWithdraw = Signed & Readonly<{ type: "cWithdraw"; wei: number }>;
export type TokenDelegate = Signed & Readonly<{ type: "tokenDelegate"; validator: string; wei: number; isUndelegate: boolean }>;
export type StakeAction = CDeposit | CWithdraw | TokenDelegate;

type Common = Readonly<{ wei: number; signatureChainId: number; nonce: number; chain?: HyperliquidChain }>;

function signedOf(input: Common): Signed {
  if (!Number.isSafeInteger(input.wei) || input.wei <= 0) throw new Error("A staking action moves whole wei, more than none.");
  if (!Number.isSafeInteger(input.signatureChainId) || input.signatureChainId <= 0) throw new Error("A staking action is signed on a network.");
  if (!Number.isSafeInteger(input.nonce) || input.nonce <= 0) throw new Error("A staking action carries its nonce: the time in ms.");
  return { signatureChainId: `0x${input.signatureChainId.toString(16)}` as Hex, hyperliquidChain: input.chain ?? "Mainnet", nonce: input.nonce };
}

/** HYPE from the spot balance into staking. */
export const cDepositAction = (input: Common): CDeposit => ({ type: "cDeposit", ...signedOf(input), wei: input.wei });

/** HYPE from staking toward the spot balance: the seven-day queue. */
export const cWithdrawAction = (input: Common): CWithdraw => ({ type: "cWithdraw", ...signedOf(input), wei: input.wei });

/** HYPE to a validator, or back from it (`undelegate`). */
export function tokenDelegateAction(input: Common & Readonly<{ validator: string; undelegate: boolean }>): TokenDelegate {
  const validator = addressOf(input.validator);
  if (!validator) throw new Error("A delegation names its validator: 0x and 40 hex digits.");
  return { type: "tokenDelegate", ...signedOf(input), validator, wei: input.wei, isUndelegate: input.undelegate };
}

/** The typed data the person's wallet signs: the domain on the wallet's own chain, only the fields the type names. */
export function stakeTypedData(action: StakeAction) {
  const spec = STAKE_SIGNED[action.type];
  const fields = action as unknown as Readonly<Record<string, string | number | boolean>>;
  const message: Record<string, string | number | bigint | boolean> = {};
  for (const field of spec.fields) {
    const value = fields[field.name];
    if (value === undefined) throw new Error(`«${action.type}» has no «${field.name}».`);
    message[field.name] = field.type === "uint64" ? BigInt(value as number) : value;
  }
  return {
    domain: { name: "HyperliquidSignTransaction", version: "1", chainId: Number.parseInt(action.signatureChainId, 16), verifyingContract: ZERO_ADDRESS },
    types: { [spec.primaryType]: spec.fields.map((field) => ({ ...field })) },
    primaryType: spec.primaryType,
    message,
  };
}

const DOMAIN_TYPE = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
] as const;

/** The same as `eth_signTypedData_v4` takes it: the domain's type spelled out, 64-bit numbers as decimal strings. */
export function stakeTypedDataJson(action: StakeAction): string {
  const data = stakeTypedData(action);
  return JSON.stringify({ ...data, types: { EIP712Domain: DOMAIN_TYPE, ...data.types } }, (_key, value) => (typeof value === "bigint" ? value.toString() : value));
}

/**
 * Why a staking step cannot go, or null when it can:
 * - `balance` — more HYPE than the step's source holds (spot and the undelegated part for staking, the delegation and the
 *   undelegated part for leaving);
 * - `locked` — the delegation's day has not run out yet;
 * - `validator` — the validator cannot be backed now (inactive or jailed);
 * - `queue` — the account already has `MAX_PENDING_WITHDRAWALS` withdrawals waiting: Hyperliquid takes no more;
 * - `unread` — what it rests on was not read.
 */
export type StakeProblem = "balance" | "locked" | "validator" | "queue" | "unread";

/** One signature of a plan: HYPE into staking, to or off a validator, or out to the queue. */
export type StakeStep =
  | Readonly<{ kind: "cDeposit"; wei: number }>
  | Readonly<{ kind: "tokenDelegate"; validator: string; wei: number; undelegate: boolean }>
  | Readonly<{ kind: "cWithdraw"; wei: number }>;

export type StakePlan = Readonly<{ steps: readonly StakeStep[]; problem: null }> | Readonly<{ steps: readonly []; problem: StakeProblem }>;

const refuse = (problem: StakeProblem): StakePlan => ({ steps: [], problem });

/**
 * Staking `wei` with a validator: the HYPE already undelegated in staking first (a `cDeposit` that landed without its
 * `tokenDelegate`), then only what is missing from spot. So a plan left half done is finished by asking again — never
 * a second deposit of the same HYPE.
 */
export function stakePlan(wei: number, input: Readonly<{ spotHype: number | null; summary: StakeSummary | null; validator: Validator | null }>): StakePlan {
  if (input.spotHype === null || !input.summary || !input.validator) return refuse("unread");
  if (!input.validator.isActive || input.validator.isJailed) return refuse("validator");
  const staged = weiDown(input.summary.undelegated);
  const fromSpot = Math.max(0, wei - staged);
  if (fromSpot > weiDown(input.spotHype)) return refuse("balance");
  const delegate: StakeStep = { kind: "tokenDelegate", validator: input.validator.address, wei, undelegate: false };
  return { steps: fromSpot > 0 ? [{ kind: "cDeposit", wei: fromSpot }, delegate] : [delegate], problem: null };
}

/**
 * Taking `wei` out of staking from one delegation toward spot: the HYPE already undelegated first (an undelegation that
 * landed without its `cWithdraw`), then only what is missing off the validator — the delegation's day run out. The last
 * step joins the seven-day queue, which holds at most five withdrawals of an account.
 */
export function unstakePlan(wei: number, input: Readonly<{ summary: StakeSummary | null; delegation: Delegation | null; now: number }>): StakePlan {
  if (!input.summary) return refuse("unread");
  if (input.summary.pendingWithdrawals >= MAX_PENDING_WITHDRAWALS) return refuse("queue");
  const staged = weiDown(input.summary.undelegated);
  const fromValidator = Math.max(0, wei - staged);
  if (fromValidator === 0) return { steps: [{ kind: "cWithdraw", wei }], problem: null };
  if (!input.delegation) return refuse("unread");
  if (input.delegation.lockedUntil > input.now) return refuse("locked");
  if (fromValidator > weiDown(input.delegation.hype)) return refuse("balance");
  return { steps: [{ kind: "tokenDelegate", validator: input.delegation.validator, wei: fromValidator, undelegate: true }, { kind: "cWithdraw", wei }], problem: null };
}
