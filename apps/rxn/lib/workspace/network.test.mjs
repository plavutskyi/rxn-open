import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_NET_CONFIG, FAIR_MS, GOOD_MS, LIMITED, parseProxyLine, sanitizeNetConfig, speedOf } from './network.ts';

test('parseProxyLine parses ip:port, ip:port:user:pass, and scheme URLs cleanly', () => {
  assert.deepEqual(parseProxyLine('45.12.88.10:1080'), { host: '45.12.88.10', port: 1080, username: '', password: '' });
  assert.deepEqual(parseProxyLine('tokyo.fastping.io:8080:trader:secret123'), {
    host: 'tokyo.fastping.io',
    port: 8080,
    username: 'trader',
    password: 'secret123',
  });
  assert.deepEqual(parseProxyLine('socks5://u1:p1@10.0.0.5:1080'), {
    mode: 'socks5',
    host: '10.0.0.5',
    port: 1080,
    username: 'u1',
    password: 'p1',
  });
  assert.equal(parseProxyLine('invalid:99999'), null);
  assert.equal(parseProxyLine(''), null);
});

test('sanitizeNetConfig enforces valid modes, port bounds, and https/wss endpoints', () => {
  assert.deepEqual(sanitizeNetConfig(null), DEFAULT_NET_CONFIG);
  const s = sanitizeNetConfig({
    mode: 'socks5',
    host: '1.2.3.4',
    port: 1080,
    username: 'rxn',
    password: 'pw',
    customInfoUrl: 'https://tokyo.rpc.example/info',
    customWsUrl: 'ws://insecure.example/ws',
  });
  assert.equal(s.mode, 'socks5');
  assert.equal(s.host, '1.2.3.4');
  assert.equal(s.port, 1080);
  assert.equal(s.customInfoUrl, 'https://tokyo.rpc.example/info');
  assert.equal(s.customWsUrl, '', 'plain ws:// rejected; only wss:// allowed');
});

test('the line to the venue in one word — good from Europe (a read to Tokyo takes about 0.3 s), slow only when an order would land late', () => {
  assert.equal(speedOf(null), null, 'not measured yet: nothing to say');
  assert.equal(speedOf({ ok: true, ms: 270 }), 'good');
  assert.equal(speedOf({ ok: true, ms: GOOD_MS }), 'good');
  assert.equal(speedOf({ ok: true, ms: GOOD_MS + 1 }), 'fair');
  assert.equal(speedOf({ ok: true, ms: FAIR_MS }), 'fair');
  assert.equal(speedOf({ ok: true, ms: FAIR_MS + 1 }), 'slow');
  assert.equal(speedOf({ ok: false, ms: null }), 'off');
  assert.equal(speedOf({ ok: true, ms: null }), 'off');
  // The venue limiting this address (a 429, a refusal with the line up) is no line down.
  assert.equal(speedOf({ ok: false, ms: null, error: LIMITED }), 'limited');
});
