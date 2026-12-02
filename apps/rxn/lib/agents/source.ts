/**
 * «Open code» on an agent: its creator signs where its code is — a public repository and the commit — and RXN
 * checks once, at the source, what can be checked there. Each new commit a creator signs is a version of the agent; the
 * words of the agent (its listing) never change.
 *
 * - **The file.** RXN's server reads `rxn-agent.json` at the root of that very commit, the way anyone without a key can,
 *   and it must name this agent and this creator's wallet. A file is there only if the repository is public and GitHub
 *   knows the commit — but GitHub keeps a fork's objects with the original's and serves a fork's commit under the
 *   original's name too (`raw.githubusercontent.com/<original>/<a fork's commit>/…` answers 200). So a file alone says
 *   nothing about who put it there: anyone can fork a well-known repository and commit a file naming their own agent.
 * - **Its place.** So, only when the file names this agent and this wallet, RXN's server asks GitHub's API to compare the
 *   repository's default branch with the commit (`compare/HEAD...<commit>`): only `behind` or `identical` — the commit is
 *   in that branch's history — counts, and anything else is `outside`. A commit only on another branch is `outside` too:
 *   merge it, sign again.
 * - **The branch's own file.** A commit in that history still says nothing about the branch today: a pull request of two
 *   commits — one adds a file naming someone's agent and wallet, the next takes it out — shows no file in its diff, and
 *   merged with a merge commit it leaves the first in the history of a well-known repository. So, once the commit is
 *   there, RXN's server reads `rxn-agent.json` at the tip of the default branch too
 *   (`raw.githubusercontent.com/<owner>/<name>/HEAD/…`), and it must name the same agent and wallet; if it is not there or
 *   names others, the version is `dropped`. Then the mark says: this commit is public, in the history of the
 *   repository's default branch, and the file — at the commit and on that branch when it was checked — ties it to this
 *   agent and this wallet: whoever can push to that branch keeps it so.
 * - **GitHub's limit.** Its API answers a caller without a key 60 times an hour, and Vercel's addresses are shared. RXN
 *   asks only after the creator's signature and only when the file matched, keeps each answer (`SourceCache`), and once
 *   GitHub says the limit is spent asks nothing until it resets: the version is kept `limited` and its page says so —
 *   never «Checked». With a key (`GITHUB_TOKEN`, set on the deployment) GitHub answers 5,000 times
 *   an hour; the key goes to `api.github.com` only, never with a file read: a file is read as anyone without a key
 *   reads it, so a private repository is never «open code».
 * - **What is not checked.** That a run used this code. An order on Hyperliquid carries the agent's tag (`tag.ts`), never
 *   which program placed it, and a run is the person's own program on their own computer. The page says so beside the mark.
 * - **Where.** GitHub only for now: `github.com/<owner>/<name>`, read at `raw.githubusercontent.com` and
 *   `api.github.com`. A commit is its full 40-character hash — a branch or a tag moves, a hash does not (only the
 *   branch's own file is read at `HEAD`, and only to see that it still says the same).
 *
 * Pure but for `checkSource`, which takes its `fetch` and keeps GitHub's answers in a `SourceCache` (one per server
 * process unless it is handed one). Relative imports only: `node --test` imports this module directly.
 */

import { isCode } from '../partners/code.ts';

export const SOURCE = {
  /** The file at the commit's root that ties the repository to an agent and its creator's wallet. */
  file: 'rxn-agent.json',
  /** The only host read for now. */
  host: 'github.com',
  /** Versions kept for one agent: a creator signs a new commit at most this many times. */
  maxVersions: 20,
  /** How long RXN's server waits for each answer of the source, and the most of the file it reads. */
  timeoutMs: 5_000,
  maxBytes: 4_096,
  /** The most of GitHub's comparison it reads: a commit in the branch's history has a short one, with no commits or files. */
  maxPlaceBytes: 65_536,
  /** How long an answer on a commit's place is kept: one in the default branch's history stays there; one outside may be merged soon. */
  inMs: 24 * 3_600_000,
  outMs: 5 * 60_000,
  /** When GitHub's limit is spent and it names no moment it resets: how long nothing is asked; and the longest wait. */
  limitedMs: 15 * 60_000,
  maxLimitedMs: 3_600_000,
  /** Answers on commits' places one server process keeps at most. */
  cacheSize: 500,
} as const;

export type Repo = Readonly<{ owner: string; name: string }>;

