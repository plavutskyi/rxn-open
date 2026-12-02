/**
 * The creator programme — who may apply and with what, the application signed in the partner cabinet, RXN's
 * decision on the very words it looked at, and the cabinet's count of the traders who count.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { memoryRedis } from '../memory-redis.ts';
import { readRoute, signRoute } from '../partners/http.ts';
import { checksum, recoverSigner } from '../partners/recover.ts';
import { askOf, messageOf } from '../partners/sign.ts';
import { memoryPartnerStore } from '../partners/store.ts';
import { bountyOf, creatorModeOf } from './flag.ts';
import { applicationOf, channelOf, contactOf, OPEN_COUNTRIES } from './rules.ts';
import { printOf, reasonOf, redisCreatorStore } from './store.ts';
import { creatorAskable, creatorViewOf } from './view.ts';

const T0 = Date.parse('2026-12-01T10:00:00Z');
const DAY = 86_400_000;
const d = (iso) => Date.parse(`${iso}T00:00:00Z`);

async function signed(account, kind, code, extra = {}, issuedAt = T0) {
  const fields = { kind, ...(kind === 'view' ? {} : { code }), address: account.address, nonce: 'abcdef0123456789', issuedAt: new Date(issuedAt).toISOString(), ...extra };
  const signature = await account.signMessage({ message: messageOf({ code: '', ...fields, host: 'rxn.gg' }) });
  const text = JSON.stringify({ ...fields, signature });
  return new Request('https://rxn.gg/api/partners', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': 'same-origin' }, body: text });
}
const prepare = (body) => {
  const text = JSON.stringify({ step: 'prepare', ...body });
  return new Request('https://rxn.gg/api/partners', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': 'same-origin' }, body: text });
};

const APP = { channel: 'https://youtube.com/@demo_creator', country: 'BR', contact: '@demo_creator' };

function world(bounty = null) {
  const store = memoryPartnerStore();
  const creators = redisCreatorStore(memoryRedis().call, 'creator-program:test:');
  const base = { store, recover: recoverSigner, checksum, site: 'https://rxn.gg', now: T0, onVercel: false };
  const desk = async () => ({ v: 1, through: '2026-11-30', figures: { d1: null, d7: null, d30: null }, shareBps: 2_500, months: 12, referees: 0, traded: 0, ended: 0, steps: null, clicks: 0, joins: 0 });
  return { store, creators, base, on: { ...base, desk, clubs: null, creators, bounty } };
}

describe('the creator programme', () => {
  it('the switch: on, fixtures off a deployment, else off; a bounty only when the deployment says one', () => {
    assert.equal(creatorModeOf({ RXN_CREATOR_PROGRAM: 'on' }), 'on');
    assert.equal(creatorModeOf({ RXN_CREATOR_PROGRAM: 'fixtures', VERCEL_ENV: 'production' }), 'off');
    assert.equal(creatorModeOf({}), 'off');
    assert.equal(bountyOf({ RXN_CREATOR_BOUNTY: '10' }), 10_000_000);
    assert.equal(bountyOf({}), null);
  });

  it('a channel is a link to X, YouTube, TikTok, Instagram or Telegram; a contact a Telegram name or an email', () => {
    assert.deepEqual(channelOf('x.com/demo_tape'), { kind: 'x', url: 'https://x.com/demo_tape' });
    assert.deepEqual(channelOf('https://www.youtube.com/@demo/'), { kind: 'youtube', url: 'https://youtube.com/@demo' });
    assert.deepEqual(channelOf('https://t.me/demo_channel'), { kind: 'telegram', url: 'https://t.me/demo_channel' });
    assert.equal(channelOf('https://evil.example/x.com/demo'), null);
    assert.equal(channelOf('https://x.com/'), null, 'no account named');
    assert.equal(channelOf('https://user:pw@x.com/demo'), null);
    assert.equal(contactOf('@demo_creator'), '@demo_creator');
    assert.equal(contactOf('me@example.com'), 'me@example.com');
    assert.equal(contactOf('call me'), null);
  });

  it('not where RXN is not offered; on X not in the European Union or Australia — other channels there are fine', () => {
    assert.deepEqual(applicationOf({ ...APP, country: 'US' }), { ok: false, why: 'closed' });
    assert.deepEqual(applicationOf({ ...APP, country: 'GB' }), { ok: false, why: 'closed' });
    assert.deepEqual(applicationOf({ ...APP, channel: 'x.com/demo', country: 'DE' }), { ok: false, why: 'xHere' });
    assert.deepEqual(applicationOf({ ...APP, channel: 'x.com/demo', country: 'AU' }), { ok: false, why: 'xHere' });
    assert.equal(applicationOf({ ...APP, country: 'DE' }).ok, true, 'YouTube in Germany');
    assert.equal(applicationOf({ ...APP, channel: 'x.com/demo', country: 'UA' }).ok, true);
    assert.deepEqual(applicationOf({ ...APP, country: 'ZZ' }), { ok: false, why: 'country' });
    assert.ok(!OPEN_COUNTRIES.includes('US') && OPEN_COUNTRIES.includes('UA'));
  });

  it('the words signed carry the link, the channel, the country and the contact', () => {
    const address = '0x' + '1'.repeat(40);
    const ask = askOf({ kind: 'creator', code: 'demo-desk', address, ...APP, channel: 'www.youtube.com/@demo_creator' });
    assert.equal(ask.channel, 'https://youtube.com/@demo_creator');
    const message = messageOf({ ...ask, host: 'rxn.gg', nonce: 'abcdef0123456789', issuedAt: new Date(T0).toISOString() });
    assert.match(message, /Apply to the RXN creator programme for the partner link rxn\.gg\/r\/demo-desk: channel https:\/\/youtube\.com\/@demo_creator, living in BR, contact @demo_creator\. No transaction/);
    assert.equal(askOf({ kind: 'creator', code: 'demo-desk', address, ...APP, country: 'US' }), null);
  });

  it('off, the partner page has no creator row and an application is the site’s 404', async () => {
    const { store, base } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'alpha', address: p.address.toLowerCase(), at: T0 - 1 });
    const page = await (await signRoute(base, await signed(p, 'view', ''))).json();
    assert.equal('creator' in page, false);
    assert.equal((await signRoute(base, prepare({ kind: 'creator', code: 'alpha', address: p.address, ...APP }))).status, 404);
    assert.equal((await signRoute(base, await signed(p, 'creator', 'alpha', APP))).status, 404);
    // An application the programme would refuse is still the 404 while it is off: nothing of its rules answers.
    const refused = await signRoute(base, prepare({ kind: 'creator', code: 'alpha', address: p.address, ...APP, channel: 'x.com/demo', country: 'FR' }));
    assert.equal(refused.status, 404);
  });

  it('a partner applies with their own link; refusals say why before the wallet signs; the review, then RXN’s decision', async () => {
    const { store, creators, on } = world(10_000_000);
    const p = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'alpha', address: p.address.toLowerCase(), at: T0 - 1 });
    assert.equal((await (await signRoute(on, await signed(p, 'view', ''))).json()).creator, null);
    const refused = await signRoute(on, prepare({ kind: 'creator', code: 'alpha', address: p.address, ...APP, channel: 'x.com/demo', country: 'FR' }));
    assert.equal(refused.status, 400);
    assert.equal((await refused.json()).reason, 'xHere');
    // Someone else's link: refused.
    const q = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'beta', address: q.address.toLowerCase(), at: T0 - 1 });
    assert.equal((await signRoute(on, await signed(p, 'creator', 'beta', APP))).status, 403);
    const page = await (await signRoute(on, await signed(p, 'creator', 'alpha', APP))).json();
    assert.equal(page.creator.state, 'review');
    assert.equal(page.creator.channel, APP.channel);
    // An older signature with other words cannot replace the application kept.
    const stale = await signRoute(on, await signed(p, 'creator', 'alpha', { ...APP, contact: '@other_name' }, T0 - 60_000));
    assert.equal(stale.status, 409);
    const app = await creators.of(p.address);
    assert.equal(await creators.decide(app.partner, 'not-the-print', 'in', null, T0 + DAY), 'changed');
    assert.equal(await creators.decide(app.partner, printOf(app), 'in', null, T0 + DAY), 'ok');
    const later = { ...on, now: T0 + 2 * DAY };
    assert.equal((await signRoute(later, await signed(p, 'creator', 'alpha', APP, T0 + 2 * DAY))).status, 409, 'in already');
    const inPage = await (await signRoute(later, await signed(p, 'view', '', {}, T0 + 2 * DAY))).json();
    assert.equal(inPage.creator.state, 'in');
    assert.equal(inPage.creator.qualified, null, 'no statement yet: nothing counted, nothing guessed');
    void readRoute;
  });

  it('sent back with a reason the creator reads; then they may apply again', async () => {
    const creators = redisCreatorStore(memoryRedis().call, 'x:');
    const app = { v: 1, partner: '0x' + '2'.repeat(40), code: 'demo', channel: APP.channel, kind: 'youtube', country: 'BR', contact: '@demo_creator', at: T0, signedAt: T0, state: 'review', reason: null, decidedAt: null };
    await creators.ask(app);
    assert.equal(reasonOf('no'), null);
    assert.equal(await creators.decide(app.partner, printOf(app), 'returned', reasonOf('  Own videos only. '), T0 + DAY), 'ok');
    const view = creatorViewOf(await creators.of(app.partner), null, null);
    assert.equal(view.state, 'returned');
    assert.equal(view.reason, 'Own videos only.');
    assert.equal(creatorAskable(view), true);
    assert.equal(await creators.ask({ ...app, signedAt: T0 + 2 * DAY, at: T0 + 2 * DAY }), 'ok');
    assert.equal((await creators.of(app.partner)).state, 'review');
  });

  it('an application and RXN’s decision never overwrite each other: each writes only over the very value it read', async () => {
    const redis = memoryRedis();
    const app = { v: 1, partner: '0x' + '7'.repeat(40), code: 'demo', channel: APP.channel, kind: 'youtube', country: 'BR', contact: '@demo_creator', at: T0, signedAt: T0, state: 'review', reason: null, decidedAt: null };
    const newer = { ...app, contact: '@new_contact', signedAt: T0 + DAY, at: T0 + DAY };
    // «Прийняти» reads the application; the creator's newer one lands before the decision is written.
    let cut = null;
    const racing = redisCreatorStore(async (cmd) => {
      if (cut && cmd[0] === 'EVAL') {
        const first = cut;
        cut = null;
        await first();
      }
      return redis.call(cmd);
    }, 'race:');
    const plain = redisCreatorStore(redis.call, 'race:');
    await plain.ask(app);
    cut = () => plain.ask(newer);
    assert.equal(await racing.decide(app.partner, printOf(app), 'in', null, T0 + DAY), 'changed', 'the decision was about the older words');
    const held = await plain.of(app.partner);
    assert.equal(held.state, 'review');
    assert.equal(held.contact, '@new_contact', 'the newer application stands');
    // And the other way: the creator sends one while RXN lets them in — once in, an application never takes it back.
    cut = () => plain.decide(app.partner, printOf(held), 'in', null, T0 + 2 * DAY);
    assert.equal(await racing.ask({ ...newer, signedAt: T0 + 3 * DAY }), 'in');
    assert.equal((await plain.of(app.partner)).state, 'in');
  });

  it('the cabinet counts traders who joined since the creator was let in and traded on two different days, times the bounty', () => {
    const app = { v: 1, partner: '0x' + '3'.repeat(40), code: 'demo', channel: APP.channel, kind: 'youtube', country: 'BR', contact: '@demo_creator', at: T0, signedAt: T0, state: 'in', reason: null, decidedAt: T0 };
    const rows = [
      { at: d('2026-12-02'), firstAt: d('2026-12-02'), lastAt: d('2026-12-04') },
      { at: d('2026-12-02'), firstAt: d('2026-12-03'), lastAt: d('2026-12-03') },
      { at: d('2026-11-20'), firstAt: d('2026-11-21'), lastAt: d('2026-12-05') },
      { at: d('2026-12-05'), firstAt: d('2026-12-05'), lastAt: d('2026-12-08'), out: true },
    ];
    const view = creatorViewOf(app, rows, 10_000_000);
    assert.equal(view.qualified, 1);
    assert.equal(view.earnedMicro, 10_000_000);
    assert.equal(creatorViewOf(app, rows, null).earnedMicro, null, 'no bounty set: the amount is the agreement’s');
    assert.equal(creatorAskable(view), false);
  });
});
