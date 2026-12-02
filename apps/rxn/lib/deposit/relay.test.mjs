import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { PERPS_USDC, ROUTE_CHAINS, ROUTE_SOURCES, SPOT_USDC, askOf, asksSignature, baseUnits, checkQuote, isPermitPost, parseStatus, quoteRequest, sourceOf } from "./relay.ts";
import { base58Decode, base58Encode, compileV0, isSolanaAddress, lookupAddresses } from "./solana-tx.ts";
import { typedDataJson } from "./route.ts";

/** Relay's live quotes on 1.11 (keyless, never signed) for placeholder addresses. */
const { quotes: Q } = JSON.parse(readFileSync(new URL("./fixtures/relay-quotes.json", import.meta.url), "utf8"));
/** Solana transactions compiled by @solana/web3.js 1.98.4 from Relay's instructions and mainnet's lookup tables on 1.11. */
const { cases: V0 } = JSON.parse(readFileSync(new URL("./fixtures/solana-v0.json", import.meta.url), "utf8"));

const OWNER = "0x1111111111111111111111111111111111111111";
const SOL_USER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const clone = (v) => JSON.parse(JSON.stringify(v));
const ask = (source, amount, sender = OWNER, unified = false) => {
  const a = askOf({ source, amount, owner: OWNER, sender, unified });
  assert.equal(typeof a, "object", String(a));
  return a;
};

test("the asks RXN sends Relay: its own sources only, amounts within decimals, the EVM sender is the account itself", () => {
  assert.equal(askOf({ source: "doge", amount: "1", owner: OWNER, sender: OWNER }), "Unknown source.");
  assert.equal(askOf({ source: "base-usdc", amount: "1.0000001", owner: OWNER, sender: OWNER }), "Not an amount.");
  assert.equal(askOf({ source: "base-usdc", amount: "0", owner: OWNER, sender: OWNER }), "Not an amount.");
  assert.equal(askOf({ source: "base-usdc", amount: "-1", owner: OWNER, sender: OWNER }), "Not an amount.");
  assert.equal(askOf({ source: "base-usdc", amount: "5", owner: OWNER, sender: "0x2222222222222222222222222222222222222222" }), "Not a sender.", "refunds go back to the account's own wallet");
  assert.equal(askOf({ source: "solana-usdc", amount: "5", owner: OWNER, sender: OWNER }), "Not a sender.", "Solana sends from a Solana address");
  assert.equal(askOf({ source: "base-usdc", amount: "5", owner: "nope", sender: OWNER }), "Not an account.");
  assert.equal(baseUnits("100", 6), 100_000_000n);
  assert.equal(baseUnits("0.01", 18), 10_000_000_000_000_000n);
  assert.equal(baseUnits("1e3", 6), null);
  for (const src of ROUTE_SOURCES) assert.ok(ROUTE_CHAINS.some((c) => c.chainId === src.chainId), src.id);
});

test("the quote request: USDC on Hyperliquid for the account — perps for a standard account, spot for a unified one — refunds to the sender, marked rxn.gg, no app fee", () => {
  const evm = quoteRequest(ask("base-usdc", "100"));
  assert.deepEqual(evm, {
    user: OWNER,
    recipient: OWNER,
    originChainId: 8453,
    destinationChainId: 1337,
    originCurrency: sourceOf("base-usdc").currency,
    destinationCurrency: PERPS_USDC,
    amount: "100000000",
    tradeType: "EXACT_INPUT",
    refundTo: OWNER,
    usePermit: true,
    referrer: "rxn.gg",
  });
  assert.equal(quoteRequest(ask("base-usdc", "100", OWNER, true)).destinationCurrency, SPOT_USDC);
  assert.equal(quoteRequest(ask("base-usdc", "100"), false).referrer, "rxn.gg", "the approval-and-deposit ask is marked too");
  const sol = quoteRequest(ask("solana-usdc", "20", SOL_USER));
  assert.equal(sol.user, SOL_USER);
  assert.equal(sol.refundTo, SOL_USER);
  assert.equal(sol.recipient, OWNER);
  assert.ok(!("usePermit" in sol));
  /* The same mark as the bridge's quotes; a label, not a fee. */
  for (const body of [evm, sol]) assert.ok(!("appFees" in body) && body.referrer === "rxn.gg");
});

