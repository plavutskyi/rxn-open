// The mark as the browser's icons, drawn from the same paths as components/Mark.tsx by a headless Chromium:
// - `app/favicon.ico` (16 and 32 px) and `app/apple-icon.png` (180 px) — the tab and the iPhone's home screen;
// - `public/icons/` — the installed app's (`app/manifest.ts`): `icon-192.png` and `icon-512.png` the mark alone
//   on nothing, `maskable-192.png` and `maskable-512.png` the mark inside the round safe zone (a circle of 80 % of the
//   side) on the ink to the edges, so a phone may cut any shape out of it, and `badge-96.png` the mark in white on
//   nothing for Android's status bar (only its alpha is read).
// Run from apps/rxn when the mark changes:
//   node scripts/icons.mjs <path to a playwright package>
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pw = process.argv[2];
if (!pw) throw new Error('usage: node scripts/icons.mjs <path to a playwright package>');
const require = createRequire(import.meta.url);
const { chromium } = require(pw);
const app = (name) => fileURLToPath(new URL(`../app/${name}`, import.meta.url));
const icons = (name) => fileURLToPath(new URL(`../public/icons/${name}`, import.meta.url));

const TILE = 'M14 4H60V50L50 60H4V14Z';
const SHORT = 'M17 17L27 27M37 37L47 47';
const LONG = 'M12 52L62 2';

const flat = (size, edge, short, long) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-4 -4 72 72"><path d="${TILE}" fill="#0B0A14" stroke="#C9A2FF" stroke-width="${edge}"/>${short ? `<path d="${SHORT}" stroke="#9945FF" stroke-width="${short}"/>` : ''}<path d="${LONG}" stroke="#FF681C" stroke-width="${long}"/></svg>`;

const full = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-4 -4 72 72">
<defs>
<linearGradient id="e" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945FF"/><stop offset=".6" stop-color="#C9A2FF"/><stop offset="1" stop-color="#FFE7C2"/></linearGradient>
<linearGradient id="l" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FF681C"/><stop offset=".7" stop-color="#FFB23F"/><stop offset="1" stop-color="#FFE7C2"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C9A2FF"/><stop offset="1" stop-color="#9945FF"/></linearGradient>
</defs>
<path d="${TILE}" fill="#0B0A14" stroke="url(#e)" stroke-width="2"/><path d="${SHORT}" stroke="url(#s)" stroke-width="6.5" stroke-linecap="square"/><path d="${LONG}" stroke="url(#l)" stroke-width="7.5" stroke-linecap="square"/></svg>`;

/** The mark as a silhouette in one colour: the tile's edge and both legs, nothing filled — Android reads only its alpha. */
const badge = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-4 -4 72 72"><path d="${TILE}" fill="none" stroke="#fff" stroke-width="4"/><path d="${SHORT}" stroke="#fff" stroke-width="7"/><path d="${LONG}" stroke="#fff" stroke-width="9"/></svg>`;

/**
 * The maskable icon's ground: the ink to every edge with the violet haze of the brand's cards up and to the right,
 * where the long leg points. The mark is drawn at 60 % of the side about the centre: its farthest point — the long
 * leg's end — then stays at 38 % of the side from the centre, inside the safe circle's 40 %.
 */
const MASKABLE_GROUND = 'radial-gradient(circle at 78% 18%, rgba(153,69,255,.30), transparent 58%), radial-gradient(circle at 12% 96%, rgba(255,104,28,.12), transparent 50%), #0B0A14';

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function png(markup, size, background = 'transparent') {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:${background};display:grid;place-items:center;width:${size}px;height:${size}px">${markup}</body></html>`);
  return page.screenshot({ omitBackground: background === 'transparent', clip: { x: 0, y: 0, width: size, height: size } });
}

const p16 = await png(flat(16, 4, 0, 11), 16);
const p32 = await png(flat(32, 3, 8, 9), 32);
const apple = await png(full(132), 180, '#0B0A14');
const any192 = await png(full(184), 192);
const any512 = await png(full(492), 512);
const mask192 = await png(full(Math.round(192 * 0.6)), 192, MASKABLE_GROUND);
const mask512 = await png(full(Math.round(512 * 0.6)), 512, MASKABLE_GROUND);
const badge96 = await png(badge(88), 96);
await browser.close();

/** An .ico that holds PNG images, one entry per size. */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, at);
    head.writeUInt8(size >= 256 ? 0 : size, at + 1);
    head.writeUInt8(0, at + 2);
    head.writeUInt8(0, at + 3);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((im) => im.data)]);
}

writeFileSync(app('favicon.ico'), ico([{ size: 16, data: p16 }, { size: 32, data: p32 }]));
writeFileSync(app('apple-icon.png'), apple);
mkdirSync(icons(''), { recursive: true });
writeFileSync(icons('icon-192.png'), any192);
writeFileSync(icons('icon-512.png'), any512);
writeFileSync(icons('maskable-192.png'), mask192);
writeFileSync(icons('maskable-512.png'), mask512);
writeFileSync(icons('badge-96.png'), badge96);
console.log('favicon.ico, apple-icon.png and public/icons/ written');
