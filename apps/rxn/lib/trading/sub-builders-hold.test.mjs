import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { signAgentAction } from '../../engine/signing.ts';
import { shareSource, splitIo } from './sub-builders.ts';

/* Shares past the ceiling are refused before the key, with words — the order never goes whole without them.
   Every address here is made up. */
const SDK = JSON.parse(readFileSync(new URL('../../engine/sub-builders-vectors.json', import.meta.url), 'utf8'));
const ACCOUNT = `0x${'77'.repeat(20)}`;
const [A, C] = ['a1', 'c3'].map((pair) => `0x${pair.repeat(20)}`);
const CEILING = 25_000;
const bare = () => {
  const { s: _list, ...builder } = SDK.vectors.half.action.builder;
  return { ...SDK.vectors.half.action, builder };
};

function fakeIo(ceiling) {
  const signed = [];
  const posted = [];
  const io = {
    user: ACCOUNT,
    sign: async (action, expiresAfter) => {
      signed.push(action);
      return { nonce: SDK.nonce, signature: await signAgentAction(SDK.key, action, SDK.nonce, 'Mainnet', expiresAfter, { subBuilderCeiling: ceiling }) };
    },
    post: async (body) => (posted.push(body), { status: 'ok' }),
    info: async () => null,
    now: () => SDK.nonce,
    sleep: async () => {},
  };
  return { io, signed, posted };
}

const named = (table) => {
  const offs = Object.entries(table).map(([role, answer]) => shareSource(role, () => answer));
  return () => offs.forEach((off) => off());
};

test('the page’s signer at the ceiling: exactly it rides with the list, one unit past it is refused before the key', async () => {
  const at = named({ author: { address: A, units: 15_000, user: true }, partner: { address: C, units: 10_000, user: true } });
  try {
    const { io, signed } = fakeIo(CEILING);
    const notes = [];
    await splitIo(io, { ceiling: CEILING, note: (note) => notes.push(note) }).sign(bare(), null);
    assert.deepEqual(signed[0].builder.s, [{ b: A, s: 15_000 }, { b: C, s: 10_000 }]);
    assert.deepEqual(notes.map((note) => note.split), [true]);
  } finally {
    at();
  }

  const past = named({ author: { address: A, units: 15_000, user: true }, partner: { address: C, units: 10_001, user: true } });
  try {
    const { io, signed, posted } = fakeIo(CEILING);
    const notes = [];
    await assert.rejects(
      splitIo(io, { ceiling: CEILING, note: (note) => notes.push(note) }).sign(bare(), null),
      (error) => error.message === 'Not signed: shares of RXN’s builder fee for the author and the partner total 25.001%, over this deployment’s 25% ceiling. Sent without them, they would lose the share unseen.',
    );
    assert.deepEqual(signed, [], 'the key saw nothing');
    assert.deepEqual(posted, [], 'nothing went');
    assert.deepEqual(notes.map((note) => [note.split, note.refused?.code]), [[false, 'CEILING']], 'the journal is told why');
  } finally {
    past();
  }
});

test('a list past the ceiling from any source is refused too; under no ceiling the order goes whole as before', async () => {
  const answer = (list) => () => ({ list, paid: [], skipped: [], refused: null, builderUnits: 0, held: null });
  const { io, signed } = fakeIo(CEILING);
  await assert.rejects(splitIo(io, { ceiling: CEILING, shares: answer([{ b: A, s: CEILING + 1 }]) }).sign(bare(), null), /Not signed: shares of RXN’s builder fee on this order total 25\.001%/);
  assert.deepEqual(signed, []);

  /* No ceiling: nobody's share was ever set to ride — the order goes as it always has. */
  const off = named({ author: { address: A, units: 30_000, user: true } });
  try {
    const none = fakeIo(null);
    await splitIo(none.io, { ceiling: null }).sign(bare(), null);
    assert.equal(none.signed[0].builder.s, undefined);
  } finally {
    off();
  }
});