test("Relay's live quotes pass the checks and come to the page cut down: one permit, one native deposit, one Solana deposit", () => {
  const permit = checkQuote(ask("base-usdc", "100"), Q["base-usdc-permit"]);
  assert.equal(typeof permit, "object", String(permit));
  assert.equal(permit.steps.length, 1);
  assert.equal(permit.steps[0].kind, "evm-sign");
  assert.equal(permit.steps[0].post.kind, "eip3009");
  assert.ok(permit.receive > 99.9 && permit.receive < 100);
  assert.ok(permit.receiveMin <= permit.receive);
  assert.ok(permit.relayFeeUsd > 0 && permit.relayFeeUsd < 0.1);

  const eth = checkQuote(ask("arbitrum-eth", "0.01"), Q["arbitrum-eth"]);
  assert.equal(eth.steps[0].kind, "evm-tx");
  assert.equal(eth.steps[0].tx.value, `0x${(10n ** 16n).toString(16)}`);
  assert.equal(eth.steps[0].tx.chainId, 42161);

  const sol = checkQuote(ask("solana-usdc", "20", SOL_USER), Q["solana-usdc"]);
  assert.equal(sol.steps[0].kind, "solana");
  assert.equal(sol.steps[0].lookupTables.length, 1);
  const native = checkQuote(ask("solana-sol", "0.2", SOL_USER), Q["solana-sol"]);
  assert.equal(native.steps[0].kind, "solana");
});

test("a quote that pays another account, another currency, takes another amount or carries an app fee is refused", () => {
  const a = ask("base-usdc", "100");
  const base = Q["base-usdc-permit"];
  const tamper = (fn) => {
    const q = clone(base);
    fn(q);
    return checkQuote(a, q);
  };
  assert.match(tamper((q) => (q.details.recipient = "0x2222222222222222222222222222222222222222")), /another account/);
  assert.match(tamper((q) => (q.details.currencyOut.currency.address = SPOT_USDC)), /USDC on Hyperliquid/, "perps asked, spot answered");
  assert.match(tamper((q) => (q.details.currencyOut.currency.chainId = 999)), /USDC on Hyperliquid/, "HyperEVM is not HyperCore");
  assert.match(tamper((q) => (q.details.currencyIn.amount = "1000000000")), /something else/);
  assert.match(tamper((q) => (q.fees.app.amount = "1")), /app fee/);
  assert.match(tamper((q) => (q.steps[0].items[0].data.sign.value.from = "0x2222222222222222222222222222222222222222")), /another address/);
  assert.match(tamper((q) => (q.steps[0].items[0].data.sign.value.value = "200000000")), /another amount/);
  assert.match(tamper((q) => (q.steps[0].items[0].data.sign.domain.chainId = 1)), /another chain/);
  assert.match(tamper((q) => (q.steps[0].items[0].data.post.endpoint = "/execute/swap")), /does not send/);
  assert.match(tamper((q) => (q.steps[0].id = "swap")), /does not take/);
  assert.match(checkQuote(a, { message: "Amount too low" }), /Amount too low/);
});

test("a transaction from someone else, on another chain, or sending more than asked is refused", () => {
  const a = ask("arbitrum-eth", "0.01");
  const tamper = (fn) => {
    const q = clone(Q["arbitrum-eth"]);
    fn(q.steps[0].items[0].data);
    return checkQuote(a, q);
  };
  assert.match(tamper((d) => (d.from = "0x2222222222222222222222222222222222222222")), /not the one asked/);
  assert.match(tamper((d) => (d.chainId = 1)), /not the one asked/);
  assert.match(tamper((d) => (d.value = "20000000000000000")), /another amount/);
  assert.match(tamper((d) => (d.value = "1")), /another amount/, "exactly the amount, not less either");
  // A token sends no value at all.
  const usdc = ask("base-usdc", "100");
  const q = clone(Q["arbitrum-eth"]);
  Object.assign(q.details.currencyIn, { amount: "100000000", currency: { chainId: 8453, address: sourceOf("base-usdc").currency } });
  Object.assign(q.steps[0].items[0].data, { chainId: 8453 });
  assert.match(checkQuote(usdc, q), /more than asked/);
});

