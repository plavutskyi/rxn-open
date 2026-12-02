import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DEFAULT_ROUTES, withRoute } from "../../engine/alerts-routes.ts";
import { barParts } from "../bar/html.ts";
import { DEFAULTS as SETTINGS } from "../bar/settings.ts";
import { LOOK_FIRST_MS, linkTelegram, lookAfter, plainTelegram, telegramOpen, telegramSettings, unlinkTelegram } from "../monitor/connect.ts";
import { watchOf } from "../push/subscription.ts";
import { fillNote } from "./notes.ts";
import { tellBody } from "./push.ts";
import { keptOf, pushKinds, terminalTakes } from "./routes.ts";

/**
 * The notifications screen on the page's side: what this browser keeps, what the terminal still says, what push
 * is told, the bot's answers read, the gear's and the bell's ways in — and the bell's words that no longer run out of it.
 */

const ADDRESS = "0x" + "ab".repeat(20);
const KEY = "k".repeat(32);

/** `/api/telegram/connect` as the bot answers it: each ask kept, the answer given. */
function bot(answer) {
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push({ url, body: JSON.parse(init.body) });
    const { status, body } = answer(JSON.parse(init.body), asked.length);
    return new Response(JSON.stringify(body), { status });
  };
  return { asked, fetchImpl };
}

test("what this browser keeps: the routes cell by cell, a Telegram link only whole; a first visit keeps the gear's fills", () => {
  assert.deepEqual(keptOf(null, true), { routes: DEFAULT_ROUTES, telegram: null });
  const off = keptOf(null, false);
  assert.equal(off.routes.fills.terminal, false, "fill notifications turned off in the gear stay off");
  assert.equal(off.routes.bots.terminal, false);
  assert.equal(off.routes.liquidation.terminal, true);
  const kept = keptOf({ routes: { funding: { telegram: true } }, telegram: { key: KEY, address: ADDRESS, at: 5 } }, false);
  assert.equal(kept.routes.funding.telegram, true);
  assert.equal(kept.routes.fills.terminal, true, "kept routes win over the gear's first reading");
  assert.deepEqual(kept.telegram, { key: KEY, address: ADDRESS, at: 5 });
  assert.equal(keptOf({ telegram: { key: KEY, address: ADDRESS, at: 5, manage: true } }, true).telegram.manage, true);
  assert.equal("manage" in keptOf({ telegram: { key: KEY, address: ADDRESS, at: 5, manage: "yes" } }, true).telegram, false);
  for (const telegram of [{ key: "short", address: ADDRESS, at: 1 }, { key: KEY, address: "0x12", at: 1 }, { key: KEY, address: ADDRESS }, "x"]) assert.equal(keptOf({ telegram }, true).telegram, null, JSON.stringify(telegram));
});

test("the terminal says a note as its row says — every note while the screen is off", () => {
  const routes = withRoute(withRoute(DEFAULT_ROUTES, "funding", "terminal", false), "bots", "terminal", false);
  assert.equal(terminalTakes({ kind: "funding" }, routes, false), true, "the screen off: as always");
  assert.equal(terminalTakes({ kind: "funding" }, routes, true), false);
  assert.equal(terminalTakes({ kind: "guard" }, routes, true), true, "the Guard is liquidation risk, on");
  assert.equal(terminalTakes({ kind: "divergence" }, routes, true), true, "the radar has its own switch");
  assert.equal(terminalTakes(fillNote({ coin: "BTC", side: "buy", size: 1, price: 1, time: 1 }), routes, true), true, "the person's own fill");
  const gridFill = fillNote({ coin: "BTC", side: "buy", size: 1, price: 1, time: 1, cloid: "0x72786e67726964abcdef000000000000" });
  assert.equal(gridFill.actor, "bot");
  assert.equal(terminalTakes(gridFill, routes, true), false, "a grid's fill is the bots' row, off here");
  assert.equal(fillNote({ coin: "BTC", side: "buy", size: 1, price: 1, time: 1 }).actor, undefined, "a plain fill reads as before");
});

test("push is told the kinds it takes for this browser — nothing at all while the screen is off", () => {
  assert.equal(pushKinds(DEFAULT_ROUTES, false), undefined);
  assert.deepEqual(pushKinds(DEFAULT_ROUTES, true), ["price", "liquidation"], "push has no fills: the simple set by push");
  const subscription = { toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: {} }) };
  const told = JSON.parse(tellBody(subscription, { prices: [], address: null, kinds: ["liquidation"] }, null, null, null));
  assert.deepEqual(told.kinds, ["liquidation"]);
  assert.equal("kinds" in JSON.parse(tellBody(subscription, { prices: [], address: null }, null, null, null)), false);
});

