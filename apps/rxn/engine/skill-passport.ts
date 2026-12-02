/**
 * An agent's skill passport: what each skill and each version of it really did, recounted from public fills
 * only — fills of the accounts that signed a run of the agent, within their runs, whose orders paid a builder fee and
 * carry the agent's tag (`cloid`, `skill.ts`). Per skill and version: the trades, the markets, the share that lost, the
 * worst trade, the deepest fall, the average time in a position, the fees paid, whether a trade went outside the skill's
 * limits (yes or no, with the fill), and the skill's age. No rating, no stars, no score: numbers anyone recounts. Too
 * few trades — the passport says «not enough fills», never a figure.
 *
 * - **Only the signed runs**: an account counts only the trades the agent opened on it within one of its signed runs
 *   (`from`, `until`, as the account signed them); its fills are read from its first run to the window's end, so a
 *   trade opened in a run and closed after it is closed. An account that never signed a run is not read.
 * - **A new version starts from nothing**: its row counts only the trades its own mark opened; the old version's row
 *   stays as it was.
 * - **Nothing the venue still shows can be hidden**: rows are made from the marks in the fills, not from the files
 *   someone shows. A version whose file is not shown keeps its row — its numbers, «file not shown» — and a version whose
 *   `previous` is not shown says so: the chain is broken there, in the open.
 * - **Part of history is said**: Hyperliquid answers only an account's last 10,000 fills (`visibleFills`). An account
 *   read near that many fills whose oldest fill read is later than its window's start is «seen from» that fill; more
 *   accounts than a passport reads (`maxAccounts`) are named as not read; an account read only in part is named. Any of
 *   these — the passport says «Part of history» and `history.whole` is false.
 * - **Open trades count**: a trade still open at the window's end is valued at the market's price at the close of the
 *   window's last whole hour (Hyperliquid's hourly candle), and is in the share that lost, the worst trade and the
 *   deepest fall at that value. A market with no price read leaves its open trades unvalued, and the row says so.
 * - **Anyone recounts it**: the passport carries every request it made to Hyperliquid's public info, in order, with the
 *   SHA-256 of each answer, and its own hash over all of it (`passportHashOf`). `verifyPassport` makes the requests
 *   itself — from the passport's window and runs, never the requests it names — recounts, and compares; the package's
 *   `verify-passport` does it from a file or an address.
 * - **Only the agent's own**: a fill without the agent's tag counts only as a close of what the agent's orders opened; a
 *   trade opened without a builder fee is not counted (and said how many); a trade opened by a bracket or an order
 *   without a skill is the agent's, under no skill (`unmarked`). A fill shows the builder fee it paid, not to whom: the
 *   builder's address is not checked here, and each row says so.
 *
 * The past from fills; it promises nothing.
 *
 * Pure but for `readPassport` and `verifyPassport`, which take the way to Hyperliquid as a function. Relative imports
 * only: `node --test`, `apps/rxn` and `apps/rxn-mcp` import this module directly.
 */

import { canonicalJson } from './canonical-json.ts';
import { sha256Hex } from './sha256.ts';
import { markOfHash, parseSkill, skillAllows, skillHashOf, type Skill, AGENT_TAG, PLAIN, MAX_AGENT_N } from './skill.ts';
import { agentTrades, type FillRef, type Network, type Trade } from './skill-trades.ts';

export const PASSPORT_FORMAT = 'rxn-passport/1';

export const SKILL_PASSPORT = {
  /** Trades a row needs for its share that lost, worst trade, deepest fall and time in a position. */
  minTrades: 10,
  /** Hyperliquid's pages: 2 000 fills, 500 hours of funding; at most this many pages of each per account. */
  fillsPage: 2_000,
  fundingPage: 500,
  pages: 10,
  /** Accounts one passport reads; past them, the passport names the rest as not read. */
  maxAccounts: 12,
  /**
   * Hyperliquid answers only an account's last 10 000 fills. An account read with this many less one page of them (the
   * room for fills made after the window ends and before it is read) may have lost its oldest.
   */
  visibleFills: 10_000,
} as const;

