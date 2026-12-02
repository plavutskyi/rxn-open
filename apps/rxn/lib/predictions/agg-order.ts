import { create } from 'zustand';
import { aggAccountAgain } from './agg-again.ts';
import { executionOf, orderAnswerOf, wordsOf } from './bots/wire.ts';
import type { NotSentReason } from './not-sent.ts';

/**
 * A buy from the AGG ticket, followed to its end outside any one drawing of the ticket: the ticket may be drawn again —
 * AGG's mode read again and not read, the event left and opened again — and the order's way and its result stay. While
 * an order's state is not known, no buy is offered for that wallet: its money may already be spent, and a second Confirm
 * would spend it again. A reload starts clean: the balance and «Mine» are read afresh then.
 *
 * - **Sending** — the order goes to RXN's route; a refusal the route marks as sent nothing (`error.nothingSent` — its
 *   own before AGG, or AGG's plain refusal), is «not bought» with its reason, and the buy comes back. Any other answer —
 *   taken, a server error, no answer — is followed by the quote's id: the order may be in.
 * - **Filling** — how it fills, asked every 1.5 s for a minute, in the money it was ordered in (`appMode`); the account
 *   is read again at once: what AGG holds for the order already shows.
 * - **Ended** — filled, filled in part, or not filled, by AGG's own word; the account is read again then
 *   (`agg-again.ts`).
 * - **Unknown** — a minute and no end: said so, «Check again» at hand, and asked again by itself, the pause growing, while
 *   the page is in sight. Only an end AGG states lets the buy come back.
 *
 * Paying from the person's own wallet runs its own loop in the ticket (`agg-fill.ts`); while one runs, `own` says so, so
 * the ticket is not drawn away from it either.
 *
 * Everything outside is handed in (`AggOrderIo`), so `node --test` runs it with routes and a clock of its own. Relative
 * imports only.
 */

export type AggOrderState = 'sending' | 'filling' | 'filled' | 'partly' | 'notFilled' | 'refused' | 'unknown';

export type AggOrder = Readonly<{
  quoteId: string;
  /** The wallet it was sent for, lower case: another wallet's ticket neither shows it nor waits on it. */
  wallet: string;
  outcomeId: string;
  venues: readonly string[];
  /** The money it was ordered in, as the route answered or the ticket showed; null — not said (the money switch off). */
  appMode: 'live' | 'paper' | null;
  state: AggOrderState;
  /** The route's refusal, or the venue's word on a fill that did not happen. */
  words: string | null;
  /** A refusal the page words itself: AGG's mode not read, or switched since the price. */
  why: 'mode-unknown' | 'mode-changed' | null;
  /** Why nothing was sent, in the short vocabulary the page words (`not-sent.ts`); null — not refused. */
  reason: NotSentReason | null;
  /** A read of its state under way, asked for while it is unknown. */
  checking: boolean;
  at: number;
}>;

export type AggOrderInput = Readonly<{ quoteId: string; wallet: string; outcomeId: string; venues: readonly string[]; appMode: 'live' | 'paper' | null }>;

/** An answer of RXN's route; null — none came (the network, a timeout). */
type Answer = Readonly<{ status: number; body: unknown }> | null;

export type AggOrderIo = Readonly<{
  post(path: string, body: unknown): Promise<Answer>;
  get(path: string): Promise<Answer>;
  wait(ms: number): Promise<void>;
  later(run: () => void, ms: number): unknown;
  /** Whether the page is in sight: out of sight, the unknown order is asked after later, not now. */
  visible(): boolean;
  now(): number;
}>;

export const FOLLOW_EVERY_MS = 1_500;
export const FOLLOW_TRIES = 40;
/** After a minute with no end, the pauses before it is asked after again by itself; the last one repeats. */
export const CHECK_AGAIN_MS = [15_000, 30_000, 60_000, 120_000, 300_000] as const;
/** How long the order's own answer is waited for before it is called «no answer» and followed. */
export const SEND_WAIT_MS = 20_000;