test("the server reads the kinds a browser names, and only kinds it knows", () => {
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" } };
  assert.deepEqual(watchOf({ subscription: sub, kinds: ["funding", "nope", "liquidation"] })?.kinds, ["liquidation", "funding"]);
  assert.equal(watchOf({ subscription: sub })?.kinds, null, "named none: every kind");
});

test("the bot's answers, read: a link with its key, a look at the chat, and whether Telegram links here at all", async () => {
  const plain = bot(() => ({ status: 200, body: { ok: true, url: "https://t.me/RxnBot?start=abc", key: KEY } }));
  assert.deepEqual(await plainTelegram(ADDRESS, "Europe/Kyiv", ["fills"], plain.fetchImpl), { ok: true, url: "https://t.me/RxnBot?start=abc", address: ADDRESS, key: KEY });
  assert.deepEqual(plain.asked[0].body, { step: "plain", address: ADDRESS, zone: "Europe/Kyiv", kinds: ["fills"] });
  assert.equal((await plainTelegram("0x12", null, [], plain.fetchImpl)).ok, false);
  const notAKey = bot(() => ({ status: 200, body: { ok: true, url: "https://t.me/RxnBot?start=abc", key: "short" } }));
  assert.equal((await plainTelegram(ADDRESS, null, [], notAKey.fetchImpl)).key, undefined);

  // A wallet's signature: the words prepared, signed, sent back with the kinds.
  const signed = bot((body) => (body.step === "prepare" ? { status: 200, body: { message: "rxn.gg wants you to sign", nonce: "n".repeat(32), address: ADDRESS } } : { status: 200, body: { ok: true, url: "https://t.me/RxnBot?start=xyz", key: KEY } }));
  const provider = { request: async () => "0x" + "1".repeat(130) };
  const made = await linkTelegram(provider, ADDRESS, null, signed.fetchImpl, ["liquidation", "fills"]);
  assert.deepEqual(made, { ok: true, url: "https://t.me/RxnBot?start=xyz", address: ADDRESS, key: KEY });
  assert.deepEqual(signed.asked[1].body.kinds, ["liquidation", "fills"]);

  const look = bot(() => ({ status: 200, body: { ok: true, linked: true, waiting: false, manage: true, kinds: ["fills", 4] } }));
  assert.deepEqual(await telegramSettings({ key: KEY, kinds: ["fills"] }, look.fetchImpl), { ok: true, linked: true, waiting: false, manage: true, kinds: ["fills"] });
  // A plain link's key, or a bot that does not say: it reads only.
  assert.equal((await telegramSettings({ key: KEY }, bot(() => ({ status: 200, body: { ok: true, linked: true, waiting: false, kinds: [] } })).fetchImpl)).manage, false);
  assert.deepEqual(look.asked[0].body, { step: "settings", key: KEY, kinds: ["fills"] });
  assert.deepEqual(await telegramSettings({ key: KEY }, bot(() => ({ status: 404, body: { ok: false, reason: "key" } })).fetchImpl), { ok: false, why: "key" });
  assert.deepEqual(await telegramSettings({ key: KEY }, bot(() => ({ status: 404, body: { ok: false, reason: "off" } })).fetchImpl), { ok: false, why: "off" });
  assert.deepEqual(await telegramSettings({ key: KEY }, bot(() => ({ status: 429, body: {} })).fetchImpl), { ok: false, why: "busy" });

  assert.equal(await telegramOpen(bot(() => ({ status: 200, body: { ok: false, reason: "key" } })).fetchImpl), true, "a bot that knows the screen");
  assert.equal(await telegramOpen(bot(() => ({ status: 404, body: { ok: false, reason: "off" } })).fetchImpl), false, "the Monitor or the screen off");
  assert.equal(await telegramOpen(async () => new Response("The bot is not connected yet.", { status: 503 })), false);
  assert.equal(await telegramOpen(async () => Promise.reject(new Error("offline"))), false);
});

test("«Disconnect Telegram»: the key sent once, the bot's answer read", async () => {
  const done = bot(() => ({ status: 200, body: { ok: true, unlinked: true } }));
  assert.deepEqual(await unlinkTelegram(KEY, done.fetchImpl), { ok: true, unlinked: true });
  assert.deepEqual(done.asked[0].body, { step: "unlink", key: KEY });
  assert.deepEqual(await unlinkTelegram(KEY, bot(() => ({ status: 200, body: { ok: true, unlinked: false } })).fetchImpl), { ok: true, unlinked: false }, "a link that waited, let go");
  assert.deepEqual(await unlinkTelegram(KEY, bot(() => ({ status: 200, body: { ok: false, reason: "key" } })).fetchImpl), { ok: false, why: "key" });
  assert.deepEqual(await unlinkTelegram(KEY, bot(() => ({ status: 429, body: {} })).fetchImpl), { ok: false, why: "busy" });
  assert.deepEqual(await unlinkTelegram(KEY, bot(() => ({ status: 404, body: { ok: false, reason: "off" } })).fetchImpl), { ok: false, why: "off" });
  assert.deepEqual(await unlinkTelegram(KEY, async () => Promise.reject(new Error("offline"))), { ok: false, why: "noAnswer" });
});

