import { NextResponse, type NextRequest } from 'next/server';
import { asksSignature, askOf, checkQuote, isPermitPost, isRequestId, parseStatus, quoteRequest, RELAY_API, SOLANA_CHAIN, type QuoteAsk, type ReadyStep, type RouteQuote, type RouteStep } from '@/lib/deposit/relay';
import { isSolanaAddress } from '@/lib/deposit/solana-tx';
import { nodeOf, nodesOf, readRoom } from '@/lib/deposit/solana-node';
import { readySolanaStep, StepRefused, type StepRefusal } from '@/lib/deposit/solana-step';
import { DEPOSITS } from '@/lib/deposits';
import { HL } from '@/lib/network';

/**
 * The router's half that lives on the server (`lib/deposit/relay.ts`) — only on a build that trades and offers
 * the «Any chain» way in; otherwise nothing here (404):
 *
 * - `POST ?op=quote` — Relay's quote for USDC on the person's Hyperliquid account, checked against what was asked before
 *   the page sees it; at the press a Solana step comes back compiled into one unsigned transaction (a recent blockhash
 *   and Relay's lookup tables read here, from `RXN_SOLANA_RPC` or Solana's public node), checked against the wallet's
 *   SOL and simulated first — one that would fail never reaches the page, only why (`problem`);
 * - `POST ?op=look` — a Solana wallet's SOL and the most it may send now (all but the network's fee and the reserve);
 * - `POST ?op=permit` — a permit the person's wallet signed, handed to Relay's `/execute/permits`;
 * - `GET ?op=status&id=0x…` — where Relay's order is.
 *
 * Each address of the internet may ask a few times a minute — this instance's memory, by IP: people behind one address
 * share it (enough for a canary; a shared store before wide use); a body over 4 KB is refused, never read whole. The Solana transaction is compiled only for the press, so a quote on screen costs Solana nothing.
 *
 * A Relay key (`RELAY_API_KEY`, set in the deployment) stays here; without one the keyless API is asked. The page's
 * policy names no new site: the page talks to this route, this route to Relay.
 */

export const dynamic = 'force-dynamic';

const NO_STORE = { 'cache-control': 'no-store' } as const;
/** The most a body may weigh, read or not. */
const BODY_MAX = 4_000;
/** Asks per address of the internet in a minute — a quote follows the amount typed, a press, a few statuses. */
const PER_MINUTE = { quote: 30, permit: 10, status: 60, look: 30 } as const;
const seen = new Map<string, number[]>();

/** Whether this address of the internet asked too often for `op` in the last minute (this instance's memory). */
function throttled(request: NextRequest, op: keyof typeof PER_MINUTE): boolean {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  const key = `${op}|${ip}`;
  const now = Date.now();
  const recent = (seen.get(key) ?? []).filter((at) => now - at < 60_000);
  recent.push(now);
  seen.set(key, recent);
  if (seen.size > 5_000) for (const [k, times] of seen) if (times.every((at) => now - at >= 60_000)) seen.delete(k);
  return recent.length > PER_MINUTE[op];
}

/** The body as text, never more than `BODY_MAX` — refused by its declared length, and read with a cap when it declares none. */
async function bodyOf(request: NextRequest): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (!Number.isFinite(declared) || declared > BODY_MAX) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > BODY_MAX) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(parts));
}
/** Solana's nodes: the deployment's own (`RXN_SOLANA_RPC`) first, then the public one (`solana-node.ts` `nodeOf`). */
const NODES = nodesOf('mainnet', process.env.RXN_SOLANA_RPC);
const offered = () => HL.trading && HL.network === 'mainnet' && DEPOSITS.includes('route');

function relayHeaders(json = false): HeadersInit {
  const key = process.env.RELAY_API_KEY?.trim();
  return { ...(json ? { 'content-type': 'application/json' } : {}), ...(key ? { 'x-api-key': key } : {}) };
}

