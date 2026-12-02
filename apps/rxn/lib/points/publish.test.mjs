// The one way into rxn.gg's season files (publish.ts): GitHub's signed token for the round's workflow on `rxn`, files the
// pages read, never a simulation, never back in time. GitHub's keys are stood in for by a key made here.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AUDIENCE, checkFile, fileRoute, ISSUER, publishFiles, publishRoute, refusalOf, REPOSITORY, REPOSITORY_ID, WORKFLOW } from './publish.ts';
import { pointsRulesOf } from './rules-switch.ts';

const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const other = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
const NOW = Date.parse('2026-11-03T04:40:00Z');
const S = NOW / 1000;

const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
const part = (o) => b64(new TextEncoder().encode(JSON.stringify(o)));
const GOOD = { iss: ISSUER, aud: AUDIENCE, repository: REPOSITORY, repository_id: REPOSITORY_ID, job_workflow_ref: WORKFLOW, ref: 'refs/heads/master', event_name: 'schedule', iat: S - 10, nbf: S - 10, exp: S + 300 };

async function token(claims = {}, { key = pair.privateKey, kid = 'k1', alg = 'RS256' } = {}) {
  const head = part({ alg, kid, typ: 'JWT' });
  const body = part({ ...GOOD, ...claims });
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64(new Uint8Array(sig))}`;
}

const keys = (list = [jwk]) => {
  const asked = [];
  const fn = async (fresh) => {
    asked.push(fresh);
    return list;
  };
  fn.asked = asked;
  return fn;
};

test("the round's own run is let in — called on rxn by the schedule on master, or by hand there", async () => {
  assert.equal(await refusalOf(await token(), keys(), NOW), null);
  assert.equal(await refusalOf(await token({ event_name: 'workflow_dispatch' }), keys(), NOW), null);
});

test('anything else is refused, and says why', async () => {
  const cases = [
    [{ job_workflow_ref: `${REPOSITORY}/.github/workflows/rxn-points.yml@refs/pull/1450/merge` }, 'another workflow or branch'],
    [{ job_workflow_ref: `${REPOSITORY}/.github/workflows/rxn-points.yml@refs/heads/feature/x` }, 'another workflow or branch'],
    [{ job_workflow_ref: `${REPOSITORY}/.github/workflows/ci.yml@refs/heads/main` }, 'another workflow or branch'],
    [{ repository: 'someone/rxn', job_workflow_ref: 'someone/rxn/.github/workflows/rxn-points.yml@refs/heads/main' }, 'another repository'],
    [{ repository_id: '1' }, 'another repository'],
    [{ aud: 'https://github.com/someone' }, 'not minted for rxn.gg'],
    [{ iss: 'https://example.com' }, 'not issued by GitHub Actions'],
    [{ exp: S - 120 }, 'expired'],
    [{ nbf: S + 600 }, 'not valid yet'],
  ];
  for (const [claims, why] of cases) assert.equal(await refusalOf(await token(claims), keys(), NOW), why, JSON.stringify(claims));
  assert.equal(await refusalOf(await token({}, { key: other.privateKey }), keys(), NOW), 'signature does not hold');
  assert.equal(await refusalOf(await token({}, { alg: 'HS256' }), keys(), NOW), 'not signed RS256');
  assert.equal(await refusalOf('a.b', keys(), NOW), 'not a token');
  // A token whose body was changed after signing.
  const [h, , sig] = (await token()).split('.');
  assert.equal(await refusalOf(`${h}.${part({ ...GOOD, aud: AUDIENCE, repository_id: REPOSITORY_ID, extra: 1 })}.${sig}`, keys(), NOW), 'signature does not hold');
});

test("a key the cache does not have is looked up again once, fresh — GitHub turns its keys over", async () => {
  const k = keys([]);
  assert.equal(await refusalOf(await token(), k, NOW), 'not signed by a key of GitHub');
  assert.deepEqual(k.asked, [false, true]);
});

const VIEW = { v: 1, season: 1, week: 2, weeks: 12, label: '2026-W46', from: '2026-11-09', to: '2026-11-15', rules: 's1.1', journal: 'ab', root: null, note: 'Points have no cash value. Rules may change.', rows: [['0x7e57000000000000000000000000000000000001', 6, 1, 6]] };
const BOARDS = { v: 1, season: 1, week: 2, weeks: 12, label: '2026-W46', from: '2026-11-09', to: '2026-11-15', rules: 'b1', points: 's1.1', journal: 'ab', note: '', past: '', boards: { points: { of: 1, rows: [['0x7e57000000000000000000000000000000000001', 6, 1, 6]] }, pnl: { of: 0, rows: [] }, quality: { of: 0, rows: [] } } };

test('only files the pages read; never a simulation', () => {
  assert.deepEqual(checkFile('points', VIEW), { season: 1, week: 2 });
  assert.deepEqual(checkFile('leaderboard', BOARDS), { season: 1, week: 2 });
  assert.equal(checkFile('points', { ...VIEW, rules: 's1.1-sim' }), 'a simulation is never published');
  assert.equal(checkFile('leaderboard', { ...BOARDS, points: 's1.1-sim' }), 'a simulation is never published');
  assert.equal(checkFile('points', { ...VIEW, rows: [['0xnope', 1, 1, 1]] }), 'not a snapshot the page reads');
  assert.equal(checkFile('leaderboard', { ...BOARDS, boards: null }), 'not boards the page reads');
});

function memory(init = {}) {
  const files = new Map(Object.entries(init));
  return { files, read: async (p) => files.get(p) ?? null, write: async (p, b) => void files.set(p, b) };
}
const post = async (store, body, auth, rules = 's1.1') =>
  publishRoute({ store, keys: keys(), now: NOW, rules }, new Request('https://rxn.gg/api/points/publish', { method: 'POST', headers: auth === undefined ? { authorization: `Bearer ${await token()}` } : auth ? { authorization: auth } : {}, body: JSON.stringify(body) }));

test('published: both files, then read back as the pages read them', async () => {
  const store = memory();
  const r = await post(store, { points: VIEW, boards: BOARDS });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { points: { season: 1, week: 2 }, leaderboard: { season: 1, week: 2 } });
  const page = await fileRoute(store, 'points');
  assert.equal(page.status, 200);
  assert.deepEqual(await page.json(), VIEW);
  assert.match(page.headers.get('cache-control'), /s-maxage=300/);
  // Nothing published yet is no error: 204, and the page shows the season as it stands.
  assert.equal((await fileRoute(memory(), 'leaderboard')).status, 204);
  assert.equal((await fileRoute(null, 'points')).status, 204);
  // The store down is not «nothing published»: 503, kept nowhere, so the edge keeps serving its last good copy.
  const down = await fileRoute({ read: async () => { throw new Error('blob down'); } }, 'points');
  assert.deepEqual([down.status, down.headers.get('cache-control')], [503, 'no-store']);
  // The same week again (the next day's run) is fine.
  assert.equal((await post(store, { points: VIEW, boards: BOARDS })).status, 200);
});

test('refused: no store, no token, a stranger, a simulation, a week back in time — and then nothing is written', async () => {
  assert.equal((await post(null, { points: VIEW })).status, 404);
  assert.equal((await post(memory(), { points: VIEW }, null)).status, 401);
  assert.equal((await post(memory(), { points: VIEW }, `Bearer ${await token({ job_workflow_ref: `${REPOSITORY}/.github/workflows/rxn-points.yml@refs/pull/9/merge` })}`)).status, 403);
  assert.equal((await post(memory(), {})).status, 400);
  // The check before the first week: the token is taken, nothing is written; a stranger's is not.
  const empty = memory();
  const checked = await post(empty, { check: true });
  assert.deepEqual([checked.status, await checked.json(), empty.files.size], [200, { checked: true }, 0]);
  assert.equal((await post(empty, { check: true }, `Bearer ${await token({ aud: 'x' })}`)).status, 403);

  const store = memory({ 'points/latest.json': JSON.stringify({ ...VIEW, week: 3 }) });
  const back = await post(store, { points: VIEW });
  assert.equal(back.status, 409);
  const mixed = memory();
  assert.equal((await post(mixed, { points: VIEW, boards: { ...BOARDS, points: 's1.1-sim' } })).status, 422);
  assert.equal(mixed.files.size, 0, 'both or neither');
});

test('a week published under one version of the points rules is not written over under another — a later week may move on', async () => {
  const S12 = { ...VIEW, rules: 's1.2', journal: 'cd', rows: [['0x7e57000000000000000000000000000000000001', 7, 1, 7]] };
  const B12 = { ...BOARDS, points: 's1.2', journal: 'cd' };
  const store = memory();
  assert.equal((await post(store, { points: S12, boards: B12 }, undefined, 's1.2')).status, 200);
  const kept = new Map(store.files);
  // A run by hand still counting by s1.1 sends the same week: refused, both files, and nothing written.
  const back = await post(store, { points: VIEW, boards: BOARDS });
  assert.equal(back.status, 409);
  assert.match((await back.json()).error, /^points: week 2 is published under rules s1\.2, not s1\.1/);
  const boardsOnly = await post(store, { boards: BOARDS });
  assert.equal(boardsOnly.status, 409);
  assert.match((await boardsOnly.json()).error, /^leaderboard: week 2 is published under rules s1\.2, not s1\.1/);
  assert.deepEqual(store.files, kept);
  // The other way too: s1.1 kept, s1.2 for the same week refused.
  const first = memory({ 'points/latest.json': `${JSON.stringify(VIEW)}\n` });
  assert.equal((await post(first, { points: S12 }, undefined, 's1.2')).status, 409);
  // The same week under the same rules goes on as before, and the next week may come under another version.
  assert.equal((await post(store, { points: S12, boards: B12 })).status, 200);
  const moved = memory({ 'points/latest.json': `${JSON.stringify(VIEW)}\n`, 'leaderboard/latest.json': `${JSON.stringify(BOARDS)}\n` });
  const next = await post(moved, { points: { ...S12, week: 3 }, boards: { ...B12, week: 3 } }, undefined, 's1.2');
  assert.equal(next.status, 200);
  assert.deepEqual(await next.json(), { points: { season: 1, week: 3 }, leaderboard: { season: 1, week: 3 } });
});

test('a new week only under the rules this deployment counts by: a run on GitHub whose variable was left behind is not first to publish it — the same week again is', async () => {
  const S12 = { ...VIEW, week: 3, rules: 's1.2-off', journal: 'cd' };
  const B12 = { ...BOARDS, week: 3, points: 's1.2-off', journal: 'cd' };
  const S11 = { ...VIEW, week: 3 };
  const B11 = { ...BOARDS, week: 3 };
  // Week 2 kept under s1.1; the deployment now counts by s1.2 (no cap); the job on GitHub, its variable unset, still by s1.1.
  const store = memory({ 'points/latest.json': `${JSON.stringify(VIEW)}\n`, 'leaderboard/latest.json': `${JSON.stringify(BOARDS)}\n` });
  const kept = new Map(store.files);
  const early = await post(store, { points: S11, boards: B11 }, undefined, 's1.2-off');
  assert.equal(early.status, 409);
  assert.match((await early.json()).error, /^points: week 3 is new under rules s1\.1, and this deployment counts by rules s1\.2-off — a new week is taken only under the rules it counts by\.$/);
  const boardsOnly = await post(store, { boards: B11 }, undefined, 's1.2-off');
  assert.equal(boardsOnly.status, 409);
  assert.match((await boardsOnly.json()).error, /^leaderboard: week 3 is new under rules s1\.1/);
  assert.deepEqual(store.files, kept, 'nothing written');
  // The site's own week then goes in, as the rule both doors share does it (`publishFiles` with the round's version).
  const own = await publishFiles(store, { points: S12, leaderboard: B12 }, { rules: 's1.2-off' });
  assert.equal(own.ok, true);
  assert.equal(JSON.parse(store.files.get('points/latest.json')).rules, 's1.2-off');
  // The same week again under the rules it is kept under is taken through the door (the next day's run), whatever the deployment says.
  assert.equal((await post(store, { points: S12, boards: B12 }, undefined, 's1.2-off')).status, 200);
  const old = memory({ 'points/latest.json': `${JSON.stringify(VIEW)}\n` });
  assert.equal((await post(old, { points: VIEW }, undefined, 's1.2-off')).status, 200, 'week 2 again under s1.1, as it is kept');
  // A deployment whose settings name no rules takes no new week at all; the first week of a season counts as new.
  const none = await post(memory(), { points: S12 }, undefined, null);
  assert.equal(none.status, 409);
  assert.match((await none.json()).error, /this deployment counts by no rules \(its RXN_POINTS_RULES or RXN_POINTS_CAP names none\)/);
  assert.equal((await post(memory(), { points: S11 }, undefined, 's1.2-off')).status, 409);
  assert.equal((await post(memory(), { points: S12 }, undefined, 's1.2-off')).status, 200);
});

test('the door reads the deployment\'s rules as the round does: s1.1 unset, s1.2 with the cap named, nothing for a name it does not take', async () => {
  const route = await readFile(new URL('../../app/api/points/publish/route.ts', import.meta.url), 'utf8');
  assert.match(route, /const rules = pointsRulesOf\(process\.env\);/);
  assert.match(route, /rules: rules\.ok \? rules\.version : null/);
  assert.deepEqual(pointsRulesOf({}), { ok: true, version: 's1.1', cap: null });
  assert.deepEqual(pointsRulesOf({ RXN_POINTS_RULES: 's1.2' }), { ok: true, version: 's1.2-off', cap: { kind: 'off' } });
  assert.deepEqual(pointsRulesOf({ RXN_POINTS_RULES: 's1.2', RXN_POINTS_CAP: 'wallet:20000' }), { ok: true, version: 's1.2', cap: { kind: 'wallet', points: 20_000 } });
  assert.deepEqual(pointsRulesOf({ RXN_POINTS_RULES: 's1.2', RXN_POINTS_CAP: ' cluster:50000 ' }), { ok: true, version: 's1.2-cluster-50k', cap: { kind: 'cluster', points: 50_000 } });
  assert.equal(pointsRulesOf({ RXN_POINTS_RULES: 's1.2', RXN_POINTS_CAP: 'soft:25000' }).ok, false);
  assert.equal(pointsRulesOf({ RXN_POINTS_RULES: 's1.1', RXN_POINTS_CAP: 'soft:25000' }).ok, true, 'under s1.1 the cap is not read');
  assert.equal(pointsRulesOf({ RXN_POINTS_RULES: 's1.2-off' }).ok, false, 'the switch takes a version, the cap is its own setting');
});
