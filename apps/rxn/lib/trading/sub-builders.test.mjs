import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { cancelAction, modifyAction, orderWire } from '../../engine/actions.ts';
import { intentAction } from '../../engine/intent.ts';
import { packb } from '../../engine/msgpack.ts';
import { signAgentAction } from '../../engine/signing.ts';
import { buildEnv, SUB_BUILDER_CEILING, SUB_BUILDERS, subBuilderCeilingOf, subBuildersOf } from '../network.ts';
import { orderShares, shareSource, splitIo } from './sub-builders.ts';

/* Every address here is made up. */
const BUILDER = `0x${'ab'.repeat(20)}`;
const ACCOUNT = `0x${'77'.repeat(20)}`;
const [A, B, C] = ['a1', 'b2', 'c3'].map((pair) => `0x${pair.repeat(20)}`);
const hex = (bytes) => Buffer.from(bytes).toString('hex');
/* The widest ceiling the engine takes — the vectors split up to the whole fee; the ceiling's own tests say the rest. */
const WIDE = 100_000;
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

/* The SDK's own vectors for an order with sub-builders (`engine/sub-builders.test.mjs` says how they were written). */
const SDK = JSON.parse(read('engine/sub-builders-vectors.json'));
const bare = (vector) => {
  const { s: _list, ...builder } = vector.action.builder;
  return { ...vector.action, builder };
};

const CLOID = '0x0123456789abcdef0123456789abcd00';
const market = (over = {}) => ({ asset: 0, coin: 'BTC', szDecimals: 5, isBuy: true, price: '62000', size: '0.001', reduceOnly: false, kind: { limit: { tif: 'Gtc' } }, ...over });
const stop = market({ isBuy: false, price: '50400', reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: '56000', tpsl: 'sl' } } });
const place = (orders, grouping, tenthsBps) => intentAction({ id: CLOID, spec: { kind: 'place', orders, grouping, builder: tenthsBps === null ? null : { address: BUILDER, tenthsBps } } });
/** The actions the page signs every day: orders at each of RXN's rates, without a builder, and what is not an order. */
const TODAY = [
  ['a market order at 2 bps', place([market({ kind: { limit: { tif: 'Ioc' } }, price: '63240' })], 'na', 20)],
  ['an entry with its stop', place([market(), stop], 'normalTpsl', 20)],
  ['post-only at 0', place([market({ kind: { limit: { tif: 'Alo' } } })], 'na', 0)],
  ['a HIP-3 market in growth mode', place([market({ asset: 110_007, coin: 'xyz:TSLA', szDecimals: 3, price: '256.39', size: '0.2', kind: { limit: { tif: 'Ioc' } } })], 'na', 5)],
  ['a stop on a position, no builder', place([stop], 'positionTpsl', null)],
  ['a cancel', cancelAction([{ asset: 0, oid: 77_738_308 }])],
  ['a change', modifyAction(77_738_308, orderWire({ asset: 0, isBuy: true, price: '62000', size: '0.001', reduceOnly: false, kind: { limit: { tif: 'Alo' } } }))],
  ['leverage', { type: 'updateLeverage', asset: 0, isCross: false, leverage: 3 }],
];

/** A signer and a venue that keep what they were given: the key is the SDK's test key, the nonce is fixed. */
function fakeIo(ceiling = WIDE) {
  const signed = [];
  const posted = [];
  const io = {
    user: ACCOUNT,
    sign: async (action, expiresAfter) => {
      signed.push({ action, expiresAfter });
      return { nonce: SDK.nonce, signature: await signAgentAction(SDK.key, action, SDK.nonce, 'Mainnet', expiresAfter, { subBuilderCeiling: ceiling }) };
    },
    post: async (body) => {
      posted.push(body);
      return { status: 'ok' };
    },
    info: async () => null,
    now: () => SDK.nonce,
    sleep: async () => {},
  };
  return { io, signed, posted };
}

const takes = (address, units, user = true) => ({ address, units, user });

