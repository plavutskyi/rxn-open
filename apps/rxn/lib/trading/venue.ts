/**
 * The page and Hyperliquid, on the build's network: a read (`/info`) and a signed action (`/exchange`), both straight
 * from this browser — the venue sees the person, and its own rules apply to them as they are.
 *
 * Sent the way the futures client the engine was copied with sends (`postExchange`), on RXN's network: a gateway's
 * error page, a timeout or a throttle is not Hyperliquid's word on an action — it may have arrived — so it is never sent
 * again by itself.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { actionRequests, offPriorityFlight, type OwnRequests } from '../../engine/priority-hold.ts';
import { countActions, hlFetchFresh, hlFetchTick } from '../market/info.ts';
import { HL } from '../network.ts';
import { actionLeaving } from '../speed/meter.ts';
import { openDesktopSocket } from '../workspace/desktop-ws.ts';
import { createWriteSocket, type WriteSocketClient } from './ws-post.ts';

export type Fetch = typeof fetch;

type DesktopExchangeFn = (body: string) => Promise<Readonly<{ status: number; body: string }> | null>;

function desktopExchangeBridge(): DesktopExchangeFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { __RXN_DESKTOP__?: { network?: { exchange?: DesktopExchangeFn } } };
  return typeof w.__RXN_DESKTOP__?.network?.exchange === 'function' ? w.__RXN_DESKTOP__.network.exchange : null;
}

let writeSocket: WriteSocketClient | null = null;

/** Pre-warms the dedicated Hyperliquid Write WebSocket in a browser or RXN Desktop so scalper clicks skip TLS setup. */
export function warmWriteSocket(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof WebSocket !== 'function' || !HL.trading) return;
  writeSocket ??= createWriteSocket({ url: HL.ws, createSocket: (url) => openDesktopSocket(url) });
  writeSocket.warm();
}

/**
 * A read of Hyperliquid's public API on the build's network — through the page's one reader (`lib/market/info.ts`), which
 * counts its weight with the page's other reads. Only ever fresh: an order, a close, «Flip», the Guard and «Panic» weigh
 * what Hyperliquid says now — never an answer the reader kept, however lately: a stop that filled or a price that moved
 * with no action of this page is in the very next read. It only shares the same read sent a moment before. A short
 * pause after a 429 it waits out; a longer one it does not wait — the venue is asked once, and its 429 is thrown here,
 * so nothing is signed on an account or a price that was not read. In a minute full to the reader's ceiling a read
 * waits for room — these ten seconds may end first.
 *
 * **The reserve past the ceiling is a trade's, by what the read is for — not by its weight.** A plain `info` (a bell's
 * order status, the day limit's look, a bot's progress, a deposit's ledger, the page's own tick) reads as fresh but
 * never out of the reserve (`hlFetchTick`): many tabs and lists of them would spend it before a close asked. Only the
 * reads of an order, a close, «Flip», the Guard and «Panic» go on out of it when light (an account, a book, an order's
 * status): the trade tools' reads through `venueIo` (`tradeInfo`) and the account's reads a trade marks as its own
 * (`account.ts`, `ReadFor` 'trade') — every other read of the account is the page's.
 */
