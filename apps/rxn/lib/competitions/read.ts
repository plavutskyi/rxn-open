/**
 * A competition's table as the page draws it: the people who joined, each one's reading from Hyperliquid (kept
 * in the store), their volume on RXN from the builder's daily files the overview's cron keeps
 * (`lib/stats/stats.ts`, `rxn:stats:file:<day>`), ranked by the engine (`engine/competition.ts`). Every figure is
 * the engine's; this module reads, pays and keeps.
 *
 * **Each wallet counts from the later of the start and the moment it joined** (`countsFrom`): its fills and funding from
 * then, its account's PnL from its first sample at or after then, its volume on RXN from its first whole day
 * (`volumeFromDay`). A joiner on the last day brings no month of results with it.
 *
 * **Hyperliquid's weight is one budget for the whole site's tables**: `WEIGHT_PER_MINUTE` of the 1,200 an address of the
 * internet has, spent call by call through the store (`budgeted`, `store.spend`) by the page refreshes of every
 * competition and the Community Cup's reading; the join checks spend their own, smaller `JOIN_WEIGHT_PER_MINUTE`, so a
 * crowd of joins never stops them. The tables yield to the site's other pools (the REST, the trader score, a forecast's
 * chance): a call is paid only within what the address has left this minute (`lib/competitions/address.ts`). A call reserves its most (`userFillsByTime` 20 + 1 per 20 rows of a 2,000-row
 * page; `userFunding` the same of a 500-row page; `portfolio` 20) and gives back what it did not use; with no budget left a
 * reading stops where it is and goes on at the next turn. A wallet's fills and funding are read on from where the last
 * reading stopped (`Progress`, the engine's `Tally`), at most `PAGES_PER_WALLET` pages a turn: a busy account costs its
 * new rows, never its whole period again, and one account cannot take a turn's budget alone.
 *
 * **When**: one page a minute per competition takes the turn (`TURN_MS`) and looks at `BATCH` wallets — the never-read
 * first, then the ones still behind, then the oldest; a reading stands `FRESH_MS`. An hour after the end
 * (`FINAL_AFTER_MS`) a reading that has every figure the rule needs is final and never read again; one that cannot be read
 * whole is tried until `GIVE_UP_MS` after the end, and stands as it is after that.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import {
  accountComplete,
  accountOf,
  closedOf,
  countsFrom,
  foldFills,
  foldFunding,
  isLiveAccount,
  parsePortfolio,
  rankStandings,
  rxnVolumeOf,
  standingOf,
  stillIdle,
  tallyFrom,
  tallyOn,
  volumeFromDay,
  type Account,
  type BuilderDay,
  type Ranked,
} from '../../engine/competition.ts';
import { cupFiguresOf, cupFoldFrom, foldCup, newFills, type CupFigures } from '../../engine/cup.ts';
import { parseDexFills } from '../../engine/dexes.ts';
import { parseUserFunding } from '../../engine/funding.ts';
import type { InfoFetch } from '../../engine/info.ts';
import type { StatsStore } from '../stats/stats.ts';
import { daysOf, DAY_MS, periodOf, phaseOf, type Competition, type Phase } from './model.ts';
import type { BudgetPool, CompetitionStore, Member, Progress, Reading } from './store.ts';

export const BATCH = 8;
export const TURN_MS = 60_000;
export const FRESH_MS = 15 * 60_000;
/** A read that did not answer waits this long before the wallet is tried again. */
export const FAIL_WAIT_MS = 5 * 60_000;
export const FINAL_AFTER_MS = 3_600_000;
export const GIVE_UP_MS = 2 * DAY_MS;
/**
 * The tables' ceiling — half of the 1,200 a minute Hyperliquid gives an address — and never past what the address has left
 * after the site's other pools and the join checks (`budgeted`, `room`); the join checks have their own, smaller one.
 */
export const WEIGHT_PER_MINUTE = 600;
/** The join checks' own budget (10 checks a minute): a crowd of joins never stops the tables; the tables yield to the rest. */
export const JOIN_WEIGHT_PER_MINUTE = 200;
export const PAGES_PER_WALLET = 3;
/** Wallets read at once, at most. */
const AT_ONCE = 4;

export const FILL_PAGE = 2_000;
export const FUNDING_PAGE = 500;
/** What a list's answer weighs: 20, and 1 for each 20 rows it brings (Hyperliquid's rate limits, info endpoint). */
export const weightOf = (rows: number): number => 20 + Math.ceil(rows / 20);
export const RESERVE = { fills: weightOf(FILL_PAGE), funding: weightOf(FUNDING_PAGE), portfolio: 20 } as const;

/** A call that found no budget left this minute. */
export const SPENT = Symbol('spent');
/** A call to Hyperliquid paid from the budget: `rows` — its answer weighs by its rows (a list), or not (`portfolio`). */
export type Paid = (body: unknown, reserve: number, rows: boolean) => Promise<unknown>;