test('RXN_SUB_BUILDERS: off unless a deployment names it «on», and only in a build that trades', () => {
  for (const word of [undefined, '', 'true', '1', 'yes', 'onn', 'off', 'split']) assert.equal(subBuildersOf(word, true), false, String(word));
  assert.equal(subBuildersOf('on', true), true);
  assert.equal(subBuildersOf(' ON ', true), true);
  assert.equal(subBuildersOf('on', false), false, 'a build that does not trade signs nothing');
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_SUB_BUILDERS, 'off', 'a build that names nothing: off');
  assert.equal(buildEnv({ RXN_SUB_BUILDERS: 'on' }).NEXT_PUBLIC_RXN_SUB_BUILDERS, 'off', 'the preview does not trade');
  assert.equal(buildEnv({ RXN_PAUSED: 'false', RXN_BUILDER: BUILDER }).NEXT_PUBLIC_RXN_SUB_BUILDERS, 'off', 'trading on, the flag still off');
  assert.equal(buildEnv({ RXN_PAUSED: 'false', RXN_BUILDER: BUILDER, RXN_SUB_BUILDERS: 'on' }).NEXT_PUBLIC_RXN_SUB_BUILDERS, 'on');
  assert.equal(buildEnv({ RXN_PAUSED: 'false', RXN_BUILDER: BUILDER, RXN_SUB_BUILDERS: 'yes' }).NEXT_PUBLIC_RXN_SUB_BUILDERS, 'off', 'a typo keeps it shut');
  assert.equal(buildEnv({ NEXT_PUBLIC_RXN_NETWORK: 'testnet', RXN_SUB_BUILDERS: 'on' }).NEXT_PUBLIC_RXN_SUB_BUILDERS, 'on', 'testnet trades unless paused');
  assert.equal(buildEnv({ RXN_PAUSED: 'false', RXN_BUILDER: BUILDER, NEXT_PUBLIC_RXN_SUB_BUILDERS: 'on' }).NEXT_PUBLIC_RXN_SUB_BUILDERS, 'off', 'the environment’s own NEXT_PUBLIC_ word says nothing');
  /* This test runs with nothing set: the signer is the plain one. */
  assert.equal(SUB_BUILDERS, false);
});

test('the page’s signer is wrapped only by the flag: without it `venueIo` gives the plain signer', () => {
  const io = read('lib/trading/io.ts');
  assert.match(io, /^  return process\.env\.NEXT_PUBLIC_RXN_SUB_BUILDERS === 'on' \? splitIo\(io, \{ ceiling: SUB_BUILDER_CEILING, note: noteShares \}\) : io;$/m);
  assert.match(io, /signTradingAction\(agent, action, home, expiresAfter, \{ subBuilderCeiling: SUB_BUILDER_CEILING \}\)/, 'the key is told the same ceiling');
  assert.equal(io.match(/splitIo/g).length, 2, 'named once to import and once behind the flag');
  assert.match(read('lib/network.ts'), /^export const SUB_BUILDERS: boolean = process\.env\.NEXT_PUBLIC_RXN_SUB_BUILDERS === 'on';$/m);
  /* Nothing else on the page writes a list: the engine's function has this one caller outside tests. */
  assert.match(read('lib/trading/sub-builders.ts'), /withSubBuilders\(action, list, ceiling\)/);
});

test('with nobody to share with, the wrapped signer is the plain one: the very action signed, the very body sent, the same bytes', async () => {
  for (const [name, action] of TODAY) {
    const plain = fakeIo();
    const wrapped = fakeIo();
    const split = splitIo(wrapped.io);
    const before = { json: JSON.stringify(action), packed: hex(packb(action)) };

    const signedPlain = await plain.io.sign(action, SDK.expiresAfter);
    const signedSplit = await split.sign(action, SDK.expiresAfter);
    assert.equal(wrapped.signed.length, 1);
    assert.equal(wrapped.signed[0].action, action, `${name}: the very object reaches the key`);
    assert.equal(wrapped.signed[0].expiresAfter, SDK.expiresAfter);
    assert.deepEqual(signedSplit, signedPlain, `${name}: the same signature`);

    const body = { action, nonce: signedSplit.nonce, signature: signedSplit.signature, vaultAddress: null, expiresAfter: SDK.expiresAfter };
    await split.post(body);
    assert.equal(wrapped.posted[0], body, `${name}: the very body reaches the venue`);
    assert.equal(JSON.stringify(wrapped.posted[0].action), before.json, `${name}: no field added`);
    assert.equal(hex(packb(wrapped.posted[0].action)), before.packed, `${name}: the same bytes`);
    assert.equal(JSON.stringify(wrapped.posted[0]).includes('"s":['), false, `${name}: no list`);
  }
  /* The rest of the io is the plain one's own. */
  const { io } = fakeIo();
  const split = splitIo(io);
  assert.equal(split.user, io.user);
  assert.equal(split.info, io.info);
  assert.equal(split.now, io.now);
  assert.equal(split.sleep, io.sleep);
});

