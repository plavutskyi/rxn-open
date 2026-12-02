import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const APP_ROOT = resolve(import.meta.dirname, '..');
const read = (rel) => readFileSync(resolve(APP_ROOT, rel), 'utf8');

test('mobile Trade keeps stats on one scrollable row and accounts for top KindTabs in --stage', () => {
  const css = read('components/phone/phone.module.css');
  const stats = css.slice(css.indexOf('\n.stats {'), css.indexOf('\n}', css.indexOf('\n.stats {')) + 2);
  assert.match(stats, /flex-wrap:\s*nowrap;/);
  assert.match(stats, /overflow-x:\s*auto;/);
  assert.match(css, /--stage:\s*calc\(100dvh - 376px/);
  assert.match(css, /--stage:\s*calc\(100dvh - 426px/);
  assert.match(css, /\.chart \{[^}]*border-radius:\s*10px;/);
  assert.match(css, /\.side \{[^}]*border-radius:\s*10px;/);
});

test('mobile Spot places price inline in PairHead top row and shows every 24h stat without a hidden scroll', () => {
  const tsx = read('components/spot/pro/PairHead.tsx');
  assert.match(tsx, /<div className=\{s\.headPhoneTop\}>\s*\{name\}\s*<div className=\{s\.headPhonePrice\}>/);
  const css = read('components/spot/pro/pro.module.css');
  const stats = css.slice(css.indexOf('\n.headPhoneStats {'), css.indexOf('\n}', css.indexOf('\n.headPhoneStats {')) + 2);
  // On a narrow phone the stats wrap onto a second line rather than hide behind a sideways scroll.
  assert.match(stats, /flex-wrap:\s*wrap;/);
  assert.doesNotMatch(stats, /overflow-x:\s*auto;/);
});

test('mobile Predictions collapses the beginner guide by default on phones and fits all board tabs cleanly', () => {
  const strip = read('components/predictions/BeginnerStrip.tsx');
  assert.match(strip, /window\.innerWidth < 640/);
  assert.match(strip, /localStorage\.setItem\(STORAGE_KEY,\s*'0'\)/);
  const css = read('components/predictions/predictions.module.css');
  const mobile = css.slice(css.indexOf('@media (max-width: 899px)'));
  assert.match(mobile, /\.navBoards \.board \{\s*font-size:\s*16px;/);
  assert.match(mobile, /\.navFilters \{[^}]*mask-image:/);
});

test('mobile Bridge centers the history icon inside the round transfers button', () => {
  const css = read('components/trading/bridge.module.css');
  assert.match(css, /\.transfersChip,\s*\.walletChip \{[^}]*justify-content:\s*center;/);
});

test('mobile Screener and Journal collapse multi-row filters into compact drawers and suppress slashed zeroes', () => {
  const scTsx = read('components/movers/Screener.tsx');
  assert.match(scTsx, /<ScreenerMenu /);
  assert.match(read('components/movers/ScreenerMenu.tsx'), /screener-menu/);
  assert.match(scTsx, /compact=\{!briefOpen\}/);
  const scCss = read('components/movers/screener-v2.module.css');
  assert.match(scCss, /font-variant-numeric:\s*normal;\s*\n\s*font-feature-settings:\s*normal;/);
  const scMobile = scCss.slice(scCss.indexOf('@media (max-width: 720px)'));
  assert.match(scMobile, /\.presetsRow \{[^}]*flex-wrap:\s*nowrap;/);

  const jTsx = read('components/portfolio/JournalBody.tsx');
  assert.match(jTsx, /journal-mobile-opts/);
  const jCss = read('components/portfolio/journal-v2.module.css');
  assert.match(jCss, /font-variant-numeric:\s*normal !important;\s*\n\s*font-feature-settings:\s*normal !important;/);
  const jMobile = jCss.slice(jCss.indexOf('@media (max-width: 839px)'));
  assert.match(jMobile, /\.cmdRight \{[^}]*display:\s*none;/);
});
