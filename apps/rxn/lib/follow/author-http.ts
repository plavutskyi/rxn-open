/**
 * An author's word on their bot's page over plain `Request` and `Response` — the route only calls this, so the tests run
 * it as it is. Every answer is `no-store`. Behind `RXN_ARENA_BOTS`: without it every answer is a 404.
 *
 *   POST /api/follow/bots/author { id, act: 'words', address, signedAt, signature } → { status, act, signedAt, words }
 *   POST /api/follow/bots/author { id, act: 'publish' | 'withdraw', signedAt, signature } → { status }
 *
 * The words to sign are handed only to the author's own wallet (`words`), and only once the wallet proved itself: a
 * fresh signature of `doorWords` — the page's id, the wallet and the moment, nothing the browser does not hold — that
 * recovers the address it names. Never to an address taken on its word. Then: what the page stands at now and the
 * words of the one thing its author can do there — publish it, or take it down.
 *
 * The words are written here again from the listing and `signedAt` (`consent.ts`), never taken from the browser; the
 * signature must recover the bot's author, within ten minutes of `signedAt`. Only then is the word kept — a consent
 * makes the page public, a takedown takes it down at once and keeps it down until a later consent.
 *
 * **Nothing told of the list**: a request not whole (400 `bad-request`) or not fresh (400 `stale`) is refused before any
 * listing is looked up, and an id not listed, a bot of RXN's own and a wallet that is not its author's get one and the
 * same answer (403 `not-author`), after the same one recovery of a signature — so no answer tells which ids are listed.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import type { AuthorStore } from './author-store.ts';
import type { BotListing } from './bots.ts';
import { consentWords, CONSENT_HOST, doorWords, isSignature, pageStatus, signedAtOf, signedFresh, withdrawWords, type Recover } from './consent.ts';

export type AuthorDeps = Readonly<{
  on: boolean;
  bot: (id: string) => BotListing | null;
  store: AuthorStore | null;
  recover: Recover;
  now: number;
}>;

const HEADERS: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Content-Type': 'application/json; charset=utf-8' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: HEADERS });

/** Why the word is refused, as the page says it: `not-found` only while the bots' pages are off. */
export type AuthorRefusal = 'not-found' | 'bad-request' | 'stale' | 'not-author' | 'no-store';

type Body = Readonly<{ id?: unknown; act?: unknown; signedAt?: unknown; signature?: unknown; address?: unknown }>;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const NONE = { consent: null, withdrawn: null } as const;
/** No one's address: the words a signature is recovered over when no listing's are there, so every refusal costs the same. */
const NOBODY = '0x0000000000000000000000000000000000000000';
const notAuthor = () => json(403, { error: 'not-author' satisfies AuthorRefusal });

/** The request's JSON, small, or null. */
async function bodyOf(request: Request): Promise<Body | null> {
  try {
    const text = await request.text();
    const v: unknown = text.length <= 4_096 ? JSON.parse(text) : null;
    return v && typeof v === 'object' ? (v as Body) : null;
  } catch {
    return null;
  }
}

/** The words its author signs now, for the author's own wallet once its door signature proves it: publish it, or — public — take it down. */
async function wordsFor(deps: AuthorDeps, body: Body): Promise<Response> {
  if (typeof body.id !== 'string' || typeof body.address !== 'string' || !ADDRESS.test(body.address) || typeof body.signedAt !== 'string' || !isSignature(body.signature)) return json(400, { error: 'bad-request' satisfies AuthorRefusal });
  if (!signedFresh(body.signedAt, deps.now)) return json(400, { error: 'stale' satisfies AuthorRefusal });
  const address = body.address.toLowerCase();
  const who = await deps.recover(doorWords(CONSENT_HOST, body.id, address, body.signedAt), body.signature).catch(() => null);
  const listing = deps.bot(body.id);
  if (!who || who.toLowerCase() !== address || !listing || listing.author === null || listing.author !== address) return notAuthor();
  const word = deps.store ? await deps.store.word(listing.network, listing.id).catch(() => null) : NONE;
  if (!word) return json(503, { error: 'no-store' satisfies AuthorRefusal });
  const status = await pageStatus(listing, word, deps.recover);
  const act = status === 'public' ? 'withdraw' : 'publish';
  const signedAt = signedAtOf(deps.now);
  const words = act === 'publish' ? consentWords(CONSENT_HOST, listing, signedAt) : withdrawWords(CONSENT_HOST, listing, signedAt);
  return json(200, { status, act, signedAt, words });
}

export async function authorWordRoute(deps: AuthorDeps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { error: 'not-found' satisfies AuthorRefusal });
  const body = await bodyOf(request);
  if (body?.act === 'words') return wordsFor(deps, body);
  if (!body || typeof body.id !== 'string' || (body.act !== 'publish' && body.act !== 'withdraw') || typeof body.signedAt !== 'string' || !isSignature(body.signature)) return json(400, { error: 'bad-request' satisfies AuthorRefusal });
  if (!signedFresh(body.signedAt, deps.now)) return json(400, { error: 'stale' satisfies AuthorRefusal });
  const found = deps.bot(body.id);
  const listing = found && found.author !== null ? found : null;
  /* One recovery whatever is listed: an id not listed costs what a wallet not the author's does. */
  const of = listing ?? { id: body.id, author: NOBODY, account: NOBODY, coin: '', network: 'mainnet' as const };
  const words = body.act === 'publish' ? consentWords(CONSENT_HOST, of, body.signedAt) : withdrawWords(CONSENT_HOST, of, body.signedAt);
  const who = await deps.recover(words, body.signature).catch(() => null);
  if (!listing || !who || who.toLowerCase() !== listing.author) return notAuthor();
  if (!deps.store) return json(503, { error: 'no-store' satisfies AuthorRefusal });
  await deps.store.keep(listing.network, listing.id, body.act === 'publish' ? 'consent' : 'withdrawn', { signedAt: body.signedAt, signature: body.signature });
  /* Where the page stands now, from the store read again — never from what this instance kept a moment ago. */
  return json(200, { status: await pageStatus(listing, await deps.store.word(listing.network, listing.id), deps.recover) });
}