/** Hyperliquid's public info on each network: where every request goes. */
export const INFO: Readonly<Record<Network, string>> = { mainnet: 'https://api.hyperliquid.xyz/info', testnet: 'https://api.hyperliquid-testnet.xyz/info' };

export const NOT_ENOUGH = 'not enough fills';
export type NotEnough = typeof NOT_ENOUGH;

/** The honest limits, as every passport says them. */
export const PASSPORT_SAYS = 'The past, recounted from public fills on Hyperliquid; it promises nothing. Fills without the agent’s tag are not in it, except as closes of what its own orders opened.';

const HOUR = 3_600_000;
const DAY = 86_400_000;

export type FillsBody = Readonly<{ type: 'userFillsByTime'; user: string; startTime: number; endTime: number; aggregateByTime: false }>;
export type FundingBody = Readonly<{ type: 'userFunding'; user: string; startTime: number; endTime: number }>;
/** A market's hourly candles: the passport's price for open trades, the memory's volatility. */
export type CandleBody = Readonly<{ type: 'candleSnapshot'; req: Readonly<{ coin: string; interval: '1h'; startTime: number; endTime: number }> }>;
export type PassportBody = FillsBody | FundingBody | CandleBody;
export type PassportRequest = Readonly<{ url: string; body: PassportBody; answerSha256: string }>;

export type Breach = Readonly<{ rule: 'market' | 'liquidation'; coin: string; at: string; fill: FillRef }>;

export type WorstTrade = Readonly<{
  coin: string;
  side: 'long' | 'short';
  openedAt: string;
  /** Null — still open: valued at `px`. */
  closedAt: string | null;
  netUsd: number;
  exit: string;
  /** The price an open trade is valued at; null for a closed one. */
  px: number | null;
  fills: readonly FillRef[];
}>;

export type PassportRow = Readonly<{
  /** The skill as its file says, or null — the file of this mark is not shown. */
  skill: Readonly<{ name: string; version: number; hash: string; author: string; markets: readonly string[] | '*'; maxLeverage: number; previous: string | null; previousShown: boolean | null }> | null;
  mark: string;
  file: 'shown' | 'not shown';
  firstFill: string | null;
  lastFill: string | null;
  /** Whole days from its first fill to the passport's end; null — no fill yet. */
  ageDays: number | null;
  /** Closed trades, and those still open at the window's end. */
  trades: number;
  open: number;
  fills: number;
  markets: readonly Readonly<{ coin: string; trades: number }>[];
  feesUsd: number;
  builderFeesUsd: number;
  fundingUsd: number;
  /** What was closed, less every fee, with funding — open trades' closed parts, fees and funding included. */
  netUsd: number;
  /** The open trades' PnL still open, at the price of the window's last whole hour; null — a market's price not read. */
  openPnlUsd: number | null;
  /** Of the trades closed and those open valued at the price: the share that lost, the worst, the deepest fall, the time held. */
  losingShare: number | NotEnough;
  worstTrade: WorstTrade | NotEnough;
  drawdownUsd: number | NotEnough;
  avgHoldMinutes: number | NotEnough;
  /** Went outside its limits: yes or no, and each time with its fill. */
  outsideLimits: 'yes' | 'no';
  breaches: readonly Breach[];
  /** What fills cannot show of its limits — said, not guessed. */
  notChecked: readonly string[];
}>;

export type PassportRun = Readonly<{ account: string; from: number; until: number }>;

