import { NextResponse, type NextRequest } from 'next/server';
import { evmBalanceBatch, evmBalances, hypercoreBalances, solanaBalances, BALANCE_MAX } from '@/lib/bridge/balances';
import { chainsOf, isPublicNode, logoOf, nodeOf, publicChain, RELAY_API, tokensOf, type ServerChain } from '@/lib/bridge/chains';
import { askOf, checkQuote, emptyContext, isRequestId, NEEDS_CHAIN, parseStatus, priceRefusal, quoteRequest, type BridgeStep, type SolanaAccount } from '@/lib/bridge/check';
import type { PageQuote, PageStep, QuoteError } from '@/lib/bridge/client';
import { elysiumOn } from '@/lib/bridge/elysium';
import { feeConfig } from '@/lib/bridge/fees';
import { historyOf } from '@/lib/bridge/history';
import { registryAsk, settlersFromRegistry } from '@/lib/bridge/registry';
import { isEvmAddress } from '@/engine/address';
import { compileV0, isSolanaAddress, lookupAddresses } from '@/lib/deposit/solana-tx';
import { BRIDGE, networkConfig } from '@/lib/network';

/**
 * rxn.gg/bridge's half on the server — only on a build that offers the page (`RXN_BRIDGE`, `lib/network.ts`
 * `bridgeOf`); otherwise nothing here (404). The page talks to this route, this route to Relay: a Relay key
 * (`RELAY_API_KEY`) never leaves the server, and the page's policy names no new site.
 *
 * - `GET ?op=chains` — Relay's chains RXN serves, featured first (`lib/bridge/chains.ts`); Elysium only with
 *   `RXN_BRIDGE_ELYSIUM=on` (`lib/bridge/elysium.ts`);
 * - `GET ?op=tokens&chain=…&q=…` — Relay's tokens on a chain, its default list or a search by name or address;
 * - `POST ?op=quote` — Relay's quote, checked step by step before the page sees it (`lib/bridge/check.ts`), with RXN's
 *   fee from the deployment (`lib/bridge/fees.ts`) and what the route costs the person (`cost`); a route of Elysium
 *   over its own price limit is refused with the page's word and its figures (`code`, `values`); a Solana step
 *   compiled into one unsigned transaction at the press;
 * - `POST ?op=authorize` — a nonce-mapping signature the person's wallet made, handed to Relay's `/authorize`;
 * - `GET ?op=status&id=0x…` — where Relay's order is;
 * - `GET ?op=history&user=…` — the wallet's transfers through Relay (`lib/bridge/history.ts`);
 * - `GET ?op=balances&chain=…&owner=…&t=…` — what the wallet holds of those tokens (`lib/bridge/balances.ts`);
 * - `GET ?op=logo&u=…` — a token's or chain's picture from the hosts Relay's lists use, as an image of this site.
 *
 * Each address of the internet may ask a few times a minute (this instance's memory, by IP); a body over 4 KB is refused.
 */

export const dynamic = 'force-dynamic';

const NO_STORE = { 'cache-control': 'no-store' } as const;
const BODY_MAX = 4_000;
const PER_MINUTE = { quote: 40, authorize: 10, status: 90, history: 20, balances: 40, tokens: 60, chains: 30, logo: 240 } as const;
type Op = keyof typeof PER_MINUTE;
const seen = new Map<string, number[]>();

function throttled(request: NextRequest, op: Op): boolean {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  const key = `${op}|${ip}`;
  const now = Date.now();
  const recent = (seen.get(key) ?? []).filter((at) => now - at < 60_000);
  recent.push(now);
  seen.set(key, recent);
  if (seen.size > 5_000) for (const [k, times] of seen) if (times.every((at) => now - at >= 60_000)) seen.delete(k);
  return recent.length > PER_MINUTE[op];
}

async function bodyOf(request: NextRequest): Promise<unknown> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (!Number.isFinite(declared) || declared > BODY_MAX || !request.body) return null;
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
  try {
    return JSON.parse(new TextDecoder().decode(Buffer.concat(parts)));
  } catch {
    return null;
  }
}

const json = (body: unknown, status = 200, headers: HeadersInit = NO_STORE) => NextResponse.json(body, { status, headers });
const fail = (error: string, status: number) => json({ error }, status);

