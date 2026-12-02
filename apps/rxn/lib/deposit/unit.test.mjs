import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  UNIT_ASSETS,
  addressShape,
  bech32mDecode,
  depositAddress,
  etaParts,
  fromUnits,
  givenAddress,
  guardianMessage,
  operationStage,
  parseFees,
  parseOperations,
  parseWithdrawals,
  texToTransparent,
  txLink,
  underWay,
  unitAssets,
  verifyAddress,
  withdrawalAddress,
  withdrawalLink,
  withdrawalMessage,
} from "./unit.ts";
import { en } from "../../i18n/messages/index.ts";
import { translator } from "../../i18n/t.ts";

/** The page's words in English: a deposit's stage and time as the deposit window says them. */
const t = translator("en", en, "wallet");
const operationWords = (op, network) => {
  const stage = operationStage(op, network);
  return t(`unit.operation.${stage.key}`, stage.values);
};
const etaWords = (eta) => {
  const parts = etaParts(eta);
  return parts && t("deposit.eta", parts);
};

/** Unit's live answers on 1.11 for the testnet QA account — mainnet and testnet, the four kinds of address. */
const GEN = JSON.parse(readFileSync(new URL("./fixtures/unit-gen.json", import.meta.url), "utf8"));
const FEES = JSON.parse(readFileSync(new URL("./fixtures/unit-fees.json", import.meta.url), "utf8"));
const STAND = GEN.destination;

const COIN = { bitcoin: "bitcoin", ethereum: "ethereum", solana: "solana", zcash: "zcash" };

test("every live address carries the signatures of all three guardians, on both networks", async () => {
  for (const network of ["mainnet", "testnet"]) {
    for (const [kind, answer] of Object.entries(GEN[network])) {
      const verified = await verifyAddress({ network, coinType: COIN[kind], destination: STAND, address: answer.address, signatures: answer.signatures });
      assert.equal(verified.ok, true, `${network} ${kind}`);
      assert.equal(verified.signed, 3, `${network} ${kind}`);
    }
  }
});

test("the message is the checksummed Hyperliquid address — the lower-cased one is never what was signed", () => {
  assert.equal(guardianMessage("hl-node", "bitcoin", STAND, "bc1x"), "hl-node:user-bitcoin-hyperliquid-0x4b118f6E1d1B19437D8F07074684A3cb2b2B0eA7-bc1x");
});

test("a Zcash TEX address is checked in its transparent form, which the page derives with the checksum", async () => {
  assert.equal(await texToTransparent(GEN.mainnet.zcash.address, "mainnet"), "t1YL7mfEujSMXyvF7RSW5AneYCujvBh3BLm");
  // A changed character breaks the bech32m checksum: no transparent form, no address.
  const broken = GEN.mainnet.zcash.address.slice(0, -1) + (GEN.mainnet.zcash.address.endsWith("q") ? "p" : "q");
  assert.equal(await texToTransparent(broken, "mainnet"), null);
  assert.equal(bech32mDecode(broken), null);
  // A mainnet TEX address is not a testnet one.
  assert.equal(await texToTransparent(GEN.mainnet.zcash.address, "testnet"), null);
  const v = await verifyAddress({ network: "mainnet", coinType: "zcash", destination: STAND, address: broken, signatures: GEN.mainnet.zcash.signatures });
  assert.equal(v.ok, false);
});

test("an address swapped in transit, another account's, another network's or one guardian short is refused", async () => {
  const eth = GEN.mainnet.ethereum;
  const other = "0x0000000000000000000000000000000000000001";
  assert.equal((await verifyAddress({ network: "mainnet", coinType: "ethereum", destination: STAND, address: other, signatures: eth.signatures })).ok, false, "a swapped address");
  assert.equal((await verifyAddress({ network: "mainnet", coinType: "ethereum", destination: other, address: eth.address, signatures: eth.signatures })).ok, false, "another account");
  assert.equal((await verifyAddress({ network: "testnet", coinType: "ethereum", destination: STAND, address: eth.address, signatures: eth.signatures })).ok, false, "mainnet's signatures against testnet's guardians");
  const [first] = Object.keys(eth.signatures);
  const one = { [first]: eth.signatures[first] };
  const short = await verifyAddress({ network: "mainnet", coinType: "ethereum", destination: STAND, address: eth.address, signatures: one });
  assert.deepEqual([short.ok, short.signed], [false, 1]);
  const two = Object.fromEntries(Object.entries(eth.signatures).slice(0, 2));
  assert.equal((await verifyAddress({ network: "mainnet", coinType: "ethereum", destination: STAND, address: eth.address, signatures: two })).ok, true, "2 of 3 is Unit's threshold");
  const garbage = Object.fromEntries(Object.keys(eth.signatures).map((k) => [k, "not base64!"]));
  assert.equal((await verifyAddress({ network: "mainnet", coinType: "ethereum", destination: STAND, address: eth.address, signatures: garbage })).signed, 0);
});

