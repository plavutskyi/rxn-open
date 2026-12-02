import assert from "node:assert/strict";
import test from "node:test";

import { generatePrivateKey } from "viem/accounts";

import { actionHash, l1TypedData, recoverL1Signer, signAgentAction, signL1Action } from "./signing.ts";
import {
  chainedGrowth,
  DAY_MS,
  depositorGrowth,
  depositProblem,
  HLP_LOCK_DAYS,
  lockDaysOf,
  microsOf,
  parseDeposits,
  parseVault,
  perYear,
  POOL_RISK,
  traderVaults,
  traderVaultsSummary,
  unlocked,
  VAULT_LOCK_DAYS,
  VAULT_TRANSFER_SIGNING,
  vaultTransferAction,
  vaultYield,
  withdrawProblem,
} from "./vault.ts";

/* Made-up vaults and accounts: addresses that are plainly not anyone's. */
const VAULT_A = "0x1111111111111111111111111111111111111111";
const VAULT_B = "0x2222222222222222222222222222222222222222";
const VAULT_C = "0x3333333333333333333333333333333333333333";
const LEADER = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const NOW = Date.UTC(2026, 10, 17, 12);

/** A window in the venue's own shape: `[ms, "decimal"]` pairs, oldest first. */
const window = (start, values, pnls, step = DAY_MS) => ({
  accountValueHistory: values.map((v, i) => [start + i * step, String(v)]),
  pnlHistory: pnls.map((v, i) => [start + i * step, String(v)]),
  vlm: "0.0",
});

/** A `portfolio` answer in the venue's shape: the four windows the page reads, and the perps-only ones it does not. */
function portfolio(month) {
  const day = window(NOW - DAY_MS, [month.values.at(-2), month.values.at(-1)], [month.pnls.at(-2), month.pnls.at(-1)]);
  const all = window(NOW - 400 * DAY_MS, [1, ...month.values], [0, ...month.pnls], (400 * DAY_MS) / month.values.length);
  const m = window(NOW - (month.values.length - 1) * DAY_MS, month.values, month.pnls);
  return [["day", day], ["week", m], ["month", m], ["allTime", all], ["perpDay", day], ["perpWeek", m], ["perpMonth", m], ["perpAllTime", all]];
}

/** A `vaultDetails` answer in the venue's shape (field for field as the TypeScript SDK's `VaultDetailsResponse`). */
function details(over = {}) {
  const month = over.month ?? { values: Array.from({ length: 31 }, (_, i) => 1_000_000 + i * 1_000), pnls: Array.from({ length: 31 }, (_, i) => i * 1_000) };
  return {
    name: "Made-up vault",
    vaultAddress: VAULT_A,
    leader: LEADER,
    description: "",
    portfolio: portfolio(month),
    apr: 0.12,
    followerState: null,
    leaderFraction: 0.1,
    leaderCommission: 0.1,
    followers: [{ user: "Leader", vaultEquity: "100.0", pnl: "0.0", allTimePnl: "0.0", daysFollowing: 400, vaultEntryTime: 0, lockupUntil: 0 }],
    maxDistributable: 1000,
    maxWithdrawable: 500_000,
    isClosed: false,
    relationship: { type: "normal" },
    allowDeposits: true,
    alwaysCloseOnWithdraw: false,
    ...over.fields,
  };
}

test("a window's growth is chained from the PnL line over the value each step started with: money in or out is no gain", () => {
  const t = (i) => i * DAY_MS;
  // 100 → a deposit of 10 (no PnL) → +11 of PnL on 110: +10 %, not the +21 % the value line alone would say.
  const up = chainedGrowth([[t(0), 100], [t(1), 110], [t(2), 121]], [[t(0), 0], [t(1), 0], [t(2), 11]]);
  assert.ok(Math.abs(up.growth - 0.1) < 1e-12);
  assert.equal(up.days, 2);
  assert.equal(up.deepestFall, 0);
  // +10 %, then −10 %: 0.99 — a loss said as a loss, and the fall from the high.
  const down = chainedGrowth([[t(0), 100], [t(1), 110], [t(2), 99]], [[t(0), 0], [t(1), 10], [t(2), -1]]);
  assert.ok(Math.abs(down.growth - -0.01) < 1e-12);
  assert.ok(Math.abs(down.deepestFall - 0.1) < 1e-12);
  // A withdrawal of half the vault between samples is no loss.
  const out = chainedGrowth([[t(0), 200], [t(1), 100], [t(2), 101]], [[t(0), 5], [t(1), 5], [t(2), 6]]);
  assert.ok(Math.abs(out.growth - 0.01) < 1e-12);
  // A step that starts empty earns nothing; samples only one line knows are left out.
  assert.equal(chainedGrowth([[t(0), 0], [t(1), 50]], [[t(0), 0], [t(1), 3]]).growth, 0);
  assert.ok(Math.abs(chainedGrowth([[t(0), 100], [t(1), 100], [t(2), 120]], [[t(0), 0], [t(2), 20]]).growth - 0.2) < 1e-12);
  assert.equal(chainedGrowth([[t(0), 100]], [[t(0), 0]]), null, "one sample says nothing");
});

