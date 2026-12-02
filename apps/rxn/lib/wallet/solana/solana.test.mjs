/**
 * An RXN account opened with a Solana wallet, end to end without the network: a made-up Wallet Standard
 * wallet (`fixtures/stub-wallet.mjs`, a fixed Ed25519 seed) connects and signs the text, the account's key is made from
 * its signature, and the trading code's own approvals — the RXN key (`approveAgent`) and the builder's ceiling — go to
 * Hyperliquid's testnet as `fetch` records them, signed by the account. Three asks of the wallet before the first trade:
 * connect, the text, the deposit (the deposit's own signature is the deposit window's, `lib/deposit/route.ts`).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";

const { stubWallet } = await import("./fixtures/stub-wallet.mjs");
const { discoverSigners, signerOf, connectSigner, signText, signedTheText } = await import("./standard.ts");
const { ACCOUNT_STORE, browserMemory, HELD_SIGNS, HOLD_MS, SIGNATURE_CHAIN, solanaAccountSession } = await import("./account.ts");
const { accountMessage, deriveSolanaAccount } = await import("../../../engine/solana-account.ts");
const { recoverUserSigner } = await import("../../../engine/signing.ts");
const { openAgent } = await import("../../../engine/key-vault.ts");
const { approveBuilder, approveKey } = await import("../../trading/approvals.ts");
const { recoverMessageAddress } = await import("viem");

const VECTORS = JSON.parse(readFileSync(new URL("../../../engine/fixtures/solana-account-vectors.json", import.meta.url), "utf8"));
/** The stub's default seed is vector «a»: its account on rxn.gg, version 1. */
const ACCOUNT = VECTORS[0].address;
const SOLANA = VECTORS[0].solanaAddress;
const BUILDER = "0x4480DCF81D177A4295B4FF32393EBEDA35BB02E2";

function storage() {
  const data = new Map();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
}
function vault() {
  const data = new Map();
  return {
    get: async (id) => (data.has(id) ? structuredClone(data.get(id)) : undefined),
    put: async (id, value) => void data.set(id, structuredClone(value)),
    putIfAbsent: async (id, value) => {
      if (!data.has(id)) data.set(id, structuredClone(value));
      return structuredClone(data.get(id));
    },
    delete: async (id) => void data.delete(id),
  };
}
const home = () => ({ vault: vault(), local: storage(), window: { name: "", top: 1, self: 1 } });

/** Hyperliquid's testnet as `fetch` sees it: the recorded answer to an approval, every request kept. */
function venue(answer = () => ({ status: "ok", response: { type: "default" } })) {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    sent.push({ url: String(url), body });
    return new Response(JSON.stringify(answer(body)), { status: 200 });
  };
  return sent;
}

/** A session over the stub, its asks and what it told the page. */
function session({ decline = false, confirm = true, memory = storage(), holdMs = HOLD_MS, derive, now } = {}) {
  const stub = stubWallet({ decline });
  const signer = signerOf(stub.wallet);
  const told = [];
  const confirms = [];
  const s = solanaAccountSession({
    signers: () => [signer],
    memory: browserMemory(memory),
    network: "testnet",
    holdMs,
    now,
    derive,
    hooks: {
      pick: async (list) => list[0] ?? null,
      confirm: async (why, text) => {
        confirms.push({ why, text });
        return confirm;
      },
      tell: (moment) => told.push(moment),
    },
  });
  return { s, stub, signer, told, confirms, memory };
}

const asks = (stub, ask) => stub.log.filter((entry) => entry.ask === ask).length;

test("a Solana wallet is found the way it registers, only if it connects and signs a text", () => {
  const { wallet } = stubWallet();
  assert.ok(signerOf(wallet));
  assert.equal(signerOf({ ...wallet, features: { "standard:connect": wallet.features["standard:connect"] } }), null, "no signMessage: no account");
  assert.equal(signerOf({ ...wallet, chains: ["eip155:1"] }), null, "not a Solana wallet");
  const target = new EventTarget();
  let seen = [];
  const stop = discoverSigners(target, (list) => (seen = list));
  target.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: (api) => api.register(wallet) }));
  assert.deepEqual(seen.map((s) => s.name), ["Test Solana Wallet"]);
  stop();
});

test("connect: the wallet connects, the page shows the text, the wallet signs it — and the account is vector «a»'s, the key made on the device", async () => {
  const { s, stub, told, confirms, memory } = session();
  assert.deepEqual(await s.provider.request({ method: "eth_accounts" }), [], "nothing connected yet: nothing asked");
  assert.equal(stub.log.length, 0);
  const [account] = await s.provider.request({ method: "eth_requestAccounts" });
  assert.equal(account, ACCOUNT);
  assert.equal(asks(stub, "connect"), 1, "approval 1: connect");
  assert.equal(asks(stub, "signMessage"), 1, "approval 2: the text");
  assert.equal(stub.log.find((e) => e.ask === "signMessage").text, accountMessage(), "the very text the page showed");
  assert.deepEqual(confirms.map((c) => c.why), ["create"]);
  assert.equal(confirms[0].text, accountMessage());
  assert.deepEqual(told.map((m) => m.kind), ["connecting", "signing", "ready"]);
  assert.deepEqual(s.side(), { signer: s.side().signer, address: SOLANA });
  assert.equal(await s.provider.request({ method: "eth_chainId" }), "0x66eee", "Arbitrum Sepolia on testnet");
  assert.equal(SIGNATURE_CHAIN.mainnet, 42161);
  // Remembered: the account's address, never its key.
  const kept = memory.data.get(ACCOUNT_STORE);
  assert.deepEqual(JSON.parse(kept), { accounts: { [SOLANA]: ACCOUNT }, last: { wallet: "test solana wallet", solana: SOLANA }, checked: [] });
  assert.doesNotMatch(kept, /[0-9a-f]{64}/i, "no key in the browser's storage");
  assert.ok(s.heldUntil() > Date.now(), "the key is held in memory for the steps to the first trade");
});

