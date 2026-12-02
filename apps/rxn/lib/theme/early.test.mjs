import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themeScript } from './early.ts';
import { DEFAULT_THEME, THEME_ATTR, THEME_IDS, THEME_KEY } from './ids.ts';

/** Runs the page's theme line against a stored value; what `<html>` carries after it. */
function run(stored, { throws = false } = {}) {
  const marks = new Map();
  const documentElement = { setAttribute: (name, value) => marks.set(name, value) };
  const localStorage = {
    getItem: (key) => {
      if (throws) throw new Error('storage blocked');
      return key === THEME_KEY ? stored : null;
    },
  };
  new Function('document', 'localStorage', themeScript())({ documentElement }, localStorage);
  return marks.get(THEME_ATTR) ?? null;
}

test('a kept theme is on <html> before the first frame', () => {
  for (const id of THEME_IDS.filter((t) => t !== DEFAULT_THEME)) assert.equal(run(id), id);
});

test('the default, nothing kept, a name it does not know or storage it may not read leave <html> unmarked', () => {
  assert.equal(run(DEFAULT_THEME), null);
  assert.equal(run(null), null);
  assert.equal(run('crimson-blue'), null);
  assert.equal(run('"><script>'), null);
  assert.equal(run('teal', { throws: true }), null);
});

test('the line is a plain script: no module, no import', () => {
  const text = themeScript();
  assert.doesNotMatch(text, /\bimport\b|\bexport\b/);
  assert.ok(text.startsWith('(function(){') && text.endsWith('})();'));
});
