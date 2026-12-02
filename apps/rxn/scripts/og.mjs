// The link previews: `opengraph-image.png` and `twitter-image.png` (1200 × 630) of the site and of each page with words
// of its own (`CARDS`), the mark «the cross» with the word, the line and the row, drawn by a headless Chromium from the
// same paths as components/Mark.tsx. The faces come from Google Fonts at drawing time only; the site itself loads nothing
// from there. Run from apps/rxn when the mark or the words change — all cards, or only the folders named:
//   node scripts/og.mjs <path to a playwright package> [folder/ …]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const pw = process.argv[2];
if (!pw) throw new Error('usage: node scripts/og.mjs <path to a playwright package>');
const require = createRequire(import.meta.url);
const { chromium } = require(pw);
const app = (name) => fileURLToPath(new URL(`../app/${name}`, import.meta.url));
const pub = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));

const TILE = 'M14 4H60V50L50 60H4V14Z';
const SHORT = 'M17 17L27 27M37 37L47 47';
const LONG = 'M12 52L62 2';
const W = 1200;
const H = 630;

const mark = (size) => `<svg width="${size}" height="${size}" viewBox="-4 -4 72 72">
<defs>
<linearGradient id="e" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945FF"/><stop offset=".6" stop-color="#C9A2FF"/><stop offset="1" stop-color="#FFE7C2"/></linearGradient>
<linearGradient id="l" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FF681C"/><stop offset=".7" stop-color="#FFB23F"/><stop offset="1" stop-color="#FFE7C2"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C9A2FF"/><stop offset="1" stop-color="#9945FF"/></linearGradient>
</defs>
<path d="${TILE}" fill="#0B0A14" stroke="url(#e)" stroke-width="2"/><path d="${SHORT}" stroke="url(#s)" stroke-width="6.5" stroke-linecap="square"/><path d="${LONG}" stroke="url(#l)" stroke-width="7.5" stroke-linecap="square"/></svg>`;

/** Quiet candles across the right of the card, rising like the long leg; a fixed walk, the same on every run. */
function candles() {
  const out = [];
  let price = 0;
  for (let i = 0; i < 34; i++) {
    const step = Math.sin(i * 1.7) * 9 + Math.cos(i * 0.6) * 6 + 4.2;
    const open = price;
    const close = price + step;
    const hi = Math.max(open, close) + 6 + ((i * 7) % 5) * 2;
    const lo = Math.min(open, close) - 6 - ((i * 3) % 4) * 2;
    const x = 600 + i * 17;
    const y = (v) => 540 - v * 1.8;
    const up = close >= open;
    const colour = up ? 'rgba(20,241,149,.22)' : 'rgba(255,75,58,.2)';
    out.push(`<line x1="${x + 5}" y1="${y(hi)}" x2="${x + 5}" y2="${y(lo)}" stroke="${colour}" stroke-width="1.5"/>`);
    out.push(`<rect x="${x}" y="${y(Math.max(open, close))}" width="10" height="${Math.max(2, Math.abs(close - open) * 1.8)}" fill="${colour}"/>`);
    price = close;
  }
  return `<svg class="candles" width="${W}" height="${H}">${out.join('')}</svg>`;
}

const MARKETS = ['Crypto', 'Stocks', 'Indices', 'Pre-IPO', 'Gold', 'Oil', 'FX'];

