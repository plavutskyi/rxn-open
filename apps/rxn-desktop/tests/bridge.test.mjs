import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { FakeKeyboardEvent, fakeWindow, loadBridge, press } from './fake-window.mjs';

const bridge = loadBridge();
const DESK = { v: 1, origin: 'https://rxn.gg', role: 'desk', block: null, vault: false, version: '0.2.0', platform: 'windows' };

/** A page with the scalper's desk, a chart beside it, a ticket field, the reference book and an open-able dialog. */
function page(options = {}) {
  const fake = fakeWindow(options);
  const { doc } = fake;
  const desk = doc.create('div', { class: 'ryntra-scalp-keys x1' });
  const deskBook = doc.create('div', { class: 'ryntra-scalp-book' });
  const reference = doc.create('div', { 'data-ryntra-reference': '' });
  const referenceRow = doc.create('div');
  reference.append(referenceRow);
  desk.append(deskBook, reference);
  const chart = doc.create('section', { class: 'ryntra-chart' });
  const canvas = doc.create('div', { role: 'application', tabindex: '0' });
  chart.append(canvas);
  const ticket = doc.create('form');
  const size = doc.create('input', { inputmode: 'decimal' });
  const note = doc.create('div', { contenteditable: '' });
  const plain = doc.create('div', { contenteditable: 'false' });
  ticket.append(size, note, plain);
  const popover = doc.create('div', { role: 'dialog', 'aria-label': 'Account' });
  const popoverButton = doc.create('button');
  popover.append(popoverButton);
  doc.body.append(desk, chart, ticket);
  const heard = [];
  desk.addEventListener('keydown', (event) => heard.push({ code: event.code, shift: event.shiftKey, trusted: event.isTrusted }));
  return { ...fake, desk, deskBook, reference, referenceRow, chart, canvas, size, note, plain, popover, popoverButton, heard };
}

function installed(config = DESK, options = {}) {
  const p = page(options);
  bridge(config, p.win);
  return p;
}

// ---------- The keys are the core's ----------

/** The vendored archive RXN builds with (`apps/rxn/package.json`, `@ryntra/core`, optional); the open copy of the code names none and has none. */
const CORE_ARCHIVE = (() => {
  const rxn = new URL('../../rxn/', import.meta.url);
  const pkg = JSON.parse(readFileSync(new URL('package.json', rxn), 'utf8'));
  const core = pkg.optionalDependencies?.['@ryntra/core'] ?? pkg.dependencies?.['@ryntra/core'];
  return core ? new URL(core.replace(/^file:/, ''), rxn) : null;
})();
const NO_CORE = CORE_ARCHIVE && existsSync(CORE_ARCHIVE) ? false : 'no chart core in this copy of the code';

