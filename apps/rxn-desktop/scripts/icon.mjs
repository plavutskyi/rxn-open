// The app's icon: RXN's mark («Хрест», the same paths as apps/rxn/components/Mark.tsx and apps/rxn/scripts/icons.mjs)
// on the ink tile with the violet haze, drawn by a headless Chromium at 1024 px; Tauri's CLI cuts every platform's
// sizes from it. Run from apps/rxn-desktop when the mark changes:
//   node scripts/icon.mjs <path to a playwright package> && npx tauri icon scripts/icon-1024.png -o src-tauri/icons
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pw = process.argv[2];
if (!pw) throw new Error('usage: node scripts/icon.mjs <path to a playwright package>');
const { chromium } = createRequire(import.meta.url)(pw);

const TILE = 'M14 4H60V50L50 60H4V14Z';
const SHORT = 'M17 17L27 27M37 37L47 47';
const LONG = 'M12 52L62 2';
const mark = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-4 -4 72 72">
<defs>
<linearGradient id="e" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945FF"/><stop offset=".6" stop-color="#C9A2FF"/><stop offset="1" stop-color="#FFE7C2"/></linearGradient>
<linearGradient id="l" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FF681C"/><stop offset=".7" stop-color="#FFB23F"/><stop offset="1" stop-color="#FFE7C2"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C9A2FF"/><stop offset="1" stop-color="#9945FF"/></linearGradient>
</defs>
<path d="${TILE}" fill="#0B0A14" stroke="url(#e)" stroke-width="2"/><path d="${SHORT}" stroke="url(#s)" stroke-width="6.5" stroke-linecap="square"/><path d="${LONG}" stroke="url(#l)" stroke-width="7.5" stroke-linecap="square"/></svg>`;

// A desktop icon's tile: 824 of 1024 px with the corners of the system's own icons, the ink with the brand's haze.
const SIZE = 1024;
const TILE_PX = 824;
const GROUND = 'radial-gradient(circle at 78% 18%, rgba(153,69,255,.34), transparent 58%), radial-gradient(circle at 12% 96%, rgba(255,104,28,.14), transparent 50%), #0B0A14';

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: SIZE, height: SIZE } });
await page.setContent(`<html><body style="margin:0;width:${SIZE}px;height:${SIZE}px;display:grid;place-items:center;background:transparent">
<div style="width:${TILE_PX}px;height:${TILE_PX}px;border-radius:${Math.round(TILE_PX * 0.225)}px;background:${GROUND};display:grid;place-items:center;box-shadow:inset 0 0 0 2px rgba(201,162,255,.22)">${mark(Math.round(TILE_PX * 0.66))}</div></body></html>`);
const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: SIZE, height: SIZE } });
writeFileSync(fileURLToPath(new URL('./icon-1024.png', import.meta.url)), png);
await browser.close();
