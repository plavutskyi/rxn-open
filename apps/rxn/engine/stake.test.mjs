import assert from "node:assert/strict";
import test from "node:test";

import { recoverTypedDataAddress } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { signAgentAction } from "./signing.ts";
import {
  cDepositAction,
  cWithdrawAction,
  DELEGATION_LOCK_DAYS,
  delegatorRate,
  earningValidators,
  MAX_PENDING_WITHDRAWALS,
  parseDelegations,
  parseStakeSummary,
  parseValidators,
  RATE_ANCHOR,
  rewardsEarned,
  STAKE_SIGNED,
  stakePlan,
  stakeTypedData,
  stakeTypedDataJson,
  stakeYield,
  stakingRate,
  tokenDelegateAction,
  UNSTAKE_QUEUE_DAYS,
  unstakeableNow,
  unstakePlan,
  weiDown,
  weiOf,
} from "./stake.ts";

/* Made-up validators: addresses that are plainly not anyone's. */
const V1 = "0x1111111111111111111111111111111111111111";
const V2 = "0x2222222222222222222222222222222222222222";
const V3 = "0x3333333333333333333333333333333333333333";
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 17, 12);
const WEI = 100_000_000;

/** A `validatorSummaries` row in the venue's shape (field for field as the TypeScript SDK's `ValidatorSummariesResponse`). */
const row = (validator, hype, over = {}) => ({
  validator,
  signer: validator,
  name: `Validator ${validator.slice(2, 4)}`,
  description: "",
  nRecentBlocks: 100,
  stake: hype * WEI,
  isJailed: false,
  unjailableAfter: null,
  isActive: true,
  commission: "0.05",
  stats: [["day", { uptimeFraction: "1.0", predictedApr: "0.02", nSamples: 1 }], ["week", { uptimeFraction: "1.0", predictedApr: "0.02", nSamples: 7 }], ["month", { uptimeFraction: "0.998", predictedApr: "0.02", nSamples: 30 }]],
  ...over,
});

test("the reward rate: 2.37 % a year at 400 million staked, inversely proportional to the square root of the total", () => {
  assert.equal(RATE_ANCHOR.rate, 0.0237);
  assert.ok(Math.abs(stakingRate(400_000_000) - 0.0237) < 1e-15);
  assert.ok(Math.abs(stakingRate(100_000_000) - 0.0474) < 1e-15, "a quarter of the stake: twice the rate");
  assert.ok(Math.abs(stakingRate(1_600_000_000) - 0.01185) < 1e-15);
  assert.equal(stakingRate(0), null);
  assert.equal(stakingRate(Number.NaN), null);
  assert.ok(Math.abs(delegatorRate(0.0237, 0.05) - 0.022515) < 1e-12, "the validator keeps its commission");
  assert.equal(delegatorRate(0.02, 1.5), 0, "a commission is never more than the whole");
});

test("the validator list, read whole: stake in the token's smallest units, a total above HYPE's supply no read", () => {
  const list = parseValidators([row(V1, 300_000_000), row(V2, 100_000_000, { commission: "0.1" }), row(V3, 1_000, { isJailed: true, commission: "0.01" })]);
  assert.equal(list.length, 3);
  assert.equal(list[0].stake, 300_000_000);
  assert.equal(list[0].uptime, 0.998);
  assert.equal(list[1].commission, 0.1);
  assert.deepEqual(earningValidators(list).map((v) => v.address), [V1, V2], "jailed: earns nothing for its delegators");
  const y = stakeYield(list);
  assert.equal(y.validators, 2);
  assert.ok(Math.abs(y.staked - 400_001_000) < 1e-6);
  assert.ok(Math.abs(y.commission - 0.075) < 1e-12, "the median of those a person can back");
  assert.ok(Math.abs(y.year - y.rate * 0.925) < 1e-15);
  assert.equal(parseValidators([row(V1, 2_000_000_000)]), null, "more HYPE than exists: not a read of HYPE");
  for (const bad of [{}, [{ ...row(V1, 1), stake: "x" }], [{ ...row(V1, 1), commission: "2" }], [{ ...row(V1, 1), isJailed: "no" }], [{ ...row(V1, 1), validator: "0x1" }]]) assert.equal(parseValidators(bad), null);
  assert.equal(stakeYield(parseValidators([row(V1, 1, { isActive: false })])), null, "none to back: no rate");
});

