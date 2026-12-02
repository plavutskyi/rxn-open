/**
 * The fill from the person's own wallet, as one loop with nothing of a page in it: AGG's run is started, each
 * request it parks is read against the trade (`planOf`, `agg-guard.ts`), signed by the wallet or the `agg` key, handed
 * back — until AGG says the run ended. The page gives it the ways to AGG and to the wallet (`FillIo`) and says what it
 * returns; the tests give it made-up ones.
 *
 * What it never does:
 * - say «nothing went» once anything was handed to AGG — a hand-back whose answer was lost counts as handed — or once an
 *   order of the run reached a venue: then it reads AGG's state to the end and says that;
 * - hand back part of a batch the person declined in: the batch is dropped whole, as AGG's own client drops it;
 * - wait out a fee asked after the fill once every order filled: the trade is done, and it says so;
 * - let the `agg` key sign more than one Hyperliquid order a leg of the route;
 * - sign orders for two outcomes on one venue in one fill: the first order's token holds the venue's others to it;
 * - sign orders that together pay more than the person asked to spend, or than the deployment's most for one buy
 *   (`ordersCapUsd`): each order is held to that alone, and so are all of them summed;
 * - on a sale (`sellShares`), sign orders that together give more shares than the review sold.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { heldOf, type Held } from './agg-held.ts';
import { orderOf, ordersCapUsd, orderSharesOf, orderToken, orderUsdOf } from './agg-guard.ts';
import { answerTimeoutMs, isOrderStep, isPostFillFee, ordersFilled, planOf, readOrders, readRequests, roundOf, stepKind, stopOf, type FillOrder, type GuardLimits, type SignPlan, type SignRequest, type StepKind } from './agg-custody.ts';

export type FillAnswer = Readonly<{ signature: string } | { txHash: string }>;
export type FillState = Readonly<{ terminal: boolean; state: string; error: string | null; pollAfterMs: number | null; pendingSignatures: unknown; orders: unknown }>;

export type FillIo = Readonly<{
  /** The run started: AGG's first requests, or why it did not start. */
  start(): Promise<Readonly<{ ok: true; pending: unknown } | { ok: false; message: string | null }>>;
  /** Signatures handed back: taken, refused (an answer that says no), or lost (no answer). */
  hand(entries: readonly (Readonly<{ stepId: string }> & FillAnswer)[]): Promise<Readonly<{ kind: 'ok' } | { kind: 'refused'; message: string | null } | { kind: 'lost' }>>;
  /** How the run stands now; null when AGG did not answer. */
  status(): Promise<FillState | null>;
  /** One request answered by the wallet or the key, as its plan says. Throws as the wallet does. */
  sign(req: SignRequest, plan: SignPlan): Promise<FillAnswer>;
  wait(ms: number): Promise<void>;
  now(): number;
  /** False once the page is gone: the loop stops asking. */
  alive(): boolean;
  /** The step in sight, for the page to say: a request's kind (with what it moves), or the venue's turn. */
  step(kind: StepKind | 'venue', detail?: string | null): void;
  /** A step the guard held back, in public words (`agg-held.ts`): for the record, never for the run. */
  held?(record: Held): void;
  /** A fee's share signed to an address no one pinned (`agg-guard.ts` `share`): for the record, so it can be checked and pinned. */
  shared?(share: Readonly<{ to: string; raw: string; purpose: string | null }>): void;
}>;

export type FillEnd = Readonly<
  | { kind: 'filled' | 'partly' | 'notFilled'; error: string | null; fundsMoved: boolean }
  /*
   * A run stopped before anything reached AGG, by what stopped it: `declined` — the person said no in the wallet;
   * `cannot` — the wallet could not sign, or a step was held back here (`refusal`, the guard's reason); `addChain` — the
   * wallet lacks the network. `onChain` — a transaction the wallet already sent for this fill (an approval) stays on its
   * network: whatever stopped the run, the page must then say no trade was made and the approval stands, never «nothing
   * was sent».
   */
  | { kind: 'declined' | 'cannot' | 'addChain'; refusal?: string; onChain?: boolean }
  | { kind: 'notStarted'; message: string | null }
  | { kind: 'refused'; message: string | null }
  /** Something was handed over and AGG has not said how it ended: never «not sent». */
  | { kind: 'unknown'; fundsMoved: boolean }
