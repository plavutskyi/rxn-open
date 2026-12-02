/**
 * Redis in memory, as Upstash answers the commands and the Lua scripts the autopilot's packages send (each script known by
 * its first line, done here in JavaScript) — for the tests' stand and the admin's fixtures on a machine of one's own. It
 * holds no one's data on a deployment: the admin refuses its fixtures on Vercel, and the Chromium check
 * (the autopilot's `probeCard`) keeps its one throwaway card's addresses here for the length of its call.
 *
 * Server only.
 */

type Value = { type: 'string' | 'set' | 'list' | 'zset' | 'hash'; value: any; until: number | null };
type Script = (keys: string[], args: string[]) => unknown;

/** Redis as Upstash answers it: strings and counters, sets, lists, sorted sets, PX; EVAL of the scripts the packages send. */
export function memoryRedis(clock: () => number = Date.now) {
  const kv = new Map<string, Value>();
  const live = (key: string): Value | null => {
    const v = kv.get(key);
    if (!v) return null;
    if (v.until !== null && v.until <= clock()) {
      kv.delete(key);
      return null;
    }
    return v;
  };
  const str = (key: string): string | null => {
    const v = live(key);
    return v && v.type === 'string' ? v.value : null;
  };
  const put = (key: string, type: Value['type'], value: unknown, until: number | null = null) => kv.set(key, { type, value, until });
  const setOf = (key: string): Set<string> => live(key)?.value ?? new Set<string>();
  const listOf = (key: string): string[] => live(key)?.value ?? [];
  const hashOf = (key: string): Map<string, string> => live(key)?.value ?? new Map<string, string>();
  /** A sorted set by score, then member — as Redis orders it. */
  const zOf = (key: string): [number, string][] => [...((live(key)?.value ?? []) as [number, string][])].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  const zPut = (key: string, z: [number, string][]) => (z.length ? put(key, 'zset', z, live(key)?.until ?? null) : kv.delete(key));
  /** A score bound as Redis writes it: `-inf`, `+inf`, `(5` (exclusive), `5`. */
  const bound = (raw: string, low: boolean): ((score: number) => boolean) => {
    const text = String(raw);
    if (text === '-inf') return () => true;
    if (text === '+inf' || text === 'inf') return () => true;
    const open = text.startsWith('(');
    const v = Number(open ? text.slice(1) : text);
    if (low) return open ? (x) => x > v : (x) => x >= v;
    return open ? (x) => x < v : (x) => x <= v;
  };
  const between = (z: [number, string][], min: string, max: string) => {
    const lo = bound(min, true);
    const hi = bound(max, false);
    return String(max) === '-inf' || String(min) === '+inf' ? [] : z.filter(([score]) => lo(score) && hi(score));
  };
  function zremByScore(key: string, min: string, max: string): number {
    const z = zOf(key);
    const gone = new Set(between(z, min, max).map(([, m]) => m));
    zPut(key, z.filter(([, m]) => !gone.has(m)));
    return gone.size;
  }
  function zremByRank(key: string, a: number, b: number): number {
    const z = zOf(key);
    const gone = new Set(range(z.map(([, m]) => m), a, b));
    zPut(key, z.filter(([, m]) => !gone.has(m)));
    return gone.size;
  }
  function zadd(key: string, args: string[]): number {
    let i = 0;
    let nx = false;
    while (i < args.length && /^(NX|XX|GT|LT|CH)$/i.test(args[i])) if (args[i++].toUpperCase() === 'NX') nx = true;
    const z = zOf(key);
    let added = 0;
    for (; i + 1 < args.length; i += 2) {
      const score = Number(args[i]);
      const member = args[i + 1];
      const at = z.findIndex(([, m]) => m === member);
      if (at >= 0) {
        if (!nx) z[at] = [score, member];
      } else {
        z.push([score, member]);
        added++;
      }
    }
    zPut(key, z);
    return added;
  }
  const range = (list: string[], a: number, b: number) => {
    const n = list.length;
    const from = a < 0 ? Math.max(0, n + a) : a;
    const to = b < 0 ? n + b : Math.min(b, n - 1);
    return list.slice(from, to + 1);
  };

  function set(key: string, value: string, opts: string[]) {
    let nx = false;
    let px: number | null = null;
    for (let i = 0; i < opts.length; i++) {
      const o = String(opts[i]).toUpperCase();
      if (o === 'NX') nx = true;
      else if (o === 'PX') px = Number(opts[++i]);
      else if (o === 'EX') px = Number(opts[++i]) * 1000;
    }
    if (nx && live(key)) return null;
    put(key, 'string', String(value), px !== null ? clock() + px : null);
    return 'OK';
  }

  const SCRIPTS: Record<string, Script> = {
    'rxnbot:lock': ([k], [token, now, ttl]) => {
      const held = str(k);
      const until = held ? Number(/\|(\d+)$/.exec(held)?.[1]) : null;
      if (until && until > Number(now)) return null;
      put(k, 'string', `${token}|${Number(now) + Number(ttl)}`, clock() + Number(ttl));
      return token;
    },
    'rxnbot:unlock': ([k], [token]) => {
      const held = str(k);
      if (held && held.split('|')[0] === token) return kv.delete(k) ? 1 : 0;
      return 0;
    },
    'rxnbot:hit': ([k], [now, windowMs, limit, cost, id]) => {
      const z = ((live(k)?.value ?? []) as [number, string][]).filter(([score]) => score > Number(now) - Number(windowMs));
      const used = z.reduce((sum: number, [, member]) => sum + (Number(/^(\d+):/.exec(member)?.[1]) || 0), 0);
      if (used + Number(cost) > Number(limit)) {
        put(k, 'zset', z, clock() + Number(windowMs));
        return 0;
      }
      z.push([Number(now), `${cost}:${id}`]);
      put(k, 'zset', z, clock() + Number(windowMs));
      return 1;
    },
    'rxnbot:cas': ([k, members], [expected, next, id]) => {
      if ((str(k) ?? '') !== expected) return 0;
      const s = setOf(members);
      if (next === '') {
        kv.delete(k);
        s.delete(id);
      } else {
        put(k, 'string', next);
        s.add(id);
      }
      put(members, 'set', s);
      return 1;
    },
    'rxnauto:add': ([k, members], [value, id]) => {
      if (live(k)) return 0;
      put(k, 'string', value);
      put(members, 'set', setOf(members).add(id));
      return 1;
    },
    'rxnauto:switch': ([k], [expected, next]) => {
      if ((str(k) ?? '') !== expected) return 0;
      put(k, 'string', next);
      return 1;
    },
    // The giveaway's pastes (`lib/giveaway/store.ts` `ENTER_SCRIPT`, `UNENTER_SCRIPT`): a whole paste in or out at once,
    // only while the round's lock is still the caller's.
    'rxngiveaway:enter': ([lock, entries], [token, batch, ...keys]) => {
      if (token !== '' && str(lock) !== token) return [0];
      const h = hashOf(entries);
      const out: (number | string)[] = [1];
      for (const k of keys) {
        if (h.has(k)) {
          if (h.get(k) === batch) out.push(k);
          continue;
        }
        h.set(k, batch);
        out.push(k);
      }
      put(entries, 'hash', h, live(entries)?.until ?? null);
      return out;
    },
    'rxngiveaway:unenter': ([lock, entries], [token, batch, ...keys]) => {
      if (token !== '' && str(lock) !== token) return -1;
      const h = hashOf(entries);
      let gone = 0;
      for (const k of keys) if (h.get(k) === batch && h.delete(k)) gone += 1;
      return gone;
    },
    // A creator's application (`lib/creator-program/store.ts` `PUT_SCRIPT`): written only over the very value read.
    'rxncreator:put': ([k, all], [expected, next, id]) => {
      if ((str(k) ?? '') !== expected) return 0;
      put(k, 'string', next);
      put(all, 'set', setOf(all).add(id));
      return 1;
    },
    'rxnx:put': ([k], [expected, next, ms]) => {
      if ((str(k) ?? '') !== expected) return 0;
      put(k, 'string', next, clock() + Number(ms));
      return 1;
    },
    // The season's journal: added to only if it is as long as the round read it, and its last entry is the one chained to.
    'rxnpoints:append': ([k], [expected, entry, prev]) => {
      const list = listOf(k);
      const n = list.length;
      if (n !== Number(expected)) return [0, n];
      if (n === 0 ? prev !== 'genesis' : !String(list[n - 1]).includes(`"hash":"${prev}"`)) return [2, n];
      put(k, 'list', [...listOf(k), entry], live(k)?.until ?? null);
      return [1, n + 1];
    },
    // The weight window (`lib/v1/window.ts` `WINDOW_SCRIPT`): REST, push and the score's own budget. Without it a stand
    // read every window as Redis failing and counted alone, at half.
    'rxn:v1:window': ([k], [now, windowMs, limit, cost, id, force]) => {
      const t = Number(now);
      const w = Number(windowMs);
      const z = ((live(k)?.value ?? []) as [number, string][]).filter(([score]) => score > t - w).sort((a, b) => a[0] - b[0]);
      const weightOf = (member: string) => Number(/^(\d+):/.exec(member)?.[1]) || 0;
      const used = z.reduce((sum, [, member]) => sum + weightOf(member), 0);
      const tags = new Set(z.map(([, m]) => /^\d+:(\w+)\./.exec(m)?.[1]).filter(Boolean));
      if (Number(cost) > 0 && /^(\w+)\./.test(id)) tags.add(/^(\w+)\./.exec(id)![1]);
      const oldest = z.length ? z[0]![0] : t;
      if (force !== '1' && used + Number(cost) > Number(limit)) {
        let freed = used;
        let at = t;
        for (const [score, member] of z) {
          freed -= weightOf(member);
          at = score + w;
          if (freed + Number(cost) <= Number(limit)) break;
        }
        put(k, 'zset', z, clock() + w);
        return [0, used, at - t, oldest + w - t, tags.size];
      }
      if (Number(cost) > 0) z.push([t, `${cost}:${id}`]);
      put(k, 'zset', z, clock() + w);
      return [1, used + Number(cost), 0, z.length > 1 || used > 0 ? oldest + w - t : w, tags.size];
    },
    // A league's group (`lib/league/store.ts` `PLACE_SCRIPT`): the place, the group and the count of groups at once.
    'rxnleague:place': ([places, count], [id, tier, groupPrefix, size, ttl]) => {
      const have = hashOf(places).get(id);
      if (have) return have;
      let n = Number(str(count) ?? 0);
      let best = 0;
      let least = Number(size);
      for (let i = 1; i <= n; i += 1) {
        const c = setOf(`${groupPrefix}${i}`).size;
        if (c < least) {
          least = c;
          best = i;
        }
      }
      if (best === 0) best = n += 1;
      const until = clock() + Number(ttl);
      put(count, 'string', String(n), until);
      put(`${groupPrefix}${best}`, 'set', setOf(`${groupPrefix}${best}`).add(id), until);
      put(places, 'hash', hashOf(places).set(id, `${tier}:${best}`), until);
      return `${tier}:${best}`;
    },
    'rxnleague:seat': ([places, countPrefix, groupPrefix], [size, ttl, ...rest]) => {
      const until = clock() + Number(ttl);
      let seated = 0;
      for (let i = 0; i + 2 < rest.length; i += 3) {
        const [tier, want, id] = [rest[i]!, Number(rest[i + 1]), rest[i + 2]!];
        if (hashOf(places).get(id)) continue;
        const countKey = `${countPrefix}${tier}`;
        const prefix = `${groupPrefix}${tier}:`;
        const n = Number(str(countKey) ?? 0);
        let g = want;
        if (setOf(`${prefix}${g}`).size >= Number(size)) {
          g = 0;
          let least = Number(size);
          for (let k = 1; k <= n; k += 1) {
            const c = setOf(`${prefix}${k}`).size;
            if (c < least) {
              least = c;
              g = k;
            }
          }
          if (g === 0) g = Math.max(n, want) + 1;
        }
        if (g > n) put(countKey, 'string', String(g), until);
        put(`${prefix}${g}`, 'set', setOf(`${prefix}${g}`).add(id), until);
        put(places, 'hash', hashOf(places).set(id, `${tier}:${g}`), until);
        seated += 1;
      }
      const h = live(places);
      if (h) h.until = until;
      return seated;
    },
    'rxnleague:unplace': ([places], [id, groupPrefix]) => {
      const h = hashOf(places);
      const have = h.get(id);
      if (!have) return 0;
      h.delete(id);
      const g = setOf(`${groupPrefix}${have}`);
      g.delete(id);
      return 1;
    },
    'rxnleague:put': (_keys, [ttl, nx, ...rest]) => {
      let n = 0;
      for (let i = 0; i + 1 < rest.length; i += 2) if (set(rest[i]!, rest[i + 1]!, [...(nx === '1' ? ['NX'] : []), 'PX', ttl!]) === 'OK') n += 1;
      return n;
    },
    'rxnleague:fields-once': ([k], [ttl, ...rest]) => {
      const h = hashOf(k);
      let n = 0;
      for (let i = 0; i + 1 < rest.length; i += 2)
        if (!h.has(rest[i]!)) {
          h.set(rest[i]!, rest[i + 1]!);
          n += 1;
        }
      put(k, 'hash', h, clock() + Number(ttl));
      return n;
    },
    'rxnleague:mark': ([k, counts], [id, at, ttl]) => {
      const hit = zOf(k).find(([, m]) => m === id);
      if (!hit || Number(at) < hit[0]) zadd(k, [at!, id!]);
      const z = live(k);
      if (z) z.until = clock() + Number(ttl);
      const h = hashOf(counts);
      put(counts, 'hash', h.set(id!, String(Number(h.get(id!) ?? '0') + 1)), clock() + Number(ttl));
      return 1;
    },
    'rxnleague:due': ([k, counts], [id, was, next, ttl]) => {
      if ((hashOf(counts).get(id!) ?? '0') !== was) return 0;
      if (next === '') zPut(k, zOf(k).filter(([, m]) => m !== id));
      else {
        zadd(k, [next!, id!]);
        const z = live(k);
        if (z) z.until = clock() + Number(ttl);
      }
      return 1;
    },
    'rxnleague:swap': ([k], [was, next, ttl]) => {
      if ((str(k) ?? '') !== was) return 0;
      if (next === '') kv.delete(k);
      else put(k, 'string', next!, clock() + Number(ttl));
      return 1;
    },
    // The forecasters' league (`lib/daily/league/store.ts`): one forecast a wallet a market, written whole or not
    // at all; a result; markets seen; joining and leaving the money league.
    'rxnleague:forecast': ([byMarket, byWallet, players, open], [wallet, market, json, keepMs, at, from, most, due]) => {
      const had = hashOf(byMarket).get(wallet);
      if (had !== undefined) return [0, had];
      const fm = hashOf(byMarket).set(wallet, json);
      put(byMarket, 'hash', fm, clock() + Number(keepMs));
      const wm = hashOf(byWallet).set(market, json);
      put(byWallet, 'hash', wm, clock() + Number(keepMs));
      zadd(players, [at, wallet]);
      zremByScore(players, '-inf', `(${from}`);
      zremByRank(players, 0, -(Number(most) + 1));
      zadd(open, ['NX', due, market]);
      return [1, ''];
    },
    'rxnleague:result': ([result, open, settled, byMarket], [market, json, sided, keepMs, at, from]) => {
      const had = str(result);
      let wrote = 0;
      if (had === null || (sided === '1' && had.includes('"o":null'))) {
        set(result, json, ['PX', keepMs]);
        wrote = 1;
      }
      const z = zOf(open).filter(([, m]) => m !== market);
      zPut(open, z);
      if (wrote === 1 && sided === '1' && live(byMarket)) {
        zadd(settled, [at, market]);
        zremByScore(settled, '-inf', `(${from}`);
      }
      return wrote;
    },
    'rxnleague:seen': (keys, [keepMs, ...infos]) => {
      keys.forEach((k, i) => set(k, infos[i], ['NX', 'PX', keepMs]));
      return keys.length;
    },
    'rxnleague:join': ([joined, members], [wallet, at, most, keepMs]) => {
      if (zOf(members).some(([, m]) => m === wallet)) return 1;
      if (zOf(members).length >= Number(most)) return 0;
      zadd(members, [at, wallet]);
      set(joined, at, ['NX', 'PX', keepMs]);
      return 1;
    },
    'rxnleague:leave': ([members, ...rest], [wallet]) => {
      zPut(members, zOf(members).filter(([, m]) => m !== wallet));
      for (const k of rest) kv.delete(k);
      return 1;
    },
    // Daily Call (`lib/daily/store.ts`): one player's answers of many days in one call.
    'rxndaily:answers': (keys, [player]) => keys.map((k) => hashOf(k).get(player) ?? null),
    // The RXN Cup's join (`lib/cup-pool/store.ts` `JOIN_SCRIPT`): the record, the season's set and the seasons, at once.
    'rxncup:join': ([joined, joins, seasons], [record, address, cupWords, ceiling, season]) => {
      const was = str(joined);
      if (was !== null) {
        if (!was.includes(cupWords)) return 'other';
      } else {
        if (setOf(joins).size >= Number(ceiling)) return 'full';
        put(joined, 'string', record);
      }
      put(joins, 'set', setOf(joins).add(address));
      put(seasons, 'set', setOf(seasons).add(season));
      return 'ok';
    },
    'rxnlive:take-code':([k], [hash]) => {
      if (str(k) === hash) {
        kv.delete(k);
        return 1;
      }
      return 0;
    },
  };
  SCRIPTS['rxnauto:cas'] = SCRIPTS['rxnbot:cas'];

  const commands: string[] = [];
  async function call(command: readonly (string | number)[]): Promise<unknown> {
    const [name, ...args] = command.map(String);
    commands.push(name.toUpperCase());
    switch (name.toUpperCase()) {
      case 'GET':
        return str(args[0]);
      case 'SET':
        return set(args[0], args[1], args.slice(2));
      case 'GETDEL': {
        const v = str(args[0]);
        kv.delete(args[0]);
        return v;
      }
      case 'ZADD':
        return zadd(args[0], args.slice(1));
      case 'ZCARD':
        return zOf(args[0]).length;
      case 'ZSCORE': {
        const hit = zOf(args[0]).find(([, m]) => m === args[1]);
        return hit ? String(hit[0]) : null;
      }
      case 'ZRANGE':
        return range(zOf(args[0]).map(([, m]) => m), Number(args[1]), Number(args[2]));
      case 'ZRANGEBYSCORE': {
        const list = between(zOf(args[0]), args[1], args[2]);
        const at = args.findIndex((a) => String(a).toUpperCase() === 'LIMIT');
        const cut = at >= 0 ? list.slice(Number(args[at + 1]), Number(args[at + 1]) + Number(args[at + 2])) : list;
        return args.some((a) => String(a).toUpperCase() === 'WITHSCORES') ? cut.flatMap(([score, m]) => [m, String(score)]) : cut.map(([, m]) => m);
      }
      case 'ZREMRANGEBYSCORE':
        return zremByScore(args[0], args[1], args[2]);
      case 'ZREMRANGEBYRANK':
        return zremByRank(args[0], Number(args[1]), Number(args[2]));
      case 'ZREM': {
        const z = (live(args[0])?.value ?? []) as [number, string][];
        const gone = new Set(args.slice(1));
        const kept = z.filter(([, member]) => !gone.has(member));
        if (kept.length !== z.length) put(args[0], 'zset', kept, live(args[0])?.until ?? null);
        return z.length - kept.length;
      }
      case 'DEL':
        return args.filter((k) => kv.delete(k)).length;
      case 'MGET':
        return args.map((k) => str(k));
      case 'MSET': {
        // Pairs of key and value, as Upstash takes them (the partner cabinets).
        for (let i = 0; i + 1 < args.length; i += 2) set(args[i], args[i + 1], []);
        return 'OK';
      }
      case 'SADD':
        put(args[0], 'set', args.slice(1).reduce((s, m) => s.add(m), setOf(args[0])));
        return 1;
      case 'SMEMBERS':
        return [...setOf(args[0])];
      case 'SREM': {
        const members = setOf(args[0]);
        const gone = args.slice(1).filter((m) => members.delete(m)).length;
        if (live(args[0])) put(args[0], 'set', members);
        return gone;
      }
      case 'INCR':
      case 'DECR': {
        const next = Number(str(args[0]) ?? 0) + (name.toUpperCase() === 'INCR' ? 1 : -1);
        put(args[0], 'string', String(next), live(args[0])?.until ?? null);
        return next;
      }
      case 'INCRBY': {
        const next = Number(str(args[0]) ?? 0) + Math.trunc(Number(args[1]));
        put(args[0], 'string', String(next), live(args[0])?.until ?? null);
        return next;
      }
      case 'SISMEMBER':
        return setOf(args[0]).has(args[1]) ? 1 : 0;
      case 'SCARD':
        return setOf(args[0]).size;
      case 'HSET': {
        const h = hashOf(args[0]);
        let added = 0;
        for (let i = 1; i + 1 < args.length; i += 2) {
          if (!h.has(args[i])) added++;
          h.set(args[i], args[i + 1]);
        }
        put(args[0], 'hash', h, live(args[0])?.until ?? null);
        return added;
      }
      case 'HSETNX': {
        const h = hashOf(args[0]);
        if (h.has(args[1])) return 0;
        h.set(args[1], args[2]);
        put(args[0], 'hash', h, live(args[0])?.until ?? null);
        return 1;
      }
      case 'HGET':
        return hashOf(args[0]).get(args[1]) ?? null;
      case 'HMGET': {
        const h = hashOf(args[0]);
        return args.slice(1).map((f) => h.get(f) ?? null);
      }
      case 'HLEN':
        return hashOf(args[0]).size;
      case 'HGETALL':
        return [...hashOf(args[0])].flat();
      case 'HLEN':
        return hashOf(args[0]).size;
      case 'HDEL': {
        const h = hashOf(args[0]);
        return args.slice(1).filter((f) => h.delete(f)).length;
      }
      case 'LLEN':
        return listOf(args[0]).length;
      case 'RPUSH': {
        const l = [...listOf(args[0]), ...args.slice(1)];
        put(args[0], 'list', l, live(args[0])?.until ?? null);
        return l.length;
      }
      case 'LRANGE':
        return range(listOf(args[0]), Number(args[1]), Number(args[2]));
      case 'LTRIM':
        put(args[0], 'list', range(listOf(args[0]), Number(args[1]), Number(args[2])), live(args[0])?.until ?? null);
        return 'OK';
      case 'PEXPIRE':
      case 'EXPIRE': {
        const v = live(args[0]);
        if (!v) return 0;
        v.until = clock() + Number(args[1]) * (name.toUpperCase() === 'EXPIRE' ? 1000 : 1);
        return 1;
      }
      case 'EVAL': {
        const [script, n, ...rest] = args;
        const tag = /^-- (\S+)/.exec(script)?.[1];
        const run = tag ? SCRIPTS[tag] : undefined;
        if (!run) throw new Error(`stand redis: no script ${tag}`);
        return run(rest.slice(0, Number(n)), rest.slice(Number(n)));
      }
      default:
        throw new Error(`stand redis: ${name} is not on the stand`);
    }
  }
  return { call, kv, commands, str };
}
