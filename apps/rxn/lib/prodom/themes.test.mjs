import assert from 'node:assert/strict';
import test from 'node:test';
import { DOM_THEMES, customColorsOf, isDomTheme, paletteCssVars, resolvePalette, resolveThemeId } from './themes.ts';

test('all seven original themes resolve cleanly with unmistakable distinct backgrounds and chrome tokens', () => {
  assert.deepEqual([...DOM_THEMES], ['obsidian', 'amber', 'cobalt', 'graphite', 'emerald', 'arctic', 'daylight']);
  assert.equal(isDomTheme('cobalt'), true);
  assert.equal(isDomTheme('amber'), true);
  assert.equal(isDomTheme('neon'), false);
  const bgs = new Set(DOM_THEMES.map((id) => resolvePalette(id).bg));
  assert.equal(bgs.size, DOM_THEMES.length, 'every theme has its own distinct canvas background');
  const heads = new Set(DOM_THEMES.map((id) => resolvePalette(id).chromeHead));
  assert.equal(heads.size, DOM_THEMES.length, 'every theme has its own distinct UI chrome');
  assert.equal(resolvePalette('obsidian').light, false);
  assert.equal(resolvePalette('arctic').light, true);
  assert.equal(resolvePalette('daylight').light, true);
  const vars = paletteCssVars(resolvePalette('amber'));
  assert.equal(vars['--dom-accent'], resolvePalette('amber').accent);
});

test('legacy stored theme identifiers migrate transparently without exposing competitor names', () => {
  assert.equal(resolveThemeId('rxn'), 'obsidian');
  assert.equal(resolveThemeId('vataga'), 'cobalt');
  assert.equal(resolveThemeId('cscalp'), 'graphite');
  assert.equal(resolveThemeId('tiger'), 'amber');
  assert.equal(resolveThemeId('day'), 'daylight');
  assert.equal(resolveThemeId('unknown'), 'obsidian');
  assert.equal(resolvePalette('vataga').id, 'cobalt');
});

test('custom hex overrides sanitize inputs and override only specified palette colors', () => {
  const clean = customColorsOf({ bg: '#101218', ask: '#FF3366', bid: 'not-hex', wall1: '#ffcc00', wall2: '#12345', signalLevel: '#00ccff', extra: '#000000' });
  assert.deepEqual(clean, { bg: '#101218', ask: '#ff3366', wall1: '#ffcc00', signalLevel: '#00ccff' });
  const merged = resolvePalette('graphite', clean);
  assert.equal(merged.bg, '#101218');
  assert.equal(merged.sell, '#ff3366');
  assert.equal(merged.wall1, '#ffcc00');
  assert.equal(merged.signalLevel, '#00ccff');
  assert.equal(merged.buy, resolvePalette('graphite').buy, 'unspecified colors keep theme defaults');
});

test("a background of the person's own is the ladder's too — its asks' and bids' grounds follow it", () => {
  const base = resolvePalette('obsidian');
  const own = resolvePalette('obsidian', customColorsOf({ bg: '#000000', ask: '#ff0000', bid: '#00ff00' }));
  assert.equal(own.bg, '#000000');
  assert.notEqual(own.groundAsk, base.groundAsk, "the asks' ground moves with the background");
  assert.equal(own.groundAsk, '#1f0000', 'the background tinted 12 % by the ask colour');
  assert.equal(own.groundBid, '#001f00');
  /* Without a background of one's own the theme's grounds stand. */
  assert.equal(resolvePalette('obsidian', customColorsOf({ ask: '#ff0000' })).groundAsk, base.groundAsk);
});