test("the full path to approveAgent on testnet: three asks of the wallet before the first trade, the key and the ceiling signed by the account", async () => {
  const sent = venue();
  const { s, stub } = session();
  const [owner] = await s.provider.request({ method: "eth_requestAccounts" });
  // Ask 3 is the deposit in the Solana wallet (the deposit window's own signature); then the setup asks it nothing.
  const where = home();
  const key = await approveKey({ provider: s.provider, owner, days: 1, home: where, wait: async () => undefined });
  assert.equal(key.ok, true);
  const fee = await approveBuilder({ provider: s.provider, owner, builder: BUILDER });
  assert.equal(fee.ok, true);
  assert.equal(stub.log.length, 2, "connect and the text: the key held in memory signed the rest");
  assert.equal(sent.length, 2);
  const [agent, builder] = sent.map((r) => r.body);
  assert.equal(sent[0].url, "https://api.hyperliquid-testnet.xyz/exchange");
  assert.equal(agent.action.type, "approveAgent");
  assert.equal(agent.action.hyperliquidChain, "Testnet");
  assert.equal(agent.action.signatureChainId, "0x66eee");
  assert.match(agent.action.agentName, /^RXN valid_until \d{13}$/);
  assert.equal(await recoverUserSigner("approveAgent", agent.action, agent.signature), ACCOUNT, "the account itself approved the RXN key");
  assert.equal(builder.action.type, "approveBuilderFee");
  assert.equal(await recoverUserSigner("approveBuilderFee", builder.action, builder.signature), ACCOUNT);
  assert.equal((await openAgent(where.vault, owner)).address, key.value.address, "the RXN key lives as it always has: sealed in the browser");
});

test("once the key is no longer held, a master action asks the text again — and goes only for the account remembered", async () => {
  venue();
  let clock = Date.now();
  const { s, stub, confirms } = session({ now: () => clock });
  const [owner] = await s.provider.request({ method: "eth_requestAccounts" });
  clock += HOLD_MS + 1;
  assert.equal(s.heldUntil(), null);
  assert.equal((await approveBuilder({ provider: s.provider, owner, builder: BUILDER })).ok, true);
  assert.equal(asks(stub, "signMessage"), 2, "the text again");
  assert.deepEqual(confirms.map((c) => c.why), ["create", "action"]);
});

test("a signature that makes another account: no master action goes, and the page says why", async () => {
  const sent = venue();
  let calls = 0;
  const other = VECTORS[3];
  // The first signature makes the account; the next one — a wallet that does not sign the same way twice, another seed
  // behind the same address — makes another.
  const derive = async (input) => (calls++ === 0 ? deriveSolanaAccount(input) : deriveSolanaAccount({ solanaAddress: other.solanaAddress, signature: Buffer.from(other.signature, "hex") }));
  const { s, told } = session({ holdMs: 0, derive });
  const [owner] = await s.provider.request({ method: "eth_requestAccounts" });
  const outcome = await approveBuilder({ provider: s.provider, owner, builder: BUILDER });
  assert.deepEqual(outcome, { ok: false, reason: "ACCOUNT" });
  assert.equal(sent.length, 0, "nothing sent");
  assert.deepEqual(told.at(-1), { kind: "problem", problem: "mismatch" });
});

test("the same Solana address never switches silently to another account at connection", async () => {
  const memory = storage();
  memory.setItem(ACCOUNT_STORE, JSON.stringify({ accounts: { [SOLANA]: VECTORS[3].address }, last: null }));
  const { s, told } = session({ memory });
  await assert.rejects(s.provider.request({ method: "eth_requestAccounts" }), (e) => e.code === "ACCOUNT");
  assert.deepEqual(told.at(-1), { kind: "problem", problem: "mismatch" });
  assert.equal(s.side(), null);
});

test("declined: in the page before the wallet, or in the wallet — nothing made, nothing remembered", async () => {
  const before = session({ confirm: false });
  await assert.rejects(before.s.provider.request({ method: "eth_requestAccounts" }), (e) => e.code === 4001);
  assert.equal(asks(before.stub, "signMessage"), 0, "the wallet was not asked to sign");
  assert.equal(before.memory.data.get(ACCOUNT_STORE) ?? null, null);
  const inWallet = session({ decline: true });
  await assert.rejects(inWallet.s.provider.request({ method: "eth_requestAccounts" }), (e) => e.code === 4001);
  assert.equal(inWallet.s.side(), null);
});