/** The core's own `keys.js`, read from that archive. */
async function coreKeys() {
  const archive = readFileSync(CORE_ARCHIVE);
  const tar = gunzipSync(archive);
  for (let at = 0; at + 512 <= tar.length; ) {
    const name = tar.subarray(at, at + 100).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(tar.subarray(at + 124, at + 136).toString('utf8').replace(/\0.*$/s, '').trim() || '0', 8);
    if (!name) break;
    if (name === 'package/dist/chart/scalp/keys.js') {
      const source = tar.subarray(at + 512, at + 512 + size).toString('utf8');
      return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error('keys.js is not in the core archive');
}

test('the desktop keys are the core desk keys RXN builds with: the same table, the same reading of every press', { skip: NO_CORE }, async () => {
  const core = await coreKeys();
  const api = bridge(null, null);
  assert.deepEqual(api.SCALP_KEYS.map((k) => ({ ...k })), core.SCALP_KEYS.map((k) => ({ ...k })));
  const codes = ['KeyB', 'KeyS', 'KeyC', 'KeyX', 'KeyA', 'ArrowUp', 'ArrowDown', 'Escape', 'KeyN', 'Space', 'Enter'];
  let presses = 0;
  for (const code of codes)
    for (let bits = 0; bits < 128; bits++) {
      const press = {
        code,
        shiftKey: Boolean(bits & 1),
        ctrlKey: Boolean(bits & 2),
        altKey: Boolean(bits & 4),
        metaKey: Boolean(bits & 8),
        repeat: Boolean(bits & 16),
        inField: Boolean(bits & 32),
        inReference: Boolean(bits & 64),
      };
      assert.equal(api.actionOf(press), core.actionOf(press), JSON.stringify(press));
      presses++;
    }
  assert.equal(presses, codes.length * 128);
});

// ---------- Only on rxn.gg ----------

test('on any other page — the app’s own first screen, another site — the bridge does nothing', () => {
  for (const origin of ['tauri://localhost', 'http://tauri.localhost', 'https://app.hyperliquid.xyz', 'https://rxn.gg.evil.com']) {
    const p = page({ origin });
    const before = p.win.Notification;
    bridge(DESK, p.win);
    assert.equal(p.win.__RXN_DESKTOP__, undefined, origin);
    assert.equal(p.win.Notification, before, origin);
    assert.equal(p.win.listeners.size, 0, `${origin}: no listener`);
    assert.ok(p.win.documentPictureInPicture, `${origin}: nothing hidden`);
  }
  const p = page();
  bridge({ ...DESK, v: 2 }, p.win);
  assert.equal(p.win.__RXN_DESKTOP__, undefined, 'a config it does not know');
});

test('it installs once, and what the page may know of the shell cannot be swapped', () => {
  const p = installed();
  const desktop = p.win.__RXN_DESKTOP__;
  assert.deepEqual(Object.keys(desktop), ['v', 'version', 'platform', 'role', 'vault', 'pilot', 'network', 'windows']);
  assert.deepEqual(
    { ...desktop, pilot: undefined, network: undefined, windows: undefined },
    { v: 1, version: '0.2.0', platform: 'windows', role: 'desk', vault: undefined, pilot: undefined, network: undefined, windows: undefined },
  );
  assert.ok(Object.isFrozen(desktop.pilot));
  assert.ok(Object.isFrozen(desktop.network));
  assert.ok(Object.isFrozen(desktop.windows));
  assert.ok(Object.isFrozen(desktop));
  assert.throws(() => {
    'use strict';
    p.win.__RXN_DESKTOP__ = { vault: { get() {} } };
  }, TypeError);
  bridge(DESK, p.win);
  assert.equal(p.win.listeners.get('keydown').length, 1, 'a second call adds nothing');
});

test('native network proxy router is exposed to desk windows only and routes HTTP and tunneled sockets via rxn_net_* IPC commands', async () => {
  const p = installed(DESK, {
    answer: (cmd, args) => {
      if (cmd === 'rxn_net_get') return { mode: 'direct' };
      if (cmd === 'rxn_net_set') return args.config;
      if (cmd === 'rxn_net_ping') return { ok: true, ms: 42, route: 'socks5://1.2.3.4:1080' };
      if (cmd === 'rxn_net_exchange') return { status: 200, body: '{"status":"ok"}' };
      if (cmd === 'rxn_net_info') return { status: 200, body: '{"universe":[]}' };
      if (cmd === 'rxn_net_ws_open') return { id: 7, route: 'socks5://1.2.3.4:1080' };
      return null;
    },
  });
  const net = p.win.__RXN_DESKTOP__.network;
  assert.deepEqual(await net.getConfig(), { mode: 'direct' });
  assert.deepEqual(await net.setConfig({ mode: 'socks5', host: '1.2.3.4', port: 1080 }), { mode: 'socks5', host: '1.2.3.4', port: 1080 });
  assert.deepEqual(await net.ping({ mode: 'socks5' }), { ok: true, ms: 42, route: 'socks5://1.2.3.4:1080' });
  assert.deepEqual(await net.exchange('{"action":{}}'), { status: 200, body: '{"status":"ok"}' });
  assert.deepEqual(await net.info('{"type":"meta"}'), { status: 200, body: '{"universe":[]}' });
  assert.deepEqual(await net.wsOpen('wss://api.hyperliquid.xyz/ws'), { id: 7, route: 'socks5://1.2.3.4:1080' });
  await net.wsSend(7, '{"method":"ping"}');
  await net.wsClose(7);
  const events = [];
  const off = net.onWsEvent((ev) => events.push(ev));
  p.win.dispatchEvent(new p.win.CustomEvent('rxn-desktop-ws', { detail: { kind: 'message', id: 7, data: '{"channel":"pong"}' } }));
  off();
  p.win.dispatchEvent(new p.win.CustomEvent('rxn-desktop-ws', { detail: { kind: 'close', id: 7, code: 1000, reason: '' } }));
  assert.deepEqual(events, [{ kind: 'message', id: 7, data: '{"channel":"pong"}' }]);
  assert.deepEqual(
    p.calls.map((c) => c.cmd),
    ['rxn_net_get', 'rxn_net_set', 'rxn_net_ping', 'rxn_net_exchange', 'rxn_net_info', 'rxn_net_ws_open', 'rxn_net_ws_send', 'rxn_net_ws_close'],
  );
  const block = installed({ ...DESK, role: 'block', block: 'book' });
  assert.equal(block.win.__RXN_DESKTOP__.network, undefined, 'a block window has no network router');
  assert.equal(block.win.__RXN_DESKTOP__.windows, undefined, 'a block window has no companion window launcher');
});

test('multi-monitor companion suite shortcuts (Ctrl+Shift+S Screener, Ctrl+Shift+J Journal) and windows.open preserve locale', async () => {
  const uk = installed(DESK, { pathname: '/uk/desk' });
  const sKey = press(uk.canvas, { code: 'KeyS', key: 'S', ctrlKey: true, shiftKey: true });
  assert.equal(sKey.defaultPrevented, true);
  const jKey = press(uk.canvas, { code: 'KeyJ', key: 'J', ctrlKey: true, shiftKey: true });
  assert.equal(jKey.defaultPrevented, true);
  await uk.win.__RXN_DESKTOP__.windows.open('/uk/trade', false);
  await uk.win.__RXN_DESKTOP__.windows.open('https://evil.com/x', true);
  assert.deepEqual(uk.calls, [
    { cmd: 'rxn_new_desk', args: { path: '/uk/screener', reuse: true } },
    { cmd: 'rxn_new_desk', args: { path: '/uk/journal', reuse: true } },
    { cmd: 'rxn_new_desk', args: { path: '/uk/trade', reuse: false } },
    { cmd: 'rxn_new_desk', args: {} },
  ]);
  const en = installed({ ...DESK, platform: 'macos' }, { pathname: '/desk' });
  press(en.canvas, { code: 'KeyS', key: 'S', metaKey: true, shiftKey: true });
  assert.deepEqual(en.calls, [{ cmd: 'rxn_new_desk', args: { path: '/screener', reuse: true } }]);
});

// ---------- 1. The scalper's keys for the whole window ----------

test('a desk key pressed anywhere in the window reaches the desk once, as the same key, and the page does nothing else with it', () => {
  const p = installed();
  const original = press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true });
  assert.deepEqual(p.heard, [{ code: 'KeyB', shift: true, trusted: false }]);
  assert.equal(original.defaultPrevented, true);
  press(p.doc.body, { code: 'KeyX', key: 'X', shiftKey: true });
  press(p.chart, { code: 'ArrowUp', key: 'ArrowUp', shiftKey: true, repeat: true });
  assert.deepEqual(p.heard.map((h) => h.code), ['KeyB', 'KeyX', 'ArrowUp'], 'a held size key steps on, as on the desk');
});

