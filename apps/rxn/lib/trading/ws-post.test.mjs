import assert from 'node:assert/strict';
import test from 'node:test';
import { createWriteSocket } from './ws-post.ts';

class FakeSocket {
  readyState = 0; // CONNECTING
  sent = [];
  listeners = new Map();

  addEventListener(type, listener) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  send(data) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
    this.emit('close', {});
  }
  open() {
    this.readyState = 1;
    this.emit('open', {});
  }
  message(payload) {
    this.emit('message', { data: JSON.stringify(payload) });
  }
  emit(type, event) {
    for (const fn of this.listeners.get(type) ?? []) fn(event);
  }
}

test('createWriteSocket sends Hyperliquid post action when OPEN and resolves matching id', async () => {
  let sock = null;
  const client = createWriteSocket({
    url: 'wss://api.hyperliquid.xyz/ws',
    createSocket: () => {
      sock = new FakeSocket();
      return sock;
    },
    heartbeatMs: 60_000,
  });

  const cold = await client.post({ action: { type: 'order' }, nonce: 1 });
  assert.deepEqual(cold, { sent: false });
  assert.ok(sock !== null);

  sock.open();
  assert.equal(client.ready(), true);

  const req = client.post({ action: { type: 'order', orders: [] }, nonce: 42 });
  assert.equal(sock.sent.length, 1);
  const frame = JSON.parse(sock.sent[0]);
  assert.equal(frame.method, 'post');
  assert.equal(frame.request.type, 'action');
  assert.equal(frame.request.payload.nonce, 42);

  sock.message({ channel: 'pong' });
  sock.message({
    channel: 'post',
    data: {
      id: frame.id,
      response: { type: 'action', payload: { status: 'ok', response: { type: 'order' } } },
    },
  });

  const ans = await req;
  assert.deepEqual(ans, { sent: true, ok: true, payload: { status: 'ok', response: { type: 'order' } } });
  client.close();
});

test('createWriteSocket maps explicit Hyperliquid error payload and treats mid-flight drop as silent (no double-send)', async () => {
  let sock = null;
  const client = createWriteSocket({
    url: 'wss://api.hyperliquid.xyz/ws',
    createSocket: () => {
      sock = new FakeSocket();
      return sock;
    },
    heartbeatMs: 60_000,
  });
  client.warm();
  sock.open();

  const errReq = client.post({ action: { type: 'cancel' }, nonce: 2 });
  const id1 = JSON.parse(sock.sent[0]).id;
  sock.message({
    channel: 'post',
    data: { id: id1, response: { type: 'error', payload: 'Invalid nonce' } },
  });
  assert.deepEqual(await errReq, { sent: true, ok: false, silent: false, error: 'Invalid nonce' });

  const dropReq = client.post({ action: { type: 'order' }, nonce: 3 });
  sock.close();
  assert.deepEqual(await dropReq, { sent: true, ok: false, silent: true });
  client.close();
});
