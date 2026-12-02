import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDesktopSocket, reconnectDesktopSockets } from './desktop-ws.ts';

function fakeNativeSocket(url) {
  const sock = {
    url,
    tunneled: false,
    readyState: 0,
    sent: [],
    closed: false,
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    send(d) {
      this.sent.push(d);
    },
    close() {
      this.closed = true;
      this.readyState = 3;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  return sock;
}

test('routes frames through Rust tunnel when wsOpen returns an id and marks socket tunneled', async () => {
  const sent = [];
  const closed = [];
  let emit = () => {};
  const bridge = {
    getConfig: async () => ({ mode: 'socks5' }),
    setConfig: async (c) => c,
    ping: async () => ({ ok: true, ms: 20, route: 'socks5' }),
    wsOpen: async () => ({ id: 42, route: 'socks5://1.2.3.4:1080' }),
    wsSend: async (id, data) => void sent.push([id, data]),
    wsClose: async (id) => void closed.push(id),
    onWsEvent: (fn) => {
      emit = fn;
      return () => {};
    },
  };
  const ws = openDesktopSocket('wss://api.hyperliquid.xyz/ws', { bridge, createNative: () => assert.fail('must not open native socket in proxy mode') });
  const heard = [];
  ws.addEventListener('open', () => heard.push('open-listener'));
  ws.onopen = () => heard.push('onopen');
  ws.onmessage = (ev) => heard.push(`msg:${ev.data}`);
  ws.onclose = () => heard.push('onclose');

  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ws.tunneled, true);
  emit({ kind: 'open', id: 42, route: 'socks5://1.2.3.4:1080' });
  assert.equal(ws.readyState, 1);
  ws.send('{"method":"ping"}');
  emit({ kind: 'message', id: 42, data: '{"channel":"pong"}' });
  reconnectDesktopSockets();

  assert.deepEqual(sent, [[42, '{"method":"ping"}']]);
  assert.deepEqual(closed, [42]);
  assert.deepEqual(heard, ['onopen', 'open-listener', 'msg:{"channel":"pong"}', 'onclose']);
  assert.equal(ws.readyState, 3);
});

test('falls back to native socket ONLY when wsOpen returns null (direct mode) and hot-reconnects on route switch', async () => {
  let created = null;
  const bridge = {
    getConfig: async () => ({ mode: 'direct' }),
    setConfig: async (c) => c,
    ping: async () => ({ ok: true, ms: 10, route: 'direct' }),
    wsOpen: async () => null,
    wsSend: async () => {},
    wsClose: async () => {},
    onWsEvent: () => () => {},
  };
  const ws = openDesktopSocket('wss://api.hyperliquid.xyz/ws', {
    bridge,
    createNative: (url) => (created = fakeNativeSocket(url)),
  });
  let closes = 0;
  ws.onclose = () => (closes += 1);
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(created);
  assert.equal(ws.tunneled, false);
  created.readyState = 1;
  created.onopen?.({});
  ws.send('hello');
  assert.deepEqual(created.sent, ['hello']);
  reconnectDesktopSockets();
  assert.equal(created.closed, true);
  assert.equal(closes, 1);
});

test('never leaks to direct socket when proxy wsOpen fails', async () => {
  const bridge = {
    getConfig: async () => ({ mode: 'socks5' }),
    setConfig: async (c) => c,
    ping: async () => ({ ok: false, ms: null, route: 'socks5' }),
    wsOpen: async () => {
      throw new Error('proxy host is empty');
    },
    wsSend: async () => {},
    wsClose: async () => {},
    onWsEvent: () => () => {},
  };
  let errored = false;
  let closed = false;
  const ws = openDesktopSocket('wss://api.hyperliquid.xyz/ws', {
    bridge,
    createNative: () => assert.fail('must never leak directly on proxy failure'),
  });
  ws.onerror = () => (errored = true);
  ws.onclose = () => (closed = true);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(errored, true);
  assert.equal(closed, true);
  assert.equal(ws.readyState, 3);
});