/**
 * Hyperliquid's `/info`, each call paid from the minute's budget first; what it did not use goes back. `room` — the
 * address's weight left for this pool now (`lib/competitions/address.ts` `addressRoom`): the tables and the Community Cup's
 * reading yield to the site's other pools, so all of them together stay inside the 1,200 an address has.
 */
export function budgeted(info: InfoFetch, store: CompetitionStore, now: () => number = Date.now, limit = WEIGHT_PER_MINUTE, pool: BudgetPool = 'read', room?: (now: number) => Promise<number>): Paid {
  return async (body, reserve, rows) => {
    const at = now();
    const cap = room ? Math.min(limit, await room(at)) : limit;
    const minute = await store.spend(reserve, cap, at, pool);
    if (!minute) return SPENT;
    let answer: unknown;
    try {
      answer = await info(body);
    } catch (error) {
      await store.refund(minute, reserve - 20);
      throw error;
    }
    const used = rows ? weightOf(Array.isArray(answer) ? answer.length : 0) : 20;
    await store.refund(minute, reserve - used);
    return answer;
  };
}

/**
 * One turn on one wallet: how far its lists are read now, and its account when this turn read it whole (else null) — with
 * the Community Cup's figures of the same reading when it was asked for them (`cup`).
 */
export type Step = Readonly<{ progress: Progress; account: Account | null; spent: boolean; cup?: CupFigures }>;
/**
 * `from` — the wallet's first counted millisecond; `until` — read up to (the end, or now); `end` — the period's end.
 * `cup` — a team of the Community Cup: the same fills are folded into the cup's own reading too (`engine/cup.ts`), from
 * its figures last kept (null — none yet). A reading begun without the cup starts again from `from` with it. A reading
 * that holds the cup's fold goes on folding it even when asked without the cup — what the cup kept is never dropped.
 */
export type ReadAccount = (address: string, from: number, until: number, end: number, kept: Progress | null, cup?: Readonly<{ kept: CupFigures | null }>) => Promise<Step>;
/** Whether a wallet has an account on Hyperliquid worth a row (`isLiveAccount`); `spent` — no budget to ask now. Throws when it does not answer. */
export type ReadLive = (address: string) => Promise<'live' | 'empty' | 'spent'>;

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const lastTime = (body: readonly unknown[]): number | null => {
  const times = body.map((r) => Number(record(r)?.time)).filter(Number.isFinite);
  return times.length ? Math.max(...times) : null;
};

/** Hyperliquid's own reading of one wallet, one turn (see the head of this file). Throws when it does not answer. */
export function hyperliquidAccount(pay: Paid): ReadAccount {
  return async (user, from, until, end, kept, cup) => {
    const address = user.toLowerCase();
    const goOn = kept && kept.from === from && (!cup || kept.cup);
    // The cup's fold goes on wherever it was begun: asked without the cup, a reading that holds it still folds it.
    const fold = goOn ? kept.cup : cup ? cupFoldFrom() : undefined;
    let p: Progress = goOn ? { from, fills: tallyOn(kept.fills), funding: tallyOn(kept.funding), ...(fold ? { cup: fold } : {}) } : { from, fills: tallyFrom(from), funding: tallyFrom(from), ...(fold ? { cup: fold } : {}) };
    let pages = 0;
    while (!p.fills.caughtUp && !p.fills.cut) {
      if (pages >= PAGES_PER_WALLET) return { progress: p, account: null, spent: false };
      const body = await pay({ type: 'userFillsByTime', user: address, startTime: p.fills.cursor, endTime: until, aggregateByTime: false }, RESERVE.fills, true);
      if (body === SPENT) return { progress: p, account: null, spent: true };
      const parsed = parseDexFills(body);
      if (!parsed || !Array.isArray(body)) throw new Error('fills');
      // The cup folds exactly the fills the tally is about to count, before it moves its cursor.
      const folded = p.cup ? { cup: foldCup(p.cup, newFills(p.fills, parsed, end)) } : {};
      p = { ...p, ...folded, fills: foldFills(p.fills, parsed, lastTime(body), end, body.length >= FILL_PAGE) };
      pages += 1;
    }
    while (!p.funding.caughtUp && !p.funding.cut) {
      if (pages >= PAGES_PER_WALLET) return { progress: p, account: null, spent: false };
      const body = await pay({ type: 'userFunding', user: address, startTime: p.funding.cursor, endTime: until }, RESERVE.funding, true);
      if (body === SPENT) return { progress: p, account: null, spent: true };
      const rows = parseUserFunding(body);
      if (!rows || !Array.isArray(body)) throw new Error('funding');
      p = { ...p, funding: foldFunding(p.funding, rows, lastTime(body), end, body.length >= FUNDING_PAGE) };
      pages += 1;
    }
    const answer = await pay({ type: 'portfolio', user: address }, RESERVE.portfolio, false);
    if (answer === SPENT) return { progress: p, account: null, spent: true };
    const windows = parsePortfolio(answer);
    const account = accountOf({ address, from, until, closedUsd: closedOf(p.fills, p.funding), windows, fills: p.fills.count, firstFill: p.fills.first ?? null });
    return { progress: p, account, spent: false, ...(cup && p.cup ? { cup: cupFiguresOf(p.cup, windows, from, until, cup.kept) } : {}) };
  };
}

