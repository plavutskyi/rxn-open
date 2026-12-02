// The terminal holds the window still (`body { overflow: hidden }` in app/globals.css): a page that is longer than the
// screen must let the document scroll itself, the way Earn and Rewards do. The score pages lost a part of their content
// on a phone without it (finding 24) — every page of `components/score` carries the line.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const SCROLLS = "<style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>";
const PAGES = ['ScoreSearch', 'ScorePage', 'ReceiptPage', 'FeedPage'];

test('every score page lets the document scroll, as Earn does', () => {
  const earn = readFileSync(new URL('../components/earn/EarnPage.tsx', import.meta.url), 'utf8');
  assert.ok(earn.includes(SCROLLS), 'Earn keeps the line this test compares with');
  for (const name of PAGES) {
    const source = readFileSync(new URL(`../components/score/${name}.tsx`, import.meta.url), 'utf8');
    assert.ok(source.includes('<div className={a.page}>'), `${name} draws a site page`);
    assert.ok(source.includes(SCROLLS), `${name} lets the document scroll`);
  }
});
