/**
 * The project's Redis behind its fuse: a Redis whose plan is spent, that times out or answers 5xx is asked
 * once, then not at all for a while — every call fails at once, with one line in the log, not one a call; a command
 * Redis refuses is the caller's to see and trips nothing; every store of one database shares the fuse; back, it says so
 * once. No network: the transports are the test's own.
 */

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { FUSE, fuseNameOf, outageOf, projectRedisDown, projectRedisOf, quietRedis, RedisDownError, redisDown, resetFuses } from "./quiet.ts";

/** Upstash's words when the plan's commands are spent (11.11.2026 on production). */
const SPENT = "redis EVAL: ERR max requests limit exceeded. Limit: 500000, Usage: 500000. See https://upstash.com/docs/redis/troubleshooting/max_requests_limit for details";

beforeEach(() => resetFuses());

/** A transport of the test's own: what it was asked, and how it answers now. */
function transport() {
  const asked = [];
  const state = { fail: null };
  const call = async (command) => {
    asked.push(command.map(String));
    if (state.fail) throw state.fail();
    return "OK";
  };
  return { call, asked, state };
}

test("the plan's commands spent: Redis is asked once, then nothing for five minutes — one line, not one a call", async () => {
  const t = transport();
  const clock = { now: 1_000_000 };
  const lines = [];
  const redis = quietRedis(t.call, { name: "one", now: () => clock.now, log: (l) => lines.push(l) });
  assert.equal(await redis(["GET", "a"]), "OK");
  t.state.fail = () => new Error(SPENT);
  await assert.rejects(redis(["GET", "a"]), (e) => e instanceof RedisDownError && e.retryInMs === FUSE.spentCoolMs);
  for (let i = 0; i < 50; i++) await assert.rejects(redis(["SET", "k", String(i)]), RedisDownError);
  assert.equal(t.asked.length, 2, "the 50 after the failure never left this instance");
  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0]), { redis: "down", why: "the plan's commands are spent", quietFor: "300s" });
  assert.equal(redisDown("one", clock.now), "the plan's commands are spent");
  // Past its five minutes it asks again: still spent — down again, and nothing new is said.
  clock.now += FUSE.spentCoolMs;
  assert.equal(redisDown("one", clock.now), null);
  await assert.rejects(redis(["GET", "a"]), RedisDownError);
  assert.equal(t.asked.length, 3);
  assert.equal(lines.length, 1, "the same reason is not said twice");
  // Back: answered, and said once.
  clock.now += FUSE.spentCoolMs;
  t.state.fail = null;
  assert.equal(await redis(["GET", "a"]), "OK");
  assert.equal(await redis(["GET", "b"]), "OK");
  assert.deepEqual(lines.slice(1).map((l) => JSON.parse(l)), [{ redis: "back" }]);
});

test("a timeout, no connection, an Upstash 5xx: down for half a minute; Redis's own refusal of a command trips nothing", async () => {
  const t = transport();
  const clock = { now: 0 };
  const lines = [];
  const redis = quietRedis(t.call, { name: "two", now: () => clock.now, log: (l) => lines.push(l) });
  t.state.fail = () => new Error("redis EVAL: ERR wrong number of arguments for 'zadd' command");
  for (let i = 0; i < 3; i++) await assert.rejects(redis(["EVAL"]), (e) => !(e instanceof RedisDownError) && /wrong number/.test(e.message));
  assert.equal(t.asked.length, 3, "a wrong command is asked each time: it is the caller's to see");
  assert.equal(lines.length, 0);
  t.state.fail = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
  // One slow answer fails its own call and trips nothing: the fuse trips at the `downAfter`-th in a row.
  for (let i = 1; i < FUSE.downAfter; i++) await assert.rejects(redis(["GET", "a"]), (e) => !(e instanceof RedisDownError) && e.name === "TimeoutError");
  assert.equal(lines.length, 0);
  await assert.rejects(redis(["GET", "a"]), (e) => e instanceof RedisDownError && e.retryInMs === FUSE.coolMs);
  await assert.rejects(redis(["GET", "a"]), RedisDownError);
  assert.equal(t.asked.length, 3 + FUSE.downAfter);
  assert.equal(JSON.parse(lines[0]).why, "no answer in time");
  clock.now += FUSE.coolMs;
  t.state.fail = () => new Error("redis GET: 503");
  await assert.rejects(redis(["GET", "a"]), RedisDownError);
  assert.equal(JSON.parse(lines[1]).why, "Upstash answered 503", "a new reason is said");
  assert.equal(outageOf(new TypeError("fetch failed")), "down");
  assert.equal(outageOf(new Error(SPENT)), "spent");
  assert.equal(outageOf(new Error("ERR max daily request limit exceeded")), "spent");
  assert.equal(outageOf(new Error("redis GET: ERR WRONGTYPE")), null);
  assert.equal(outageOf(new Error("Hyperliquid did not answer")), null);
});

