import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";

const { privateKeyToAccount } = await import("viem/accounts");
const { actionTypedData, moveBetween, moveLanded, moveToSpot, recoverTransferSigner, setOneBalance, spotShortfall, transferAmount, transferTypedDataJson, usdClassTransferAction } = await import("./transfer.ts");
const { SEND_ASSET_FIELDS, SEND_ASSET_TYPE, SET_ABSTRACTION_FIELDS, SET_ABSTRACTION_TYPE } = await import("../../engine/dex-money.ts");
const { walletSignature } = await import("../../engine/signing.ts");

const KEY = "0x0123456789012345678901234567890123456789012345678901234567890123";
const ACCOUNT = privateKeyToAccount(KEY);
const OWNER = ACCOUNT.address.toLowerCase();

test("the action is the SDKs' usdClassTransfer: cents as a string, toPerp, the wallet's chain", () => {
  const action = usdClassTransferAction({ usd: 4.8, toPerp: false, signatureChainId: 42_161, nonce: 1_800_000_000_000, chain: "Testnet" });
  assert.deepEqual(action, { type: "usdClassTransfer", signatureChainId: "0xa4b1", hyperliquidChain: "Testnet", amount: "4.8", toPerp: false, nonce: 1_800_000_000_000 });
  assert.equal(transferAmount(12), "12");
  assert.equal(transferAmount(0.1 + 0.2), "0.3");
  assert.equal(transferAmount(2.805), "2.81");
});

test("the wallet's typed data names only the four fields, on the wallet's chain", () => {
  const action = usdClassTransferAction({ usd: 3, toPerp: false, signatureChainId: 421_614, nonce: 7, chain: "Testnet" });
  const data = JSON.parse(transferTypedDataJson(action));
  assert.equal(data.primaryType, "HyperliquidTransaction:UsdClassTransfer");
  assert.deepEqual(data.domain, { name: "HyperliquidSignTransaction", version: "1", chainId: 421_614, verifyingContract: "0x0000000000000000000000000000000000000000" });
  assert.deepEqual(data.types["HyperliquidTransaction:UsdClassTransfer"].map((f) => `${f.name}:${f.type}`), ["hyperliquidChain:string", "amount:string", "toPerp:bool", "nonce:uint64"]);
  assert.deepEqual(data.message, { hyperliquidChain: "Testnet", amount: "3", toPerp: false, nonce: "7" });
});

test("what a buy lacks in spot is offered only when the perps cover all of it, and never to a unified account", () => {
  assert.equal(spotShortfall({ usd: 25, quote: "USDH", spot: 20.2, perpsFree: 100, unified: false }), null, "a market in another token: the move would never reach it");
  assert.equal(spotShortfall({ usd: 25, quote: "USDC", spot: 20.2, perpsFree: 100, unified: false }), 4.8);
  assert.equal(spotShortfall({ usd: 25, quote: "USDC", spot: 0, perpsFree: 25, unified: false }), 25);
  assert.equal(spotShortfall({ usd: 25, quote: "USDC", spot: 20.201, perpsFree: 100, unified: false }), 4.8, "up to the cent");
  assert.equal(spotShortfall({ usd: 25, quote: "USDC", spot: 25 - 4.80000001, perpsFree: 100, unified: false }), 4.81, "a hundred-millionth short still rounds up to a cent");
  assert.equal(spotShortfall({ usd: 25, quote: "USDC", spot: 20.2, perpsFree: 4.79, unified: false }), null, "one signature that still leaves the buy short is not offered");
  assert.equal(spotShortfall({ usd: 25, quote: "USDC", spot: 30, perpsFree: 100, unified: false }), null);
  assert.equal(spotShortfall({ usd: 25, quote: "USDC", spot: 0, perpsFree: 100, unified: true }), null);
  assert.equal(spotShortfall({ usd: 25, quote: "USDC", spot: null, perpsFree: 100, unified: false }), null);
  assert.equal(spotShortfall({ usd: 25, quote: "USDC", spot: 0, perpsFree: null, unified: false }), null);
  assert.equal(spotShortfall({ usd: 0, quote: "USDC", spot: 0, perpsFree: 100, unified: false }), null);
});

function wallet(sign = (json) => ACCOUNT.signTypedData((({ types: { EIP712Domain: _d, ...types }, ...rest }) => ({ ...rest, types, message: { ...rest.message, nonce: BigInt(rest.message.nonce) } }))(JSON.parse(json)))) {
  const asked = [];
  return {
    asked,
    provider: {
      request: async ({ method, params }) => {
        asked.push(method);
        if (method === "eth_chainId") return "0xa4b1";
        if (method === "eth_accounts") return [ACCOUNT.address];
        if (method === "eth_signTypedData_v4") return sign(params[1]);
        throw new Error(method);
      },
    },
  };
}

