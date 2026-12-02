// A step the guard held back, said for the record (`agg-held.ts`): public words only — the kind, venue, chain, contract
// and call — and never the wallet's own address, a signature or a token. Made-up wallets, contracts and steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heldLine, heldOf, readHeld } from './agg-held.ts';

const ME = '0x7E57000000000000000000000000000000000A11';
const SPENDER = '0x7e570000000000000000000000000000000000b2';
const TOKEN = '0x7e570000000000000000000000000000000000c3';
const pad = (hex) => hex.replace(/^0x/, '').toLowerCase().padStart(64, '0');
const step = (over) => ({ stepId: 's1', type: 'transaction', venue: 'polymarket', signerAddress: ME, chainId: 137, payload: null, expiresAt: '2030-01-01T00:00:00.000Z', purpose: null, optional: false, ...over });

test('a transaction held back: its chain, contract, call, spender and amount — the wallet itself is only «self»', () => {
  const approve = step({ payload: { chainId: 137, to: TOKEN, value: '0', data: `0x095ea7b3${pad(SPENDER)}${'f'.repeat(64)}` } });
  assert.deepEqual(heldOf(approve, 'recipient'), { why: 'recipient', type: 'transaction', venue: 'polymarket', chainId: 137, to: TOKEN, value: '0', call: 'approve', dataBytes: 68, spender: SPENDER, amount: 'max' });
  const toSelf = step({ payload: { chainId: 8453, to: TOKEN, value: '5', data: `0xa9059cbb${pad(ME)}${pad('0x4c4b40')}` } });
  const said = heldOf(toSelf, 'value');
  assert.deepEqual([said.chainId, said.call, said.spender, said.amount, said.value], [8453, 'transfer', 'self', '5000000', 'some']);
  assert.ok(!JSON.stringify(said).toLowerCase().includes(ME.toLowerCase()), 'the wallet’s own address is never written');
  assert.equal(heldOf(step({ payload: { chainId: 137, to: TOKEN, data: '0x12345678abcd' } }), 'call').call, '0x12345678', 'a call the record has no name for: its selector');
  assert.equal(heldOf(step({ payload: { chainId: 137, to: TOKEN, data: '0x' } }), 'call').call, 'none');
});

test('a typed message held back: its domain, contract, kind and the names of its fields — never their values', () => {
  const order = step({ type: 'eip712', payload: { domain: { name: 'Polymarket CTF Exchange', chainId: 137, verifyingContract: SPENDER }, primaryType: 'Order', types: {}, message: { maker: ME, taker: '0x0000000000000000000000000000000000000000', tokenId: '123456789', makerAmount: '5000000', takerAmount: '11900000', side: 1, signature: '0xdeadbeef' } } });
  const said = heldOf(order, 'side');
  /* An order's figures are what its limits are held against, and the venue shows them once it fills: said; its token and signature are not. */
  assert.deepEqual(said, { why: 'side', type: 'eip712', venue: 'polymarket', chainId: 137, primaryType: 'Order', domain: 'Polymarket CTF Exchange', contract: SPENDER, fields: 'maker,taker,tokenId,makerAmount,takerAmount,side,signature', taker: '0x0000000000000000000000000000000000000000', maker: 'self', makerAmount: '5000000', takerAmount: '11900000', side: '1' });
  const text = JSON.stringify(said);
  for (const secret of ['deadbeef', '123456789', ME.toLowerCase()]) assert.ok(!text.toLowerCase().includes(secret), `${secret} is not written`);
  const auth = step({ type: 'eip7702_authorization', payload: { anything: true } });
  assert.deepEqual(heldOf(auth, 'eip7702'), { why: 'eip7702', type: 'eip7702_authorization', venue: 'polymarket', chainId: 137 });
  assert.equal(heldOf(step({ type: 'personal_sign', payload: `0x${'ab'.repeat(32)}` }), 'kind').message, 'a bare 32-byte hash');
  assert.equal(heldOf(step({ type: 'personal_sign', payload: 'Sign in to the venue' }), 'venue').message, 'text');
  assert.equal(heldOf(step({ purpose: 'app_fee', optional: true, type: 'eip712', payload: {} }), 'kind').purpose, 'app_fee');
  assert.equal(heldOf(step({ venue: 'a venue <script>' }), 'bad why!').venue, 'unknown', 'a word that is not plain is not repeated');
});

