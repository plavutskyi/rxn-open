/**
 * The points' rules against farming (rules §4, `apps/rxn-points/src/farm.ts`), for the arena: which accounts
 * that ran an agent traded against themselves, against another of their own wallets, back and forth with one narrow
 * counterparty, or moved a thin market. The points job runs in its own package, which rxn.gg does not reach; this is its
 * reading, rule for rule and number for number — a test in `apps/rxn-partners/tests/arena-farm.test.mjs` holds the two
 * equal on the same day.
 *
 * Each fill gets at most one reason, the first that holds:
 *
 * 1. `self` — the fill's counterparty is its own wallet;
 * 2. `ring` — the counterparty is another RXN wallet RXN had seen trade by then, and a narrow one (fewer than
 *    `broadFills` fills that day; a counterparty whose day was not read is taken as narrow);
 * 3. `pingpong` — at least `pingPongFills` fills of one wallet against one narrow counterparty on one market in one UTC
 *    day, on both sides, ending near flat (net at most `pingPongNet` of gross);
 * 4. `thin` — a wallet's fills through RXN on a market of under `thinUsd` a day are at least `thinShare` of it.
 *
 * The two sides of a `self`, `ring` or `pingpong` fill are linked: one cluster. The day's fills are RXN's builder file
 * (`stats-data.hyperliquid.xyz/Mainnet/builder_fills/{builder}/{YYYYMMDD}.csv.lz4`), which names each fill's
 * counterparty. Pure. Relative imports only: `node --test` imports this module directly.
 */

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const ADDRESS = /^0x[0-9a-f]{40}$/;

/** The points' numbers (`apps/rxn-points/src/rules.ts`, `farm`): a test holds them equal. */
export const FARM = { pingPongFills: 4, pingPongNet: 0.1, broadFills: 500, thinUsd: 1_000_000, thinShare: 0.05 } as const;
export type FarmRules = Readonly<{ pingPongFills: number; pingPongNet: number; broadFills: number; thinUsd: number; thinShare: number }>;

export type FarmReason = "self" | "ring" | "pingpong" | "thin";

/** A fill of the builder's file, as the rules read it. */
export type FarmFill = Readonly<{ at: number; user: string; coin: string; side: "B" | "A"; px: number; sz: number; notionalMicro: number; feeMicro: number; counterparty: string }>;

/** A group of fills that earned nothing for one reason: one wallet, one market (and one counterparty, when there is one). */
export type FarmFlag = Readonly<{ wallet: string; reason: FarmReason; coin: string; counterparty: string | null; fills: number }>;

/** A day's candle as Hyperliquid writes it: the thin rule reads its volume. */
export type FarmCandle = Readonly<{ h: string; l: string; c: string; v: string }>;

/** A day's dollars traded on a market: volume at the typical price; null when the candle is not one. */
export function marketUsd(candle: FarmCandle | null | undefined): number | null {
  if (!candle) return null;
  const v = Number(candle.v);
  const typical = (Number(candle.h) + Number(candle.l) + Number(candle.c)) / 3;
  return Number.isFinite(v) && Number.isFinite(typical) && v >= 0 && typical > 0 ? v * typical : null;
}

/** The thin rule for one wallet, market and day: a market of under `thinUsd` (unread or no trade: none) of which the wallet's fills through RXN are at least `thinShare`. */
export function thinMarket(mineUsd: number, candle: FarmCandle | null | undefined, rules: FarmRules = FARM): boolean {
  const market = marketUsd(candle) ?? 0;
  return market < rules.thinUsd && mineUsd >= rules.thinShare * market;
}

/** «0.010383» → 10383; null when it is not a plain non-negative decimal. */
function microOf(text: string): number | null {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!m) return null;
  const frac = (m[2] ?? "").padEnd(7, "0");
  const micro = Number(m[1]) * 1_000_000 + Number(frac.slice(0, 6)) + (Number(frac[6]) >= 5 ? 1 : 0);
  return Number.isSafeInteger(micro) ? micro : null;
}

function csvLine(line: string): string[] {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(cell);
      cell = "";
    } else cell += c;
  }
  out.push(cell);
  return out;
}

const timeOf = (value: string): number => {
  const v = value.trim();
  const iso = v.includes("T") ? v : v.replace(" ", "T");
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : `${iso}Z`);
};

/** The builder file's CSV, the columns the rules read; a row that cannot be read is left out, never guessed. */
export function parseFarmCsv(text: string): readonly FarmFill[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return [];
  const header = csvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const col = Object.fromEntries(header.map((h, i) => [h, i])) as Record<string, number>;
  for (const name of ["time", "user", "coin", "side", "px", "sz", "builder_fee"]) if (col[name] === undefined) throw new Error(`builder file: no column ${name}`);
  const out: FarmFill[] = [];
  for (const line of lines.slice(1)) {
    const cells = csvLine(line);
    const at = timeOf(cells[col.time] ?? "");
    const user = (cells[col.user] ?? "").trim().toLowerCase();
    const coin = (cells[col.coin] ?? "").trim();
    const sideText = (cells[col.side] ?? "").trim();
    const side = sideText === "Bid" || sideText === "B" ? "B" : sideText === "Ask" || sideText === "A" ? "A" : null;
    const px = Number(cells[col.px]);
    const sz = Number(cells[col.sz]);
    const feeMicro = microOf(cells[col.builder_fee] ?? "");
    const cp = col.counterparty === undefined ? "" : (cells[col.counterparty] ?? "").trim().toLowerCase();
    if (!Number.isFinite(at) || !ADDRESS.test(user) || !coin || !side || !(px > 0) || !(sz > 0) || feeMicro === null) continue;
    out.push({ at, user, coin, side, px, sz, notionalMicro: Math.round(px * sz * 1_000_000), feeMicro, counterparty: ADDRESS.test(cp) ? cp : ZERO_ADDRESS });
  }
  return out;
}

