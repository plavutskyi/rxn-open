/**
 * A pace: at most `perMinute` takes for one key in any rolling minute — a session's tool calls (`protocol.ts`), an
 * address's requests to the MCP package's HTTP server (`apps/rxn-mcp/src/http.ts`). Past it a take says how long until one
 * more fits; nothing is queued.
 *
 * Memory stays bounded and short: each key keeps at most `perMinute` times; keys idle for a minute are dropped every
 * minute (a timer that never keeps the process alive) and whenever the map grows past `MAX_KEYS` — a flood of new keys
 * costs a sweep, never an ever-growing map. What the package's privacy policy says («counters for one minute», `apps/rxn-mcp/src/legal.ts`) holds.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

const MINUTE = 60_000;
export const MAX_KEYS = 20_000;

export type Limiter = Readonly<{
  /** 0 — taken; else the milliseconds until one more fits (nothing is counted then). */
  take(key: string): number;
  /** Keys held now — for a test. */
  size(): number;
}>;

export function createLimiter(perMinute: number, now: () => number = Date.now): Limiter {
  if (!Number.isInteger(perMinute) || perMinute < 1) throw new Error('A pace is a whole number of takes a minute, 1 or more.');
  const seen = new Map<string, number[]>();

  const sweep = (from: number) => {
    for (const [key, times] of seen) if (times.length === 0 || times[times.length - 1]! <= from) seen.delete(key);
  };
  setInterval(() => sweep(now() - MINUTE), MINUTE).unref();

  return {
    size: () => seen.size,
    take(key) {
      const at = now();
      const from = at - MINUTE;
      let times = seen.get(key);
      if (!times) {
        if (seen.size >= MAX_KEYS) sweep(from);
        times = [];
        seen.set(key, times);
      }
      while (times.length > 0 && times[0]! <= from) times.shift();
      if (times.length >= perMinute) return Math.max(1, times[0]! + MINUTE - at);
      times.push(at);
      return 0;
    },
  };
}