test("a signature recovers to the wallet that made it", async () => {
  const action = usdClassTransferAction({ usd: 5, toPerp: false, signatureChainId: 42_161, nonce: 9, chain: "Mainnet" });
  const data = JSON.parse(transferTypedDataJson(action));
  delete data.types.EIP712Domain;
  const signature = walletSignature(await ACCOUNT.signTypedData({ ...data, message: { ...data.message, nonce: 9n } }));
  assert.equal(await recoverTransferSigner(action, signature), OWNER);
});

test("moveToSpot: the wallet signs as itself, the action goes to /exchange once, Hyperliquid's answer is read", async () => {
  const sent = [];
  const before = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ status: "ok", response: { type: "default" } }), { status: 200 });
  };
  try {
    const { provider } = wallet();
    const outcome = await moveToSpot({ provider, owner: OWNER, usd: 4.8 });
    assert.deepEqual(outcome, { ok: true, value: undefined });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].action.type, "usdClassTransfer");
    assert.equal(sent[0].action.amount, "4.8");
    assert.equal(sent[0].action.toPerp, false);
    assert.equal(sent[0].nonce, sent[0].action.nonce);
    assert.equal(sent[0].action.hyperliquidChain, "Testnet", "the build's own network");
  } finally {
    globalThis.fetch = before;
  }
});

const USDC = "USDC:0xeb62eee3685fc4c43992febcd9e75443";
const MOVE = { owner: OWNER, from: "", to: "xyz", token: USDC, cents: 5_641 };

/** `/exchange` answered with `answer`, its bodies kept. */
async function withExchange(answer, run) {
  const sent = [];
  const before = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  try {
    await run(sent);
  } finally {
    globalThis.fetch = before;
  }
}

test("moveBetween: one signature of the wallet, to the account itself, and the wallet is shown exactly Hyperliquid's fields", async () => {
  await withExchange({ status: "ok", response: { type: "default" } }, async (sent) => {
    const asked = [];
    const { provider } = wallet(async (json) => {
      asked.push(JSON.parse(json));
      const { types: { EIP712Domain: _d, ...types }, ...rest } = JSON.parse(json);
      return ACCOUNT.signTypedData({ ...rest, types, message: { ...rest.message, nonce: BigInt(rest.message.nonce) } });
    });
    assert.deepEqual(await moveBetween({ provider, ...MOVE }), { ok: true, value: undefined });
    assert.equal(asked.length, 1, "one signature");
    assert.equal(asked[0].primaryType, SEND_ASSET_TYPE);
    assert.deepEqual(Object.keys(asked[0].message), SEND_ASSET_FIELDS.map((f) => f.name), "only what the type names");
    assert.equal(sent.length, 1);
    const { action, nonce } = sent[0];
    assert.equal(action.type, "sendAsset");
    assert.equal(action.destination, OWNER, "the account itself");
    assert.deepEqual([action.sourceDex, action.destinationDex, action.token, action.amount, action.fromSubAccount], ["", "xyz", USDC, "56.41", ""]);
    assert.equal(action.hyperliquidChain, "Testnet", "the build's own network");
    assert.equal(nonce, action.nonce);
  });
});

test("moveBetween: a contract's signature, a refusal in the wallet and another account send nothing; Hyperliquid's refusal is its own words", async () => {
  await withExchange({ status: "err", response: "Insufficient balance for token transfer" }, async (sent) => {
    const other = privateKeyToAccount("0x1111111111111111111111111111111111111111111111111111111111111111");
    const contract = wallet((json) => other.signTypedData((({ types: { EIP712Domain: _d, ...types }, ...rest }) => ({ ...rest, types, message: { ...rest.message, nonce: BigInt(rest.message.nonce) } }))(JSON.parse(json))));
    assert.deepEqual(await moveBetween({ provider: contract.provider, ...MOVE }), { ok: false, reason: "CONTRACT_SIGNER" });
    const declined = wallet(() => Promise.reject(Object.assign(new Error("no"), { code: 4001 })));
    assert.deepEqual(await moveBetween({ provider: declined.provider, ...MOVE }), { ok: false, reason: "DECLINED" });
    assert.deepEqual(await moveBetween({ provider: wallet().provider, ...MOVE, owner: "0x2222222222222222222222222222222222222222" }), { ok: false, reason: "ACCOUNT" });
    assert.equal(sent.length, 0, "nothing reached Hyperliquid");
    assert.deepEqual(await moveBetween({ provider: wallet().provider, ...MOVE }), { ok: false, reason: "REFUSED", detail: "Insufficient balance for token transfer" });
  });
});

