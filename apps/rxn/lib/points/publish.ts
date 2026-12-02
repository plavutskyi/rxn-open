/**
 * The season's files on rxn.gg: `/points/latest.json` and `/leaderboard/latest.json`, kept in the project's Blob
 * store, and two ways in: the season's round that runs on this site as a scheduled function (which calls
 * `publishFiles` itself), and `POST /api/points/publish` from the scheduled job on GitHub Actions that makes them too
 * (`apps/rxn-points`, `.github/workflows/rxn-points.yml` on branch `main`), kept as a way by hand. No secret is shared
 * for that door: the job proves who it is with the token GitHub signs for each run (OIDC), and this checks GitHub's
 * signature, that the run is that workflow of that repository on `main`, and that the token was minted for rxn.gg. A run
 * of any other branch, pull request, fork or repository is refused.
 *
 * What is published is checked as the pages read it (`parseView`, `parseBoards`): a file the page would not show is
 * refused, so is a simulation (rules `…-sim`), so is a week older than the one already published — a replayed
 * request cannot turn the season back — and so is the same week under another version of the points rules than the one
 * it is published under: two rounds that count by different versions (a run by hand on GitHub Actions under s1.1 after
 * the site's round moved to s1.2, or the other way) cannot write over each other's week. A later week may come under
 * another version — that is how a season moves to new rules — but only the version this deployment counts by
 * (`rules-switch.ts`, the same two settings its own round reads): a run on GitHub Actions whose repository variable was
 * left behind cannot be first to publish a new week under the old rules and shut the site's own week out until the next.
 * The same week again, under the rules it is kept under, is taken whatever the deployment says. Pure but for the store and
 * the keys it is handed.
 */

import { parseBoards } from '../leaderboard/view.ts';
import { REPOSITORY, REPOSITORY_ID } from './repository.ts';
import { parseView } from './view.ts';

export { REPOSITORY, REPOSITORY_ID };

export const ISSUER = 'https://token.actions.githubusercontent.com';
export const JWKS_URL = `${ISSUER}/.well-known/jwks`;
/** What the job asks GitHub to put in `aud`. */
export const AUDIENCE = 'https://rxn.gg';
/** The workflow that runs the round, from branch `main`, as GitHub names a called workflow — called by `rxn-points-schedule.yml` or by hand there. */
export const WORKFLOW = `${REPOSITORY}/.github/workflows/rxn-points.yml@refs/heads/main`;

/** The two files, where the pages read them and where the store keeps them. */
export const FILES = { points: 'points/latest.json', leaderboard: 'leaderboard/latest.json' } as const;
export type FileName = keyof typeof FILES;

export type Jwk = Readonly<{ kid?: string; kty?: string; n?: string; e?: string; alg?: string }>;

/** Where the files are kept: the Blob store on Vercel, a folder on a person's machine (`blob.ts`). */
export interface PublishedStore {
  read(path: string): Promise<string | null>;
  write(path: string, body: string): Promise<void>;
}

const LEEWAY_S = 60;
/** Under the 4.5 MB a Vercel function takes: a points row is ~70 bytes, so this is tens of thousands of wallets. */
const MAX_BODY = 4 * 1024 * 1024;

