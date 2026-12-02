/**
 * The visit counter in one command a hit: a view, a beat, a step and the day's salt each one script — and the
 * scripts count on a real Redis what the memory counter counts: the day's views and visitors, its hours, «now», the
 * transitions and the steps, the day's cap, the keys' lives. Over a `redis-server` of the test's own when the machine has
 * one (skipped otherwise); every command counted. No network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { connect } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

import { hitOf } from "./entry.ts";
import { BUCKET_MS, KEEP_S, memoryVisitStore, redisVisitStore } from "./visits.ts";

const HAS_REDIS = spawnSync("redis-server", ["--version"]).status === 0;
/** Wednesday 4 November 2026, 13:20 UTC. */
const NOW = Date.UTC(2026, 10, 4, 13, 20, 0);

/** A RESP client of a few lines: one command, its answer as Upstash's REST gives it (strings, numbers, arrays, null). */
function resp(port) {
  const socket = connect(port, "127.0.0.1");
  let buffer = Buffer.alloc(0);
  const waiting = [];
  const parse = (at) => {
    const end = buffer.indexOf("\r\n", at);
    if (end < 0) return null;
    const kind = String.fromCharCode(buffer[at]);
    const line = buffer.toString("utf8", at + 1, end);
    if (kind === "+") return [line, end + 2];
    if (kind === "-") return [new Error(line), end + 2];
    if (kind === ":") return [Number(line), end + 2];
    if (kind === "$") {
      const n = Number(line);
      if (n < 0) return [null, end + 2];
      if (buffer.length < end + 2 + n + 2) return null;
      return [buffer.toString("utf8", end + 2, end + 2 + n), end + 2 + n + 2];
    }
    if (kind === "*") {
      const n = Number(line);
      if (n < 0) return [null, end + 2];
      const out = [];
      let next = end + 2;
      for (let i = 0; i < n; i++) {
        const item = parse(next);
        if (!item) return null;
        out.push(item[0]);
        next = item[1];
      }
      return [out, next];
    }
    throw new Error(`resp: ${kind}`);
  };
  socket.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      const got = waiting.length ? parse(0) : null;
      if (!got) break;
      buffer = buffer.subarray(got[1]);
      const w = waiting.shift();
      if (got[0] instanceof Error) w.reject(got[0]);
      else w.resolve(got[0]);
    }
  });
  socket.on("error", (error) => {
    while (waiting.length) waiting.shift().reject(error);
  });
  const call = (command) =>
    new Promise((resolve, reject) => {
      waiting.push({ resolve, reject });
      const parts = command.map(String);
      socket.write(`*${parts.length}\r\n${parts.map((p) => `$${Buffer.byteLength(p)}\r\n${p}\r\n`).join("")}`);
    });
  return { call, close: () => socket.destroy() };
}