test("a depositor's yield: the leader's share off a gain, none off a loss; a year is × 365 ÷ days, never compounded", () => {
  assert.ok(Math.abs(depositorGrowth(0.1, 0.1) - 0.09) < 1e-12);
  assert.equal(depositorGrowth(-0.05, 0.1), -0.05);
  assert.equal(depositorGrowth(0.1, 0), 0.1, "HLP: no share");
  assert.ok(Math.abs(perYear(0.01, 30) - 0.121666) < 1e-5);
  assert.equal(perYear(0.01, 6.9), null, "a window under a week says no year");
  const vault = parseVault(details());
  const y = vaultYield(vault.history, vault.leaderCommission);
  assert.equal(y.days, 30);
  assert.ok(y.window > 0 && y.year > y.window, "a month's gain, as a bigger yearly figure");
  assert.ok(Math.abs(y.year - (y.window * 365) / 30) < 1e-12);
});

test("`vaultDetails` read whole or not at all: the shape is checked, never a zero made up", () => {
  const vault = parseVault(details());
  assert.equal(vault.address, VAULT_A);
  assert.equal(vault.tvl, 1_030_000, "the vault's money: the newest point of its value line");
  assert.equal(vault.followers, 1);
  assert.equal(vault.relationship, "normal");
  assert.equal(vault.follower, null);
  assert.equal(vault.since, NOW - 400 * DAY_MS);
  const mine = parseVault(details({ fields: { followerState: { user: VAULT_B, vaultEquity: "250.5", pnl: "1.5", allTimePnl: "10.25", daysFollowing: 3, vaultEntryTime: NOW - 3 * DAY_MS, lockupUntil: NOW - 2 * DAY_MS } } }));
  assert.deepEqual(mine.follower, { equity: 250.5, allTimePnl: 10.25, lockedUntil: NOW - 2 * DAY_MS });
  for (const bad of [null, {}, details({ fields: { vaultAddress: "nope" } }), details({ fields: { portfolio: [] } }), details({ fields: { relationship: { type: "other" } } }), details({ fields: { leaderCommission: "x" } }), details({ fields: { isClosed: "no" } })]) {
    assert.equal(parseVault(bad), null);
  }
});

test("locks: HLP four days, a trader's vault one; a deposit may leave once its own moment has passed", () => {
  assert.equal(HLP_LOCK_DAYS, 4);
  assert.equal(VAULT_LOCK_DAYS, 1);
  assert.equal(lockDaysOf({ relationship: "parent" }), 4);
  assert.equal(lockDaysOf({ relationship: "normal" }), 1);
  assert.equal(unlocked(NOW, NOW), true);
  assert.equal(unlocked(NOW + 1, NOW), false);
  const deposits = parseDeposits([{ vaultAddress: VAULT_A.toUpperCase().replace("0X", "0x"), equity: "688.0314879999", lockedUntilTimestamp: NOW - 1 }, { vaultAddress: VAULT_B, equity: "100.003834", lockedUntilTimestamp: NOW + DAY_MS }]);
  assert.deepEqual(deposits, [{ vault: VAULT_A, equity: 688.0314879999, lockedUntil: NOW - 1 }, { vault: VAULT_B, equity: 100.003834, lockedUntil: NOW + DAY_MS }]);
  assert.equal(parseDeposits({}), null);
  assert.equal(parseDeposits([{ vaultAddress: VAULT_A, equity: "x", lockedUntilTimestamp: 1 }]), null);
  assert.deepEqual(parseDeposits([]), [], "no deposits is a read, not a failure");
});

