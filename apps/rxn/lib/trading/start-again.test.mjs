// The first read of a wallet just connected tries again in two seconds, not ten, before its wait grows to the
// half minute and the minute — the Seeker's steps say «reading your account» while it lands.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// The trading store is built in only where the build trades: the switch is read once, as the modules load.
process.env.NEXT_PUBLIC_RXN_TRADING = 'on';
process.env.NEXT_PUBLIC_RXN_NETWORK = 'testnet';

const { START_AGAIN_MS, startAgainMs } = await import('./store.ts');

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the first read of a wallet: tried again in 2 s, then 5 and 15, then the half minute and the minute it always had', () => {
  assert.deepEqual(START_AGAIN_MS, [2_000, 5_000, 15_000, 30_000, 60_000]);
  assert.equal(startAgainMs(1), 2_000, 'the first try again: a moment, not ten seconds');
  assert.equal(startAgainMs(2), 5_000);
  assert.equal(startAgainMs(3), 15_000);
  assert.equal(startAgainMs(4), 30_000);
  assert.equal(startAgainMs(5), 60_000);
  assert.equal(startAgainMs(40), 60_000, 'never longer than the minute');
  assert.equal(startAgainMs(0), 2_000, 'never shorter than the first');
  const store = read('lib/trading/store.ts');
  // A try due before the next tick keeps its own timer — for this wallet, on a tab in sight, while nothing was read.
  assert.match(store, /startFailures \+= 1;\n\s+const again = startAgainMs\(startFailures\);\n\s+startAgainAt = Date\.now\(\) \+ again;/);
  assert.match(store, /if \(again <= TICK_MS\)\n\s+setTimeout\(\(\) => \{\n\s+const seen = typeof document === 'undefined' \|\| document\.visibilityState === 'visible';\n\s+if \(seen && mine\(owner, at\) && \(!get\(\)\.config \|\| !get\(\)\.profile\)\) void start\(owner, at\);\n\s+\}, again \+ 50\);/);
  assert.match(store, /const TICK_MS = 5_000;/, 'the tick keeps the longer waits');
});

test('the failures of the first read are the page’s to say, and a press reads again at once', () => {
  const store = read('lib/trading/store.ts');
  assert.match(store, /startAgainAt = Date\.now\(\) \+ again;\n\s+set\(\{ startMisses: startFailures \}\);/, 'each failure counted where the steps read it');
  assert.match(store, /orders: dexes\.orders, fills: early, spotFills: first\?\.spot \?\? null, twaps, startMisses: 0 \}\);/, 'read: nought');
  assert.match(store, /set\(\{ owner: next, startMisses: 0, /, 'a new wallet: nought');
  // «Try again»: past the wait, for the wallet followed, only while nothing was read.
  assert.match(store, /readAgain\(\) \{\n\s+const owner = get\(\)\.owner;\n\s+if \(!owner \|\| \(get\(\)\.config && get\(\)\.profile\)\) return Promise\.resolve\(\);\n\s+startAgainAt = 0;\n\s+return start\(owner, generation\);\n\s+\},/);
});
