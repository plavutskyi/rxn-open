import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_THEME, isTheme, parseTheme, THEME_IDS, themeOf, THEMES } from './themes.ts';

test('6 curated PRO terminal themes are registered with unique ids and 5-color swatches', () => {
  assert.equal(THEMES.length, 6);
  assert.equal(THEME_IDS.length, 6);
  assert.equal(new Set(THEME_IDS).size, 6);
  assert.equal(DEFAULT_THEME, 'obsidian');
  for (const t of THEMES) {
    assert.ok(isTheme(t.id));
    assert.equal(t.swatches.length, 5);
    assert.equal(themeOf(t.id).name, t.name);
  }
});

test('parseTheme accepts every valid id and falls back to obsidian for invalid input', () => {
  for (const id of THEME_IDS) assert.equal(parseTheme(id), id);
  assert.equal(parseTheme(''), 'obsidian');
  assert.equal(parseTheme(null), 'obsidian');
  assert.equal(parseTheme(undefined), 'obsidian');
  assert.equal(parseTheme('neon-pink'), 'obsidian');
  assert.equal(parseTheme('crimson-blue'), 'obsidian', 'the red-up theme is gone: a device that kept it opens on the default');
});
