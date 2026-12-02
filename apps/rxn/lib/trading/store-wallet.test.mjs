import { test } from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";

const { privateKeyToAccount } = await import("viem/accounts");
const { useTrading } = await import("./store.ts");

/**
 * What an open wallet may hold. Only a second ask of the wallet waits on it: `busy`, which an
 * order, a close and the Guard stand behind, stays free; and what the person declined is not waited for at all.
 */

const ACCOUNT = privateKeyToAccount("0x0123456789012345678901234567890123456789012345678901234567890123");
const OWNER = ACCOUNT.address.toLowerCase();
const PROFILE = { exists: true, mode: "standard", agents: [], builderApproved: null, takerRate: null, makerRate: null };

/** The store on an account, with Hyperliquid's reads and `/exchange` answered here and counted. */
function stand(mode = "default") {
  const asked = [];
  const sent = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init?.body ?? "null");
    if (String(url).endsWith("/exchange")) {
      sent.push(body);
      return new Response(JSON.stringify({ status: "ok", response: { type: "default" } }), { status: 200 });
    }
    asked.push(body?.type);
    const answer = body?.type === "userAbstraction" ? stand.mode : body?.type === "clearinghouseState" ? { marginSummary: { accountValue: "1" }, withdrawable: "1", assetPositions: [], crossMarginSummary: { accountValue: "1" } } : body?.type === "spotClearinghouseState" ? { balances: [] } : [];
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  stand.mode = mode;
  useTrading.setState({ owner: OWNER, profile: PROFILE, config: { open: true, builder: null, builderState: "OK", at: Date.now() }, busy: null, signing: null, note: null, movedAt: null, movedOk: null });
  return { asked, sent };
}

function wallet(sign) {
  return {
    request: async ({ method, params }) => {
      if (method === "eth_chainId") return "0xa4b1";
      if (method === "eth_accounts") return [ACCOUNT.address];
      if (method === "eth_signTypedData_v4") return sign(params[1]);
      throw new Error(method);
    },
  };
}
const ownSignature = (json) => {
  const { types: { EIP712Domain: _d, ...types }, ...rest } = JSON.parse(json);
  return ACCOUNT.signTypedData({ ...rest, types, message: { ...rest.message, nonce: BigInt(rest.message.nonce) } });
};
const MOVE = { from: "", to: "xyz", token: "USDC:0xeb62eee3685fc4c43992febcd9e75443", cents: 100, names: { from: "Main account", to: "XYZ" } };

test("a wallet left open holds no order, close or Guard: `busy` stays free, and only a second ask waits", async () => {
  const { sent } = stand();
  let answer;
  const open = useTrading.getState().oneBalance(wallet((json) => new Promise((resolve) => (answer = () => resolve(ownSignature(json))))));
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(useTrading.getState().signing, "mode");
  assert.equal(useTrading.getState().busy, null, "what trades and what protects a position never stand behind the wallet");
  assert.equal(await useTrading.getState().moveMoney(wallet(ownSignature), MOVE), false, "a second ask waits");
  assert.equal(sent.length, 0);
  stand.mode = "unifiedAccount";
  answer();
  assert.equal(await open, true);
  assert.equal(useTrading.getState().signing, null);
  assert.equal(sent.length, 1);
  assert.equal(useTrading.getState().profile.mode, "unified", "the mode read back");
});

test("a refusal in the wallet is not waited for: no polling, nothing read, the wallet free at once", async () => {
  const { asked, sent } = stand();
  const before = Date.now();
  const declined = wallet(() => Promise.reject(Object.assign(new Error("no"), { code: 4001 })));
  assert.equal(await useTrading.getState().oneBalance(declined), false);
  assert.ok(Date.now() - before < 500, "not nine seconds of asking for a mode that did not change");
  assert.equal(useTrading.getState().signing, null);
  assert.equal(useTrading.getState().busy, null);
  assert.equal(useTrading.getState().movedAt, null, "nothing landed, so the next try is not held back");
  assert.equal(asked.filter((type) => type === "userAbstraction").length, 0);
  assert.equal(sent.length, 0);
  assert.match(useTrading.getState().note?.text ?? "", /declined/i);
});

