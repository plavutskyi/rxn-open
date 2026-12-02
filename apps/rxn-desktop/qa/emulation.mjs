// The desktop bridge on the real RXN, emulated in Chromium: the very `bridge/bridge.js` the shell injects, called as the
// shell calls it, with Tauri's IPC stood in by a recorder — so what the desktop app does inside rxn.gg is seen on the
// real terminal, keys, notifications and blocks, without an installer. Run against a testnet build of RXN (the
// scalper's keys exist only on a build that trades):
//
//   cd apps/rxn && NEXT_PUBLIC_RXN_NETWORK=testnet RXN_BUILDER=0x… npm run build && … npm start   # :3601
//   node apps/rxn-desktop/qa/emulation.mjs <path to a playwright package> http://localhost:3601 <folder for shots>
//
// No wallet, no key, no order: every key press ends at the desk's own refusal or Review, which is what is checked.
//
// 3. The bots with the terminal closed: a build with the autopilot and their own flag (`RXN_PILOT=on`,
//    `RXN_BOTS_AWAY=on`), the shell stood in by a
//    model of `src-tauri/src/pilot.rs` and `tray.rs` — the lease, `rxn_pilot_live`, closing to the tray, «Stop all bots» —
//    shared by two windows of one storage, as the app's windows are; Hyperliquid stood in by recorded answers, so it runs
//    where the venue does not answer. `--bots` runs it alone (the scalper's keys need a live book):
//
//   cd apps/rxn && NEXT_PUBLIC_RXN_NETWORK=testnet RXN_PILOT=on RXN_BOTS_AWAY=on RXN_BUILDER=0x… npm run build && npm start   # :3601
//   node apps/rxn-desktop/qa/emulation.mjs <playwright> http://localhost:3601 <folder for shots> --bots
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const [pw, base, out, only] = process.argv.slice(2);
if (!pw || !base || !out) throw new Error('usage: node qa/emulation.mjs <playwright> <base url> <out dir> [--bots]');
const { chromium } = createRequire(import.meta.url)(pw);
mkdirSync(out, { recursive: true });

const origin = new URL(base).origin;
const bridge = readFileSync(new URL('../bridge/bridge.js', import.meta.url), 'utf8').trim().replace(/;$/, '');
const config = { v: 1, origin, role: 'desk', block: null, vault: false, version: '0.2.0', platform: 'windows' };
// Tauri's IPC as the shell's commands would answer it: recorded on the window for the checks below.
const ipc = `window.__calls = []; window.__TAURI_INTERNALS__ = { invoke: (cmd, args) => { window.__calls.push({ cmd, args }); return Promise.resolve(null); } };`;

// Through the machine's proxy, when it has one, so Hyperliquid's testnet answers and the desk draws live.
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });

async function desk({ withBridge }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (withBridge) {
    await context.addInitScript(ipc);
    await context.addInitScript(`${bridge}(${JSON.stringify(config)}, window);`);
  }
  const page = await context.newPage();
  await page.goto(`${base}/trade?market=BTC`, { waitUntil: 'domcontentloaded' });
  // The Scalp view: the layout menu in the header, then «Scalp».
  await page.getByRole('button', { name: /^Layout:/ }).click();
  await page.getByRole('menuitemradio', { name: /Scalp/ }).click();
  await page.keyboard.press('Escape');
  await page.locator('.ryntra-scalp-keys').first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  return { context, page };
}

const said = (page) => page.locator('.ryntra-scalp-keys__said').first().textContent();

// 1. Without the bridge (a browser): a key pressed on the chart is not the desk's.
if (only !== '--bots') {
  const { context, page } = await desk({ withBridge: false });
  await page.locator('.ryntra-chart__canvas').first().click({ position: { x: 40, y: 40 }, force: true });
  await page.keyboard.press('Shift+B');
  await page.waitForTimeout(300);
  assert.equal((await said(page))?.trim() ?? '', '', 'in a browser the desk hears only its own focus');
  await page.screenshot({ path: `${out}/browser-chart-focus-shift-b.png` });
  console.log('browser: Shift+B on the chart → the desk says nothing');
  await context.close();
}