const relayKey = () => process.env.RELAY_API_KEY?.trim() || '';
function relayHeaders(isJson = false): HeadersInit {
  const key = relayKey();
  return { accept: 'application/json', ...(isJson ? { 'content-type': 'application/json' } : {}), ...(key ? { 'x-api-key': key } : {}) };
}

async function relay(path: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${RELAY_API}${path}`, { ...init, headers: { ...relayHeaders(init.method === 'POST'), ...(init.headers ?? {}) }, signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  return { status: response.status, body: await response.json().catch(() => null) };
}

/** The most a node's answer may weigh. */
const RPC_MAX = 2_000_000;

async function rpc(url: string, body: unknown): Promise<unknown> {
  if (!isPublicNode(url)) throw new Error('rpc');
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(10_000), cache: 'no-store' });
  if (!response.ok || !response.body) throw new Error('rpc');
  const text = await capped(response, RPC_MAX);
  if (text === null) throw new Error('rpc');
  return JSON.parse(new TextDecoder().decode(text));
}

/** A response's bytes, never more than `max`: null past it. */
async function capped(response: Response, max: number): Promise<Uint8Array | null> {
  if (Number(response.headers.get('content-length') ?? '0') > max || !response.body) return null;
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  return new Uint8Array(Buffer.concat(parts));
}

const SOLANA_RPC = process.env.RXN_SOLANA_RPC?.trim() || 'https://api.mainnet-beta.solana.com';
async function solana(method: string, params: unknown[]): Promise<unknown> {
  const body = (await rpc(SOLANA_RPC, { jsonrpc: '2.0', id: 1, method, params })) as { result?: unknown } | null;
  if (!body || body.result === undefined) throw new Error('solana');
  return body.result;
}

/* Relay's chains, kept for ten minutes in this instance: every ask is checked against the same list the page was shown. */
let chainsCache: { at: number; chains: readonly ServerChain[] } | null = null;
async function chains(): Promise<readonly ServerChain[]> {
  if (chainsCache && Date.now() - chainsCache.at < 600_000) return chainsCache.chains;
  const answer = await relay('/chains');
  const list = answer.status === 200 ? chainsOf(answer.body, { elysium: elysiumOn(process.env) }) : [];
  if (list.length === 0) {
    if (chainsCache) return chainsCache.chains;
    throw new Error('chains');
  }
  chainsCache = { at: Date.now(), chains: list };
  return list;
}

/** A Solana step as one unsigned transaction: Relay's instructions, its lookup tables as the chain has them, a fresh blockhash. */
async function compiled(payer: string, step: Extract<BridgeStep, { kind: 'solana' }>) {
  const tables = await Promise.all(
    step.lookupTables.map(async (key) => {
      const account = (await solana('getAccountInfo', [key, { encoding: 'base64' }])) as { value?: { data?: unknown } | null } | null;
      const data = Array.isArray(account?.value?.data) ? account.value.data[0] : null;
      if (typeof data !== 'string') throw new Error('lookup table');
      return { key, addresses: lookupAddresses(new Uint8Array(Buffer.from(data, 'base64'))) };
    }),
  );
  const latest = (await solana('getLatestBlockhash', [{ commitment: 'confirmed' }])) as { value?: { blockhash?: unknown } } | null;
  const blockhash = latest?.value?.blockhash;
  if (typeof blockhash !== 'string') throw new Error('blockhash');
  return Buffer.from(compileV0({ payer, instructions: step.instructions, lookupTables: tables, recentBlockhash: blockhash })).toString('base64');
}


/**
 * Why there is no quote, as a word of the page (`bridge.errors.*`), the few words behind it (Relay's or the check's),
 * and the figures the page's word says where it says any (`lib/bridge/client.ts` `ERROR_VALUES`).
 */
type Refusal = Readonly<{ code: QuoteError['code']; detail: string; values?: Readonly<Record<string, string>> }>;
const refuse = (r: Refusal, status: number) => json({ error: r.detail, code: r.code, ...(r.values ? { values: r.values } : {}) }, status);

/** What a check's refusal is to the person: the impact, the slippage, or a route RXN cannot read. */
function refusalOf(reason: string): Refusal['code'] {
  if (/price impact/i.test(reason)) return 'impact';
  if (/slippage/i.test(reason)) return 'slippage';
  return 'unreadable';
}

/* The 0x Settlers 0x's registry names, read on each chain and kept ten minutes: `chainId:address`. */
const settlerCache = new Map<number, { at: number; settlers: readonly string[] }>();

/** The Settlers 0x runs for taker-submitted swaps on the chain now and the one before (`lib/bridge/registry.ts`). */
async function settlersOf(chain: ServerChain): Promise<readonly string[]> {
  const kept = settlerCache.get(chain.id);
  if (kept && Date.now() - kept.at < 600_000) return kept.settlers;
  /* RXN's own node, never Relay's: one Relay named could answer with a contract of its own. */
  const node = nodeOf(chain.id, process.env);
  if (!node) return [];
  const settlers = settlersFromRegistry(chain.id, await rpc(node, registryAsk()));
  settlerCache.set(chain.id, { at: Date.now(), settlers });
  return settlers;
}

/** The owner and mint of each Solana account, as the chain has them; null for an account that does not exist. */
async function solanaAccounts(keys: readonly string[]): Promise<readonly (readonly [string, SolanaAccount | null])[]> {
  if (keys.length === 0) return [];
  /* Solana's limit for one read; a route that needs more is not read, and so not offered. */
  const asked = keys.slice(0, 100);
  const answer = (await solana('getMultipleAccounts', [asked, { encoding: 'jsonParsed', commitment: 'confirmed' }])) as { value?: readonly unknown[] } | null;
  const values = Array.isArray(answer?.value) ? answer.value : [];
  return asked.map((key, i) => {
    const v = values[i] as { data?: { parsed?: { type?: unknown; info?: { owner?: unknown; mint?: unknown } } } } | null | undefined;
    if (!v) return [key, null] as const;
    const info = v.data?.parsed?.type === 'account' ? v.data.parsed.info : null;
    return [key, { owner: typeof info?.owner === 'string' ? info.owner : '', mint: typeof info?.mint === 'string' ? info.mint : '' }] as const;
  });
}

async function quote(request: NextRequest) {
  const body = await bodyOf(request);
  if (!body) return refuse({ code: 'ask', detail: 'Not a quote request.' }, 400);
  const fees = feeConfig(process.env);
  const list = await chains();
  const ask = askOf(body, list, fees);
  if (typeof ask === 'string') return refuse({ code: 'ask', detail: ask }, 400);
  const answer = await relay('/quote/v2', { method: 'POST', body: JSON.stringify(quoteRequest(ask, fees)) });
  if (answer.status >= 500 || answer.status === 429) return refuse({ code: 'relayDown', detail: 'Relay did not answer.' }, 502);
  const relayWords = (answer.body as { message?: unknown } | null)?.message;
  if (answer.status >= 400) return refuse({ code: 'noRoute', detail: typeof relayWords === 'string' ? relayWords.replace(/[<>]/g, '').slice(0, 160) : 'Relay found no route.' }, 422);
  /* First the check alone; what it needs from the chain is read here, and it checks again with it. */
  let ctx = emptyContext();
  let checked = checkQuote(ask, answer.body, ctx);
  if (checked === NEEDS_CHAIN) {
    const from = list.find((c) => c.id === ask.from.chainId)!;
    try {
      const [settlers, accounts] = await Promise.all([ctx.need.settlers.size > 0 ? settlersOf(from) : Promise.resolve([]), solanaAccounts([...ctx.need.accounts])]);
      ctx = emptyContext(settlers, accounts);
    } catch {
      return refuse({ code: 'chainDown', detail: 'The chain did not answer.' }, 502);
    }
    checked = checkQuote(ask, answer.body, ctx);
  }
  if (typeof checked === 'string') {
    /* A route of Elysium refused for its price: the page's own sentence, with the cost and what else can be done. */
    const priced = priceRefusal(ask, answer.body);
    if (priced && priced.detail === checked) return refuse(priced, 422);
    return refuse({ code: checked === NEEDS_CHAIN ? 'unreadable' : refusalOf(checked), detail: checked === NEEDS_CHAIN ? 'The route needs more of the chain read than RXN reads, or a contract 0x does not name.' : checked }, 422);
  }
  const compile = (body as { compile?: unknown }).compile === true;
  let steps: PageStep[];
  try {
    steps = await Promise.all(checked.steps.map(async (step): Promise<PageStep> => (step.kind !== 'solana' ? step : { kind: 'solana-tx', id: step.id, transaction: compile ? await compiled(ask.sender, step) : null })));
  } catch {
    return refuse({ code: 'chainDown', detail: 'Solana did not answer.' }, 502);
  }
  return json({ ...checked, steps } satisfies PageQuote);
}

async function authorize(request: NextRequest) {
  const body = (await bodyOf(request)) as { signature?: unknown; post?: Record<string, unknown> } | null;
  const post = body?.post;
  const ok =
    typeof body?.signature === 'string' &&
    /^0x[0-9a-fA-F]{130}$/.test(body.signature) &&
    !!post &&
    post.type === 'nonce-mapping' &&
    post.walletChainId === 1337 &&
    isEvmAddress(post.wallet) &&
    isEvmAddress(post.depositor) &&
    isRequestId(post.id) &&
    Number.isSafeInteger(post.nonce) &&
    Number.isSafeInteger(post.signatureChainId) &&
    Object.keys(post).length === 7;
  if (!ok) return fail('Not a signature.', 400);
  const answer = await relay(`/authorize?signature=${body!.signature}`, { method: 'POST', body: JSON.stringify(post) });
  if (answer.status >= 400) {
    const message = (answer.body as { message?: unknown } | null)?.message;
    return fail(typeof message === 'string' ? message.replace(/[<>]/g, '').slice(0, 160) : 'Relay refused the signature.', 502);
  }
  return json({ ok: true });
}

async function tokens(params: URLSearchParams) {
  const list = await chains();
  /* «all» — every network RXN serves at once, in Relay's own order (its 24-hour volume). */
  const everywhere = params.get('chain') === 'all';
  const chainId = Number(params.get('chain'));
  const chain = list.find((c) => c.id === chainId);
  if (!chain && !everywhere) return fail('Unknown chain.', 400);
  const q = (params.get('q') ?? '').trim().slice(0, 64);
  const isAddress = q.length > 0 && (isEvmAddress(q) || isSolanaAddress(q) || /^0x[0-9a-fA-F]{32}$/.test(q));
  const scope = everywhere ? {} : { chainIds: [chainId] };
  const ask = { ...scope, limit: 50, ...(q ? (isAddress && !everywhere ? { address: `${chainId}:${q}` } : { term: q }) : { defaultList: true }) };
  const answer = await relay('/currencies/v2', { method: 'POST', body: JSON.stringify(ask) });
  if (answer.status >= 400) return fail('Relay did not answer.', 502);
  /* The chain's own featured tokens first, then Relay's list. */
  const found = tokensOf(answer.body, list);
  const merged = [...(q || !chain ? [] : chain.featured), ...found].filter((t, i, all) => all.findIndex((u) => u.chainId === t.chainId && u.address === t.address) === i);
  return json({ tokens: merged }, 200, { 'cache-control': 'public, max-age=60, s-maxage=300' });
}

async function balances(params: URLSearchParams) {
  const list = await chains();
  const chain = list.find((c) => c.id === Number(params.get('chain')));
  const owner = params.get('owner') ?? '';
  const pairs = (params.get('t') ?? '').split(',').filter(Boolean).slice(0, BALANCE_MAX).map((p) => p.split('~'));
  if (!chain || pairs.some((p) => p.length !== 2 || !/^\d{1,2}$/.test(p[1]!))) return fail('Not a balance ask.', 400);
  const tokens = pairs.map((p) => p[0]!);
  if (chain.vm === 'evm') {
    /* RXN's own nodes alone (`SETTLER_NODES`, or the deployment's): never a node Relay's list names. */
    const node = nodeOf(chain.id, process.env);
    if (!isEvmAddress(owner) || tokens.some((t) => !isEvmAddress(t))) return fail('Not a balance ask.', 400);
    if (!node) return json({ balances: {} });
    return json({ balances: evmBalances(tokens.map((t) => t.toLowerCase()), await rpc(node, evmBalanceBatch(owner, tokens.map((t) => t.toLowerCase())))) });
  }
  if (chain.vm === 'svm') {
    if (!isSolanaAddress(owner)) return fail('Not a balance ask.', 400);
    const [lamports, classic, t22] = await Promise.all([
      solana('getBalance', [owner, { commitment: 'confirmed' }]),
      solana('getTokenAccountsByOwner', [owner, { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' }, { encoding: 'jsonParsed', commitment: 'confirmed' }]),
      solana('getTokenAccountsByOwner', [owner, { programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb' }, { encoding: 'jsonParsed', commitment: 'confirmed' }]).catch(() => null),
    ]);
    const all = solanaBalances(lamports, [classic, t22]);
    return json({ balances: Object.fromEntries(tokens.filter((t) => all[t]).map((t) => [t, all[t]])) });
  }
  if (chain.vm === 'hypercore') {
    if (!isEvmAddress(owner)) return fail('Not a balance ask.', 400);
    const infoUrl = networkConfig('mainnet').info;
    const ask = (b: unknown) => rpc(infoUrl, b);
    const [perps, spot, meta] = await Promise.all([ask({ type: 'clearinghouseState', user: owner }), ask({ type: 'spotClearinghouseState', user: owner }), ask({ type: 'spotMeta' })]);
    const decimals = Object.fromEntries(pairs.map(([t, d]) => [t!.toLowerCase(), Number(d)]));
    return json({ balances: hypercoreBalances(perps, spot, meta, decimals) });
  }
  return json({ balances: {} });
}

async function history(params: URLSearchParams) {
  const user = params.get('user') ?? '';
  if (!isEvmAddress(user) && !isSolanaAddress(user)) return fail('Not a wallet.', 400);
  /* Relay's v3 wants its key; without one, v2 while Relay keeps it (retired 24.11.2026). */
  const path = relayKey() ? `/requests/v3?user=${user}&limit=20&includePendingRequests=true` : `/requests/v2?user=${user}&limit=20`;
  const answer = await relay(path);
  if (answer.status >= 400) return fail('Relay did not answer.', 502);
  return json({ items: historyOf(answer.body) });
}

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
async function logo(params: URLSearchParams) {
  const url = logoOf(params.get('u'));
  if (!url) return new NextResponse(null, { status: 404 });
  /* A host of the list may move a picture (GitHub Pages does): followed twice at most, and only to another host of the list. */
  let response: Response | null = null;
  for (let at: string | null = url, hops = 0; at && hops < 3; hops += 1) {
    response = await fetch(at, { redirect: 'manual', signal: AbortSignal.timeout(6_000), headers: { accept: 'image/*' } }).catch(() => null);
    const location = response && response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
    if (!location) break;
    at = logoOf(new URL(location, at).toString());
    response = null;
  }
  const type = response?.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
  const bytes = response?.ok && IMAGE_TYPES.has(type) ? await capped(response, 400_000) : null;
  if (!bytes) return new NextResponse(null, { status: 404, headers: NO_STORE });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      'content-type': type,
      'cache-control': 'public, max-age=86400, s-maxage=604800, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'",
    },
  });
}

const notHere = () => fail('Not found.', 404);

export async function POST(request: NextRequest) {
  if (!BRIDGE) return notHere();
  const op = request.nextUrl.searchParams.get('op');
  if (op !== 'quote' && op !== 'authorize') return notHere();
  if (throttled(request, op)) return json({ error: 'Too many asks. Wait a minute.', code: 'busy' }, 429);
  try {
    return op === 'quote' ? await quote(request) : await authorize(request);
  } catch {
    return fail('Relay did not answer. Try again.', 502);
  }
}

export async function GET(request: NextRequest) {
  if (!BRIDGE) return notHere();
  const params = request.nextUrl.searchParams;
  const op = params.get('op') as Op | null;
  if (!op || !(op in PER_MINUTE) || op === 'quote' || op === 'authorize') return notHere();
  if (throttled(request, op)) return fail('Too many asks. Wait a minute.', 429);
  try {
    switch (op) {
      case 'chains':
        return json({ chains: (await chains()).map(publicChain) }, 200, { 'cache-control': 'public, max-age=60, s-maxage=600' });
      case 'tokens':
        return await tokens(params);
      case 'balances':
        return await balances(params);
      case 'history':
        return await history(params);
      case 'logo':
        return await logo(params);
      case 'status': {
        if (!isRequestId(params.get('id'))) return notHere();
        const answer = await relay(`/intents/status/v3?requestId=${params.get('id')}`);
        return answer.status >= 400 ? fail('Relay did not answer.', 502) : json(parseStatus(answer.body));
      }
      default:
        return notHere();
    }
  } catch {
    return fail('Relay did not answer. Try again.', 502);
  }
}