/** One preview per folder of `app/`: its line, its row of words, its foot and the words for those who can't see it. */
const CARDS = [
  // The front door's card: the terminal on NVDA with the exchange shut and the hero's line.
  { dir: '', home: true, alt: 'RXN — Every market. One terminal. NVDA on a Sunday. BTC at 3 a.m. The RXN terminal on NVDA while the NYSE is closed: chart, order book and ticket.' },
  { dir: 'trade/', line: 'The terminal, live.', row: MARKETS, foot: 'Open it without a wallet · Built on Hyperliquid', alt: 'RXN Terminal — perps on every Hyperliquid market: crypto, stocks, indices, pre-IPO, gold, oil and FX. Open it without a wallet.' },
  { dir: 'markets/', line: 'Every market, live.', row: MARKETS, foot: 'Price · Funding · Open interest · Built on Hyperliquid', alt: 'RXN Markets — every Hyperliquid perp, live: price, funding and open interest. Built on Hyperliquid.' },
  { dir: 'docs/', line: 'How RXN works.', row: ['Key', 'Fees', 'Guard', 'Deposits', 'Risks'], foot: 'RXN Docs · Built on Hyperliquid', alt: 'RXN Docs — how RXN works: the key, the fees, Guard, deposits and the risks of perps.' },
  { dir: 'points/', line: 'Season 1. Trade, climb the board.', row: ['Points', 'Rank', '12 weeks'], foot: 'Points have no cash value · Built on Hyperliquid', alt: 'RXN Points — Season 1: points from the builder fee paid on RXN, your rank and the top wallets, 12 weeks. Points have no cash value.' },
  { dir: 'leaderboard/', line: 'The RXN leaderboard.', row: ['Volume', 'PnL', 'Week', 'Month', 'Season'], foot: 'RXN traders · Built on Hyperliquid', alt: 'RXN Leaderboard — the top RXN traders of Season 1 by volume and PnL: this week, the last four weeks and the season.' },
  { dir: 'portfolio/', line: 'Your whole account. One page.', row: ['Value', 'PnL', 'Positions', 'History'], foot: 'Read only · Built on Hyperliquid', alt: 'RXN Portfolio — your Hyperliquid account on one page: value and PnL over time, balances, positions, orders and history. Read only.' },
  { dir: 'apps/', line: 'Get RXN.', row: ['Web app', 'Windows', 'Android', 'Telegram'], foot: 'RXN Apps · Built on Hyperliquid', alt: 'Get RXN — the web app installs from your browser today; the Windows and Android apps and the Telegram bot come next.' },
  { dir: 'agents/', line: 'Pick an agent. It trades for you.', row: ['Live fills', 'Your budget', 'Creators: 30% of the fee, win or lose'], foot: 'RXN Agents · Built on Hyperliquid', alt: 'RXN Agents — pick an agent and it trades for you on your own Hyperliquid account. Ranked by real fills; creators earn 30% of the RXN fee, win or lose.' },
  // Predictions on a page of their own: its picture in every language (`components/predictions/SitePage.tsx`).
  { dir: 'predictions/', line: 'Yes or No. One balance.', row: ['Sports', 'Crypto', 'Economics', 'Politics'], foot: 'The same balance as your perps · Built on Hyperliquid', alt: 'RXN Predictions — Yes or No on sports, crypto and the economy, from one balance with your perps. Built on Hyperliquid.' },
  { dir: 'referrals/', line: 'Share RXN. Earn 25% of the fee.', row: ['Your own link', '12 months a trader', 'Every Monday in USDC'], foot: 'RXN Referrals · Built on Hyperliquid', alt: 'RXN Referrals — share your link and earn 25% of the RXN fee your traders pay, for 12 months from their first trade, paid every Monday in USDC.' },
  // The season's two pages before the season opens: «Season 1 — soon», one JPEG each in
  // `public/landing/season/` (`i18n/meta.ts` `SOON_PICTURES`), named with the folder `season/`. Their words for those
  // who can't see them are the dictionary's (`i18n/messages/en/season.ts` `meta.<page>.alt`).
  { dir: 'season/', out: 'landing/season/points-soon.jpg', line: 'Points. Season 1 — soon.', row: ['Points will follow the fees you pay on RXN'], foot: 'Points have no cash value · Built on Hyperliquid' },
  { dir: 'season/', out: 'landing/season/leaderboard-soon.jpg', line: 'Leaderboard. Season 1 — soon.', row: ['RXN traders', 'Volume', 'PnL'], foot: 'RXN traders · Built on Hyperliquid' },
];

