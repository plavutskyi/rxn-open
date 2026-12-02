// The algorithm journal's TWAP watcher (`algo-watch.ts`) on the account's TWAPs as the trading store reads them —
// the price bound kept with each, the mark saying whether it is held — from Hyperliquid's recorded history.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { twapChange, twapHeard, twapRun } from '../portfolio/algo-notes.ts';
import { parseTwaps } from './tools/tools.ts';

const NOW = Date.parse('2026-11-07T12:00:00Z');
const OWNER = '0x1111111111111111111111111111111111111111';

test('the watcher\'s chain on the recorded history: the view keeps the price bound, the mark says held — waiting → running → held → running', () => {
  /* The account's TWAPs as the trading store reads them (`parseTwaps`), one answer after another, and the mark at each. */
  const words = JSON.parse(readFileSync(new URL('../../engine/fixtures/hl-rules-2026-11-13/twap-history-bounded.json', import.meta.url), 'utf8'));
  const zec = words.filter((e) => e.twapId === 2660718).sort((a, b) => a.time - b.time);
  const [waitingView] = parseTwaps([zec[0]]).filter((v) => v.twapId === 2660718);
  const [runningView] = parseTwaps(zec).filter((v) => v.twapId === 2660718);
  assert.deepEqual([waitingView.status, waitingView.stopPx, runningView.status, runningView.stopPx], ['waitingForTrigger', 940, 'activated', 940]);
  const run = twapRun({ owner: OWNER, coin: 'ZEC', side: 'long', twapId: 2660718, coins: 50, usd: null, minutes: 1440, at: NOW, mid: 935, estimate: null, now: NOW });
  const waiting = twapChange(run, twapHeard(waitingView, 925), NOW + 1_000);
  assert.equal(waiting.state, 'paused');
  const running = twapChange(waiting, twapHeard(runningView, 935), NOW + 11_000);
  assert.equal(running.state, 'running');
  /* The mark climbs past the buy's max price of 940: the same word, «activated» — held now, and the run reads paused. */
  assert.deepEqual(twapHeard(runningView, 941), { status: 'activated', executed: 0, held: true });
  const held = twapChange(running, twapHeard(runningView, 941), NOW + 60_000);
  assert.deepEqual([held.state, held.endedAt], ['paused', null]);
  assert.equal(twapChange(held, twapHeard(runningView, 939), NOW + 70_000).state, 'running', 'back under the bound, it sends again');
  /* No mark read, or no bound: not held as far as anyone can say. */
  assert.equal(twapHeard(runningView, null).held, false);
  const { stopPx: _none, ...noBound } = runningView;
  assert.equal(twapHeard(noBound, 10_000).held, false);
  /* The build without Hyperliquid's rules (`RXN_VENUE_RULES` off): never held — the run stays running past the bound. */
  assert.equal(twapHeard(runningView, 941, false).held, false);
  assert.equal(twapChange(running, twapHeard(runningView, 941, false), NOW + 60_000), null, 'nothing changes: the journal as it was');
  /* A sell held below its min price. */
  assert.equal(twapHeard({ side: 'short', status: 'activated', executed: 0, stopPx: 100 }, 99).held, true);
});