test("depositAddress shows only a signed address of the asked chain", async () => {
  const btc = UNIT_ASSETS.find((a) => a.asset === "btc");
  const asked = [];
  const answer = (body) => async (url) => {
    asked.push(url);
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const ok = await depositAddress("mainnet", btc, STAND.toLowerCase(), answer({ ...GEN.mainnet.bitcoin, status: "OK" }));
  assert.equal(ok.address, GEN.mainnet.bitcoin.address);
  assert.equal(asked[0], "https://api.hyperunit.xyz/gen/bitcoin/hyperliquid/btc/0x4b118f6E1d1B19437D8F07074684A3cb2b2B0eA7");
  await assert.rejects(depositAddress("mainnet", btc, STAND, answer({ ...GEN.mainnet.ethereum })), (e) => e.kind === "unsigned", "an EVM address for Bitcoin");
  await assert.rejects(depositAddress("mainnet", btc, STAND, answer({ address: GEN.mainnet.bitcoin.address, signatures: {} })), (e) => e.kind === "unsigned");
  await assert.rejects(depositAddress("mainnet", btc, STAND, async () => new Response('{"error":"unsupported asset"}', { status: 400 })), (e) => e.kind === "refused" && /unsupported/.test(e.message) && e.said === "unsupported asset" && e.status === 400);
  await assert.rejects(depositAddress("mainnet", btc, STAND, async () => new Response("{}", { status: 404 })), (e) => e.kind === "refused" && e.said === null && e.status === 404);
  await assert.rejects(depositAddress("mainnet", btc, STAND, async () => { throw new TypeError("network"); }), (e) => e.kind === "silent");
  // The signatures travel with the address the page shows: the server checks them again before a transfer.
  assert.deepEqual(Object.keys(ok.signatures).sort(), Object.keys(GEN.mainnet.bitcoin.signatures).sort());
});

test("withdrawalAddress: Unit's Hyperliquid address for the person's own Solana wallet, shown only as the guardians signed it", async () => {
  const W = JSON.parse(readFileSync(new URL("./fixtures/unit-gen-withdraw.json", import.meta.url), "utf8"));
  const sol = UNIT_ASSETS.find((a) => a.asset === "sol");
  const asked = [];
  const answer = (body) => async (url) => {
    asked.push(url);
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const live = W.mainnet.solana;
  const ok = await withdrawalAddress("mainnet", sol, W.destination, answer({ ...live, status: "OK" }));
  assert.deepEqual([ok.address, ok.destination, ok.verified.signed, ok.verified.ok], [live.address, W.destination, 3, true]);
  assert.equal(asked[0], `https://api.hyperunit.xyz/gen/hyperliquid/solana/sol/${W.destination}`);
  assert.equal(withdrawalMessage("hl-node", "solana", W.destination, live.address), `hl-node:user-ethereum-solana-${W.destination}-${live.address}`);
  // Another Solana wallet under the same signatures, another address, a guardian short: never shown, never sent to.
  await assert.rejects(withdrawalAddress("mainnet", sol, "11111111111111111111111111111112", answer(live)), (e) => e.kind === "unsigned", "another destination");
  await assert.rejects(withdrawalAddress("mainnet", sol, W.destination, answer({ ...live, address: "0x0000000000000000000000000000000000000001" })), (e) => e.kind === "unsigned", "another address");
  const one = Object.fromEntries(Object.entries(live.signatures).slice(0, 1));
  await assert.rejects(withdrawalAddress("mainnet", sol, W.destination, answer({ ...live, signatures: one })), (e) => e.kind === "unsigned", "1 of 3");
  const two = Object.fromEntries(Object.entries(live.signatures).slice(0, 2));
  assert.equal((await withdrawalAddress("mainnet", sol, W.destination, answer({ ...live, signatures: two }))).verified.ok, true, "2 of 3 is Unit's threshold");
  await assert.rejects(withdrawalAddress("testnet", sol, W.destination, answer(live)), (e) => e.kind === "unsigned", "mainnet's signatures against testnet's guardians");
  await assert.rejects(withdrawalAddress("mainnet", sol, "0xabc", answer(live)), (e) => e.kind === "unsigned", "not a Solana address: Unit is not asked");
  await assert.rejects(withdrawalAddress("mainnet", sol, W.destination, answer({ address: "bc1x", signatures: live.signatures })), (e) => e.kind === "unsigned");
  await assert.rejects(withdrawalAddress("mainnet", sol, W.destination, async () => { throw new TypeError("network"); }), (e) => e.kind === "silent");
});

test("Unit's fee back and the withdrawals it reports, with the native transaction once sent", () => {
  const fees = parseFees(FEES);
  assert.equal(fees.solana.feeOut, 0.000008);
  assert.equal(fees.solana.etaOut, "4m");
  const body = {
    operations: [
      { operationId: "w1", opCreatedAt: "2026-11-16T09:00:00Z", sourceChain: "hyperliquid", destinationChain: "solana", asset: "sol", state: "done", destinationTxHash: "5weMcT1fKGBjdkQh9Gc5Z6VG8pnmoibUNAm8xMepp4eb7fse3aaVp1teE5kTT91oJqjQNHSmvFTTC1awkF9xFQrF" },
      { operationId: "w2", opCreatedAt: "2026-11-16T10:00:00Z", sourceChain: "hyperliquid", destinationChain: "solana", asset: "sol", state: "queuedForWithdraw" },
      { operationId: "d1", opCreatedAt: "2026-11-15T21:42:57Z", sourceChain: "solana", destinationChain: "hyperliquid", asset: "sol", state: "done" },
      { operationId: "x", sourceChain: "hyperliquid", destinationChain: "mars", asset: "sol", state: "done" },
    ],
  };
  const w = parseWithdrawals(body);
  assert.deepEqual(w.map((x) => [x.id, x.state]), [["w2", "queuedForWithdraw"], ["w1", "done"]], "withdrawals only, newest first");
  assert.equal(withdrawalLink(w[1], "mainnet"), "https://solscan.io/tx/5weMcT1fKGBjdkQh9Gc5Z6VG8pnmoibUNAm8xMepp4eb7fse3aaVp1teE5kTT91oJqjQNHSmvFTTC1awkF9xFQrF");
  assert.equal(withdrawalLink(w[0], "mainnet"), null, "not sent yet: no link");
  assert.equal(parseWithdrawals({}), null);
  // The deposits' own reader never takes a withdrawal for a deposit.
  assert.deepEqual(parseOperations(body).map((o) => o.id), ["d1"]);
});

test("givenAddress: an address the page brought, checked as Unit's own answer — and Unit is never asked", async () => {
  const sol = UNIT_ASSETS.find((a) => a.asset === "sol");
  const live = GEN.mainnet.solana;
  const ok = await givenAddress("mainnet", sol, STAND.toLowerCase(), live.address, live.signatures);
  assert.deepEqual([ok.address, ok.verified.signed, ok.verified.ok], [live.address, 3, true]);
  // Only the network's own guardians' signatures travel on with it.
  const extra = await givenAddress("mainnet", sol, STAND, live.address, { ...live.signatures, "evil-node": "AAAA" });
  assert.equal("evil-node" in extra.signatures, false);
  await assert.rejects(givenAddress("mainnet", sol, STAND, "11111111111111111111111111111112", live.signatures), (e) => e.kind === "unsigned", "another address under the same signatures");
  await assert.rejects(givenAddress("mainnet", sol, "0x0000000000000000000000000000000000000001", live.address, live.signatures), (e) => e.kind === "unsigned", "the address of another account");
  await assert.rejects(givenAddress("testnet", sol, STAND, live.address, live.signatures), (e) => e.kind === "unsigned", "mainnet's signatures against testnet's guardians");
  await assert.rejects(givenAddress("mainnet", sol, STAND, GEN.mainnet.ethereum.address, GEN.mainnet.ethereum.signatures), (e) => e.kind === "unsigned", "not an address of Solana");
  for (const bad of [null, [], "x", { "unit-node": 7 }]) await assert.rejects(givenAddress("mainnet", sol, STAND, live.address, bad), (e) => e.kind === "unsigned", JSON.stringify(bad));
  await assert.rejects(givenAddress("mainnet", sol, STAND, 42, live.signatures), (e) => e.kind === "unsigned", "an address that is not text");
});

test("the asset list: each asset's chain kind matches its address, each network offers only what it knows", () => {
  const assets = UNIT_ASSETS.map((a) => a.asset);
  assert.equal(new Set(assets).size, assets.length);
  for (const must of ["btc", "eth", "sol", "zec", "avax", "xpl", "mon"]) assert.ok(assets.includes(must), must);
  for (const a of UNIT_ASSETS) assert.match(a.tokenId.mainnet, /^0x[0-9a-f]{32}$/, a.asset);
  assert.ok(unitAssets("testnet").every((a) => a.tokenId.testnet));
  assert.ok(!unitAssets("testnet").some((a) => a.asset === "mon"), "Monad's testnet token is not known");
  assert.equal(addressShape("bitcoin", GEN.mainnet.bitcoin.address, "mainnet"), true);
  assert.equal(addressShape("bitcoin", GEN.testnet.bitcoin.address, "mainnet"), false);
  assert.equal(addressShape("solana", GEN.mainnet.solana.address, "mainnet"), true);
  assert.equal(addressShape("zcash", GEN.mainnet.zcash.address, "mainnet"), true);
  assert.equal(addressShape("zcash", GEN.testnet.zcash.address, "testnet"), true);
});

test("operations: deposits to Hyperliquid, newest first, amounts in whole units, states in words", () => {
  const body = {
    operations: [
      { opCreatedAt: "2025-03-12T23:40:49.279929Z", operationId: "914e:0", sourceChain: "bitcoin", destinationChain: "hyperliquid", sourceAmount: "10000000", sourceTxHash: "914ea76e:0", sourceTxConfirmations: 1, asset: "btc", state: "waitForSrcTxFinalization", protocolAddress: "tb1p" },
      { opCreatedAt: "2025-03-12T23:38:02.019431Z", operationId: "0x2ebf:0", sourceChain: "ethereum", destinationChain: "hyperliquid", sourceAmount: "100000000000000000", sourceTxHash: "0x2ebf75c6:0", asset: "eth", state: "done" },
      { opCreatedAt: "2025-03-12T23:50:00Z", operationId: "w", sourceChain: "hyperliquid", destinationChain: "bitcoin", sourceAmount: "1", asset: "btc", state: "done" },
      { opCreatedAt: "2025-03-12T23:41:00Z", operationId: "x", sourceChain: "solana", destinationChain: "hyperliquid", sourceAmount: "120000000", sourceTxHash: "sig:dest", asset: "sol", state: "weird" },
    ],
  };
  const ops = parseOperations(body);
  assert.deepEqual(ops.map((o) => o.asset), ["sol", "btc", "eth"], "withdrawals left out, newest first");
  assert.equal(ops[1].amount, 0.1);
  assert.equal(ops[2].amount, 0.1);
  assert.equal(operationWords(ops[1], "mainnet"), "Confirming on Bitcoin · 1/3");
  assert.equal(operationWords(ops[1], "testnet"), "Confirming on Bitcoin Signet · 1/3");
  assert.equal(operationWords(ops[2], "mainnet"), "Arrived");
  assert.equal(operationWords(ops[0], "mainnet"), "With Unit");
  assert.equal(underWay(ops[1]), true);
  assert.equal(underWay(ops[2]), false);
  assert.equal(txLink(ops[1], "mainnet"), "https://mempool.space/tx/914ea76e");
  assert.equal(txLink(ops[0], "mainnet"), "https://solscan.io/tx/sig");
  assert.equal(txLink(ops[0], "testnet"), "https://solscan.io/tx/sig?cluster=devnet");
  assert.equal(parseOperations({}), null);
  assert.equal(fromUnits("5", 0), 5);
  assert.equal(fromUnits("1", 18), 1e-18);
  assert.equal(fromUnits("1e5", 8), null);
});

test("fees and time per chain from Unit's estimate, in the chain's own coin", () => {
  const fees = parseFees(FEES);
  assert.match(fees.bitcoin.eta, /^\d+m$/);
  assert.ok(fees.bitcoin.fee > 0 && fees.bitcoin.fee < 0.001);
  assert.ok(fees.solana.fee > 0);
  assert.equal(etaWords("31m"), "≈ 31 min");
  assert.equal(etaWords("13s"), "≈ 13 s");
  assert.equal(etaWords("soon"), null);
  assert.deepEqual(parseFees(null), {});
});