// 2. With the bridge (the desktop app): the same press reaches the desk, which answers by its own rules.
if (only !== '--bots') {
  const { context, page } = await desk({ withBridge: true });
  assert.equal(await page.evaluate(() => typeof window.__RXN_DESKTOP__), 'object');
  await page.locator('.ryntra-chart__canvas').first().click({ position: { x: 40, y: 40 }, force: true });
  await page.keyboard.press('Shift+B');
  await page.waitForTimeout(300);
  const buy = (await said(page))?.trim() ?? '';
  assert.notEqual(buy, '', 'the desk answered a key pressed on the chart');
  await page.screenshot({ path: `${out}/desktop-chart-focus-shift-b.png` });
  console.log(`desktop: Shift+B on the chart → the desk says «${buy}»`);

  // A field keeps its letters: a capital B typed in a field is typing, never an order.
  await page.waitForTimeout(4200);
  const field = page.locator('input:visible').first();
  if (await field.count()) {
    await field.click();
    await page.keyboard.press('Shift+B');
    await page.waitForTimeout(300);
    assert.equal((await said(page))?.trim() ?? '', '', 'a field keeps its letters');
    console.log('desktop: Shift+B in a field → typing, the desk says nothing');
    await page.keyboard.press('Escape');
  }

  // A menu open: the keys wait.
  await page.getByRole('button', { name: /^Layout:/ }).click();
  await page.keyboard.press('Shift+X');
  await page.waitForTimeout(300);
  assert.equal((await said(page))?.trim() ?? '', '', 'with a menu open, keys wait');
  console.log('desktop: Shift+X with the layout menu open → the keys wait');
  await page.keyboard.press('Escape');

  // Notifications go to the system through the shell.
  await page.evaluate(() => new Notification('Guard fired · BTC', { body: 'Your long closed near 61,240.5, before liquidation.', tag: 'guard:1', requireInteraction: true }));
  const calls = await page.evaluate(() => window.__calls);
  assert.deepEqual(calls.at(-1), { cmd: 'rxn_notify', args: { note: { title: 'Guard fired · BTC', body: 'Your long closed near 61,240.5, before liquidation.', tag: 'guard:1', urgent: true } } });
  assert.equal(await page.evaluate(() => Notification.permission), 'granted');
  console.log('desktop: a notification → rxn_notify');

  // A block out goes to a window of the app: no Picture-in-Picture, a window on /window that the shell makes native.
  assert.equal(await page.evaluate(() => window.documentPictureInPicture), undefined);
  const popup = context.waitForEvent('page', { timeout: 10_000 });
  await page.getByRole('button', { name: 'Open on another monitor' }).first().click();
  const block = await popup;
  await block.waitForLoadState('domcontentloaded');
  const where = new URL(block.url());
  assert.equal(where.pathname, '/window');
  assert.ok(where.searchParams.get('id') && where.searchParams.get('market'));
  await block.setViewportSize({ width: 720, height: 560 });
  await block.waitForTimeout(2500);
  await block.screenshot({ path: `${out}/desktop-block-window.png` });
  await page.screenshot({ path: `${out}/desktop-desk-with-block-out.png` });
  console.log(`desktop: a block out → ${where.pathname}${where.search} (the shell's native window)`);
  await context.close();
}

// 3. The bots with the terminal closed: the terminal closed → the app drives → the terminal opened again → no
//    order twice, and «Stop all bots» from the tray.
await closedTerminal();

await browser.close();
console.log('emulation: all checks passed');

