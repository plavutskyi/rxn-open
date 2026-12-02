import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { bls12_381 } from '@noble/curves/bls12-381';
import { DRAND } from '../../engine/giveaway.ts';
import { beaconHolds, beaconUrl, fetchBeacon, pastedBeacon, RELAYS } from './drand.ts';

// The giveaway's beacon — a drand round counts only when its signature checks against drand's key.

const sha = (hex) => createHash('sha256').update(Buffer.from(hex, 'hex')).digest('hex');
const roundMessage = (round) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(round));
  return createHash('sha256').update(b).digest();
};

/**
 * A real beacon of drand's mainnet «fastnet» (its second beacon), from drand's own test vectors (`crypto/schemes_test.go`): the
 * same check as quicknet's — a signature on G1 over SHA-256 of the round, the key on G2 — with the hashing tag that
 * chain was started with. Quicknet differs only by its key and the RFC 9380 tag (`DRAND.dst`).
 */
const FASTNET = {
  publicKey:
    'a0b862a7527fee3a731bcb59280ab6abd62d5c0b6ea03dc4ddf6612fdfc9d01f01c31542541771903475eb1ec6615f8d0df0b8b6dce385811d6dcf8cbefb8759e5e616a3dfd054c928940766d9a5b9db91e3b697e5d70a975181e007f87fca5e',
  dst: 'BLS_SIG_BLS12381G2_XMD:SHA-256_SSWU_RO_NUL_',
};
const FASTNET_2 = { round: 2, signature: 'a050676d1a1b6ceedb5fb3281cdfe88695199971426ff003c0862460b3a72811328a07ecd53b7d57fc82bb67f35efaf1' };
const real = { ...FASTNET_2, randomness: sha(FASTNET_2.signature) };

test('a real drand beacon checks against its chain’s key; another round, signature or randomness does not', () => {
  assert.equal(beaconHolds(real, FASTNET), true);
  assert.equal(beaconHolds({ ...real, round: 3 }, FASTNET), false, 'signed for the second beacon, not the third');
  assert.equal(beaconHolds({ ...real, randomness: sha('00') }, FASTNET), false, 'randomness is SHA-256 of the signature');
  const flipped = `${real.signature.slice(0, -1)}${real.signature.endsWith('0') ? '1' : '0'}`;
  assert.equal(beaconHolds({ ...real, signature: flipped, randomness: sha(flipped) }, FASTNET), false);
  assert.equal(beaconHolds(real), false, 'not a quicknet round: quicknet’s key refuses it');
  assert.equal(beaconHolds({ ...real, signature: 'zz' }, FASTNET), false);
});

test('quicknet’s check: a signature made with RFC 9380 hashing over SHA-256 of the round checks; the old tag does not', () => {
  const secret = createHash('sha256').update('a test key, never drand’s').digest();
  const chain = { publicKey: Buffer.from(bls12_381.getPublicKeyForShortSignatures(secret)).toString('hex'), dst: DRAND.dst };
  const round = 35_348_211;
  const signature = Buffer.from(bls12_381.signShortSignature(roundMessage(round), secret, { DST: DRAND.dst })).toString('hex');
  const value = { round, signature, randomness: sha(signature) };
  assert.equal(beaconHolds(value, chain), true);
  assert.equal(beaconHolds(value, { ...chain, dst: FASTNET.dst }), false);
  assert.equal(beaconHolds(value), false, 'a test key is not drand’s');
  assert.equal(DRAND.dst, 'BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_');
  assert.equal(DRAND.scheme, 'bls-unchained-g1-rfc9380');
});

test('a pasted round: drand’s JSON or its signature alone; the randomness worked out, never taken on trust', () => {
  const json = JSON.stringify({ round: 2, randomness: real.randomness, signature: real.signature });
  assert.deepEqual(pastedBeacon(json, 2), real);
  assert.deepEqual(pastedBeacon(`  ${real.signature.toUpperCase()}\n`, 2), real);
  assert.deepEqual(pastedBeacon(`0x${real.signature}`, 2), real);
  assert.equal(pastedBeacon(json, 3), null, 'JSON of another round');
  assert.equal(pastedBeacon(JSON.stringify({ round: 2, randomness: sha('00'), signature: real.signature }), 2), null, 'a randomness that is not the signature’s');
  assert.equal(pastedBeacon('{not json', 2), null);
  assert.equal(pastedBeacon('hello', 2), null);
  assert.equal(pastedBeacon('', 2), null);
});

test('fetching: drand’s relays in turn, the first answer that checks; none — null, and the operator pastes it', async () => {
  const asked = [];
  const fake = async (url) => {
    asked.push(url);
    if (url.startsWith(RELAYS[0])) return new Response('down', { status: 502 });
    if (url.startsWith(RELAYS[1])) throw new Error('unreachable');
    return new Response(JSON.stringify({ round: 2, randomness: real.randomness, signature: real.signature }));
  };
  assert.deepEqual(await fetchBeacon(2, fake, RELAYS, (b) => beaconHolds(b, FASTNET)), real);
  assert.deepEqual(asked, [beaconUrl(2, RELAYS[0]), beaconUrl(2, RELAYS[1]), beaconUrl(2, RELAYS[2])]);
  assert.equal(asked[0], `https://api.drand.sh/${DRAND.chain}/public/2`);
  assert.equal(await fetchBeacon(2, fake), null, 'with quicknet’s key the same answer is refused');
  assert.equal(await fetchBeacon(2, async () => new Response('', { status: 425 })), null);
});
