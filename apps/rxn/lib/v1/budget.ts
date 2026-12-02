/**
 * One budget of Hyperliquid's request weight for every instance of rxn.gg's server that answers the public REST
 *: each read takes its weight from it (`lib/reads/hl.ts`, `shared`), and past `V1_LIMITS.weightPerMinute` a
 * read is refused with when to ask again (`WeightSpentError` → 503) — so callers in a loop never spend what the person's
 * own rxn.gg and RXN's other servers read with. In the project's Redis the budget is the deployment's.
 *
 * While that Redis fails (the plan's commands spent, a timeout), the instance falls back to a budget of its
 * own — `V1_LIMITS.localWeightPerMinute` a minute, what an instance of a deployment with no Redis at all keeps to
 * (`server.ts`) — counted in its memory together with what it spent while Redis still answered: a miss is read within
 * that smaller ceiling and answered, not refused with 503. A Redis that fails is never a failed answer. Its share of
 * the whole, not a half of it: the window's last answer said how many instances spent in its minute (`Taken.peers`),
 * so each keeps to `weightPerMinute` over that many — three instances that count alone stay within the 600 together,
 * as two always did. One that never heard the window keeps to the half. However many instances it heard, though, its
 * share is never below `CLOSE_WEIGHT`, the reads one close of a position takes (`CLOSE_READS`): a person or an agent
 * leaving a position is never refused for a minute's weight while Redis is down, even when each share of the 600 would
 * be smaller. Past some 25 instances that can take a little more than the 600 together, for as short as the fuse keeps
 * Redis out (`lib/redis/quiet.ts`) — well inside the 1 200 Hyperliquid gives one address.
 *
 * **A part of it** (`partedWeight`, `withinPart`): what runs inside a part — the hosted MCP server's calls
 * (`lib/mcp/serve.ts`) — takes each read's weight from that part's own ceiling first, then from the budget everyone
 * shares. Only reads that go to Hyperliquid count: an answer kept on the server costs no part anything, and the lists
 * every caller needs — read once for all of them, whoever asks, and kept their few seconds (`fixed.ts`) — are nobody's
 * part (`outsideParts`): no number of callers reads them more often. A read the part refuses is not made
 * (`PartSpentError`, said with when to ask again); one the shared budget then refuses gives the part its weight back.
 * Whatever runs outside every part — the REST, the webhooks and their retries — reads with the rest of the budget,
 * which no part can spend.
 *
 * **Whatever the order** (`PART_OF_OWN`): while an instance counts alone, a part never reads it into the last third of
 * its own budget. The lists `/v1` reads first — one reading of every dex's, about 262 of the 300 — are nobody's part, so
 * a part's own ceiling alone would let a sweep of markets after them take the rest of the minute, and `/v1`'s own reads
 * would then be a 503 for it. The reader counts what this instance read this minute, inside parts and outside them
 * (`partedWeight`), and a part's read that would take that past two thirds of its own budget is not made.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { WeightSpentError, weightOf, type SharedWeight } from '../reads/hl.ts';
import { V1_LIMITS } from './limits.ts';
import { memoryWindow, type Window } from './window.ts';

const MINUTE = 60_000;
const KEY = 'hl-weight';

/** What one close of a position reads at the least: the account's positions, the markets' list (name, id, size step), the book to price it in. */
export const CLOSE_READS: readonly Readonly<Record<string, unknown>>[] = [{ type: 'clearinghouseState' }, { type: 'metaAndAssetCtxs' }, { type: 'l2Book' }];
/** Their weight together — the least an instance's own share may be while the shared budget cannot be read. */
export const CLOSE_WEIGHT: number = CLOSE_READS.reduce((sum, body) => sum + weightOf(body), 0);

/** An instance's own share of the whole while the shared budget cannot be read: the whole over the instances heard, never below a close's reads, never above its own ceiling. */
export function fallbackShare(limit: number, peers: number, ownLimit: number): number {
  return Math.min(ownLimit, Math.max(CLOSE_WEIGHT, Math.floor(limit / Math.max(1, peers))));
}

export type Fallback = Readonly<{
  /** This instance's own count (its memory). */
  window: Window;
  /** What this instance alone may spend a minute while the shared budget cannot be read. */
  limit: number;
}>;

/**
 * The budget every instance shares, what this instance alone may spend while it cannot be read (`own`), and whether its
 * last take found it unreadable (`alone`): this instance counting by itself.
 */
export type InstanceShared = SharedWeight & Readonly<{ own(): number; alone(): boolean }>;

