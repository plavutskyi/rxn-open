/**
 * Redis as Upstash answers RXN's push store, for the push tests: strings with lifetimes on the test's clock,
 * hashes, sets, sorted sets for the limits, and every script the store sends done here in JavaScript — each known by its
 * first line, as `lib/memory-redis.ts` does for the autopilot. `keep.test.mjs` sends the same asks to a real
 * Redis, when one is on the machine, and holds the two to the same answers, so this is the scripts' own logic and not a
 * guess at it.
 *
 * - `clock` — when keys go (`PX`); `delayMs` — the time a request takes there and back (a number, or a function for a
 *   random one), half each way: asks made at once interleave as they do over the network.
 * - `hook(key, value)` — called on every row read (`GET`, `MGET`) before it is answered: a test runs another writer there.
 *
 * Test only. Relative imports only.
 */

const sleep = (ms) => (ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve());

export function pushRedis({ clock = Date.now, delayMs = 0, hook = null } = {}) {
  /** key → { type, value, until } */
  const kv = new Map();
  const live = (key) => {
    const v = kv.get(key);
    if (v && v.until !== null && v.until <= clock()) kv.delete(key);
    return kv.get(key) ?? null;
  };
  const str = (key) => {
    const v = live(key);
    return v && v.type === "string" ? v.value : null;
  };
  const hashOf = (key) => {
    const v = live(key);
    if (v && v.type === "hash") return v.value;
    const fresh = new Map();
    kv.set(key, { type: "hash", value: fresh, until: null });
    return fresh;
  };
  const setOf = (key) => {
    const v = live(key);
    if (v && v.type === "set") return v.value;
    const fresh = new Set();
    kv.set(key, { type: "set", value: fresh, until: null });
    return fresh;
  };
  const zsetOf = (key) => {
    const v = live(key);
    if (v && v.type === "zset") return v.value;
    const fresh = [];
    kv.set(key, { type: "zset", value: fresh, until: null });
    return fresh;
  };
  const putString = (key, value, px) => kv.set(key, { type: "string", value: String(value), until: px === null ? null : clock() + Number(px) });

  /** The window of `HIT_SCRIPT` (the bot's) and of `KEEP_SCRIPT`'s day: members `cost:mark` scored by when. */
  const window = (key, now, windowMs, limit, cost, mark) => {
    const list = zsetOf(key).filter((m) => m.score > now - windowMs);
    const used = list.reduce((t, m) => t + (Number(/^(\d+):/.exec(m.member)?.[1]) || 0), 0);
    if (used + cost > limit) {
      kv.get(key).value = list;
      return false;
    }
    list.push({ score: now, member: `${cost}:${mark}` });
    kv.set(key, { type: "zset", value: list, until: clock() + windowMs });
    return true;
  };

  const SCRIPTS = {
    "rxnpush:swap": ([row, seats], [was, next, px, id, seat]) => {
      if ((str(row) ?? "") !== was) return 0;
      putString(row, next, px);
      hashOf(seats).set(id, seat);
      return 1;
    },
    "rxnpush:keep": (keys, a) => {
      const [row, renewedKey, seats, load, day] = keys;
      const cur = str(row) ?? "";
      if (cur !== a[0]) return "again";
      const renewed = a[4];
      if (renewed !== "" && cur === "" && (str(renewedKey) ?? "") !== a[1]) return "again";
      const now = Number(a[7]);
      if (a[8] !== "") {
        const [id, address, network] = [a[3], a[9], a[11]];
        let others = 0;
        let mine = 0;
        const accounts = new Set();
        for (const [sid, value] of hashOf(seats)) {
          const m = /^(\d+)\|([^|]*)\|(.*)$/.exec(value);
          if (!m || Number(m[1]) <= now || sid === id || sid === renewed) continue;
          others += 1;
          if (m[2] !== "") {
            accounts.add(m[2]);
            if (m[2] === address && m[3] === network) mine += 1;
          }
        }
        if (a[8] === "new" && others >= Number(a[12])) return "full";
        if (address !== "" && address !== a[10]) {
          if (mine >= Number(a[13])) return "account";
          if (!accounts.has(address)) {
            if (accounts.size >= Number(a[14])) return "full";
            const raw = str(load);
            if (raw) {
              const held = Number(/"heldWaiting":(\d+)/.exec(raw)?.[1] ?? 0);
              const rounds = Number(/"roundsWaiting":(\d+)/.exec(raw)?.[1] ?? 0);
              if (held > 0 || rounds > 0) return "full";
            }
          }
        }
      }
      if (a[15] !== "" && !window(day, now, Number(a[16]), Number(a[15]), 1, a[17])) return "busy";
      putString(row, a[2], a[5]);
      hashOf(seats).set(a[3], a[6]);
      if (renewed !== "") {
        kv.delete(renewedKey);
        hashOf(seats).delete(renewed);
      }
      return "ok";
    },
    "rxnpush:remove": ([row, seats], [id]) => {
      kv.delete(row);
      hashOf(seats).delete(id);
      return 1;
    },
    "rxnpush:lapsed": ([seats, ...rows], ids) => {
      rows.forEach((row, i) => {
        if (!live(row)) hashOf(seats).delete(ids[i]);
      });
      return 1;
    },
    "rxnpush:unlock": ([lock], [token]) => {
      if (str(lock) !== token) return 0;
      kv.delete(lock);
      return 1;
    },
    "rxnbot:hit": ([key], [now, windowMs, limit, cost, mark]) => (window(key, Number(now), Number(windowMs), Number(limit), Number(cost), mark) ? 1 : 0),
  };

  const run = async (command) => {
    const [verb, ...rest] = command.map(String);
    const [key, ...args] = rest;
    switch (verb.toUpperCase()) {
      case "GET": {
        // What was read is answered, whatever the hook's writer did after.
        const value = str(key);
        if (hook) await hook(key, value);
        return value;
      }
      case "MGET": {
        const values = rest.map((k) => str(k));
        if (hook) for (let i = 0; i < rest.length; i++) await hook(rest[i], values[i]);
        return values;
      }
      case "SET": {
        const upper = args.map((x) => x.toUpperCase());
        if (upper.includes("NX") && live(key)) return null;
        const px = upper.indexOf("PX");
        putString(key, args[0], px >= 0 ? args[px + 1] : null);
        return "OK";
      }
      case "DEL":
        return rest.reduce((n, k) => n + (kv.delete(k) ? 1 : 0), 0);
      case "EXISTS":
        return live(key) ? 1 : 0;
      case "HSET": {
        const h = hashOf(key);
        for (let i = 0; i + 1 < args.length; i += 2) h.set(args[i], args[i + 1]);
        return 1;
      }
      case "HDEL":
        return args.reduce((n, f) => n + (hashOf(key).delete(f) ? 1 : 0), 0);
      case "HGETALL":
        return [...hashOf(key)].flat();
      case "HKEYS":
        return [...hashOf(key).keys()];
      case "SADD":
        for (const m of args) setOf(key).add(m);
        return 1;
      case "SREM":
        for (const m of args) setOf(key).delete(m);
        return 1;
      case "SMEMBERS":
        return [...setOf(key)];
      case "SCARD":
        return setOf(key).size;
      case "EVAL": {
        const [script, n, ...more] = rest;
        const tag = /^-- (\S+)/.exec(script)?.[1];
        const fn = tag ? SCRIPTS[tag] : undefined;
        if (!fn) throw new Error(`push redis: no script ${tag}`);
        return fn(more.slice(0, Number(n)), more.slice(Number(n)));
      }
      default:
        throw new Error(`push redis: ${verb} is not a command of the push store`);
    }
  };
  const call = async (command) => {
    const ms = typeof delayMs === "function" ? delayMs() : delayMs;
    await sleep(ms / 2);
    const answer = await run(command);
    await sleep(ms / 2);
    return answer;
  };
  return { call, kv };
}
