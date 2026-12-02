// The markets' logos: the picture Hyperliquid itself shows for each market, taken from the venue's app
// (https://app.hyperliquid.xyz/coins/<coin>.svg) — never drawn by RXN. Every market the venue lists today, its own perps
// and every HIP-3 dex's, and every market its notes name; a coin the venue has no picture for gets none (the list shows
// its name alone). Each picture is drawn once by a headless Chromium, offline, at 64 × 64 and kept as WebP — the
// venue's own picture made small (some of its files carry a photo of several hundred KB), and nothing that could run.
// Writes public/coins/<coin>.webp and lib/market/logos.ts. Run from apps/rxn when markets come or go:
//   CHROME=<path to chrome.exe> node scripts/coin-logos.mjs
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright-core');

const INFO = 'https://api.hyperliquid.xyz/info';
const SOURCE = 'https://app.hyperliquid.xyz/coins/';
const dir = fileURLToPath(new URL('../public/coins/', import.meta.url));
const list = fileURLToPath(new URL('../lib/market/logos.ts', import.meta.url));
const SIZE = 64;
const MAX_SOURCE = 2 * 1024 * 1024;

const info = async (body) => {
  const res = await fetch(INFO, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${body.type}: ${res.status}`);
  return res.json();
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The file a coin's logo is kept in: small letters, the dex joined by `-` (`xyz-nvda`) — the same as lib/market/logos.ts. */
const fileOf = (coin) => coin.toLowerCase().replace(':', '-');

const coins = new Set();
const [meta] = await info({ type: 'metaAndAssetCtxs' });
for (const a of meta.universe) if (!a.isDelisted) coins.add(a.name);
const dexes = (await info({ type: 'perpDexs' })).filter(Boolean).map((d) => d.name);
for (const dex of dexes) {
  const [m] = await info({ type: 'metaAndAssetCtxs', dex });
  for (const a of m.universe) if (!a.isDelisted) coins.add(a.name);
  await wait(250);
}
for (const [coin] of await info({ type: 'perpConciseAnnotations' })) coins.add(coin);

// One coin per file, whatever the file system: two coins that would share one keep none.
const byFile = new Map();
for (const coin of coins) byFile.set(fileOf(coin), [...(byFile.get(fileOf(coin)) ?? []), coin]);
const single = [...byFile.values()].filter((c) => c.length === 1).map(([c]) => c).sort();

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
// The page reaches nothing: the picture comes in as data, and whatever it would load stays out.
await page.route('**/*', (r) => (r.request().url().startsWith('data:') ? r.continue() : r.abort()));
await page.setContent('<!doctype html><body style="margin:0"></body>');

rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const kept = [];
for (const coin of single) {
  const res = await fetch(SOURCE + coin + '.svg');
  const type = res.headers.get('content-type') ?? '';
  const body = res.ok && type.includes('image/svg') ? Buffer.from(await res.arrayBuffer()) : null;
  await wait(60);
  if (!body || body.length > MAX_SOURCE) continue;
  const webp = await page.evaluate(
    async ({ src, size }) => {
      const img = new Image();
      img.src = src;
      try {
        await img.decode();
      } catch {
        return null;
      }
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const g = canvas.getContext('2d');
      const w = img.naturalWidth || size;
      const h = img.naturalHeight || size;
      const scale = Math.min(size / w, size / h);
      g.drawImage(img, (size - w * scale) / 2, (size - h * scale) / 2, w * scale, h * scale);
      // A blank picture is no logo.
      const px = g.getImageData(0, 0, size, size).data;
      let seen = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 16) seen += 1;
      return seen > size ? canvas.toDataURL('image/webp', 0.9) : null;
    },
    { src: `data:image/svg+xml;base64,${body.toString('base64')}`, size: SIZE },
  );
  if (!webp?.startsWith('data:image/webp;base64,')) continue;
  writeFileSync(`${dir}${fileOf(coin)}.webp`, Buffer.from(webp.slice(webp.indexOf(',') + 1), 'base64'));
  kept.push(coin);
}
await browser.close();

writeFileSync(
  list,
  `// Written by scripts/coin-logos.mjs — the markets Hyperliquid shows a logo for, each kept as public/coins/<coin>.webp. Do not edit.\n` +
    `export const LOGOS: ReadonlySet<string> = new Set([\n${kept.map((c) => `  '${c}',`).join('\n')}\n]);\n`,
);
console.log(`${kept.length} logos of ${coins.size} markets`);
