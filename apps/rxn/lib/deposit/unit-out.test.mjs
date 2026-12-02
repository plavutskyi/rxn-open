import { test } from "node:test";
import assert from "node:assert/strict";

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { recoverUnitSendSigner } from "../../engine/unit-money.ts";
import { VenueSilentError } from "../trading/venue.ts";
import { UNIT_ASSETS } from "./unit.ts";
import { isNewAccount, sendToUnit, unitTokenOf } from "./unit-out.ts";

/**
 * SOL's way back: the token as `spotMeta` names it, and the one send — Unit's address only when its guardians
 * signed it, the account's own wallet asked and proven, Hyperliquid's answer said as it came.
 */

const SOL = UNIT_ASSETS.find((a) => a.asset === "sol");
const USOL_ID = SOL.tokenId.mainnet;
const META = {
  tokens: [
    { index: 0, name: "USDC", tokenId: "0x6d1e7cde53ba9467b783cb7c530ce054", weiDecimals: 8 },
    { index: 254, name: "USOL", tokenId: USOL_ID, weiDecimals: 8 },
  ],
  markets: [],
};
const TOKEN = { index: 254, wire: `USOL:${USOL_ID}`, decimals: 8 };
/** Unit's live withdrawal address for a neutral Solana address (`fixtures/unit-gen-withdraw.json`). */
const UNIT = "0x0a9B627437D42Aac341d421EF6577094634e9FFe";
const signed = { ok: true, signed: 3, of: 3, nodes: {} };
const to = (verified = signed) => ({ asset: SOL, destination: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM", address: UNIT, verified });

/** A wallet backed by a key: the account it names, its chain, and typed data signed as `eth_signTypedData_v4` gets it. */
function walletOf(key, { chain = "0xa4b1", accounts, refuse } = {}) {
  const account = privateKeyToAccount(key);
  const asked = [];
  const provider = {
    async request({ method, params }) {
      asked.push(method);
      if (method === "eth_accounts") return accounts ?? [account.address];
      if (method === "eth_chainId") return chain;
      if (method === "eth_signTypedData_v4") {
        if (refuse) throw refuse;
        const data = JSON.parse(params[1]);
        const { EIP712Domain: _domain, ...types } = data.types;
        // 64-bit fields back from their decimal strings, by the type — as the Solana account's provider reads them.
        const wide = new Set(types[data.primaryType].filter((f) => f.type === "uint64").map((f) => f.name));
        const message = Object.fromEntries(Object.entries(data.message).map(([k, v]) => [k, wide.has(k) ? BigInt(v) : v]));
        return account.signTypedData({ domain: data.domain, types, primaryType: data.primaryType, message });
      }
      throw new Error(`not asked here: ${method}`);
    },
  };
  return { provider, asked, owner: account.address.toLowerCase() };
}

test("the token Unit's SOL arrives as: by its id, its wire name and its places — never by a name", () => {
  assert.deepEqual(unitTokenOf(META, SOL), TOKEN);
  assert.equal(unitTokenOf({ tokens: [{ index: 9, name: "USOL", tokenId: "0x00000000000000000000000000000000", weiDecimals: 8 }], markets: [] }, SOL), null, "another token under the same name");
  assert.equal(unitTokenOf(null, SOL), null);
});

test("an address the guardians did not sign is never sent to — the wallet is not even asked", async () => {
  const { provider, asked, owner } = walletOf(generatePrivateKey());
  const posted = [];
  const outcome = await sendToUnit({ provider, owner, to: to({ ok: false, signed: 1, of: 3, nodes: {} }), token: TOKEN, units: 12_000_000n, merged: false }, async (body) => posted.push(body));
  assert.equal(outcome.ok, false);
  assert.equal(outcome.reason, "REFUSED");
  assert.deepEqual(asked, []);
  assert.deepEqual(posted, []);
});

test("the spotSend: Unit's address, the token, the exact amount, the time its nonce — signed by the account itself", async () => {
  const { provider, owner } = walletOf(generatePrivateKey());
  const posted = [];
  const outcome = await sendToUnit({ provider, owner, to: to(), token: TOKEN, units: 12_000_000n, merged: false }, async (body) => {
    posted.push(body);
    return { status: "ok", response: { type: "default" } };
  });
  assert.deepEqual(outcome, { ok: true, value: undefined });
  assert.equal(posted.length, 1);
  const { action, nonce, signature } = posted[0];
  assert.equal(action.type, "spotSend");
  assert.equal(action.destination, UNIT.toLowerCase());
  assert.equal(action.token, TOKEN.wire);
  assert.equal(action.amount, "0.12");
  assert.equal(action.signatureChainId, "0xa4b1");
  assert.equal(nonce, action.time);
  assert.equal(await recoverUnitSendSigner(action, signature), owner, "Hyperliquid credits it to the account");
});

test("the wallet's refusals and Hyperliquid's answers, each in the page's words", async () => {
  const key = generatePrivateKey();
  const ok = async () => ({ status: "ok", response: { type: "default" } });
  /* Another account connected in the wallet: nothing is signed. */
  const other = walletOf(key, { accounts: [privateKeyToAccount(generatePrivateKey()).address] });
  assert.equal((await sendToUnit({ provider: other.provider, owner: other.owner, to: to(), token: TOKEN, units: 12_000_000n, merged: false }, ok)).reason, "ACCOUNT");
  /* Declined in the wallet. */
  const declined = walletOf(key, { refuse: Object.assign(new Error("User rejected"), { code: 4001 }) });
  assert.equal((await sendToUnit({ provider: declined.provider, owner: declined.owner, to: to(), token: TOKEN, units: 12_000_000n, merged: false }, ok)).reason, "DECLINED");
  /* Signed by another key than the account's: never posted. */
  const wrong = walletOf(key);
  const posted = [];
  const stranger = privateKeyToAccount(generatePrivateKey()).address.toLowerCase();
  const signedByOther = await sendToUnit({ provider: { request: (ask) => (ask.method === "eth_accounts" ? [stranger] : wrong.provider.request(ask)) }, owner: stranger, to: to(), token: TOKEN, units: 12_000_000n, merged: false }, async (body) => posted.push(body));
  assert.equal(signedByOther.reason, "CONTRACT_SIGNER");
  assert.deepEqual(posted, []);
  /* Hyperliquid refuses, with its own words; or says nothing. */
  const mine = walletOf(key);
  const refused = await sendToUnit({ provider: mine.provider, owner: mine.owner, to: to(), token: TOKEN, units: 12_000_000n, merged: false }, async () => ({ status: "err", response: "Insufficient balance for token transfer" }));
  assert.deepEqual(refused, { ok: false, reason: "REFUSED", detail: "Insufficient balance for token transfer" });
  const silent = await sendToUnit({ provider: mine.provider, owner: mine.owner, to: to(), token: TOKEN, units: 12_000_000n, merged: false }, async () => {
    throw new VenueSilentError();
  });
  assert.deepEqual(silent, { ok: false, reason: "SILENT" });
});

test("a unified account sends by sendAsset, from its spot to the address's spot — signed by the account itself", async () => {
  const { provider, owner } = walletOf(generatePrivateKey());
  const posted = [];
  const outcome = await sendToUnit({ provider, owner, to: to(), token: TOKEN, units: 12_000_000n, merged: true }, async (body) => {
    posted.push(body);
    return { status: "ok", response: { type: "default" } };
  });
  assert.deepEqual(outcome, { ok: true, value: undefined });
  const { action, nonce, signature } = posted[0];
  assert.deepEqual([action.type, action.sourceDex, action.destinationDex, action.fromSubAccount, action.amount], ["sendAsset", "spot", "spot", "", "0.12"]);
  assert.equal(action.destination, UNIT.toLowerCase());
  assert.equal(nonce, action.nonce);
  assert.equal(await recoverUnitSendSigner(action, signature), owner);
});

test("whether Unit's address is new to Hyperliquid — its first transfer costs 1 USDC: «missing», a known role, or unread", async () => {
  assert.equal(await isNewAccount(UNIT, async () => ({ role: "missing" })), true);
  assert.equal(await isNewAccount(UNIT, async () => ({ role: "user" })), false);
  assert.equal(await isNewAccount(UNIT, async () => null), null);
  assert.equal(await isNewAccount(UNIT, async () => {
    throw new Error("silent");
  }), null);
  let asked = null;
  await isNewAccount(UNIT, async (body) => {
    asked = body;
    return { role: "user" };
  });
  assert.deepEqual(asked, { type: "userRole", user: UNIT.toLowerCase() });
});