test('the terminal’s own keys — Q and W at the best price too — stay the page’s: the bridge neither hands them on nor takes them', () => {
  const p = installed();
  for (const code of ['KeyB', 'KeyS', 'KeyX', 'KeyQ', 'KeyW']) {
    const event = press(p.canvas, { code, key: code.slice(3).toLowerCase() });
    assert.equal(event.defaultPrevented, false, `${code}: the page’s own listener hears it, on the whole window`);
  }
  assert.deepEqual(p.heard, [], 'none of them reaches the desk as a key of its own');
});

test('a key pressed on the desk is the desk’s own: never handed to it a second time', () => {
  const p = installed();
  press(p.deskBook, { code: 'KeyS', key: 'S', shiftKey: true });
  assert.deepEqual(p.heard, [{ code: 'KeyS', shift: true, trusted: true }]);
});

test('never in a field, the reference book or a dialog; never while a dialog, a menu or a list is open anywhere', () => {
  const p = installed();
  press(p.size, { code: 'KeyB', key: 'B', shiftKey: true });
  press(p.note, { code: 'KeyB', key: 'B', shiftKey: true });
  assert.deepEqual(p.heard, [], 'typing a capital B in the ticket is typing');
  press(p.plain, { code: 'KeyB', key: 'B', shiftKey: true });
  assert.equal(p.heard.length, 1, 'contenteditable="false" is no field');
  p.heard.length = 0;
  p.doc.body.append(p.popover);
  press(p.popoverButton, { code: 'KeyC', key: 'C', shiftKey: true });
  press(p.canvas, { code: 'KeyC', key: 'C', shiftKey: true });
  assert.deepEqual(p.heard, [], 'a menu or a Review open: keys wait');
  p.popover.parentNode = null;
  p.doc.body.children.pop();
  const menu = p.doc.create('div', { role: 'menu', 'aria-label': 'Layout' });
  p.doc.body.append(menu);
  press(p.canvas, { code: 'KeyX', key: 'X', shiftKey: true });
  assert.deepEqual(p.heard, [], 'the layout menu open: keys wait');
  menu.drawn = false;
  press(p.canvas, { code: 'KeyX', key: 'X', shiftKey: true });
  assert.equal(p.heard.length, 1, 'a menu not on screen holds nothing');
  p.heard.length = 0;
  const review = p.doc.create('dialog', { open: '' });
  p.doc.body.append(review);
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true });
  assert.deepEqual(p.heard, [], 'a modal <dialog open> waits too');
  const closed = p.doc.create('dialog');
  review.attrs.delete('open');
  p.doc.body.append(closed);
  press(p.canvas, { code: 'KeyX', key: 'X', shiftKey: true });
  assert.equal(p.heard.length, 1, 'a closed <dialog> holds nothing');
});

test('the reference book inside the desk keeps its keys to itself, as in the core', () => {
  const p = installed();
  press(p.referenceRow, { code: 'KeyB', key: 'B', shiftKey: true });
  assert.deepEqual(p.heard, [{ code: 'KeyB', shift: true, trusted: true }], 'heard once, by the desk itself, which ignores the reference');
});

test('never a key the page took, a key a script made, a held order key, or a key with Ctrl, Alt or ⌘', () => {
  const p = installed();
  p.canvas.addEventListener('keydown', (event) => event.code === 'KeyS' && event.preventDefault());
  press(p.canvas, { code: 'KeyS', key: 'S', shiftKey: true });
  const made = new FakeKeyboardEvent('keydown', { code: 'KeyB', key: 'B', shiftKey: true, bubbles: true });
  p.canvas.dispatchEvent(made);
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true, repeat: true });
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true, ctrlKey: true });
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true, altKey: true });
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true, metaKey: true });
  press(p.canvas, { code: 'KeyB', key: 'b' });
  assert.deepEqual(p.heard, []);
});