test("setOneBalance: the wallet's one signature of userSetAbstraction, and never for a builder's address", async () => {
  await withExchange({ status: "ok", response: { type: "default" } }, async (sent) => {
    const asked = [];
    const { provider } = wallet(async (json) => {
      asked.push(JSON.parse(json));
      const { types: { EIP712Domain: _d, ...types }, ...rest } = JSON.parse(json);
      return ACCOUNT.signTypedData({ ...rest, types, message: { ...rest.message, nonce: BigInt(rest.message.nonce) } });
    });
    assert.deepEqual(await setOneBalance({ provider, owner: OWNER, builders: [] }), { ok: true, value: undefined });
    assert.equal(asked[0].primaryType, SET_ABSTRACTION_TYPE);
    assert.deepEqual(Object.keys(asked[0].message), SET_ABSTRACTION_FIELDS.map((f) => f.name));
    assert.equal(sent[0].action.type, "userSetAbstraction");
    assert.equal(sent[0].action.user, OWNER);
    assert.equal(sent[0].action.abstraction, "unifiedAccount");
    assert.deepEqual(await setOneBalance({ provider, owner: OWNER, builders: [OWNER] }), { ok: false, reason: "WALLET" }, "the engine refuses before the wallet is asked");
    assert.equal(asked.length, 1);
    assert.equal(sent.length, 1);
  });
});

test("what landed is what may have happened: taken or not answered, never declined, refused or not sent", () => {
  assert.equal(moveLanded({ ok: true, value: undefined }), true);
  assert.equal(moveLanded({ ok: false, reason: "SILENT" }), true, "it may have arrived: the balances say");
  for (const reason of ["DECLINED", "REFUSED", "WALLET", "ACCOUNT", "CONTRACT_SIGNER"]) assert.equal(moveLanded({ ok: false, reason }), false, reason);
  assert.equal(moveLanded(null), false, "signed, then not sent");
});

test("a wallet that never answers lets go in time, and a signature that comes late is dropped, never sent", async () => {
  await withExchange({ status: "ok", response: { type: "default" } }, async (sent) => {
    let sign;
    const { provider } = wallet(() => new Promise((resolve) => (sign = resolve)));
    assert.deepEqual(await moveBetween({ provider, ...MOVE, walletMs: 20 }), { ok: false, reason: "WALLET" });
    assert.deepEqual(await setOneBalance({ provider, owner: OWNER, builders: [], walletMs: 20 }), { ok: false, reason: "WALLET" });
    sign(`0x${"11".repeat(65)}`);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(sent.length, 0, "nothing reached Hyperliquid");
  });
});

test("an action's typed data names only the type's fields, and says which one it lacks", () => {
  const spec = { primaryType: SEND_ASSET_TYPE, fields: SEND_ASSET_FIELDS };
  const action = { type: "sendAsset", signatureChainId: "0x1", hyperliquidChain: "Testnet", destination: OWNER, sourceDex: "", destinationDex: "xyz", token: USDC, amount: "1", fromSubAccount: "", nonce: 7 };
  const data = actionTypedData(spec, action, 1);
  assert.equal(data.message.nonce, 7n);
  assert.ok(!("type" in data.message) && !("signatureChainId" in data.message));
  assert.throws(() => actionTypedData(spec, { ...action, token: undefined }, 1), /no «token»/);
});

test("moveToSpot: a signature that is not the wallet's own is never sent; a refusal says Hyperliquid's words", async () => {
  const sent = [];
  const before = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ status: "err", response: "Insufficient balance for transfer" }), { status: 200 });
  };
  try {
    const other = privateKeyToAccount("0x1111111111111111111111111111111111111111111111111111111111111111");
    const contract = wallet((json) => other.signTypedData((({ types: { EIP712Domain: _d, ...types }, ...rest }) => ({ ...rest, types, message: { ...rest.message, nonce: BigInt(rest.message.nonce) } }))(JSON.parse(json))));
    assert.deepEqual(await moveToSpot({ provider: contract.provider, owner: OWNER, usd: 1 }), { ok: false, reason: "CONTRACT_SIGNER" });
    assert.equal(sent.length, 0);
    const declined = wallet(() => Promise.reject(Object.assign(new Error("no"), { code: 4001 })));
    assert.deepEqual(await moveToSpot({ provider: declined.provider, owner: OWNER, usd: 1 }), { ok: false, reason: "DECLINED" });
    const { provider } = wallet();
    assert.deepEqual(await moveToSpot({ provider, owner: OWNER, usd: 1 }), { ok: false, reason: "REFUSED", detail: "Insufficient balance for transfer" });
  } finally {
    globalThis.fetch = before;
  }
});
