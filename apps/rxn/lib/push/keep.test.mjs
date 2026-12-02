import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import net from "node:net";

import { pushRoute } from "./http.ts";
import { PUSH_LIMITS } from "./limits.ts";
import { memoryPushStore, redisPushStore, rowId } from "./store.ts";
import { pushRedis } from "./fake-redis.mjs";
import { ROOM_SAYS, roomScenario as scenario } from "./room-scenario.mjs";

/**
 * Web Push — the room's lock `admit`. Under a rush, an ask that
 * waited for the lock more than 3 s was refused 503 «Push is full for now» with room left, and a `POST` sent about 40
 * commands to Redis. Now one script counts the room over the seats and keeps the row (`KEEP_SCRIPT`), with no lock: two
 * requests a save, and asks at once never wait on one another.
 *
 * Over the push store's own fake (`fake-redis.mjs`) always; over a real Redis when `redis-server` is on the machine —
 * the same asks to both, held to the same answers, so the fake is the Lua's own logic.
 */

const NOON = Date.UTC(2026, 10, 10, 12, 0);
const DAY = 86_400_000;
const b64 = (bytes) => Buffer.from(bytes).toString("base64url");
const account = (tag, i) => `0x${tag}${String(i).padStart(40 - tag.length, "0")}`;

function vapidPair() {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  const secret = pair.getPrivateKey();
  return { subject: "mailto:ops@rxn.gg", publicKey: b64(pair.getPublicKey()), privateKey: b64(Buffer.concat([Buffer.alloc(32 - secret.length), secret])) };
}
const VAPID = vapidPair();
const ENV = { RXN_PUSH: "on", KV_REST_API_TOKEN: "stand", NEXT_PUBLIC_RXN_VAPID_KEY: VAPID.publicKey, RXN_VAPID_PRIVATE_KEY: VAPID.privateKey, RXN_VAPID_SUBJECT: VAPID.subject };

/** A subscription of its own, the same every time for one `name` — two stores asked the same see the same ids. */
const subscription = (name) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: b64(createECDH("prime256v1").generateKeys()), auth: b64(randomBytes(16)) } });

