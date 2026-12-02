import { test } from "node:test";
import assert from "node:assert/strict";
import { downToCent, fitSpendUsd, polymarketWalletUsd } from "./agg-fit.ts";

// A buy that asks for more than the person's Polymarket wallet holds: what the wallet holds, as AGG lists the
// wallets linked to the account, and the sum that fits — made-up addresses only.
const WALLET = "0x7e57000000000000000000000000000000000a11";
const POCKET = "0x7e57000000000000000000000000000000000d01";
const row = (tokenSymbol, chains) => ({ tokenSymbol, totalRaw: "0", decimals: 6, chains });
const chain = (over) => ({ chainId: 137, tokenAddress: "0x7e57000000000000000000000000000000000c01", balanceRaw: "0", decimals: 6, lastSyncedAt: "2026-11-20T18:00:00.000Z", ...over });

test("the Polymarket wallet: its USDC.e waiting to be wrapped and its pUSD, on Polygon, in their own decimals", () => {
  const answer = {
    cash: [
      row("USDC.e", [chain({ tokenSymbol: "USDC.e", balanceRaw: "4975077", address: POCKET, walletAddress: WALLET, custodyKind: "DEPOSIT_WALLET" })]),
      row("USDC", [chain({ chainId: 42161, balanceRaw: "12000000", address: WALLET, custodyKind: "EOA" }), chain({ balanceRaw: "1000000", address: WALLET, custodyKind: "EOA" })]),
      row("pUSD", [chain({ balanceRaw: "250000", availableRaw: "200000", address: POCKET, custodyKind: "DEPOSIT_WALLET" })]),
    ],
    positions: [],
  };
  assert.equal(polymarketWalletUsd(answer), 5.175077, "USDC.e 4.975077 and pUSD 0.20 spendable; the wallet's own USDC elsewhere is not the Polymarket wallet's");
});

test("no Polymarket wallet named — nothing said of it; rows that do not read are left out", () => {
  assert.equal(polymarketWalletUsd({ cash: [row("USDC", [chain({ balanceRaw: "5000000", custodyKind: "EOA" })])] }), null);
  assert.equal(polymarketWalletUsd(null), null);
  assert.equal(polymarketWalletUsd({ cash: "x" }), null);
  assert.equal(polymarketWalletUsd({ cash: [row("USDC.e", [chain({ balanceRaw: "-1", custodyKind: "DEPOSIT_WALLET" }), chain({ chainId: 8453, balanceRaw: "9000000", custodyKind: "DEPOSIT_WALLET" })])] }), null, "a balance that is no number, a wallet on another chain");
  assert.equal(polymarketWalletUsd({ cash: [row("USDT", [chain({ balanceRaw: "9000000", custodyKind: "DEPOSIT_WALLET" })])] }), null, "a token a Polymarket buy does not pay with");
  assert.equal(polymarketWalletUsd({ cash: [row("USDC.e", [chain({ balanceRaw: "0", custodyKind: "DEPOSIT_WALLET" })])] }), 0, "an empty wallet is said empty");
});

test("the sum that fits: $4.975 in the wallet at RXN's 0.5 % — $4.90; never more than is there, never under a dollar", () => {
  assert.equal(fitSpendUsd(4.975077, 50), 4.9);
  assert.equal(downToCent(4.975077), 4.97);
  assert.equal(fitSpendUsd(10, 50), 9.8);
  assert.equal(fitSpendUsd(10, 0), 9.9);
  assert.equal(fitSpendUsd(1.05, 50), 1, "the least buy still fits");
  assert.equal(fitSpendUsd(1.0, 50), null, "under a dollar with the fees: none");
  assert.equal(fitSpendUsd(0, 50), null);
  assert.equal(fitSpendUsd(null, 50), null);
  assert.equal(fitSpendUsd(Number.NaN, 50), null);
  for (const have of [1.5, 2.37, 4.975077, 9.99, 25, 113.4]) {
    const fit = fitSpendUsd(have, 50);
    assert.ok(fit === null || fit * (1 + 0.005 + 0.01) <= have + 1e-9, `${have}: ${fit} with its fees fits`);
  }
});