test("a move that landed marks the balance as settling the moment the wallet lets go", async () => {
  const { sent } = stand();
  assert.equal(await useTrading.getState().moveMoney(wallet(ownSignature), MOVE), true);
  assert.equal(sent.length, 1);
  assert.equal(useTrading.getState().signing, null);
  assert.equal(useTrading.getState().movedOk, true);
  assert.ok(useTrading.getState().movedAt !== null);
});

test("the margin decides only under the mode Hyperliquid says now", async () => {
  stand("default");
  /* The switch of the test above is on the clock: this account's mode has not changed since. */
  useTrading.getState().follow(null);
  stand("default");
  assert.equal(await useTrading.getState().marginSure(), true, "the same mode, nothing just changed: it decides");

  stand.mode = "unifiedAccount";
  assert.equal(await useTrading.getState().marginSure(), false, "changed unseen, on Hyperliquid or in another window: it decides nothing");
  assert.equal(useTrading.getState().profile.mode, "unified", "and the page reads it so from now on");

  stand("unifiedAccount");
  useTrading.setState({ profile: { ...PROFILE, mode: "unified" } });
  assert.equal(await useTrading.getState().marginSure(), false, "just after a change it still waits");

  useTrading.getState().follow(null);
  stand("default");
  globalThis.fetch = async () => new Response("no", { status: 500 });
  assert.equal(await useTrading.getState().marginSure(), false, "a mode that did not answer decides nothing");
});

test("«Enable trading» waits while the wallet is open on one balance offered beside it: one ask of the wallet at a time", async () => {
  useTrading.getState().follow(null);
  const { sent } = stand();
  let answer;
  const open = useTrading.getState().oneBalance(wallet((json) => new Promise((resolve) => (answer = () => resolve(ownSignature(json))))));
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(useTrading.getState().signing, "mode");
  let asked = 0;
  await useTrading.getState().enable(wallet((json) => ((asked += 1), ownSignature(json))));
  assert.equal(asked, 0, "the key is not asked over an open wallet");
  assert.equal(useTrading.getState().busy, null, "nothing locked: «Enable trading» is pressed again once the wallet lets go");
  assert.equal(useTrading.getState().step, null);
  assert.match(useTrading.getState().note?.text ?? "", /finish with your wallet/i);
  stand.mode = "unifiedAccount";
  answer();
  assert.equal(await open, true, "the switch itself went on");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].action.type, "userSetAbstraction");
});

test("«Renew» on a key in its last day: asked of the wallet only on its press, never over an open wallet, never for a key this window cannot keep", async () => {
  useTrading.getState().follow(null);
  stand();
  const agent = { owner: OWNER, key: `0x${"22".repeat(32)}`, address: privateKeyToAccount(`0x${"22".repeat(32)}`).address.toLowerCase(), validUntil: Date.now() + 12 * 3_600_000 };
  useTrading.setState({ agent, profile: { ...PROFILE, agents: [{ name: "RXN", address: agent.address, validUntil: agent.validUntil }] } });
  assert.equal(useTrading.getState().days, 7, "a browser that never chose renews for seven days");

  /* The wallet is open on one balance: «Renew» waits for it, and locks nothing. */
  let answer;
  const open = useTrading.getState().oneBalance(wallet((json) => new Promise((resolve) => (answer = () => resolve(ownSignature(json))))));
  await new Promise((resolve) => setTimeout(resolve, 10));
  let asked = 0;
  await useTrading.getState().renew(wallet((json) => ((asked += 1), ownSignature(json))));
  assert.equal(asked, 0);
  assert.equal(useTrading.getState().busy, null);
  assert.match(useTrading.getState().note?.text ?? "", /finish with your wallet/i);
  answer();
  await open;

  /* A window with no vault (here: no browser at all) keeps no new key, so the wallet is never asked for one. */
  const { sent } = stand();
  useTrading.setState({ agent, profile: { ...PROFILE, agents: [{ name: "RXN", address: agent.address, validUntil: agent.validUntil }] } });
  await useTrading.getState().renew(wallet((json) => ((asked += 1), ownSignature(json))));
  assert.equal(asked, 0, "nothing signed");
  assert.equal(sent.length, 0, "nothing sent");
  assert.equal(useTrading.getState().busy, null);
  assert.equal(useTrading.getState().step, null);
  assert.equal(useTrading.getState().profile.agents[0].address, agent.address, "the working key is still the account's");
});