test('who takes a share of this order: no source says nobody, and each role answers for itself', () => {
  const half = bare(SDK.vectors.half);
  assert.deepEqual(orderShares({ action: half, account: ACCOUNT }, undefined, WIDE).list, [], 'nothing registers a source: nobody');

  const table = new Map([
    ['partner', () => takes(C, 2_500)],
    ['author', () => takes(A, 30_000)],
    ['agent', () => null],
  ]);
  const answer = orderShares({ action: half, account: ACCOUNT }, table, WIDE);
  assert.deepEqual(answer.list, [{ b: A, s: 30_000 }, { b: C, s: 2_500 }], 'the author first, whatever order the sources were named in');
  assert.deepEqual(answer.paid.map((p) => p.role), ['author', 'partner']);

  /* A source sees the order and the account it is for. */
  const seen = [];
  orderShares({ action: half, account: ACCOUNT }, new Map([['author', (order) => (seen.push(order), null)]]), WIDE);
  assert.deepEqual(seen, [{ action: half, account: ACCOUNT }]);

  /* No share set, an address not read, the order's own account: left out with the reason, the others still ride. */
  const mixed = orderShares({ action: half, account: ACCOUNT }, new Map([['author', () => takes(A, null)], ['agent', () => takes(B, 5, null)], ['partner', () => takes(ACCOUNT, 2_500)]]), WIDE);
  assert.deepEqual([mixed.list, mixed.skipped.map((s) => `${s.role}:${s.code}`)], [[], ['author:NO_SHARE', 'agent:UNREAD', 'partner:OWN_ORDER']]);
  /* A source that throws said nothing; the others are still heard. */
  const thrown = orderShares({ action: half, account: ACCOUNT }, new Map([['author', () => { throw new Error('store is down'); }], ['partner', () => takes(C, 2_500)]]), WIDE);
  assert.deepEqual(thrown.list, [{ b: C, s: 2_500 }]);

  /* Only a new order whose builder takes a fee is asked about. */
  const everyone = new Map([['author', () => takes(A, 30_000)]]);
  for (const [name, action] of TODAY.filter(([name]) => !['a market order at 2 bps', 'an entry with its stop', 'a HIP-3 market in growth mode'].includes(name))) {
    assert.deepEqual(orderShares({ action, account: ACCOUNT }, everyone, WIDE).list, [], name);
  }
  assert.deepEqual(orderShares({ action: TODAY[0][1], account: ACCOUNT }, everyone, WIDE).list, [{ b: A, s: 30_000 }]);
});

test('a role has one source: the last named, taken away only by the one who named it', () => {
  const half = bare(SDK.vectors.half);
  const first = shareSource('partner', () => takes(C, 2_500));
  try {
    assert.deepEqual(orderShares({ action: half, account: ACCOUNT }, undefined, WIDE).list, [{ b: C, s: 2_500 }]);
    const second = shareSource('partner', () => takes(B, 1));
    assert.deepEqual(orderShares({ action: half, account: ACCOUNT }, undefined, WIDE).list, [{ b: B, s: 1 }]);
    first();
    assert.deepEqual(orderShares({ action: half, account: ACCOUNT }, undefined, WIDE).list, [{ b: B, s: 1 }], 'the first no longer holds the role');
    second();
    assert.deepEqual(orderShares({ action: half, account: ACCOUNT }, undefined, WIDE).list, []);
  } finally {
    first();
  }
  assert.throws(() => shareSource('referrer', () => null), /author/);
});

test('an order with someone to share with is signed with its list — the SDK’s own signature — and that is the action sent', async () => {
  for (const name of ['half', 'five', 'whole', 'bracket']) {
    const vector = SDK.vectors[name];
    const action = bare(vector);
    const before = JSON.stringify(action);
    const { io, signed, posted } = fakeIo();
    const notes = [];
    const split = splitIo(io, { ceiling: WIDE, shares: () => ({ list: vector.action.builder.s, paid: [], skipped: [], refused: null, builderUnits: 0 }), note: (note) => notes.push(note) });

    const out = await split.sign(action, null);
    assert.deepEqual(signed[0].action, vector.action, `${name}: the key signs the order with its list`);
    assert.equal(hex(packb(signed[0].action)), vector.packed, `${name}: the SDK's bytes`);
    assert.equal(BigInt(out.signature.r), BigInt(vector.mainnet.r), `${name}: the SDK's r`);
    assert.equal(BigInt(out.signature.s), BigInt(vector.mainnet.s), `${name}: the SDK's s`);
    assert.equal(out.signature.v, vector.mainnet.v);
    assert.equal(JSON.stringify(action), before, `${name}: the caller's action is not touched`);
    assert.deepEqual(notes.map((note) => note.split), [true]);

    /* The caller sends the action it holds — the same object or a copy; the venue gets the one that was signed. */
    await split.post({ action, nonce: out.nonce, signature: out.signature, vaultAddress: null });
    await split.post({ action: JSON.parse(before), nonce: out.nonce, signature: { ...out.signature }, vaultAddress: null });
    for (const body of posted) {
      assert.deepEqual(body.action, vector.action, `${name}: sent with its list`);
      assert.equal(hex(packb(body.action)), vector.packed);
      assert.deepEqual([body.nonce, body.signature, body.vaultAddress], [out.nonce, out.signature, null], `${name}: nothing else of the body moves`);
    }
    assert.equal(posted.length, 2);
  }
});

