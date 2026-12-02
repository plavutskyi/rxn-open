import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { agentRunsOf, creatorAddressOf, creatorPath, creatorWeeksOf } from './creator.ts';
import { signRoute } from './http.ts';
import { draftOf, SITE_PAGES_UNDER_AGENTS } from './listing.ts';
import { askOf, messageOf } from './sign.ts';
import { checkOf, checkSource, commitOf, headOf, headUrlOf, limitedBy, manifestOf, openCodeOf, placeOf, placeUrlOf, rawUrlOf, repoKey, repoOf, resetOf, runsByVersion, SOURCE, SOURCE_CHECKS, sourceCache, textUpTo, tokenOf, versionAt, versionsOf, withVersion } from './source.ts';
import { memoryAgentStore } from './store.ts';
import { memoryPartnerStore } from '../partners/store.ts';
import { checksum, recoverSigner } from '../partners/recover.ts';

/**
 * The open-code mark and the creator's page. A creator signs a public repository and a commit; RXN reads that
 * commit's `rxn-agent.json` once and, when it names the agent and the wallet, asks GitHub whether the commit is in the
 * history of the repository's default branch — GitHub serves a fork's commits under the original's name too — and reads
 * the file on that branch's tip, which must say the same — a merged pull request keeps a commit whose file the next one
 * took out; it keeps what it found; the page adds up the statements' own lines, never a share of its own.
 */

const DAY = 86_400_000;
const M = 1_000_000;
const SHA = '3f9c2b7e1a0d4c6b8e2f5a7d9c1b3e5f7a9c0d2e';
const SHA2 = '8d41e0c3b5a7f9e2d4c6b8a0f1e3d5c7b9a1e3f5';
const C = '0x' + 'c'.repeat(40);

describe('where the code is: a GitHub repository and a full commit hash', () => {
  it('takes a repository as people write it, and keeps it one way', () => {
    for (const text of ['github.com/basis-lab/basis-sniper', 'https://github.com/basis-lab/basis-sniper', 'https://www.github.com/basis-lab/basis-sniper.git', ' github.com/basis-lab/basis-sniper/ ']) {
      assert.equal(repoKey(repoOf(text)), 'github.com/basis-lab/basis-sniper', text);
    }
    for (const text of ['', 'basis-lab/basis-sniper', 'gitlab.com/a/b', 'http://github.com/a/b', 'github.com/a', 'github.com/a/b/tree/main', 'github.com/-a/b', 'github.com/a--/b', 'github.com/a/..', 'github.com/a/b c', 'https://github.com.evil.io/a/b', 42, null]) {
      assert.equal(repoOf(text), null, String(text));
    }
  });

  it('takes a commit by its whole hash only: a branch or a tag moves', () => {
    assert.equal(commitOf(SHA.toUpperCase()), SHA);
    for (const text of ['main', SHA.slice(0, 7), `${SHA}0`, 'z'.repeat(40), '']) assert.equal(commitOf(text), null, text);
  });

  it('reads the commit’s own copy of the file, at the repository’s root — and the default branch’s, at its tip', () => {
    assert.equal(rawUrlOf('github.com/basis-lab/basis-sniper', SHA), `https://raw.githubusercontent.com/basis-lab/basis-sniper/${SHA}/rxn-agent.json`);
    assert.equal(rawUrlOf('github.com/basis-lab/basis-sniper', 'main'), null);
    assert.equal(headUrlOf('github.com/basis-lab/basis-sniper'), 'https://raw.githubusercontent.com/basis-lab/basis-sniper/HEAD/rxn-agent.json');
    assert.equal(headUrlOf('gitlab.com/a/b'), null);
    assert.equal(SOURCE.file, 'rxn-agent.json');
  });

  it('asks GitHub to compare the default branch with the commit, a page of one', () => {
    assert.equal(placeUrlOf('github.com/basis-lab/basis-sniper', SHA), `https://api.github.com/repos/basis-lab/basis-sniper/compare/HEAD...${SHA}?per_page=1`);
    assert.equal(placeUrlOf('github.com/basis-lab/basis-sniper', 'main'), null);
    assert.equal(placeUrlOf('gitlab.com/a/b', SHA), null);
  });
});

