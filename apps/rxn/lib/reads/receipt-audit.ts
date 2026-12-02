/**
 * The daily check of RXN's own receipts: once a day a cron (`app/api/cron/receipts`) takes the receipts set
 * aside since the last run — answers this deployment gave, each with a record that never changes (a closed candle, a
 * funding payment, a fill: `kind: 'fixed'`) — and checks each the way anyone can (`verify.ts`): the signature, then the
 * record read again from Hyperliquid. The day's tally — how many were checked, how many came out the same, how many
 * differed, how many checks failed and how many receipts did not hold (a signature, a key, their own reads) — is one
 * line in the log and one row of the history rxn.gg/status shows (`/api/receipts/history`).
 *
 * - **What diverged, by name**: the log line lists each receipt that did not come out the same or gone — its id
 *   (`receiptIdOf`), its verdict and its `check` — and each that could not be checked, with why. Only the log: the
 *   public history says how many, never which (a fill's check names the account it was read for).
 * - **One row a day**: a second run on the same UTC day adds its counts to that day's row, never a second row.
 *
 * - **The sample**: at most one receipt a minute per instance is set aside (`offerOf`), only those with a fixed record;
 *   at most `AUDIT.sample` wait — the newest. With no traffic the run itself makes a few answers for the next day's run
 *   (`seed`), so a day is never checked on nothing.
 * - **Its own weight**: at most `AUDIT.perRun` receipts a run, one read each, on the checks' own reader and budget.
 * - **Where it is kept**: the project's Redis, under the REST's prefix; with none, an instance's memory — and then the
 *   history says only what that instance saw.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { receiptIdOf, type Receipt } from './receipt.ts';
import { AUDIT } from './receipts.ts';
import { verifyReceipt, type Verdict, type VerifyDeps } from './verify.ts';

/** One Redis command over Upstash's REST, as the project's stores send them (`lib/redis/quiet.ts`). */
export type RedisCall = (command: readonly (string | number)[]) => Promise<unknown>;

export { AUDIT };

/** What rxn.gg/status shows of the history: the last week. */
export const historyOf = { days: 7 } as const;

/**
 * `/api/receipts/history`'s answer: the days and the key, kept by a cache five minutes — or, its store not answering,
 * 503 said now and never kept, so a cache does not show the failure after the store is back.
 */
export function historyAnswer(days: readonly AuditDay[] | null, key: string): Readonly<{ status: number; body: unknown; cacheControl: string }> {
  return days === null ? { status: 503, body: { days: [], error: 'The history’s store does not answer now.' }, cacheControl: 'no-store' } : { status: 200, body: { days, key }, cacheControl: 'public, max-age=300' };
}

/** One run of the daily check. */
export type AuditDay = Readonly<{
  /** The UTC day of the run. */
  day: string;
  /** The day's last run. */
  at: string;
  /** Runs that day (a second run adds to the row). */
  runs: number;
  /** Receipts taken from the sample: `checked` + `mismatch` + `badSignature` + `failed`. */
  taken: number;
  /** Receipts whose record was read again: `same` + `differs` + `gone`. */
  checked: number;
  same: number;
  /** A record that never changes, read differently now: the server's error. */
  differs: number;
  /** Hyperliquid no longer answers the record: nothing to compare. */
  gone: number;
  /** A true signature over a receipt that does not agree with its own reads or times: the server's error. */
  mismatch: number;
  /** A signature that did not hold, a key not published, a key revoked, or none. */
  badSignature: number;
  /** Not checked: Hyperliquid did not answer, or the checks' budget was spent. */
  failed: number;
  /** The key the receipts were checked against. */
  key: string | null;
}>;

/** A day's row as kept: counts a row of an earlier version lacks are 0. */
export function dayOf(row: Partial<AuditDay> & Readonly<{ day: string }>): AuditDay {
  const n = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
  const counts = { checked: n(row.checked), same: n(row.same), differs: n(row.differs), gone: n(row.gone), mismatch: n(row.mismatch), badSignature: n(row.badSignature), failed: n(row.failed) };
  return { day: row.day, at: typeof row.at === 'string' ? row.at : `${row.day}T00:00:00.000Z`, runs: Math.max(1, n(row.runs)), taken: n(row.taken) || counts.checked + counts.mismatch + counts.badSignature + counts.failed, ...counts, key: typeof row.key === 'string' ? row.key : null };
}

/** Two runs of one day as one row: their counts added, the later run's time and key. */
export function mergeDays(earlier: AuditDay, later: AuditDay): AuditDay {
  const sum = (k: 'runs' | 'taken' | 'checked' | 'same' | 'differs' | 'gone' | 'mismatch' | 'badSignature' | 'failed') => earlier[k] + later[k];
  return { day: later.day, at: later.at, runs: sum('runs'), taken: sum('taken'), checked: sum('checked'), same: sum('same'), differs: sum('differs'), gone: sum('gone'), mismatch: sum('mismatch'), badSignature: sum('badSignature'), failed: sum('failed'), key: later.key };
}

export type AuditStore = Readonly<{
  /** A receipt set aside for the next run. */
  push: (receipt: Receipt) => Promise<void>;
  /** The oldest `max` set aside, taken out. */
  take: (max: number) => Promise<Receipt[]>;
  /** A run's row: added to the day's row when that day has one, else a new row. Returns the day's row as kept. */
  record: (day: AuditDay) => Promise<AuditDay>;
  /** The newest `max` days, newest first. */
  days: (max: number) => Promise<AuditDay[]>;
}>;

