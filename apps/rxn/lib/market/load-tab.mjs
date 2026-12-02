/**
 * One tab of RXN's terminal at load, for `load.test.mjs`: a worker thread with what a browser gives a page (a window, a
 * document in sight, a socket that never opens) and Hyperliquid answered from the engine's record (`engine/fixtures`). It runs
 * the page's own market reading (`startFeed`) through the page's own reader (`info.ts`), and tells the test each read it
 * sent — the test is the venue's one address, counting every tab — and when its load is over (`done`): the main perps,
 * the venue's notes and every dex the venue lists are in the page's store, so nothing more is asked until the clock's
 * next round, a minute on.
 */

import { readFileSync } from "node:fs";
import { parentPort, workerData } from "node:worker_threads";

const FIX = new URL("../../engine/fixtures/", import.meta.url);
const fixture = (name) => JSON.parse(readFileSync(new URL(name, FIX), "utf8"));
const META = { "": fixture("meta-main.json"), xyz: fixture("meta-xyz.json"), para: fixture("meta-para.json"), io: fixture("meta-io.json"), mkts: fixture("meta-mkts.json"), ...fixture("meta-empty.json") };
const DEXES = fixture("perp-dexs.json");
/** The venue's answer to a read of the market feed, from the engine's fixtures. */
const infoOf = (body) => (body?.type === "perpDexs" ? DEXES : body?.type === "metaAndAssetCtxs" ? (META[body.dex ?? ""] ?? null) : []);
/** The dexes the venue lists (the first entry of its list is Hyperliquid's own, said as `null`). */
const LISTED = DEXES.filter((dex) => dex && typeof dex.name === "string").map((dex) => dex.name);

const said = (message) => parentPort.postMessage(message);
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = { hidden: false, visibilityState: "visible", addEventListener() {}, removeEventListener() {} };
globalThis.WebSocket = class {
  readyState = 0;
  send() {}
  close() {}
};
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(String(init?.body ?? "null"));
  said({ read: body, tab: workerData.tab });
  await new Promise((r) => setTimeout(r, 30));
  return new Response(JSON.stringify(infoOf(body) ?? []), { status: 200, headers: { "content-type": "application/json" } });
};

/* A thread slow to start, as on a machine busy with the whole suite (`workerData.slow`, ms). */
if (workerData.slow) await new Promise((r) => setTimeout(r, workerData.slow));
const { startFeed } = await import("./feed.ts");
const { useMarket } = await import("./store.ts");

/** The load is over: the main list is read, the notes are, and every dex listed was read — with markets, or none. */
const unread = useMarket.getState().notes;
const loaded = (s) => s.assets !== null && s.notes !== unread && LISTED.length > 0 && LISTED.every((dex) => s.dexes.includes(dex));
let told = false;
const tell = (s) => {
  if (told || !loaded(s)) return;
  told = true;
  said({ done: workerData.tab });
};
useMarket.subscribe(tell);
startFeed();
parentPort.on("message", (m) => m === "stop" && process.exit(0));
said({ started: workerData.tab });
tell(useMarket.getState());
