import assert from "node:assert/strict";
import test from "node:test";

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { recoverUserSigner, signUserActionWithKey, userSignedTypedData } from "./signing.ts";
import { arrivesCents, centsText, maxWithdrawCents, withdrawAction, withdrawCents, withdrawFunds, withdrawProblem, WITHDRAW_FEE_USDC } from "./withdraw.ts";

test("the funds a withdrawal weighs: a standard account's withdrawable of its value, a unified account's free spot USDC", () => {
  assert.deepEqual(withdrawFunds({ unified: false, perps: { withdrawable: 40.5, accountValue: 120 }, spotUsdc: { total: 999, hold: 0 } }), { available: 40.5, total: 120 }, "the perps, never spot, for a standard account");
  assert.deepEqual(withdrawFunds({ unified: true, perps: { withdrawable: 0, accountValue: 0 }, spotUsdc: { total: 100, hold: 30 } }), { available: 70, total: 100 }, "spot's total − hold for a unified account");
  assert.deepEqual(withdrawFunds({ unified: true, perps: null, spotUsdc: { total: 10, hold: 25 } }), { available: 0, total: 10 }, "never below nothing");
  assert.equal(withdrawFunds({ unified: false, perps: null, spotUsdc: null }), null, "unread is unread, not zero");
  assert.equal(withdrawFunds({ unified: true, perps: { withdrawable: 5, accountValue: 5 }, spotUsdc: null }), null);
});

test("an amount is whole cents, typed or by «Max» — never more than the account has", () => {
  assert.equal(withdrawCents("12.5"), 1250);
  assert.equal(withdrawCents("12."), 1200);
  assert.equal(withdrawCents(" 3 "), 300);
  for (const bad of ["", ".5", "1.234", "-1", "1e3", "0", "0.00", "abc", "1,5"]) assert.equal(withdrawCents(bad), null, bad);
  assert.equal(maxWithdrawCents({ available: 40.509, total: 50 }), 4050, "rounded down");
  assert.equal(maxWithdrawCents({ available: 0.29, total: 0.29 }), 29);
  assert.equal(maxWithdrawCents({ available: 123.45, total: 250 }), 12345, "a float a hair under its cents is still those cents");
  assert.equal(maxWithdrawCents({ available: 10.00999999, total: 20 }), 1000, "never a hundred-millionth more than the account has");
  assert.equal(maxWithdrawCents(null), 0);
  assert.equal(centsText(1250), "12.5");
  assert.equal(centsText(1205), "12.05");
  assert.equal(centsText(300), "3");
  assert.equal(arrivesCents(1250), 1150, "Hyperliquid's $1 fee");
});

test("why an amount cannot go out: the fee, the margin positions hold, the balance — each in its own word", () => {
  const funds = { available: 40, total: 120 };
  assert.equal(WITHDRAW_FEE_USDC, 1);
  assert.equal(withdrawProblem(100, funds), "fee", "1 USDC brings nothing");
  assert.equal(withdrawProblem(101, funds), null);
  assert.equal(withdrawProblem(4000, funds), null, "all of what is available");
  assert.equal(withdrawProblem(4001, funds), "margin", "the account has it, positions hold it");
  assert.equal(withdrawProblem(12000, funds), "margin");
  assert.equal(withdrawProblem(12001, funds), "balance");
  assert.equal(withdrawProblem(500, null), "unread");
});

test("the withdraw3 action: to the signer's own address, cents on the wire, the time its nonce — and the wallet's own signature", async () => {
  const key = generatePrivateKey();
  const me = privateKeyToAccount(key).address;
  const action = withdrawAction({ destination: me, cents: 2550, signatureChainId: 42161, time: 1_762_300_000_000 });
  assert.deepEqual(action, { type: "withdraw3", signatureChainId: "0xa4b1", hyperliquidChain: "Mainnet", destination: me.toLowerCase(), amount: "25.5", time: 1_762_300_000_000 });
  const data = userSignedTypedData("withdraw", action);
  assert.equal(data.primaryType, "HyperliquidTransaction:Withdraw");
  assert.deepEqual(Object.keys(data.message), ["hyperliquidChain", "destination", "amount", "time"], "only the fields the type names");
  assert.equal(data.domain.chainId, 42161);
  const signature = await signUserActionWithKey(key, "withdraw", action);
  assert.equal(await recoverUserSigner("withdraw", action, signature), me.toLowerCase());
  assert.throws(() => withdrawAction({ destination: me, cents: 100, signatureChainId: 1, time: 1 }), /fee/);
  assert.throws(() => withdrawAction({ destination: "nope", cents: 500, signatureChainId: 1, time: 1 }), /address/);
  assert.throws(() => withdrawAction({ destination: me, cents: 5.5, signatureChainId: 1, time: 1 }), /fee/);
});