describe('what RXN can check at the source', () => {
  const file = JSON.stringify({ agent: 'basis-sniper', creator: C.toUpperCase().replace('0X', '0x') });

  it('the file names the agent and the wallet, or it does not match', () => {
    assert.deepEqual(manifestOf(file), { agent: 'basis-sniper', creator: C });
    assert.equal(manifestOf('{"agent":"x"}'), null);
    assert.equal(manifestOf('not json'), null);
    assert.equal(manifestOf(' '.repeat(SOURCE.maxBytes + 1)), null);
    assert.equal(checkOf(200, file, 'basis-sniper', C), 'matches');
    assert.equal(checkOf(200, file, 'gold-hours', C), 'mismatch', 'another agent');
    assert.equal(checkOf(200, file, 'basis-sniper', '0x' + 'd'.repeat(40)), 'mismatch', 'another wallet');
    assert.equal(checkOf(200, 'hello', 'basis-sniper', C), 'mismatch', 'not the file');
  });

  it('the agent template’s rxn-agent.json is the file RXN reads (apps/rxn-agent-template)', () => {
    const text = readFileSync(new URL('../../../rxn-agent-template/rxn-agent.json', import.meta.url), 'utf8');
    assert.deepEqual(manifestOf(text), { agent: 'your-agent-id', creator: '0x' + '0'.repeat(40) });
    assert.equal(checkOf(200, text, 'your-agent-id', '0x' + '0'.repeat(40)), 'matches');
  });

  it('nothing there is «not found»; GitHub’s limit is said as such; no answer is «not checked» — never a guess', () => {
    for (const status of [404, 410, 301, 302]) assert.equal(checkOf(status, null, 'basis-sniper', C), 'missing', String(status));
    assert.equal(checkOf(429, null, 'basis-sniper', C), 'limited');
    for (const status of [403, 500, 503]) assert.equal(checkOf(status, null, 'basis-sniper', C), 'unread', String(status));
    assert.equal(checkOf(200, null, 'basis-sniper', C), 'mismatch', 'longer than the file can be');
    assert.deepEqual(SOURCE_CHECKS, ['matches', 'mismatch', 'missing', 'outside', 'dropped', 'limited', 'unread']);
  });

  it('asks without a key or a cookie, follows no redirect, and never throws', async () => {
    const asked = [];
    const fetcher = async (url, init) => {
      asked.push({ url, init });
      return url.startsWith('https://api.github.com/') ? Response.json({ status: 'behind', ahead_by: 0, behind_by: 3, total_commits: 0 }) : new Response(file, { status: 200 });
    };
    assert.equal(await checkSource(fetcher, 'github.com/basis-lab/basis-sniper', SHA, 'basis-sniper', C, { cache: sourceCache() }), 'matches');
    assert.deepEqual(asked.map((a) => a.url), [`https://raw.githubusercontent.com/basis-lab/basis-sniper/${SHA}/rxn-agent.json`, `https://api.github.com/repos/basis-lab/basis-sniper/compare/HEAD...${SHA}?per_page=1`, 'https://raw.githubusercontent.com/basis-lab/basis-sniper/HEAD/rxn-agent.json']);
    for (const { init } of asked) {
      assert.equal(init.redirect, 'manual');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.headers.Authorization, undefined);
      assert.equal(init.headers.Cookie, undefined);
    }
    assert.equal(asked[1].init.headers.Accept, 'application/vnd.github+json');
    assert.ok(asked[1].init.headers['User-Agent'], 'GitHub’s API answers no caller without a name');
    assert.equal(await checkSource(async () => Promise.reject(new Error('down')), 'github.com/a/b', SHA, 'basis-sniper', C, { cache: sourceCache() }), 'unread');
    assert.equal(await checkSource(async () => new Response('x'.repeat(9), { status: 200, headers: { 'content-length': String(SOURCE.maxBytes + 1) } }), 'github.com/a/b', SHA, 'basis-sniper', C, { cache: sourceCache() }), 'mismatch', 'too big to be the file');
    assert.equal(await checkSource(fetcher, 'github.com/a/b', 'main', 'basis-sniper', C), 'missing', 'no commit: nothing asked');
    assert.equal(asked.length, 3);
  });

  it('reads an answer as it comes and stops at SOURCE.maxBytes — the rest is never pulled', async () => {
    let pulled = 0;
    const endless = () => new ReadableStream({ pull(controller) { pulled += 1; controller.enqueue(new Uint8Array(1_024).fill(0x20)); } });
    assert.equal(await textUpTo(new Response(endless()), SOURCE.maxBytes), null);
    assert.ok(pulled <= SOURCE.maxBytes / 1_024 + 2, `pulled ${pulled} KB`);
    pulled = 0;
    assert.equal(await checkSource(async () => new Response(endless(), { status: 200 }), 'github.com/a/b', SHA, 'basis-sniper', C, { cache: sourceCache() }), 'mismatch', 'longer than the file: not the file');
    assert.ok(pulled <= SOURCE.maxBytes / 1_024 + 2, `pulled ${pulled} KB`);
    assert.equal(await textUpTo(new Response(file), SOURCE.maxBytes), file);
    assert.equal(await textUpTo(new Response('ї'.repeat(2_048)), SOURCE.maxBytes), 'ї'.repeat(2_048), 'bytes, not letters: 4 096 of them');
    assert.equal(await textUpTo(new Response('ї'.repeat(2_049)), SOURCE.maxBytes), null);
    const cut = new ReadableStream({ pull(controller) { controller.error(new Error('timeout')); } });
    assert.equal(await checkSource(async () => new Response(cut, { status: 200 }), 'github.com/a/b', SHA, 'basis-sniper', C, { cache: sourceCache() }), 'unread', 'cut off on the way: not read');
  });
});