export function sharedWeight(
  window: Window,
  now: () => number = Date.now,
  limit: number = V1_LIMITS.weightPerMinute,
  fallback: Fallback = { window: memoryWindow(), limit: V1_LIMITS.localWeightPerMinute },
  /** The budget's name in the window: Hyperliquid's whole one, or a budget of its own inside it (the receipts' checks). */
  key: string = KEY,
): InstanceShared {
  /* The instances the window last said spent in its minute, this one among them. */
  let peers = 1;
  let alone = false;
  return {
    own: () => fallbackShare(limit, peers, fallback.limit),
    alone: () => alone,
    async take(weight, after = false) {
      const at = now();
      let taken;
      try {
        taken = await window.take(key, weight, limit, MINUTE, at, after);
      } catch {
        /* The shared budget cannot be read: this instance's own, smaller one decides — its share of the whole, counted with what it spent before. */
        alone = true;
        const own = await fallback.window.take(key, weight, fallbackShare(limit, peers, fallback.limit), MINUTE, at, after);
        if (!own.ok) throw new WeightSpentError(Math.max(1_000, own.waitMs));
        return;
      }
      alone = false;
      if (taken.peers !== undefined) peers = Math.max(1, taken.peers);
      if (!taken.ok) throw new WeightSpentError(Math.max(1_000, taken.waitMs));
      /* Spent through the shared budget: this instance's own count knows it too, should Redis fail the next moment. */
      await fallback.window.take(key, weight, fallback.limit, MINUTE, at, true);
    },
  };
}

/**
 * A part of the budget: `take` counts a read's weight in the part's own ceiling (`after` — already spent: counted past
 * it) or refuses it (`PartSpentError`), and answers how to give the weight back.
 */
export type Part = Readonly<{
  /** `instance` — what this instance read this minute, inside parts and outside them (`partedWeight`). */
  take(weight: number, after: boolean, instance?: Spent): Promise<() => Promise<void>>;
  /**
   * A list every caller needs (`outsideParts`), read now because this part's caller asked: never refused — the lists are
   * read whatever — but, where the part says so, counted in it past its ceiling, so the part's own reads stop sooner and
   * what runs outside every part keeps its whole share. None — such lists are nobody's.
   */
  lent?(weight: number): Promise<void>;
}>;

/** A part's ceiling is spent: the read is not made. Its words say whose part, and when to ask again. */
export class PartSpentError extends WeightSpentError {
  constructor(retryInMs: number, words: string) {
    super(retryInMs);
    this.message = words;
  }
}

/**
 * How much of an instance's own budget a part may take while it counts alone: a third, so two thirds stay what runs
 * outside every part — the REST, its webhooks — whatever the part is asked. And the last third of it is never a part's:
 * whatever was read first, what runs outside every part always has it (`partRoom`).
 */
export const PART_OF_OWN = 3;

/** A part's ceiling while this instance counts alone: its ceiling for every instance, never above a third of its own budget. */
export function partCeiling(limit: number, own: number): number {
  return Math.min(limit, Math.floor(own / PART_OF_OWN));
}

/** While this instance counts alone, a part reads only while all it read this minute stays within this: its own budget less the last third. */
export function partRoom(own: number): number {
  return own - Math.floor(own / PART_OF_OWN);
}

/** What one instance read of Hyperliquid in the last minute, in parts and outside them: the weight, and when enough leaves it. */
export type Spent = Readonly<{
  used(): number;
  /** Milliseconds until `weight` more fits under `limit`. */
  waitMs(limit: number, weight: number): number;
}>;

/** An instance's count of its reads in a rolling minute (`partedWeight`). */
export function minuteSpent(now: () => number): Spent & Readonly<{ add(weight: number): void }> {
  const list: { at: number; weight: number }[] = [];
  const trim = () => {
    const from = now() - MINUTE;
    while (list.length > 0 && list[0]!.at <= from) list.shift();
  };
  return {
    add(weight) {
      /* Trimmed as it grows: a count nobody reads (a build without the wire) never keeps more than its minute. */
      trim();
      if (weight > 0) list.push({ at: now(), weight });
    },
    used() {
      trim();
      return list.reduce((sum, e) => sum + e.weight, 0);
    },
    waitMs(limit, weight) {
      trim();
      let left = list.reduce((sum, e) => sum + e.weight, 0);
      if (left + weight <= limit) return 0;
      for (const e of list) {
        left -= e.weight;
        if (left + weight <= limit) return Math.max(1, e.at + MINUTE - now());
      }
      return MINUTE;
    },
  };
}

/**
 * Where a part counts its weight: `shared` — the window every instance shares (the project's Redis; none on a deployment
 * without one), `local` — this instance's own memory, `own` — what this instance alone may spend a minute while the
 * shared window cannot be read (`InstanceShared.own`, or `V1_LIMITS.localWeightPerMinute` with no Redis at all), and
 * `alone` — whether this instance counts by itself now (`InstanceShared.alone`; always, with no Redis).
 */