/** What RXN's server found at the commit, in one word. Only `matches` is «Checked». */
export type SourceCheck =
  /** The file at the commit and the one on the default branch's tip name this agent and this wallet, and the commit is in that branch's history. */
  | 'matches'
  /** The file is there, but names another agent or another wallet — or is not the file. */
  | 'mismatch'
  /** Nothing at that address: the repository is private, moved or gone, GitHub knows no such commit for it, or the file is not at its root. */
  | 'missing'
  /** The file names this agent and this wallet, but the commit is not in the default branch's history: another branch, or a fork's. */
  | 'outside'
  /** The commit is in the default branch's history and its file names this agent and this wallet, but the file on that branch's tip is gone or names others. */
  | 'dropped'
  /** GitHub's limit for RXN's server was spent: the commit was not checked. */
  | 'limited'
  /** The source did not answer: nothing was checked. */
  | 'unread';

export const SOURCE_CHECKS: readonly SourceCheck[] = ['matches', 'mismatch', 'missing', 'outside', 'dropped', 'limited', 'unread'];

/** A version of an agent's code: where, which commit, when its creator signed it, and what the check found. */
export type Version = Readonly<{
  /** `github.com/<owner>/<name>`. */
  repo: string;
  /** The full commit hash, lower case. */
  commit: string;
  /** When its creator first signed this commit. */
  at: number;
  check: SourceCheck;
  /** When it was last checked: signing the same commit again checks it again. */
  checkedAt: number;
}>;

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