/**
 * GitHub keeps a fork's objects with the original's, so `raw.githubusercontent.com/<original>/<a fork's commit>/…` answers
 * 200: commit `4b068dff…` is only in the fork `thizisdee/Hello-World`, yet `octocat/Hello-World/4b068dff…/Test.java` is
 * served. Anyone could fork a well-known repository, commit a file naming their own agent and sign the original's name.
 * Recorded answers below: the raw file as GitHub serves it, and the comparison's fields as GitHub's API writes them.
 */
describe('a fork’s commit under the original’s name is never «Checked»', () => {
  const FORK = '4b068dff0d3d042d85b02a59ef73c63857de0bb4';
  const ORIGINAL = 'github.com/octocat/Hello-World';
  const W = '0x' + 'a'.repeat(40);
  const file = JSON.stringify({ agent: 'basis-sniper', creator: W });
  const compare = (status, ahead, behind) => Response.json({ url: 'https://api.github.com/repos/octocat/Hello-World/compare/HEAD...x', status, ahead_by: ahead, behind_by: behind, total_commits: ahead, commits: [], files: [] });
  const github = (place, raw = () => new Response(file, { status: 200 })) => {
    const asked = [];
    const fetch = async (url, init) => {
      asked.push(url);
      return url.startsWith('https://api.github.com/') ? place(url, init) : raw(url, init);
    };
    return { asked, fetch };
  };
  const check = (gh, cache = sourceCache(), now = 0, repo = ORIGINAL, commit = FORK) => checkSource(gh.fetch, repo, commit, 'basis-sniper', W, { cache, now });

  it('the file is served under the original’s name, but the commit is not in its default branch: «outside»', async () => {
    const gh = github(() => compare('diverged', 1, 7));
    assert.equal(await check(gh), 'outside');
    assert.deepEqual(gh.asked, [`https://raw.githubusercontent.com/octocat/Hello-World/${FORK}/rxn-agent.json`, `https://api.github.com/repos/octocat/Hello-World/compare/HEAD...${FORK}?per_page=1`]);
    assert.equal(await check(github(() => compare('ahead', 1, 0))), 'outside', 'a commit ahead of the branch: another branch, or a fork');
    assert.equal(await check(github(() => new Response('{"message":"Not Found"}', { status: 404 }))), 'outside', 'a commit GitHub does not know for it');
    assert.equal(await check(github(() => new Response('{"message":"No common ancestor"}', { status: 422 }))), 'outside');
    assert.equal(await check(github(() => new Response('{}'.padEnd(SOURCE.maxPlaceBytes + 10, ' '), { status: 200 }))), 'outside', 'too long to be a commit in its history');
  });

  it('only a commit in the default branch’s history matches: «behind» or «identical»', async () => {
    assert.equal(await check(github(() => compare('behind', 0, 17))), 'matches');
    assert.equal(await check(github(() => compare('identical', 0, 0))), 'matches');
    assert.equal(await check(github(() => Response.json({ message: 'odd' }))), 'unread', 'an answer that says neither');
    assert.equal(await check(github(() => new Response('oops', { status: 502 }))), 'unread');
    assert.equal(placeOf(200, '{"status":"behind"}'), 'in');
    assert.equal(placeOf(200, 'not json'), 'unread');
    assert.equal(placeOf(301, null), 'out');
  });

  it('GitHub is asked only when the file names this agent and this wallet', async () => {
    const other = github(() => compare('behind', 0, 1), () => new Response(JSON.stringify({ agent: 'gold-hours', creator: W })));
    assert.equal(await check(other), 'mismatch');
    const gone = github(() => compare('behind', 0, 1), () => new Response('Not Found', { status: 404 }));
    assert.equal(await check(gone), 'missing');
    assert.deepEqual([other.asked.length, gone.asked.length], [1, 1]);
  });

  it('an answer is kept: a commit in the branch’s history for a day, one outside for minutes', async () => {
    const cache = sourceCache();
    const inside = github(() => compare('behind', 0, 2));
    assert.equal(await check(inside, cache, 0), 'matches');
    assert.equal(await check(inside, cache, SOURCE.inMs - 1, 'github.com/OctoCat/hello-world'), 'matches', 'GitHub’s names, whatever their letters');
    assert.equal(inside.asked.filter((u) => u.includes('api.github.com')).length, 1, 'asked once');
    assert.equal(inside.asked.length, 5, 'the commit’s file and the branch’s are read every time: they name the agent and the wallet');
    await check(inside, cache, SOURCE.inMs + 1);
    assert.equal(inside.asked.filter((u) => u.includes('api.github.com')).length, 2, 'a day on: asked again');
    const outside = github(() => compare('diverged', 1, 1));
    const c2 = sourceCache();
    await check(outside, c2, 0);
    await check(outside, c2, SOURCE.outMs - 1);
    await check(outside, c2, SOURCE.outMs + 1);
    assert.equal(outside.asked.filter((u) => u.includes('api.github.com')).length, 2, 'merged and signed again: asked again minutes on');
    const many = sourceCache();
    for (let i = 0; i < SOURCE.cacheSize + 20; i += 1) await checkSource(inside.fetch, ORIGINAL, i.toString(16).padStart(40, '0'), 'basis-sniper', W, { cache: many, now: 0 });
    assert.equal(many.places.size, SOURCE.cacheSize, 'one server process keeps so many, the oldest dropped');
  });

  it('GitHub’s limit spent: «limited», said plainly — and nothing asked of it until it resets', async () => {
    const reset = 1_800; // seconds since 1970, as GitHub writes it
    const spent = () => new Response('{"message":"API rate limit exceeded for 76.76.21.21."}', { status: 403, headers: { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } });
    const cache = sourceCache();
    const gh = github(spent);
    assert.equal(await check(gh, cache, 1_000_000), 'limited');
    assert.equal(cache.limitedUntil, reset * 1_000);
    assert.equal(await check(gh, cache, 1_000_000 + 60_000), 'limited');
    assert.equal(gh.asked.filter((u) => u.includes('api.github.com')).length, 1, 'not asked again before it resets');
    const after = github(() => compare('behind', 0, 1));
    assert.equal(await check(after, cache, reset * 1_000 + 1), 'matches', 'once it resets, asked again');
    // The last answer before the limit stands; the next is not asked.
    const last = sourceCache();
    const lastOne = github(() => Response.json({ status: 'diverged' }, { headers: { 'x-ratelimit-remaining': '0', 'retry-after': '120' } }));
    assert.equal(await check(lastOne, last, 0), 'outside');
    assert.equal(await check(lastOne, last, 1, ORIGINAL, SHA), 'limited');
    // GitHub's other limits: 429, or 403 with retry-after or its words; a 403 without them is not a limit.
    assert.equal(await check(github(() => new Response('{"message":"You have exceeded a secondary rate limit."}', { status: 403 }))), 'limited');
    assert.equal(await check(github(() => new Response('', { status: 429, headers: { 'retry-after': '30' } }))), 'limited');
    assert.equal(await check(github(() => new Response('{"message":"Forbidden"}', { status: 403 }))), 'unread');
    assert.equal(await check(github(() => compare('behind', 0, 1), () => new Response('', { status: 429 }))), 'limited', 'the file’s host has a limit too');
    assert.equal(limitedBy(200, new Headers({ 'x-ratelimit-remaining': '0' }), ''), false, 'an answer is an answer');
    assert.equal(resetOf(new Headers(), 0), SOURCE.limitedMs, 'no moment named: a quarter of an hour');
    assert.equal(resetOf(new Headers({ 'x-ratelimit-reset': String(10 ** 10) }), 0), SOURCE.maxLimitedMs, 'never more than an hour');
    assert.equal(resetOf(new Headers({ 'retry-after': '0' }), 0), 60_000, 'never less than a minute');
  });
});

