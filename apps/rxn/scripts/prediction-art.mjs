// The Predictions pictures, drawn once, offline, into small WebP files RXN serves itself (`img-src 'self'`):
//
// - **Coins** — every coin a crypto outcome follows (`underlying:` / `perp:` of Hyperliquid's own perps in the outcome
//   list): its icon from the open CC0 set `cryptocurrency-icons` (spothq, CC0-1.0 — public domain), pinned to one version,
//   kept at 96 × 96 in public/predictions/coins/<coin>.webp and listed in lib/predictions/logos.ts. A coin the set has no
//   icon for gets none: RXN draws its ticker. Stocks get no logo at all — a company's logo is its trademark.
// - **Class pictures** — with `ART=<folder>`: the category illustrations made for RXN (kie.ai, GPT Image 2.5, one PNG per
//   class in `<folder>/<class>/`), cut to 320 × 320 in public/predictions/art/<class>.webp. They show a thing — a ball, a
//   ballot box — never a brand, a crest or a person.
//
// Run from apps/rxn when outcomes on new markets come:
//   CHROME=<path to chrome.exe> node scripts/prediction-art.mjs
//   CHROME=<path to chrome.exe> ART=<folder> node scripts/prediction-art.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright-core');

const INFO = 'https://api.hyperliquid.xyz/info';
const SOURCE = 'https://unpkg.com/cryptocurrency-icons@0.18.1/svg/color/';
const logos = fileURLToPath(new URL('../public/predictions/coins/', import.meta.url));
const art = fileURLToPath(new URL('../public/predictions/art/', import.meta.url));
const list = fileURLToPath(new URL('../lib/predictions/logos.ts', import.meta.url));
const MAX_SOURCE = 2 * 1024 * 1024;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The file a coin's icon is kept in: small letters (`btc`) — as lib/predictions/art.ts asks. */
const fileOf = (coin) => coin.toLowerCase();

const res = await fetch(INFO, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'outcomeMeta' }) });
if (!res.ok) throw new Error(`outcomeMeta: ${res.status}`);
const meta = await res.json();
const coins = new Set();
for (const o of [...(meta.outcomes ?? []), ...(meta.questions ?? [])]) {
  for (const key of ['underlying', 'perp']) {
    const m = new RegExp(`(?:^|\\|)${key}:([^|]+)`).exec(o.description ?? '');
    /* Hyperliquid's own perps only: a HIP-3 market (`xyz:NVDA`) is a stock or a commodity, never a coin. */
    if (m && /^[A-Za-z0-9]+$/.test(m[1].trim())) coins.add(m[1].trim());
  }
}

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: 320, height: 320 } });
// The page reaches nothing: a picture comes in as data, and whatever it would load stays out.
await page.route('**/*', (r) => (r.request().url().startsWith('data:') ? r.continue() : r.abort()));
await page.setContent('<!doctype html><body style="margin:0"></body>');

/** A picture drawn into a square of `size` and kept as WebP; null when it is blank or does not decode. */
const draw = (src, size, cover) =>
  page.evaluate(
    async ({ src, size, cover }) => {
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
      const scale = cover ? Math.max(size / w, size / h) : Math.min(size / w, size / h);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, (size - w * scale) / 2, (size - h * scale) / 2, w * scale, h * scale);
      const px = g.getImageData(0, 0, size, size).data;
      let seen = false;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 8) seen = true;
      if (!seen) return null;
      return canvas.toDataURL('image/webp', 0.86).split(',')[1];
    },
    { src, size, cover },
  );

rmSync(logos, { recursive: true, force: true });
mkdirSync(logos, { recursive: true });
const kept = [];
for (const coin of [...coins].sort()) {
  const r = await fetch(SOURCE + coin.toLowerCase() + '.svg');
  const type = r.headers.get('content-type') ?? '';
  const body = r.ok && type.includes('image/svg') ? Buffer.from(await r.arrayBuffer()) : null;
  await wait(60);
  if (!body || body.length > MAX_SOURCE) continue;
  const webp = await draw(`data:image/svg+xml;base64,${body.toString('base64')}`, 96, false);
  if (!webp) continue;
  writeFileSync(join(logos, `${fileOf(coin)}.webp`), Buffer.from(webp, 'base64'));
  kept.push(coin);
}

if (process.env.ART) {
  rmSync(art, { recursive: true, force: true });
  mkdirSync(art, { recursive: true });
  for (const cls of readdirSync(process.env.ART, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
    const png = readdirSync(join(process.env.ART, cls)).find((f) => /\.(png|jpe?g|webp)$/i.test(f));
    if (!png) continue;
    const bytes = readFileSync(join(process.env.ART, cls, png));
    const webp = await draw(`data:image/png;base64,${bytes.toString('base64')}`, 320, true);
    if (webp) writeFileSync(join(art, `${cls}.webp`), Buffer.from(webp, 'base64'));
  }
}
await browser.close();

writeFileSync(
  list,
  `/**
 * The coins outcomes follow that have an icon in public/predictions/coins/ — the CC0 set cryptocurrency-icons,
 * written by scripts/prediction-art.mjs on ${new Date().toISOString().slice(0, 10)}. Do not edit by hand.
 *
 * Pure. Relative imports only.
 */
export const COINS: ReadonlySet<string> = new Set([
${kept.map((c) => `  '${c}',`).join('\n')}
]);
`,
);
console.log(`${kept.length} icons of ${coins.size} coins`);