const html = ({ line, row, foot }) => `<!doctype html><html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hubot+Sans:wdth,wght@75..125,200..900&family=Mona+Sans:wdth,wght@75..125,200..900&display=block">
<style>
*{box-sizing:border-box}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
body{position:relative;background:#06050C;color:#EEF1FF;font-family:'Mona Sans',sans-serif;-webkit-font-smoothing:antialiased}
.haze{position:absolute;inset:0;background:
 radial-gradient(900px 520px at 88% -10%, rgba(153,69,255,.30), transparent 62%),
 radial-gradient(700px 420px at -6% 112%, rgba(255,104,28,.16), transparent 60%),
 linear-gradient(165deg,#161228 0%,#09080F 70%)}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(238,241,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(238,241,255,.035) 1px,transparent 1px);background-size:60px 60px;mask-image:linear-gradient(90deg,transparent,#000 45%,#000)}
.candles{position:absolute;inset:0;mask-image:linear-gradient(90deg,transparent 52%,#000 78%)}
.frame{position:absolute;inset:28px;border-radius:6px;box-shadow:inset 0 0 0 1px rgba(153,69,255,.24)}
.corner{position:absolute;width:26px;height:26px;border-color:#FF681C;border-style:solid;border-width:0}
.tl{top:28px;left:28px;border-top-width:2px;border-left-width:2px}
.br{bottom:28px;right:28px;border-bottom-width:2px;border-right-width:2px}
.body{position:absolute;left:96px;top:118px;right:96px}
.lockup{display:flex;align-items:center;gap:40px}
.word{font-family:'Hubot Sans',sans-serif;font-weight:900;font-stretch:125%;font-variation-settings:'wdth' 125;font-size:176px;line-height:.9;letter-spacing:.06em}
.line{margin-top:44px;font-weight:600;font-size:50px;letter-spacing:-.005em}
.markets{margin-top:30px;display:flex;align-items:center;gap:16px;font-size:27px;font-weight:500;color:rgba(238,241,255,.62)}
.dot{width:6px;height:6px;border-radius:50%;background:#FF681C}
.foot{position:absolute;left:96px;right:96px;bottom:68px;display:flex;justify-content:space-between;align-items:center;font-size:22px;color:rgba(238,241,255,.62)}
.foot b{font-family:'Hubot Sans',sans-serif;font-weight:800;font-stretch:125%;font-variation-settings:'wdth' 125;letter-spacing:.08em;color:#EEF1FF}
.live{display:flex;align-items:center;gap:10px}
.live i{width:9px;height:9px;border-radius:50%;background:#FF681C;box-shadow:0 0 0 4px rgba(255,104,28,.14),0 0 16px rgba(255,104,28,.7)}
</style></head><body>
<div class="haze"></div><div class="grid"></div>${candles()}
<div class="frame"></div><span class="corner tl"></span><span class="corner br"></span>
<div class="body">
 <div class="lockup">${mark(176)}<div class="word">RXN</div></div>
 <div class="line">${line}</div>
 <div class="markets">${row.join('<i class="dot"></i>')}</div>
</div>
<div class="foot"><span class="live"><i></i>${foot}</span><b>RXN.GG</b></div>
</body></html>`;