test('the record, read again before it is written down: known keys and plain values, or nothing', () => {
  const good = { why: 'recipient', type: 'transaction', venue: 'polymarket', chainId: 137, to: TOKEN, call: 'approve', spender: SPENDER, amount: 'max' };
  assert.deepEqual(readHeld(good), good);
  assert.equal(readHeld({ ...good, note: 'anything else' }), null, 'a key the record does not have');
  assert.equal(readHeld({ ...good, to: '<img src=x>' }), null);
  assert.equal(readHeld({ ...good, amount: 'x'.repeat(400) }), null);
  assert.equal(readHeld({ ...good, chainId: -1 }), null);
  assert.equal(readHeld({ type: 'transaction' }), null, 'no reason: no record');
  assert.equal(readHeld([good]), null);
  assert.equal(readHeld(null), null);
  assert.equal(heldLine(good), 'polymarket · approve · recipient');
  assert.equal(heldLine({ why: 'eip7702', type: 'eip7702_authorization', venue: 'polymarket' }), 'polymarket · eip7702_authorization · eip7702');
});

test('a Hyperliquid transfer held back: its token and amount are said — the figures its limit is held against', () => {
  const sendAsset = step({ type: 'eip712', venue: 'hyperliquid', chainId: null, payload: { domain: { name: 'HyperliquidSignTransaction', chainId: 1, verifyingContract: '0x0000000000000000000000000000000000000000' }, primaryType: 'HyperliquidTransaction:SendAsset', types: {}, message: { nonce: 1, token: 'USDC:0x6d1e7cde53ba9467b783cb7c530ce054', amount: '5.05', sourceDex: '', destination: '0x66cf0aace1b4e562593bec10ec7868fba9932224', destinationDex: '', fromSubAccount: '', hyperliquidChain: 'Mainnet' } } });
  const said = heldOf(sendAsset, 'amount');
  assert.deepEqual([said.primaryType, said.token, said.amount, said.destination, said.why], ['HyperliquidTransaction:SendAsset', 'USDC', '5.05', '0x66cf0aace1b4e562593bec10ec7868fba9932224', 'amount']);
  assert.deepEqual(readHeld(said), said, 'and the server takes the record whole');
  assert.equal(heldOf(step({ type: 'eip712', payload: { domain: {}, primaryType: 'Order', message: { amount: '5.05', token: 'USDC' } } }), 'kind').amount, undefined, 'only for Hyperliquid’s own transfers');
});

test('a batch of calls held back: every call said — its contract, what it calls, whom it names', () => {
  const pad64 = (hex) => hex.replace(/^0x/, '').toLowerCase().padStart(64, '0');
  const batch = step({ type: 'eip712', payload: { domain: { name: 'DepositWallet', chainId: 137, verifyingContract: '0x7e57000000000000000000000000000000000d05' }, primaryType: 'Batch', types: {}, message: { wallet: '0x7e57000000000000000000000000000000000d05', nonce: 0, deadline: 1, calls: [{ target: TOKEN, value: '0', data: `0x095ea7b3${pad64(SPENDER)}${'f'.repeat(64)}` }, { target: SPENDER, value: '0', data: '0xdeadbeef' + pad64(ME) }] } } });
  const said = heldOf(batch, 'call');
  assert.equal(said.calls, 2);
  assert.equal(said.call1, `${TOKEN} approve ${SPENDER} amount max bytes 68 keys target value data`);
  assert.equal(said.call2, `${SPENDER} 0xdeadbeef self bytes 36 keys target value data`);
  assert.deepEqual(readHeld(said), said, 'and the server takes the record whole');
});
