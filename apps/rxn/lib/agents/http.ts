/**
 * The agent market's answers over plain `Request` and `Response` — the route only calls these, so the tests
 * run them as they are. Every answer is `no-store`.
 *
 *   GET  /api/agents?id=<id>     → { open, agent } — what RXN's MCP loads to run an agent (`RXN_MCP_AGENT`): its number,
 *                                   its strategy, its limits
 *   POST /api/agents  { step: 'prepare', kind, agent, address, … }  → { message, address, nonce, issuedAt } to sign
 *   POST /api/agents  { kind, agent, address, nonce, issuedAt, signature, … }
 *        publish → { agent } · run → { run } · view → the creator's own agents and money · withdraw → { agent }
 *        · code → { agent, versions }
 *
 * A run is taken only for an agent that trades and was not withdrawn — by its creator, or by itself in the Demo
 * league (`selfWithdrawnAt`: kept in the store the first time it is seen; while the league cannot tell and no
 * word of it is fresh — or the store cannot say and no board of this hour does — no run is taken and no words are
 * prepared for one: 503 `league` while it may tell again, 409 `history` once a candle the agent's record needs is no
 * longer to be had); a withdraw only from the agent's own creator, open market or not. A code — the
 * repository and commit of an agent's code — only from its own creator,
 * only in a build with the creators' pages (`RXN_CREATORS`), open market or not: RXN's server reads the commit's
 * `rxn-agent.json` once and, when it names this agent and this wallet, asks GitHub whether the commit is in the history
 * of the repository's default branch and reads the file on that branch's tip too (`source.ts`); it keeps the version
 * with what it found. A publish and a run are taken only while the deployment opens the market (`RXN_AGENT_MARKET=open`), only from this
 * site's own page and only with the wallet's signature over the words the server wrote (`sign.ts`); tries are counted per
 * caller and for everyone before the signature is looked at. A creator's money goes only to the wallet that signs for it.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, randomBytes } from 'node:crypto';
import { booksOf, type Statement } from '../partners/books.ts';
import type { PartnerStore } from '../partners/store.ts';
import { HOUSE, houseOf } from './house.ts';
import { AGENT_ARENA } from '../network.ts';
import { recordsOf, type AgentLine, type AgentRecord } from './ledger.ts';
import { canonicalOf, draftOf, modeOf, type Draft, type Listing, type ProblemCode } from './listing.ts';
import { getT } from '../../i18n/server.ts';
import { AGENT, HIDDEN_AGENTS } from './rules.ts';
import { askOf, freshAt, messageOf, signedOf, type Ask } from './sign.ts';
import { checkSource, SOURCE, type Fetcher, type SourceCache } from './source.ts';
import type { AgentStore } from './store.ts';
import { HistoryGone, STALE_MS, type LeagueWord } from './demo.ts';
import { leagueHour } from '../../engine/demo-league.ts';

export type Recover = (message: string, signature: `0x${string}`) => Promise<string | null>;

export type Deps = Readonly<{
  store: AgentStore | null;
  /** The partners' store: the statements the results and shares are kept in, and the operator's payouts. */
  partners: PartnerStore | null;
  open: boolean;
  recover: Recover;
  checksum: (address: string) => string;
  now: number;
  onVercel: boolean;
  /** Whether the build has the creators' pages (`RXN_CREATORS`): only then is a code taken. */
  creators?: boolean;
  /** How RXN's server reads a commit's `rxn-agent.json` and asks GitHub its place; the platform's own `fetch` unless a test says otherwise. */
  source?: Fetcher;
  /** What GitHub said about commits' places, and until when its limit is spent; the server process's own unless a test hands one. */
  sourceCache?: SourceCache;
  /**
   * GitHub's key for its API (`GITHUB_TOKEN`), if the operator set one: 5,000 answers an hour instead of 60 from a shared
   * address. Only `api.github.com` is sent it; files are read without it.
   */
  githubToken?: string | null;
  /**
   * What the Demo league says now of one of RXN's own agents (`lib/agents/demo.ts` `selfWithdrawal`): when it
   * withdrew itself — it fell its drawdown ceiling, or lost its budget — or that it trades on, at the hour of the board
   * that says it; null — it is not in the league. A throw: the league cannot tell — not read, or no replay of the agent
   * (`HistoryGone`: a candle its record needs is no longer to be had). None — a build without the league: nothing
   * withdraws itself. A withdrawal is kept in the store and read from there ever after; «trades on» is kept with its hour
   * (`selfWithdrawnAt`).
   */
  selfWithdrawal?: (id: string) => Promise<LeagueWord | null>;
  /** How long a run's words and signature wait for the league's word (`LEAGUE_WAIT_MS` unless a test says otherwise). */
  leagueWaitMs?: number;
}>;

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });

const WINDOW_MS = 10 * 60_000;

export const LIMITS = { sign: { caller: 30, all: 6_000 }, read: { caller: 240, all: 60_000 } } as const;

const callerKey = (request: Request, onVercel: boolean): string => createHash('sha256').update(onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here').digest('hex').slice(0, 32);

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

async function allowed(store: AgentStore, kind: keyof typeof LIMITS, caller: string, now: number): Promise<boolean> {
  const limit = LIMITS[kind];
  if (!(await store.hit(`${kind}:${caller}`, limit.caller, WINDOW_MS, now))) return false;
  return store.hit(`${kind}:all`, limit.all, WINDOW_MS, now);
}

/**
 * A refusal is a code and its numbers (`agents.errors`): the page says it in its own language; `error` carries the English
 * words for a caller with no page (RXN's MCP, a script).
 */
type Code = 'closed' | 'bad' | 'stale' | 'signer' | 'taken' | 'tooMany' | 'unknown' | 'runs' | 'busy' | 'withdrawn' | 'league' | 'history' | 'notYours' | ProblemCode;
const english = getT('en', 'agents');
/**
 * The creators' own refusals: their words are the `creators` dictionary's — a code signed by a wallet that did
 * not publish the agent is `notYours` in the creators' words (signing its code), not the market's (withdrawing it).
 */
const englishCreators = getT('en', 'creators');
const refuse = (status: number, code: Code, values?: Readonly<Record<string, number>>, extra: Readonly<Record<string, unknown>> = {}) =>
  json(status, { error: english(`errors.${code}`, values), code, ...(values ? { values } : {}), ...extra });

const refuseCode = (status: number, code: 'versions' | 'notYours', values?: Readonly<Record<string, number>>) => json(status, { error: englishCreators(`errors.${code}`, values), code, ...(values ? { values } : {}) });

/** The digest a publish's words carry: 16 hex of what the agent says, in one fixed order. */
export const digestOf = (draft: Draft): string => createHash('sha256').update(canonicalOf(draft)).digest('hex').slice(0, 16);

/**
 * The house shelf this build shows (`house.ts` `houseOf`): as it was, or — in a build with the arena — to the
 * house plan, from the moment the store keeps (without a store: now).
 */
export async function houseShelf(store: AgentStore | null, arenaOn: boolean = AGENT_ARENA, now: number = Date.now()): Promise<readonly Listing[]> {
  if (!arenaOn) return HOUSE;
  return houseOf(true, store ? await store.planAt(now).catch(() => now) : now);
}

/** An agent anyone can see: the house shelf, then what creators published — never one the operator took down. */
export async function visibleListings(store: AgentStore | null): Promise<readonly Listing[]> {
  const [house, published] = await Promise.all([houseShelf(store), store ? store.listings().catch(() => [] as readonly Listing[]) : []]);
  return [...house, ...published].filter((l) => !HIDDEN_AGENTS.includes(l.id));
}

export async function visibleListing(store: AgentStore | null, id: string): Promise<Listing | null> {
  if (HIDDEN_AGENTS.includes(id)) return null;
  return (await houseShelf(store)).find((l) => l.id === id) ?? (store ? await store.listing(id).catch(() => null) : null);
}

/**
 * The agents the operator took down: their words are gone from rxn.gg, their record is not — the page and the
 * shelf's «Withdrawn» keep what their runs did, under their address only.
 */
export async function removedListings(store: AgentStore | null): Promise<readonly Listing[]> {
  if (!HIDDEN_AGENTS.length) return [];
  const house = await houseShelf(store);
  const found = await Promise.all(HIDDEN_AGENTS.map(async (id) => house.find((l) => l.id === id) ?? (store ? await store.listing(id).catch(() => null) : null)));
  return found.filter((l): l is Listing => l !== null);
}

/** Why a run of this agent is not taken: it was withdrawn, or it places no orders. */
const notRunnable = (l: Listing): Code | null => (l.withdrawnAt !== undefined ? 'withdrawn' : modeOf(l) !== 'trade' ? 'mode' : null);

/**
 * One of RXN's own agents in the Demo league: when it withdrew itself, null — it did not, `unread` — nothing can
 * tell just now, `gone` — nothing can tell any more: a candle its record needs is no longer to be had.
 */
export type SelfWithdrawal = number | null | 'unread' | 'gone';

/**
 * The longest a run's words or its signature wait for the league's word: a cold read of Hyperliquid can take longer.
 * Past it the league cannot tell this time; its read goes on and the next ask has it.
 */
export const LEAGUE_WAIT_MS = 5_000;

/**
 * What `GET /api/agents?id=` waits for the league: nothing past what the instance already has. It refuses nothing — runs
 * already signed go on either way — so it says what the store keeps and what a board in hand says, and RXN's MCP never
 * waits on a cold read of Hyperliquid for it.
 */
export const READ_WAIT_MS = 0;

/**
 * How old a word of the league may be and still stand for it: the same as a board standing in for one Hyperliquid would
 * not give (`lib/agents/demo.ts` `STALE_MS`), so a warm instance and a cold one say the same.
 */
export const WORD_MS = STALE_MS;

/** The league's word on `id`, or a throw past `ms`. */
async function withinWait(ask: (id: string) => Promise<LeagueWord | null>, id: string, ms: number): Promise<LeagueWord | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('the Demo league did not answer in time')), ms);
  });
  try {
    return await Promise.race([Promise.resolve().then(() => ask(id)), late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * When one of RXN's own agents withdrew itself in the Demo league, one rule on every instance, warm or cold:
 *
 * 1. The store first: a withdrawal seen once, anywhere, is kept there, so no later read of the league — one that fails,
 *    or one whose history no longer reaches back — puts the agent on the market again.
 * 2. Else the league now, within `waitMs`: a withdrawal is kept at once; «trades on» from a board at most `WORD_MS` old
 *    is kept with the board's hour.
 * 3. Else — the league cannot tell (not read, no replay of the agent, no word in time) — the latest «trades on» any
 *    instance kept, while it is at most `WORD_MS` old; with none, `unread` — or `gone`, when the league was read and has
 *    no replay of it because a candle its record needs is no longer to be had (`HistoryGone`): no read later tells.
 *
 * A read of the store that fails is not «never withdrew»: another instance may have kept the withdrawal since the
 * last word this one can find. Then a withdrawal on the league's board still stands, but «trades on» only from the board
 * of this very hour (`leagueHour`): no instance can have kept a withdrawal that board does not show. A board standing in
 * for it, or a word any instance kept, may be from before one — `unread`.
 *
 * A creator's agent is never asked: only its creator's signature withdraws it.
 */
export async function selfWithdrawnAt(deps: Pick<Deps, 'store' | 'selfWithdrawal' | 'leagueWaitMs' | 'now'>, listing: Listing, waitMs: number = deps.leagueWaitMs ?? LEAGUE_WAIT_MS): Promise<SelfWithdrawal> {
  if (listing.creator !== null || !deps.selfWithdrawal) return null;
  const { store } = deps;
  const id = listing.id;
  const hour = leagueHour(deps.now);
  const fresh = (at: number) => hour - at <= WORD_MS;
  let unsure = false;
  const kept = store
    ? await Promise.resolve()
        .then(() => store.selfWithdrawn(id))
        .catch(() => {
          unsure = true;
          return null;
        })
    : null;
  if (kept !== null) return kept;
  const word = await withinWait(deps.selfWithdrawal, id, waitMs).catch((error: unknown): 'unread' | 'gone' => (error instanceof HistoryGone ? 'gone' : 'unread'));
  if (word === null) return null;
  if (typeof word === 'object') {
    if (word.withdrawnAt !== null) {
      const at = word.withdrawnAt;
      return store ? store.keepSelfWithdrawn(id, at).catch(() => at) : at;
    }
    if (unsure ? word.at === hour : fresh(word.at)) {
      if (store) await Promise.resolve().then(() => store.keepSelfChecked(id, word.at)).catch(() => undefined);
      return null;
    }
  }
  const refusal = word === 'gone' ? 'gone' : 'unread';
  if (unsure) return refusal;
  const checked = store ? await Promise.resolve().then(() => store.selfChecked(id)).catch(() => null) : null;
  return checked !== null && fresh(checked) ? null : refusal;
}

/** The listing as the market says it: one of RXN's own that withdrew itself carries when, as a creator's withdrawn one does. */
const asSeen = (l: Listing, self: SelfWithdrawal): Listing => (typeof self === 'number' && l.withdrawnAt === undefined ? { ...l, withdrawnAt: Math.max(self, l.at) } : l);

/**
 * Whether a run of this agent is taken, the same at the words to sign and at the signature: withdrawn — by its creator or
 * by itself (409), placing no orders (409), or the league that cannot tell whether it withdrew itself, with no fresh word
 * of it kept: just now (503, `league` — asked again, it may), or any more, a candle its record needs no longer to be had
 * (409, `history`).
 */
async function runCheck(deps: Deps, l: Listing): Promise<Response | null> {
  const why = notRunnable(l);
  if (why) return refuse(409, why);
  const self = await selfWithdrawnAt(deps, l);
  if (self === 'unread') return refuse(503, 'league');
  if (self === 'gone') return refuse(409, 'history');
  return notRunnable(asSeen(l, self)) ? refuse(409, 'withdrawn') : null;
}

/** The weeks kept, oldest first, as the records and the passport read them. */
export const weeksOf = (statements: readonly Statement[]): readonly Readonly<{ start: string; end: string; lines: readonly AgentLine[] }>[] =>
  [...statements].sort((a, b) => (a.week.label < b.week.label ? -1 : 1)).map((s) => ({ start: s.week.start, end: s.week.end, lines: s.agents ?? [] }));

/** Each agent's record from the statements kept. */
export async function recordsFrom(partners: PartnerStore | null): Promise<ReadonlyMap<string, AgentRecord>> {
  if (!partners) return new Map();
  return recordsOf(weeksOf(await partners.statements().catch(() => [] as readonly Statement[])));
}

/** What the MCP needs to run an agent: no creator's money, nothing private. */
const publicOf = (l: Listing) => ({ id: l.id, n: l.n, name: l.name, pitch: l.pitch, strategy: l.strategy, markets: l.markets, maxLeverage: l.maxLeverage, lossUsd: l.lossUsd, days: l.days, house: l.creator === null, mode: modeOf(l), withdrawnAt: l.withdrawnAt ?? null });

async function bodyOf(request: Request, max = 4_096): Promise<unknown> {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return null;
  if (!(Number(request.headers.get('content-length') ?? Number.NaN) <= max)) return null;
  const text = await request.text().catch(() => '');
  if (!text || text.length > max) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** `GET /api/agents?id=<id>`: one agent to run. */
export async function readRoute(deps: Deps, request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (deps.store && !(await allowed(deps.store, 'read', callerKey(request, deps.onVercel), deps.now))) return refuse(429, 'busy');
  const listing = /^[a-z0-9-]{3,20}$/.test(id) ? await visibleListing(deps.store, id) : null;
  if (!listing) return refuse(404, 'unknown', undefined, { open: deps.open });
  // One that places no orders has nothing for an agent key to run. A withdrawn one still loads: runs already
  // signed go on until they end; a new one is not signed, so its fills are counted for nobody. One of RXN's own that
  // withdrew itself says when — from the store once seen, or a board in hand — never waiting on a read.
  if (modeOf(listing) !== 'trade') return refuse(409, 'mode', undefined, { open: deps.open });
  return json(200, { open: deps.open, agent: publicOf(asSeen(listing, await selfWithdrawnAt(deps, listing, READ_WAIT_MS))) });
}

/** A creator's own page: their agents with their records, and what this wallet is owed and was paid — partners' share with it, one debt. */
async function mineOf(deps: Deps, address: string): Promise<Response> {
  const mine = (await visibleListings(deps.store)).filter((l) => l.creator === address);
  const [statements, payouts, counts, code] = await Promise.all([
    deps.partners ? deps.partners.statements().catch(() => [] as readonly Statement[]) : [],
    deps.partners ? deps.partners.payouts().catch(() => []) : [],
    deps.store ? deps.store.runCounts().catch(() => new Map<string, number>()) : new Map<string, number>(),
    // The versions of each one's code, where the build has the creators' pages.
    deps.store && deps.creators ? deps.store.versions(mine.map((l) => l.id)).catch(() => new Map()) : new Map(),
  ]);
  const records = recordsOf(weeksOf(statements));
  const row = booksOf(statements, payouts, deps.now).rows.find((r) => r.partner === address) ?? null;
  return json(200, {
    open: deps.open,
    agents: mine.map((l) => ({ ...publicOf(l), runs: counts.get(l.id) ?? 0, record: records.get(l.id) ?? null, ...(deps.creators ? { versions: code.get(l.id) ?? [] } : {}) })),
    earnedMicro: mine.reduce((a, l) => a + (records.get(l.id)?.earnedMicro ?? 0), 0),
    wallet: row ? { earnedMicro: row.earnedMicro, paidMicro: row.paidMicro, owedMicro: row.owedMicro } : null,
  });
}

/** `POST /api/agents`: the words to sign; then a publish, a run or a view, each with the wallet's signature. */
export async function signRoute(deps: Deps, request: Request): Promise<Response> {
  const { store } = deps;
  if (!store) return refuse(404, 'closed');
  if (!fromPage(request)) return refuse(403, 'bad');
  if (!(await allowed(store, 'sign', callerKey(request, deps.onVercel), deps.now))) return refuse(429, 'busy');
  const body = await bodyOf(request);
  const host = new URL(request.url).host;
  const kind = (body as { kind?: unknown } | null)?.kind;
  // A creator sees their own, withdraws their own and signs their own code whether the market takes new ones or not.
  if (kind !== 'view' && kind !== 'withdraw' && kind !== 'code' && !deps.open) return refuse(404, 'closed');
  if (kind === 'code' && !deps.creators) return refuse(404, 'closed');

  // A publish signs the digest of the draft it sends; the server makes the digest itself, both times.
  let draft: Draft | null = null;
  if (kind === 'publish') {
    const parsed = draftOf((body as { draft?: unknown } | null)?.draft);
    if ('problem' in parsed) return refuse(400, parsed.problem.code, parsed.problem.values);
    draft = parsed.draft;
  }
  const withDigest = draft ? { ...(body as object), agent: draft.id, digest: digestOf(draft) } : body;

  if ((body as { step?: unknown } | null)?.step === 'prepare') {
    const ask: Ask | null = askOf(withDigest);
    if (!ask) return refuse(400, 'bad');
    // The same check as the signature's: a person never signs a run that would be refused.
    if (ask.kind === 'run') {
      const listing = await visibleListing(store, ask.agent);
      if (!listing) return refuse(404, 'unknown');
      const refused = await runCheck(deps, listing);
      if (refused) return refused;
    }
    if (ask.kind === 'withdraw' && (await store.listing(ask.agent).catch(() => null))?.creator !== ask.address.toLowerCase()) return refuse(403, 'notYours');
    if (ask.kind === 'code' && (HIDDEN_AGENTS.includes(ask.agent) || (await store.listing(ask.agent).catch(() => null))?.creator !== ask.address.toLowerCase())) return refuseCode(403, 'notYours');
    const signed = { ...ask, address: deps.checksum(ask.address), host, nonce: randomBytes(8).toString('hex'), issuedAt: new Date(deps.now).toISOString() };
    return json(200, { message: messageOf(signed), address: signed.address, nonce: signed.nonce, issuedAt: signed.issuedAt });
  }

  const sent = signedOf(withDigest, host);
  const signature = (body as { signature?: unknown } | null)?.signature;
  if (!sent || typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return refuse(400, 'bad');
  if (!freshAt(sent, deps.now)) return refuse(400, 'stale');
  const signed = { ...sent, address: deps.checksum(sent.address) };
  const signer = await deps.recover(messageOf(signed), signature as `0x${string}`).catch(() => null);
  const address = signed.address.toLowerCase();
  if (!signer || signer.toLowerCase() !== address) return refuse(400, 'signer');

  if (signed.kind === 'view') return mineOf(deps, address);
  if (signed.kind === 'withdraw') {
    const result = await store.withdrawAgent(signed.agent, address, deps.now);
    return result.ok ? json(200, { agent: publicOf(result.listing) }) : refuse(403, 'notYours');
  }
  if (signed.kind === 'code') {
    const listing = HIDDEN_AGENTS.includes(signed.agent) ? null : await store.listing(signed.agent).catch(() => null);
    if (!listing || listing.creator !== address) return refuseCode(403, 'notYours');
    // Read once, at the source, after the signature: a caller who has not signed sends RXN's server nowhere.
    const check = await checkSource(deps.source ?? fetch, signed.repo!, signed.commit!, listing.id, address, { now: deps.now, cache: deps.sourceCache, token: deps.githubToken });
    const result = await store.declare(listing.id, address, { repo: signed.repo!, commit: signed.commit!, at: deps.now, check, checkedAt: deps.now });
    if (!result.ok) return result.why === 'too-many' ? refuseCode(409, 'versions', { n: SOURCE.maxVersions }) : refuseCode(403, 'notYours');
    return json(200, { agent: publicOf(listing), versions: result.versions });
  }
  if (signed.kind === 'publish') {
    const result = await store.publish(draft!, address, deps.now);
    if (!result.ok) return (result.why === 'taken' ? refuse(409, 'taken') : refuse(409, 'tooMany', { n: AGENT.perCreator }));
    return json(200, { agent: publicOf(result.listing) });
  }
  const listing = await visibleListing(store, signed.agent);
  if (!listing) return refuse(404, 'unknown');
  const refused = await runCheck(deps, listing);
  if (refused) return refused;
  // The run counts from when the wallet signed, for the days it signed — the words said so.
  const from = Date.parse(signed.issuedAt);
  const run = { agent: listing.id, account: address, lossUsd: signed.lossUsd!, from, until: from + signed.days! * 86_400_000 };
  if (!(await store.run(run))) return refuse(409, 'runs');
  return json(200, { run, agent: publicOf(listing) });
}