export type Passport = Readonly<{
  format: typeof PASSPORT_FORMAT;
  agent: Readonly<{ id: string; n: number; tag: string }>;
  network: Network;
  /** From the first run's start to the window's end. */
  window: Readonly<{ from: string; to: string }>;
  /** Every signed run the passport was counted for, read or not: an account counts only within its runs. */
  runs: readonly Readonly<{ account: string; from: string; until: string }>[];
  /** The accounts read; those that ran it but are not read (past `maxAccounts`); those read only in part (past `pages`). */
  accounts: readonly string[];
  notRead: readonly string[];
  cut: readonly string[];
  /** Whether the passport saw all of it; if not, from when it sees each account whose oldest fills Hyperliquid no longer answers. */
  history: Readonly<{ whole: boolean; seenFrom: readonly Readonly<{ account: string; from: string; fills: number }>[] }>;
  /** The price open trades are valued at: each market's close of the window's last whole hour. */
  prices: Readonly<{ at: string; px: Readonly<Record<string, number>> }>;
  minTrades: number;
  /** The skill files shown, as they are: what the rows' names come from. */
  files: readonly Skill[];
  rows: readonly PassportRow[];
  /** The agent's trades under no skill: opened by a bracket, or by an order without a mark. */
  unmarked: Readonly<{ trades: number; open: number; fills: number }>;
  /** Trades of the agent's tag whose opening order paid no builder fee: not counted anywhere. */
  notCounted: Readonly<{ withoutBuilderFee: number }>;
  says: string;
  requests: readonly PassportRequest[];
  hash: string;
}>;

export type PassportInput = Readonly<{
  agent: Readonly<{ id: string; n: number }>;
  network: Network;
  /** The window's end, ms (exclusive): a minute or so before it is read, so the venue has every fill before it. */
  to: number;
  /** The agent's signed runs: each account counts only the trades opened within its own. */
  runs: readonly PassportRun[];
  skills: readonly Skill[];
}>;

/** A request with Hyperliquid's answer as it came. */
type Answered = Readonly<{ url?: string; body: PassportBody; answer: unknown }>;

const iso = (ms: number) => new Date(ms).toISOString();
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
const ADDRESS = /^0x[0-9a-f]{40}$/;

/** The SHA-256 of an answer: its canonical JSON's. */
export const answerHashOf = (answer: unknown): string => sha256Hex(canonicalJson(answer ?? null));

/** The passport's hash: SHA-256 of its canonical JSON, the hash itself left out. */
export function passportHashOf(passport: Omit<Passport, 'hash'> | Passport): string {
  const { hash: _hash, ...rest } = passport as Passport;
  return sha256Hex(canonicalJson(rest));
}

type Runs = Readonly<{
  /** Each run, lower case, in order, each once: what the passport names. */
  all: readonly PassportRun[];
  /** The accounts read — by their first run, the earliest first, then by address — and those past `maxAccounts`. */
  read: readonly string[];
  notRead: readonly string[];
  /** Per account read: its runs, and its first run's start (where its reads begin). */
  of: ReadonlyMap<string, Readonly<{ runs: readonly PassportRun[]; from: number }>>;
  from: number;
}>;

/** The runs as the passport counts them: an address, a start before the window's end, an end after its start. */
function runsOf(input: Pick<PassportInput, 'runs' | 'to'>): Runs {
  const seen = new Set<string>();
  const all: PassportRun[] = [];
  for (const r of input.runs) {
    const account = String(r.account).toLowerCase();
    if (!ADDRESS.test(account) || !Number.isFinite(r.from) || !Number.isFinite(r.until) || !(r.until > r.from) || !(r.from < input.to)) continue;
    const key = `${account}|${r.from}|${r.until}`;
    if (seen.has(key)) continue;
    seen.add(key);
    all.push({ account, from: r.from, until: r.until });
  }
  all.sort((a, b) => (a.account < b.account ? -1 : a.account > b.account ? 1 : a.from - b.from || a.until - b.until));
  const first = new Map<string, number>();
  for (const r of all) first.set(r.account, Math.min(first.get(r.account) ?? Infinity, r.from));
  const accounts = [...first].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([a]) => a);
  const read = accounts.slice(0, SKILL_PASSPORT.maxAccounts);
  const of = new Map(read.map((a) => [a, { runs: all.filter((r) => r.account === a), from: first.get(a)! }]));
  return { all, read, notRead: accounts.slice(SKILL_PASSPORT.maxAccounts).sort(), of, from: all.length > 0 ? Math.min(...first.values()) : input.to };
}