async function relay(path: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${RELAY_API}${path}`, { ...init, signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  return { status: response.status, body: await response.json().catch(() => null) };
}

/** The page's few words for a refused step, when it has no words of its own for the `problem`. */
const REFUSED: Readonly<Record<StepRefusal, string>> = {
  balance: 'Your wallet does not hold enough for this, so it was not asked.',
  stale: 'The transaction went stale before your wallet saw it. Nothing was sent: try again.',
  other: 'Solana says this transaction would fail, so your wallet was not asked. Nothing was sent.',
};

/** A Solana step compiled for the press, checked against the wallet's SOL and simulated first (`lib/deposit/solana-step.ts`). */
async function compiled(ask: QuoteAsk, step: Extract<RouteStep, { kind: 'solana' }>): Promise<ReadyStep> {
  const ready = await readySolanaStep(nodeOf(NODES), { payer: ask.sender, instructions: step.instructions, lookupTables: step.lookupTables, lamports: ask.source.native ? ask.units : null });
  return { kind: 'solana-tx', id: step.id, transaction: ready.transaction, minContextSlot: ready.minContextSlot };
}

/** The wallet's SOL and the most it may send through Relay now — all but the network's fee and the reserve. */
async function lookWallet(request: NextRequest) {
  const text = await bodyOf(request);
  let from: unknown = null;
  try {
    from = text === null ? null : (JSON.parse(text) as { from?: unknown } | null)?.from;
  } catch {
    from = null;
  }
  if (!isSolanaAddress(from)) return NextResponse.json({ error: 'Not a wallet.' }, { status: 400, headers: NO_STORE });
  try {
    const room = await readRoom(nodeOf(NODES), from);
    return NextResponse.json({ limits: { balance: room.balance.toString(), max: room.max.toString() } }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'Solana did not answer. Try again.' }, { status: 502, headers: NO_STORE });
  }
}

async function quote(request: NextRequest) {
  const text = await bodyOf(request);
  if (text === null) return NextResponse.json({ error: 'Too long.' }, { status: 413, headers: NO_STORE });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'Not JSON.' }, { status: 400, headers: NO_STORE });
  }
  const ask = askOf(body);
  if (typeof ask === 'string') return NextResponse.json({ error: ask }, { status: 400, headers: NO_STORE });
  const askRelay = async (permit: boolean) => {
    const payload = JSON.stringify(quoteRequest(ask, permit));
    let answer = await relay('/quote/v2', { method: 'POST', headers: relayHeaders(true), body: payload });
    /* Without a key Relay may want one for its newer quote: its keyless one answers the same request. */
    if ((answer.status === 401 || answer.status === 403) && !process.env.RELAY_API_KEY?.trim()) answer = await relay('/quote', { method: 'POST', headers: relayHeaders(true), body: payload });
    return answer;
  };
  const answer = await askRelay(true);
  if (answer.status >= 500 || answer.status === 429) return NextResponse.json({ error: 'Relay did not answer. Try again.' }, { status: 502, headers: NO_STORE });
  let checked = checkQuote(ask, answer.body);
  /* A permit RXN does not take (Relay's newer proxy wants a second signature RXN cannot read): an approval and a deposit instead. */
  if (typeof checked === 'string' && asksSignature(answer.body) && !ask.source.native && ask.source.chainId !== SOLANA_CHAIN) {
    const plain = await askRelay(false);
    const again = plain.status < 500 && plain.status !== 429 ? checkQuote(ask, plain.body) : checked;
    if (typeof again !== 'string') checked = again;
  }
  if (typeof checked === 'string') return NextResponse.json({ error: checked }, { status: 422, headers: NO_STORE });
  /* The Solana transaction is compiled for the press only: a quote on screen needs no blockhash. */
  const compile = (body as { compile?: unknown }).compile === true;
  let steps: ReadyStep[];
  try {
    steps = await Promise.all(checked.steps.map((step) => (step.kind !== 'solana' ? Promise.resolve(step) : compile ? compiled(ask, step) : Promise.resolve({ kind: 'solana-tx' as const, id: step.id, transaction: null }))));
  } catch (error) {
    if (error instanceof StepRefused) return NextResponse.json({ error: REFUSED[error.problem], problem: error.problem }, { status: 422, headers: NO_STORE });
    return NextResponse.json({ error: 'Solana did not answer. Try again.' }, { status: 502, headers: NO_STORE });
  }
  const ready: Omit<RouteQuote, 'steps'> & { steps: readonly ReadyStep[] } = { ...checked, steps };
  return NextResponse.json(ready, { headers: NO_STORE });
}

async function permit(request: NextRequest) {
  const text = await bodyOf(request);
  let body: { signature?: unknown; post?: unknown } | null = null;
  try {
    body = text === null ? null : (JSON.parse(text) as { signature?: unknown; post?: unknown });
  } catch {
    body = null;
  }
  if (typeof body?.signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(body.signature) || !isPermitPost(body.post)) return NextResponse.json({ error: 'Not a permit.' }, { status: 400, headers: NO_STORE });
  const { kind, requestId, api } = body.post;
  const answer = await relay(`/execute/permits?signature=${body.signature}`, { method: 'POST', headers: relayHeaders(true), body: JSON.stringify({ kind, requestId, ...(api ? { api } : {}) }) });
  if (answer.status >= 400) {
    const message = (answer.body as { message?: unknown } | null)?.message;
    return NextResponse.json({ error: typeof message === 'string' ? message.slice(0, 160) : 'Relay refused the signature.' }, { status: 502, headers: NO_STORE });
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  if (!offered()) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE });
  const op = request.nextUrl.searchParams.get('op');
  if ((op === 'quote' || op === 'permit' || op === 'look') && throttled(request, op)) return NextResponse.json({ error: 'Too many asks. Wait a minute.' }, { status: 429, headers: NO_STORE });
  try {
    switch (op) {
      case 'quote':
        return await quote(request);
      case 'permit':
        return await permit(request);
      case 'look':
        return await lookWallet(request);
      default:
        return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE });
    }
  } catch {
    return NextResponse.json({ error: 'Relay did not answer. Try again.' }, { status: 502, headers: NO_STORE });
  }
}

export async function GET(request: NextRequest) {
  if (!offered()) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE });
  const params = request.nextUrl.searchParams;
  if (params.get('op') !== 'status' || !isRequestId(params.get('id'))) return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE });
  if (throttled(request, 'status')) return NextResponse.json({ error: 'Too many asks. Wait a minute.' }, { status: 429, headers: NO_STORE });
  try {
    const answer = await relay(`/intents/status/v3?requestId=${params.get('id')}`, { headers: relayHeaders() });
    if (answer.status >= 400) return NextResponse.json({ error: 'Relay did not answer.' }, { status: 502, headers: NO_STORE });
    return NextResponse.json(parseStatus(answer.body), { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'Relay did not answer.' }, { status: 502, headers: NO_STORE });
  }
}