test("a Solana transaction that asks another signer is refused", () => {
  const q = clone(Q["solana-usdc"]);
  q.steps[0].items[0].data.instructions[0].keys.push({ pubkey: "Dodg2HifwU8rmaVVyMyUZDGTRbqAJTyVYxXPwcbNpBKc", isSigner: true, isWritable: false });
  assert.match(checkQuote(ask("solana-usdc", "20", SOL_USER), q), /another signer/);
});

test("the Solana transaction compiles byte for byte as @solana/web3.js 1.98.4 compiles it", () => {
  for (const [name, c] of Object.entries(V0)) {
    const lookupTables = c.lookupTables.map((t) => ({ key: t.key, addresses: lookupAddresses(new Uint8Array(Buffer.from(t.data, "base64"))) }));
    const ours = compileV0({ payer: c.payer, instructions: c.instructions, lookupTables, recentBlockhash: c.recentBlockhash });
    assert.equal(Buffer.from(ours).toString("base64"), c.web3, name);
  }
  const c = Object.values(V0)[0];
  const bad = { ...c.instructions[0], keys: [...c.instructions[0].keys, { pubkey: "Dodg2HifwU8rmaVVyMyUZDGTRbqAJTyVYxXPwcbNpBKc", isSigner: true, isWritable: true }] };
  assert.throws(() => compileV0({ payer: c.payer, instructions: [bad], lookupTables: [], recentBlockhash: c.recentBlockhash }), /Only your own address/);
});