const b64url = (s: string): Uint8Array => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const jsonOf = (part: string): Record<string, unknown> | null => {
  try {
    const v = JSON.parse(new TextDecoder().decode(b64url(part)));
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/**
 * Who signed the token, if GitHub did for this job: null, or the reason it is refused. `keys(fresh)` gives GitHub's keys —
 * cached, or `fresh` when the token names a key the cache does not have (GitHub turns its keys over). `workflow` — whose
 * job it must be: the points' round, or another of RXN's scheduled jobs (the partners' week, `lib/partners/http.ts`).
 */
export async function refusalOf(token: string, keys: (fresh: boolean) => Promise<readonly Jwk[]>, nowMs: number, workflow: string = WORKFLOW): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return 'not a token';
  const header = jsonOf(parts[0]);
  const claims = jsonOf(parts[1]);
  if (!header || !claims) return 'not a token';
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return 'not signed RS256';
  let key = (await keys(false)).find((k) => k.kid === header.kid);
  if (!key) key = (await keys(true)).find((k) => k.kid === header.kid);
  if (!key || key.kty !== 'RSA' || !key.n || !key.e) return 'not signed by a key of GitHub';
  const signed = await crypto.subtle
    .importKey('jwk', { kty: 'RSA', n: key.n, e: key.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    .then((k) => crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, b64url(parts[2]) as BufferSource, new TextEncoder().encode(`${parts[0]}.${parts[1]}`)))
    .catch(() => false);
  if (!signed) return 'signature does not hold';
  const now = Math.floor(nowMs / 1000);
  if (claims.iss !== ISSUER) return 'not issued by GitHub Actions';
  if (claims.aud !== AUDIENCE) return 'not minted for rxn.gg';
  if (typeof claims.exp !== 'number' || claims.exp + LEEWAY_S < now) return 'expired';
  if (typeof claims.nbf === 'number' && claims.nbf - LEEWAY_S > now) return 'not valid yet';
  if (typeof claims.iat === 'number' && claims.iat - LEEWAY_S > now) return 'issued in the future';
  if (claims.repository !== REPOSITORY || String(claims.repository_id) !== REPOSITORY_ID) return 'another repository';
  if (claims.job_workflow_ref !== workflow) return 'another workflow or branch';
  return null;
}

/** GitHub's keys, kept for an hour; fetched again at once when asked `fresh`, at most once a minute. */
export function githubKeys(fetcher: typeof fetch = fetch, clock: () => number = Date.now): (fresh: boolean) => Promise<readonly Jwk[]> {
  let kept: { at: number; keys: readonly Jwk[] } | null = null;
  return async (fresh) => {
    const age = kept ? clock() - kept.at : Infinity;
    if (kept && age < (fresh ? 60_000 : 3_600_000)) return kept.keys;
    const response = await fetcher(JWKS_URL, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`GitHub keys: HTTP ${response.status}`);
    const body = (await response.json()) as { keys?: Jwk[] };
    kept = { at: clock(), keys: Array.isArray(body.keys) ? body.keys : [] };
    return kept.keys;
  };
}

const simulated = (rules: unknown) => typeof rules !== 'string' || rules.endsWith('-sim');

/** A file as the page reads it and fit to publish: `[season, week]`, or why not. */
export function checkFile(name: FileName, raw: unknown): Readonly<{ season: number; week: number }> | string {
  const v = raw as Record<string, unknown> | null;
  if (name === 'points') {
    const view = parseView(raw);
    if (!view) return 'not a snapshot the page reads';
    if (simulated(v?.rules)) return 'a simulation is never published';
    return { season: view.season, week: view.week };
  }
  const boards = parseBoards(raw);
  if (!boards) return 'not boards the page reads';
  if (simulated(v?.rules) || simulated(v?.points)) return 'a simulation is never published';
  return { season: boards.season, week: boards.week };
}

/** The points rules a file was counted by: the snapshot's `rules`, the boards' `points` (their own `rules` are the boards'). */
const rulesOf = (name: FileName, raw: unknown): string | null => {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)[name === 'points' ? 'rules' : 'points'] : null;
  return typeof v === 'string' ? v : null;
};

/** The file kept: its season, week and points rules, or null. */
const keptOf = (name: FileName, raw: string | null): Readonly<{ season: number; week: number; rules: string | null }> | null => {
  try {
    const v = raw ? (JSON.parse(raw) as { season?: unknown; week?: unknown }) : null;
    return v && typeof v.season === 'number' && typeof v.week === 'number' ? { season: v.season, week: v.week, rules: rulesOf(name, v) } : null;
  } catch {
    return null;
  }
};

/**
 * `store`, `keys`, `now`; and `rules` — the version this deployment counts by (`pointsRulesOf(process.env)`), or null when
 * its settings name none: then no new week is taken at all.
 */
export type PublishDeps = Readonly<{ store: PublishedStore | null; keys: (fresh: boolean) => Promise<readonly Jwk[]>; now: number; rules: string | null }>;

export type PublishPlan = Readonly<{ name: FileName; season: number; week: number; text: string; same: boolean }>;
export type Publish = Readonly<{ ok: true; plan: readonly PublishPlan[] }> | Readonly<{ ok: false; status: 409 | 422; error: string }>;

/**
 * The files to publish, each checked as the page reads it and against the week already published, before any is written:
 * both or neither. A file the same as the one kept is not written again; the same week under other points rules is not
 * written at all; and with `rules` given, a week newer than the one kept (or the first) only under those rules — null, none.
 * The one rule of both doors — the scheduled job's token here, and the season's round that runs on this site.
 */
export async function publishFiles(store: PublishedStore, files: Readonly<Partial<Record<FileName, unknown>>>, opts: Readonly<{ rules?: string | null }> = {}): Promise<Publish> {
  const plan: PublishPlan[] = [];
  for (const name of (['points', 'leaderboard'] as const).filter((n) => files[n] != null)) {
    const raw = files[name];
    const ok = checkFile(name, raw);
    if (typeof ok === 'string') return { ok: false, status: 422, error: `${name}: ${ok}.` };
    const kept = await store.read(FILES[name]);
    const now = keptOf(name, kept);
    if (now && (now.season > ok.season || (now.season === ok.season && now.week > ok.week))) return { ok: false, status: 409, error: `${name}: week ${ok.week} is older than the published week ${now.week}.` };
    const rules = rulesOf(name, raw);
    if (now && now.season === ok.season && now.week === ok.week && now.rules !== null && now.rules !== rules) {
      return { ok: false, status: 409, error: `${name}: week ${ok.week} is published under rules ${now.rules}, not ${rules ?? 'none'} — a week is not written over under other rules.` };
    }
    const fresh = !now || now.season < ok.season || (now.season === ok.season && now.week < ok.week);
    if (fresh && opts.rules !== undefined && rules !== opts.rules) {
      const counts = opts.rules === null ? 'counts by no rules (its RXN_POINTS_RULES or RXN_POINTS_CAP names none)' : `counts by rules ${opts.rules}`;
      return { ok: false, status: 409, error: `${name}: week ${ok.week} is new under rules ${rules ?? 'none'}, and this deployment ${counts} — a new week is taken only under the rules it counts by.` };
    }
    const text = `${JSON.stringify(raw)}\n`;
    plan.push({ name, text, same: kept === text, ...ok });
  }
  for (const p of plan) if (!p.same) await store.write(FILES[p.name], p.text);
  return { ok: true, plan };
}

const answer = (status: number, body: unknown) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * `POST {"points": <latest.json>, "boards": <latest.json>}` with `Authorization: Bearer <GitHub's token for the run>`; or
 * `{"check": true}`, which writes nothing and says whether the run's token is taken.
 */
export async function publishRoute(deps: PublishDeps, request: Request): Promise<Response> {
  if (!deps.store) return answer(404, { error: 'No store: BLOB_READ_WRITE_TOKEN.' });
  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return answer(401, { error: 'A GitHub Actions token is needed.' });
  const why = await refusalOf(token, deps.keys, deps.now).catch((e: unknown) => `keys not read: ${(e as Error).message}`);
  if (why) return answer(403, { error: `Refused: ${why}.` });
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return answer(413, { error: 'Too large.' });
  const text = await request.text();
  if (text.length > MAX_BODY) return answer(413, { error: 'Too large.' });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return answer(400, { error: 'Not JSON.' });
  }
  const given = (['points', 'leaderboard'] as const).filter((n) => body?.[n === 'points' ? 'points' : 'boards'] != null);
  // Before the first week is scored the job asks only whether its files would be taken: the token is checked, nothing written.
  if (!given.length && body?.check === true) return answer(200, { checked: true });
  if (!given.length) return answer(400, { error: 'Nothing to publish.' });

  const published = await publishFiles(deps.store, Object.fromEntries(given.map((n) => [n, body[n === 'points' ? 'points' : 'boards']])), { rules: deps.rules });
  if (!published.ok) return answer(published.status, { error: published.error });
  return answer(200, Object.fromEntries(published.plan.map((p) => [p.name, { season: p.season, week: p.week }])));
}

/**
 * `GET /points/latest.json` and `/leaderboard/latest.json`: the kept file, or 204 with nothing — the page then shows the
 * season as it stands. Nothing published yet is no error, so no browser reports one.
 */
export async function fileRoute(store: PublishedStore | null, name: FileName): Promise<Response> {
  let text: string | null = null;
  try {
    text = store ? await store.read(FILES[name]) : null;
  } catch {
    // The store down is not «nothing published»: not kept, so the edge serves its last good copy (stale-while-revalidate).
    return Response.json({ error: 'The store did not answer.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  // A minute in the browser, five at the edge: a new week shows within minutes of the Monday run.
  const cache = { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600' };
  if (text === null) return new Response(null, { status: 204, headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' } });
  return new Response(text, { status: 200, headers: { ...cache, 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
}