async function realRedis() {
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const server = spawn("redis-server", ["--port", String(port), "--bind", "127.0.0.1", "--save", "", "--appendonly", "no"], { stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    const c = resp(port);
    try {
      await c.call(["PING"]);
      return { call: c.call, stop: () => (c.close(), server.kill()) };
    } catch {
      c.close();
      await sleep(50);
    }
  }
  server.kill();
  throw new Error("redis-server did not start");
}

test("on a real Redis: one command a hit, and the same counts as the memory counter", { skip: HAS_REDIS ? false : "no redis-server on this machine" }, async () => {
  const redis = await realRedis();
  try {
    const sent = [];
    const call = (command) => (sent.push(String(command[0])), redis.call(command));
    const store = redisVisitStore(call, "t:");
    const memory = memoryVisitStore();
    const hits = [
      ["view", "a", NOW, hitOf({ k: "view", p: "/", e: 1, h: "t.co" })],
      ["view", "b", NOW + 1_000, hitOf({ k: "view", p: "/trade", e: 1, h: "t.co", r: "x-weekly-20261102" })],
      ["view", "a", NOW + 2_000, hitOf({ k: "view", p: "/news/a-story" })],
      ["view", "c", NOW + 3_600_000, hitOf({ k: "view", p: "/points" })],
      ["beat", "a", NOW + 4 * 60_000, null],
      ["wallet", "b", NOW + 5_000, hitOf({ k: "wallet" })],
      ["wallet", "b", NOW + 6_000, hitOf({ k: "wallet" })],
      ["view", "d", NOW + 7_000, hitOf({ k: "view", p: "/", e: 1, f: ["n:visit"] })],
      ["first", "d", NOW + 8_000, hitOf({ k: "first", f: ["n:wallet"] })],
      ["first", "b", NOW + 9_000, hitOf({ k: "first", f: ["r:wallet", "back"] })],
    ];
    for (const [kind, key, at, hit] of hits) {
      const before = sent.length;
      await store.add(kind, key, at, hit);
      await memory.add(kind, key, at, hit);
      assert.equal(sent.length - before, 1, `${kind} is one command`);
    }
    const day = "2026-11-04";
    const at = NOW + 4 * 60_000;
    const [real, mine] = [await store.read([day], [day], at), await memory.read([day], [day], at)];
    assert.deepEqual(real.days, mine.days);
    assert.deepEqual(real.days[0], { day, views: 5, visitors: 4 });
    assert.deepEqual(real.hours, mine.hours);
    assert.equal(real.now, mine.now);
    assert.deepEqual(real.traffic, mine.traffic);
    assert.deepEqual(real.traffic[0].channels, { x: 2, direct: 1 });
    assert.deepEqual(real.traffic[0].firsts, { "n:visit": 1, "n:wallet": 1, "r:wallet": 1, back: 1 });
    assert.deepEqual(real.traffic[0].news, { "a-story": 1 });
    assert.deepEqual(real.traffic[0].steps, { landing: 2, terminal: 1, wallet: 1, ready: 0, guard: 0 });
    // The keys live as they did: the day's a little over a year, «now» a quarter of an hour.
    for (const name of [`t:v:${day}`, `t:u:${day}`, `t:h:${day}`, `t:x:${day}`, `t:f:landing:${day}`]) {
      const ttl = await redis.call(["TTL", name]);
      assert.ok(ttl > KEEP_S - 60 && ttl <= KEEP_S, `${name}: ${ttl}`);
    }
    const ttlNow = await redis.call(["TTL", `t:now:${Math.floor((NOW + 4 * 60_000) / BUCKET_MS)}`]);
    assert.ok(ttlNow > 800 && ttlNow <= 900);
    // The day's salt: made once, the same for every instance after.
    const s1 = await redisVisitStore(redis.call, "u:").salt(day);
    assert.ok(s1.length > 10);
    assert.equal(await redis.call(["GET", `u:salt:${day}`]), s1);
    const ttlSalt = await redis.call(["TTL", `u:salt:${day}`]);
    assert.ok(ttlSalt > 2 * 86_400 - 60 && ttlSalt <= 2 * 86_400);
    // The day's cap: past it, views stop and the transitions still count.
    await redis.call(["SET", `t:v:${day}`, "500000"]);
    await store.add("view", "d", NOW + 7_000, hitOf({ k: "view", p: "/", e: 1, h: "t.co" }));
    const capped = await store.read([day], [day], at);
    assert.equal(capped.days[0].visitors, 4, "no visitor past the cap");
    assert.equal(capped.traffic[0].channels.x, 3, "the transition still counted");
    // A full hash: hosts stop at the cap, the newcomer's words (a closed list) never do.
    for (let i = 0; i < 905; i += 1) await redis.call(["HSET", `t:x:${day}`, `h:site${i}.com`, "1"]);
    await store.add("first", "e", NOW + 8_000, hitOf({ k: "first", f: ["n:order"] }));
    await store.add("view", "e", NOW + 9_000, hitOf({ k: "view", p: "/", e: 1, h: "brand-new.com" }));
    const full = await store.read([day], [day], at);
    assert.equal(full.traffic[0].firsts["n:order"], 1);
    assert.equal(full.traffic[0].hosts["brand-new.com"], undefined);
    // A word is counted once a visitor a day, as a step is — a script that says it fifty times is one.
    for (let i = 0; i < 50; i += 1) await store.add("first", "e", NOW + 10_000 + i, hitOf({ k: "first", f: ["n:order"] }));
    const again = await store.read([day], [day], at);
    assert.equal(again.traffic[0].firsts["n:order"], 1);
    assert.equal(await redis.call(["HEXISTS", `t:x:${day}`, "c:n:order"]), 0, "the words are not in the day's hash");
    const ttlWord = await redis.call(["TTL", `t:c:n:order:${day}`]);
    assert.ok(ttlWord > KEEP_S - 60 && ttlWord <= KEEP_S, `the word's set lives as the day's: ${ttlWord}`);
    // A day counted before kept its words in the hash: still read, and added to.
    await redis.call(["HSET", `t:x:${day}`, "c:n:order", "3"]);
    assert.equal((await store.read([day], [day], at)).traffic[0].firsts["n:order"], 4);
  } finally {
    redis.stop();
  }
});