test("the next visit: the account is found again without a window, and without its key", async () => {
  const memory = storage();
  const first = session({ memory });
  await first.s.provider.request({ method: "eth_requestAccounts" });
  // Another page in the same browser: the wallet still lets this site in (its accounts stand), nothing is asked.
  const stub = first.stub;
  const signer = signerOf(stub.wallet);
  const again = solanaAccountSession({ signers: () => [signer], memory: browserMemory(memory), network: "testnet", hooks: { pick: async () => signer, confirm: async () => true, tell: () => undefined } });
  const before = stub.log.length;
  assert.deepEqual(await again.provider.request({ method: "eth_accounts" }), [ACCOUNT]);
  assert.equal(stub.log.slice(before).filter((e) => !e.silent && e.ask !== "connect").length, 0, "no window");
  assert.equal(again.heldUntil(), null, "no key: the next master action asks the text");
});

test("export: a fresh signature, the same account's key; Disconnect drops the key and the wallet", async () => {
  const { s, stub, confirms } = session();
  await s.provider.request({ method: "eth_requestAccounts" });
  const key = await s.exportKey();
  const { privateKeyToAccount } = await import("viem/accounts");
  assert.equal(privateKeyToAccount(key).address.toLowerCase(), ACCOUNT);
  assert.equal(confirms.at(-1).why, "export");
  assert.equal(asks(stub, "signMessage"), 2, "export always asks: the held key is never handed out");
  await s.forget();
  assert.equal(s.heldUntil(), null);
  assert.equal(s.side(), null);
  assert.equal(asks(stub, "disconnect"), 1);
  assert.deepEqual(await s.provider.request({ method: "eth_accounts" }), []);
});

test("a signed message (a link to Telegram, a partner's claim) is the account's own; an EVM transaction is refused", async () => {
  const { s } = session();
  const [owner] = await s.provider.request({ method: "eth_requestAccounts" });
  const text = "rxn.gg wants you to sign in";
  const hex = `0x${Buffer.from(text).toString("hex")}`;
  const signature = await s.provider.request({ method: "personal_sign", params: [hex, owner] });
  assert.equal((await recoverMessageAddress({ message: text, signature })).toLowerCase(), ACCOUNT);
  await assert.rejects(s.provider.request({ method: "eth_sendTransaction", params: [{}] }), (e) => e.code === 4200);
  await assert.rejects(s.provider.request({ method: "personal_sign", params: [hex, VECTORS[3].address] }), (e) => e.code === "ACCOUNT");
});

test("the wallet's own pieces: connect silently finds nothing before a connect; a signature is only of the text's own bytes", async () => {
  const { wallet } = stubWallet();
  const signer = signerOf(wallet);
  assert.equal(await connectSigner(signer, true), null);
  const account = await connectSigner(signer);
  assert.equal(account.address, SOLANA);
  const prefixed = { ...signer, wallet: { ...wallet, accounts: wallet.accounts, features: { ...wallet.features, "solana:signMessage": { signMessage: async ({ message }) => [{ signedMessage: new Uint8Array([1, ...message]), signature: new Uint8Array(64) }] } } } };
  await assert.rejects(signText(prefixed, SOLANA, "x"), (e) => e.code === "SOLANA_BYTES");
});

test("SOL in one signature: a System transfer to the account's Unit address, checked byte for byte before the wallet sees it", async () => {
  const { lamportsOf, transferInstruction, isTransfer, SYSTEM_PROGRAM } = await import("./transfer.ts");
  const { compileV0 } = await import("../../deposit/solana-tx.ts");
  assert.equal(lamportsOf("1.5"), 1_500_000_000n);
  assert.equal(lamportsOf("0,25"), 250_000_000n);
  assert.equal(lamportsOf(".1"), 100_000_000n);
  for (const bad of ["", "0", "-1", "1.0000000001", "abc", "10001", "1e3"]) assert.equal(lamportsOf(bad), null, bad);
  const to = VECTORS[3].solanaAddress;
  const ix = transferInstruction(SOLANA, to, 1_500_000_000n);
  assert.equal(ix.programId, SYSTEM_PROGRAM);
  assert.equal(ix.data, "02000000002f685900000000", "instruction 2, the lamports little-endian");
  const tx = compileV0({ payer: SOLANA, instructions: [ix], lookupTables: [], recentBlockhash: "11111111111111111111111111111111" });
  assert.equal(isTransfer(tx, { from: SOLANA, to, lamports: 1_500_000_000n }), true);
  assert.equal(isTransfer(tx, { from: SOLANA, to, lamports: 1_500_000_001n }), false, "another amount");
  assert.equal(isTransfer(tx, { from: SOLANA, to: "11111111111111111111111111111112", lamports: 1_500_000_000n }), false, "another address");
  assert.equal(isTransfer(tx, { from: to, to: SOLANA, lamports: 1_500_000_000n }), false, "another payer");
  assert.throws(() => transferInstruction(SOLANA, "0xabc", 1n));
});

test("Solana Mobile's relay is named in one place of the policy and one of the code, the same", async () => {
  const { SEEKER_RELAY } = await import("../../csp.ts");
  const { SEEKER_RELAY_DOMAIN } = await import("./seeker.ts");
  assert.equal(SEEKER_RELAY, `wss://${SEEKER_RELAY_DOMAIN}`);
});

