/**
 * What the market says of RXN's own agents in the Demo league when its store fails: a read of a withdrawal
 * that fails is never «it did not withdraw itself»; a write of one that fails is tried again with the next board the
 * instance serves; and «trades on» is kept at the latest hour any instance saw, never an older one over it.
 *
 * Every instance here is a real one — the league's reader on made-up candles of Hyperliquid's, the store over Redis, the
 * route — and the instances of one test share one Redis (`test-redis.mjs`), where any one command can fail. No network.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { withdrewItself } from "../../engine/demo-league.ts";
import { checksum, recoverSigner } from "../partners/recover.ts";
import { memoryPartnerStore } from "../partners/store.ts";
import { demoLeagueReader, keepBoard, replayOf, selfWithdrawal } from "./demo.ts";
import { readRoute, signRoute } from "./http.ts";
import { redisAgentStore, selfFieldOf } from "./store.ts";
import { HAS_REDIS, memoryRedis, realRedis } from "./test-redis.mjs";

const H = 3_600_000;
const DAY = 24 * H;
/** 25 Nov 2026, twelve days into the league: at midnight UTC BTC and ETH fall by half. */
const CRASH = Date.UTC(2026, 10, 25);
/** Trend Rider's four-hour candle of the fall closes at 04:00: its drawdown ceiling — it withdraws itself. */
const WITHDREW = CRASH + 4 * H;
/** That day at `h`:`m` UTC. */
const at = (h, m = 0) => CRASH + h * H + m * 60_000;

const PREFIX = "rxn:agents:test:";
const FIELD = selfFieldOf("trend-rider");
const WITHDRAWN = `${PREFIX}self-withdrawn`;
const CHECKED = `${PREFIX}self-checked`;

/** A price that dips from 10 to 14 Nov, climbs 1 % a day after, and halves at `CRASH`. */
function priceAt(t) {
  const dipFrom = Date.UTC(2026, 10, 10);
  const dipTo = Date.UTC(2026, 10, 14);
  const days = t < dipFrom ? 0.01 * ((t - dipFrom) / DAY) : t < dipTo ? -0.02 * ((t - dipFrom) / DAY) : -0.02 * ((dipTo - dipFrom) / DAY) + 0.01 * ((t - dipTo) / DAY);
  return 100 * Math.exp(days) * (1 + 0.001 * Math.sin(t / H / 7)) * (t >= CRASH ? 0.5 : 1);
}

/** Hyperliquid's info API on those candles, every market alike, no funding; `down` — every ask refused, as a 429 would. */
function venue() {
  const v = {
    down: false,
    read: async (body) => {
      if (v.down) throw new Error("Hyperliquid answered 429");
      if (body.type === "fundingHistory") return [];
      const step = body.req.interval === "4h" ? 4 * H : H;
      const rows = [];
      for (let t = Math.ceil(body.req.startTime / step) * step; t <= body.req.endTime; t += step) {
        const o = priceAt(t);
        const c = priceAt(t + step - 1);
        rows.push({ t, T: t + step - 1, s: body.req.coin, i: body.req.interval, o: String(o), c: String(c), h: String(Math.max(o, c) * 1.002), l: String(Math.min(o, c) * 0.998), v: "1", n: 1 });
      }
      return rows;
    },
  };
  return v;
}

/** One instance of rxn.gg: its own store's memory over the shared Redis, its own league reader that keeps each board. */
function instance(redis, hl = venue()) {
  const store = redisAgentStore(redis.call, PREFIX);
  return { store, hl, league: demoLeagueReader(hl.read, (board) => keepBoard(store, board)) };
}

