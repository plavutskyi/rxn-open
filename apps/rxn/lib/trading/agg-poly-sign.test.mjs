import { test } from "node:test";
import assert from "node:assert/strict";
import { hashTypedData, recoverTypedDataAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { rpcTyped, toChain, viemTyped } from "../../components/trading/agg-signer.ts";
import { runFill } from "../predictions/agg-fill.ts";
import { PM, pollyRequests } from "../predictions/fixtures/agg-poly-wallet.mjs";

// The wallet's side of a Polymarket buy paid from the person's own Polymarket wallet: the requests in the
// shapes Polymarket's own clients build (the wallet's batch, the nested order), prepared as the page prepares them for
// the wallet, signed with a key made here, and recovered — the signature is the person's over exactly what AGG sent.
// Nothing leaves this machine; no real key, no account, no money.
const me = privateKeyToAccount(`0x${"7e57".repeat(16)}`);
const WALLET = me.address;
const POCKET = "0x7e57000000000000000000000000000000000d01";
const FEE_TO = "0x7e57000000000000000000000000000000000fee";
const POLY_BOOK = {
  venue: "polymarket",
  chainId: 137,
  collateral: [{ address: PM.pusd, decimals: 6 }, { address: PM.usdce, decimals: 6 }],
  spenders: [PM.standardExchange, PM.negRiskExchange, PM.negRiskAdapter, PM.exchangeV3, PM.onramp],
  orderDomains: [PM.standardExchange, PM.negRiskExchange, PM.exchangeV3].map((verifyingContract) => ({ name: "Polymarket CTF Exchange", verifyingContract })),
  unlimitedApproval: false,
  priceCap: 0.4384,
  feeTo: [FEE_TO],
};
/** A $4 buy as the ticket asked it, its shares' sum as AGG's quote said it. */
const LIMITS = { spendUsd: 3.98, askedUsd: 4, venues: ["polymarket"], books: [POLY_BOOK] };

test("what the wallet signs is what AGG sent: the page's own preparation of the nested order and the batch hashes and recovers as viem's", async () => {
  const r = pollyRequests({ wallet: WALLET, pocket: POCKET, feeTo: FEE_TO });
  for (const req of [r.setup, ...r.pair, r.fee]) {
    const payload = req.payload;
    const asWallet = JSON.parse(rpcTyped(payload));
    delete asWallet.types.EIP712Domain;
    const signature = await me.signTypedData(asWallet);
    const back = viemTyped(payload);
    assert.equal(hashTypedData(back), hashTypedData(asWallet), `${req.stepId}: one hash however it is prepared`);
    assert.equal(await recoverTypedDataAddress({ ...back, signature }), WALLET, `${req.stepId}: the person's own signature`);
  }
});


test("the whole buy, as AGG parks it: setup with the wrap → the order pair → the fee — signed and handed back in that order, filled", async () => {
  const r = pollyRequests({ wallet: WALLET, pocket: POCKET, feeTo: FEE_TO });
  const handed = [];
  const asked = [];
  let s = 0;
  let clock = 0;
  const states = [
    { terminal: false, state: "funding", error: null, pollAfterMs: 1000, pendingSignatures: [r.setup], orders: [] },
    { terminal: false, state: "funding", error: null, pollAfterMs: 1000, pendingSignatures: [], orders: [] },
    { terminal: false, state: "placing", error: null, pollAfterMs: 1000, pendingSignatures: r.pair, orders: [] },
    { terminal: false, state: "placing", error: null, pollAfterMs: 1000, pendingSignatures: [r.fee], orders: [{ venue: "polymarket", event: null, venueOrderId: "0xabc" }] },
    { terminal: true, state: "filled", error: null, pollAfterMs: null, pendingSignatures: [], orders: [{ venue: "polymarket", event: "filled" }] },
  ];
  const io = {
    start: async () => ({ ok: true, pending: [] }),
    hand: async (entries) => (handed.push(entries.map((e) => e.stepId)), { kind: "ok" }),
    status: async () => states[Math.min(s++, states.length - 1)],
    sign: async (req, plan) => {
      asked.push(`${req.stepId} ${plan.kind}`);
      const asWallet = JSON.parse(rpcTyped(plan.typedData));
      delete asWallet.types.EIP712Domain;
      return { signature: await me.signTypedData(asWallet) };
    },
    wait: async (ms) => void (clock += ms),
    now: () => clock,
    alive: () => true,
    step: () => {},
  };
  const end = await runFill(io, { wallet: WALLET.toLowerCase(), agent: null, limits: LIMITS });
  assert.deepEqual(end, { kind: "filled", error: null, fundsMoved: false });
  assert.deepEqual(handed, [["poly-setup-1"], ["poly-auth-1", "poly-sign-1"], ["poly-fee-1"]]);
  assert.deepEqual(asked, ["poly-setup-1 typed", "poly-auth-1 typed", "poly-sign-1 typed", "poly-fee-1 typed"]);
});


test("Polygon, which the wallet may not know: offered with its public node, whether the wallet says so plainly or wrapped as on a phone; a chain no deposit names is never added", async () => {
  const wallet = (fail) => {
    const asked = [];
    let chain = 42161;
    const provider = {
      request: async ({ method, params }) => {
        asked.push(method);
        if (method === "eth_chainId") return `0x${chain.toString(16)}`;
        if (method === "wallet_switchEthereumChain") {
          if (fail) throw fail;
          chain = Number.parseInt(params[0].chainId, 16);
          return null;
        }
        if (method === "wallet_addEthereumChain") {
          asked.push(`${params[0].chainName} ${params[0].rpcUrls.join(" ")} ${params[0].nativeCurrency.symbol}`);
          chain = Number.parseInt(params[0].chainId, 16);
          return null;
        }
        throw new Error(method);
      },
    };
    return { provider, asked, chain: () => chain };
  };
  const plain = wallet(Object.assign(new Error("Unrecognized chain ID"), { code: 4902 }));
  await toChain(plain.provider, 137);
  assert.deepEqual(plain.asked, ["eth_chainId", "wallet_switchEthereumChain", "wallet_addEthereumChain", "Polygon https://polygon.drpc.org https://polygon-bor-rpc.publicnode.com POL"]);
  assert.equal(plain.chain(), 137);
  const wrapped = wallet(Object.assign(new Error("Internal error"), { code: -32603, data: { originalError: { code: 4902 } } }));
  await toChain(wrapped.provider, 137);
  assert.equal(wrapped.chain(), 137, "MetaMask on a phone wraps the same answer");
  const declined = wallet(Object.assign(new Error("User rejected"), { code: 4001 }));
  await assert.rejects(toChain(declined.provider, 137), { code: 4001 }, "a «no» stays a «no»: nothing is added");
  assert.ok(!declined.asked.includes("wallet_addEthereumChain"));
  const stranger = wallet(Object.assign(new Error("Unrecognized chain ID"), { code: 4902 }));
  await assert.rejects(toChain(stranger.provider, 999), { code: 4902 }, "a chain no deposit names is said, never added");
  const there = wallet(null);
  await toChain(there.provider, 42161);
  assert.deepEqual(there.asked, ["eth_chainId"], "already there: nothing asked");
});
