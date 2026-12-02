/**
 * A withdrawal from the person's own Polymarket wallet to their own address on Polygon, as one loop with
 * nothing of a page in it: AGG's withdrawal is started, each request it parks is held to the withdrawal before the
 * wallet is asked (`planOf` with `withdrawRaw`, `agg-guard.ts` `guardWithdrawBatch`: that wallet's own batch, paying
 * out only to the person's own address, no more than they asked), signed, handed back — until AGG says it ended. The
 * page gives it the ways to AGG and to the wallet (`WithdrawIo`); the tests give it made-up ones.
 *
 * What it never does: sign a request for anything else (the whole withdrawal stops there, and what was held back is
 * written down); sign batches that together pay out more than the person asked (each is held to it alone, and so are
 * all of them summed); say «nothing moved» once a signature was handed to AGG — then it reads AGG's state to the end.
 * What it signed, it says: the tokens the person's address receives (`tokens`), as the batches pay them.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { heldOf, type Held } from './agg-held.ts';
import { answerTimeoutMs, planOf, readRequests, type GuardLimits, type SignPlan, type SignRequest } from './agg-custody.ts';
import type { Moved } from './agg-guard.ts';

export type WithdrawAnswer = Readonly<{ signature: string } | { txHash: string }>;

/** A withdrawal as AGG states it: its id, its status, what waits to be signed, what arrived, and why it failed. */
export type Withdrawal = Readonly<{ id: string; status: string; terminal: boolean; pending: readonly SignRequest[]; completedRaw: string | null; error: string | null }>;

/** The statuses AGG ends a withdrawal with. */
const TERMINAL = new Set(['completed', 'partial', 'failed']);
const ID = /^[A-Za-z0-9_:-]{1,128}$/;

/** AGG's withdrawal, read whole, or nothing. */
export function readWithdrawal(raw: unknown): Withdrawal | null {
  const w = raw as { withdrawalId?: unknown; id?: unknown; status?: unknown; pendingSignatures?: unknown; pending?: unknown; completedAmountRaw?: unknown; completedRaw?: unknown; errorMessage?: unknown; error?: unknown } | null;
  const id = typeof w?.withdrawalId === 'string' ? w.withdrawalId : typeof w?.id === 'string' ? w.id : null;
  if (!w || !id || !ID.test(id) || typeof w.status !== 'string' || !/^[a-z_]{1,32}$/.test(w.status)) return null;
  const completed = w.completedAmountRaw ?? w.completedRaw;
  const error = w.errorMessage ?? w.error;
  return {
    id,
    status: w.status,
    terminal: TERMINAL.has(w.status),
    pending: readRequests(w.pendingSignatures ?? w.pending),
    completedRaw: typeof completed === 'string' && /^\d{1,20}$/.test(completed) ? completed : null,
    error: typeof error === 'string' ? error.slice(0, 300) : null,
  };
}

export type WithdrawIo = Readonly<{
  /** The withdrawal started: AGG's first word on it, or why it did not start. */
  start(): Promise<Readonly<{ ok: true; withdrawal: Withdrawal } | { ok: false; message: string | null }>>;
  /** Signatures handed back: taken (with AGG's word on the withdrawal, where it gave one), refused, or lost (no answer). */
  hand(id: string, entries: readonly (Readonly<{ stepId: string }> & WithdrawAnswer)[]): Promise<Readonly<{ kind: 'ok'; withdrawal: Withdrawal | null } | { kind: 'refused'; message: string | null } | { kind: 'lost' }>>;
  /** How the withdrawal stands now; null when AGG did not answer. */
  status(id: string): Promise<Withdrawal | null>;
  /** One request answered by the wallet, as its plan says. Throws as the wallet does. */
  sign(req: SignRequest, plan: SignPlan): Promise<WithdrawAnswer>;
  wait(ms: number): Promise<void>;
  now(): number;
  /** False once the page is gone: the loop stops asking. */
  alive(): boolean;
  /** The step in sight, with what it moves: «→ 0x12ab…cd34 · $4.97». */
  step?(detail: string | null): void;
  /** A step the guard held back, in public words (`agg-held.ts`): for the record. */
  held?(record: Held): void;
}>;

/** The tokens a withdrawal's signed batches pay the person, as the guard read them. */
export type ArrivingToken = Moved['tokens'][number];

export type WithdrawEnd = Readonly<
  | { kind: 'completed' | 'partial' | 'failed'; completedRaw: string | null; error: string | null; tokens: readonly ArrivingToken[] }
  /* Stopped before anything was handed to AGG: the person said no, or the wallet could not sign, or the guard held a step (`refusal`). */
  | { kind: 'declined' }
  | { kind: 'cannot'; refusal?: string }
  | { kind: 'notStarted'; message: string | null }
  /* Something was handed and AGG has not said how it ended: never «nothing moved». */
  | { kind: 'unknown'; id: string; tokens: readonly ArrivingToken[] }