/** A wallet that hands the signed text back as Mobile Wallet Adapter does: the text, then its signature. */
function mobileStub(stub) {
  const sign = stub.wallet.features["solana:signMessage"].signMessage;
  const wallet = {
    ...stub.wallet,
    get accounts() {
      return stub.wallet.accounts;
    },
    features: {
      ...stub.wallet.features,
      "solana:signMessage": {
        version: "1.0.0",
        async signMessage(...inputs) {
          const [{ signature }] = await sign(...inputs);
          return [{ signedMessage: new Uint8Array([...inputs[0].message, ...signature]), signature }];
        },
      },
    },
  };
  return signerOf(wallet);
}

test("a phone's wallet (Mobile Wallet Adapter) hands back the text with its signature after it: taken — the same account as a browser's wallet", async () => {
  const stub = stubWallet();
  const signer = mobileStub(stub);
  await connectSigner(signer);
  const signature = await signText(signer, SOLANA, accountMessage());
  assert.equal((await deriveSolanaAccount({ solanaAddress: SOLANA, signature })).address, ACCOUNT);
  const text = new TextEncoder().encode("x");
  const sig = new Uint8Array(64).fill(7);
  assert.equal(signedTheText(text, text, sig), true, "the text itself");
  assert.equal(signedTheText(new Uint8Array([...text, ...sig]), text, sig), true, "the text, then its signature");
  assert.equal(signedTheText(sig, text, sig), true, "the signature alone: the Seeker's own wallet (seen on the device, 14.11.2026)");
  assert.equal(signedTheText(new Uint8Array(64).fill(8), text, sig), false, "64 other bytes");
  // The Seeker's wallet end to end: it hands back only the signature — the account is the same as any wallet's.
  const seekerStub = stubWallet();
  const sign = seekerStub.wallet.features["solana:signMessage"].signMessage;
  const seekerLike = signerOf({ ...seekerStub.wallet, get accounts() { return seekerStub.wallet.accounts; }, features: { ...seekerStub.wallet.features, "solana:signMessage": { version: "1.0.0", signMessage: async (...inputs) => { const [{ signature: s }] = await sign(...inputs); return [{ signedMessage: s, signature: s }]; } } } });
  await connectSigner(seekerLike);
  assert.equal((await deriveSolanaAccount({ solanaAddress: SOLANA, signature: await signText(seekerLike, SOLANA, accountMessage()) })).address, ACCOUNT);
  assert.equal(signedTheText(new Uint8Array([...text, ...new Uint8Array(64)]), text, sig), false, "the text, then other bytes");
  assert.equal(signedTheText(new Uint8Array([...sig, ...text]), text, sig), false, "the signature first");
  assert.equal(signedTheText(new Uint8Array([1, ...text]), text, sig), false, "a prefix");
  assert.equal(signedTheText(new Uint8Array([...text, 1]), text, sig), false, "a tail that is not the signature");
});

test("the key held signs the two approvals and nothing else: a withdrawal, a transfer, a signed text each ask the wallet again", async () => {
  assert.deepEqual([...HELD_SIGNS], ["HyperliquidTransaction:ApproveAgent", "HyperliquidTransaction:ApproveBuilderFee"]);
  venue();
  const { s, stub, confirms } = session();
  const [owner] = await s.provider.request({ method: "eth_requestAccounts" });
  assert.equal((await approveBuilder({ provider: s.provider, owner, builder: BUILDER })).ok, true);
  assert.equal(asks(stub, "signMessage"), 1, "an approval: the key held, no window");
  const typed = (primaryType, fields, message) => JSON.stringify({ domain: { name: "HyperliquidSignTransaction", version: "1", chainId: SIGNATURE_CHAIN.testnet, verifyingContract: "0x0000000000000000000000000000000000000000" }, types: { EIP712Domain: [], [primaryType]: fields }, primaryType, message });
  const withdraw = typed("HyperliquidTransaction:Withdraw", [{ name: "hyperliquidChain", type: "string" }, { name: "destination", type: "string" }, { name: "amount", type: "string" }, { name: "time", type: "uint64" }], { hyperliquidChain: "Testnet", destination: owner, amount: "1", time: "1" });
  assert.ok(s.heldUntil() !== null, "the key is still held");
  assert.match(await s.provider.request({ method: "eth_signTypedData_v4", params: [owner, withdraw] }), /^0x[0-9a-f]{130}$/);
  assert.equal(asks(stub, "signMessage"), 2, "a withdrawal: the wallet signs again, held key or not");
  await s.provider.request({ method: "personal_sign", params: [`0x${Buffer.from("hello").toString("hex")}`, owner] });
  assert.equal(asks(stub, "signMessage"), 3, "a signed text: the wallet again");
  assert.deepEqual(confirms.map((c) => c.why), ["create", "action", "action"], "each shown on the page before the wallet");
  // Each approval once: a second builder's ceiling within the hold is asked of the wallet.
  assert.equal((await approveBuilder({ provider: s.provider, owner, builder: BUILDER })).ok, true);
  assert.equal(asks(stub, "signMessage"), 4, "the same approval a second time: the wallet again");
});