test('never in a window behind another, a hidden one, or with no desk on screen', () => {
  const p = installed();
  p.doc.focused = false;
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true });
  p.doc.focused = true;
  p.doc.visibilityState = 'hidden';
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true });
  p.doc.visibilityState = 'visible';
  p.desk.drawn = false;
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true });
  assert.deepEqual(p.heard, []);
  p.desk.drawn = true;
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true });
  assert.equal(p.heard.length, 1);
});

test('an order key waits a moment after the window comes to the front; a cancel and Esc never wait', () => {
  let clock = 10_000;
  const p = installed(DESK, { now: () => clock });
  const api = bridge(null, null);
  for (const fn of p.win.listeners.get('focus')) fn({ target: p.win });
  for (const code of ['KeyB', 'KeyS', 'KeyC']) press(p.canvas, { code, key: code.slice(3), shiftKey: true });
  assert.deepEqual(p.heard, [], 'an Alt-Tab with Shift held is not an order');
  press(p.canvas, { code: 'KeyX', key: 'X', shiftKey: true });
  press(p.canvas, { code: 'Escape', key: 'Escape' });
  assert.deepEqual(p.heard.map((h) => h.code), ['KeyX', 'Escape']);
  clock += api.FOCUS_SETTLE_MS;
  press(p.canvas, { code: 'KeyB', key: 'B', shiftKey: true });
  assert.deepEqual(p.heard.map((h) => h.code), ['KeyX', 'Escape', 'KeyB']);
});

test('Esc reaches the desk (twice leaves one-click) and keeps its meaning on the page', () => {
  const p = installed();
  const original = press(p.canvas, { code: 'Escape', key: 'Escape' });
  assert.deepEqual(p.heard.map((h) => h.code), ['Escape']);
  assert.equal(original.defaultPrevented, false, 'a menu on the page still closes');
});

test('the rule, one reason at a time', () => {
  const api = bridge(null, null);
  const base = { action: 'buy', target: null, desk: { contains: () => false }, trusted: true, taken: false, focused: true, visible: true, modal: false, sinceFront: 10_000 };
  assert.equal(api.decide(base), 'forward');
  for (const [key, value] of Object.entries({ action: null, desk: null, trusted: false, taken: true, focused: false, visible: false, modal: true, sinceFront: 0 }))
    assert.equal(api.decide({ ...base, [key]: value }), 'skip', key);
  assert.equal(api.decide({ ...base, action: 'cancelAll', sinceFront: 0 }), 'forward');
  assert.deepEqual([...api.ORDER_ACTIONS].sort(), ['buy', 'close', 'sell']);
});

// ---------- 4. One more desk ----------

test('Ctrl+N (⌘N on a Mac) opens one more desk window; never from a block’s window', async () => {
  const p = installed();
  const n = press(p.canvas, { code: 'KeyN', key: 'n', ctrlKey: true });
  assert.equal(n.defaultPrevented, true);
  assert.deepEqual(p.calls, [{ cmd: 'rxn_new_desk', args: {} }]);
  press(p.canvas, { code: 'KeyN', key: 'n', metaKey: true });
  press(p.canvas, { code: 'KeyN', key: 'N', ctrlKey: true, shiftKey: true });
  press(p.canvas, { code: 'KeyN', key: 'n', ctrlKey: true, repeat: true });
  assert.equal(p.calls.length, 1);
  const mac = installed({ ...DESK, platform: 'macos' });
  press(mac.canvas, { code: 'KeyN', key: 'n', metaKey: true });
  press(mac.canvas, { code: 'KeyN', key: 'n', ctrlKey: true });
  assert.deepEqual(mac.calls.map((c) => c.cmd), ['rxn_new_desk']);
  const block = installed({ ...DESK, role: 'block', block: 'chart' });
  press(block.canvas, { code: 'KeyN', key: 'n', ctrlKey: true });
  assert.deepEqual(block.calls, []);
});

// ---------- 2. Notifications through the system ----------

test('the page’s notification is the system’s: title and one line, cleaned and cut, through rxn_notify', async () => {
  const p = installed();
  const N = p.win.Notification;
  assert.equal(N.permission, 'granted');
  assert.equal(await N.requestPermission(), 'granted');
  const shown = new N('Guard fired · BTC', { body: 'Your long closed near 61,240.5,\nbefore liquidation.', tag: 'guard:42', requireInteraction: true, data: { url: '/trade?market=BTC' } });
  assert.equal(shown.title, 'Guard fired · BTC');
  shown.onclick = () => {};
  shown.close();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(p.calls, [{ cmd: 'rxn_notify', args: { note: { title: 'Guard fired · BTC', body: 'Your long closed near 61,240.5, before liquidation.', tag: 'guard:42', urgent: true } } }]);
  assert.throws(() => N('no new'), TypeError);
  const long = bridge(null, null).noteOf('x'.repeat(500), { body: 'y'.repeat(900) });
  assert.equal(long.title.length, 120);
  assert.equal(long.body.length, 300);
  assert.equal(long.urgent, false);
});