function checkInput(input: PassportInput): void {
  if (!Number.isInteger(input.agent.n) || input.agent.n < 1 || input.agent.n > MAX_AGENT_N) throw new Error('An agent number is a whole number from 1.');
  if (!Number.isFinite(input.to) || input.to <= 0) throw new Error('A passport’s window ends at a moment.');
  const marks = new Map<string, string>();
  for (const skill of input.skills) {
    const parsed = parseSkill(skill);
    if ('problem' in parsed) throw new Error(`A skill file is not one: ${parsed.problem}.`);
    const hash = skillHashOf(parsed.skill);
    const mark = markOfHash(hash);
    const had = marks.get(mark);
    if (had !== undefined && had !== hash) throw new Error(`Two skill files share the mark ${mark}: one of them must change a word.`);
    marks.set(mark, hash);
  }
}

/** The answers of the reads, per account read: its fills and its funding, every page together. Anyone else's are not taken. */
function answersByAccount(requests: readonly Answered[], read: ReadonlySet<string>) {
  const fills = new Map<string, Record<string, unknown>[]>();
  const funding = new Map<string, Record<string, unknown>[]>();
  for (const { body, answer } of requests) {
    if (body.type === 'candleSnapshot') continue;
    const user = String(body.user).toLowerCase();
    if (!read.has(user)) continue;
    const list = (Array.isArray(answer) ? answer : []) as Record<string, unknown>[];
    const into = body.type === 'userFillsByTime' ? fills : funding;
    into.set(user, [...(into.get(user) ?? []), ...list]);
  }
  return { fills, funding };
}

/**
 * How much of an account's history a read saw (`readAccount`'s fills from `from`): its fills, each once, and — when it
 * read near Hyperliquid's last 10 000 and its oldest fill read is later than `from` — the moment it is seen from.
 */
export function historyOf(fills: readonly unknown[], from: number): Readonly<{ fills: number; oldest: number | null; seenFrom: number | null }> {
  const keys = new Set<string>();
  let oldest: number | null = null;
  for (const raw of fills) {
    if (!raw || typeof raw !== 'object') continue;
    const f = raw as { tid?: unknown; time?: unknown };
    keys.add(f.tid !== undefined && f.tid !== null ? `t${String(f.tid)}` : canonicalJson(raw));
    const time = Number(f.time);
    if (Number.isFinite(time)) oldest = oldest === null ? time : Math.min(oldest, time);
  }
  const near = keys.size >= SKILL_PASSPORT.visibleFills - SKILL_PASSPORT.fillsPage;
  return { fills: keys.size, oldest, seenFrom: near && oldest !== null && oldest > from ? oldest : null };
}

/** «Part of history» in words: what a read did not see, or null — it saw all of it. */
export function partOfHistory(p: Readonly<{ notRead?: readonly string[]; total?: number; seenFrom?: readonly Readonly<{ account: string; from: string }>[]; cut?: readonly string[] }>): string | null {
  const parts = [
    ...((p.notRead?.length ?? 0) > 0 ? [`not all accounts read (${p.notRead!.length} of ${p.total ?? p.notRead!.length} not)`] : []),
    ...(p.seenFrom ?? []).map((s) => `Hyperliquid answers only an account’s last ${SKILL_PASSPORT.visibleFills.toLocaleString('en-US')} fills: ${s.account} is seen from ${s.from}`),
    ...(p.cut ?? []).map((a) => `${a} read only in part`),
  ];
  return parts.length > 0 ? `Part of history: ${parts.join('; ')}.` : null;
}

/** The moment the passport prices open trades at: the close of the window's last whole hour. */
const priceHourOf = (to: number) => Math.floor(to / HOUR) * HOUR;

/** The request for a market's price at the close of the window's last whole hour: its hourly candle. */
const priceBodyOf = (coin: string, to: number): CandleBody => ({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: priceHourOf(to) - HOUR, endTime: priceHourOf(to) - 1 } });