const runner = privateKeyToAccount(generatePrivateKey());
/** The market on one instance at `now`: the league it asks is its own reader's, read at that moment. */
const deps = (one, now) => ({ store: one.store, partners: memoryPartnerStore(), open: true, recover: recoverSigner, checksum, now, onVercel: false, selfWithdrawal: (id) => selfWithdrawal(id, () => one.league(now, true), true) });
const post = (body) => new Request("https://rxn.gg/api/agents", { method: "POST", headers: { "content-type": "application/json", "content-length": String(JSON.stringify(body).length), "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) });
const RUN = { kind: "run", agent: "trend-rider", lossUsd: 50, days: 7 };
const prepare = (d) => signRoute(d, post({ step: "prepare", ...RUN, address: runner.address }));
const sign = async (d, words) => signRoute(d, post({ ...RUN, address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature: await runner.signMessage({ message: words.message }) }));
const answer = async (response) => [response.status, (await response.clone().json()).code];
/** The next read of a withdrawal from the store fails, once. */
const failRead = (redis) => redis.fail((cmd) => cmd[0] === "HGET" && cmd[1] === WITHDRAWN);

describe("a read of the store that fails", () => {
  it("a warm instance whose read of the store fails takes no run on a standing-in board's «trades on» — another instance kept the withdrawal", async () => {
    const redis = memoryRedis();
    const warm = instance(redis);
    // 02:10: this instance reads the board of 02:00 — Trend Rider trades on; then Hyperliquid stops answering it.
    assert.equal(withdrewItself(replayOf(await warm.league(at(2, 10), true), "trend-rider")), false);
    warm.hl.down = true;
    // 04:05: the words to sign, on that board standing in two hours later — no instance has seen the withdrawal yet.
    const words = await (await prepare(deps(warm, at(4, 5)))).json();
    assert.ok(words.message, JSON.stringify(words));
    // 04:08: another instance reads the board of 04:00, which shows it withdraw itself, and keeps that.
    const other = instance(redis);
    assert.equal(replayOf(await other.league(at(4, 8), true), "trend-rider").endedAt, WITHDREW);
    assert.equal(redis.hash(WITHDRAWN).get(FIELD), String(WITHDREW));
    // 04:10: the signature — and this instance's one read of the withdrawal fails.
    failRead(redis);
    assert.deepEqual(await answer(await sign(deps(warm, at(4, 10)), words)), [503, "league"], "a board two hours old cannot say what the store holds");
    failRead(redis);
    assert.deepEqual(await answer(await prepare(deps(warm, at(4, 11)))), [503, "league"], "nor are words prepared");
    assert.equal((await warm.store.runs()).length, 0, "no run kept");
    // The store answers again: the withdrawal another instance kept.
    assert.deepEqual(await answer(await prepare(deps(warm, at(4, 12)))), [409, "withdrawn"]);
  });

  it("a cold instance whose read of the store fails takes no run on «trades on» kept before the withdrawal — Hyperliquid down", async () => {
    const redis = memoryRedis();
    // Another instance read the board of 03:00 — Trend Rider traded on — and the one of 04:00, which shows it withdrawn.
    const other = instance(redis);
    await other.league(at(3, 10), true);
    await other.league(at(4, 10), true);
    assert.deepEqual([redis.hash(CHECKED).get(FIELD), redis.hash(WITHDRAWN).get(FIELD)], [String(at(3)), String(WITHDREW)]);
    // 04:30: this one starts cold, Hyperliquid refuses it, and its read of the withdrawal fails — while the word it can
    // read, «trades on» at 03:00, is an hour old.
    const cold = instance(redis);
    cold.hl.down = true;
    failRead(redis);
    assert.deepEqual(await answer(await prepare(deps(cold, at(4, 30)))), [503, "league"]);
    assert.equal(await cold.store.selfChecked("trend-rider"), at(3), "the word kept is fresh, and from before");
    assert.deepEqual(await answer(await prepare(deps(cold, at(4, 31)))), [409, "withdrawn"], "the store answers again");
  });

  it("while the store cannot say, the board of this very hour still does — «trades on», a run; withdrawn, a refusal", async () => {
    const redis = memoryRedis();
    const one = instance(redis);
    failRead(redis);
    const words = await prepare(deps(one, at(3, 10)));
    assert.equal(words.status, 200, await words.clone().text());
    assert.equal(redis.hash(CHECKED).get(FIELD), String(at(3)), "its hour kept");
    failRead(redis);
    assert.deepEqual(await answer(await prepare(deps(one, at(4, 10)))), [409, "withdrawn"], "the board of 04:00 shows it withdraw itself");
    assert.equal(redis.hash(WITHDRAWN).get(FIELD), String(WITHDREW), "and that is kept");
  });
});

describe("a write of the store that fails", () => {
  it("a withdrawal the store failed to keep is kept with the next board the instance serves — a cold instance with Hyperliquid down refuses after", async () => {
    const redis = memoryRedis();
    const seer = instance(redis);
    await seer.league(at(3, 10), true);
    assert.equal(redis.hash(CHECKED).get(FIELD), String(at(3)), "«trades on» at 03:00, kept");
    // 04:10: the board of 04:00 shows the withdrawal; the store refuses that write, and the next one.
    const write = (cmd) => cmd[0] === "HSETNX" && cmd[1] === WITHDRAWN && cmd[2] === FIELD;
    const keeps = () => redis.sent.filter(write).length;
    redis.fail(write, 2);
    const board = await seer.league(at(4, 10), true);
    assert.equal(replayOf(board, "trend-rider").endedAt, WITHDREW);
    assert.equal(redis.hash(WITHDRAWN).has(FIELD), false, "not kept");
    // 04:20: another view within the hour — the same board, kept again first. Then Hyperliquid stops answering.
    assert.equal(await seer.league(at(4, 20), true), board);
    seer.hl.down = true;
    // 05:10: that board stands in for the hour's own — and is kept again first: this time the store takes it.
    assert.equal(await seer.league(at(5, 10), true), board);
    // 05:20: a cold instance, Hyperliquid down for it too, the «trades on» of 03:00 fresh: it takes no run, and the API says when.
    const cold = instance(redis);
    cold.hl.down = true;
    assert.deepEqual(await answer(await prepare(deps(cold, at(5, 20)))), [409, "withdrawn"]);
    assert.equal((await (await readRoute(deps(cold, at(5, 21)), new Request("https://rxn.gg/api/agents?id=trend-rider"))).json()).agent.withdrawnAt, WITHDREW);
    assert.deepEqual([keeps(), redis.hash(WITHDRAWN).get(FIELD)], [3, String(WITHDREW)], "tried at 04:10, at 04:20 and at 05:10");
    // Kept whole, the board costs the store nothing on each view after.
    const sent = redis.sent.length;
    await seer.league(at(5, 30), true);
    await seer.league(at(5, 40), true);
    assert.equal(redis.sent.length, sent);
  });
});

describe("the board kept before it is shown", () => {
  it("views at one moment wait for one keep of the board, not one each; one that failed is done by the next view, then never again", async () => {
    const keeps = [];
    let fails = true;
    const league = demoLeagueReader(venue().read, async (board) => {
      keeps.push(board.at);
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (fails) throw new Error("store down");
    });
    const views = await Promise.all([league(at(3, 10), true), league(at(3, 11), true), league(at(3, 12), true)]);
    assert.ok(views[0] && views.every((v) => v === views[0]), "one board, shown to all three");
    assert.deepEqual(keeps, [at(3)]);
    fails = false;
    await Promise.all([league(at(3, 20), true), league(at(3, 21), true)]);
    await league(at(3, 30), true);
    assert.deepEqual(keeps, [at(3), at(3)]);
  });
});

describe("«trades on» at the latest hour", () => {
  /** Two instances: one that knows only 01:00, one that read the board of 03:00; the first then reads a board of 02:00. */
  async function race(call) {
    const behind = redisAgentStore(call, PREFIX);
    const ahead = redisAgentStore(call, PREFIX);
    await behind.keepSelfChecked("trend-rider", at(1));
    await ahead.keepSelfChecked("trend-rider", at(3));
    await behind.keepSelfChecked("trend-rider", at(2));
    return behind;
  }

  it("an instance on an older board never writes its hour over a newer one another instance kept", async () => {
    const redis = memoryRedis();
    const behind = await race(redis.call);
    assert.equal(redis.hash(CHECKED).get(FIELD), String(at(3)));
    // Once an hour an instance: that hour again, or an older one, sends nothing.
    const sent = redis.sent.length;
    await behind.keepSelfChecked("trend-rider", at(3));
    await behind.keepSelfChecked("trend-rider", at(2));
    assert.equal(redis.sent.length, sent);
    assert.equal(await behind.selfChecked("trend-rider"), at(3));
  });

  it("on a real Redis — the latest hour stands, whichever instance writes last", { skip: HAS_REDIS ? false : "no redis-server on this machine" }, async () => {
    const redis = await realRedis();
    try {
      const behind = await race(redis.call);
      assert.equal(await redis.call(["HGET", CHECKED, FIELD]), String(at(3)));
      assert.equal(await behind.selfChecked("trend-rider"), at(3));
      // An empty field takes the first hour; a later one goes over it.
      const fresh = redisAgentStore(redis.call, PREFIX);
      await fresh.keepSelfChecked("breakout-scout", at(1));
      await redisAgentStore(redis.call, PREFIX).keepSelfChecked("breakout-scout", at(4));
      assert.equal(await redis.call(["HGET", CHECKED, selfFieldOf("breakout-scout")]), String(at(4)));
    } finally {
      redis.stop();
    }
  });
});