/**
 * A commit in the default branch's history still says nothing about that branch today. A pull request of two commits to
 * a well-known repository — the first adds `rxn-agent.json` naming someone's agent and wallet, the second takes it out —
 * shows no file in its diff; merged with a merge commit, it leaves the first in the branch's history, and the comparison
 * says `behind`. So RXN reads the file at the branch's tip too, and it must name the same agent and wallet.
 */
describe('a commit merged with its file taken out again is never «Checked»', () => {
  const REPO = 'github.com/octocat/Hello-World';
  const FIRST = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
  const W = '0x' + 'a'.repeat(40);
  const theirs = JSON.stringify({ agent: 'basis-sniper', creator: W });
  const HEAD = 'https://raw.githubusercontent.com/octocat/Hello-World/HEAD/rxn-agent.json';
  const github = ({ head, place = () => Response.json({ status: 'behind', ahead_by: 0, behind_by: 4, total_commits: 0 }), commit = () => new Response(theirs, { status: 200 }) }) => {
    const asked = [];
    const fetch = async (url, init) => {
      asked.push({ url, init });
      if (url.startsWith('https://api.github.com/')) return place(url, init);
      return url === HEAD ? head(url, init) : commit(url, init);
    };
    return { asked, fetch };
  };
  const check = (gh, options = {}) => checkSource(gh.fetch, REPO, FIRST, 'basis-sniper', W, { cache: sourceCache(), now: 0, ...options });

  it('the commit is in the branch’s history and its file names them, but the branch has no file now: «dropped»', async () => {
    const gh = github({ head: () => new Response('404: Not Found', { status: 404 }) });
    assert.equal(await check(gh), 'dropped');
    assert.deepEqual(gh.asked.map((a) => a.url), [`https://raw.githubusercontent.com/octocat/Hello-World/${FIRST}/rxn-agent.json`, `https://api.github.com/repos/octocat/Hello-World/compare/HEAD...${FIRST}?per_page=1`, HEAD]);
  });

  it('the branch’s file names another agent, another wallet, or is not the file: «dropped» too', async () => {
    for (const body of [JSON.stringify({ agent: 'gold-hours', creator: W }), JSON.stringify({ agent: 'basis-sniper', creator: '0x' + 'b'.repeat(40) }), '{"agent":"basis-sniper"}', 'not json', ' '.repeat(SOURCE.maxBytes + 1)]) {
      assert.equal(await check(github({ head: () => new Response(body, { status: 200 }) })), 'dropped', body.slice(0, 40));
    }
    assert.equal(await check(github({ head: () => new Response('', { status: 301, headers: { location: 'https://raw.githubusercontent.com/x/y/HEAD/rxn-agent.json' } }) })), 'dropped', 'a redirect is not followed');
  });

  it('only when the branch’s own file still names this agent and this wallet is it «Checked»', async () => {
    assert.equal(await check(github({ head: () => new Response(theirs, { status: 200 }) })), 'matches');
    assert.equal(await check(github({ head: () => new Response(JSON.stringify({ agent: 'basis-sniper', creator: W.toUpperCase().replace('0X', '0x') }), { status: 200 }) })), 'matches', 'a wallet whatever its letters');
  });

  it('the branch’s file unread is said as such — never «Checked», never a guess', async () => {
    assert.equal(await check(github({ head: () => new Response('', { status: 429 }) })), 'limited');
    assert.equal(await check(github({ head: () => new Response('', { status: 503 }) })), 'unread');
    assert.equal(await check(github({ head: () => Promise.reject(new Error('timeout')) })), 'unread');
  });

  it('the branch’s file is read only once the commit is in its history: a fork’s commit stays «outside», a spent limit «limited»', async () => {
    const fork = github({ head: () => new Response(theirs, { status: 200 }), place: () => Response.json({ status: 'diverged' }) });
    assert.equal(await check(fork), 'outside');
    const spent = github({ head: () => new Response(theirs, { status: 200 }), place: () => new Response('', { status: 429 }) });
    assert.equal(await check(spent), 'limited');
    const other = github({ head: () => new Response(theirs, { status: 200 }), commit: () => new Response(JSON.stringify({ agent: 'gold-hours', creator: W })) });
    assert.equal(await check(other), 'mismatch');
    for (const gh of [fork, spent, other]) assert.ok(!gh.asked.some((a) => a.url === HEAD), 'the tip is not read');
  });

  it('the branch’s file is read as the commit’s is: no key, no cookie, no redirect followed', async () => {
    const gh = github({ head: () => new Response(theirs, { status: 200 }) });
    await check(gh, { token: 'ghp_' + 'x'.repeat(36) });
    const tip = gh.asked.find((a) => a.url === HEAD).init;
    assert.equal(tip.redirect, 'manual');
    assert.equal(tip.credentials, 'omit');
    assert.equal(tip.headers.Authorization, undefined);
  });

  it('what the tip’s answer says, in one word', () => {
    assert.equal(headOf(200, theirs, 'basis-sniper', W), 'matches');
    assert.equal(headOf(200, JSON.stringify({ agent: 'gold-hours', creator: W }), 'basis-sniper', W), 'dropped');
    assert.equal(headOf(404, null, 'basis-sniper', W), 'dropped');
    assert.equal(headOf(200, null, 'basis-sniper', W), 'dropped', 'longer than the file can be');
    assert.equal(headOf(429, null, 'basis-sniper', W), 'limited');
    assert.equal(headOf(500, null, 'basis-sniper', W), 'unread');
  });
});

