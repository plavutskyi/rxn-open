import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const APP_ROOT = resolve(import.meta.dirname, '..');
const read = (rel) => readFileSync(resolve(APP_ROOT, rel), 'utf8');

test('globals.css defines the single unified page-width token set', () => {
  const css = read('app/globals.css');
  assert.match(css, /--page-margin:\s*max\(clamp\(16px,\s*5vw,\s*120px\)/);
  assert.match(css, /--page-ceiling:\s*2400px/);
  assert.match(css, /--page-field:\s*min\(var\(--page-ceiling\),\s*calc\(100%\s*-\s*2\s*\*\s*var\(--page-margin\)\)\)/);
  assert.match(css, /--page-reading:\s*760px/);
  assert.match(css, /--page-action:\s*520px/);
  assert.match(css, /--text-most:\s*80ch/);
});

test('footer chrome and migrated pages use unified --page-field instead of ad-hoc pixel caps', () => {
  const chrome = read('lib/chrome.ts');
  assert.match(chrome, /--rx-field:var\(--page-field,/);
  assert.doesNotMatch(chrome, /--rx-field:min\(1120px/);

  const migrated = [
    'components/account/page.module.css',
    'components/bots/page.module.css',
    'components/grid/new-grid.module.css',
    'components/agents/agents.module.css',
    'components/agents/hub.module.css',
    'components/arena/arena.module.css',
    'components/apps/apps.module.css',
    'components/company/company.module.css',
    'components/legal/legal.module.css',
    'components/points/points.module.css',
    'components/docs/docs.module.css',
    'components/docs/api/api.module.css',
    'components/landing/home.module.css',
    'components/portfolio/journal-page.module.css',
    'components/today/today.module.css',
  ];

  for (const file of migrated) {
    const css = read(file);
    assert.doesNotMatch(
      css,
      /--field:\s*min\(\d+px\b/,
      `${file} must not declare a hardcoded pixel --field cap; use var(--page-field)`,
    );
    assert.match(
      css,
      /var\(--page-(?:field|ceiling)\)/,
      `${file} must reference the shared --page-field / --page-ceiling token`,
    );
  }

  const news = read('lib/news/style.ts');
  assert.match(news, /--page-ceiling:2400px/);
  assert.match(news, /--field:var\(--page-field\)/);
  assert.doesNotMatch(news, /--field:min\(1120px/);
});

test('single-action Bridge form stays capped while paired Move layout uses full field', () => {
  const bridgePage = read('components/bridge/page.module.css');
  const bridgeCss = read('components/trading/bridge.module.css');
  assert.match(bridgePage, /--page-action/);
  assert.doesNotMatch(bridgePage, /width:\s*min\(1040px/);
  assert.doesNotMatch(bridgeCss, /\.move\s*\{[^}]*width:\s*min\(1040px/);
  assert.match(bridgeCss, /\.moveGrid\s*\{[^}]*minmax\(0,\s*560px\)\s+minmax\(0,\s*1fr\)/);
});