async function closedTerminal() {
  const rxn = new URL('../../rxn/', import.meta.url);
  const need = createRequire(new URL('package.json', rxn));
  const { privateKeyToAccount } = need('viem/accounts');
  const { draftMandate, paramsHash } = await import(new URL('engine/mandate.ts', rxn).href);
  const { newRun } = await import(new URL('lib/pilot/runner.ts', rxn).href);
  const where = (await import(new URL('i18n/messages/en/botsWhere.ts', rxn).href)).default;

  /* A person's account and the RXN key the mandate names: made here, for this run only; nothing is signed with them. */
  const owner = privateKeyToAccount(`0x${'11'.repeat(32)}`).address.toLowerCase();
  const agent = privateKeyToAccount(`0x${'22'.repeat(32)}`);
  const now = Date.now();
  const validUntil = now + 6 * 86_400_000;
  const params = { coin: 'BTC', szDecimals: 5, amountUsd: 20, everyHours: 4, buys: 6, dipSteps: 0, dipShare: 0.02, dipMultiplier: 1, priceCap: 105_000, stopLine: 80_000 };
  const mandate = {
    ...draftMandate({ account: owner, agent: agent.address, network: 'testnet', chainId: 421614, runId: '0x0123456789abcdef', strategy: { id: 'dca', version: 1, paramsHash: paramsHash(params) }, maxLossUsd: 100, stopLine: 80_000, markets: ['BTC'], now, keyValidUntil: validUntil }),
    signature: `0x${'00'.repeat(65)}`,
  };
  const run = newRun({ bot: 'dca', coin: 'BTC', asset: 0, szDecimals: 5, host: 'desktop', params, mandate, leverage: 1, now });

  /* What the app's web storage holds when the person comes back: the wallet the bridge knows, the key, the run. */
  const kept = {
    'rxn.wallet.v1': 'gg.rxn.desktop.browser',
    'rxn.desktop.wallet.v1': JSON.stringify({ account: owner, chain: '0x66eee' }),
    'ryntra.arc.perps.agent.v1': JSON.stringify({ [owner]: { owner, key: `0x${'22'.repeat(32)}`, address: agent.address.toLowerCase(), validUntil } }),
    'rxn.pilot.v1': JSON.stringify({ [owner]: { [run.runId]: run } }),
  };

  /* The shell, as `pilot.rs` and `tray.rs` keep it: one window an account, how many bots each drives, closing to the tray. */
  const shell = {
    leases: new Map(),
    live: new Map(),
    docs: new Map(),
    ended: new Map(),
    words: new Map(),
    token: 0,
    away: false,
    calls: [],
    total() {
      return [...this.live.values()].reduce((a, b) => a + b, 0);
    },
    answer(label, cmd, args) {
      this.calls.push({ label, cmd, args });
      if (cmd === 'rxn_pilot_lease') {
        const holder = this.leases.get(args.account);
        if (holder && holder !== label) return { held: false, token: 0 };
        this.leases.set(args.account, label);
        return { held: true, token: (this.token += 1) };
      }
      if (cmd === 'rxn_pilot_release') {
        if (this.leases.get(args.account) === label) this.leases.delete(args.account);
        return null;
      }
      if (cmd === 'rxn_pilot_live') {
        /* A report names its document: one from a document this window has ended is not taken (`Leases::report`). */
        if (args.doc && this.ended.get(label)?.has(args.doc)) return null;
        this.live.set(label, args.live);
        this.docs.set(label, args.doc);
        if (args.words) this.words.set(label, args.words);
        return null;
      }
      return null;
    },
    /** The person closes the first desk (`on_close` in `pilot.rs`): away while a bot is driven. */
    closeMain() {
      this.away = this.total() > 0;
      return this.away ? 'away' : 'quit';
    },
  };

  /* Hyperliquid's testnet as recorded: the market, an empty account, the RXN key approved; every /exchange call counted. */
  const exchange = [];
  const TWAP_ID = 4242;
  let twapRunning = false;
  const mark = '100000.0';
  const infoOf = (body) => {
    switch (body?.type) {
      case 'meta':
        return { universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }] };
      case 'metaAndAssetCtxs':
        return [{ universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }] }, [{ funding: '0.0000125', openInterest: '20000', prevDayPx: mark, dayNtlVlm: '3000000000', premium: '0', oraclePx: mark, markPx: mark, midPx: mark, impactPxs: [mark, mark], dayBaseVlm: '30000' }]];
      case 'allMids':
        return { BTC: mark };
      case 'clearinghouseState':
        return { marginSummary: { accountValue: '1000.0', totalNtlPos: '0.0', totalRawUsd: '1000.0', totalMarginUsed: '0.0' }, crossMarginSummary: { accountValue: '1000.0', totalNtlPos: '0.0', totalRawUsd: '1000.0', totalMarginUsed: '0.0' }, crossMaintenanceMarginUsed: '0.0', withdrawable: '1000.0', assetPositions: [], time: Date.now() };
      case 'spotClearinghouseState':
        return { balances: [] };
      case 'openOrders':
      case 'frontendOpenOrders':
        return [];
      case 'extraAgents':
        return [{ name: `RXN valid_until ${validUntil}`, address: agent.address.toLowerCase(), validUntil }];
      case 'userFees':
        return { userCrossRate: '0.00045', userAddRate: '0.00015', activeReferralDiscount: '0.0', dailyUserVlm: [] };
      case 'maxBuilderFee':
        return 100;
      case 'userRole':
        return { role: 'user' };
      case 'activeAssetData':
        return { user: owner, coin: 'BTC', leverage: { type: 'isolated', value: 1, rawUsd: '0' }, maxTradeSzs: ['0', '0'], availableToTrade: ['1000', '1000'], markPx: mark };
      case 'userRateLimit':
        return { cumVlm: '0.0', nRequestsUsed: 10, nRequestsCap: 10000 };
      case 'perpDexs':
        return [null];
      case 'twapHistory':
        /* The TWAP the ticket started in this app (`rxn.twaps.v1`), still running on the venue. */
        return twapRunning ? [{ time: Math.floor(now / 1000), state: { coin: 'BTC', side: 'B', sz: '0.002', executedSz: '0.0', executedNtl: '0.0', minutes: 30, reduceOnly: false, randomize: false, timestamp: now, user: owner }, status: { status: 'activated' }, twapId: TWAP_ID }] : [];
      case 'l2Book':
        return { coin: 'BTC', time: Date.now(), levels: [[{ px: '99999.0', sz: '5', n: 3 }], [{ px: '100001.0', sz: '5', n: 3 }]] };
      default:
        return [];
    }
  };

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route(/^https:\/\/api\.hyperliquid-testnet\.xyz\/(info|exchange)$/, async (route) => {
    const url = new URL(route.request().url());
    const body = route.request().postDataJSON?.() ?? null;
    if (url.pathname === '/exchange') {
      exchange.push({ page: route.request().frame()?.page() ?? null, body });
      /* A TWAP Hyperliquid will not cancel: what «Stop all» could not stop is said to the person. */
      if (body?.action?.type === 'twapCancel') return route.fulfill({ json: { status: 'err', response: 'TWAP was never placed, already canceled, or filled.' } });
      return route.fulfill({ json: { status: 'ok', response: { type: 'default' } } });
    }
    return route.fulfill({ json: infoOf(body) });
  });
  await context.routeWebSocket(/^wss:\/\/api\.hyperliquid-testnet\.xyz\/ws/, () => {
    /* Open and quiet: no book, so no bot places an order on its own here — the orders are the runner's test (`lib/pilot/desktop.test.mjs`). */
  });
  const labels = new Map();
  await context.exposeBinding('__rxnShell', ({ page }, cmd, args) => shell.answer(labels.get(page), cmd, args));
  /* The app's storage as the person left it — before the bridge, which reads the account it was given at its start. */
  await context.addInitScript((pairs) => {
    if (localStorage.getItem('rxn.qa.seeded')) return;
    for (const [k, v] of Object.entries(pairs)) localStorage.setItem(k, v);
    localStorage.setItem('rxn.qa.seeded', '1');
  }, kept);
  await context.addInitScript(`window.__TAURI_INTERNALS__ = { invoke: (cmd, args) => window.__rxnShell(cmd, args || {}) };`);

  /* The console of every window: errors kept, each with the address that failed. */
  const errors = [];
  const open = async (label, viewport, path = '/autopilot') => {
    const page = await context.newPage();
    labels.set(page, label);
    page.on('console', (m) => {
      if (process.env.RXN_QA_DEBUG) console.log(`[${label}] ${m.type()}: ${m.text()}`);
      if (m.type() === 'error') errors.push(`${label}: ${m.text()} ${m.location()?.url ?? ''}`);
    });
    page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
    /* The shell's `page_started`: a window that starts loading a page counts from nothing (`PageLoadEvent::Started`). */
    page.on('request', (r) => {
      if (r.isNavigationRequest() && r.frame() === page.mainFrame()) {
        shell.live.delete(label);
        const doc = shell.docs.get(label);
        if (doc) shell.ended.set(label, new Set([...(shell.ended.get(label) ?? []), doc]));
      }
    });
    /* The bridge as the shell calls it in this window (`bridge.rs`): only the first desk keeps its bots with its window closed. */
    await page.addInitScript(`${bridge}(${JSON.stringify({ ...config, first: label === 'main' })}, window);`);
    if (viewport) await page.setViewportSize(viewport);
    await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
    return page;
  };
  const until = async (what, check, ms = 30_000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await check()) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (process.env.RXN_QA_DEBUG) console.log(JSON.stringify(shell.calls.map((c) => [c.label, c.cmd])));
    throw new Error(`emulation: ${what} — not within ${ms} ms`);
  };
  const here = (page) => page.locator('[data-testid="pilot-here"]').first().textContent().then((t) => t?.trim() ?? '');

  // The person's terminal in the app: it takes the account and drives the run it finds kept.
  const main = await open('main');
  await until('the first desk takes the account', () => shell.leases.get(owner) === 'main');
  await until('the first desk says it drives a bot', () => shell.live.get('main') === 1);
  assert.equal(shell.words.get('main')?.stopAll, where.trayStopAll, 'the tray speaks the page’s words');
  await until('the line says where the bot runs', async () => (await here(main)) === where.app);
  await main.screenshot({ path: `${out}/bots-main-1440.png` });
  console.log(`desktop: the terminal drives the run — «${where.app}»`);

  // The terminal closed with a bot driven: the app goes off the screen, the page goes on, the lease stays.
  assert.equal(shell.closeMain(), 'away');
  assert.equal(shell.leases.get(owner), 'main');
  await main.waitForTimeout(4_000);
  assert.equal(shell.live.get('main'), 1, 'off the screen the page still drives');
  console.log('desktop: closing the terminal with a bot running → away, the page drives on');

  // Another window of the app opened meanwhile: it shows the bot and never drives it.
  const again = await open('desk-2', { width: 390, height: 844 });
  /* The windows share their Web Locks, as the app's do: the second one finds the account held and never asks the shell; where they would not, the shell says no. */
  /* Not the first desk: closing it closes it — the bots run in the first one, so it says «in another tab or window». */
  await until('the second window says where the bot runs', async () => (await here(again)) === where.elsewhere);
  await until('the second window shows the run it does not drive', () => again.locator('[data-testid="pilot-runs"], section[aria-labelledby="pilot-runs"]').first().isVisible());
  await again.screenshot({ path: `${out}/bots-again-390.png`, fullPage: false });
  await again.waitForTimeout(6_000);
  assert.equal(shell.leases.get(owner), 'main', 'one executor: the window off the screen');
  assert.ok((shell.live.get('desk-2') ?? 0) === 0, 'the second window drives no bot');
  assert.equal(exchange.filter((e) => e.page === again).length, 0, 'nothing sent from the second window');
  console.log('desktop: a window opened again → it shows the bot, the lease stays, nothing sent from it');

  // The same line in another language of the site, in a third window of the app (Ukrainian, at 1440 and 390).
  const uk = (await import(new URL('i18n/messages/uk/botsWhere.ts', rxn).href)).default;
  const third = await open('desk-3', { width: 1440, height: 900 }, '/uk/autopilot');
  await until('the line in Ukrainian', async () => (await here(third)) === uk.elsewhere);
  await third.screenshot({ path: `${out}/bots-uk-1440.png` });
  await third.setViewportSize({ width: 390, height: 844 });
  await third.waitForTimeout(500);
  assert.ok(await third.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing wider than the phone');
  await third.screenshot({ path: `${out}/bots-uk-390.png` });
  console.log(`desktop: «${uk.elsewhere}» (a third desk window, the bots in the first)`);

  // The first desk leaves the trading screen — Docs, by a link: RXN's pages are documents of their own, so the run's
  // page is gone and Docs drives nothing. The shell counts the window from nothing as it starts loading
  // (`PageLoadEvent::Started`, `Leases::page_started`), so a close now would close the app — nothing would be left
  // running off the screen. Back on the autopilot, the same window takes the account and its run again.
  await main.goto(`${base}/docs`, { waitUntil: 'domcontentloaded' });
  await main.waitForTimeout(3_000);
  assert.equal(shell.live.get('main') ?? 0, 0, 'the old document’s count is gone with it');
  assert.equal(shell.total(), 0, 'nothing driven: closing the terminal now closes the app');
  await main.goto(`${base}/autopilot`, { waitUntil: 'domcontentloaded' });
  await until('back on the autopilot, the first desk drives its run again', () => shell.live.get('main') === 1);
  assert.equal(shell.leases.get(owner), 'main', 'the same window, the same lease');
  console.log('desktop: the first desk on Docs → counted from nothing (0); back on the autopilot → drives again (1)');

  // The terminal itself — rxn.gg/trade — drives the run too, its corner saying so; a TWAP the person started from its
  // ticket runs on Hyperliquid, and Hyperliquid will refuse to cancel it.
  await main.evaluate(([o, id]) => localStorage.setItem('rxn.twaps.v1', JSON.stringify({ [o]: [{ twapId: id, coin: 'BTC', side: 'long', size: 0.002, minutes: 30, at: Date.now() }] })), [owner, TWAP_ID]);
  twapRunning = true;
  await main.goto(`${base}/trade`, { waitUntil: 'domcontentloaded' });
  await until('the terminal drives the run', () => shell.live.get('main') === 1, 60_000);
  await until('the corner says the autopilot runs', () => main.locator('[data-testid="pilot-chip"]').isVisible());

  // «Stop all bots» from the tray: the shell's one fixed line in the page that drives (`tray.rs`, `stop_all_script`).
  await main.evaluate(() => window.dispatchEvent(new CustomEvent('rxn-desktop-stop-all')));
  await until('the run stopped and the app was told', () => shell.live.get('main') === 0);
  // What it could not stop is said, not only written: the corner keeps a line for the TWAP Hyperliquid refused.
  await until('the corner says what is left', () => main.locator('[data-testid="pilot-chip-left"]').isVisible());
  const chipLeft = (await main.locator('[data-testid="pilot-chip-left"]').textContent())?.trim() ?? '';
  assert.ok(chipLeft.startsWith(where.stopLeft.slice(0, where.stopLeft.indexOf('{'))) && chipLeft.includes('1 TWAP'), chipLeft);
  await main.locator('[data-testid="pilot-chip"]').screenshot({ path: `${out}/bots-left-chip-1440.png` });
  console.log(`desktop: «Stop all bots» from the tray, a TWAP refused → the corner says «${chipLeft}»`);
  const journalOf = () => main.evaluate((o) => JSON.parse(localStorage.getItem('rxn.pilot.desk.v1') ?? '{}')[o]?.journal ?? [], owner);
  await until('«Stop all» finished and wrote its line', async () => (await journalOf()).some((l) => l.what === 'stop_all'));
  const journal = await journalOf();
  assert.ok(journal.some((l) => l.what === 'drive'), 'the executor wrote that it took the account');
  assert.ok(journal.some((l) => l.what === 'found'), 'and what it found on the account');
  assert.ok(journal.some((l) => l.what === 'stop_all' && l.detail.from === 'tray'), 'and «Stop all» from the tray');
  assert.equal(shell.total(), 0, 'off the screen with nothing driven: the app closes after a while (`tray.rs`, IDLE_QUIT)');
  const placed = exchange.filter((e) => e.body?.action?.type === 'order').length;
  assert.equal(placed, 0, 'no order placed twice — none at all without a book');
  // rxn.gg/autopilot's own «Stop all», the TWAP still refused: said under the button, with «Try again».
  await main.goto(`${base}/autopilot`, { waitUntil: 'domcontentloaded' });
  await until('the autopilot page is ready', async () => (await here(main)).length > 0);
  await main.locator('[data-testid="pilot-stop-all"]').click();
  /* A local build has no server switch to read (no Upstash): each send waits for that read to give up first. */
  await until('the page says what is left', () => main.locator('[data-testid="pilot-stop-left"]').isVisible(), 90_000);
  assert.equal(await main.locator('[data-testid="pilot-stop-left-retry"]').isVisible(), true);
  await main.screenshot({ path: `${out}/bots-stopped-1440.png` });
  await main.setViewportSize({ width: 390, height: 844 });
  await main.locator('[data-testid="pilot-stop-left"]').scrollIntoViewIfNeeded();
  assert.ok(await main.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing wider than the phone');
  await main.screenshot({ path: `${out}/bots-left-390.png` });
  console.log(`desktop: «Stop all» on rxn.gg/autopilot, the TWAP refused → «${(await main.locator('[data-testid="pilot-stop-left"]').textContent())?.trim()}»`);
  /* The console: only what a local build without the site's own stores says (the visit counter and «Follow»'s leaders have no Upstash here). */
  const unknown = errors.filter((e) => !/\/api\/(visit|follow)\b/.test(e));
  assert.deepEqual(unknown, [], 'a clean console');
  console.log(`desktop: console — ${errors.length ? errors.map((e) => e.slice(0, 120)).join(' | ') : 'clean'}`);
  console.log(`desktop: «Stop all bots» from the tray → the run stopped, the app told 0; /exchange calls: ${exchange.length}`);
  await context.close();
}