/** The prices from the candles' answers: a market's close of the hour that ends at `at`. */
function pricesOf(requests: readonly Answered[], to: number): Record<string, number> {
  const at = priceHourOf(to);
  const px: Record<string, number> = {};
  for (const { body, answer } of requests) {
    if (body.type !== 'candleSnapshot' || !Array.isArray(answer)) continue;
    const candle = answer.find((c) => Number((c as { t?: unknown })?.t) === at - HOUR) as { c?: unknown } | undefined;
    const close = Number(candle?.c);
    if (close > 0 && Number.isFinite(close)) px[body.req.coin] = close;
  }
  return px;
}

/** An open trade's net at a price: what it closed and paid so far, and what it still holds at that price. */
const openNetAt = (t: Trade, px: number) => round6(t.netUsd + (px - t.entryPx) * t.openSize * (t.side === 'long' ? 1 : -1));

/** The agent's trades the passport counts: within a run of their account, opened by its orders. */
function countOf(input: PassportInput, requests: readonly Answered[]) {
  const runs = runsOf(input);
  const { fills, funding } = answersByAccount(requests, new Set(runs.read));
  const { trades } = agentTrades({ n: input.agent.n, network: input.network, fills, funding });
  const inRun = (t: Trade) => (runs.of.get(t.user)?.runs ?? []).some((r) => t.openedAt >= r.from && t.openedAt < Math.min(r.until, input.to));
  const counted = trades.filter(inRun);
  return { runs, fills, counted, withBuilder: counted.filter((t) => t.builder) };
}