test("the person's stake: summary, delegations, rewards — and what can start leaving now", () => {
  // Shapes as hyperliquid-python-sdk's `Info.user_staking_summary`, `user_staking_delegations`, `user_staking_rewards` describe them.
  const summary = parseStakeSummary({ delegated: "120.5", undelegated: "3.25", totalPendingWithdrawal: "10.0", nPendingWithdrawals: 1 });
  assert.deepEqual(summary, { delegated: 120.5, undelegated: 3.25, pending: 10, pendingWithdrawals: 1 });
  const delegations = parseDelegations([{ validator: V1, amount: "100.5", lockedUntilTimestamp: NOW - 1 }, { validator: V2, amount: "20.0", lockedUntilTimestamp: NOW + DAY }]);
  assert.equal(unstakeableNow(summary, delegations, NOW), 103.75, "undelegated, and the delegation whose day ran out");
  assert.equal(rewardsEarned([{ time: 1, source: "delegation", totalAmount: "0.25" }, { time: 2, source: "commission", totalAmount: "0.5" }]), 0.75);
  assert.equal(rewardsEarned([]), 0);
  assert.equal(rewardsEarned([{ totalAmount: "x" }]), null);
  assert.equal(parseStakeSummary({ delegated: "1" }), null);
  assert.equal(parseStakeSummary({ delegated: "1", undelegated: "0", totalPendingWithdrawal: "0" }), null, "the queue's count is part of the read");
  assert.equal(parseDelegations([{ validator: V1, amount: "1" }]), null);
  assert.equal(DELEGATION_LOCK_DAYS, 1);
  assert.equal(UNSTAKE_QUEUE_DAYS, 7);
});

test("HYPE as wei: × 1e8, whole, typed or rounded down", () => {
  assert.equal(weiOf("1"), WEI);
  assert.equal(weiOf("0.00000001"), 1);
  assert.equal(weiOf("12.5"), 1_250_000_000);
  for (const bad of ["", "0", "0.000000001", "-1", "1e3", ".5", "1,5"]) assert.equal(weiOf(bad), null, bad);
  assert.equal(weiDown(1.23456789), 123_456_789);
  assert.equal(weiDown(0.1 + 0.2), 30_000_000, "a float a hair over is still its wei");
  assert.equal(weiDown(-1), 0);
});

test("the staking actions' typed data is the SDKs', field for field", () => {
  // hyperliquid-python-sdk utils/signing.py TOKEN_DELEGATE_TYPES; @nktkas/hyperliquid CDepositTypes, CWithdrawTypes.
  assert.deepEqual(STAKE_SIGNED.tokenDelegate, {
    primaryType: "HyperliquidTransaction:TokenDelegate",
    fields: [{ name: "hyperliquidChain", type: "string" }, { name: "validator", type: "address" }, { name: "wei", type: "uint64" }, { name: "isUndelegate", type: "bool" }, { name: "nonce", type: "uint64" }],
  });
  assert.deepEqual(STAKE_SIGNED.cDeposit.fields.map((f) => f.name), ["hyperliquidChain", "wei", "nonce"]);
  assert.deepEqual(STAKE_SIGNED.cWithdraw.fields.map((f) => f.name), ["hyperliquidChain", "wei", "nonce"]);
  const action = tokenDelegateAction({ validator: V1.toUpperCase().replace("0X", "0x"), wei: 5 * WEI, undelegate: false, signatureChainId: 421614, nonce: 1_763_380_800_000, chain: "Testnet" });
  assert.deepEqual(action, { type: "tokenDelegate", signatureChainId: "0x66eee", hyperliquidChain: "Testnet", nonce: 1_763_380_800_000, validator: V1, wei: 5 * WEI, isUndelegate: false });
  const data = stakeTypedData(action);
  assert.deepEqual(data.domain, { name: "HyperliquidSignTransaction", version: "1", chainId: 421614, verifyingContract: "0x0000000000000000000000000000000000000000" });
  assert.deepEqual(data.message, { hyperliquidChain: "Testnet", validator: V1, wei: 500_000_000n, isUndelegate: false, nonce: 1_763_380_800_000n });
  const json = JSON.parse(stakeTypedDataJson(action));
  assert.equal(json.message.nonce, "1763380800000", "64-bit numbers as decimal strings");
  assert.deepEqual(Object.keys(json.types), ["EIP712Domain", "HyperliquidTransaction:TokenDelegate"]);
  assert.throws(() => tokenDelegateAction({ validator: "0x1", wei: 1, undelegate: false, signatureChainId: 1, nonce: 1 }));
  assert.throws(() => cDepositAction({ wei: 0, signatureChainId: 1, nonce: 1 }));
  assert.throws(() => cWithdrawAction({ wei: 1, signatureChainId: 0, nonce: 1 }));
});

