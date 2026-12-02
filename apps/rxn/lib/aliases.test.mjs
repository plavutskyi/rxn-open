import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ALIASES, SHORT } from './aliases.ts';
import { placeOf } from './bar/nav.ts';
import { isLocalizedPath, PREFIXED_LOCALES } from '../i18n/config.ts';

/**
 * /predictions, /bots and /blog used to answer 404 — each moved to the place it stands for. /predictions is a page of its own now, and /predict, typed for it, moves there.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const by = new Map(ALIASES.map((alias) => [alias.source, alias.destination]));

test('the three short addresses move to the real ones, in English and in each language', () => {
  assert.equal(by.get('/predict'), '/predictions');
  assert.ok(!by.has('/predictions'), 'Predictions is a page of its own: no move away from it');
  assert.equal(by.get('/bots'), '/trade?tab=bots');
  assert.equal(by.get('/blog'), '/news');
  assert.equal(by.get('/blog/:path+'), '/news/:path+', 'an article under the short name is the same article');
  for (const locale of PREFIXED_LOCALES) {
    assert.equal(by.get(`/${locale}/predict`), `/${locale}/predictions`, locale);
    assert.equal(by.get(`/${locale}/bots`), `/${locale}/trade?tab=bots`, locale);
    assert.equal(by.get(`/${locale}/blog`), `/${locale}/news`, locale);
    assert.equal(by.get(`/${locale}/blog/:path+`), `/${locale}/news/:path+`, locale);
  }
  assert.equal(ALIASES.length, (SHORT.length + 1) * (PREFIXED_LOCALES.length + 1));
  assert.equal(new Set(ALIASES.map((alias) => alias.source)).size, ALIASES.length, 'no address moved twice');
});

test('every move is temporary, lands on a page the site has in that language, and stands under the right place of the bar', () => {
  const places = { '/predict': 'predictions', '/bots': 'bots', '/blog': 'blog' };
  for (const { source, destination, permanent } of ALIASES) {
    assert.equal(permanent, false, `${source}: a section may get its own page at the short address later`);
    assert.ok(!by.has(destination.split('?')[0]), `${source}: one hop, never a chain`);
  }
  for (const [short, place] of SHORT) {
    const [path, search = ''] = place.split('?');
    assert.ok(isLocalizedPath(path), `${place} exists in every language served`);
    assert.equal(placeOf(path, search ? `?${search}` : '', { predictions: true }), places[short], short);
  }
});

test('no short address shadows a page: the site has none at these addresses, and the build config takes the list as it is', () => {
  /* /bots is a page of its own behind its switch (`RXN_BOTS_PAGE`), and the config lets its move go while it is on. */
  for (const [short] of SHORT) {
    if (short === '/bots') continue;
    // A move takes its address alone: a page beneath it (rxn.gg/predictions/screener) is reached as it is.
    for (const dir of ['app', 'app/(site)']) assert.ok(!existsSync(`${ROOT}${dir}${short}/page.tsx`), `${dir}${short} would never be reached`);
  }
  /* The page the short address leads to stands, in every language served. */
  assert.ok(existsSync(`${ROOT}app/(site)/predictions/page.tsx`));
  for (const locale of PREFIXED_LOCALES) assert.ok(existsSync(`${ROOT}app/${locale}/predictions/page.tsx`), locale);
  assert.ok(!existsSync(`${ROOT}app/bots`), 'the bots page stands only in the site group');
  const config = readFileSync(`${ROOT}next.config.ts`, 'utf8');
  assert.match(config, /import \{ ALIASES \} from '\.\/lib\/aliases';/);
  assert.match(config, /import \{ aliasesWithBotsPage \} from '\.\/lib\/bots\/switch';/);
  assert.match(config, /return \[\{ source: '\/partners', destination: '\/referrals', permanent: true \}, \.\.\.aliasesWithBotsPage\(ALIASES, process\.env\)\];/);
});