test("base58 both ways, Solana addresses", () => {
  for (const text of ["11111111111111111111111111111111", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "1", "3yZe7d"]) assert.equal(base58Encode(base58Decode(text)), text);
  assert.equal(isSolanaAddress("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), true);
  assert.equal(isSolanaAddress("0x1111111111111111111111111111111111111111"), false);
  assert.equal(isSolanaAddress("3yZe7d"), false);
});

test("status and permits as Relay names them", () => {
  assert.deepEqual(parseStatus({ status: "success", inTxHashes: ["0xa", "0xc"], txHashes: ["0xb"] }), { status: "success", inTxs: ["0xa", "0xc"], outTx: "0xb", reason: null });
  assert.equal(parseStatus({ status: "teleported" }).status, "unknown");
  assert.equal(parseStatus(null).status, "unknown");
  const id = "0x" + "ab".repeat(32);
  assert.equal(isPermitPost({ kind: "eip3009", requestId: id, api: "swap" }), true);
  assert.equal(isPermitPost({ kind: "claim", requestId: id }), false, "an app-fee claim is no deposit");
  assert.equal(isPermitPost({ kind: "eip3009", requestId: "0x1" }), false);
});

test("typed data for the wallet carries the domain's own type, in the standard's order", () => {
  const sign = Q["base-usdc-permit"].steps[0].items[0].data.sign;
  const json = JSON.parse(typedDataJson({ domain: sign.domain, types: sign.types, primaryType: sign.primaryType, message: sign.value }));
  assert.deepEqual(json.types.EIP712Domain, [
    { name: "name", type: "string" },
    { name: "version", type: "string" },
    { name: "chainId", type: "uint256" },
    { name: "verifyingContract", type: "address" },
  ]);
  assert.equal(json.primaryType, "ReceiveWithAuthorization");
  assert.equal(json.message.value, "100000000");
});

/* ---------------------------------------------------- what is signed -- */

const encodeDeposit = async (fn, args) => {
  const { encodeFunctionData } = await import("viem");
  const abi = [
    { type: "function", name: "depositNative", stateMutability: "payable", inputs: [{ name: "depositor", type: "address" }, { name: "id", type: "bytes32" }], outputs: [] },
    { type: "function", name: "depositErc20", stateMutability: "nonpayable", inputs: [{ name: "depositor", type: "address" }, { name: "token", type: "address" }, { name: "amount", type: "uint256" }, { name: "id", type: "bytes32" }], outputs: [] },
  ];
  return encodeFunctionData({ abi, functionName: fn, args });
};
const ID = "0x" + "11".repeat(32);

test("a permit is USDC's own ReceiveWithAuthorization to Relay's approval proxy, exactly the amount, for a day — nothing else is signed", () => {
  const a = ask("base-usdc", "100");
  const now = Math.floor(Date.parse("2026-11-01T12:00:00Z") / 1000);
  const tamper = (fn) => {
    const q = clone(Q["base-usdc-permit"]);
    fn(q.steps[0].items[0].data);
    return checkQuote(a, q, now);
  };
  assert.equal(typeof tamper(() => undefined), "object", "the live permit passes");
  assert.match(tamper((d) => (d.sign.value.to = "0x000000000000000000000000000000000000dead")), /someone RXN does not know/);
  assert.match(tamper((d) => (d.sign.domain.verifyingContract = "0x000000000000000000000000000000000000dead")), /another chain or coin/);
  assert.match(tamper((d) => (d.sign.primaryType = "TransferWithAuthorization")), /does not take/);
  assert.match(
    tamper((d) => {
      d.sign.primaryType = "PermitTransferFrom";
      d.sign.types = { PermitTransferFrom: [{ name: "permitted", type: "TokenPermissions" }], TokenPermissions: [{ name: "token", type: "address" }, { name: "amount", type: "uint256" }] };
      d.sign.value = { permitted: { token: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", amount: (2n ** 256n - 1n).toString() }, spender: "0x000000000000000000000000000000000000dead" };
      d.post.body.kind = "permit2";
    }),
    /does not take/,
    "a Permit2 for everything to anyone",
  );
  assert.match(tamper((d) => d.sign.types.ReceiveWithAuthorization.push({ name: "extra", type: "address" })), /not USDC’s/);
  assert.match(tamper((d) => (d.sign.types.Other = [])), /not USDC’s/);
  assert.match(tamper((d) => (d.sign.value.validBefore = now + 30 * 86_400)), /lasts too long/);
  assert.match(tamper((d) => (d.post.body.requestId = "0x" + "22".repeat(32))), /somewhere RXN does not send/, "the permit belongs to the order the page follows");
  assert.match(tamper((d) => (d.post.body.kind = "multicall-authorization")), /somewhere RXN does not send/);
});

test("an EVM deposit is Relay's depository with the person as depositor and exactly the amount; an approval only to Relay, never more", async () => {
  const native = ask("arbitrum-eth", "0.01");
  const tamperTx = (a, base, fn) => {
    const q = clone(base);
    fn(q.steps[0].items[0].data);
    return checkQuote(a, q);
  };
  assert.match(tamperTx(native, Q["arbitrum-eth"], (d) => (d.to = "0x000000000000000000000000000000000000dead")), /somewhere RXN does not send/);
  const other = await encodeDeposit("depositNative", ["0x2222222222222222222222222222222222222222", ID]);
  assert.match(tamperTx(native, Q["arbitrum-eth"], (d) => (d.data = other)), /not the person’s/);
  assert.match(tamperTx(native, Q["arbitrum-eth"], (d) => (d.data = "0xa9059cbb")), /not the person’s/, "not a deposit at all");

  /* A token: an approval and a deposit, made from the native fixture's shape. */
  const usdc = ask("base-usdc", "100");
  const token = sourceOf("base-usdc").currency;
  const { encodeFunctionData, erc20Abi } = await import("viem");
  const flow = (approve, deposit) => {
    const q = clone(Q["arbitrum-eth"]);
    Object.assign(q.details.currencyIn, { amount: "100000000", currency: { chainId: 8453, address: token } });
    const base = q.steps[0];
    q.steps = [
      { ...clone(base), id: "approve", items: [{ ...clone(base.items[0]), data: { from: OWNER, to: token, data: approve, value: "0", chainId: 8453 } }] },
      { ...clone(base), id: "deposit", items: [{ ...clone(base.items[0]), data: { from: OWNER, to: "0x4cd00e387622c35bddb9b4c962c136462338bc31", data: deposit, value: "0", chainId: 8453 } }] },
    ];
    return checkQuote(usdc, q);
  };
  const okApprove = encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: ["0x4cd00e387622c35bddb9b4c962c136462338bc31", 100_000_000n] });
  const okDeposit = await encodeDeposit("depositErc20", [OWNER, token, 100_000_000n, ID]);
  const good = flow(okApprove, okDeposit);
  assert.equal(typeof good, "object", String(good));
  assert.deepEqual(good.steps.map((s) => s.id), ["approve", "deposit"]);
  assert.match(flow(encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: ["0x000000000000000000000000000000000000dead", 100_000_000n] }), okDeposit), /beyond the deposit/);
  assert.match(flow(encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: ["0x4cd00e387622c35bddb9b4c962c136462338bc31", 2n ** 256n - 1n] }), okDeposit), /beyond the deposit/, "an unlimited approval");
  assert.match(flow(encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: ["0x000000000000000000000000000000000000dead", 100_000_000n] }), okDeposit), /not an approval/);
  assert.match(flow(okApprove, await encodeDeposit("depositErc20", [OWNER, token, 200_000_000n, ID])), /not the person’s/);
  assert.match(flow(okApprove, await encodeDeposit("depositErc20", ["0x2222222222222222222222222222222222222222", token, 100_000_000n, ID])), /not the person’s/);
});