/** The ping-pong's candidates of a day: wallet, counterparty and market with enough fills on both sides, ending near flat. */
export function pingPongGroups(fills: readonly FarmFill[], rules: FarmRules = FARM, skip: (f: FarmFill) => boolean = () => false): readonly (readonly FarmFill[])[] {
  const groups = new Map<string, FarmFill[]>();
  for (const f of fills) {
    if (skip(f) || f.counterparty === ZERO_ADDRESS || f.counterparty === f.user) continue;
    const key = `${f.user}|${f.counterparty}|${f.coin}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const out: FarmFill[][] = [];
  for (const key of [...groups.keys()].sort()) {
    const g = groups.get(key)!;
    if (g.length < rules.pingPongFills) continue;
    const buy = g.filter((f) => f.side === "B").reduce((s, f) => s + f.sz, 0);
    const sell = g.filter((f) => f.side === "A").reduce((s, f) => s + f.sz, 0);
    if (buy > 0 && sell > 0 && Math.abs(buy - sell) <= rules.pingPongNet * (buy + sell)) out.push(g);
  }
  return out;
}

/**
 * A day's flags. `firstSeen` — when each RXN wallet first traded through RXN; `counterparties` — fills a counterparty had
 * that day (unread: absent); `markets` — the day's candles (a market absent was not read: the thin rule skips it).
 */
export function flagDay(fills: readonly FarmFill[], firstSeen: ReadonlyMap<string, number>, counterparties: Readonly<Record<string, number>>, markets: Readonly<Record<string, FarmCandle | null>>, rules: FarmRules = FARM): Readonly<{ reasons: ReadonlyMap<FarmFill, FarmReason>; flags: readonly FarmFlag[] }> {
  const reasons = new Map<FarmFill, FarmReason>();
  const flags: FarmFlag[] = [];
  const flag = (group: readonly FarmFill[], reason: FarmReason, counterparty: string | null) => {
    for (const f of group) reasons.set(f, reason);
    flags.push({ wallet: group[0].user, reason, coin: group[0].coin, counterparty, fills: group.length });
  };
  const groupBy = (list: readonly FarmFill[], key: (f: FarmFill) => string) => {
    const m = new Map<string, FarmFill[]>();
    for (const f of list) m.set(key(f), [...(m.get(key(f)) ?? []), f]);
    return [...m.keys()].sort().map((k) => m.get(k)!);
  };
  for (const g of groupBy(fills.filter((f) => f.counterparty === f.user), (f) => `${f.user}|${f.coin}`)) flag(g, "self", g[0].user);
  const ringy = (f: FarmFill) => {
    if (reasons.has(f) || f.counterparty === ZERO_ADDRESS || (firstSeen.get(f.counterparty) ?? Infinity) > f.at) return false;
    const theirs = counterparties[f.counterparty];
    return theirs === undefined || theirs < rules.broadFills;
  };
  for (const g of groupBy(fills.filter(ringy), (f) => `${f.user}|${f.counterparty}|${f.coin}`)) flag(g, "ring", g[0].counterparty);
  for (const g of pingPongGroups(fills, rules, (f) => reasons.has(f))) {
    const theirs = counterparties[g[0].counterparty];
    if (theirs !== undefined && theirs >= rules.broadFills) continue;
    flag(g, "pingpong", g[0].counterparty);
  }
  for (const g of groupBy(fills, (f) => `${f.user}|${f.coin}`)) {
    const coin = g[0].coin;
    if (!(coin in markets)) continue;
    if (!thinMarket(g.reduce((s, f) => s + f.notionalMicro, 0) / 1_000_000, markets[coin], rules)) continue;
    const left = g.filter((f) => !reasons.has(f));
    if (left.length) flag(left, "thin", null);
  }
  return { reasons, flags };
}

/** Wallets joined by a self, ring or ping-pong fill: each wallet's cluster, named by its smallest address. */
export function clustersOf(links: readonly (readonly [string, string])[]): ReadonlyMap<string, string> {
  const parent = new Map<string, string>();
  const find = (a: string): string => {
    let root = a;
    while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!;
    parent.set(a, root);
    return root;
  };
  for (const [a, b] of links) {
    const [ra, rb] = [find(a), find(b)];
    if (ra === rb) continue;
    if (ra < rb) parent.set(rb, ra);
    else parent.set(ra, rb);
  }
  const out = new Map<string, string>();
  for (const a of parent.keys()) out.set(a, find(a));
  return out;
}

/** The links a day's flags make: the two sides of each self, ring and ping-pong. */
export const linksOf = (flags: readonly FarmFlag[]): readonly (readonly [string, string])[] => flags.filter((f) => f.counterparty && f.reason !== "thin").map((f) => [f.wallet, f.counterparty!] as const);