test('the service worker’s showNotification goes to the system too, and resolves once shown', async () => {
  const p = installed();
  const registration = new p.win.ServiceWorkerRegistration();
  assert.equal(await registration.showNotification('Price · ETH', { body: 'ETH crossed 2,400', tag: 'price:a1' }), undefined);
  assert.deepEqual(p.calls, [{ cmd: 'rxn_notify', args: { note: { title: 'Price · ETH', body: 'ETH crossed 2,400', tag: 'price:a1', urgent: false } } }]);
});

test('a refused notification rejects, so the page tries it again later', async () => {
  const p = installed(DESK, {
    answer: (cmd) => {
      if (cmd === 'rxn_notify') throw new Error('too many notifications');
    },
  });
  const registration = new p.win.ServiceWorkerRegistration();
  await assert.rejects(registration.showNotification('Funding · SOL', {}), /too many/);
});

// ---------- 3. Blocks on other monitors ----------

test('Document Picture-in-Picture is hidden: a block out goes to a window of the app', () => {
  const p = installed();
  assert.equal(p.win.documentPictureInPicture, undefined);
  assert.equal('documentPictureInPicture' in p.win.Window.prototype, false);
});

test('a block’s window: named as the desk’s block, marked in its session, closes through the shell, never the vault', async () => {
  const p = installed({ ...DESK, role: 'block', block: 'book', vault: true });
  assert.equal(p.win.name, 'rxn-window-book', 'the page never keeps the key in a window so named');
  assert.equal(p.win.sessionStorage.getItem('rxn.window.tab.v1'), '1');
  assert.equal(p.win.__RXN_DESKTOP__.role, 'block');
  assert.equal(p.win.__RXN_DESKTOP__.vault, undefined);
  p.win.close();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(p.calls, [{ cmd: 'rxn_close_block', args: {} }]);
  const named = page();
  named.win.name = 'rxn-window-chart';
  bridge({ ...DESK, role: 'block', block: 'book' }, named.win);
  assert.equal(named.win.name, 'rxn-window-chart', 'a name the page gave stays');
  const desk = installed();
  assert.equal(desk.win.name, '');
  assert.equal(desk.win.sessionStorage.getItem('rxn.window.tab.v1'), null);
});

// ---------- 5. The OS vault, behind its flag ----------

test('the OS vault reaches the page only with the flag, in a desk window, as four calls to the shell', async () => {
  assert.equal(installed().win.__RXN_DESKTOP__.vault, undefined, 'flag off: the page keeps its key as in a browser');
  const kept = new Map();
  const p = installed({ ...DESK, vault: true }, {
    answer: (cmd, args) => {
      if (cmd === 'rxn_vault_get') return kept.get(args.id) ?? null;
      if (cmd === 'rxn_vault_put') return void kept.set(args.id, args.value);
      if (cmd === 'rxn_vault_put_if_absent') return kept.get(args.id) ?? (kept.set(args.id, args.value), args.value);
      if (cmd === 'rxn_vault_delete') return void kept.delete(args.id);
      return null;
    },
  });
  const vault = p.win.__RXN_DESKTOP__.vault;
  assert.ok(Object.isFrozen(vault));
  const id = 'agent:0x00000000000000000000000000000000000000aa';
  assert.equal(await vault.get(id), null);
  await vault.put(id, '{"v":1}');
  assert.equal(await vault.putIfAbsent(id, '{"v":2}'), '{"v":1}');
  await vault.delete(id);
  assert.equal(await vault.get(id), null);
  assert.deepEqual(p.calls.map((c) => c.cmd), ['rxn_vault_get', 'rxn_vault_put', 'rxn_vault_put_if_absent', 'rxn_vault_delete', 'rxn_vault_get']);
});

// ---------- 7. The autopilot's one executor ----------

test('the autopilot asks the shell for an account’s lease from a desk window only; a block’s window has none', async () => {
  const held = new Map();
  const p = installed(DESK, {
    answer: (cmd, args) => {
      if (cmd === 'rxn_pilot_lease') return held.has(args.account) ? { held: false, token: 0 } : (held.set(args.account, 1), { held: true, token: 1 });
      if (cmd === 'rxn_pilot_release') return void held.delete(args.account);
      return null;
    },
  });
  const pilot = p.win.__RXN_DESKTOP__.pilot;
  const account = '0x00000000000000000000000000000000000000aa';
  assert.deepEqual(await pilot.lease(account), { held: true, token: 1 });
  assert.deepEqual(await pilot.lease(account), { held: false, token: 0 }, 'the shell decides: one window an account');
  await pilot.release(account);
  assert.deepEqual(p.calls.map((c) => [c.cmd, c.args.account]), [['rxn_pilot_lease', account], ['rxn_pilot_lease', account], ['rxn_pilot_release', account]]);
  assert.equal(installed({ ...DESK, role: 'block', block: 'book' }).win.__RXN_DESKTOP__.pilot, undefined, 'a block’s window never drives bots');
});