test("waiting for Start, the screen looks less and less often: far under the bot's 120 looks in ten minutes", () => {
  assert.equal(lookAfter(0), LOOK_FIRST_MS);
  for (let n = 1; n < 30; n++) assert.ok(lookAfter(n) >= lookAfter(n - 1), "never sooner than the look before");
  assert.equal(lookAfter(50), 60_000, "at most a minute apart");
  assert.equal(lookAfter(50, true), 120_000, "a busy answer: twice as long");
  // The whole wait — the code's fifteen minutes and «Apply»'s ten more — and the first ten minutes alone.
  const looks = (ms) => {
    let at = 0;
    let n = 0;
    while ((at += lookAfter(n)) <= ms) n++;
    return n;
  };
  assert.ok(looks(25 * 60_000) <= 30, String(looks(25 * 60_000)));
  assert.ok(looks(10 * 60_000) <= 16, String(looks(10 * 60_000)));
  // Several people behind one address of a phone network, each waiting: still under the limit.
  assert.ok(5 * looks(10 * 60_000) < 120);
});

test("the screen: a chat linked without a wallet is shown, not changed; «Disconnect Telegram» beside it", () => {
  const src = readFileSync(new URL("../../components/pwa/NotifyScreen.tsx", import.meta.url), "utf8");
  assert.match(src, /if \(linked && link && link\.manage !== true\) return;/, "a read-only key sends no change");
  assert.match(src, /data-testid="notify-unlink"/);
  assert.match(src, /link\.manage !== true \|\| sentAlerts\.current/, "the bell's alerts only with a key that may set them");
  assert.doesNotMatch(src, /LOOK_EVERY_MS/, "no fixed beat");
  const bell = readFileSync(new URL("../../components/pwa/AlertBell.tsx", import.meta.url), "utf8");
  assert.match(bell, /telegram\.manage !== true/);
});

test("the gear: with the screen, «Notifications» heads the alerts and takes the place of «Fill notifications»", () => {
  const t = (key) => key;
  const off = barParts({ here: "trade", t }).end;
  assert.match(off, /data-set="fillNotify"/);
  assert.doesNotMatch(off, /data-notify-open/);
  const on = barParts({ here: "trade", t, notify: true }).end;
  assert.match(on, /<p class="rb-h">groups\.alerts<\/p><button type="button" class="rb-sw" data-notify-open aria-haspopup="dialog"><span>set\.notifications<\/span>/);
  assert.doesNotMatch(on, /data-set="fillNotify"/);
  assert.match(on, /data-set="fillSound"/, "the sound stays the gear's");
  assert.equal(SETTINGS.fillNotify, true, "fills in the terminal stay on by default");
});

test("the bell's box wraps its words inside it, whatever the header around it keeps on one line", () => {
  const css = readFileSync(new URL("../../components/pwa/pwa.module.css", import.meta.url), "utf8");
  const pop = css.match(/\.pop \{[^}]*\}/)[0];
  assert.match(pop, /white-space: normal/);
  const screen = readFileSync(new URL("../../components/pwa/notify.module.css", import.meta.url), "utf8");
  assert.match(screen.match(/\.layer \{[^}]*\}/)[0], /white-space: normal/);
});

test("every word of the screen in all twelve languages, none left in English", async () => {
  const { DICTIONARIES } = await import("../../i18n/messages/index.ts");
  const en = DICTIONARIES.en.notify;
  const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v]] : flat(v, `${p}${k}.`)));
  const keys = flat(en).map(([k]) => k);
  for (const [lang, dict] of Object.entries(DICTIONARIES)) {
    const words = new Map(flat(dict.notify));
    assert.deepEqual([...words.keys()].sort(), [...keys].sort(), lang);
    assert.ok(dict.chrome.set.notifications, `${lang}: the gear's row`);
    if (lang === "en") continue;
    // French writes «Notifications» as English does.
    const same = lang === "fr" ? ["title"] : [];
    for (const key of ["title", "lead", "kinds.fills", "telegram.connect", "telegram.waiting", "bell"]) if (!same.includes(key)) assert.notEqual(words.get(key), new Map(flat(en)).get(key), `${lang} ${key}`);
  }
});