export async function info(body: unknown, signal?: AbortSignal, fetchImpl: Fetch = hlFetchTick): Promise<unknown> {
  const response = await fetchImpl(HL.info, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  if (!response.ok) throw Object.assign(new Error(`hyperliquid info ${response.status}`), { status: response.status });
  return response.json();
}

/** A read of a trade's — an order, a close, «Flip», the Guard, «Panic»: fresh, and light ones go on out of the reserve. */
export function tradeInfo(body: unknown, signal?: AbortSignal): Promise<unknown> {
  return info(body, signal, hlFetchFresh);
}

/** Hyperliquid did not answer: the action may or may not have arrived. Never sent again by itself. */
export class VenueSilentError extends Error {
  readonly code = 'VENUE_SILENT';
  constructor() {
    super('Hyperliquid did not answer.');
  }
}

/** A build that does not trade sends nothing to `/exchange`, whatever code asks: the last guard behind the door. */
export class NotTradingError extends Error {
  readonly code = 'NOT_TRADING';
  constructor() {
    super('This build of RXN does not trade.');
  }
}

/**
 * The page's actions as a count that moves twice for each: as it leaves for Hyperliquid, and again once its answer is in
 * (or it failed). A read that started before either never stands for one after it: neither a read from before the order
 * nor one made while it was out — which may not see it yet — answers for a read once the order is answered.
 */
let actions = 0;
export function actionsSent(): number {
  return actions;
}
/* The page's reader keeps an account's answer a moment for what the page shows, and shares a read on its way — never across an action this page sent. */
countActions(actionsSent);

/**
 * This page's requests to Hyperliquid as Hyperliquid counts them against the address (a batch of n orders, cancels or
 * modifies is n): as they leave, and as their answer is in (or they failed). The priority's watch on the whole account
 * (`engine/priority-hold.ts`) weighs Hyperliquid's own count against it: what this page did not send, something
 * else did.
 */
let requests = { left: 0, answered: 0 };
export function ownRequests(): OwnRequests {
  return requests;
}

/**
 * This page's actions that take the account's priority off, on their way (`engine/priority-hold.ts`
 * `offPriorityFlight`): every one leaves here, whatever signed it — the trade tools' engine, the autopilot's and
 * «Follow»'s own engines, a transfer, a withdrawal. An order of the desk's carries no priority while one is out
 * (`lib/trading/priority-feed.ts` `priorityGoing`, and the engine as it signs — `io.ts`).
 */
const offPriority = offPriorityFlight();
export function priorityOffOnPage(now: number = Date.now()): boolean {
  return offPriority.held(now);
}

/** Send a signed action to Hyperliquid; a `VenueSilentError` when it did not answer. Never on a build that does not trade. */
export function postExchange(body: unknown, signal?: AbortSignal, fetchImpl: Fetch = fetch): Promise<unknown> {
  /* The Scalp desk's meter (`RXN_SPEED`) hears what leaves and when its answer comes — nothing else changes. */
  const answered = actionLeaving(body);
  const sent = sendExchange(body, signal, fetchImpl);
  sent.then(() => answered(true), () => answered(false));
  return sent;
}

async function sendExchange(body: unknown, signal: AbortSignal | undefined, fetchImpl: Fetch): Promise<unknown> {
  if (!HL.trading) throw new NotTradingError();
  actions += 1;
  const counted = actionRequests((body as { action?: unknown } | null)?.action);
  requests = { ...requests, left: requests.left + counted };
  const off = offPriority.leaving((body as { action?: unknown } | null)?.action, Date.now());
  try {
    const answer = await exchange(body, signal, fetchImpl);
    off?.(true, Date.now());
    return answer;
  } catch (error) {
    /* No word from Hyperliquid: it may still be committed — it holds the priority off a while longer. */
    off?.(false, Date.now());
    throw error;
  } finally {
    /* The answer is in: a read made while the action was out does not stand for one after it. */
    actions += 1;
    requests = { ...requests, answered: requests.answered + counted };
  }
}

function parseExchangeReply(status: number, text: string | null): unknown {
  if (status >= 500 || status === 408 || status === 429) throw new VenueSilentError();
  if (text === null) throw new VenueSilentError();
  try {
    const parsed: unknown = JSON.parse(text);
    /* Hyperliquid answers an action with an object; anything else is no word on it. */
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new VenueSilentError();
    return parsed;
  } catch (error) {
    if (error instanceof VenueSilentError) throw error;
    /* Hyperliquid refuses a malformed request in plain words with a 4xx; anything else unreadable is silence. */
    if (status >= 400 && text.trim()) return { status: 'err', response: text.slice(0, 200) };
    throw new VenueSilentError();
  }
}

async function exchange(body: unknown, signal: AbortSignal | undefined, fetchImpl: Fetch): Promise<unknown> {
  const defaultFetch = typeof fetch === 'function' && fetchImpl === fetch;
  if (defaultFetch) {
    /* 1. RXN Desktop native proxy / custom Tokyo RPC router (returns null when Direct mode is selected). */
    const native = desktopExchangeBridge();
    if (native) {
      /* When Write-WS is ALREADY open through the native Rust proxy tunnel, dispatch over WS for 0ms HTTP overhead. */
      if (writeSocket?.tunneled()) {
        const wsAns = await writeSocket.post(body, signal);
        if (wsAns.sent) {
          if (wsAns.ok) return wsAns.payload;
          if (!wsAns.silent && wsAns.error) return { status: 'err', response: wsAns.error };
          throw new VenueSilentError();
        }
      } else {
        warmWriteSocket();
      }
      let viaProxy: Readonly<{ status: number; body: string }> | null;
      try {
        viaProxy = await native(JSON.stringify(body));
      } catch {
        throw new VenueSilentError();
      }
      if (viaProxy !== null) return parseExchangeReply(viaProxy.status, viaProxy.body);
    }

    /* 2. Warm dedicated Hyperliquid Write WebSocket (0ms TCP/TLS handshake; falls back to HTTP only if not yet open). */
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof WebSocket === 'function') {
      if (writeSocket?.ready()) {
        const wsAns = await writeSocket.post(body, signal);
        if (wsAns.sent) {
          if (wsAns.ok) return wsAns.payload;
          if (!wsAns.silent && wsAns.error) return { status: 'err', response: wsAns.error };
          throw new VenueSilentError();
        }
      } else {
        warmWriteSocket();
      }
    }
  }

  let response: Response;
  try {
    response = await fetchImpl(HL.exchange, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(20_000),
    });
  } catch {
    throw new VenueSilentError();
  }
  const text = await response.text().catch(() => null);
  return parseExchangeReply(response.status, text);
}