function rowOf(mark: string, skill: Skill | null, shown: ReadonlySet<string>, trades: readonly Trade[], to: number, px: Readonly<Record<string, number>>): PassportRow {
  const closed = trades.filter((t) => t.closedAt !== null);
  const open = trades.filter((t) => t.closedAt === null);
  const unpriced = open.filter((t) => px[t.coin] === undefined);
  // What a trade came to: closed — its net; open — its net at the price; in the order they came to it.
  const results = [
    ...closed.map((t) => ({ t, net: t.netUsd, at: t.closedAt!, px: null as number | null })).sort((a, b) => a.at - b.at || a.t.openedAt - b.t.openedAt),
    ...open.filter((t) => px[t.coin] !== undefined).map((t) => ({ t, net: openNetAt(t, px[t.coin]!), at: to, px: px[t.coin]! })).sort((a, b) => a.t.openedAt - b.t.openedAt),
  ];
  const enough = results.length >= SKILL_PASSPORT.minTrades;
  const fills = new Map<string, FillRef>();
  for (const t of trades) for (const f of t.fills) fills.set(`${f.user}|${f.tid ?? `${f.coin}@${f.time}@${f.px}@${f.sz}`}`, f);
  const times = [...fills.values()].map((f) => f.time);
  const first = times.length > 0 ? Math.min(...times) : null;
  const last = times.length > 0 ? Math.max(...times) : null;
  const byCoin = new Map<string, number>();
  for (const t of trades) byCoin.set(t.coin, (byCoin.get(t.coin) ?? 0) + 1);
  let peak = 0;
  let net = 0;
  let drawdown = 0;
  for (const r of results) {
    net += r.net;
    peak = Math.max(peak, net);
    drawdown = Math.max(drawdown, peak - net);
  }
  const worst = results.reduce<(typeof results)[number] | null>((w, r) => (w === null || r.net < w.net ? r : w), null);
  const breaches: Breach[] = [];
  for (const t of trades) {
    if (skill && !skillAllows(skill, t.coin)) breaches.push({ rule: 'market', coin: t.coin, at: iso(t.openedAt), fill: t.fills[0]! });
    if (t.exit === 'liquidation' && t.closing) breaches.push({ rule: 'liquidation', coin: t.coin, at: iso(t.closedAt!), fill: t.closing });
  }
  const sum = (list: readonly Trade[], pick: (t: Trade) => number) => round6(list.reduce((a, t) => a + pick(t), 0));
  return {
    skill: skill
      ? { name: skill.name, version: skill.version, hash: skillHashOf(skill), author: skill.author, markets: skill.markets, maxLeverage: skill.limits.maxLeverage, previous: skill.previous, previousShown: skill.previous === null ? null : shown.has(skill.previous) }
      : null,
    mark,
    file: skill ? 'shown' : 'not shown',
    firstFill: first === null ? null : iso(first),
    lastFill: last === null ? null : iso(last),
    ageDays: first === null ? null : Math.max(0, Math.floor((to - first) / DAY)),
    trades: closed.length,
    open: open.length,
    fills: fills.size,
    markets: [...byCoin].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([coin, n]) => ({ coin, trades: n })),
    feesUsd: sum(trades, (t) => t.feesUsd),
    builderFeesUsd: sum(trades, (t) => t.builderFeesUsd),
    fundingUsd: sum(trades, (t) => t.fundingUsd),
    netUsd: sum(trades, (t) => t.netUsd),
    openPnlUsd: unpriced.length > 0 ? null : round6(open.reduce((a, t) => a + openNetAt(t, px[t.coin]!) - t.netUsd, 0)),
    losingShare: enough ? round6(results.filter((r) => r.net < 0).length / results.length) : NOT_ENOUGH,
    worstTrade:
      enough && worst
        ? { coin: worst.t.coin, side: worst.t.side, openedAt: iso(worst.t.openedAt), closedAt: worst.t.closedAt === null ? null : iso(worst.t.closedAt), netUsd: worst.net, exit: worst.t.exit, px: worst.px, fills: worst.t.fills }
        : NOT_ENOUGH,
    drawdownUsd: enough ? round6(drawdown) : NOT_ENOUGH,
    avgHoldMinutes: enough ? Math.round(results.reduce((a, r) => a + (r.at - r.t.openedAt), 0) / results.length / 60_000) : NOT_ENOUGH,
    outsideLimits: breaches.length > 0 ? 'yes' : 'no',
    breaches,
    notChecked: [
      'leverage: a fill does not show the account’s margin, so the skill’s ceiling is not checked here',
      'a stop resting before each fill: fills show only the stops that fired',
      'the builder’s address: a fill shows the builder fee it paid, not to whom',
      ...(skill ? [] : ['markets: the skill’s file is not shown']),
      ...(unpriced.length > 0 ? [`open trades on ${[...new Set(unpriced.map((t) => t.coin))].sort().join(', ')}: no price read, not valued`] : []),
    ],
  };
}

/**
 * The passport from the answers to its requests (`requests` in the order they were made, each with Hyperliquid's
 * answer as it came; `cut` — the accounts read only in part): pure — the same answers, the same passport and hash,
 * wherever it is counted. Only the accounts its runs name are counted, whatever else the answers hold.
 */