export type PartBudget = Readonly<{ shared: Window | null; local: Window; own: () => number; alone: () => boolean }>;

/**
 * A part's ceiling that follows the budget in force: `limit` a minute for all its callers on every instance while the
 * shared window answers — counted in this instance's memory too, should it fail the next moment — and, while it cannot be
 * read or there is none, `partCeiling(limit, own)` in this instance's memory alone. So a part sized against the whole
 * shared budget never spends an instance's smaller one when that is all there is. Past it the read is not made:
 * `spent(limit, waitMs)` is thrown. The lists its callers make every caller read (`lent`) are counted in it too, past
 * the ceiling and never refused, while this instance counts alone: they are read whatever, and the part's own reads
 * then stop sooner — so what runs outside it keeps its whole share of the instance's small budget, the lists it will
 * need already read.
 */
export function ceilingPart(key: string, limit: number, budget: PartBudget, now: () => number, spent: (limit: number, waitMs: number) => Error): Part {
  return {
    /*
     * The lists its callers make every caller read, while this instance counts alone: in the part, past its ceiling. With
     * every instance counting together the lists are read once for all of them and kept for all: nobody's part.
     */
    async lent(weight) {
      if (budget.alone()) await budget.local.take(key, weight, partCeiling(limit, budget.own()), MINUTE, now(), true);
    },
    async take(weight, after, instance) {
      const at = now();
      if (budget.shared) {
        let taken = null;
        try {
          taken = await budget.shared.take(key, weight, limit, MINUTE, at, after);
        } catch {
          /* The shared window cannot be read: this instance's own count decides, below. */
        }
        if (taken) {
          if (!taken.ok) throw spent(limit, Math.max(1_000, taken.waitMs));
          const shared = budget.shared;
          const id = taken.id;
          const mine = await budget.local.take(key, weight, limit, MINUTE, at, true);
          return async () => {
            if (id) await shared.give(key, id).catch(() => undefined);
            if (mine.id) await budget.local.give(key, mine.id);
          };
        }
      }
      const own = budget.own();
      const ceiling = partCeiling(limit, own);
      /* The instance's last third is never the part's, whatever was read before it: `/v1`'s lists first, then a sweep of markets. */
      const room = partRoom(own);
      if (!after && instance && instance.used() + weight > room) throw spent(ceiling, Math.max(1_000, instance.waitMs(room, weight)));
      const mine = await budget.local.take(key, weight, ceiling, MINUTE, at, after);
      if (!mine.ok) throw spent(ceiling, Math.max(1_000, mine.waitMs));
      return async () => {
        if (mine.id) await budget.local.give(key, mine.id);
      };
    },
  };
}

const running = new AsyncLocalStorage<Part>();
/** The part whose caller a read outside every part is made for (`outsideParts`). */
const lending = new AsyncLocalStorage<Part>();

/** Runs `work` inside a part: every read it makes takes from the part's ceiling first. */
export function withinPart<T>(part: Part, work: () => Promise<T>): Promise<T> {
  return running.run(part, work);
}

/** Runs `work` outside every part: what it reads is nobody's own — a list every caller needs, read once for all (`fixed.ts`). */
export function outsideParts<T>(work: () => Promise<T>): Promise<T> {
  const part = running.getStore();
  return part?.lent ? lending.run(part, () => running.exit(work)) : running.exit(work);
}

/**
 * The reader's shared budget with the parts inside it: a read made inside a part takes from the part first, then from
 * `inner` — the budget every instance shares, or none (a deployment with no Redis: the reader's own budget is the
 * whole). Refused by `inner`, the part gets its weight back. Every read it lets through is counted in this instance's
 * minute (`Spent`), which a part is shown: so while it counts alone it leaves the instance's last third to the rest.
 */
export function partedWeight(inner: SharedWeight | null, now: () => number = Date.now): SharedWeight {
  const instance = minuteSpent(now);
  return {
    async take(weight, after = false) {
      const part = running.getStore();
      if (!part) {
        /* Outside every part: the shared budget first — it says whether this instance counts alone — then the part it was read for, if any. */
        await inner?.take(weight, after);
        instance.add(weight);
        await lending.getStore()?.lent?.(weight);
        return;
      }
      const back = await part.take(weight, after, instance);
      if (inner) {
        try {
          await inner.take(weight, after);
        } catch (error) {
          await back?.().catch(() => undefined);
          throw error;
        }
      }
      instance.add(weight);
    },
  };
}