/** A thin wallet looked at again before it makes way (`stillIdle`): `active` keeps it in. Throws when Hyperliquid does not answer. */
export type ReadIdle = (address: string) => Promise<'idle' | 'active' | 'spent'>;

/** Hyperliquid's fresh word on a thin wallet: one `portfolio` (20 of the join checks' budget). */
export function hyperliquidIdle(pay: Paid): ReadIdle {
  return async (user) => {
    const answer = await pay({ type: 'portfolio', user: user.toLowerCase() }, RESERVE.portfolio, false);
    if (answer === SPENT) return 'spent';
    if (!Array.isArray(answer)) throw new Error('portfolio');
    return stillIdle(parsePortfolio(answer)) ? 'idle' : 'active';
  };
}

/** Hyperliquid's word on whether a wallet is a live account: one `portfolio` (20 of the budget). */
export function hyperliquidLive(pay: Paid): ReadLive {
  return async (user) => {
    const answer = await pay({ type: 'portfolio', user: user.toLowerCase() }, RESERVE.portfolio, false);
    if (answer === SPENT) return 'spent';
    if (!Array.isArray(answer)) throw new Error('portfolio');
    return isLiveAccount(parsePortfolio(answer)) ? 'live' : 'empty';
  };
}

/** The builder's days read whole of a period, each with its wallets' volume on RXN; `through` — the last of them. Null — no source here. */
export type ReadVolumes = (days: readonly string[], addresses: readonly string[]) => Promise<Readonly<{ days: readonly BuilderDay[]; through: string | null }> | null>;

/** The builder's daily files as the overview's cron keeps them: the days read whole (`status: ok`), only the wallets asked for. */
export function builderVolumes(stats: StatsStore | null): ReadVolumes {
  return async (days, addresses) => {
    if (!stats) return null;
    if (!days.length) return { days: [], through: null };
    const files = await stats.files(days);
    const wanted = new Set(addresses.map((a) => a.toLowerCase()));
    const out: BuilderDay[] = [];
    files.forEach((f, i) => {
      if (f?.status !== 'ok') return;
      const traders: Record<string, number> = {};
      for (const [raw, tally] of Object.entries(f.traders)) if (wanted.has(raw.toLowerCase())) traders[raw.toLowerCase()] = tally[0];
      out.push({ day: days[i], traders });
    });
    return { days: out, through: out.at(-1)?.day ?? null };
  };
}

/** The table as the page draws it: every row with its full address — the page shows each shortened (`view.ts`). */
export type Table = Readonly<{
  competition: Competition;
  phase: Phase;
  rows: readonly Ranked[];
  members: number;
  /** The last day whose builder file counts in the volume, or null — none yet. */
  volumeThrough: string | null;
  /** The newest reading of the table, or null — none yet. */
  readAt: number | null;
}>;

/**
 * `cup` — the competition is a team of the Community Cup: its readings fold the cup's figures too (and a wallet whose
 * reading holds the cup's is read with it, whoever reads it). `writes` false — the table as kept: no wallet read and
 * nothing written (a team of the cup, whose wallets only the cup's run reads).
 */
export type TableDeps = Readonly<{ store: CompetitionStore; account: ReadAccount; volumes: ReadVolumes; now: number; cup?: boolean; writes?: boolean }>;

const behind = (p: Progress | undefined) => Boolean(p && ((!p.fills.caughtUp && !p.fills.cut) || (!p.funding.caughtUp && !p.funding.cut)));

/**
 * Which wallets a refresh reads now, at most `BATCH`: none before the start, none once it gave up after the end, never a
 * final reading. The never-read first, then those still behind, then the oldest; an hour after the end, every reading made
 * before then is due for its final one. One that did not answer waits `FAIL_WAIT_MS`.
 */