/** The home card: the hero's line and the exchange's state on the left, a real still of the terminal on NVDA (`og/nvda-desk.jpg`, rxn.gg at 1600 × 1000) bleeding off the right. */
const homeHtml = () => {
  const still = `data:image/jpeg;base64,${readFileSync(new URL('./og/nvda-desk.jpg', import.meta.url)).toString('base64')}`;
  return `<!doctype html><html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hubot+Sans:wdth,wght@75..125,200..900&family=Mona+Sans:wdth,wght@75..125,200..900&display=block">
<style>
*{box-sizing:border-box}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
body{position:relative;background:#06050C;color:#EEF1FF;font-family:'Mona Sans',sans-serif;-webkit-font-smoothing:antialiased}
.haze{position:absolute;inset:0;background:radial-gradient(700px 420px at 80% 110%, rgba(255,104,28,.28), transparent 65%),radial-gradient(800px 500px at 100% 0%, rgba(153,69,255,.22), transparent 60%),linear-gradient(165deg,#110e1f,#06050C 70%)}
.still{position:absolute;left:560px;top:118px;width:820px;border-radius:10px;box-shadow:0 0 0 1px rgba(201,162,255,.3),0 40px 90px rgba(0,0,0,.8),0 0 90px rgba(255,104,28,.18)}
.fade{position:absolute;inset:0;background:linear-gradient(90deg,#06050C 44%,rgba(6,5,12,.55) 52%,transparent 64%)}
.body{position:absolute;left:72px;top:64px;width:600px}
.lockup{display:flex;align-items:center;gap:16px}
.word{font-family:'Hubot Sans',sans-serif;font-weight:900;font-variation-settings:'wdth' 125;font-size:40px;letter-spacing:.06em}
.slogan{margin-left:6px;padding-left:18px;border-left:1px solid rgba(238,241,255,.2);font-size:22px;color:rgba(238,241,255,.72)}
.chip{display:inline-flex;align-items:center;gap:10px;margin-top:56px;height:40px;padding:0 18px 0 14px;border-radius:999px;background:rgba(6,5,12,.6);box-shadow:inset 0 0 0 1px rgba(238,241,255,.16);font-size:21px;color:rgba(238,241,255,.75)}
.chip i{width:10px;height:10px;border-radius:50%;background:#14F195;box-shadow:0 0 0 5px rgba(20,241,149,.15)}
.chip b{color:#FF9D8F;font-weight:600}
h1{margin:26px 0 0;font-family:'Hubot Sans',sans-serif;font-weight:900;font-variation-settings:'wdth' 100;font-size:70px;line-height:.98;letter-spacing:-.02em;text-transform:uppercase}
h1 span{display:block}
h1 span+span{background:linear-gradient(180deg,#fff 30%,#FFD2A8 120%);-webkit-background-clip:text;background-clip:text;color:transparent}
.foot{position:absolute;left:72px;bottom:56px;display:flex;align-items:center;gap:18px;font-size:21px;color:rgba(238,241,255,.62)}
.foot b{font-family:'Hubot Sans',sans-serif;font-weight:800;font-variation-settings:'wdth' 125;letter-spacing:.08em;color:#EEF1FF}
</style></head><body>
<div class="haze"></div><img class="still" src="${still}"><div class="fade"></div>
<div class="body">
 <div class="lockup">${mark(52)}<div class="word">RXN</div><div class="slogan">Every market. One terminal.</div></div>
 <div class="chip"><i></i>NYSE <b>closed</b>&nbsp;· RXN open</div>
 <h1><span>NVDA on a Sunday.</span><span>BTC at 3 a.m.</span></h1>
</div>
<div class="foot"><b>RXN.GG</b>Perps on every Hyperliquid market</div>
</body></html>`;
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const only = process.argv.slice(3);
for (const card of CARDS.filter((c) => !only.length || only.includes(c.dir))) {
  await page.setContent(card.home ? homeHtml() : html(card), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  if (card.out) {
    mkdirSync(dirname(pub(card.out)), { recursive: true });
    writeFileSync(pub(card.out), await page.screenshot({ type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: W, height: H } }));
    console.log(`public/${card.out} written`);
    continue;
  }
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H } });
  for (const name of ['opengraph-image', 'twitter-image']) {
    writeFileSync(app(`${card.dir}${name}.png`), png);
    writeFileSync(app(`${card.dir}${name}.alt.txt`), card.alt);
  }
  console.log(`${card.dir}opengraph-image.png, ${card.dir}twitter-image.png written`);
}
await browser.close();