const API = '/api/predictions/agg';
const ENDED: ReadonlySet<AggOrderState> = new Set(['filled', 'partly', 'notFilled', 'refused']);
/** AGG's words for a fill that ended with nothing filled. */
const NOT_FILLED: ReadonlySet<string> = new Set(['failed', 'cancelled', 'canceled', 'expired']);

/** Whether AGG said how it ended, or the route refused it before anything went. */
export const aggOrderSettled = (order: AggOrder | null): boolean => order !== null && ENDED.has(order.state);

/** Whether this wallet has an order out whose state is not known yet: no buy is offered for it meanwhile. */
export const aggOrderHeld = (order: AggOrder | null, wallet: string | null): boolean => order !== null && wallet !== null && order.wallet === wallet.toLowerCase() && !ENDED.has(order.state);

/** A refusal the page says in its own words, as the route marks it (`error.why`); null for any other. */
export function refusalWhy(body: unknown): AggOrder['why'] {
  const why = (body as { error?: { why?: unknown } } | null)?.error?.why;
  return why === 'mode-unknown' || why === 'mode-changed' ? why : null;
}

/** How a fill ended, by AGG's own word; null — not ended. A word AGG ends on that is not one of its own is not known. */
export function endOf(raw: unknown): AggOrderState | null {
  const e = executionOf(raw);
  if (!e || !e.terminal) return null;
  if (e.state === 'filled') return e.partial ? 'partly' : 'filled';
  if (e.state === 'partially_filled' || e.someFilled) return 'partly';
  if (NOT_FILLED.has(e.state)) return 'notFilled';
  return 'unknown';
}

const errorOf = (raw: unknown): string | null => {
  const e = (raw as { execution?: { error?: unknown } } | null)?.execution?.error;
  return typeof e === 'string' && e.trim() ? e.trim().slice(0, 200) : null;
};

export const useAggOrder = create<{ order: AggOrder | null; own: number }>(() => ({ order: null, own: 0 }));

/** The order as kept now, changed only while it is still the same order. */
function put(quoteId: string, change: Partial<AggOrder>): AggOrder | null {
  const now = useAggOrder.getState().order;
  if (!now || now.quoteId !== quoteId) return null;
  const next = { ...now, ...change };
  useAggOrder.setState({ order: next });
  return next;
}

/** Its state read once: how it ended, or null — not ended, or no answer. */
async function readEnd(order: AggOrder, io: AggOrderIo): Promise<Readonly<{ end: AggOrderState; error: string | null }> | null> {
  const mode = order.appMode ? `&appMode=${order.appMode}` : '';
  const r = await io.get(`orders/${encodeURIComponent(order.quoteId)}?wallet=${order.wallet}${mode}`).catch(() => null);
  if (!r || r.status < 200 || r.status >= 300) return null;
  const end = endOf(r.body);
  return end === null ? null : { end, error: errorOf(r.body) };
}

/** An end AGG stated: kept, and the account read again. */
function settle(order: AggOrder, end: AggOrderState, error: string | null): void {
  if (put(order.quoteId, { state: end, words: end === 'notFilled' ? error : null, checking: false }) && end !== 'unknown') aggAccountAgain();
}

/** Unknown: asked after again by itself, the pause growing, while it is the order kept and still unknown. */
function checkLater(order: AggOrder, io: AggOrderIo, n: number): void {
  io.later(async () => {
    const now = useAggOrder.getState().order;
    if (!now || now.quoteId !== order.quoteId || now.state !== 'unknown') return;
    if (!io.visible() || now.checking) return checkLater(order, io, n);
    put(order.quoteId, { checking: true });
    const read = await readEnd(now, io);
    if (read && read.end !== 'unknown') return settle(now, read.end, read.error);
    put(order.quoteId, { checking: false });
    checkLater(order, io, n + 1);
  }, CHECK_AGAIN_MS[Math.min(n, CHECK_AGAIN_MS.length - 1)]!);
}

