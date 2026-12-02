/**
 * The load probe: browsers arrive minute by minute — accounts holding a
 * position, then, if asked, an attack of rows naming other people's addresses with no position — and the real watch
 * runs every minute over a venue that lists `dexes` HIP-3 venues. What comes back: how many accounts push took and
 * refused, and how long an account with a position waited between two reads at worst.
 *
 * The functions under test come in (`runPushWatch`, `memoryPushStore`), so the same probe runs on the code before and
 * after a fix. Nothing leaves the process.
 */

const MINUTE = 60_000;
const VAPID = { publicKey: "k", privateKey: "k", subject: "mailto:ops@rxn.gg" };

const address = (tag, i) => `0x${tag}${String(i).padStart(40 - tag.length, "0")}`;
const endpoint = (tag, i) => `https://fcm.googleapis.com/fcm/send/${tag}-${i}`;
const KEYS = { p256dh: `B${"A".repeat(86)}`, auth: "AAAAAAAAAAAAAAAAAAAAAA" };

/** Hyperliquid for the probe: accounts by address, every read kept with the minute it was made. */
function venue(dexes, held, clock) {
  const reads = [];
  const listed = [null, { name: "xyz" }, ...Array.from({ length: Math.max(0, dexes - 1) }, (_, i) => ({ name: `d${i + 1}` }))];
  const info = async (body) => {
    if (body.type === "perpDexs") return listed;
    if (body.type === "metaAndAssetCtxs") {
      const list = body.dex === "xyz" ? [["xyz:TSLA", 400]] : body.dex ? [] : [["BTC", 100_000]];
      return [{ universe: list.map(([name]) => ({ name, maxLeverage: 20, szDecimals: 4 })) }, list.map(([, mark]) => ({ markPx: String(mark), midPx: String(mark), funding: "0.00001" }))];
    }
    if (body.type === "clearinghouseState") {
      if (!body.dex) reads.push({ user: body.user, at: clock() });
      const positions = (held.get(body.user) ?? []).filter((p) => (p.dex ?? "") === (body.dex ?? ""));
      return { marginSummary: { totalRawUsd: "1000" }, assetPositions: positions.map((p) => ({ type: "oneWay", position: { coin: p.coin, szi: "0.01", entryPx: String(p.mark), positionValue: String(0.01 * p.mark), liquidationPx: String(p.mark * 0.5), unrealizedPnl: "0", cumFunding: { sinceOpen: "0" } } })) };
    }
    if (body.type === "userFillsByTime") return [];
    throw new Error(`not a read of the probe: ${body.type}`);
  };
  return { info, reads };
}

/**
 * One probe. `accounts` holding a position (every `hip3Every`-th also on a HIP-3 venue), arriving `perMinute` a minute;
 * then `attack` rows of addresses with no position, `attackPerMinute` a minute; then `settle` minutes more. A browser
 * refused asks again every minute (`retry`), as a page does on its next visit. `firstRefused` — refused at first ask;
 * `taken` — taken by the end.
 */
export async function probe({ runPushWatch, memoryPushStore, accounts, hip3Every = 0, attack = 0, perMinute = 25, attackPerMinute = 50, settle = 30, dexes = 13, retry = true }) {
  let now = Date.UTC(2026, 10, 10, 12, 0);
  const clock = () => now;
  const held = new Map();
  const real = Array.from({ length: accounts }, (_, i) => address("a", i));
  real.forEach((a, i) => held.set(a, [{ coin: "BTC", mark: 100_000 }, ...(hip3Every && i % hip3Every === 0 ? [{ coin: "xyz:TSLA", dex: "xyz", mark: 400 }] : [])]));
  const strangers = Array.from({ length: attack }, (_, i) => address("e", i));
  const hl = venue(dexes, held, clock);
  // A store from before rows had an age takes no clock; its rows lived 90 days, past any probe.
  const store = memoryPushStore(clock);
  const send = async () => ({ ok: true, gone: false, status: 201 });
  const arrivals = [...real.map((a, i) => ({ a, e: endpoint("a", i) })), ...strangers.map((a, i) => ({ a, e: endpoint("e", i), attack: true }))];
  const taken = new Set();
  const waiting = [];
  const refused = { real: 0, attack: 0 };
  let weight = 0;
  let heldWaiting = 0;
  let minutes = 0;
  while (arrivals.length || minutes < settle) {
    const batch = arrivals.splice(0, arrivals[0]?.attack ? attackPerMinute : perMinute);
    // A browser refused asks again with the page's next sync — here, the next minute — until the end of the arrivals.
    const again = retry ? waiting.splice(0) : [];
    for (const item of [...again, ...batch]) {
      const saved = await store.save({ subscription: { endpoint: item.e, keys: KEYS }, address: item.a, prices: [], zone: null, previous: null }, now);
      if (saved.ok) taken.add(item.a);
      else if (!again.includes(item)) {
        refused[item.attack ? "attack" : "real"] += 1;
        waiting.push(item);
      } else waiting.push(item);
    }
    const report = await runPushWatch({ store, vapid: VAPID, info: hl.info, send, now: clock, monitor: false });
    weight = Math.max(weight, report.weight);
    heldWaiting = Math.max(heldWaiting, report.heldWaiting ?? 0);
    if (!arrivals.length) minutes += 1;
    now += MINUTE;
  }
  // Each real account taken: its reads of Hyperliquid's own perps, the longest wait between two.
  let worst = 0;
  let readAll = 0;
  for (const a of real.filter((x) => taken.has(x))) {
    const times = hl.reads.filter((r) => r.user === a).map((r) => r.at);
    if (times.length) readAll += 1;
    for (let i = 1; i < times.length; i++) worst = Math.max(worst, times[i] - times[i - 1]);
    // Never read since it came, though it was there to the end: the longest wait is the whole run after it.
    if (!times.length) worst = Math.max(worst, now - Date.UTC(2026, 10, 10, 12, 0));
  }
  // HIP-3 positions found: the accounts taken that hold one, whose record names the venue.
  const takenReal = real.filter((x) => taken.has(x));
  const records = typeof store.accounts === "function" ? await store.accounts(takenReal) : await Promise.all(takenReal.map((a) => store.account(a)));
  const hip3Held = takenReal.filter((a) => (held.get(a) ?? []).some((p) => p.dex)).length;
  const hip3Known = records.filter((r) => r?.dexes?.includes("xyz")).length;
  return { accounts, attack, hip3Held, hip3Known, firstRefused: refused, taken: real.filter((x) => taken.has(x)).length, strangers: strangers.filter((x) => taken.has(x)).length, readAll, worstGapMin: Math.round((worst / MINUTE) * 10) / 10, maxWeight: weight, heldWaiting };
}
