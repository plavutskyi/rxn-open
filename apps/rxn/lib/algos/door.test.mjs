/**
 * RXN's own TWAP and trailing stop are reached through one door (`components/algos/door.tsx`): every export of it is a
 * condition on both switches — the build trades, and `RXN_OWN_ALGOS` — written out in place, so a build without them
 * carries none of their code and the ticket's TWAP and trailing stop are the exchange's own. And «Stop all» — the bots'
 * board's and the autopilot's — reaches the runs.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const BOTH = "process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_OWN_ALGOS === 'on'";

test('the door: every export behind both switches, written out in place; no code of the runs but by a dynamic import', () => {
  const door = read('components/algos/door.tsx');
  const exports = [...door.matchAll(/^export const (\w+)[^=]*=([\s\S]*?);$/gm)];
  assert.deepEqual(exports.map((m) => m[1]).sort(), ['LiveRunsDoor', 'TrailHonestDoor', 'TrailSendDoor', 'TrailWhereDoor', 'TwapWhereDoor', 'startOwnTwap'].sort());
  for (const [, name, body] of exports) {
    const flat = body.replace(/\s+/g, ' ');
    assert.ok(flat.includes(BOTH), `${name} is behind both switches, written out`);
    assert.match(flat, /: null$/, `${name} is null without them`);
    assert.match(flat, /import\('(\.\/TwapWhere|\.\/LiveAlgos|@\/lib\/algos\/start)'\)/, `${name} reaches the runs by a dynamic import only`);
  }
  /* Nothing of the runs is imported statically: types and next/dynamic only. */
  const statics = [...door.matchAll(/^import (?!type )[^;]*from '([^']+)';$/gm)].map((m) => m[1]);
  assert.deepEqual(statics, ['next/dynamic']);
});

test('the ticket reaches the runs only through the door — and the choice, which carries none of their code', () => {
  const ticket = read('components/trading/ticket2/Ticket2.tsx');
  const reached = [...ticket.matchAll(/from '([^']*(?:algos)[^']*)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(reached)].sort(), ['../../algos/door', '@/lib/algos/choice']);
  const choice = read('lib/algos/choice.ts');
  assert.deepEqual([...choice.matchAll(/^import [^;]*from '([^']+)';$/gm)].map((m) => m[1]), ['zustand', '../../engine/slices.ts'], 'the choice imports nothing of the executor');
});

test('«Stop all» reaches RXN’s own runs: the bots’ board, its light store, the cards that hand the way, the autopilot’s own', () => {
  const board = read('components/bots/Board.tsx');
  const live = board.slice(board.indexOf('function LiveBoard'));
  const stopAll = live.slice(live.indexOf('const stopAll = async'), live.indexOf('const taken'));
  assert.match(stopAll, /handles\.own\?\.stopAll\(\);/, 'the board’s «Stop all» stops them, whatever else it holds');
  assert.match(read('lib/bots/live-state.ts'), /export async function stopEverything[\s\S]*?handles\.own\?\.stopAll\(\);/);
  const cards = read('components/algos/OwnCards.tsx');
  assert.match(cards, /handles\.own = mine;/, 'the cards hand the way to stop them');
  assert.match(cards, /askOwnAlgosStop\(owner\)/, 'every tab of this browser that drives them is told');
  assert.match(cards, /useOwnAlgos\.getState\(\)\.stopAll\('live', 'HAND'\)/);
  const pilot = read('lib/pilot/store.ts');
  const sweep = pilot.slice(pilot.indexOf('async stopAll(close'));
  assert.match(sweep.slice(0, 2_000), /askOwnAlgosStop\(owner\);/, 'the autopilot’s «Stop all» tells them too');
});
