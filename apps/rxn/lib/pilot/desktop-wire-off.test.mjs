// The bots with the terminal closed behind their own flag (`RXN_BOTS_AWAY`, off unless a build names it). On a
// build with the autopilot (`RXN_PILOT`) but without it, the page is as it was before: the wire to the desktop app is not
// in its bundle (`desk-state.ts` asks for it only under the build's own word), so it tells the app nothing — closing the
// window closes the app — and hears no tray; its «Stop all» is the autopilot's own; the copies run from rxn.gg/autopilot
// only, and no line says where a bot runs. Even loaded, the wire does nothing without the flag.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { mock } from 'node:test';

mock.timers.enable({ apis: ['setInterval'] });
process.env.NEXT_PUBLIC_RXN_PILOT = 'on';
delete process.env.NEXT_PUBLIC_RXN_BOTS_AWAY;

const storage = new Map();
const localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) };
const told = [];
const stopListeners = [];
const pilot = { first: true, lease: async () => ({ held: true, token: 1 }), release: async () => {}, live: async (n) => void told.push(n), onStopAll: (l) => (stopListeners.push(l), () => {}) };
const win = { name: '', localStorage, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: 'https://rxn.gg/trade', pathname: '/trade' }, __RXN_DESKTOP__: { v: 1, role: 'desk', pilot } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.BroadcastChannel = class {
  addEventListener() {}
  postMessage() {}
  close() {}
};
globalThis.fetch = async () => {
  throw new TypeError('no network in this test');
};
globalThis.WebSocket = class {
  constructor() {
    this.readyState = 3;
  }
  send() {}
  close() {}
};

const { BOTS_AWAY, PILOT } = await import('../network.ts');
const wire = await import('./desktop-wire.ts');
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('without RXN_BOTS_AWAY the page tells the app nothing and hears no tray: closing the window closes the app, as before', async () => {
  assert.equal(PILOT, true);
  assert.equal(BOTS_AWAY, false);
  assert.equal(stopListeners.length, 0, 'nothing wired as the module loads');
  const off = wire.wireDesktop();
  assert.equal(stopListeners.length, 0, 'nor when a component asks');
  off();
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.deepEqual(told, [], 'no count ever goes to the app');
});

test('without RXN_BOTS_AWAY every «Stop all» of the page is the autopilot’s own, the copies stay on rxn.gg/autopilot, and no line says where a bot runs', () => {
  const state = read('lib/pilot/desk-state.ts');
  assert.match(state, /export const deskWire: Promise<DeskWire> \| null = process\.env\.NEXT_PUBLIC_RXN_BOTS_AWAY === 'on' && typeof window !== 'undefined' \? import\('\.\/desktop-wire\.ts'\) : null;/, 'the wire asked for only under the build’s own word, written out: a build without it leaves it out');
  assert.doesNotMatch(state, /^import (?!type ).*desktop-wire/m, 'and never imported statically');
  const runner = read('components/pilot/Runner.tsx');
  assert.match(runner, /const stopAll = \(\) => void \(deskWire \? deskWire\.then\(\(wire\) => wire\.stopEverything\(false, 'button'\)\) : usePilot\.getState\(\)\.stopAll\(false\)\);/);
  assert.match(runner, /onClick=\{stopAll\}/);
  assert.match(runner, /void deskWire\?\.then\(\(wire\) => wire\.setTrayWords\(/);
  assert.match(runner, /if \(process\.env\.NEXT_PUBLIC_RXN_BOTS_AWAY === 'on' && process\.env\.NEXT_PUBLIC_RXN_FOLLOW === 'on' && process\.env\.NEXT_PUBLIC_RXN_PILOT === 'on' && deskWire\) \{\n\s+void Promise\.all\(\[import\('@\/lib\/pilot\/follow-store'\), deskWire\]\)/, 'the copies from every page: only with the flag');
  const page = read('components/pilot/Pilot.tsx');
  assert.match(page, /const stopAll = \(close: boolean\) => void \(deskWire \? deskWire\.then\(\(wire\) => wire\.stopEverything\(close, 'button'\)\) : usePilot\.getState\(\)\.stopAll\(close\)\);/);
  assert.equal(page.match(/onClick=\{\(\) => stopAll\((true|false)\)\}/g)?.length, 4, '«Stop all», «…and close», «Try again» and the one under what was left all choose by the flag');
  assert.doesNotMatch(page, /onClick=\{\(\) => void (usePilot\.getState\(\)\.stopAll|stopEverything)\(/, 'no button goes around the choice');
  assert.match(page, /setWhere\(BOTS_AWAY \? whereHere\(driving\) : null\)/, 'the line says where only with the flag: otherwise main’s words');
  assert.match(page, /\{BOTS_AWAY \? \(SHADOW \? tw\('stopAllNoteShadow'\) : tw\('stopAllNote'\)\) : SHADOW \? ts\('stopAllNote'\) : t\('stopAllNote'\)\}/, 'the note as on main without the flag');
  for (const source of [runner, page]) assert.doesNotMatch(source, /from '@\/lib\/(pilot\/desktop-wire|trading\/algo\/store)'/, 'neither page imports the wire or the chases’ store');
  assert.match(read('components/trading/BotWhere.tsx'), /offScreen: BOTS_AWAY && appKeepsBots\(window\)/);
  const wireSource = read('lib/pilot/desktop-wire.ts');
  assert.match(wireSource, /if \(!PILOT \|\| !BOTS_AWAY \|\| !desk\) return \(\) => \{\};/);
  assert.match(wireSource, /if \(!PILOT \|\| !BOTS_AWAY \|\| !desk\) return;/);
  assert.doesNotMatch(wireSource, /algo\/store|grid-store/, 'the wire reaches the grids and the chases by their handles only');
  assert.match(read('lib/trading/algo/store.ts'), /if \(BOTS_AWAY\) \{\n  setChaseHandle\(/, 'the chases hand theirs only in a build with the flag');
});
