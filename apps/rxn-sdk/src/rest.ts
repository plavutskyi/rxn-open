/**
 * RXN's public REST at rxn.gg/v1 — read only, no key — as typed calls. Every operation of RXN's OpenAPI document is a
 * method of the same name (`getMarket`, `sizeForRisk`, `createWebhook`, …), taking its path and query parameters in one
 * object and answering the document's own type (`openapi.ts`, generated). The client adds nothing to an answer: the
 * numbers in it are RXN's, worked out on RXN's server.
 *
 * - **Failures in words:** a status that is not the operation's own is an `RxnApiError` with RXN's words (`error`), the
 *   status, and when to ask again (`retryInSeconds`, from `Retry-After` or the answer).
 * - **Limits said:** the last answer's `RateLimit-*` headers are kept (`rateLimit()`); with `retries`, a 429 or a 503 is
 *   asked again after the wait RXN names (at most `maxWaitS` seconds), never sooner.
 * - **Webhooks:** `createWebhook` is the one call that sends a body; the calls on a subscription carry its secret as
 *   `Authorization: Bearer …` and nothing else does.
 */

import { OPERATIONS, type OperationId, type Operations } from './openapi.ts';

export const DEFAULT_BASE_URL = 'https://rxn.gg/v1';

export type RestOptions = Readonly<{
  /** Where the API is: `https://rxn.gg/v1` unless said. */
  baseUrl?: string;
  /** A `fetch` of your own — a proxy, a recorder, a test. */
  fetch?: typeof globalThis.fetch;
  /** Headers every request carries (never a key: the API takes none). */
  headers?: Readonly<Record<string, string>>;
  /** How long one request may take; 15 s unless said. */
  timeoutMs?: number;
  /** How many times a 429 or 503 is asked again, after the wait RXN names; 0 unless said. */
  retries?: number;
  /** The longest wait a retry takes; past it the error is thrown. 30 s unless said. */
  maxWaitS?: number;
}>;

export type RateLimit = Readonly<{ limit: number | null; remaining: number | null; resetSeconds: number | null; policy: string | null }>;

/** An answer that is not the operation's own: RXN's words, the status, and when to ask again. */
export class RxnApiError extends Error {
  readonly status: number;
  readonly operation: OperationId;
  readonly retryInSeconds: number | null;
  readonly body: unknown;
  constructor(operation: OperationId, status: number, message: string, retryInSeconds: number | null, body: unknown) {
    super(message);
    this.name = 'RxnApiError';
    this.operation = operation;
    this.status = status;
    this.retryInSeconds = retryInSeconds;
    this.body = body;
  }
}

type Params<Id extends OperationId> = Operations[Id]['params'];
type Answer<Id extends OperationId> = Operations[Id]['answer'];
/** An operation as a method: its parameters may be left out when none is required. */
type Method<Id extends OperationId> = Record<string, never> extends Params<Id> ? (params?: Params<Id>) => Promise<Answer<Id>> : (params: Params<Id>) => Promise<Answer<Id>>;

export type RxnRest = { readonly [Id in OperationId]: Method<Id> } & Readonly<{
  /** Any operation by its id. */
  call<Id extends OperationId>(id: Id, params: Params<Id>): Promise<Answer<Id>>;
  /** What the last answer said of the limit. */
  rateLimit(): RateLimit | null;
  readonly baseUrl: string;
}>;

const wholeOf = (text: string | null): number | null => (text !== null && /^\d+$/.test(text.trim()) ? Number(text.trim()) : null);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A query value as the API reads it: a number as written, `true`/`false`, text as it is. */
function textOf(value: unknown): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('a parameter is not a finite number');
    return String(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return value;
  throw new TypeError('a parameter is not a number, a boolean or text');
}

export function createRest(options: RestOptions = {}): RxnRest {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const retries = Math.max(0, Math.floor(options.retries ?? 0));
  const maxWaitS = options.maxWaitS ?? 30;
  let last: RateLimit | null = null;

  function requestOf(id: OperationId, params: Readonly<Record<string, unknown>>): Readonly<{ url: string; init: RequestInit }> {
    const op = OPERATIONS[id];
    let path: string = op.path;
    for (const name of op.pathParams) {
      const value = params[name];
      if (value === undefined || value === null || value === '') throw new TypeError(`${id}: ${name} is required`);
      path = path.replace(`{${name}}`, encodeURIComponent(textOf(value)));
    }
    const query = new URLSearchParams();
    for (const name of op.query) if (params[name] !== undefined && params[name] !== null) query.set(name, textOf(params[name]));
    const known = new Set<string>([...op.pathParams, ...op.query, ...(op.body ? ['body'] : []), ...(op.secret ? ['secret'] : [])]);
    for (const name of Object.keys(params)) if (!known.has(name)) throw new TypeError(`${id}: ${name} is not one of its parameters`);
    const headers: Record<string, string> = { accept: 'application/json', ...(options.headers ?? {}) };
    if (op.secret) {
      if (typeof params.secret !== 'string' || !params.secret) throw new TypeError(`${id}: the subscription's secret is required`);
      headers.authorization = `Bearer ${params.secret}`;
    }
    let body: string | undefined;
    if (op.body) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(params.body);
    }
    const search = query.toString();
    return { url: `${baseUrl}${path}${search ? `?${search}` : ''}`, init: { method: op.method, headers, ...(body !== undefined ? { body } : {}) } };
  }

  async function call<Id extends OperationId>(id: Id, params: Params<Id>): Promise<Answer<Id>> {
    const op = OPERATIONS[id];
    const { url, init } = requestOf(id, (params ?? {}) as Readonly<Record<string, unknown>>);
    for (let attempt = 0; ; attempt++) {
      const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      last = {
        limit: wholeOf(response.headers.get('ratelimit-limit')),
        remaining: wholeOf(response.headers.get('ratelimit-remaining')),
        resetSeconds: wholeOf(response.headers.get('ratelimit-reset')),
        policy: response.headers.get('ratelimit-policy'),
      };
      if (response.status === op.status) {
        if (response.status === 204) return null as Answer<Id>;
        return (await response.json()) as Answer<Id>;
      }
      const text = await response.text().catch(() => '');
      let body: unknown = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = text;
      }
      const words = body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string' ? (body as { error: string }).error : `${id} answered ${response.status}`;
      const said = body && typeof body === 'object' ? (body as { retryInSeconds?: unknown }).retryInSeconds : undefined;
      const wait = wholeOf(response.headers.get('retry-after')) ?? (typeof said === 'number' && Number.isInteger(said) ? said : null);
      if ((response.status === 429 || response.status === 503) && attempt < retries && wait !== null && wait <= maxWaitS) {
        await sleep(wait * 1000);
        continue;
      }
      throw new RxnApiError(id, response.status, words, wait, body);
    }
  }

  const methods = Object.fromEntries((Object.keys(OPERATIONS) as OperationId[]).map((id) => [id, (params?: unknown) => call(id, (params ?? {}) as never)]));
  return { ...methods, call, rateLimit: () => last, baseUrl } as RxnRest;
}