test("traders' vaults listed by size, a loss beside a gain: every vault that clears the bar, none cut for its result", () => {
  const month = (gain, value = 1_000_000) => ({ values: Array.from({ length: 31 }, () => value), pnls: Array.from({ length: 31 }, (_, i) => (i * gain) / 30) });
  const good = parseVault(details({ month: month(50_000, 2_000_000), fields: { vaultAddress: VAULT_A } }));
  const better = parseVault(details({ month: month(80_000, 1_000_000), fields: { vaultAddress: VAULT_B } }));
  const losing = parseVault(details({ month: month(-20_000, 3_000_000), fields: { vaultAddress: VAULT_C } }));
  const listed = traderVaults([good, losing, better], NOW);
  assert.deepEqual(listed.map((r) => r.vault.address), [VAULT_C, VAULT_A, VAULT_B], "the biggest first, the loss on top when it is the biggest");
  assert.ok(listed[0].yield.window < 0);
  const many = Array.from({ length: 12 }, (_, i) => parseVault(details({ month: month(i % 2 ? 10_000 : -10_000, 200_000 + i * 1_000), fields: { vaultAddress: `0x${String(i + 4).padStart(2, "0").repeat(20)}` } })));
  const all = traderVaults(many, NOW);
  assert.equal(all.length, 12, "no cut: twelve read, twelve listed");
  assert.equal(all.filter((v) => v.yield.window < 0).length, 6, "every losing vault stays in the list");
  const cut = (fields) => traderVaults([parseVault(details({ month: month(50_000), fields }))], NOW).length;
  assert.equal(cut({}), 1);
  assert.equal(cut({ relationship: { type: "parent" } }), 0, "HLP is its own card");
  assert.equal(cut({ relationship: { type: "child" } }), 0);
  assert.equal(cut({ allowDeposits: false }), 0);
  assert.equal(cut({ isClosed: true }), 0);
  assert.equal(cut({ leaderFraction: 0.04 }), 0, "under the leader's 5 %");
  const small = parseVault(details({ month: { values: Array.from({ length: 31 }, () => 50_000), pnls: Array.from({ length: 31 }, (_, i) => i) } }));
  assert.equal(traderVaults([small], NOW).length, 0, "under $100,000");
  assert.equal(traderVaults([good], good.since + 29 * DAY_MS).length, 0, "under a month old");
});

test("the traders' vaults in one line: the median month and how many gained — never the best one, never a year", () => {
  const at = (window) => ({ vault: null, yield: { window, year: window * 12, days: 30, deepestFall: 0 } });
  assert.deepEqual(traderVaultsSummary([at(0.4), at(-0.1), at(0.02)]), { count: 3, gained: 2, median: 0.02 }, "+40 % in a month is not the card's figure");
  assert.deepEqual(traderVaultsSummary([at(-0.2), at(-0.1), at(0.05), at(0.3)]), { count: 4, gained: 2, median: -0.025 });
  assert.equal(traderVaultsSummary([at(0)]).gained, 0, "flat is not a gain");
  assert.equal(traderVaultsSummary([]), null);
});

test("risk in one word per pool: staking HYPE is not «low» — HYPE's price moves and leaving takes seven days", () => {
  assert.deepEqual(POOL_RISK, { hlp: "medium", stake: "medium", vaults: "high" });
});

test("`vaultTransfer`: the SDK's fields in the SDK's order, dollars × 1e6 as a whole number", () => {
  const action = vaultTransferAction({ vault: VAULT_A, deposit: true, cents: 500 });
  // hyperliquid-python-sdk examples/basic_vault_transfer.py: vault_usd_transfer(vault, True, 5_000_000) — $5.
  assert.deepEqual(action, { type: "vaultTransfer", vaultAddress: VAULT_A, isDeposit: true, usd: 5_000_000 });
  assert.deepEqual(Object.keys(action), ["type", "vaultAddress", "isDeposit", "usd"], "msgpack keeps key order: the hash depends on it");
  assert.equal(microsOf(1), 10_000);
  assert.equal(vaultTransferAction({ vault: VAULT_A.toUpperCase().replace("0X", "0x"), deposit: false, cents: 1 }).vaultAddress, VAULT_A);
  assert.throws(() => vaultTransferAction({ vault: "0x12", deposit: true, cents: 100 }));
  assert.throws(() => vaultTransferAction({ vault: VAULT_A, deposit: true, cents: 0 }));
  assert.throws(() => vaultTransferAction({ vault: VAULT_A, deposit: true, cents: 1.5 }));
});