test("the key held signs only this network's own approvals, and goes once both are signed", async () => {
  venue();
  const { s, stub } = session();
  const [owner] = await s.provider.request({ method: "eth_requestAccounts" });
  const approval = (chainId, hyperliquidChain, name = "HyperliquidSignTransaction") =>
    JSON.stringify({ domain: { name, version: "1", chainId, verifyingContract: "0x0000000000000000000000000000000000000000" }, types: { EIP712Domain: [], "HyperliquidTransaction:ApproveAgent": [{ name: "hyperliquidChain", type: "string" }, { name: "agentAddress", type: "address" }, { name: "agentName", type: "string" }, { name: "nonce", type: "uint64" }] }, primaryType: "HyperliquidTransaction:ApproveAgent", message: { hyperliquidChain, agentAddress: VECTORS[3].address, agentName: "RXN", nonce: "1" } });
  // An agent approved for mainnet from a testnet session, another chain, another domain: none is the key held's to sign.
  for (const [i, json] of [approval(SIGNATURE_CHAIN.testnet, "Mainnet"), approval(SIGNATURE_CHAIN.mainnet, "Testnet"), approval(SIGNATURE_CHAIN.testnet, "Testnet", "Exchange")].entries()) {
    await s.provider.request({ method: "eth_signTypedData_v4", params: [owner, json] });
    assert.equal(asks(stub, "signMessage"), 2 + i, "asked of the wallet");
  }
  // This network's own: the key held — the one made at connection, still there — signs it with no window.
  assert.ok(s.heldUntil() !== null);
  await s.provider.request({ method: "eth_signTypedData_v4", params: [owner, approval(SIGNATURE_CHAIN.testnet, "Testnet")] });
  assert.equal(asks(stub, "signMessage"), 4);
  assert.equal((await approveBuilder({ provider: s.provider, owner, builder: BUILDER })).ok, true);
  assert.equal(asks(stub, "signMessage"), 4, "the builder's ceiling: the key held, once");
  assert.equal(s.heldUntil(), null, "both approvals signed: the key is gone");
});

test("an account only read back from the browser's memory is not proven: money waits for this visit's own signature", async () => {
  // A memory someone wrote: this Solana address → another account, marked as checked.
  const planted = storage();
  const stub = stubWallet();
  const signer = signerOf(stub.wallet);
  await connectSigner(signer);
  planted.setItem(ACCOUNT_STORE, JSON.stringify({ accounts: { [SOLANA]: VECTORS[3].address }, last: { wallet: signer.id, solana: SOLANA }, checked: [SOLANA] }));
  const told = [];
  const s = solanaAccountSession({ signers: () => [signer], memory: browserMemory(planted), network: "testnet", hooks: { pick: async () => signer, confirm: async () => true, tell: (m) => told.push(m) } });
  assert.deepEqual(await s.provider.request({ method: "eth_accounts" }), [VECTORS[3].address], "shown as the memory says");
  assert.equal(s.checked(), false, "but not proven: no deposit goes to it");
  await assert.rejects(s.confirmSame(), (e) => e.code === "ACCOUNT");
  assert.deepEqual(told.at(-1), { kind: "problem", problem: "mismatch" });
  assert.equal(s.checked(), false);
  // The person's own account, remembered and checked on an earlier visit: one signature of this visit proves it again.
  const memory = storage();
  const first = session({ memory });
  await first.s.provider.request({ method: "eth_requestAccounts" });
  assert.equal(await first.s.confirmSame(), true);
  const again = solanaAccountSession({ signers: () => [first.signer], memory: browserMemory(memory), network: "testnet", hooks: { pick: async () => first.signer, confirm: async () => true, tell: () => undefined } });
  assert.deepEqual(await again.provider.request({ method: "eth_accounts" }), [ACCOUNT]);
  assert.equal(again.checked(), false);
  const before = asks(first.stub, "signMessage");
  assert.equal(await again.confirmSame(), true);
  assert.equal(asks(first.stub, "signMessage"), before + 1, "one signature of this visit");
  assert.equal(again.checked(), true);
});

test("Disconnect while the wallet is asked: what comes back signs nothing and holds nothing", async () => {
  const { s, stub } = session();
  const [owner] = await s.provider.request({ method: "eth_requestAccounts" });
  const sign = stub.wallet.features["solana:signMessage"].signMessage;
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  stub.wallet.features["solana:signMessage"].signMessage = async (...inputs) => {
    await gate;
    return sign(...inputs);
  };
  const pending = s.provider.request({ method: "personal_sign", params: [`0x${Buffer.from("hello").toString("hex")}`, owner] });
  await new Promise((resolve) => setTimeout(resolve, 10));
  await s.forget();
  release();
  await assert.rejects(pending, (e) => e.code === 4100);
  assert.equal(s.heldUntil(), null, "nothing held after Disconnect");
  assert.equal(s.side(), null);
});