const post = (store, body, ip, now = NOON) =>
  pushRoute(new Request("https://rxn.gg/api/push", { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", "x-real-ip": ip }, body: JSON.stringify(body) }), { env: ENV, store, now });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------- a real Redis, if any -- */

const HAS_REDIS = spawnSync("redis-server", ["--version"]).status === 0;

/** RESP over a socket: the commands the store sends, the answers as Upstash's REST gives them (numbers, strings, arrays, null). */
function resp(port) {
  const socket = net.connect(port, "127.0.0.1");
  const waiting = [];
  let buffer = Buffer.alloc(0);
  const parse = (b, i) => {
    if (i >= b.length) return null;
    const end = b.indexOf("\r\n", i);
    if (end < 0) return null;
    const line = b.toString("utf8", i + 1, end);
    switch (String.fromCharCode(b[i])) {
      case "+":
        return [line, end + 2];
      case "-":
        return [new Error(line), end + 2];
      case ":":
        return [Number(line), end + 2];
      case "$": {
        const n = Number(line);
        if (n < 0) return [null, end + 2];
        if (b.length < end + 4 + n) return null;
        return [b.toString("utf8", end + 2, end + 2 + n), end + 4 + n];
      }
      case "*": {
        const n = Number(line);
        if (n < 0) return [null, end + 2];
        const out = [];
        let at = end + 2;
        for (let k = 0; k < n; k++) {
          const r = parse(b, at);
          if (!r) return null;
          out.push(r[0]);
          at = r[1];
        }
        return [out, at];
      }
      default:
        throw new Error("not RESP");
    }
  };
  socket.on("data", (data) => {
    buffer = Buffer.concat([buffer, data]);
    for (;;) {
      const r = parse(buffer, 0);
      if (!r) return;
      buffer = buffer.subarray(r[1]);
      const { resolve, reject } = waiting.shift();
      if (r[0] instanceof Error) reject(r[0]);
      else resolve(r[0]);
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

/** A Redis of the test's own on a free port; `call` with a delay there and back, as Upstash's REST answers from afar. */
async function realRedis() {
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  const server = spawn("redis-server", ["--port", String(port), "--bind", "127.0.0.1", "--save", "", "--appendonly", "no"], { stdio: "ignore" });
  let client = null;
  for (let i = 0; i < 100 && !client; i++) {
    const c = resp(port);
    try {
      await c.call(["PING"]);
      client = c;
    } catch {
      c.close();
      await sleep(50);
    }
  }
  if (!client) throw new Error("redis-server did not start");
  const delayed = (delayMs) => async (command) => {
    await sleep(delayMs / 2);
    const answer = await client.call(command);
    await sleep(delayMs / 2);
    return answer;
  };
  return { call: client.call, delayed, stop: () => (client.close(), server.kill()) };
}

/* ======================================================== the rush, no lock -- */

/** 30 new devices at once into an empty store, each a new account from its own network: every one kept. */
async function rush(call) {
  const store = redisPushStore(call, `rxn:push:rush${randomBytes(3).toString("hex")}:`);
  const asks = Array.from({ length: PUSH_LIMITS.accounts }, (_, i) => post(store, { subscription: subscription(`rush-${i}-${b64(randomBytes(6))}`), address: account("a", i), prices: [], zone: "UTC" }, `198.51.100.${1 + i}`));
  const answers = await Promise.all(asks.map(async (a) => {
    const response = await a;
    return [response.status, (await response.json()).why ?? null];
  }));
  const rows = await store.rows();
  return { answers, rows };
}

for (const delayMs of [10, 30]) {
  test(`the rush: 30 new devices at once into an empty store, Redis answering in ${delayMs} ms — every one kept, none refused «full»`, async () => {
    const { answers, rows } = await rush(pushRedis({ clock: () => NOON, delayMs }).call);
    assert.deepEqual(answers.filter(([status]) => status !== 200), [], JSON.stringify(answers));
    assert.equal(new Set(rows.map((r) => r.address)).size, PUSH_LIMITS.accounts);
  });
}

test("a POST is three requests to Redis however full push is: the caller's asks, one read of the row, one script that counts and keeps", async () => {
  const redis = pushRedis({ clock: () => NOON });
  const sent = [];
  const store = redisPushStore(async (command) => {
    sent.push(String(command[0]) === "EVAL" ? `EVAL ${/^-- (\S+)/.exec(String(command[1]))?.[1]}` : String(command[0]));
    return redis.call(command);
  }, "rxn:push:count:");
  for (let i = 0; i < PUSH_LIMITS.accounts - 1; i++) assert.equal((await post(store, { subscription: subscription(`count-${i}`), address: account("a", i), prices: [], zone: "UTC" }, `198.51.100.${1 + i}`)).status, 200);
  sent.length = 0;
  assert.equal((await post(store, { subscription: subscription("count-last"), address: account("a", 99), prices: [], zone: "UTC" }, "203.0.113.5")).status, 200);
  assert.deepEqual(sent, ["EVAL rxnbot:hit", "MGET", "EVAL rxnpush:keep"]);
  // A row kept renews the same way: no list of rows read, nothing waits.
  sent.length = 0;
  assert.equal((await post(store, { subscription: subscription("count-last"), address: account("a", 99), prices: [], zone: "Europe/Kyiv" }, "203.0.113.5")).status, 200);
  assert.deepEqual(sent, ["EVAL rxnbot:hit", "MGET", "EVAL rxnpush:keep"]);
});

/* =============================== the same asks to the fake, a real Redis and memory -- */

test("the fake answers as the script does: the room's every rule, asked of the fake Redis and of memory — the same answers, the same rows", async () => {
  const redis = pushRedis({ clock: () => NOON });
  const fake = await scenario(redisPushStore(redis.call, "rxn:push:s:"), null);
  const memory = await scenario(memoryPushStore(() => NOON), null);
  assert.deepEqual(fake.said, memory.said);
  assert.deepEqual(fake.rows, memory.rows);
  // What the rules say, once: the sixth of one network «account», the network's sixth new device «busy», past the ceiling «full».
  for (const said of ROOM_SAYS) assert.ok(fake.said.includes(said), said);
  assert.ok(!fake.rows.some((r) => r.startsWith(`${rowId(subscription("c1").endpoint)}|`)), "the renewed one gone");
  assert.ok(fake.rows.some((r) => r === `${rowId(subscription("c1-renewed").endpoint)}|${account("c", 1)}|net-c1`), "its account carried over");
});

test("a row past its life holds no room: its seat goes with it, in the fake Redis as in memory", async () => {
  for (const kind of ["memory", "Redis"]) {
    let at = NOON;
    const clock = () => at;
    const store = kind === "memory" ? memoryPushStore(clock) : redisPushStore(pushRedis({ clock }).call, "rxn:push:life:");
    for (let i = 0; i < PUSH_LIMITS.accounts; i++) assert.equal((await store.save({ subscription: subscription(`life-${i}`), address: account("l", i), prices: [], zone: null, previous: null }, at)).ok, true);
    assert.deepEqual(await store.save({ subscription: subscription("life-late"), address: account("m", 1), prices: [], zone: null, previous: null }, at), { ok: false, why: "full" }, kind);
    // A week and a day on, nobody came back: every place is free again.
    at = NOON + 8 * DAY;
    assert.deepEqual(await store.save({ subscription: subscription("life-late"), address: account("m", 1), prices: [], zone: null, previous: null }, at), { ok: true, said: [] }, kind);
    assert.deepEqual((await store.rows()).map((r) => r.address), [account("m", 1)], kind);
  }
});

test("the real Redis answers as the fake does: the room's every rule, the rush at 10 and 30 ms, and the 40 POSTs at 25 accounts", { skip: HAS_REDIS ? false : "no redis-server on this machine" }, async () => {
  const real = await realRedis();
  try {
    const fakeRedis = pushRedis({ clock: () => NOON });
    const prefix = `rxn:push:p${randomBytes(3).toString("hex")}:`;
    const seatsOf = (call) => async () => {
      const flat = await call(["HGETALL", `${prefix}seats`]);
      const out = [];
      for (let i = 0; i < flat.length; i += 2) out.push(`${flat[i]}=${flat[i + 1]}`);
      return out;
    };
    const fromFake = await scenario(redisPushStore(fakeRedis.call, prefix), seatsOf(fakeRedis.call));
    const fromReal = await scenario(redisPushStore(real.call, prefix), seatsOf(real.call));
    assert.deepEqual(fromReal.said, fromFake.said);
    assert.deepEqual(fromReal.rows, fromFake.rows);
    assert.deepEqual(fromReal.seats, fromFake.seats);
    // The rush, over the network's time there and back.
    for (const delayMs of [10, 30]) {
      const { answers, rows } = await rush(real.delayed(delayMs));
      assert.deepEqual(answers.filter(([status]) => status !== 200), [], `${delayMs} ms: ${JSON.stringify(answers)}`);
      assert.equal(new Set(rows.map((r) => r.address)).size, PUSH_LIMITS.accounts, `${delayMs} ms`);
    }
    // The probe: 40 POSTs at once from 8 networks at 25 accounts — 5 taken, never past the ceiling.
    const store = redisPushStore(real.delayed(10), `rxn:push:c${randomBytes(3).toString("hex")}:`);
    for (let i = 0; i < PUSH_LIMITS.accounts - 5; i++) assert.equal((await store.save({ subscription: subscription(`k${i}-${prefix}`), address: account("k", i), prices: [], zone: null, previous: null }, NOON)).ok, true);
    const answers = await Promise.all(Array.from({ length: 40 }, (_, i) => post(store, { subscription: subscription(`e${i}-${prefix}`), address: account("e", i), prices: [], zone: "UTC" }, `198.51.100.${1 + (i % 8)}`).then((r) => r.status)));
    assert.equal(answers.filter((s) => s === 200).length, 5, JSON.stringify(answers));
    assert.equal(new Set((await store.rows()).map((r) => r.address)).size, PUSH_LIMITS.accounts);
  } finally {
    real.stop();
  }
});