/** How it fills, every 1.5 s for a minute; then, still no end, unknown — and the account read again beside it. */
async function follow(order: AggOrder, io: AggOrderIo): Promise<void> {
  for (let n = 0; n < FOLLOW_TRIES; n += 1) {
    await io.wait(FOLLOW_EVERY_MS);
    const now = useAggOrder.getState().order;
    if (!now || now.quoteId !== order.quoteId) return;
    const read = await readEnd(now, io);
    if (read && read.end !== 'unknown') return settle(now, read.end, read.error);
  }
  if (put(order.quoteId, { state: 'unknown', checking: false })) {
    aggAccountAgain();
    checkLater(order, io, 0);
  }
}

/**
 * The person's Confirm on a managed quote: sent, and followed to its end. Answers once the route has answered — the
 * following goes on by itself. Null when this wallet has an order whose state is not known: nothing is sent.
 */
export async function sendAggOrder(input: AggOrderInput, io: AggOrderIo = browserIo): Promise<AggOrder | null> {
  const wallet = input.wallet.toLowerCase();
  if (aggOrderHeld(useAggOrder.getState().order, wallet)) return null;
  const start: AggOrder = { quoteId: input.quoteId, wallet, outcomeId: input.outcomeId, venues: [...input.venues], appMode: input.appMode, state: 'sending', words: null, why: null, reason: null, checking: false, at: io.now() };
  useAggOrder.setState({ order: start });
  const r = await io.post('orders', { quoteId: input.quoteId, wallet, ...(input.appMode ? { appMode: input.appMode } : {}) }).catch(() => null);
  const said = r ? orderAnswerOf(r.status, r.body) : ({ kind: 'unknown', words: null } as const);
  if (said.kind === 'notSent') return put(input.quoteId, { state: 'refused', words: wordsOf(r?.body), why: refusalWhy(r?.body), reason: said.reason });
  const answered = (r?.body as { appMode?: unknown } | null)?.appMode;
  const appMode = answered === 'live' || answered === 'paper' ? answered : input.appMode;
  const filling = put(input.quoteId, { state: 'filling', appMode });
  if (filling) {
    aggAccountAgain();
    void follow(filling, io);
  }
  return filling;
}

/** «Check again»: the unknown order's state read now. */
export async function checkAggOrder(io: AggOrderIo = browserIo): Promise<void> {
  const order = useAggOrder.getState().order;
  if (!order || order.state !== 'unknown' || order.checking) return;
  put(order.quoteId, { checking: true });
  const read = await readEnd(order, io);
  if (read && read.end !== 'unknown') return settle(order, read.end, read.error);
  put(order.quoteId, { checking: false });
}

/** A new review starts: the last order's result is no longer said. An order not known stays. */
export function clearAggOrder(): void {
  if (aggOrderSettled(useAggOrder.getState().order)) useAggOrder.setState({ order: null });
}

/** A fill from the person's own wallet runs in the ticket: while it does, the ticket stays drawn. */
export function ownFillStarted(): void {
  useAggOrder.setState((s) => ({ own: s.own + 1 }));
}
export function ownFillEnded(): void {
  useAggOrder.setState((s) => ({ own: Math.max(0, s.own - 1) }));
}

async function ask(path: string, init: RequestInit, ms: number): Promise<Answer> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetch(`${API}/${path}`, { ...init, cache: 'no-store', signal: stop.signal });
    return { status: res.status, body: await res.json().catch(() => null) };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const browserIo: AggOrderIo = {
  post: (path, body) => ask(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, SEND_WAIT_MS),
  get: (path) => ask(path, {}, SEND_WAIT_MS),
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
  later: (run, ms) => setTimeout(run, ms),
  visible: () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  now: () => Date.now(),
};