test("a browser that cannot write its memory still passes the check, in this tab", async () => {
  const data = new Map();
  const readOnly = { getItem: (k) => data.get(k) ?? null, setItem: () => { throw new Error("QuotaExceededError"); } };
  const stub = stubWallet();
  const signer = signerOf(stub.wallet);
  const s = solanaAccountSession({ signers: () => [signer], memory: browserMemory(readOnly), network: "testnet", hooks: { pick: async () => signer, confirm: async () => true, tell: () => undefined } });
  await s.provider.request({ method: "eth_requestAccounts" });
  assert.equal(await s.confirmSame(), true, "said once, kept in the tab");
  assert.equal(s.checked(), true);
  assert.equal(asks(stub, "signMessage"), 2);
  assert.equal(await s.confirmSame(), true);
  assert.equal(asks(stub, "signMessage"), 2, "not asked again");
});

test("before the first money: one more signature must give the same account — asked once an account, remembered", async () => {
  const memory = storage();
  const { s, stub, confirms } = session({ memory });
  await s.provider.request({ method: "eth_requestAccounts" });
  assert.equal(s.checked(), false, "one signature made the account: not yet proven to come out the same twice");
  assert.equal(await s.confirmSame(), true);
  assert.equal(asks(stub, "signMessage"), 2);
  assert.equal(confirms.at(-1).why, "check");
  assert.equal(s.checked(), true);
  assert.equal(await s.confirmSame(), true);
  assert.equal(asks(stub, "signMessage"), 2, "asked once");
  assert.deepEqual(JSON.parse(memory.data.get(ACCOUNT_STORE)).checked, [SOLANA], "written down for the next visit");
  await s.forget();
  assert.deepEqual(JSON.parse(memory.data.get(ACCOUNT_STORE)).checked, [SOLANA], "Disconnect keeps it");
  // The person says no on the page: nothing asked of the wallet, nothing proven, no money step.
  const no = session({ confirm: true });
  await no.s.provider.request({ method: "eth_requestAccounts" });
  const refusing = solanaAccountSession({ signers: () => [no.signer], memory: browserMemory(no.memory), network: "testnet", hooks: { pick: async () => no.signer, confirm: async () => false, tell: () => undefined } });
  await refusing.provider.request({ method: "eth_accounts" });
  assert.equal(await refusing.confirmSame(), false);
  assert.equal(refusing.checked(), false);
});

test("a wallet that does not sign the same way twice is stopped before any money goes in", async () => {
  let calls = 0;
  const other = VECTORS[3];
  const derive = async (input) => (calls++ === 0 ? deriveSolanaAccount(input) : deriveSolanaAccount({ solanaAddress: other.solanaAddress, signature: Buffer.from(other.signature, "hex") }));
  const { s, told } = session({ derive });
  await s.provider.request({ method: "eth_requestAccounts" });
  await assert.rejects(s.confirmSame(), (e) => e.code === "ACCOUNT");
  assert.deepEqual(told.at(-1), { kind: "problem", problem: "mismatch" });
  assert.equal(s.checked(), false);
});

test("an account this browser knew, made again from a new signature at connection, is proven without another ask", async () => {
  const memory = storage();
  const first = session({ memory });
  await first.s.provider.request({ method: "eth_requestAccounts" });
  await first.s.forget();
  const again = session({ memory });
  await again.s.provider.request({ method: "eth_requestAccounts" });
  assert.equal(again.s.checked(), true, "two separate signatures, the same account");
  assert.equal(asks(again.stub, "signMessage"), 1);
});

test("a memory that names an account as proven without holding it proves nothing", () => {
  const memory = storage();
  memory.setItem(ACCOUNT_STORE, JSON.stringify({ accounts: { [SOLANA]: ACCOUNT }, last: null, checked: [SOLANA, VECTORS[3].solanaAddress, 7] }));
  assert.deepEqual(browserMemory(memory).read().checked, [SOLANA]);
  memory.setItem(ACCOUNT_STORE, JSON.stringify({ accounts: { [SOLANA]: ACCOUNT }, last: null }));
  assert.deepEqual(browserMemory(memory).read().checked, [], "written before the check existed: not proven");
});

test("which wallet a press asks: the row's own; on a Seeker the phone's wallet; the only one; otherwise the person picks", async () => {
  const { preferred, rowId, isSolanaAccount, SOLANA_ACCOUNT_ID } = await import("./store.ts");
  const { MWA_NAME } = await import("./mwa.ts");
  const { SEEKER_CONNECT_NAME } = await import("./seeker.ts");
  const of = (name) => ({ id: name.toLowerCase(), name, icon: null, wallet: {} });
  const [phantom, solflare, phone, seeker] = [of("Phantom"), of("Solflare"), of(MWA_NAME), of(SEEKER_CONNECT_NAME)];
  assert.equal(preferred([], false), null);
  assert.equal(preferred([phantom], false), phantom);
  assert.equal(preferred([phantom, solflare], false), "choose");
  assert.equal(preferred([phantom, solflare], false, "solflare"), solflare, "the row pressed");
  assert.equal(preferred([phantom, solflare], false, "backpack"), "choose", "a wallet that is gone: the person picks");
  assert.equal(preferred([phantom, phone], true), phone, "a Seeker: the phone's wallets");
  assert.equal(preferred([phone, seeker], true), seeker, "a Seeker in a build with the relay: Seeker Connect");
  assert.equal(preferred([phantom, phone], false), "choose");
  assert.equal(rowId(), SOLANA_ACCOUNT_ID);
  assert.equal(rowId(phantom), "solana-account:phantom");
  for (const id of [SOLANA_ACCOUNT_ID, "solana-account:phantom"]) assert.equal(isSolanaAccount(id), true, id);
  for (const id of ["walletconnect", "io.metamask", "solana-accountx", "", null, undefined]) assert.equal(isSolanaAccount(id), false, String(id));
});