test('the page’s own answer feeds the signer: a source named for a role puts its share on the order', async () => {
  const vector = SDK.vectors.half;
  const off = shareSource('partner', () => takes(A, 50_000));
  try {
    const { io, signed, posted } = fakeIo();
    const split = splitIo(io, { ceiling: WIDE });
    const out = await split.sign(bare(vector), SDK.expiresAfter);
    assert.deepEqual(signed[0].action, vector.action);
    assert.equal(BigInt(out.signature.r), BigInt(vector.mainnetExpires.r), 'the SDK’s signature with expiresAfter');
    await split.post({ action: bare(vector), nonce: out.nonce, signature: out.signature, vaultAddress: null, expiresAfter: SDK.expiresAfter });
    assert.deepEqual(posted[0].action, vector.action);
    assert.equal(posted[0].expiresAfter, SDK.expiresAfter);
    /* What is not an order still passes as it came, with a source named. */
    const cancel = cancelAction([{ asset: 0, oid: 1 }]);
    await split.sign(cancel, null);
    assert.equal(signed[1].action, cancel);
  } finally {
    off();
  }
});

test('a list the order cannot carry splits nothing: the order goes whole, and the journal is told why', async () => {
  const action = bare(SDK.vectors.half);
  const answer = (over) => ({ list: [], paid: [], skipped: [], refused: null, builderUnits: 100_000, ...over });
  const cases = [
    ['claims past 100 %', action, () => answer({ refused: { code: 'SUM', words: 'too much' } }), 'SUM'],
    ['a claim left out', action, () => answer({ skipped: [{ role: 'partner', code: 'UNREAD', words: 'not read' }] }), null],
    ['a list past 100 % from a faulty source, under no ceiling', action, () => answer({ list: [{ b: A, s: 60_000 }, { b: B, s: 60_000 }] }), 'SUM'],
    ['six addresses', action, () => answer({ list: [A, B, C, BUILDER.replace('ab', 'cd'), ACCOUNT, `0x${'e5'.repeat(20)}`].map((b) => ({ b, s: 1 })) }), 'COUNT'],
    ['a fee of 0', TODAY[2][1], () => answer({ list: [{ b: A, s: 50_000 }] }), 'NO_FEE'],
    ['no builder', TODAY[4][1], () => answer({ list: [{ b: A, s: 50_000 }] }), 'NO_CODE'],
    ['not an order', TODAY[5][1], () => answer({ list: [{ b: A, s: 50_000 }] }), 'NOT_ORDER'],
    ['the answer throws', action, () => { throw new Error('down'); }, undefined],
  ];
  for (const [name, order, shares, code] of cases) {
    const { io, signed, posted } = fakeIo();
    const notes = [];
    const split = splitIo(io, { shares, note: (note) => notes.push(note) });
    const out = await split.sign(order, null);
    assert.equal(signed[0].action, order, `${name}: the very order is signed`);
    const body = { action: order, nonce: out.nonce, signature: out.signature, vaultAddress: null };
    await split.post(body);
    assert.equal(posted[0], body, `${name}: the very body is sent`);
    if (code === undefined) assert.deepEqual(notes, [], `${name}: nothing to say`);
    else assert.deepEqual(notes.map((note) => [note.split, note.refused?.code ?? null]), [[false, code]], name);
  }
  /* A journal that throws never stops an order. */
  const { io, signed } = fakeIo();
  await splitIo(io, { shares: () => answer({ refused: { code: 'SUM', words: 'too much' } }), note: () => { throw new Error('journal is full'); } }).sign(action, null);
  assert.equal(signed[0].action, action);
});