test("each staking action is the person's wallet's own: the signature recovers the account; the RXN key signs none", async () => {
  const key = generatePrivateKey();
  const account = privateKeyToAccount(key);
  const common = { wei: WEI, signatureChainId: 42161, nonce: 1_763_380_800_000 };
  for (const action of [cDepositAction(common), cWithdrawAction(common), tokenDelegateAction({ ...common, validator: V2, undelegate: true })]) {
    const signed = await account.signTypedData(stakeTypedData(action));
    const r = `0x${signed.slice(2, 66)}`;
    const s = `0x${signed.slice(66, 130)}`;
    const v = Number.parseInt(signed.slice(130, 132), 16);
    // The wallet's code reads the signer back before anything is sent, as `lib/trading/transfer.ts` does for its transfers.
    const signer = await recoverTypedDataAddress({ ...stakeTypedData(action), signature: `${r}${s.slice(2)}${v.toString(16)}` });
    assert.equal(signer.toLowerCase(), account.address.toLowerCase(), action.type);
    await assert.rejects(signAgentAction(key, action, 1), /never signs/);
  }
});

test("staking is two signatures: HYPE already in staking is delegated first, only what is missing comes from spot", () => {
  const [v1] = parseValidators([row(V1, 1)]);
  const summary = { delegated: 0, undelegated: 0, pending: 0, pendingWithdrawals: 0 };
  assert.deepEqual(stakePlan(3 * WEI, { spotHype: 5, summary, validator: v1 }), { steps: [{ kind: "cDeposit", wei: 3 * WEI }, { kind: "tokenDelegate", validator: V1, wei: 3 * WEI, undelegate: false }], problem: null });
  // The deposit landed, the delegation did not: asking again delegates what is there, and deposits nothing twice.
  const halfDone = { ...summary, undelegated: 3 };
  assert.deepEqual(stakePlan(3 * WEI, { spotHype: 2, summary: halfDone, validator: v1 }).steps, [{ kind: "tokenDelegate", validator: V1, wei: 3 * WEI, undelegate: false }]);
  assert.deepEqual(stakePlan(4 * WEI, { spotHype: 2, summary: halfDone, validator: v1 }).steps[0], { kind: "cDeposit", wei: WEI }, "only the missing HYPE from spot");
  assert.equal(stakePlan(6 * WEI, { spotHype: 2, summary: halfDone, validator: v1 }).problem, "balance", "spot and staking together are short");
  assert.equal(stakePlan(WEI, { spotHype: 0, summary: halfDone, validator: v1 }).problem, null, "nothing in spot, enough in staking: a delegation alone");
  assert.equal(stakePlan(WEI, { spotHype: 1, summary, validator: { ...v1, isJailed: true } }).problem, "validator");
  assert.equal(stakePlan(WEI, { spotHype: null, summary, validator: v1 }).problem, "unread");
  assert.equal(stakePlan(WEI, { spotHype: 1, summary: null, validator: v1 }).problem, "unread");
});

test("leaving staking: undelegated HYPE is queued first, a delegation only past its day, at most five in the queue", () => {
  assert.equal(MAX_PENDING_WITHDRAWALS, 5);
  const summary = { delegated: 2, undelegated: 0, pending: 0, pendingWithdrawals: 0 };
  const delegation = { validator: V1, hype: 2, lockedUntil: NOW };
  assert.deepEqual(unstakePlan(2 * WEI, { summary, delegation, now: NOW }), { steps: [{ kind: "tokenDelegate", validator: V1, wei: 2 * WEI, undelegate: true }, { kind: "cWithdraw", wei: 2 * WEI }], problem: null });
  // The undelegation landed, the withdrawal did not: asking again queues what is there.
  assert.deepEqual(unstakePlan(2 * WEI, { summary: { ...summary, undelegated: 2 }, delegation, now: NOW }).steps, [{ kind: "cWithdraw", wei: 2 * WEI }]);
  assert.equal(unstakePlan(2 * WEI + 1, { summary, delegation, now: NOW }).problem, "balance");
  assert.equal(unstakePlan(1, { summary, delegation: { ...delegation, lockedUntil: NOW + 1 }, now: NOW }).problem, "locked");
  assert.equal(unstakePlan(1, { summary, delegation: null, now: NOW }).problem, "unread");
  assert.equal(unstakePlan(1, { summary: { ...summary, pendingWithdrawals: 5 }, delegation, now: NOW }).problem, "queue", "five already wait: Hyperliquid takes no sixth");
  assert.equal(unstakePlan(1, { summary: { ...summary, pendingWithdrawals: 4 }, delegation, now: NOW }).problem, null);
  assert.equal(unstakePlan(1, { summary: null, delegation, now: NOW }).problem, "unread");
});
