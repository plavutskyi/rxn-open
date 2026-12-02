import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerUrl, askOf, chainHex, chainToSign, messageText, refusalOf, shownOf } from './desktop.ts';
import { en } from '../../i18n/messages/index.ts';
import { translator } from '../../i18n/t.ts';

/** The page's words in English: the titles and refusals the page shows come from the `wallet` dictionary. */
const t = translator('en', en, 'wallet');

const ME = '0xabcd000000000000000000000000000000001234';
const ID = '0123456789abcdef0123456789abcdef';

/** The fragment as the app writes it (`wallet.rs`: JSON, form-encoded — spaces as `+`). */
const fragment = (ask) => `#${new URLSearchParams({ x: JSON.stringify(ask) }).toString().slice(2)}`;

const approve = JSON.stringify({
  domain: { name: 'HyperliquidSignTransaction', version: '1', chainId: 42161, verifyingContract: '0x0000000000000000000000000000000000000000' },
  types: { 'HyperliquidTransaction:ApproveAgent': [{ name: 'hyperliquidChain', type: 'string' }] },
  primaryType: 'HyperliquidTransaction:ApproveAgent',
  message: { hyperliquidChain: 'Mainnet', signatureChainId: '0xa4b1', agentAddress: '0x00000000000000000000000000000000000000bb', agentName: 'RXN desktop', nonce: 1 },
});

test('the app’s three asks are read from the fragment; anything else is not an ask', () => {
  const connect = askOf(fragment({ v: 1, id: ID, method: 'eth_requestAccounts', params: [], account: null, chain: '0xa4b1' }));
  assert.deepEqual(connect, { id: ID, method: 'eth_requestAccounts', params: [], account: null, chain: '0xa4b1' });
  const sign = askOf(fragment({ v: 1, id: ID, method: 'eth_signTypedData_v4', params: [ME.toLowerCase(), approve], account: ME, chain: '0xa4b1' }));
  assert.equal(sign?.params[1], approve, 'the typed data exactly as the app asked, spaces and all');
  assert.ok(askOf(fragment({ v: 1, id: ID, method: 'personal_sign', params: ['0x6869', ME], account: ME, chain: null })));
  for (const bad of [
    { v: 1, id: ID, method: 'eth_sendTransaction', params: [], account: ME },
    { v: 2, id: ID, method: 'eth_requestAccounts', params: [] },
    { v: 1, id: 'abc', method: 'eth_requestAccounts', params: [] },
    { v: 1, id: ID, method: 'eth_signTypedData_v4', params: [ME, approve], account: null },
    { v: 1, id: ID, method: 'eth_signTypedData_v4', params: ['0x00000000000000000000000000000000000000cc', approve], account: ME },
    { v: 1, id: ID, method: 'eth_signTypedData_v4', params: [ME, '{"not":"typed"}'], account: ME },
    { v: 1, id: ID, method: 'eth_signTypedData_v4', params: [ME, approve.replace('ApproveAgent', 'Withdraw').replace('ApproveAgent', 'Withdraw')], account: ME },
    { v: 1, id: ID, method: 'eth_signTypedData_v4', params: [ME, approve.replace('HyperliquidSignTransaction', 'USD Coin')], account: ME },
    { v: 1, id: ID, method: 'personal_sign', params: ['0x686', ME], account: ME },
    { v: 1, id: ID, method: 'personal_sign', params: ['hello', ME], account: ME },
    { v: 1, id: ID, method: 'eth_requestAccounts', params: [], account: 'me' },
    { v: 1, id: ID, method: 'eth_requestAccounts', params: [], chain: '0x0' },
  ]) {
    assert.equal(askOf(fragment(bad)), null, JSON.stringify(bad));
  }
  assert.equal(askOf(''), null);
  assert.equal(askOf('#%7Bnot json'), null);
});

test('typed data is signed on its own network; a message and a connection need none', () => {
  const sign = askOf(fragment({ v: 1, id: ID, method: 'eth_signTypedData_v4', params: [ME, approve], account: ME, chain: '0x1' }));
  assert.equal(chainToSign(sign), '0xa4b1');
  assert.equal(chainToSign(askOf(fragment({ v: 1, id: ID, method: 'eth_requestAccounts', params: [] }))), null);
  assert.equal(chainHex(421614), '0x66eee');
  assert.equal(chainHex('0xA4B1'), '0xa4b1');
  assert.equal(chainHex('42161'), '0xa4b1');
  assert.equal(chainHex(0), null);
});

test('what the person checks: Hyperliquid’s action in words, its fields, never the nonce', () => {
  const sign = askOf(fragment({ v: 1, id: ID, method: 'eth_signTypedData_v4', params: [ME, approve], account: ME, chain: '0xa4b1' }));
  const shown = shownOf(sign);
  assert.equal(shown.title, 'approveAgent');
  assert.equal(t(`desktop.titles.${shown.title}`), 'Approve a trading key for RXN desktop');
  assert.deepEqual(shown.lines, [
    ['hyperliquidChain', 'Mainnet'],
    ['agentAddress', '0x00000000000000000000000000000000000000bb'],
    ['agentName', 'RXN desktop'],
  ]);
  const message = askOf(fragment({ v: 1, id: ID, method: 'personal_sign', params: ['0x52584e20706172746e657273', ME], account: ME }));
  assert.deepEqual(shownOf(message), { title: 'message', kind: null, message: 'RXN partners', lines: [] });
  assert.equal(t('desktop.titles.message'), 'Sign a message for RXN desktop');
  assert.equal(t('desktop.message'), 'Message');
  const other = askOf(fragment({ v: 1, id: ID, method: 'eth_signTypedData_v4', params: [ME, approve.replaceAll('ApproveAgent', 'UsdClassTransfer')], account: ME, chain: '0xa4b1' }));
  assert.equal(t(`desktop.titles.${shownOf(other).title}`), 'Move USDC between perps and spot');
  assert.equal(messageText('0x00ff'), '0x00ff', 'bytes that are not text stay bytes');
});

test('the answer goes back to the app only, through rxn://wallet', () => {
  const url = new URL(answerUrl(ID, { result: [ME], chain: '0xa4b1' }));
  assert.equal(url.protocol, 'rxn:');
  assert.equal(url.host, 'wallet');
  assert.equal(url.searchParams.get('id'), ID);
  assert.deepEqual(JSON.parse(url.searchParams.get('r')), { result: [ME], chain: '0xa4b1' });
  assert.deepEqual(refusalOf({ code: 4001 }), { error: { code: 4001, message: 'You declined in your wallet.' } });
  assert.deepEqual(refusalOf({ code: 'ACTION_REJECTED' }).error.code, 4001);
  assert.deepEqual(refusalOf(new Error('x')), { error: { code: -32603, message: 'Your wallet did not answer.' } });
});

test('in the app, what its wallet cannot do is said in its own words (a deposit goes from the browser)', async () => {
  const { problemText, walletError } = await import('./store.ts');
  const said = (error) => problemText(t, walletError(error));
  assert.equal(said({ code: 4200, message: 'Deposit from rxn.gg in your browser.' }), 'Deposit from rxn.gg in your browser.');
  assert.equal(said({ code: 4200, message: 'x'.repeat(200) }), 'Your wallet did not answer.');
  assert.equal(said({ code: 4001 }), 'You declined in your wallet.');
  assert.equal(said({ code: -32002 }), 'Your wallet is already asking — open it.');
  assert.equal(said(Object.assign(new Error('Reconnect your wallet with this network.'), { code: 4200, key: 'reconnectNetwork' })), 'Reconnect your wallet with this network.');
});