export function passportOf(input: PassportInput, requests: readonly Answered[], cut: readonly string[] = []): Passport {
  checkInput(input);
  const { runs, fills, counted, withBuilder } = countOf(input, requests);
  const px = pricesOf(requests, input.to);
  const files = [...input.skills].map((s) => (parseSkill(s) as { skill: Skill }).skill).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.version - b.version));
  const byMark = new Map(files.map((s) => [skillMarkOfFile(s), s]));
  const shown = new Set(files.map(skillHashOf));
  const marks = [...new Set(withBuilder.map((t) => t.mark).filter((m): m is string => m !== null))];
  const rows: PassportRow[] = [
    ...files.map((s) => rowOf(skillMarkOfFile(s), s, shown, withBuilder.filter((t) => t.mark === skillMarkOfFile(s)), input.to, px)),
    ...marks.filter((m) => !byMark.has(m)).sort().map((m) => rowOf(m, null, shown, withBuilder.filter((t) => t.mark === m), input.to, px)),
  ];
  const unmarked = withBuilder.filter((t) => t.mark === null);
  const unmarkedFills = new Set(unmarked.flatMap((t) => t.fills.map((f) => `${f.user}|${f.tid ?? f.time}`)));
  const read = new Set(runs.read);
  const cutRead = [...new Set(cut.map((c) => c.toLowerCase()))].filter((c) => read.has(c)).sort();
  const seenFrom = runs.read.flatMap((account) => {
    const h = historyOf(fills.get(account) ?? [], runs.of.get(account)!.from);
    return h.seenFrom === null ? [] : [{ account, from: iso(h.seenFrom), fills: h.fills }];
  });
  const part = partOfHistory({ notRead: runs.notRead, total: runs.read.length + runs.notRead.length, seenFrom, cut: cutRead });
  const body: Omit<Passport, 'hash'> = {
    format: PASSPORT_FORMAT,
    agent: { id: input.agent.id, n: input.agent.n, tag: `0x${AGENT_TAG}${PLAIN}${input.agent.n.toString(16).padStart(6, '0')}` },
    network: input.network,
    window: { from: iso(runs.from), to: iso(input.to) },
    runs: runs.all.map((r) => ({ account: r.account, from: iso(r.from), until: iso(r.until) })),
    accounts: runs.read,
    notRead: runs.notRead,
    cut: cutRead,
    history: { whole: part === null, seenFrom },
    prices: { at: iso(priceHourOf(input.to)), px: Object.fromEntries(Object.entries(px).sort((a, b) => (a[0] < b[0] ? -1 : 1))) },
    minTrades: SKILL_PASSPORT.minTrades,
    files,
    rows,
    unmarked: { trades: unmarked.filter((t) => t.closedAt !== null).length, open: unmarked.filter((t) => t.closedAt === null).length, fills: unmarkedFills.size },
    notCounted: { withoutBuilderFee: counted.length - withBuilder.length },
    says: part === null ? PASSPORT_SAYS : `${PASSPORT_SAYS} ${part}`,
    requests: requests.map((r) => ({ url: r.url ?? INFO[input.network], body: r.body, answerSha256: answerHashOf(r.answer) })),
  };
  return { ...body, hash: passportHashOf(body) };
}

const skillMarkOfFile = (s: Skill) => markOfHash(skillHashOf(s));

/** A way to Hyperliquid's public info: a request's body in, its answer out. */
export type Post = (body: PassportBody) => Promise<unknown>;

/**
 * One account's fills and funding in a window, page by page, as the passport and the agent's memory read them: from the
 * window's start, a full page going on from its last moment (a fill read twice is counted once, by its `tid`). Past
 * `pages` pages of either, the account is `cut`: not read whole.
 */
export async function readAccount(post: Post, network: Network, user: string, from: number, to: number): Promise<Readonly<{ requests: readonly Readonly<{ url: string; body: PassportBody; answer: unknown }>[]; cut: boolean }>> {
  const requests: { url: string; body: PassportBody; answer: unknown }[] = [];
  let cut = false;
  for (const type of ['userFillsByTime', 'userFunding'] as const) {
    let start = from;
    const page = type === 'userFillsByTime' ? SKILL_PASSPORT.fillsPage : SKILL_PASSPORT.fundingPage;
    for (let n = 0; ; n += 1) {
      if (n >= SKILL_PASSPORT.pages) {
        cut = true;
        break;
      }
      const body: PassportBody = type === 'userFillsByTime' ? { type, user, startTime: start, endTime: to - 1, aggregateByTime: false } : { type, user, startTime: start, endTime: to - 1 };
      const answer = await post(body);
      if (!Array.isArray(answer)) throw new Error(`${type} for ${user}: Hyperliquid did not answer with a list.`);
      requests.push({ url: INFO[network], body, answer });
      if (answer.length < page) break;
      const last = Math.max(...answer.map((row) => Number((row as { time?: unknown })?.time)).filter(Number.isFinite));
      if (!(last > start)) {
        cut = true;
        break;
      }
      start = last;
    }
  }
  return { requests, cut };
}