/** A repository as a creator writes it — `github.com/owner/name`, with `https://`, `www.`, `.git` or a last `/` or not — or null. */
export function repoOf(text: unknown): Repo | null {
  if (typeof text !== 'string' || text.length > 200) return null;
  const m = /^(?:https:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(text.trim());
  if (!m) return null;
  const [, owner, name] = m;
  if (!OWNER.test(owner) || !NAME.test(name) || name === '.' || name === '..' || name.endsWith('.git')) return null;
  return { owner, name };
}

/** The repository as RXN keeps and signs it: `github.com/<owner>/<name>`. */
export const repoKey = (r: Repo): string => `${SOURCE.host}/${r.owner}/${r.name}`;

/** A commit as a creator writes it — its full hash — or null. */
export function commitOf(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const t = text.trim().toLowerCase();
  return /^[0-9a-f]{40}$/.test(t) ? t : null;
}

/** The pages a person opens: the repository, and its files at that commit. */
export const repoUrl = (repo: string): string => `https://${repo}`;
export const commitUrl = (repo: string, commit: string): string => `https://${repo}/tree/${commit}`;
/** The short hash a page shows. */
export const shortCommit = (commit: string): string => commit.slice(0, 7);

/** Where RXN's server reads the file: the commit's own copy, which no later push changes. */
export function rawUrlOf(repo: string, commit: string): string | null {
  const r = repoOf(repo);
  const c = commitOf(commit);
  return r && c ? `https://raw.githubusercontent.com/${r.owner}/${r.name}/${c}/${SOURCE.file}` : null;
}

/** Where RXN's server reads the file as the repository's default branch has it now: its tip, `HEAD`. */
export function headUrlOf(repo: string): string | null {
  const r = repoOf(repo);
  return r ? `https://raw.githubusercontent.com/${r.owner}/${r.name}/HEAD/${SOURCE.file}` : null;
}

/**
 * Where RXN's server asks whether the commit is in the history of the repository's default branch: GitHub's comparison
 * of the branch (`HEAD`) with the commit, one commit a page (the list is not what is read).
 */
export function placeUrlOf(repo: string, commit: string): string | null {
  const r = repoOf(repo);
  const c = commitOf(commit);
  return r && c ? `https://api.github.com/repos/${r.owner}/${r.name}/compare/HEAD...${c}?per_page=1` : null;
}

/** The file's words: `{ "agent": "<id>", "creator": "0x…" }`, or null when it is not that. */
export function manifestOf(text: string): Readonly<{ agent: string; creator: string }> | null {
  if (text.length > SOURCE.maxBytes) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { agent, creator } = raw as Record<string, unknown>;
  if (!isCode(agent) || typeof creator !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(creator.trim())) return null;
  return { agent, creator: creator.trim().toLowerCase() };
}

/** What an answer from the source says about this agent and this wallet: the file alone, before its place is asked. */
export function checkOf(status: number, body: string | null, agent: string, creator: string): SourceCheck {
  if (status === 404 || status === 410 || (status >= 300 && status < 400)) return 'missing';
  if (status === 429) return 'limited';
  if (status !== 200 || body === null) return status === 200 ? 'mismatch' : 'unread';
  const said = manifestOf(body);
  return said && said.agent === agent && said.creator === creator.toLowerCase() ? 'matches' : 'mismatch';
}

/**
 * What the file on the default branch's tip says, once the commit's own file matched: `matches` when it names the same
 * agent and wallet; `dropped` when it is not there (404, a redirect), names others or is not the file; GitHub's limit and
 * no answer as such.
 */
export function headOf(status: number, body: string | null, agent: string, creator: string): SourceCheck {
  const said = checkOf(status, body, agent, creator);
  return said === 'mismatch' || said === 'missing' ? 'dropped' : said;
}

/** A commit's place, as GitHub's comparison of the default branch with it says: `in` its history, `out`, or not said. */
export type Place = 'in' | 'out' | 'limited' | 'unread';

/**
 * What GitHub's comparison says: the commit is in the default branch's history only when the branch is `behind` it or
 * `identical` to it. `ahead` or `diverged` — another branch, or a fork's commit GitHub serves under this name — and a
 * commit it does not know (404, 422) are `out`; so is an answer too long to be one of those two (null). Anything else
 * says nothing.
 */
export function placeOf(status: number, body: string | null): 'in' | 'out' | 'unread' {
  if (status === 404 || status === 422 || (status >= 300 && status < 400)) return 'out';
  if (status !== 200) return 'unread';
  if (body === null) return 'out';
  try {
    const said = (JSON.parse(body) as { status?: unknown } | null)?.status;
    if (said === 'behind' || said === 'identical') return 'in';
    return said === 'ahead' || said === 'diverged' ? 'out' : 'unread';
  } catch {
    return 'unread';
  }
}

/** Whether GitHub's answer says its limit for this caller is spent: 429, or 403 with the limit's headers or words. */
export function limitedBy(status: number, headers: Headers, body: string | null): boolean {
  if (status === 429) return true;
  if (status !== 403) return false;
  return headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after') || /rate limit/i.test(body ?? '');
}

/** Until when nothing is asked of GitHub: the moment it names (`retry-after`, `x-ratelimit-reset`), within an hour. */
export function resetOf(headers: Headers, now: number): number {
  const retry = Number(headers.get('retry-after') ?? Number.NaN);
  const reset = Number(headers.get('x-ratelimit-reset') ?? Number.NaN);
  const at = Number.isFinite(retry) && retry >= 0 ? now + retry * 1_000 : Number.isFinite(reset) && reset > 0 ? reset * 1_000 : now + SOURCE.limitedMs;
  return Math.min(Math.max(at, now + 60_000), now + SOURCE.maxLimitedMs);
}

/** What one server process keeps of GitHub's answers: each commit's place, and until when its limit is spent. */
export type SourceCache = {
  places: Map<string, Readonly<{ place: 'in' | 'out'; until: number }>>;
  limitedUntil: number;
};

export const sourceCache = (): SourceCache => ({ places: new Map(), limitedUntil: 0 });

/** The server process's own: a warm instance asks GitHub once for a commit, and not at all while its limit is spent. */
const SHARED: SourceCache = sourceCache();

/** GitHub's names are one whatever their letters: `Octocat/Hello-World` is `octocat/hello-world`. */
const placeKey = (repo: string, commit: string): string => `${repo.toLowerCase()}@${commit}`;

function keep(cache: SourceCache, key: string, place: 'in' | 'out', now: number): void {
  cache.places.delete(key);
  while (cache.places.size >= SOURCE.cacheSize) cache.places.delete(cache.places.keys().next().value as string);
  cache.places.set(key, { place, until: now + (place === 'in' ? SOURCE.inMs : SOURCE.outMs) });
}

/**
 * An answer's body as text, read as it comes and dropped the moment it passes `max` bytes: then null. A body cut off on
 * the way (the clock, the network) throws, as `fetch` does: that is not an answer.
 */
export async function textUpTo(response: Response, max: number): Promise<string | null> {
  const length = Number(response.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(length) && length > max) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(all);
}

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

const ASK = { method: 'GET', redirect: 'manual', credentials: 'omit', cache: 'no-store' } as const;

/**
 * The file at an address — the commit's (`checkOf`) or the branch's tip (`headOf`): `matches`, or what is wrong with it.
 * Never with a key: only what anyone without one can read.
 */
async function fileCheck(fetcher: Fetcher, url: string, agent: string, creator: string, said: typeof checkOf = checkOf): Promise<SourceCheck> {
  try {
    const response = await fetcher(url, { ...ASK, headers: { Accept: 'application/json, text/plain' }, signal: AbortSignal.timeout(SOURCE.timeoutMs) });
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined);
      return said(response.status, null, agent, creator);
    }
    // Longer than the file can be (null): not the file.
    return said(200, await textUpTo(response, SOURCE.maxBytes), agent, creator);
  } catch {
    return 'unread';
  }
}

/** GitHub's key for its API as the deployment has it (`GITHUB_TOKEN`), or null: none set, or not a token's characters. */
export function tokenOf(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const t = text.trim();
  return /^[A-Za-z0-9_]{20,255}$/.test(t) ? t : null;
}