/**
 * GitHub's limit without a key is 60 answers an hour from an address, and Vercel's are shared. With `GITHUB_TOKEN` set,
 * its API is asked with the key — 5,000 an hour; the files never: they are read as anyone without a key reads them, so a
 * private repository the key could see is still «Not found».
 */
describe('GitHub’s key, if the deployment has one, goes to its API only', () => {
  const file = JSON.stringify({ agent: 'basis-sniper', creator: C });
  const TOKEN = 'github_pat_' + 'A1b2'.repeat(20);
  const github = (raw = () => new Response(file, { status: 200 })) => {
    const asked = [];
    const fetch = async (url, init) => {
      asked.push({ url, init });
      return url.startsWith('https://api.github.com/') ? Response.json({ status: 'behind' }) : raw(url, init);
    };
    return { asked, fetch };
  };

  it('the comparison carries the key; the commit’s file and the branch’s do not', async () => {
    const gh = github();
    assert.equal(await checkSource(gh.fetch, 'github.com/basis-lab/basis-sniper', SHA, 'basis-sniper', C, { cache: sourceCache(), token: ` ${TOKEN}\n` }), 'matches');
    const [commit, place, head] = gh.asked;
    assert.equal(place.init.headers.Authorization, `Bearer ${TOKEN}`);
    assert.equal(commit.init.headers.Authorization, undefined);
    assert.equal(head.init.headers.Authorization, undefined);
    for (const { init } of gh.asked) assert.equal(init.credentials, 'omit');
  });

  it('without one, or with one that is not a token’s characters, nothing carries a key', async () => {
    for (const token of [undefined, null, '', '   ', 'not a token', 'ghp_short', `${TOKEN}\r\nX-Evil: 1`]) {
      const gh = github();
      await checkSource(gh.fetch, 'github.com/basis-lab/basis-sniper', SHA, 'basis-sniper', C, { cache: sourceCache(), token });
      assert.ok(gh.asked.every((a) => a.init.headers.Authorization === undefined), String(token));
    }
    assert.equal(tokenOf(`  ${TOKEN} `), TOKEN);
    assert.equal(tokenOf('ghp_' + 'a'.repeat(36)), 'ghp_' + 'a'.repeat(36));
    assert.equal(tokenOf(42), null);
  });

  it('a private repository the key could see is still not found: its file is read without the key, and nothing else is asked', async () => {
    const gh = github(() => new Response('404: Not Found', { status: 404 }));
    assert.equal(await checkSource(gh.fetch, 'github.com/basis-lab/private', SHA, 'basis-sniper', C, { cache: sourceCache(), token: TOKEN }), 'missing');
    assert.equal(gh.asked.length, 1);
  });
});