test("every store of one database shares its fuse: the visits learn Redis is down from the REST's failure — no line, no request of their own", async () => {
  const lines = [];
  const warn = console.warn;
  console.warn = (l) => lines.push(String(l));
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push(JSON.parse(String(init.body))[0]);
    return new Response(JSON.stringify({ error: "ERR max requests limit exceeded. Limit: 500000, Usage: 500000" }), { status: 400 });
  };
  try {
    const env = { KV_REST_API_URL: "https://shared-db.upstash.io", KV_REST_API_TOKEN: "t" };
    const rest = projectRedisOf(env, fetchImpl);
    const visits = projectRedisOf({ UPSTASH_REDIS_REST_URL: "https://shared-db.upstash.io/", UPSTASH_REDIS_REST_TOKEN: "t" }, fetchImpl);
    assert.equal(projectRedisDown(env), null);
    await assert.rejects(rest(["EVAL", "x", 0]), RedisDownError);
    await assert.rejects(visits(["INCR", "v"]), RedisDownError);
    assert.deepEqual(asked, ["EVAL"], "the second store asked nothing");
    assert.equal(projectRedisDown(env), "the plan's commands are spent");
    assert.equal(projectRedisDown({ UPSTASH_REDIS_REST_URL: "https://shared-db.upstash.io" }), "the plan's commands are spent");
    assert.equal(projectRedisDown({ KV_REST_API_URL: "https://another-db.upstash.io" }), null, "another database is not down");
    assert.equal(lines.length, 1);
    assert.ok(!lines[0].includes("shared-db") && !lines[0].includes('"t"'), "the line names neither the database nor its token");
    assert.equal(fuseNameOf("https://shared-db.upstash.io/"), "redis:shared-db.upstash.io");
    assert.equal(projectRedisOf({}), null, "no Redis on this deployment: none");
    assert.equal(projectRedisOf({ KV_REST_API_URL: "http://plain.example", KV_REST_API_TOKEN: "t" }), null, "not https: none");
  } finally {
    console.warn = warn;
  }
});

test("one slow answer never closes Redis for the instance, and any answer opens it at once — even one to a call sent before it tripped", async () => {
  const t = transport();
  const clock = { now: 0 };
  const lines = [];
  const redis = quietRedis(t.call, { name: "three", now: () => clock.now, log: (l) => lines.push(l) });
  const timeout = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
  // A timeout between answers: its own call fails, the next — the operator's tap in Telegram — is asked and answered.
  for (let i = 0; i < 5; i++) {
    t.state.fail = timeout;
    await assert.rejects(redis(["GET", "slow"]), (e) => e.name === "TimeoutError");
    t.state.fail = null;
    assert.equal(await redis(["GET", "tap"]), "OK");
  }
  assert.equal(redisDown("three", clock.now), null);
  assert.equal(lines.length, 0, "nothing tripped, nothing said");
  // Tripped by timeouts in a row while one call is still on its way: its answer closes the fuse at once, wait and all.
  const gates = [];
  const racing = quietRedis(
    async (command) => {
      if (command[0] === "SLOW") return new Promise((resolve) => gates.push(() => resolve("OK")));
      throw timeout();
    },
    { name: "four", now: () => clock.now, log: (l) => lines.push(l) },
  );
  const slow = racing(["SLOW"]);
  for (let i = 0; i < FUSE.downAfter; i++) await assert.rejects(racing(["GET", "a"]));
  assert.equal(redisDown("four", clock.now), "no answer in time");
  gates[0]();
  assert.equal(await slow, "OK");
  assert.equal(redisDown("four", clock.now), null, "answered: asked again at once, not after half a minute");
  assert.deepEqual(lines.slice(-2).map((l) => JSON.parse(l).redis), ["down", "back"]);
});
