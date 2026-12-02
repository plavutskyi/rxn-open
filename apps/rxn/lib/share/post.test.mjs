import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPostId, parsePostFacts, postIdOf } from './post.ts';
import { isId } from './link.ts';
import { memoryLinkStore, parseRecord } from './links.ts';
import { imageRoute, pageRoute, postPage } from './serve.ts';

const facts = { v: 1, kind: 'post', title: 'Funding · $BTC', coin: 'BTC', target: 'https://rxn.gg/trade?market=BTC&ref=x-funding-record-20261103', day: '2026-11-03', width: 3200, height: 1800 };
const record = { v: 1, post: facts, type: 'image/png', keyHash: '0'.repeat(64), day: '2026-11-03' };

test('a post’s page id follows its draft: a link id of the same shape, the same draft always the same page', () => {
  const id = postIdOf('cc3a36abd5e8111a');
  assert.ok(isId(id));
  assert.equal(postIdOf('cc3a36abd5e8111a'), id);
  assert.notEqual(postIdOf('cc3a36abd5e8111b'), id);
  assert.equal(isPostId('cc3a36abd5e8111a', id), true);
});

test('a post’s facts: only rxn.gg to go to, no markup, a card of a card’s size', () => {
  assert.deepEqual(parsePostFacts(facts), facts);
  assert.equal(parsePostFacts({ ...facts, target: 'https://evil.example/trade' }), null);
  assert.equal(parsePostFacts({ ...facts, title: '<script>x</script>' }), null);
  assert.equal(parsePostFacts({ ...facts, coin: 'BTC"><b' }), null);
  assert.equal(parsePostFacts({ ...facts, width: 10 }), null);
  assert.deepEqual(parsePostFacts({ ...facts, coin: null }).coin, null);
  assert.deepEqual(parseRecord(JSON.stringify(record)), record);
  assert.equal(parseRecord({ ...record, post: { ...facts, kind: 'trade' } }), null);
});

test('the page behind a post’s first comment: X’s large card is the post’s own card; one way on, to its market with its ref', async () => {
  const id = postIdOf('d1');
  const html = postPage(id, record, 'https://rxn.gg');
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, new RegExp(`<meta property="og:image" content="https://rxn\.gg/s/${id}/card\.png">`));
  assert.match(html, /<meta property="og:image:width" content="3200"><meta property="og:image:height" content="1800">/);
  assert.match(html, /<a class="go" href="https:\/\/rxn\.gg\/trade\?market=BTC&amp;ref=x-funding-record-20261103">Trade BTC on RXN<\/a>/);
  assert.doesNotMatch(html, /data-drop=/, 'no delete button: nobody’s browser holds a key to it');
  const store = memoryLinkStore();
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(24)]);
  await store.put(id, record, png);
  const deps = { store, site: 'https://rxn.gg', now: Date.now(), onVercel: false };
  const page = await pageRoute(deps, id);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Funding · \$BTC/);
  const image = await imageRoute(deps, id, 'card.png');
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
});