/** The commit's place: kept, or asked of GitHub's API — with the deployment's key if it has one — and not asked while its limit is spent. */
async function placeAt(fetcher: Fetcher, url: string, key: string, now: number, cache: SourceCache, token: string | null): Promise<Place> {
  const kept = cache.places.get(key);
  if (kept && kept.until > now) return kept.place;
  if (cache.limitedUntil > now) return 'limited';
  try {
    const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'rxn.gg' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetcher(url, { ...ASK, headers, signal: AbortSignal.timeout(SOURCE.timeoutMs) });
    const body = await textUpTo(response, SOURCE.maxPlaceBytes);
    if (limitedBy(response.status, response.headers, body)) {
      cache.limitedUntil = resetOf(response.headers, now);
      return 'limited';
    }
    // This answer stands; the next would be refused.
    if (response.headers.get('x-ratelimit-remaining') === '0') cache.limitedUntil = resetOf(response.headers, now);
    const place = placeOf(response.status, body);
    if (place !== 'unread') keep(cache, key, place, now);
    return place;
  } catch {
    return 'unread';
  }
}

/**
 * RXN's server checks a commit once a creator has signed it: the commit's `rxn-agent.json` first (no key, no cookie, no
 * redirect followed — a moved repository is signed under its new name — at most `SOURCE.maxBytes`, within
 * `SOURCE.timeoutMs`); only when it names this agent and this wallet, whether the commit is in the history of the
 * repository's default branch (`placeUrlOf`, with `token` if the deployment has one); and only then the file on that
 * branch's tip (`headUrlOf`, read as the commit's is), which must name them too. Never throws.
 */
export async function checkSource(fetcher: Fetcher, repo: string, commit: string, agent: string, creator: string, options: Readonly<{ now?: number; cache?: SourceCache; token?: string | null }> = {}): Promise<SourceCheck> {
  const url = rawUrlOf(repo, commit);
  const place = placeUrlOf(repo, commit);
  const head = headUrlOf(repo);
  if (!url || !place || !head) return 'missing';
  const file = await fileCheck(fetcher, url, agent, creator);
  if (file !== 'matches') return file;
  const at = await placeAt(fetcher, place, placeKey(repo, commitOf(commit)!), options.now ?? Date.now(), options.cache ?? SHARED, tokenOf(options.token));
  if (at !== 'in') return at === 'out' ? 'outside' : at;
  return fileCheck(fetcher, head, agent, creator, headOf);
}

/** The versions as the store keeps them, oldest first; anything that is not one is left out. */
export function versionsOf(raw: unknown): Version[] {
  if (!Array.isArray(raw)) return [];
  const out: Version[] = [];
  for (const v of raw) {
    if (!v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    const repo = repoOf(r.repo);
    const commit = commitOf(r.commit);
    if (!repo || !commit || repoKey(repo) !== r.repo) continue;
    if (typeof r.at !== 'number' || !Number.isFinite(r.at) || typeof r.checkedAt !== 'number' || !Number.isFinite(r.checkedAt)) continue;
    if (!SOURCE_CHECKS.includes(r.check as SourceCheck)) continue;
    out.push({ repo: r.repo, commit, at: r.at, check: r.check as SourceCheck, checkedAt: r.checkedAt });
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * The versions with one more signed: the same repository and commit again is checked again in place (its first moment
 * stays); a new one goes last. Null when the agent has `SOURCE.maxVersions` already.
 */
export function withVersion(kept: readonly Version[], next: Version): Version[] | null {
  const at = kept.findIndex((v) => v.repo === next.repo && v.commit === next.commit);
  if (at >= 0) return kept.map((v, i) => (i === at ? { ...v, check: next.check, checkedAt: next.checkedAt } : v));
  if (kept.length >= SOURCE.maxVersions) return null;
  return [...kept, next];
}

/** The version a moment falls in — the last signed at or before it — or null before the first. */
export function versionAt(versions: readonly Version[], at: number): Version | null {
  let found: Version | null = null;
  for (const v of versions) if (v.at <= at) found = v;
  return found;
}

/**
 * Runs signed while each version was the latest its creator had signed (by the moment each run was signed), and the
 * runs signed before any. What a run's program was, nobody can see: this is only when it was signed.
 */
export function runsByVersion(versions: readonly Version[], runs: readonly Readonly<{ from: number }>[]): Readonly<{ before: number; each: readonly number[] }> {
  const each = versions.map(() => 0);
  let before = 0;
  for (const r of runs) {
    const v = versionAt(versions, r.from);
    if (v) each[versions.indexOf(v)] += 1;
    else before += 1;
  }
  return { before, each };
}

/** The mark an agent carries: its latest version, and whether that one was found to match. */
export function openCodeOf(versions: readonly Version[]): Readonly<{ latest: Version; matches: boolean }> | null {
  const latest = versions[versions.length - 1];
  return latest ? { latest, matches: latest.check === 'matches' } : null;
}
