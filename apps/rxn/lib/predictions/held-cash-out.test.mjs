// «Mine» drawn — the cash out sheet, the rows and the sums rendered to markup with the page's own modules
// (`tests/page-modules.mjs`), in English: a part picked is never swapped for another; nothing is picked at first; what
// is about to go is what was on screen; a part fill through AGG says what filled, never the quote; AGG's made-up money
// says «Paper» and is never added to Hyperliquid's dollars; a settled side whose buys are out of sight has no figure.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const win = { name: "", localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout, location: { href: "https://rxn.gg/trade", pathname: "/trade", search: "", hostname: "rxn.gg" } };
win.top = win;
win.self = win;
globalThis.window = win;
globalThis.fetch = async () => {
  throw new TypeError("no network in this test");
};

await import("../../tests/page-modules.mjs");
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { I18nProvider } = await import("../../i18n/client.tsx");
const { messagesOf } = await import("../../i18n/messages/index.ts");
const { AggCashOut, CashOut, Done, HlCashOut, aggAfter } = await import("../../components/predictions/mine/CashOut.tsx");
const { Settled } = await import("../../components/predictions/mine/Settled.tsx");
const { DeskRow, Mine, PhoneRow, Sums } = await import("../../components/predictions/Mine.tsx");
const { partChips, pickPart, sameAsShown } = await import("../../components/predictions/mine/pick.ts");
const { cashOutParts } = await import("../../engine/cash-out.ts");
const { heldViews } = await import("./held.ts");
const { eventsOf, parseOutcomeMeta, templatesOf } = await import("./hip4.ts");
const { mineRows } = await import("./held-mine.ts");
const { parseAggHeld } = await import("./held-agg.ts");
const { settledViews } = await import("./held-settled.ts");

const FIX = JSON.parse(readFileSync(new URL("./fixtures/held-lakers.json", import.meta.url), "utf8"));
const ACCOUNT = JSON.parse(readFileSync(new URL("./fixtures/held-agg-account.json", import.meta.url), "utf8"));
const events = eventsOf(parseOutcomeMeta(FIX.outcomeMeta), new Map(), {}, templatesOf(FIX.outcomeTemplates));
const ADDRESS = "0x3db1ad94aae5b79f01278c6277b3bb40630efb97";

