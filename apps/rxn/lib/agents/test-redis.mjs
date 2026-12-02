/**
 * Redis for the agent market's tests: one in memory, shared by every instance a test starts on it, where any
 * one command can be made to fail as a dropped connection would; and a `redis-server` of the test's own, where the
 * machine has one, for the scripts themselves. No network.
 */

import { spawn, spawnSync } from "node:child_process";
import { connect } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

import { HIT_SCRIPT } from "../vendor/rxn-bot/src/redis-store.ts";

/** The first line of the store's script that keeps «trades on» at the latest hour only (`lib/agents/store.ts`). */
const LATEST_HOUR = "-- rxn:agents:latest-hour";
/** The first lines of the league history's scripts (`lib/agents/league-store.ts`): a row once, a span that only widens. */
const KEEP_FIRST = "-- rxn:agents:league-keep-first";
const WIDEN = "-- rxn:agents:league-widen";

/**
 * Redis in memory: the strings, hashes, counters, lists and sorted sets the market keeps, every command sent (`sent`), and
 * `fail(when, times)` — the next `times` commands `when` matches throw instead of answering. A window of hits always has
 * room.
 */
export function memoryRedis() {
  const hashes = new Map();
  const counters = new Map();
  const lists = new Map();
  const zsets = new Map();
  const strings = new Map();
  const zset = (key) => zsets.get(key) ?? zsets.set(key, new Map()).get(key);
  const sent = [];
  const faults = [];
  const hash = (key) => hashes.get(key) ?? hashes.set(key, new Map()).get(key);
  const list = (key) => lists.get(key) ?? lists.set(key, []).get(key);
  const add = (key, by) => (counters.set(key, (counters.get(key) ?? 0) + by), counters.get(key));
  const call = async (cmd) => {
    sent.push(cmd);
    const fault = faults.find((f) => f.times > 0 && f.when(cmd));
    if (fault) {
      fault.times -= 1;
      throw new Error(`redis ${cmd[0]}: the connection was reset`);
    }
    const [name, key, field, value] = cmd;
    if (name === "EVAL" && cmd[1] === HIT_SCRIPT) return 1;
    if (name === "EVAL" && String(cmd[1]).startsWith(LATEST_HOUR)) {
      const [, , , at, f, hour] = cmd;
      if (Number(hour) > Number(hash(at).get(f) ?? 0)) hash(at).set(f, String(hour));
      return hash(at).get(f);
    }
    if (name === "EVAL" && String(cmd[1]).startsWith(KEEP_FIRST)) {
      const set = zset(cmd[3]);
      const pairs = cmd.slice(4);
      let added = 0;
      for (let i = 0; i + 1 < pairs.length; i += 2) {
        if ([...set.values()].some((score) => score === Number(pairs[i]))) continue;
        set.set(String(pairs[i + 1]), Number(pairs[i]));
        added += 1;
      }
      return added;
    }
    if (name === "EVAL" && String(cmd[1]).startsWith(WIDEN)) {
      const [, , , at, series, from, to, lost] = cmd;
      const keep = (f, value, later) => {
        if (value === "") return;
        const kept = hash(at).has(f) ? Number(hash(at).get(f)) : null;
        if (kept === null || (later ? Number(value) > kept : Number(value) < kept)) hash(at).set(f, String(value));
      };
      keep(`${series}:from`, from, false);
      keep(`${series}:to`, to, true);
      keep(`${series}:lost`, lost, true);
      return 1;
    }
    if (name === "HGETALL") return [...hash(key)].flat();
    if (name === "ZRANGEBYSCORE") {
      const bound = (v) => (String(v).startsWith("(") ? { at: Number(String(v).slice(1)), open: true } : { at: Number(v), open: false });
      const [lo, hi] = [bound(cmd[2]), bound(cmd[3])];
      const limit = cmd[4] === "LIMIT" ? [Number(cmd[5]), Number(cmd[6])] : [0, Number.POSITIVE_INFINITY];
      return [...zset(key)]
        .filter(([, score]) => (lo.open ? score > lo.at : score >= lo.at) && (hi.open ? score < hi.at : score <= hi.at))
        .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))
        .slice(limit[0], limit[0] + limit[1])
        .map(([member]) => member);
    }
    if (name === "HGET") return hash(key).get(field) ?? null;
    if (name === "HSET") return hash(key).set(field, String(value)), 1;
    if (name === "HSETNX") return hash(key).has(field) ? 0 : (hash(key).set(field, String(value)), 1);
    if (name === "HMGET") return cmd.slice(2).map((f) => hash(key).get(f) ?? null);
    if (name === "SET") return strings.set(key, String(field)), "OK";
    if (name === "GET") return strings.get(key) ?? (counters.has(key) ? String(counters.get(key)) : null);
    if (name === "INCR") return add(key, 1);
    if (name === "DECR") return add(key, -1);
    if (name === "RPUSH") return list(key).push(field);
    if (name === "LRANGE") return [...list(key)];
    throw new Error(`not in this test: ${name}`);
  };
  return { call, hash, zset, sent, fail: (when, times = 1) => faults.push({ when, times }) };
}

export const HAS_REDIS = spawnSync("redis-server", ["--version"]).status === 0;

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

/** A `redis-server` of the test's own on a free port, nothing saved: `call` and `stop`. */
export async function realRedis() {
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