>;

/** AGG's least withdrawal from the person's own Polymarket wallet: one whole token, in dollars. */
export const WITHDRAW_LEAST_USD = 1;

/** How long the loop reads the withdrawal here; past it, the page says it is on its way. */
export const WITHDRAW_WINDOW_MS = 6 * 60_000;

const declinedBy = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 4001 || code === 'ACTION_REJECTED';
};

function within<T>(work: Promise<T>, ms: number | undefined): Promise<T> {
  if (ms === undefined) return work;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })), ms);
    work.then(
      (v) => (clearTimeout(timer), resolve(v)),
      (e) => (clearTimeout(timer), reject(e)),
    );
  });
}

/**
 * One withdrawal, from the person's press to its end. `limits` carry `withdrawRaw` and Polymarket's book: every request
 * is planned as the Polymarket wallet's own (`venue` polymarket), whatever AGG names it, and held to them.
 */
export async function runWithdrawal(io: WithdrawIo, ctx: Readonly<{ wallet: string; limits: GuardLimits }>): Promise<WithdrawEnd> {
  if (typeof ctx.limits.withdrawRaw !== 'string' || !/^\d{1,20}$/.test(ctx.limits.withdrawRaw)) return { kind: 'cannot', refusal: 'amount' };
  const started = await io.start();
  if (!started.ok) return { kind: 'notStarted', message: started.message };
  let w = started.withdrawal;
  const answered = new Set<string>();
  let unsent: (Readonly<{ stepId: string }> & WithdrawAnswer)[] = [];
  let handed = false;
  let stopped = false;
  /* What the batches signed in this withdrawal pay the person together, and as what. */
  const most = BigInt(ctx.limits.withdrawRaw);
  let moved = 0n;
  const tokens = new Set<ArrivingToken>();
  const deadline = io.now() + WITHDRAW_WINDOW_MS;
  while (io.alive() && io.now() < deadline) {
    if (w.terminal) return { kind: w.status as 'completed' | 'partial' | 'failed', completedRaw: w.completedRaw, error: w.error, tokens: [...tokens] };
    const batch: (Readonly<{ stepId: string }> & WithdrawAnswer)[] = [];
    for (const req of stopped ? [] : w.pending.filter((r) => !answered.has(r.stepId))) {
      let plan = planOf({ ...req, venue: 'polymarket' }, { wallet: ctx.wallet, agent: null, now: io.now(), limits: ctx.limits });
      answered.add(req.stepId);
      if (plan.kind === 'skip') continue;
      /* Each batch is within the sum; all of them together are too. */
      const pays: Moved | null = plan.kind === 'typed' ? (plan.moved ?? null) : null;
      if (plan.kind === 'typed' && (!pays || moved + BigInt(pays.raw) > most)) plan = { kind: 'refuse', why: 'amount' };
      try {
        if (plan.kind === 'refuse') throw Object.assign(new Error(plan.why), { code: 'REFUSED', why: plan.why });
        io.step?.('detail' in plan ? (plan.detail ?? null) : null);
        batch.push({ stepId: req.stepId, ...(await within(io.sign(req, plan), answerTimeoutMs(req))) });
        if (pays) {
          moved += BigInt(pays.raw);
          for (const t of pays.tokens) tokens.add(t);
        }
      } catch (error) {
        const why = (error as { code?: unknown; why?: string } | null)?.code === 'REFUSED' ? ((error as { why?: string }).why ?? 'unknown') : null;
        if (why) io.held?.(heldOf(req, why));
        /* Nothing handed yet: nothing moved — said by what stopped it. Else no more is signed, and AGG's state is read to its end. */
        if (!handed) return why ? { kind: 'cannot', refusal: why } : declinedBy(error) ? { kind: 'declined' } : { kind: 'cannot' };
        stopped = true;
        batch.length = 0;
        break;
      }
    }
    unsent.push(...batch);
    if (unsent.length > 0) {
      handed = true;
      const back = await io.hand(w.id, unsent).catch(() => ({ kind: 'lost' as const }));
      if (back.kind === 'ok') {
        unsent = [];
        if (back.withdrawal) {
          w = back.withdrawal;
          continue;
        }
      } else if (back.kind === 'refused') {
        unsent = [];
        stopped = true;
      }
    }
    await io.wait(3_000);
    const next = await io.status(w.id).catch(() => null);
    if (next) w = next;
  }
  return { kind: 'unknown', id: w.id, tokens: [...tokens] };
}
