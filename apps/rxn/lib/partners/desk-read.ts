/**
 * The partner's desk on the server (`desk.ts`): the daily summaries of the builder file, the programme's log resolved by
 * its own graph (`graph.ts`) into the traders bound to this partner, the link's live counts and the steps of the last 30
 * days from the count of places. Each read that fails costs only its own part: a day not read is «updating», steps not
 * read are not shown.
 *
 * - **First trades.** Every wallet's first trade since RXN's launch is kept by the store as an index (`DeskIndex`) over
 *   the settled days; a read adds only the days after it, so the twelve months of a trader end on time however long ago
 *   they began, and a day that failed to read stops the index there instead of moving anyone's first trade later.
 * - **The weekly statements** of every week the figures may span, and of the week of the first trade of each trader none
 *   of those credited: the weeks they cover are the statements' own figures, and the traders they checked, their first
 *   trades and the joins they took back steer the estimate after them (`desk.ts`). A statement that
 *   fails to read fails the desk («updating»): a week it covers is never estimated instead.
 * - **The graph** is told a first trade at the moment a statement counted it, else the latest it may have been, so a join
 *   and a trade on the same day keep the trader on the desk; the share is counted from the earliest (`desk.ts`), so such
 *   a trader waits for the weekly statement rather than being credited a fill that came before the join.
 * - **Shared reads.** The log, the index, the days and the statements are read once a minute per server, whoever signs
 *   in (the wire keeps one store a process, `desk-wire.ts`): a partner's view reads only their own counts and steps.
 * - **The second rules** (`second`): the partner's step is read from the same statements (`desk.ts` `stepOf`) — the
 *   window reaches back past the start of any recount — and the estimate is counted at the lower of it and the latest
 *   statement's share.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import type { RefTallyStore } from '../ref-tally.ts';
import { DAY_MS, dayMs, dayOf, daysBetween, LAUNCH_DAY, type FileDay, type StatsStore } from '../stats/stats.ts';
import { weekLabelOf, type Statement } from './books.ts';
import { DESK_PERIODS, deskOf, firstTradesOf, foldIndex, gapFromOf, SETTLED_LOOKBACK, statedOf, statesOf, STEP_DAYS, stepOf, stepsOf, weekOf, type Desk, type DeskIndex, type FirstTrade } from './desk.ts';
import { resolve, type Binding, type Partner } from './graph.ts';
import { PARTNER2, REVOKED_CODES, shareBpsOf } from './rules.ts';
import type { PartnerStore } from './store.ts';

/** Days the figures need: the longest period and the look back for the latest settled day. */
export const WINDOW_DAYS = DESK_PERIODS.d30 + SETTLED_LOOKBACK;
/** Summaries read in one request. */
const FILES_A_CALL = 62;
/** How long the shared reads serve every partner who signs in. */
export const SHARED_MS = 60_000;
/** At most this many statements of first weeks read beyond the figures' window, the latest first. */
export const FIRST_WEEKS_MAX = 26;

export type DeskReaders = Readonly<{
  store: PartnerStore;
  /** The daily summaries (`lib/stats/stores.ts`); null — none here, and every figure is «updating». */
  stats: StatsStore | null;
  /** The count of places (`lib/ref-tally.ts`); null — it is off here, and the steps are not shown. */
  tally: RefTallyStore | null;
  /** The programme counts by its second rules here (`rules.ts` `partners2On`). */
  second?: boolean;
}>;

async function filesOf(stats: StatsStore | null, days: readonly string[]): Promise<(FileDay | null)[]> {
  if (!stats) return days.map(() => null);
  const out: (FileDay | null)[] = [];
  for (let i = 0; i < days.length; i += FILES_A_CALL) {
    const part = days.slice(i, i + FILES_A_CALL);
    // A batch that fails is days not read: «updating», and a hole the first trades are not moved past.
    const read = await stats.files(part).catch(() => part.map(() => null));
    out.push(...part.map((_, k) => read[k] ?? null));
  }
  return out;
}

/**
 * What every partner's desk reads alike: the days, the first trades, the first day not read, the bindings of the whole
 * programme and the weekly statements of the weeks it needs.
 */
export type Shared = Readonly<{
  days: readonly string[];
  files: readonly (FileDay | null)[];
  firsts: ReadonlyMap<string, FirstTrade>;
  gapFrom: string | null;
  bindings: readonly Binding[];
  statements: readonly Statement[];
}>;

/** The labels of the statement weeks the figures span at `now`, oldest first: every Monday of the window, and this one. */
export function weeksToRead(now: number): string[] {
  const out: string[] = [];
  for (let monday = weekOf(now - (WINDOW_DAYS + 7) * DAY_MS); monday <= now; monday += 7 * DAY_MS) {
    const label = weekLabelOf(dayOf(monday));
    if (label) out.push(label);
  }
  return out;
}

/** The statements kept of `labels`: none for a week not made yet; a read that fails fails them all. */
async function statementsOf(store: PartnerStore, labels: readonly string[]): Promise<Statement[]> {
  const read = await Promise.all(labels.map((label) => store.statement(label)));
  return read.filter((s): s is Statement => s !== null);
}