test("no wallet app answered, or the wallet said no: the sheet does not stay on «Confirm in your wallet…»", async () => {
  const { MWA_NO_WALLET } = await import("./mwa.ts");
  const failing = (error) => {
    const stub = stubWallet();
    const wallet = { ...stub.wallet, features: { ...stub.wallet.features, "standard:connect": { version: "1.0.0", connect: async () => Promise.reject(error) } } };
    const signer = signerOf(wallet);
    const told = [];
    const s = solanaAccountSession({ signers: () => [signer], memory: browserMemory(storage()), network: "testnet", hooks: { pick: async () => signer, confirm: async () => true, tell: (m) => told.push(m) } });
    return { s, told };
  };
  // Mobile Wallet Adapter wraps its own error once at each step — twice at a connection: the word is two causes down.
  const none = failing(new Error("Found no installed wallet", { cause: new Error("Found no installed wallet", { cause: { code: MWA_NO_WALLET } }) }));
  await assert.rejects(none.s.provider.request({ method: "eth_requestAccounts" }));
  assert.deepEqual(none.told.at(-1), { kind: "problem", problem: "none" });
  for (const shape of [Object.assign(new Error("x"), { code: MWA_NO_WALLET }), new Error("x", { cause: { code: MWA_NO_WALLET } })]) {
    const once = failing(shape);
    await assert.rejects(once.s.provider.request({ method: "eth_requestAccounts" }));
    assert.deepEqual(once.told.at(-1), { kind: "problem", problem: "none" });
  }
  const no = failing(Object.assign(new Error("declined"), { code: 4001 }));
  await assert.rejects(no.s.provider.request({ method: "eth_requestAccounts" }), (e) => e.code === 4001);
  assert.deepEqual(no.told.at(-1), { kind: "stopped" });
  // A «no» at the signature itself: the same.
  const inWallet = session({ decline: false });
  inWallet.stub.wallet.features["solana:signMessage"].signMessage = async () => Promise.reject(Object.assign(new Error("declined"), { code: 4001 }));
  await assert.rejects(inWallet.s.provider.request({ method: "eth_requestAccounts" }), (e) => e.code === 4001);
  assert.deepEqual(inWallet.told.at(-1), { kind: "stopped" });
  assert.equal(inWallet.s.side(), null);
});