test("a vault transfer is an L1 action on chain 1337 — no browser wallet's chain — and the RXN key refuses it until testnet says", async () => {
  assert.deepEqual(VAULT_TRANSFER_SIGNING, { kind: "l1", domain: "Exchange", chainId: 1337 });
  const action = vaultTransferAction({ vault: VAULT_B, deposit: true, cents: 10_000 });
  const nonce = 1_763_380_800_000;
  const typed = l1TypedData(actionHash(action, nonce), "Mainnet");
  assert.equal(typed.domain.chainId, VAULT_TRANSFER_SIGNING.chainId, "the domain a wallet would be asked to sign under");
  assert.equal(typed.domain.name, VAULT_TRANSFER_SIGNING.domain);
  for (const walletChain of [1, 42161, 999]) assert.notEqual(typed.domain.chainId, walletChain, "Ethereum, Arbitrum, HyperEVM: a wallet on any of them refuses it");
  // A raw key signs and recovers it — what proves no browser path, only that the bytes are right.
  const key = generatePrivateKey();
  const signature = await signL1Action(key, action, nonce, "Mainnet");
  const { privateKeyToAccount } = await import("viem/accounts");
  assert.equal(await recoverL1Signer(action, nonce, signature, "Mainnet"), privateKeyToAccount(key).address.toLowerCase());
  assert.notEqual(actionHash(action, nonce), actionHash({ ...action, isDeposit: false }, nonce), "deposit and withdrawal never share a hash");
  await assert.rejects(signAgentAction(key, action, nonce), /never signs/);
});

test("why a transfer cannot go: closed, not enough, locked, the vault short of cash, unread", () => {
  const open = { isClosed: false, allowDeposits: true };
  assert.equal(depositProblem(10_000, { free: 100, vault: open }), null);
  assert.equal(depositProblem(10_001, { free: 100, vault: open }), "balance");
  assert.equal(depositProblem(100, { free: 100, vault: { isClosed: false, allowDeposits: false } }), "closed");
  assert.equal(depositProblem(100, { free: null, vault: open }), "unread");
  const deposit = { vault: VAULT_A, equity: 250.5, lockedUntil: NOW - 1 };
  assert.equal(withdrawProblem(25_050, { deposit, maxWithdrawable: 1_000, now: NOW }), null);
  assert.equal(withdrawProblem(25_051, { deposit, maxWithdrawable: 1_000, now: NOW }), "balance");
  assert.equal(withdrawProblem(100, { deposit: { ...deposit, lockedUntil: NOW + 1 }, maxWithdrawable: 1_000, now: NOW }), "locked");
  assert.equal(withdrawProblem(20_000, { deposit, maxWithdrawable: 100, now: NOW }), "vault");
  assert.equal(withdrawProblem(100, { deposit: null, maxWithdrawable: 100, now: NOW }), "unread");
});

test("the tiles: the vaults' money and the staked HYPE at its price; a part not read is left out and said", async () => {
  const { earnTiles } = await import("./vault.ts");
  const deposits = [{ vault: VAULT_A, equity: 1000, lockedUntil: NOW - 1 }, { vault: VAULT_B, equity: 500, lockedUntil: NOW + DAY_MS }];
  const followers = new Map([[VAULT_A, { equity: 1000, allTimePnl: 40, lockedUntil: NOW - 1 }], [VAULT_B, { equity: 500, allTimePnl: -5, lockedUntil: NOW + DAY_MS }]]);
  const stake = { delegated: 10, undelegated: 2, pending: 3 };
  const delegations = [{ validator: VAULT_C, hype: 10, lockedUntil: NOW - 1 }];
  const tiles = earnTiles({ deposits, followers, stake, delegations, rewardsHype: 0.5, hypePrice: 40, now: NOW });
  assert.deepEqual(tiles, { deposits: 1000 + 500 + 15 * 40, earned: 40 - 5 + 0.5 * 40, withdrawNow: 1000 + 12 * 40, partial: false }, "a loss in a vault counts against what was earned");
  const noPrice = earnTiles({ deposits, followers, stake, delegations, rewardsHype: 0.5, hypePrice: null, now: NOW });
  assert.deepEqual(noPrice, { deposits: 1500, earned: 35, withdrawNow: 1000, partial: true });
  const unread = earnTiles({ deposits, followers: new Map(), stake: null, delegations: null, rewardsHype: null, hypePrice: 40, now: NOW });
  assert.deepEqual(unread, { deposits: 1500, earned: 0, withdrawNow: 1000, partial: true });
  assert.deepEqual(earnTiles({ deposits: [], followers: new Map(), stake: { delegated: 0, undelegated: 0, pending: 0 }, delegations: [], rewardsHype: 0, hypePrice: null, now: NOW }), { deposits: 0, earned: 0, withdrawNow: 0, partial: false }, "nothing in Earn, all read: zeros said plainly");
});