test('the bots with the terminal closed: a desk window says how many bots it drives, a count and the tray’s words only', async () => {
  const p = installed(DESK);
  const pilot = p.win.__RXN_DESKTOP__.pilot;
  await pilot.live(3, { open: 'Відкрити RXN', stopAll: 'Зупинити\nвсіх ботів', quit: 'Вийти з RXN', running: 'RXN · 3 боти працюють', awayTitle: 'Боти працюють далі', awayBody: 'x'.repeat(500), key: '0xsecret' });
  await pilot.live(-2);
  await pilot.live(1e9, 'not words');
  await pilot.live('2.7');
  const lives = p.calls.filter((c) => c.cmd === 'rxn_pilot_live').map((c) => c.args);
  assert.deepEqual(lives[0].words, { open: 'Відкрити RXN', stopAll: 'Зупинити всіх ботів', quit: 'Вийти з RXN', running: 'RXN · 3 боти працюють', awayTitle: 'Боти працюють далі', awayBody: 'x'.repeat(300) }, 'its words cut and cleaned, nothing else of the page');
  assert.deepEqual(lives.map((l) => l.live), [3, 0, 999, 2], 'a whole count from 0 to 999');
  assert.deepEqual(lives.slice(1).map((l) => l.words), [null, null, null], 'no words — the shell keeps the last ones');
  assert.match(lives[0].doc, /^[0-9a-f]{16}$/, 'each count names its document');
  assert.ok(lives.every((l) => l.doc === lives[0].doc), 'the same document, the same id');
  const again = installed(DESK);
  await again.win.__RXN_DESKTOP__.pilot.live(1);
  assert.notEqual(again.calls.find((c) => c.cmd === 'rxn_pilot_live').args.doc, lives[0].doc, 'another document — the same window loaded anew — another id');
  assert.equal(installed({ ...DESK, role: 'block', block: 'book' }).win.__RXN_DESKTOP__.pilot, undefined, 'a block’s window drives no bot');
});

test('only the first desk says closing it leaves the bots running: another desk window closes for real', () => {
  assert.equal(installed({ ...DESK, first: true }).win.__RXN_DESKTOP__.pilot.first, true);
  assert.equal(installed({ ...DESK, first: false }).win.__RXN_DESKTOP__.pilot.first, false, 'desk-2');
  assert.equal(installed(DESK).win.__RXN_DESKTOP__.pilot.first, false, 'not said: never promised');
  assert.equal(installed({ ...DESK, first: 'yes' }).win.__RXN_DESKTOP__.pilot.first, false, 'only a plain true');
});

test('the tray’s «Stop all bots» reaches the page as its own «Stop all», once a listener, until it lets go', () => {
  const p = installed(DESK);
  const pilot = p.win.__RXN_DESKTOP__.pilot;
  const heard = [];
  const off = pilot.onStopAll(() => heard.push('a'));
  pilot.onStopAll(() => {
    throw new Error('a page’s own failure');
  });
  pilot.onStopAll(() => heard.push('c'));
  assert.equal(typeof pilot.onStopAll('not a function'), 'function');
  p.win.dispatchEvent(new p.win.CustomEvent('rxn-desktop-stop-all'));
  assert.deepEqual(heard, ['a', 'c'], 'every listener, one failing listener stops none');
  off();
  p.win.dispatchEvent(new p.win.CustomEvent('rxn-desktop-stop-all'));
  assert.deepEqual(heard, ['a', 'c', 'c']);
  assert.equal(p.calls.filter((c) => c.cmd === 'rxn_pilot_live').length, 0, 'hearing it asks the shell nothing');
});

test('with no shell to answer, every call refuses at once — never a hang', async () => {
  const p = installed({ ...DESK, vault: true });
  delete p.win.__TAURI_INTERNALS__;
  await assert.rejects(p.win.__RXN_DESKTOP__.vault.get('agent:0x00000000000000000000000000000000000000aa'), /no shell/);
});