const draw = (element) => renderToStaticMarkup(createElement(I18nProvider, { locale: "en", messages: messagesOf("en") }, element));
/** 40 LAL held, bought for $30, on bids at `bid`, a book deep enough for all of them; `free` — those not in an order. */
const lakers = (bid, free = 40) => mineRows(heldViews([{ coin: "#358930", shares: 40, cost: 30, free }], events, { "#358930": bid }, { "#358930": [{ price: bid, size: 500 }] }), []).rows[0];
const pressed = (html) => [...html.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
const chips = (html) => [...(html.match(/data-testid="cash-parts"[^>]*>(.*?)<\/div>/)?.[1] ?? "").matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
const noop = () => undefined;

test("the part picked stops selling — 50 % under the $10 least after the bid fell: said so, kept, never Max in its place", () => {
  /* At 86¢, half — 20 shares, $17.20 — sells; at 48¢ half is $9.60, under Hyperliquid's $10: Max ($19.20) sells, half does not. */
  const before = lakers(0.86);
  const after = lakers(0.48);
  const plans = (row) => cashOutParts({ free: row.hl.free, total: row.hl.shares, cost: row.hl.cost, bids: row.hl.bids, feeScale: row.hl.feeScale, rides: true }).filter((p) => p.kind === "sell");
  assert.ok(plans(before).some((p) => p.part === 0.5), "at 86¢ half sells");
  assert.deepEqual(plans(after).map((p) => p.part), [0.75, 1], "at 48¢ three quarters and Max, not half");
  const max = plans(after).find((p) => p.part === 1);

  const html = draw(createElement(HlCashOut, { row: after, address: ADDRESS, part: 0.5, onPick: noop, leave: noop }));
  assert.match(html, /data-testid="cash-moved"[^>]*>The price moved: 50% no longer sells\. Pick again\./, "said: the part picked moved");
  assert.deepEqual(pressed(html), ["50%"], "the pick stays the pick");
  assert.match(html, /data-gone="true"[^>]*>50%</, "marked gone");
  assert.deepEqual(chips(html), ["50%", "75%", "Max"]);
  assert.doesNotMatch(html, /data-testid="cash-get"/, "no figures of another part");
  const maxSum = `$${max.get.toFixed(2)}`;
  assert.ok(!html.includes(maxSum), `Max's ${maxSum} is nowhere on the sheet`);
  assert.doesNotMatch(html, /Cash out ≈/, "no button with a sum");

  /* The same part while it sells: its own figures, the sum «about», the least price under it. */
  const ready = draw(createElement(HlCashOut, { row: before, address: ADDRESS, part: 0.5, onPick: noop, leave: noop }));
  assert.match(ready, /data-testid="cash-get"/);
  assert.match(ready, /You get<\/span><b[^>]*>≈ \$/);
  assert.match(ready, /20 of 40/);
  assert.deepEqual(pressed(ready), ["50%"]);
});

test("nothing is picked at first: no part pressed, no figures, one line to pick — the whole sheet as «Mine» opens it", () => {
  const row = lakers(0.86);
  const html = draw(createElement(CashOut, { row, live: row, address: ADDRESS, session: null, desk: true, onClose: noop }));
  assert.match(html, /<dialog[^>]*data-testid="cash-out"/);
  assert.deepEqual(pressed(html), [], "no default part — not Max");
  assert.deepEqual(chips(html), ["50%", "75%", "Max"], "a quarter, $8.60, is under the $10 least: not offered");
  assert.doesNotMatch(html, /data-testid="cash-get"/);
  assert.match(html, /Pick a part to see what you get\./);
});

test("the pick, as a rule: the part picked or none; the chips keep a pick gone; what goes is what was shown, to the cent", () => {
  const plan = (part, get) => ({ part, shares: part * 40, get });
  assert.deepEqual(pickPart([plan(1, 19.2)], null), { state: "none" });
  assert.deepEqual(pickPart([plan(1, 19.2)], 0.5), { state: "moved", part: 0.5 }, "never Max for a half");
  assert.deepEqual(pickPart([plan(0.5, 9.6), plan(1, 19.2)], 0.5), { state: "ready", plan: plan(0.5, 9.6) });
  assert.deepEqual(partChips([1], 0.5), [{ part: 0.5, gone: true }, { part: 1, gone: false }]);
  assert.deepEqual(partChips([0.5, 1], 0.5), [{ part: 0.5, gone: false }, { part: 1, gone: false }]);
  const shown = { part: 0.5, shares: 20, get: 17.18 };
  assert.equal(sameAsShown(shown, { part: 0.5, shares: 20, get: 17.184 }), true);
  assert.equal(sameAsShown(shown, { part: 0.5, shares: 20, get: 17.1 }), false, "a sum that moved a cent or more");
  assert.equal(sameAsShown(shown, { part: 1, shares: 40, get: 34.4 }), false, "another part");
  assert.equal(sameAsShown(shown, { part: 0.5, shares: 19, get: 17.18 }), false, "other shares");
  assert.equal(sameAsShown(shown, null), false, "no longer sells");
});

test("AGG: the part picked under the $1 least now — said moved, no quote asked for another part", () => {
  /* 25 «Yes» at 18¢ ($4.50): a quarter is 6.25 shares, $1.13 — it sells; at 15¢ a quarter is $0.94 — it does not. */
  const read = parseAggHeld(ACCOUNT).rows.find((r) => r.question.startsWith("Bitcoin"));
  const cheaper = { ...read, price: 0.15, value: 25 * 0.15 };
  const row = mineRows([], [cheaper]).rows[0];
  const html = draw(createElement(AggCashOut, { row, address: ADDRESS, session: null, part: 0.25, onPick: noop, leave: noop }));
  assert.match(html, /The price moved: 25% no longer sells\. Pick again\./);
  assert.deepEqual(pressed(html), ["25%"]);
  assert.deepEqual(chips(html), ["25%", "50%", "75%", "Max"], "the quarter kept, gone; the parts that sell beside it");
  assert.doesNotMatch(html, /data-testid="cash-get"/);
});

test("a part fill through AGG names what filled by AGG's own orders — never the quote's shares or sum as if all went", () => {
  const quote = { shares: 20 };
  const held = { shares: 40, price: 0.55 };
  const part = aggAfter({ terminal: true, state: "partially_filled", orders: [{ actualShares: 12.5, filledUsd: 6.1 }] }, quote, held, true);
  assert.deepEqual(part, { sold: 12.5, of: 20, get: 6.1, left: 27.5, leftHold: false, partly: true, paper: true });
  const html = draw(createElement(Done, { after: part, side: "Yes" }));
  assert.match(html, /Sold 12\.5 of 20 Yes for \$6\.10/);
  assert.match(html, /The rest did not sell · 27\.5 left/);
  assert.match(html, /data-testid="mine-paper"[^>]*>Paper<span class="wrap"><button[^>]*aria-label="Paper"/, "made-up money said so after the sale too: one word, the rest behind «i»");
  assert.doesNotMatch(html, /not real money/, "no wall of text");
  /* AGG states no figure: part of it sold, and no number at all. */
  const blind = aggAfter({ terminal: true, state: "partially_filled" }, quote, held, false);
  const said = draw(createElement(Done, { after: blind, side: "Yes" }));
  assert.match(said, /Part of it sold/);
  assert.doesNotMatch(said, /\$|Sold \d/, "no sum, no shares made up");
  assert.doesNotMatch(said, /Paper/);
  /* Filled whole, no dollars stated: the shares, no sum. */
  const whole = draw(createElement(Done, { after: aggAfter({ terminal: true, state: "filled" }, quote, held, false), side: "Yes" }));
  assert.match(whole, /Sold 20 Yes<\/b>|Sold 20 Yes</);
  assert.doesNotMatch(whole, /\$/);
  assert.equal(aggAfter({ terminal: true, state: "failed" }, quote, held, false), null, "nothing sold: no «after»");
});

test("Hyperliquid taken with no fill named: «Sent», what sold is the account's to say — never «Sold»", () => {
  const html = draw(createElement(Done, { after: { sold: null, of: 20, get: null, left: null, leftHold: false, partly: false, paper: false }, side: "LAL" }));
  assert.match(html, /<b>Sent<\/b>/);
  assert.doesNotMatch(html, /Sold|All sold/);
});

test("AGG on paper: «Paper» on its row and by its sum; its dollars never added to Hyperliquid's", () => {
  const hlRows = heldViews([{ coin: "#358930", shares: 14, cost: 11.86, free: 14 }], events, { "#358930": 0.86 }, { "#358930": [{ price: 0.86, size: 100 }] });
  const { rows, sums } = mineRows(hlRows, parseAggHeld(ACCOUNT).rows, true);
  const agg = rows.find((r) => r.source === "agg");
  const hl = rows.find((r) => r.source === "hl");
  assert.match(draw(createElement(DeskRow, { row: agg, onCash: noop })), /data-testid="mine-paper"[^>]*>Paper</);
  assert.match(draw(createElement(PhoneRow, { row: agg, onOpen: noop })), />Paper</);
  assert.doesNotMatch(draw(createElement(DeskRow, { row: hl, onCash: noop })), /Paper/);
  const html = draw(createElement(Sums, { sums }));
  const blocks = html.split('data-testid="mine-sum"').slice(1);
  assert.equal(blocks.length, 2, "two sums, one a source");
  assert.match(blocks[0], /Hyperliquid · after fees/);
  assert.doesNotMatch(blocks[0], /Paper/);
  assert.match(blocks[0], new RegExp(`\\$${sums.hl.value.toFixed(2).replace(".", "\\.")}`), "Hyperliquid's own dollars alone");
  assert.match(blocks[1], /AGG · before fees/);
  assert.match(blocks[1], /data-testid="mine-paper"[^>]*>Paper<span class="wrap">/, "one word by the sum, what it means behind «i»");
  /* Live: the AGG sum still apart (its figures are before fees), and no «Paper». */
  const live = draw(createElement(Sums, { sums: mineRows(hlRows, parseAggHeld(ACCOUNT).rows, false).sums }));
  assert.equal(live.split('data-testid="mine-sum"').length - 1, 2);
  assert.doesNotMatch(live, /Paper/);
});

test("a settled side whose buys are out of Hyperliquid's window: won, «Result unknown», no dollar figure", () => {
  const cut = settledViews([{ coin: "#358930", px: "1.0", sz: "10", side: "A", dir: "Settlement", fee: "0.0", time: 9 }], new Set(), { "#358930": { title: "Los Angeles Lakers vs Utah Jazz", side: "LAL", eventId: "o35893" } });
  const html = draw(createElement(Settled, { hl: cut, agg: [] }));
  assert.match(html, /LAL · Won/);
  assert.match(html, /data-testid="settled-unknown"[^>]*>Result unknown/);
  assert.doesNotMatch(html, /\$/, "no «+$10.00», no «$0.00»");
});

test("shares resting in the person's own order: said so — never «No one is buying»", () => {
  const html = draw(createElement(HlCashOut, { row: lakers(0.86, 0), address: ADDRESS, part: null, onPick: noop, leave: noop }));
  assert.match(html, /data-testid="cash-hold"[^>]*>Your shares are in an open order\./);
  assert.doesNotMatch(html, /No one is buying/);
});

test("«Mine» with no wallet known: the example row is inert, and one way on is a button — never a line without an action", () => {
  const html = draw(createElement(Mine));
  assert.match(html, /data-testid="mine-empty"/);
  assert.match(html, /inert/, "the example row cannot be pressed");
  const actions = [...html.matchAll(/<button[^>]*class="go"[^>]*>([^<]+)<\/button>/g)].map((m) => m[1]);
  assert.equal(actions.length, 1, "one way on");
  assert.ok(["Connect a wallet", "Find an event"].includes(actions[0]), actions[0]);
});