/** Each trader's first trade as the statements counted it, the earliest. */
function exactOf(statements: readonly Statement[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of statements) for (const r of s.referrals ?? []) if (r.firstAt !== null) out.set(r.referee, Math.min(out.get(r.referee) ?? r.firstAt, r.firstAt));
  return out;
}

/** The days to read at `now`: from the day after the index, or from the launch, and at least the figures' window. */
export function daysToRead(index: DeskIndex | null, now: number): string[] {
  const yesterday = dayOf(now - DAY_MS);
  if (dayMs(yesterday) < dayMs(LAUNCH_DAY)) return [];
  const window = dayOf(Math.max(dayMs(LAUNCH_DAY), dayMs(yesterday) - (WINDOW_DAYS - 1) * DAY_MS));
  const after = index ? dayOf(Math.min(dayMs(index.through) + DAY_MS, dayMs(window))) : LAUNCH_DAY;
  return daysBetween(dayMs(after) < dayMs(LAUNCH_DAY) ? LAUNCH_DAY : after, yesterday);
}

export async function readShared(readers: DeskReaders, now: number): Promise<Shared> {
  const index = await readers.store.deskIndex().catch(() => null);
  const days = daysToRead(index, now);
  const window = weeksToRead(now);
  const [files, log, near] = await Promise.all([filesOf(readers.stats, days), readers.store.log(), statementsOf(readers.store, window)]);
  const folded = foldIndex(index, days, files, now);
  // The index is only a short cut: one not kept is made again on the next read.
  if (folded && folded !== index) await readers.store.keepDeskIndex(folded).catch(() => {});
  const firsts = firstTradesOf(days, files, now, index);
  const found = gapFromOf(days, statesOf(days, files, now));
  const kept = folded?.gapFrom ?? index?.gapFrom ?? null;
  const gapFrom = kept === null ? found : found === null || kept < found ? kept : found;
  // A trader no statement of the window credited: the statement of the week of their first trade checked them — a
  // trader who comes back after weeks away counts again from it, and their first trade is the one it counted.
  let exact = exactOf(near);
  const credited = new Set(near.flatMap((s) => (s.referrals ?? []).filter((r) => r.fills > 0).map((r) => r.referee)));
  const older = new Set<string>();
  for (const j of log.joins) {
    const wallet = j.referee.toLowerCase();
    const first = firsts.get(wallet);
    if (!first || credited.has(wallet) || first.to < j.at) continue;
    const label = weekLabelOf(dayOf(weekOf(dayMs(first.day))));
    if (label && !window.includes(label)) older.add(label);
  }
  const far = older.size ? await statementsOf(readers.store, [...older].sort().reverse().slice(0, FIRST_WEEKS_MAX)) : [];
  const statements = [...far, ...near];
  if (far.length) exact = exactOf(statements);
  const graph = resolve({
    partners: log.partners,
    joins: log.joins,
    firstTradeAt: (wallet) => exact.get(wallet) ?? firsts.get(wallet)?.to ?? null,
    // Whether two wallets are one person's is the weekly statement's check: it reads their fills and ledgers.
    linked: () => false,
    revoked: REVOKED_CODES,
  });
  return { days, files, firsts, gapFrom, bindings: graph.bindings, statements };
}

type Held = { at: number; shared: Promise<Shared> };
const HELD = new WeakMap<PartnerStore, Held>();

/** The shared reads, once a `SHARED_MS` per store; a read that failed is not kept. */
export function sharedOf(readers: DeskReaders, now: number): Promise<Shared> {
  const held = HELD.get(readers.store);
  if (held && now - held.at >= 0 && now - held.at < SHARED_MS) return held.shared;
  const shared = readShared(readers, now);
  HELD.set(readers.store, { at: now, shared });
  shared.catch(() => {
    if (HELD.get(readers.store)?.shared === shared) HELD.delete(readers.store);
  });
  return shared;
}

/** The desk of `partner` at `now`. */
export async function readDesk(readers: DeskReaders, partner: Partner, now: number): Promise<Desk> {
  const stepDays = daysBetween(dayOf(now - (STEP_DAYS - 1) * DAY_MS), dayOf(now));
  const [shared, counts, tallied] = await Promise.all([
    sharedOf(readers, now),
    readers.store.counts(partner.code),
    readers.tally ? readers.tally.read(stepDays).catch(() => null) : Promise.resolve(null),
  ]);
  const address = partner.address.toLowerCase();
  const step = readers.second ? stepOf(shared.statements, address, now) : null;
  return deskOf({
    shareBps: step ? step.shareBps : shareBpsOf(address),
    ...(step ? { step, months: PARTNER2.months } : {}),
    referees: shared.bindings.filter((b) => b.referrer === address).map((b) => ({ wallet: b.referee, at: b.at, told: b.told === true })),
    days: shared.days,
    files: shared.files,
    firsts: shared.firsts,
    gapFrom: shared.gapFrom,
    stated: statedOf(shared.statements, address),
    now,
    steps: tallied ? stepsOf(tallied.rows, partner.code) : null,
    clicks: counts.clicks,
    joins: counts.joins,
  });
}