test('the bridge is plain script: no import, no module syntax, nothing fetched', () => {
  const source = readFileSync(new URL('../bridge/bridge.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /^\s*(import|export)\s/m);
  assert.doesNotMatch(source, /\bfetch\(|XMLHttpRequest|WebSocket|eval\(|new Function/);
  assert.ok(existsSync(new URL('../src-tauri/src/bridge.rs', import.meta.url)));
});

// ---------- The person's wallet, in their browser ----------

const ME = '0xabcd000000000000000000000000000000001234';
const SIG = `0x${'ab'.repeat(65)}`;
const APPROVE = JSON.stringify({ domain: { name: 'HyperliquidSignTransaction', chainId: 42161 }, types: {}, primaryType: 'HyperliquidTransaction:ApproveAgent', message: {} });

/** The wallets the page finds the way it finds them (`apps/rxn/lib/wallet/providers.ts`): it asks, they answer. */
function walletsOf(win) {
  const found = [];
  win.addEventListener('eip6963:announceProvider', (event) => found.push(event.detail));
  win.dispatchEvent(new win.CustomEvent('eip6963:requestProvider'));
  return found;
}

/** A desk whose shell answers the wallet's asks with `answers[method]` (the browser's answer) after one poll. */
function walletDesk(answers, options = {}) {
  let asked = null;
  let polls = 0;
  return installed(DESK, {
    ...options,
    answer: (cmd, args) => {
      if (cmd === 'rxn_wallet_ask') {
        asked = args.ask;
        polls = 0;
        return '0123456789abcdef0123456789abcdef';
      }
      if (cmd === 'rxn_wallet_answer') {
        polls += 1;
        if (polls < 2) return null;
        const answer = answers[asked.method];
        if (answer instanceof Error) throw answer;
        return answer;
      }
      return null;
    },
  });
}

test('a desk window has one more wallet, «Wallet in your browser», found the way wallets are found', () => {
  const p = walletDesk({});
  const found = walletsOf(p.win);
  assert.equal(found.length, 1);
  assert.equal(found[0].info.name, 'Wallet in your browser');
  assert.equal(found[0].info.rdns, 'gg.rxn.desktop.browser');
  assert.match(found[0].info.icon, /^data:image\/svg\+xml,/);
  assert.equal(typeof found[0].provider.request, 'function');
  const block = installed({ ...DESK, role: 'block', block: 'book' });
  assert.equal(walletsOf(block.win).length, 0, 'a block’s window never signs');
});

test('connecting asks the browser; the account and network are known after, without asking again', async () => {
  const p = walletDesk({ eth_requestAccounts: { result: [ME], chain: '0xA4B1' } });
  const wallet = walletsOf(p.win)[0].provider;
  const heard = [];
  wallet.on('accountsChanged', (a) => heard.push(['accounts', a]));
  wallet.on('chainChanged', (c) => heard.push(['chain', c]));
  assert.deepEqual(await wallet.request({ method: 'eth_accounts' }), []);
  assert.deepEqual(await wallet.request({ method: 'eth_requestAccounts' }), [ME]);
  assert.deepEqual(p.calls.find((c) => c.cmd === 'rxn_wallet_ask').args.ask, { method: 'eth_requestAccounts', params: [], account: null, chain: '0xa4b1' });
  assert.deepEqual(heard, [['accounts', [ME]]]);
  const asks = p.calls.length;
  assert.deepEqual(await wallet.request({ method: 'eth_accounts' }), [ME]);
  assert.equal(await wallet.request({ method: 'eth_chainId' }), '0xa4b1');
  assert.equal(p.calls.length, asks, 'nothing asked of the shell');
  // The next start of the window knows them too: public facts in the page's storage.
  assert.deepEqual(JSON.parse(p.local.get('rxn.desktop.wallet.v1')), { account: ME, chain: '0xa4b1' });
});

test('a signature is asked of the browser for the connected account only, and comes back as the wallet gave it', async () => {
  const p = walletDesk({ eth_requestAccounts: { result: [ME], chain: '0xa4b1' }, eth_signTypedData_v4: { result: SIG }, personal_sign: { result: SIG } });
  const wallet = walletsOf(p.win)[0].provider;
  await assert.rejects(wallet.request({ method: 'eth_signTypedData_v4', params: [ME.toLowerCase(), '{}'] }), (e) => e.code === 4100);
  await wallet.request({ method: 'eth_requestAccounts' });
  assert.equal(await wallet.request({ method: 'eth_signTypedData_v4', params: [ME.toLowerCase(), APPROVE] }), SIG);
  const ask = p.calls.filter((c) => c.cmd === 'rxn_wallet_ask').at(-1).args.ask;
  assert.deepEqual(ask, { method: 'eth_signTypedData_v4', params: [ME.toLowerCase(), APPROVE], account: ME, chain: '0xa4b1' });
  assert.equal(await wallet.request({ method: 'personal_sign', params: ['0x6869', ME] }), SIG);
  await assert.rejects(wallet.request({ method: 'personal_sign', params: ['0x6869', '0x00000000000000000000000000000000000000aa'] }), (e) => e.code === 4100);
});

test('no deposit from the app: moving the wallet’s network or sending a transaction is refused, nothing asked', async () => {
  const p = walletDesk({});
  const wallet = walletsOf(p.win)[0].provider;
  for (const method of ['wallet_switchEthereumChain', 'wallet_addEthereumChain', 'eth_sendTransaction']) {
    await assert.rejects(wallet.request({ method, params: [{ chainId: '0x66eee' }] }), (e) => e.code === 4200 && /Deposit from rxn\.gg/.test(e.message), method);
  }
  assert.equal(await wallet.request({ method: 'eth_chainId' }), '0xa4b1');
  assert.ok(!p.calls.some((c) => c.cmd === 'rxn_wallet_ask'));
});

test('the browser’s wallet signs only the RXN key, the builder fee and perps ↔ spot — money out goes from the browser', async () => {
  const p = walletDesk({ eth_requestAccounts: { result: [ME], chain: '0xa4b1' }, eth_signTypedData_v4: { result: SIG } });
  const wallet = walletsOf(p.win)[0].provider;
  await wallet.request({ method: 'eth_requestAccounts' });
  const typed = (primaryType, name = 'HyperliquidSignTransaction') => JSON.stringify({ domain: { name, chainId: 42161 }, types: {}, primaryType, message: {} });
  for (const kind of ['ApproveAgent', 'ApproveBuilderFee', 'UsdClassTransfer']) {
    assert.equal(await wallet.request({ method: 'eth_signTypedData_v4', params: [ME, typed(`HyperliquidTransaction:${kind}`)] }), SIG, kind);
  }
  for (const json of [typed('HyperliquidTransaction:Withdraw'), typed('HyperliquidTransaction:SendToEvmWithData'), typed('HyperliquidTransaction:ApproveAgent', 'USD Coin'), 'not json']) {
    await assert.rejects(wallet.request({ method: 'eth_signTypedData_v4', params: [ME, json] }), (e) => e.code === 4200, json);
  }
});

test('connecting asks for any account: a person who connected one can connect another', async () => {
  const p = walletDesk({ eth_requestAccounts: { result: [ME], chain: '0xa4b1' } });
  const wallet = walletsOf(p.win)[0].provider;
  p.local.set('rxn.desktop.wallet.v1', JSON.stringify({ account: '0x00000000000000000000000000000000000000aa', chain: '0xa4b1' }));
  p.win.dispatchEvent({ type: 'storage', key: 'rxn.desktop.wallet.v1' });
  assert.deepEqual(await wallet.request({ method: 'eth_accounts' }), ['0x00000000000000000000000000000000000000aa']);
  assert.deepEqual(await wallet.request({ method: 'eth_requestAccounts' }), [ME]);
  assert.equal(p.calls.find((c) => c.cmd === 'rxn_wallet_ask').args.ask.account, null);
});

test('a desk window follows the account another desk window connected', () => {
  const p = walletDesk({});
  const wallet = walletsOf(p.win)[0].provider;
  const heard = [];
  wallet.on('accountsChanged', (a) => heard.push(a));
  p.local.set('rxn.desktop.wallet.v1', JSON.stringify({ account: ME, chain: '0xa4b1' }));
  p.win.dispatchEvent({ type: 'storage', key: 'rxn.desktop.wallet.v1' });
  assert.deepEqual(heard, [[ME]]);
  return wallet.request({ method: 'eth_accounts' }).then((a) => assert.deepEqual(a, [ME]));
});

test('an ask nobody answers ends by itself and is let go; a browser that does not open is a wallet’s error', async () => {
  let t = 0;
  const p = installed(DESK, {
    now: () => (t += 60_000),
    answer: (cmd) => (cmd === 'rxn_wallet_ask' ? '0123456789abcdef0123456789abcdef' : null),
  });
  await assert.rejects(walletsOf(p.win)[0].provider.request({ method: 'eth_requestAccounts' }), (e) => e.code === -32603);
  assert.ok(p.calls.some((c) => c.cmd === 'rxn_wallet_cancel'));
  const broken = installed(DESK, {
    answer: (cmd) => {
      if (cmd === 'rxn_wallet_ask') throw new Error('the browser did not open');
      return null;
    },
  });
  await assert.rejects(walletsOf(broken.win)[0].provider.request({ method: 'eth_requestAccounts' }), (e) => e.code === -32603 && e.message === 'the browser did not open');
});

test('declined in the browser, replaced by a newer ask, or never answered — the page hears a wallet’s refusal', async () => {
  const declined = walletDesk({ eth_requestAccounts: { error: { code: 4001, message: 'You declined in your wallet.' } } });
  await assert.rejects(walletsOf(declined.win)[0].provider.request({ method: 'eth_requestAccounts' }), (e) => e.code === 4001);
  const replaced = walletDesk({ eth_requestAccounts: new Error('replaced') });
  await assert.rejects(walletsOf(replaced.win)[0].provider.request({ method: 'eth_requestAccounts' }), (e) => e.code === 4001);
  const silent = walletDesk({ eth_requestAccounts: new Error('expired') });
  await assert.rejects(walletsOf(silent.win)[0].provider.request({ method: 'eth_requestAccounts' }), (e) => e.code === -32603);
});

test('no transaction ever leaves the app’s wallet, and nothing else is asked', async () => {
  const p = walletDesk({});
  const wallet = walletsOf(p.win)[0].provider;
  await assert.rejects(wallet.request({ method: 'eth_sendTransaction', params: [{ to: ME }] }), (e) => e.code === 4200 && /browser/.test(e.message));
  await assert.rejects(wallet.request({ method: 'eth_sign', params: [ME, '0x00'] }), (e) => e.code === 4200);
  assert.ok(!p.calls.some((c) => c.cmd === 'rxn_wallet_ask'));
  assert.deepEqual([...bridge(null, null).ASKED], ['eth_requestAccounts', 'eth_signTypedData_v4', 'personal_sign']);
});