/**
 * Reads what a passport needs — each account read, from its first run to the window's end (`readAccount`), then the
 * price of each market an open trade is on — and counts it. The requests come from the window and the runs alone.
 */
export async function readPassport(input: PassportInput, post: Post): Promise<Passport> {
  checkInput(input);
  const runs = runsOf(input);
  const requests: Answered[] = [];
  const cut: string[] = [];
  for (const user of runs.read) {
    const one = await readAccount(post, input.network, user, runs.of.get(user)!.from, input.to);
    requests.push(...one.requests);
    if (one.cut) cut.push(user);
  }
  const coins = [...new Set(countOf(input, requests).withBuilder.filter((t) => t.closedAt === null).map((t) => t.coin))].sort();
  for (const coin of coins) {
    const body = priceBodyOf(coin, input.to);
    requests.push({ url: INFO[input.network], body, answer: await post(body) });
  }
  return passportOf(input, requests, cut);
}

/** What a recount found: the same passport, or where it parts from the one stated. */
export type Verdict = Readonly<{
  same: boolean;
  hash: Readonly<{ stated: string; ofStated: string; recounted: string }>;
  /** The requests the recount made: from the passport's window and runs, not from the requests it names. */
  requests: number;
  /** Places in the passport's `requests` (or past its end) where it names another request than its window and runs make. */
  requestsDiffer: readonly number[];
  /** Requests that are the same, whose answer now is not the one the passport names (by place). */
  answersDiffer: readonly number[];
  /** Top-level parts of the passport that differ after the recount. */
  differs: readonly string[];
}>;

/** The input a passport states: its agent, network, window's end, runs and files. */
export function inputOfPassport(passport: Passport): PassportInput {
  if (passport?.format !== PASSPORT_FORMAT) throw new Error(`Not a passport: format is «${PASSPORT_FORMAT}».`);
  if (!Array.isArray(passport.runs) || !Array.isArray(passport.requests) || !Array.isArray(passport.files)) throw new Error('Not a passport: it names no runs, requests or files.');
  const runs = passport.runs.map((r) => ({ account: String(r.account), from: Date.parse(r.from), until: Date.parse(r.until) }));
  return { agent: { id: passport.agent.id, n: passport.agent.n }, network: passport.network, to: Date.parse(passport.window.to), runs, skills: passport.files };
}

/**
 * A passport recounted: its requests made again from its own window and runs (never the requests it names), the
 * passport counted again from their answers, and compared — its hash as stated, the hash of what it states, the
 * recount's, every part of it, and request by request.
 */
export async function verifyPassport(passport: Passport, post: Post): Promise<Verdict> {
  const recount = await readPassport(inputOfPassport(passport), post);
  const requestsDiffer: number[] = [];
  const answersDiffer: number[] = [];
  const stated = passport.requests;
  for (let i = 0; i < Math.max(stated.length, recount.requests.length); i += 1) {
    const a = stated[i];
    const b = recount.requests[i];
    if (!a || !b || a.url !== b.url || canonicalJson(a.body) !== canonicalJson(b.body)) requestsDiffer.push(i);
    else if (a.answerSha256 !== b.answerSha256) answersDiffer.push(i);
  }
  const differs = (Object.keys(recount) as (keyof Passport)[]).filter((k) => k !== 'hash' && canonicalJson(recount[k]) !== canonicalJson(passport[k]));
  for (const k of Object.keys(passport)) if (!(k in recount) && !differs.includes(k as keyof Passport)) differs.push(k as keyof Passport);
  const ofStated = passportHashOf(passport);
  return {
    same: recount.hash === passport.hash && ofStated === passport.hash && differs.length === 0 && requestsDiffer.length === 0 && answersDiffer.length === 0,
    hash: { stated: passport.hash, ofStated, recounted: recount.hash },
    requests: recount.requests.length,
    requestsDiffer,
    answersDiffer,
    differs,
  };
}