export function dueOf(c: Competition, members: readonly Member[], readings: Readonly<Record<string, Reading>>, now: number): string[] {
  const { start, end } = periodOf(c);
  if (now < start || now >= end + GIVE_UP_MS) return [];
  const settle = end + FINAL_AFTER_MS;
  const last = (r: Reading | undefined) => Math.max(r?.readAt ?? 0, r?.failedAt ?? 0);
  const rank = (r: Reading | undefined) => (!r?.account ? 0 : behind(r.progress) ? 1 : 2);
  return members
    .map((m) => m.address)
    .filter((a) => {
      const r = readings[a];
      if (r?.final) return false;
      if (r?.failedAt && now - r.failedAt < FAIL_WAIT_MS) return false;
      if (!r?.account || behind(r.progress)) return true;
      if (now >= settle && r.readAt < settle) return true;
      return now - last(r) >= FRESH_MS;
    })
    .sort((a, b) => rank(readings[a]) - rank(readings[b]) || last(readings[a]) - last(readings[b]) || (a < b ? -1 : 1))
    .slice(0, BATCH);
}

/**
 * Reads the due wallets a few at a time and keeps what came: a wallet read whole gets its account, one still behind keeps
 * its last account with its progress, one that did not answer keeps its last reading. Stops once the budget is spent.
 * A wallet whose reading holds the Community Cup's figures is read with the cup whoever reads it — never dropping them —
 * and is final only with them: a plain reading never ends a cup's wallet without its figures.
 */
export async function refresh(deps: TableDeps, c: Competition, due: readonly string[], readings: Readonly<Record<string, Reading>>, members: readonly Member[]): Promise<Record<string, Reading>> {
  const { start, end } = periodOf(c);
  const until = Math.min(end, deps.now);
  const joined = new Map(members.map((m) => [m.address, m.at]));
  const out: Record<string, Reading> = {};
  let spent = false;
  for (let i = 0; i < due.length && !spent; i += AT_ONCE) {
    await Promise.all(
      due.slice(i, i + AT_ONCE).map(async (address) => {
        const kept = readings[address];
        const from = countsFrom(start, joined.get(address) ?? start);
        // A team of the cup, or a wallet whose reading already holds the cup's: read with the cup.
        const withCup = !!deps.cup || !!kept?.cup || !!kept?.progress?.cup;
        try {
          const step = await deps.account(address, from, until, end, kept?.progress ?? null, withCup ? { kept: kept?.cup ?? null } : undefined);
          if (step.spent) spent = true;
          // The cup's figures go with the reading they came from; a turn that did not finish keeps the last ones.
          const cup = step.cup ? { cup: step.cup } : kept?.cup ? { cup: kept.cup } : {};
          out[address] = step.account
            ? { readAt: deps.now, account: step.account, progress: step.progress, ...cup, ...(deps.now >= end + FINAL_AFTER_MS && accountComplete(step.account, c.rules) && (!withCup || step.cup) ? { final: true } : {}) }
            : { readAt: kept?.readAt ?? 0, account: kept?.account ?? null, progress: step.progress, ...cup };
        } catch {
          out[address] = { readAt: kept?.readAt ?? 0, account: kept?.account ?? null, ...(kept?.progress ? { progress: kept.progress } : {}), ...(kept?.cup ? { cup: kept.cup } : {}), failedAt: deps.now };
        }
      }),
    );
  }
  if (Object.keys(out).length) await deps.store.putReadings(c.code, out);
  return out;
}

/**
 * The table now: the people, their readings (refreshed when it is this page's turn — `wait` bounds how long the page
 * waits for it; the rest lands for the next one), each one's volume on RXN over its counted days, ranked.
 */
export async function tableOf(deps: TableDeps, c: Competition, wait: (work: Promise<unknown>) => Promise<unknown> = (w) => w): Promise<Table> {
  const [members, readings] = await Promise.all([deps.store.members(c.code), deps.store.readings(c.code)]);
  let current: Record<string, Reading> = { ...readings };
  // `writes` false: the table as kept — nothing read, nothing written.
  const due = deps.writes === false ? [] : dueOf(c, members, readings, deps.now);
  if (due.length && (await deps.store.turn(`refresh:${c.code}`, TURN_MS))) {
    const work = refresh(deps, c, due, readings, members).then((fresh) => {
      current = { ...current, ...fresh };
    });
    await wait(work);
  }
  const phase = phaseOf(c, deps.now);
  const { start } = periodOf(c);
  const days = phase === 'soon' ? [] : daysOf(c).filter((d) => Date.parse(`${d}T00:00:00Z`) < deps.now);
  const builder = await deps.volumes(days, members.map((m) => m.address)).catch(() => null);
  const rows = rankStandings(
    members.map((m) => {
      const account = current[m.address]?.account ?? null;
      return { address: m.address, standing: account && standingOf(account, builder ? rxnVolumeOf(builder.days, m.address, volumeFromDay(start, m.at)) : null) };
    }),
    c.rules,
  );
  const times = members.map((m) => (current[m.address]?.account ? current[m.address]!.readAt : 0)).filter((t) => t > 0);
  return { competition: c, phase, rows, members: members.length, volumeThrough: builder?.through ?? null, readAt: times.length ? Math.max(...times) : null };
}