describe('versions of an agent’s code', () => {
  const v = (commit, at, check = 'matches') => ({ repo: 'github.com/basis-lab/basis-sniper', commit, at, check, checkedAt: at });

  it('a new commit goes last; the same one again is checked again in place, its first day kept', () => {
    const one = withVersion([], v(SHA, 10));
    const two = withVersion(one, v(SHA2, 20, 'missing'));
    assert.deepEqual(two.map((x) => x.commit), [SHA, SHA2]);
    const again = withVersion(two, { ...v(SHA, 30, 'unread') });
    assert.deepEqual(again.map((x) => [x.at, x.check, x.checkedAt]), [[10, 'unread', 30], [20, 'missing', 20]]);
    let full = [];
    for (let i = 0; i < SOURCE.maxVersions; i += 1) full = withVersion(full, v(i.toString(16).padStart(40, '0'), i));
    assert.equal(withVersion(full, v(SHA, 99)), null, 'no more than SOURCE.maxVersions');
    assert.equal(withVersion(full, v('0'.repeat(40), 99)).length, SOURCE.maxVersions, 'one kept may be checked again');
  });

  it('reads back only what is a version, oldest first', () => {
    assert.deepEqual(versionsOf([v(SHA2, 20), { ...v(SHA, 10) }, { repo: 'gitlab.com/a/b', commit: SHA, at: 1, check: 'matches', checkedAt: 1 }, { ...v(SHA, 5), check: 'maybe' }, null]).map((x) => x.commit), [SHA, SHA2]);
    assert.deepEqual(versionsOf('nope'), []);
  });

  it('runs by the version that was the latest when each was signed — and those before any', () => {
    const versions = [v(SHA, 10), v(SHA2, 20)];
    assert.equal(versionAt(versions, 5), null);
    assert.equal(versionAt(versions, 10).commit, SHA);
    assert.equal(versionAt(versions, 25).commit, SHA2);
    assert.deepEqual(runsByVersion(versions, [{ from: 1 }, { from: 12 }, { from: 15 }, { from: 21 }]), { before: 1, each: [2, 1] });
    assert.equal(openCodeOf([]), null);
    assert.deepEqual(openCodeOf(versions), { latest: versions[1], matches: true });
  });
});

describe('the creator’s page: the statements’ own lines, added up', () => {
  const line = (agent, creator, feesMicro, earnedMicro) => ({ agent, creator, shareBps: 3_000, runs: 1, runners: 1, trades: 3, volumeMicro: 0, feesMicro, earnedMicro, uncreditedMicro: 0, pnlMicro: -5 * M, budgetMicro: 50 * M });

  it('earned is the sum of the lines the payouts are made from, newest week first — losses or not', () => {
    const weeks = [
      { start: '2026-10-05', end: '2026-10-11', lines: [line('basis-sniper', C, 10 * M, 3 * M), line('other', '0x' + 'd'.repeat(40), 99 * M, 29 * M)] },
      { start: '2026-10-12', end: '2026-10-18', lines: [line('basis-sniper', C, 4 * M, 1.2 * M), line('gold-hours', C, 2 * M, 0.6 * M)] },
      { start: '2026-10-19', end: '2026-10-25', lines: [line('other', '0x' + 'd'.repeat(40), 1 * M, 0.3 * M)] },
    ];
    const out = creatorWeeksOf(weeks, C.toUpperCase().replace('0X', '0x'));
    assert.deepEqual(out.weeks.map((w) => [w.start, w.feesMicro, w.earnedMicro, w.agents]), [['2026-10-12', 6 * M, 1.8 * M, 2], ['2026-10-05', 10 * M, 3 * M, 1]]);
    assert.deepEqual([out.feesMicro, out.earnedMicro], [16 * M, 4.8 * M]);
    assert.deepEqual(creatorWeeksOf(weeks, '0x' + 'e'.repeat(40)), { weeks: [], feesMicro: 0, earnedMicro: 0 });
  });

  it('runs: all of an agent’s, those within their days now, the last signed, and by version', () => {
    const runs = [
      { agent: 'basis-sniper', account: '0x1', lossUsd: 50, from: 1 * DAY, until: 8 * DAY },
      { agent: 'basis-sniper', account: '0x2', lossUsd: 50, from: 5 * DAY, until: 12 * DAY },
      { agent: 'gold-hours', account: '0x3', lossUsd: 50, from: 6 * DAY, until: 9 * DAY },
    ];
    const out = agentRunsOf(runs, 'basis-sniper', [{ repo: 'github.com/a/b', commit: SHA, at: 3 * DAY, check: 'matches', checkedAt: 3 * DAY }], 10 * DAY);
    assert.deepEqual([out.total, out.running, out.lastAt, out.byVersion], [2, 1, 5 * DAY, { before: 1, each: [1] }]);
  });

  it('its address: a wallet, lower case, under /agents/creator/ — an address no agent is published at', () => {
    assert.equal(creatorAddressOf(` ${C.toUpperCase().replace('0X', '0x')} `), C);
    assert.equal(creatorAddressOf('0x123'), null);
    assert.equal(creatorPath(C), `/agents/creator/${C}`);
    assert.ok(SITE_PAGES_UNDER_AGENTS.has('creator'));
    assert.equal('problem' in draftOf({ id: 'creator', name: 'Creator Bot', pitch: 'A pitch long enough to pass.', strategy: 'x'.repeat(60), markets: ['BTC'], maxLeverage: 2, lossUsd: 50, days: 7 }), true);
  });
});