test("a Solana deposit is Relay's depository program alone: the person signs and deposits exactly the amount, into Relay's vault, of the mint asked", () => {
  const a = ask("solana-usdc", "20", SOL_USER);
  const tamper = (fn) => {
    const q = clone(Q["solana-usdc"]);
    fn(q.steps[0].items[0].data);
    return checkQuote(a, q);
  };
  assert.match(tamper((d) => (d.instructions[0].programId = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")), /program RXN does not know/, "a direct token transfer");
  assert.match(tamper((d) => d.instructions.push(clone(d.instructions[0]))), /not one deposit/);
  assert.match(tamper((d) => (d.instructions[0].data = d.instructions[0].data.slice(0, 16) + "00e1f50500000000" + d.instructions[0].data.slice(32))), /another amount/, "100 USDC in the data, 20 asked");
  assert.match(tamper((d) => (d.instructions[0].data = "0d9e0ddf5fd51c06" + d.instructions[0].data.slice(16))), /not a deposit/, "a native deposit for a token");
  assert.match(tamper((d) => (d.instructions[0].keys[3].pubkey = "Dodg2HifwU8rmaVVyMyUZDGTRbqAJTyVYxXPwcbNpBKc")), /not the person’s/, "another vault");
  assert.match(tamper((d) => (d.instructions[0].keys[4].pubkey = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB")), /not the person’s/, "another mint");
  assert.match(tamper((d) => (d.instructions[0].keys[2].pubkey = "Dodg2HifwU8rmaVVyMyUZDGTRbqAJTyVYxXPwcbNpBKc")), /not the person’s/, "another depositor");
});

test("Relay's summary bounds what is shown: a slippage floor, and no fee or time it did not say", () => {
  const a = ask("base-usdc", "100");
  const q = clone(Q["base-usdc-permit"]);
  q.details.currencyOut.minimumAmount = "1";
  assert.match(checkQuote(a, q), /slippage/);
  const r = clone(Q["base-usdc-permit"]);
  delete r.fees.relayerService;
  delete r.details.timeEstimate;
  const checked = checkQuote(a, r);
  assert.equal(checked.relayFeeUsd, null);
  assert.equal(checked.seconds, null);
  assert.ok(checked.gasUsd !== null);
});

test("the set of steps moves the amount once: a step repeated or out of order is refused", async () => {
  const twice = (name, a) => {
    const q = clone(Q[name]);
    q.steps.push(clone(q.steps[0]));
    return checkQuote(a, q, Math.floor(Date.parse("2026-11-01T12:00:00Z") / 1000));
  };
  assert.match(twice("arbitrum-eth", ask("arbitrum-eth", "0.01")), /not one deposit/, "two native deposits");
  assert.match(twice("solana-usdc", ask("solana-usdc", "20", SOL_USER)), /not one deposit/, "two Solana deposits");
  assert.match(twice("base-usdc-permit", ask("base-usdc", "100")), /not one deposit/, "two permits");
  /* A permit and an approval, or the deposit before its approval. */
  const { encodeFunctionData, erc20Abi } = await import("viem");
  const token = sourceOf("base-usdc").currency;
  const approve = { id: "approve", kind: "transaction", requestId: Q["base-usdc-permit"].steps[0].requestId, items: [{ status: "incomplete", data: { from: OWNER, to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: ["0x4cd00e387622c35bddb9b4c962c136462338bc31", 100_000_000n] }), value: "0", chainId: 8453 } }] };
  const mixed = clone(Q["base-usdc-permit"]);
  mixed.steps.push(approve);
  assert.match(checkQuote(ask("base-usdc", "100"), mixed, Math.floor(Date.parse("2026-11-01T12:00:00Z") / 1000)), /not one deposit/);
  const deposit = { ...clone(approve), id: "deposit", items: [{ status: "incomplete", data: { from: OWNER, to: "0x4cd00e387622c35bddb9b4c962c136462338bc31", data: await encodeDeposit("depositErc20", [OWNER, token, 100_000_000n, ID]), value: "0", chainId: 8453 } }] };
  const reversed = clone(Q["base-usdc-permit"]);
  reversed.steps = [deposit, approve];
  assert.match(checkQuote(ask("base-usdc", "100"), reversed), /not one deposit/, "the deposit before its approval");
  const ordered = clone(Q["base-usdc-permit"]);
  ordered.steps = [approve, deposit];
  assert.equal(typeof checkQuote(ask("base-usdc", "100"), ordered), "object", "an approval, then the deposit");
});

test("Solana: Relay's depository account and the programs it calls are pinned too", () => {
  const a = ask("solana-usdc", "20", SOL_USER);
  const tamper = (fn) => {
    const q = clone(Q["solana-usdc"]);
    fn(q.steps[0].items[0].data.instructions[0].keys);
    return checkQuote(a, q);
  };
  assert.match(tamper((k) => (k[0].pubkey = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM")), /not the person’s/, "another depository account");
  assert.match(tamper((k) => (k[7].pubkey = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb")), /not the person’s/, "another token program");
  assert.match(tamper((k) => k.push({ pubkey: "Dodg2HifwU8rmaVVyMyUZDGTRbqAJTyVYxXPwcbNpBKc", isSigner: false, isWritable: true })), /not the person’s/, "an extra account");
});

test("an approval is the depository's alone; any refused quote that asks a signature may be asked again as approval + deposit", async () => {
  const { encodeFunctionData, erc20Abi } = await import("viem");
  const token = sourceOf("base-usdc").currency;
  const q = clone(Q["arbitrum-eth"]);
  Object.assign(q.details.currencyIn, { amount: "100000000", currency: { chainId: 8453, address: token } });
  const base = q.steps[0];
  q.steps = [
    { ...clone(base), id: "approve", items: [{ ...clone(base.items[0]), data: { from: OWNER, to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: ["0xccc88a9d1b4ed6b0eaba998850414b24f1c315be", 100_000_000n] }), value: "0", chainId: 8453 } }] },
    { ...clone(base), id: "deposit", items: [{ ...clone(base.items[0]), data: { from: OWNER, to: "0x4cd00e387622c35bddb9b4c962c136462338bc31", data: await encodeDeposit("depositErc20", [OWNER, token, 100_000_000n, ID]), value: "0", chainId: 8453 } }] },
  ];
  assert.match(checkQuote(ask("base-usdc", "100"), q), /beyond the deposit/, "the proxy as spender before a depository deposit");
  /* Relay's v3.2 permit: a second signature under its own id — refused, and the server asks again without a permit. */
  const v32 = clone(Q["base-usdc-permit"]);
  v32.steps.push({ ...clone(v32.steps[0]), id: "authorize2" });
  assert.match(checkQuote(ask("base-usdc", "100"), v32), /does not take/);
  assert.equal(asksSignature(v32), true);
  assert.equal(asksSignature(Q["arbitrum-eth"]), false);
});
