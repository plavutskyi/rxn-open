/**
 * What an agent's request costs the deployment's own RPC of Elysium, in calls, on recorded answers
 * (`recorded.mjs`): each of the five reads cold, the same again while kept, and a reading a stride of blocks later; and
 * the budget a minute held to the provider's monthly cap.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createHlReader } from "../hl.ts";
import { ELYSIUM_READS } from "./read.ts";
import { ELYSIUM_NOW, KNTQ, OWN_RPC, recordedElysium } from "./recorded.mjs";
import { callerLimitOf } from "./share.ts";
import { createElysiumSources, ELYSIUM_BUDGETS, OWN_RPC_REST_MS, RPC_MONTH } from "./sources.ts";

/** The RPC calls each request sent, by the RPC that answered: a batch counts as many as it holds. */
function stand(fail = {}) {
  const clock = { now: ELYSIUM_NOW };
  const now = () => clock.now;
  const venue = recordedElysium({ fail, now });
  const sources = createElysiumSources({ fetch: venue.fetch, now, rpcUrl: OWN_RPC });
  const deps = { sources, hl: createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: 600 }), now };
  const rpcCalls = () => {
    const out = { own: 0, public: 0, methods: {} };
    for (const a of venue.asked) {
      if (!a.body) continue;
      const own = a.url === OWN_RPC;
      if (!own && !a.url.startsWith("https://rpc.elysium.kinetiq.xyz")) continue;
      for (const call of a.body) {
        out[own ? "own" : "public"] += 1;
        out.methods[call.method] = (out.methods[call.method] ?? 0) + 1;
      }
    }
    return out;
  };
  const cost = async (name, args = {}) => {
    const before = rpcCalls();
    await ELYSIUM_READS[name](deps, args);
    const after = rpcCalls();
    return { own: after.own - before.own, public: after.public - before.public };
  };
  return { clock, cost, rpcCalls, sources };
}

const ASKS = [["elysium_network"], ["elysium_new_tokens"], ["elysium_token", { address: KNTQ }], ["elysium_bridge_flows"], ["elysium_price_gap"]];

test("an agent's request costs the own RPC 2 calls — the chain's head — and the chain now 28, cold; kept, nothing", async () => {
  const s = stand();
  const cold = {};
  for (const [name, args] of ASKS) cold[name] = await s.cost(name, args);
  assert.deepEqual(cold.elysium_network, { own: 28, public: 0 }, "the head 2, the stride's two ends 2, 24 blocks' counts");
  for (const name of ["elysium_new_tokens", "elysium_token", "elysium_bridge_flows", "elysium_price_gap"]) assert.deepEqual(cold[name], { own: 0, public: 0 }, `${name}: the head kept five seconds, shared`);
  /* The same asks a second later: all kept. */
  s.clock.now += 1_000;
  for (const [name, args] of ASKS) assert.deepEqual(await s.cost(name, args), { own: 0, public: 0 }, `${name}: kept`);
  /* A minute later each read pays the head again (2), the network its blocks from the same stride — kept. */
  s.clock.now += 60_000;
  assert.deepEqual(await s.cost("elysium_price_gap"), { own: 2, public: 0 });
  assert.deepEqual(await s.cost("elysium_network"), { own: 0, public: 0 }, "the head was just read; the stride's blocks are kept ten minutes");
  const { methods } = s.rpcCalls();
  assert.deepEqual(methods, { eth_chainId: 2, eth_getBlockByNumber: 4, eth_getBlockTransactionCountByNumber: 24 });
});

test("the own RPC down — the public answers with its smaller budget and a third of the sample; the own rests, then is asked again", async () => {
  const down = stand({ rpcOwn: "down" });
  assert.deepEqual(await down.cost("elysium_network"), { own: 2, public: 12 }, "the own asked once (the head) and let rest; the public: the head 2, the stride's ends 2, 8 counts");
  assert.ok(down.sources.spent("publicRpc") <= ELYSIUM_BUDGETS.publicRpc);
  down.clock.now += 10_000;
  assert.deepEqual(await down.cost("elysium_price_gap"), { own: 0, public: 2 }, "still resting: not asked");
  down.clock.now += OWN_RPC_REST_MS;
  assert.deepEqual(await down.cost("elysium_price_gap"), { own: 2, public: 2 }, "rested: asked again, still down — the public again");
  const capped = stand({ rpcOwn: 429 });
  assert.deepEqual(await capped.cost("elysium_price_gap"), { own: 2, public: 2 }, "the provider's cap reached (429): the public answers");
  assert.ok(ELYSIUM_BUDGETS.publicRpc < ELYSIUM_BUDGETS.rpc, "the public's budget is the smaller");
});

test("the own RPC's budget a minute, spent every minute of a month at its dearest call, stays within the provider's monthly cap", () => {
  const worst = ELYSIUM_BUDGETS.rpc * RPC_MONTH.minutes * RPC_MONTH.maxUnitsPerCall;
  assert.ok(worst <= RPC_MONTH.capUnits, `${worst} ≤ ${RPC_MONTH.capUnits}`);
  assert.equal(ELYSIUM_BUDGETS.rpc, 110);
  /* And a caller's quarter of it holds one whole reading of the chain now: the stride's ends 2 and its counts 24. */
  assert.ok(callerLimitOf("rpc") >= 2 + 24, `a caller's share ${callerLimitOf("rpc")}`);
  /* One instance read every second for a month: the head every five seconds (2), a stride's blocks every ten minutes (26). */
  const warm = (2 * 12 + 26 / 10) * RPC_MONTH.minutes;
  assert.ok(warm < 1_200_000, `about ${Math.round(warm)} calls a month an instance`);
});