test('an action that comes already naming sub-builders is never signed', async () => {
  const { io, signed } = fakeIo();
  const split = splitIo(io);
  await assert.rejects(split.sign(SDK.vectors.half.action, null), /only as the signer writes them/);
  await assert.rejects(split.sign({ ...bare(SDK.vectors.half), builder: { b: BUILDER, f: 20, s: [] } }, null), /only as the signer writes them/);
  assert.deepEqual(signed, [], 'the key saw nothing');
});

test('a signer put in front of this one (the autopilot’s gate) still sends what was signed', async () => {
  const vector = SDK.vectors.bracket;
  const { io, posted } = fakeIo();
  const split = splitIo(io, { ceiling: WIDE, shares: () => ({ list: vector.action.builder.s, paid: [], skipped: [], refused: null, builderUnits: 0 }) });
  const gateSaw = [];
  const gated = { ...split, sign: (action, expiresAfter) => (gateSaw.push(action), split.sign(action, expiresAfter)) };
  const action = bare(vector);
  const out = await gated.sign(action, null);
  assert.equal(gateSaw[0], action, 'the gate checks the order as its caller built it');
  await gated.post({ action, nonce: out.nonce, signature: out.signature, vaultAddress: null });
  assert.deepEqual(posted[0].action, vector.action);
});

test('RXN_SUB_BUILDER_CEILING: no default — unset, and no order names anybody; set, the shares stay under it', async () => {
  const on = { RXN_PAUSED: 'false', RXN_BUILDER: BUILDER, RXN_SUB_BUILDERS: 'on' };
  assert.equal(buildEnv(on).NEXT_PUBLIC_RXN_SUB_BUILDER_CEILING, '', 'the switch alone sets no ceiling');
  assert.equal(buildEnv({ ...on, RXN_SUB_BUILDER_CEILING: '2500' }).NEXT_PUBLIC_RXN_SUB_BUILDER_CEILING, '2500');
  assert.equal(buildEnv({ ...on, RXN_SUB_BUILDERS: 'off', RXN_SUB_BUILDER_CEILING: '2500' }).NEXT_PUBLIC_RXN_SUB_BUILDER_CEILING, '', 'no switch, no ceiling');
  for (const value of ['0', '10000', '25%', '12.5', 'all']) assert.equal(subBuilderCeilingOf(value, true), '', `a ceiling of ${value}: none`);
  assert.equal(SUB_BUILDER_CEILING, null, 'this test runs with nothing set');

  const vector = SDK.vectors.half;
  const off = shareSource('partner', () => takes(A, 50_000));
  try {
    /* No ceiling: the order goes whole, and the journal says why. */
    const none = fakeIo(null);
    const notes = [];
    const out = await splitIo(none.io, { note: (note) => notes.push(note) }).sign(bare(vector), null);
    assert.equal(none.signed[0].action.builder.s, undefined);
    assert.ok(out.signature);
    assert.deepEqual(notes.map((note) => [note.split, note.refused?.code]), [[false, 'CEILING']]);
    /* A ceiling under the claim: the order is not signed at all, and says why. A ceiling at it: the share rides. */
    const low = fakeIo(49_999);
    const lowNotes = [];
    await assert.rejects(splitIo(low.io, { ceiling: 49_999, note: (note) => lowNotes.push(note) }).sign(bare(vector), null), /Not signed: shares of RXN’s builder fee for the partner total 50%, over this deployment’s 49\.999% ceiling\./);
    assert.deepEqual(low.signed, [], 'the key saw nothing');
    assert.deepEqual(lowNotes.map((note) => [note.split, note.refused?.code]), [[false, 'CEILING']], 'the journal is told why');
    const high = fakeIo(50_000);
    await splitIo(high.io, { ceiling: 50_000 }).sign(bare(vector), null);
    assert.deepEqual(high.signed[0].action, vector.action);
    /* The key holds its own ceiling: a wrapper told more than the key was is refused by the key. */
    const keyLow = fakeIo(1_000);
    await assert.rejects(splitIo(keyLow.io, { ceiling: 50_000 }).sign(bare(vector), null), /ceiling/);
  } finally {
    off();
  }
  /* The key never signs a list some other code wrote, however well formed. */
  await assert.rejects(signAgentAction(SDK.key, vector.action, SDK.nonce, 'Mainnet', null, { subBuilderCeiling: WIDE }), /only as the engine writes them/);
});