export function memoryAuditStore(): AuditStore {
  const sample: Receipt[] = [];
  const days: AuditDay[] = [];
  return {
    async push(receipt) {
      sample.push(receipt);
      if (sample.length > AUDIT.sample) sample.splice(0, sample.length - AUDIT.sample);
    },
    async take(max) {
      return sample.splice(0, max);
    },
    async record(day) {
      const kept = days[0]?.day === day.day ? mergeDays(days[0], day) : day;
      if (kept !== day) days[0] = kept;
      else days.unshift(kept);
      days.splice(AUDIT.days);
      return kept;
    },
    async days(max) {
      return days.slice(0, max);
    },
  };
}

const parsed = <T>(rows: unknown): T[] =>
  (Array.isArray(rows) ? rows : []).flatMap((row) => {
    try {
      return typeof row === 'string' ? [JSON.parse(row) as T] : [];
    } catch {
      return [];
    }
  });

/** The project's Redis: two lists under the prefix — the sample (newest at the head) and the days (newest first). */
export function redisAuditStore(call: RedisCall, prefix: string): AuditStore {
  const sample = `${prefix}receipts:sample`;
  const history = `${prefix}receipts:days`;
  return {
    async push(receipt) {
      await call(['LPUSH', sample, JSON.stringify(receipt)]);
      await call(['LTRIM', sample, 0, AUDIT.sample - 1]);
    },
    async take(max) {
      /* The oldest are at the tail. */
      return parsed<Receipt>(await call(['RPOP', sample, max]));
    },
    async record(day) {
      /* The newest row is the head: the same day's is replaced by the two added, another day's stays and this one goes before it. */
      const [head] = parsed<AuditDay>([await call(['LINDEX', history, 0])]);
      if (head?.day === day.day) {
        const kept = mergeDays(dayOf(head), day);
        await call(['LSET', history, 0, JSON.stringify(kept)]);
        return kept;
      }
      await call(['LPUSH', history, JSON.stringify(day)]);
      await call(['LTRIM', history, 0, AUDIT.days - 1]);
      return day;
    },
    async days(max) {
      return parsed<AuditDay>(await call(['LRANGE', history, 0, max - 1])).map(dayOf);
    },
  };
}

/** Sets a receipt aside for the daily check: one with a fixed record, at most one a minute on this instance; a store that fails loses it, never the answer. */
export function offerOf(store: AuditStore, now: () => number): (receipt: Receipt) => void {
  let last = -Infinity;
  return (receipt) => {
    if (receipt.check?.kind !== 'fixed' || now() - last < AUDIT.offerEveryMs) return;
    last = now();
    store.push(receipt).catch(() => undefined);
  };
}

export type AuditDeps = Readonly<{
  store: AuditStore;
  verify: VerifyDeps;
  now: () => number;
  /** Answers made now for the next run: receipts with a fixed record, whatever the traffic. */
  seed?: () => Promise<readonly Receipt[]>;
  log?: (line: string) => void;
}>;

/** A receipt as the log names it: the id its whole form is kept under — or null, unsigned — and its check. */
const named = (receipt: Receipt) => ({ id: typeof receipt?.signature === 'string' ? receiptIdOf(receipt) : null, check: receipt?.check ?? null });

/** Why a check failed, in a few words — never a stack. */
const whyOf = (error: unknown) => (error instanceof Error ? error.message.slice(0, 160) : 'failed');

/**
 * One run: the sample checked, the run's tally added to the day's row and said in one line with every receipt that
 * diverged or could not be checked, and the next run's own receipts set aside. Returns the run's own tally.
 */
export async function auditRun(deps: AuditDeps): Promise<AuditDay> {
  const taken = await deps.store.take(AUDIT.perRun);
  const tally: Record<'same' | 'differs' | 'gone' | 'mismatch' | 'badSignature' | 'failed', number> = { same: 0, differs: 0, gone: 0, mismatch: 0, badSignature: 0, failed: 0 };
  const diverged: Record<string, unknown>[] = [];
  const unchecked: Record<string, unknown>[] = [];
  for (const receipt of taken) {
    try {
      const data = (await verifyReceipt(deps.verify, { receipt })).data as { verdict: Verdict; mismatches?: readonly string[] };
      const verdict = data.verdict;
      if (verdict === 'same' || verdict === 'gone') tally[verdict] += 1;
      else if (verdict === 'differs' || verdict === 'mismatch') {
        tally[verdict] += 1;
        diverged.push({ ...named(receipt), verdict, ...(data.mismatches ? { mismatches: data.mismatches } : {}) });
      } else if (verdict === 'bad-signature' || verdict === 'unknown-key' || verdict === 'revoked-key' || verdict === 'unsigned') {
        tally.badSignature += 1;
        diverged.push({ ...named(receipt), verdict });
      } else {
        tally.failed += 1;
        unchecked.push({ ...named(receipt), why: `verdict ${verdict}` });
      }
    } catch (error) {
      tally.failed += 1;
      unchecked.push({ ...named(receipt), why: whyOf(error) });
    }
  }
  const at = new Date(deps.now());
  const day: AuditDay = { day: at.toISOString().slice(0, 10), at: at.toISOString(), runs: 1, taken: taken.length, checked: tally.same + tally.differs + tally.gone, ...tally, key: deps.verify.keys.active?.kid ?? null };
  /* The history's store failing loses the row, never the log line: the run's tally is said either way. */
  let notKept: string | null = null;
  const kept = await deps.store.record(day).catch((error: unknown) => {
    notKept = whyOf(error);
    return null;
  });
  (deps.log ?? console.log)(JSON.stringify({ route: 'cron/receipts', ...day, ...(kept ? { dayTotal: kept } : { recorded: false, why: notKept }), diverged, unchecked }));
  if (deps.seed) {
    const seeded = await deps.seed().catch(() => []);
    for (const receipt of seeded) if (receipt.check?.kind === 'fixed') await deps.store.push(receipt).catch(() => undefined);
  }
  return day;
}