describe('signing an agent’s code over HTTP', () => {
  const owner = privateKeyToAccount(generatePrivateKey());
  const other = privateKeyToAccount(generatePrivateKey());
  const NOW = Date.parse('2026-11-08T12:00:00Z');
  const DRAFT = { id: 'basis-sniper', name: 'Basis Sniper', pitch: 'Shorts the perp when it runs rich to spot.', strategy: 'Every 15 minutes read get_spot_basis for BTC; short the perp above 20 bps with a stop 1.5% away.', markets: ['BTC'], maxLeverage: 3, lossUsd: 50, days: 7 };
  const post = (body) => new Request('https://rxn.gg/api/agents', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(JSON.stringify(body).length), 'sec-fetch-site': 'same-origin' }, body: JSON.stringify(body) });
  const signed = async (d, account, ask) => {
    const prepared = await signRoute(d, post({ step: 'prepare', ...ask, address: account.address }));
    if (prepared.status !== 200) return prepared;
    const words = await prepared.json();
    const signature = await account.signMessage({ message: words.message });
    return signRoute(d, post({ ...ask, address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature }));
  };
  const source = (body, status = 200, place = 'behind') => {
    const asked = [];
    return { asked, fetch: async (url) => (asked.push(url), url.startsWith('https://api.github.com/') ? Response.json({ status: place }) : new Response(body, { status })) };
  };
  const deps = (over = {}) => ({ store: memoryAgentStore(), partners: memoryPartnerStore(), open: false, recover: recoverSigner, checksum, now: NOW, onVercel: false, creators: true, sourceCache: sourceCache(), ...over });

  it('the words name the repository, the commit, and what cannot be checked', () => {
    const ask = askOf({ kind: 'code', agent: 'basis-sniper', address: owner.address, repo: 'https://github.com/basis-lab/basis-sniper.git', commit: SHA.toUpperCase() });
    assert.deepEqual([ask.repo, ask.commit], ['github.com/basis-lab/basis-sniper', SHA]);
    const words = messageOf({ ...ask, host: 'rxn.gg', nonce: '0'.repeat(16), issuedAt: new Date(NOW).toISOString() });
    assert.match(words, /The code of the agent rxn\.gg\/agents\/basis-sniper is github\.com\/basis-lab\/basis-sniper at commit 3f9c2b7e/);
    assert.match(words, /cannot check what code a run used\. No transaction, no approval, no gas\./);
    assert.equal(askOf({ kind: 'code', agent: 'basis-sniper', address: owner.address, repo: 'gitlab.com/a/b', commit: SHA }), null);
    assert.equal(askOf({ kind: 'code', agent: 'basis-sniper', address: owner.address, repo: 'github.com/a/b', commit: 'main' }), null);
  });

  it('its creator signs it — market open or not — and RXN checks the commit once, after the signature', async () => {
    const store = memoryAgentStore();
    await store.publish(draftOf(DRAFT).draft, owner.address, NOW - DAY);
    const src = source(JSON.stringify({ agent: 'basis-sniper', creator: owner.address }));
    const d = deps({ store, source: src.fetch });
    const ok = await signed(d, owner, { kind: 'code', agent: 'basis-sniper', repo: 'github.com/basis-lab/basis-sniper', commit: SHA });
    assert.equal(ok.status, 200, await ok.clone().text());
    const { versions } = await ok.json();
    assert.deepEqual(versions.map((v) => [v.repo, v.commit, v.check, v.at]), [['github.com/basis-lab/basis-sniper', SHA, 'matches', NOW]]);
    assert.deepEqual(src.asked, [`https://raw.githubusercontent.com/basis-lab/basis-sniper/${SHA}/rxn-agent.json`, `https://api.github.com/repos/basis-lab/basis-sniper/compare/HEAD...${SHA}?per_page=1`, 'https://raw.githubusercontent.com/basis-lab/basis-sniper/HEAD/rxn-agent.json']);
    assert.deepEqual((await store.versions(['basis-sniper', 'nobody'])).get('basis-sniper').map((v) => v.commit), [SHA]);
  });

  it('a commit merged into a well-known repository whose file the next commit took out is kept «dropped», never «matches»', async () => {
    const store = memoryAgentStore();
    await store.publish(draftOf(DRAFT).draft, owner.address, NOW - DAY);
    const asked = [];
    const fetch = async (url) => {
      asked.push(url);
      if (url.startsWith('https://api.github.com/')) return Response.json({ status: 'behind' });
      return url.includes('/HEAD/') ? new Response('404: Not Found', { status: 404 }) : new Response(JSON.stringify({ agent: 'basis-sniper', creator: owner.address }));
    };
    const res = await signed(deps({ store, source: fetch }), owner, { kind: 'code', agent: 'basis-sniper', repo: 'github.com/octocat/Hello-World', commit: SHA });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).versions[0].check, 'dropped');
    assert.equal(asked.length, 3);
  });

  it('the deployment’s GitHub key goes with the comparison only', async () => {
    const store = memoryAgentStore();
    await store.publish(draftOf(DRAFT).draft, owner.address, NOW - DAY);
    const asked = [];
    const fetch = async (url, init) => {
      asked.push({ url, auth: init.headers.Authorization });
      return url.startsWith('https://api.github.com/') ? Response.json({ status: 'identical' }) : new Response(JSON.stringify({ agent: 'basis-sniper', creator: owner.address }));
    };
    const token = 'ghp_' + 'k'.repeat(36);
    const res = await signed(deps({ store, source: fetch, githubToken: token }), owner, { kind: 'code', agent: 'basis-sniper', repo: 'github.com/basis-lab/basis-sniper', commit: SHA });
    assert.equal((await res.json()).versions[0].check, 'matches');
    assert.deepEqual(asked.map((a) => a.auth), [undefined, `Bearer ${token}`, undefined]);
  });

  it('a fork’s commit signed under a well-known repository’s name is kept «outside», never «matches»', async () => {
    const store = memoryAgentStore();
    await store.publish(draftOf(DRAFT).draft, owner.address, NOW - DAY);
    const src = source(JSON.stringify({ agent: 'basis-sniper', creator: owner.address }), 200, 'diverged');
    const res = await signed(deps({ store, source: src.fetch }), owner, { kind: 'code', agent: 'basis-sniper', repo: 'github.com/octocat/Hello-World', commit: '4b068dff0d3d042d85b02a59ef73c63857de0bb4' });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).versions[0].check, 'outside');
    assert.equal(src.asked.length, 2);
  });

  it('another wallet cannot sign it, nor a house agent’s; nothing is read for them', async () => {
    const store = memoryAgentStore();
    await store.publish(draftOf(DRAFT).draft, owner.address, NOW - DAY);
    const src = source('{}');
    const d = deps({ store, source: src.fetch });
    for (const agent of ['basis-sniper', 'trend-rider']) {
      const res = await signed(d, other, { kind: 'code', agent, repo: 'github.com/a/b', commit: SHA });
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.code, 'notYours');
      assert.equal(body.error, 'Only the wallet that published this agent can sign where its code is.', 'the creators’ words for a code — not the market’s «withdraw it»');
    }
    assert.deepEqual(src.asked, []);
  });

  it('without the creators’ pages nothing is taken; a commit not found is kept as not found', async () => {
    const store = memoryAgentStore();
    await store.publish(draftOf(DRAFT).draft, owner.address, NOW - DAY);
    assert.equal((await signed(deps({ store, creators: false }), owner, { kind: 'code', agent: 'basis-sniper', repo: 'github.com/a/b', commit: SHA })).status, 404);
    const missing = await signed(deps({ store, source: source('Not Found', 404).fetch }), owner, { kind: 'code', agent: 'basis-sniper', repo: 'github.com/a/b', commit: SHA2 });
    assert.equal((await missing.json()).versions[0].check, 'missing');
  });

  it('the creator’s own view carries each agent’s versions, where the build has the creators’ pages', async () => {
    const store = memoryAgentStore();
    await store.publish(draftOf(DRAFT).draft, owner.address, NOW - DAY);
    await store.declare('basis-sniper', owner.address, { repo: 'github.com/a/b', commit: SHA, at: NOW, check: 'matches', checkedAt: NOW });
    const mine = await (await signed(deps({ store }), owner, { kind: 'view' })).json();
    assert.deepEqual(mine.agents[0].versions.map((v) => v.commit), [SHA]);
    const before = await (await signed(deps({ store, creators: false }), owner, { kind: 'view' })).json();
    assert.equal(before.agents[0].versions, undefined, 'as on main without the flag');
  });
});