>;

const declinedBy = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 4001 || code === 'ACTION_REJECTED';
};

/** How long the loop reads the run here; past it, the page says where to look. */
export const FILL_WINDOW_MS = 6 * 60_000;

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

export async function runFill(io: FillIo, ctx: Readonly<{ wallet: string; agent: string | null; limits: GuardLimits }>): Promise<FillEnd> {
  const started = await io.start();
  if (!started.ok) return { kind: 'notStarted', message: started.message };
  const answered = new Set<string>();
  let pending: readonly SignRequest[] = readRequests(started.pending);
  let orders: readonly FillOrder[] = [];
  let unsent: (Readonly<{ stepId: string }> & FillAnswer)[] = [];
  /* Anything put on the wire to AGG, answered or not. */
  let handed = false;
  let orderSubmitted = false;
  let fundsMoved = false;
  let stopped = false;
  let agentOrders = 0;
  /* A transaction the wallet sent (an approval): on its network, whatever AGG is handed after. */
  let onChain = false;
  const kinds = new Map<string, StepKind>();
  /* The token each venue's first order named: one fill buys one outcome on a venue. */
  const tokens = new Map<string, string>();
  /* What the orders signed in this fill pay together, in dollars — or, on a sale, the shares they give. */
  let ordersUsd = 0;
  let ordersShares = 0;
  const selling = typeof ctx.limits.sellShares === 'number';
  const hlLegs = ctx.limits.venues.filter((v) => v === 'hyperliquid').length;
  let wait = 1_500;
  const deadline = io.now() + FILL_WINDOW_MS;
  /* Every leg of the route has its order, and each filled whole — or, with `partial`, at least in part. */
  const legs = Math.max(1, ctx.limits.venues.length);
  const legsFilled = (partial: boolean) => orders.length >= legs && orders.every((o) => o.event === 'filled' || (partial && o.event === 'partial_fill'));
  /* «Filled» only when every leg filled whole; a leg filled in part, or a run that says so, is «partly». */
  const fillEnd = (state: string, error: string | null): FillEnd => {
    const whole = legsFilled(false);
    const some = orders.some((o) => o.event === 'filled' || o.event === 'partial_fill');
    return { kind: state === 'filled' && whole ? 'filled' : state === 'partially_filled' || state === 'filled' || some ? 'partly' : 'notFilled', error, fundsMoved };
  };

  while (io.alive() && io.now() < deadline) {
    const at = { wallet: ctx.wallet, agent: ctx.agent, now: io.now(), limits: ctx.limits };
    const round = stopped ? [] : roundOf(pending, { ...at, answered, orderSubmitted });
    let batch: (Readonly<{ stepId: string }> & FillAnswer)[] = [];
    for (const req of round) {
      let plan = planOf(req, at);
      /* The key signs one Hyperliquid order a leg of the route, no more. */
      if (plan.kind === 'typed' && plan.by === 'agent' && agentOrders >= hlLegs) plan = { kind: 'refuse', why: 'agent' };
      const order = plan.kind === 'typed' ? orderOf(plan.typedData) : null;
      /* A venue's order the wallet itself signs is summed with the fill's others; the `agg` key's is held to one a leg above. */
      const byWallet = plan.kind === 'typed' && plan.by === 'wallet';
      const orderUsd = plan.kind === 'typed' && byWallet && order && !selling ? orderUsdOf(plan.typedData, req.venue, ctx.limits) : null;
      const orderShares = plan.kind === 'typed' && byWallet && order && selling ? orderSharesOf(plan.typedData, req.venue, ctx.limits) : null;
      if (order) {
        const token = orderToken(order);
        const held = tokens.get(req.venue);
        if (token === null || (held !== undefined && held !== token)) plan = { kind: 'refuse', why: 'outcome' };
        else if (byWallet && !selling && (orderUsd === null || ordersUsd + orderUsd > ordersCapUsd(ctx.limits) + 1e-9)) plan = { kind: 'refuse', why: 'amount' };
        else if (byWallet && selling && (orderShares === null || ordersShares + orderShares > (ctx.limits.sellShares ?? 0) + 1e-9)) plan = { kind: 'refuse', why: 'amount' };
        else tokens.set(req.venue, token);
      }
      try {
        if (plan.kind === 'refuse') throw Object.assign(new Error(plan.why), { code: 'REFUSED', why: plan.why });
        /* A Hyperliquid transfer moves money for the fill, whatever its purpose says. */
        kinds.set(req.stepId, plan.kind === 'typed' && /^HyperliquidTransaction:(UsdSend|SendAsset|UsdClassTransfer)$/.test(plan.typedData.primaryType) ? 'funding' : stepKind(req));
        io.step(stepKind(req), 'detail' in plan ? (plan.detail ?? null) : null);
        batch.push({ stepId: req.stepId, ...(await within(io.sign(req, plan), answerTimeoutMs(req))) });
        if (plan.kind === 'typed' && plan.by === 'agent') agentOrders += 1;
        if (order && orderUsd !== null) ordersUsd += orderUsd;
        if (order && orderShares !== null) ordersShares += orderShares;
        if (plan.kind === 'typed' && plan.share) io.shared?.({ ...plan.share, purpose: req.purpose });
        if (plan.kind === 'send') onChain = true;
      } catch (error) {
        answered.add(req.stepId);
        /* A step held back here is said for the record, whatever the run does next. */
        if ((error as { code?: unknown } | null)?.code === 'REFUSED') io.held?.({ ...heldOf(req, (error as { why?: string }).why ?? 'unknown'), limitUsd: ctx.limits.spendUsd.toFixed(6), ...(typeof ctx.limits.askedUsd === 'number' ? { askedUsd: ctx.limits.askedUsd.toFixed(2) } : {}) });
        if (req.optional || isPostFillFee(req, ordersFilled(orders))) continue;
        /* Declined, or refused here, in the middle of a batch: none of it goes. */
        batch = [];
        if (stopOf({ submitted: handed, orders }) === 'nothing-went') {
          const code = (error as { code?: unknown; why?: string } | null)?.code;
          /* Said by what stopped it — the guard is never «declined» — with any approval already on its network. */
          if (code === 'REFUSED') return { kind: 'cannot', refusal: (error as { why?: string }).why, onChain };
          return { kind: declinedBy(error) ? 'declined' : code === 4902 ? 'addChain' : 'cannot', onChain };
        }
        stopped = true;
        break;
      }
    }
    /* Signed: never asked again — handed now, or kept to hand again while AGG's answer is lost. */
    for (const e of batch) answered.add(e.stepId);
    unsent.push(...batch);
    if (unsent.length > 0) {
      io.step('venue');
      handed = true;
      const back = await io.hand(unsent).catch(() => ({ kind: 'lost' as const }));
      if (back.kind === 'ok') {
        for (const e of unsent) answered.add(e.stepId);
        if (unsent.some((e) => isOrderStep(e.stepId))) orderSubmitted = true;
        if (unsent.some((e) => kinds.get(e.stepId) === 'funding')) fundsMoved = true;
        unsent = [];
      } else if (back.kind === 'refused') {
        /* AGG said no to these (a step past its time, or handed twice after a lost answer): nothing more is asked, and the run is read to its end. */
        for (const e of unsent) answered.add(e.stepId);
        unsent = [];
        stopped = true;
      }
      /* Lost: kept, and handed back again next time round. */
    }
    await io.wait(wait);
    const e = await io.status().catch(() => null);
    if (!e) continue;
    wait = typeof e.pollAfterMs === 'number' ? Math.max(800, e.pollAfterMs) : 1_500;
    pending = readRequests(e.pendingSignatures);
    orders = readOrders(e.orders);
    if (e.terminal) return fillEnd(e.state, e.error);
    /* Every order filled and nothing left to ask — a fee after the fill signed or let go: the trade is done, whatever AGG still waits for. */
    if (legsFilled(true) && (stopped || pending.every((r) => answered.has(r.stepId)))) return fillEnd('filled', null);
  }
  return { kind: 'unknown', fundsMoved };
}