test("the package asks no other site for a font: the id it looks under first is the one the page fills, and its own words for «no wallet» and its name are the page's", async () => {
  const { MWA_FONT_ID, MWA_NAME, MWA_NO_WALLET, WEB_SHELL_MARK } = await import("./mwa.ts");
  const source = readFileSync(new URL("../../../node_modules/@solana-mobile/wallet-standard-mobile/lib/esm/index.browser.js", import.meta.url), "utf8");
  assert.ok(source.includes(`FONT_STYLESHEET_ID = "${MWA_FONT_ID}"`), "the package's id for its font");
  assert.match(source, /if \(document\.getElementById\(FONT_STYLESHEET_ID\)\) return;/, "an element under that id: the package loads nothing");
  assert.ok(source.includes(`"${MWA_NO_WALLET}"`), "the package's word for «no wallet answered»");
  assert.ok(source.includes(`SolanaMobileWalletAdapterWalletName = "${MWA_NAME}"`), "the name it registers under");
  assert.ok(source.includes(`userAgentString.includes("${WEB_SHELL_MARK}")`), "the word it knows the shell by");
  assert.match(readFileSync(new URL("./mwa.ts", import.meta.url), "utf8"), /withoutForeignFont\(typeof document === 'undefined' \? undefined : document\);\n\s+\/\/ No wallet answered[^\n]+\n\s+registerMwa\(/, "filled before the package registers");
});

test("the phone's wallets are offered in RXN's own shell — not in Chrome yet, in no other app's browser, at no desk", async () => {
  const { mobileWalletsHere, inWebShell, WEB_SHELL_MARK, MWA_NAME } = await import("./mwa.ts");
  assert.equal(MWA_NAME, "Mobile Wallet Adapter");
  assert.equal(WEB_SHELL_MARK, "Solana Mobile Web Shell");
  const chrome = "Mozilla/5.0 (Linux; Android 16; Seeker) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Mobile Safari/537.36";
  const webview = "Mozilla/5.0 (Linux; Android 16; Seeker Build/X; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/157.0.7000.10 Mobile Safari/537.36";
  const shell = `${webview} ${WEB_SHELL_MARK} RXNAndroid/1.1.0`;
  const desk = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36";
  assert.equal(mobileWalletsHere({ userAgent: shell }, true), true, "RXN for Android");
  assert.equal(mobileWalletsHere({ userAgent: chrome }, true), false, "Chrome on Android: its permission window would stand under RXN's own");
  assert.equal(mobileWalletsHere({ userAgent: webview }, true), false, "another app's browser");
  assert.equal(mobileWalletsHere({ userAgent: desk }, true), false, "a desk");
  assert.equal(mobileWalletsHere({ userAgent: `${desk} ${WEB_SHELL_MARK}` }, true), false, "the word alone, not on Android");
  assert.equal(mobileWalletsHere({ userAgent: shell }, false), false, "not a secure page");
  assert.equal(mobileWalletsHere(undefined, true), false);
  assert.equal(inWebShell({ userAgent: shell }), true);
  assert.equal(inWebShell({ userAgent: chrome }), false);
});

test("«Any network» out of Hyperliquid: the account moves to Ethereum when Relay's step asks, the wallet signs the authorization and the send, and Disconnect brings this network's own chain back", async () => {
  const { runSteps, stepError } = await import("../../bridge/client.ts");
  const { switchChain, walletChain } = await import("../../deposit/evm.ts");
  const { recoverTypedDataAddress } = await import("viem");
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response(JSON.stringify(String(url).includes("op=authorize") ? { ok: true } : { status: "ok", response: { type: "default" } }), { status: 200 });
  };
  const { s, stub, confirms } = session();
  const [owner] = await s.provider.request({ method: "eth_requestAccounts" });
  const moved = [];
  s.provider.on("chainChanged", (id) => moved.push(id));

  // A chain named badly moves nothing; the same chain again tells the page nothing.
  await assert.rejects(s.provider.request({ method: "wallet_switchEthereumChain", params: [{}] }), (e) => e.code === -32602);
  await assert.rejects(s.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x0" }] }), (e) => e.code === -32602);
  assert.equal(await s.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x66eee" }] }), null);
  assert.deepEqual(moved, []);
  assert.equal(await s.provider.request({ method: "eth_chainId" }), "0x66eee");

  // Relay's withdrawal from HyperCore: its nonce mapping is signed on Ethereum's domain, then Hyperliquid's own send.
  const ZERO = "0x0000000000000000000000000000000000000000";
  const typed = {
    domain: { name: "RelayNonceMapping", version: "2", chainId: 1, verifyingContract: ZERO },
    types: { NonceMapping: [{ name: "chainId", type: "string" }, { name: "wallet", type: "address" }, { name: "depositor", type: "address" }, { name: "id", type: "bytes32" }, { name: "nonce", type: "uint256" }] },
    primaryType: "NonceMapping",
    message: { chainId: "hyperliquid", wallet: owner, depositor: owner, id: `0x${"ab".repeat(32)}`, nonce: 7 },
  };
  const action = { hyperliquidChain: "Mainnet", destination: "0x1111111111111111111111111111111111111111", sourceDex: "spot", destinationDex: "spot", token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "14", fromSubAccount: "", nonce: 1_763_250_000_000 };
  const states = [];
  const quote = { steps: [{ kind: "hl-authorize", id: "authorize", typed, post: { type: "nonce-mapping" } }, { kind: "hl-send", id: "deposit", action }] };
  assert.equal(await runSteps(quote, null, { evm: s.provider, owner, solana: null }, (i, state) => states.push(`${i}:${state}`)), `hl:${action.nonce}`);
  assert.deepEqual(states, ["0:active", "0:done", "1:active", "1:done"], "no «Switch the wallet to Ethereum»");
  assert.deepEqual(moved, ["0x1"], "moved once, the page told");
  assert.equal(await walletChain(s.provider), 1);
  // Each a fresh signature of the wallet, each shown on the page first: neither is an approval the key held signs.
  assert.equal(asks(stub, "signMessage"), 3, "the text, then the authorization and the send");
  assert.deepEqual(confirms.map((c) => c.why), ["create", "action", "action"]);
  const authorize = sent.find((r) => r.url.includes("op=authorize"));
  assert.equal((await recoverTypedDataAddress({ ...typed, signature: authorize.body.signature })).toLowerCase(), owner, "the authorization: the account's, on Ethereum's domain");
  const send = sent.find((r) => r.url.endsWith("/exchange"));
  assert.equal(send.body.action.type, "sendAsset");
  assert.equal(send.body.action.signatureChainId, "0x1", "the send: signed on the chain the account is on now");

  // Moved, the key held still signs only this network's own approvals: the builder's ceiling named on Ethereum asks the wallet.
  assert.ok(s.heldUntil() !== null);
  assert.equal((await approveBuilder({ provider: s.provider, owner, builder: BUILDER })).ok, true);
  assert.equal(asks(stub, "signMessage"), 4, "not the key held's to sign");

  // A wallet that does not know the chain is given it: the account takes that ask as well.
  await switchChain(s.provider, { chainId: 42_161, name: "Arbitrum", native: "ETH", rpc: "", explorer: "" });
  assert.equal(await walletChain(s.provider), 42_161);
  assert.equal(await s.provider.request({ method: "wallet_addEthereumChain", params: [{ chainId: "0x1", chainName: "Ethereum" }] }), null);
  assert.deepEqual(moved, ["0x1", "0xa4b1", "0x1"]);

  // Disconnect and connect again: this network's own chain.
  await s.forget();
  assert.equal(await s.provider.request({ method: "eth_chainId" }), "0x66eee");
  await s.provider.request({ method: "eth_requestAccounts" });
  assert.equal(await s.provider.request({ method: "eth_chainId" }), "0x66eee");
  assert.equal(stepError("wrongChain", "Ethereum").chain, "Ethereum");
});
