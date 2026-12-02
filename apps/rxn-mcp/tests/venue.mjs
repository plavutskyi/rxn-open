/**
 * Hyperliquid (and rxn.gg's config) as the tests hear it: a `fetch` that answers from the recorded fixtures
 * (`fixtures/README.md`) and keeps every account in memory — positions, orders, fills — so an order the server signs
 * lands, fills and shows up in the next read, like on the venue. Every signed action is checked: its signer must be the
 * account's approved agent (the engine's own `recoverL1Signer`), or it is refused as Hyperliquid would.
 */

import { readFileSync } from "node:fs";

const FIX = new URL("../../rxn/engine/fixtures/", import.meta.url);
const OWN = new URL("./fixtures/", import.meta.url);
const read = (base, name) => JSON.parse(readFileSync(new URL(name, base), "utf8"));

export const META = { "": read(FIX, "meta-main.json"), xyz: read(FIX, "meta-xyz.json"), para: read(FIX, "meta-para.json"), io: read(FIX, "meta-io.json"), mkts: read(FIX, "meta-mkts.json"), ...read(FIX, "meta-empty.json") };
export const DEXES = read(FIX, "perp-dexs.json");
export const SPOT = read(FIX, "spot.json");
export const NOTES = read(OWN, "annotations.json");
export const PREDICTED = read(OWN, "predicted-fundings.json");
export const OWNER = read(OWN, "unified-account-2026-11-01.json");

/** Tuesday 3 November 2026, 10:00 in New York: the US market is open. */
export const NOW = Date.UTC(2026, 10, 3, 15, 0, 0);

const CTX = {};
for (const [, [meta, ctxs]] of Object.entries(META)) meta.universe.forEach((u, i) => (CTX[u.name] = { ...ctxs[i], szDecimals: u.szDecimals }));
for (const ctx of SPOT[1]) CTX[ctx.coin] = { ...ctx, szDecimals: 5 };

export const priceOf = (coin) => Number(CTX[coin]?.midPx ?? CTX[coin]?.markPx ?? 0);

const INTERVALS = { "1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000, "1h": 3_600_000, "2h": 7_200_000, "4h": 14_400_000, "8h": 28_800_000, "12h": 43_200_000, "1d": 86_400_000, "3d": 259_200_000, "1w": 604_800_000, "1M": 2_592_000_000 };

const sig = (x) => Number(x.toPrecision(6)).toString();

export function bookOf(coin) {
  const mid = priceOf(coin);
  const step = Number((mid / 10_000).toPrecision(2));
  const size = (i) => sig((50_000 / mid) * (1 + i * 0.5));
  return { coin, time: NOW, levels: [Array.from({ length: 20 }, (_, i) => ({ px: sig(mid - step * (i + 0.5)), sz: size(i), n: 3 + i })), Array.from({ length: 20 }, (_, i) => ({ px: sig(mid + step * (i + 0.5)), sz: size(i), n: 2 + i }))] };
}

function candles(coin, interval, start, end) {
  const period = INTERVALS[interval];
  const base = priceOf(coin);
  const out = [];
  for (let t = Math.floor(start / period) * period; t <= end && out.length < 5_000; t += period) {
    const wave = (k) => base * (1 + 0.002 * Math.sin(k / 7) + (coin.startsWith("@") ? -0.0005 : 0));
    const o = wave(t / period);
    const c = wave(t / period + 1);
    out.push({ t, T: t + period - 1, s: coin, i: interval, o: sig(o), c: sig(c), h: sig(Math.max(o, c) * 1.0005), l: sig(Math.min(o, c) * 0.9995), v: "12.5", n: 40 });
  }
  return out;
}

/** An account's answers on every dex, standard or unified — and its TWAPs, as Hyperliquid's history lists them. */
export function account({ mode = "default", dexes = {}, spot = null, orders = {}, fills = [], funding = [], agents = [], maxBuilderFee = null, fees = { userCrossRate: "0.00045", userAddRate: "0.00015" }, twaps = [], star = undefined } = {}) {
  return { mode, dexes, spot, orders, fills, funding, agents, maxBuilderFee, fees, twaps, ...(star === undefined ? {} : { star }) };
}

/**
 * A TWAP in Hyperliquid's history: «activated» while it runs; `executed` — what of it the entry says was sent (on a
 * live account an «activated» entry says 0: it is written at the start); `stopPx` — its price bound, `trigger` — the mark
 * it waits for, both null without one, as Hyperliquid writes them.
 */
export const twap = (coin, twapId, { side = "A", sz, executed = 0, minutes = 30, reduceOnly = false, status = "activated", stopPx = null, trigger = null }) => ({
  time: Math.floor((NOW - 60_000) / 1_000), state: { coin, user: "0x", side, sz: String(sz), executedSz: String(executed), executedNtl: String(executed * priceOf(coin)), minutes, reduceOnly, randomize: false, timestamp: NOW - 120_000, trigger, stopPx: stopPx === null ? null : String(stopPx) }, status: { status }, twapId,
});

/** A frame of Hyperliquid's `twapStates` stream for one dex: the TWAPs that exist now, each with what it has sent so far. */
export const twapFrame = (user, dex, twaps) => ({ channel: "twapStates", data: { dex, user, states: twaps.map((t) => [t.twapId, { ...t.state, user }]) } });

export const state = (accountValue, withdrawable, positions = [], crossMaintenance = "0.0") => ({ marginSummary: { accountValue: String(accountValue) }, crossMarginSummary: { accountValue: String(accountValue) }, crossMaintenanceMarginUsed: crossMaintenance, withdrawable: String(withdrawable), assetPositions: positions, time: NOW });

export const position = (coin, szi, entry, { type = "isolated", leverage = 5, liquidation = null, margin = null, pnl = 0 } = {}) => ({
  type: "oneWay",
  position: { coin, szi: String(szi), entryPx: String(entry), positionValue: String(Math.abs(szi) * priceOf(coin)), unrealizedPnl: String(pnl), liquidationPx: liquidation === null ? null : String(liquidation), marginUsed: String(margin ?? (Math.abs(szi) * entry) / leverage), leverage: { type, value: leverage }, returnOnEquity: "0", cumFunding: { allTime: "0", sinceOpen: "0.12" } },
});

export const order = (coin, oid, { side = "B", limitPx, sz, origSz = sz, triggerPx = null, orderType = "Limit", reduceOnly = false, positionTpsl = false, cloid = null, tif = "Gtc", children = [] }) => ({
  coin, oid, side, limitPx: String(limitPx), sz: String(sz), origSz: String(origSz), triggerPx: triggerPx === null ? "0.0" : String(triggerPx), isTrigger: triggerPx !== null, triggerCondition: triggerPx === null ? "N/A" : `Price ${side === "A" ? "below" : "above"} ${triggerPx}`, children, orderType, reduceOnly, isPositionTpsl: positionTpsl, cloid, tif: triggerPx === null ? tif : null, timestamp: NOW - oid,
});

/**
 * The venue. `accounts` — by lower-case address; `site` — rxn.gg's `/api/trading?op=config` answer (an object, or a
 * status number); `recover` — the engine's `recoverL1Signer`, to hold every signed action to the approved agent.
 */
export function recordedVenue({ accounts = {}, site = null, recover = null, network = "mainnet", now = () => NOW } = {}) {
  const asked = [];
  const sent = [];
  /** Actions to refuse as Hyperliquid would, once each: a predicate on the action and the words. */
  const refuse = [];
  let oid = 900;
  const holder = (user) => accounts[String(user).toLowerCase()];

  function info(body) {
    asked.push(body);
    const dex = body.dex ?? "";
    switch (body.type) {
      case "perpDexs":
        return DEXES;
      case "metaAndAssetCtxs":
        return META[dex] ?? null;
      case "perpConciseAnnotations":
        return NOTES;
      case "spotMetaAndAssetCtxs":
        return SPOT;
      case "predictedFundings":
        return PREDICTED;
      case "l2Book":
        return CTX[body.coin] ? bookOf(body.coin) : null;
      case "recentTrades":
        return Array.from({ length: 40 }, (_, i) => ({ coin: body.coin, side: i % 3 === 0 ? "A" : "B", px: sig(priceOf(body.coin) * (1 + (i % 5) * 0.0001)), sz: "0.5", time: now() - i * 1_000, hash: `0x${"0".repeat(64)}`, tid: 1000 + i }));
      case "candleSnapshot":
        return candles(body.req.coin, body.req.interval, body.req.startTime, body.req.endTime);
      case "fundingHistory": {
        const rate = Number(CTX[body.coin]?.funding ?? 0);
        const rows = [];
        for (let t = Math.ceil(body.startTime / 3_600_000) * 3_600_000; t <= (body.endTime ?? now()) && rows.length < 500; t += 3_600_000) rows.push({ coin: body.coin, fundingRate: String(rate * (1 + 0.2 * Math.sin(t / 3_600_000))), premium: "0.0001", time: t });
        return rows;
      }
      case "userAbstraction":
        return holder(body.user) ? holder(body.user).mode : "default";
      case "clearinghouseState":
        return holder(body.user)?.dexes[dex] ?? state(0, 0);
      case "spotClearinghouseState":
        return holder(body.user)?.spot ?? { balances: [] };
      case "frontendOpenOrders":
        return holder(body.user)?.orders[dex] ?? [];
      case "userFillsByTime":
        return (holder(body.user)?.fills ?? []).filter((f) => f.time >= body.startTime).slice(0, 2_000);
      case "userFunding":
        return (holder(body.user)?.funding ?? []).filter((f) => f.time >= body.startTime).slice(0, 500);
      case "extraAgents":
        return holder(body.user)?.agents ?? [];
      case "maxBuilderFee":
        return holder(body.user)?.maxBuilderFee ?? 0;
      case "userFees":
        return holder(body.user)?.fees ?? null;
      case "orderStatus":
        return { status: "unknownOid" };
      case "twapHistory":
        return holder(body.user)?.twaps ?? [];
      case "userStarState":
        /* The account's standing on dexes that keep a list: as an account's own `star`, else none. */
        return holder(body.user)?.star ?? { dexToState: [] };
      default:
        return null;
    }
  }

  const coinOf = (asset) => {
    if (asset < 100_000) return META[""][0].universe[asset]?.name;
    const dexIndex = Math.floor((asset - 100_000) / 10_000);
    const name = DEXES[dexIndex]?.name;
    return META[name]?.[0].universe[(asset - 100_000) % 10_000]?.name;
  };

  /** An order filled at the book's middle: the position grows (or shrinks) and its liquidation price follows. */
  function fill(acct, coin, isBuy, size, reduceOnly) {
    const dex = coin.includes(":") ? coin.slice(0, coin.indexOf(":")) : "";
    const st = (acct.dexes[dex] ??= state(0, 0));
    const at = st.assetPositions.findIndex((p) => p.position.coin === coin);
    const held = at >= 0 ? Number(st.assetPositions[at].position.szi) : 0;
    const signed = isBuy ? size : -size;
    const next = reduceOnly ? (Math.sign(held + signed) === Math.sign(held) ? held + signed : 0) : held + signed;
    const px = priceOf(coin);
    const lev = acct.leverage?.[coin] ?? { type: "isolated", value: 2 };
    if (next === 0) {
      if (at >= 0) st.assetPositions.splice(at, 1);
      /* Hyperliquid takes a position's stops and take-profits off with it (testnet, 01.11: listed sized, not as the position's own). */
      acct.orders[dex] = (acct.orders[dex] ?? []).filter((o) => !(o.coin === coin && o.reduceOnly && o.isTrigger));
    } else {
      const liquidation = next > 0 ? px * (1 - 0.9 / lev.value) : px * (1 + 0.9 / lev.value);
      st.assetPositions[at >= 0 ? at : st.assetPositions.length] = position(coin, next, px, { type: lev.type, leverage: lev.value, liquidation: sig(liquidation) });
    }
    acct.fills.push({ coin, px: String(px), sz: String(size), side: isBuy ? "B" : "A", time: now(), dir: "Open", closedPnl: reduceOnly ? "-0.5" : "0.0", fee: String(px * size * 0.0007), builderFee: String(px * size * 0.0002), feeToken: "USDC", oid: oid + 1, tid: oid + 1, hash: `0x${"1".repeat(64)}`, startPosition: String(held) });
  }

  async function exchange(body) {
    const { action } = body;
    const owner = Object.entries(accounts).find(([, a]) => a.agents.length > 0);
    if (!owner) return { status: "err", response: "User or API Wallet does not exist." };
    const [user, acct] = owner;
    if (recover) {
      const signer = await recover(action, body.nonce, body.signature, network === "mainnet" ? "Mainnet" : "Testnet", body.expiresAfter ?? null);
      if (!acct.agents.some((a) => a.address.toLowerCase() === signer)) return { status: "err", response: `User or API Wallet ${signer} does not exist.` };
    }
    sent.push({ user, action });
    const no = refuse.findIndex((r) => r.when(action));
    if (no >= 0) {
      const r = refuse.splice(no, 1)[0];
      /* `order: true` — as Hyperliquid refuses one order of an action it took: `status: ok`, the order's own error. */
      return r.order ? { status: "ok", response: { type: "order", data: { statuses: action.orders.map(() => ({ error: r.words })) } } } : { status: "err", response: r.words };
    }
    switch (action.type) {
      case "updateLeverage":
        (acct.leverage ??= {})[coinOf(action.asset)] = { type: action.isCross ? "cross" : "isolated", value: action.leverage };
        return { status: "ok", response: { type: "default" } };
      case "order": {
        const statuses = action.orders.map((o) => {
          const coin = coinOf(o.a);
          const dex = coin.includes(":") ? coin.slice(0, coin.indexOf(":")) : "";
          oid += 1;
          if ("trigger" in o.t) {
            (acct.orders[dex] ??= []).push(order(coin, oid, { side: o.b ? "B" : "A", limitPx: o.p, sz: o.s, triggerPx: o.t.trigger.triggerPx, orderType: o.t.trigger.tpsl === "tp" ? "Take Profit Market" : "Stop Market", reduceOnly: o.r, positionTpsl: false, cloid: o.c ?? null }));
            return "waitingForTrigger";
          }
          if (o.t.limit.tif === "Ioc") {
            fill(acct, coin, o.b, Number(o.s), o.r);
            return { filled: { oid, totalSz: o.s, avgPx: String(priceOf(coin)), cloid: o.c } };
          }
          (acct.orders[dex] ??= []).push(order(coin, oid, { side: o.b ? "B" : "A", limitPx: o.p, sz: o.s, reduceOnly: o.r, cloid: o.c ?? null, tif: o.t.limit.tif }));
          return { resting: { oid, cloid: o.c } };
        });
        return { status: "ok", response: { type: "order", data: { statuses } } };
      }
      case "cancel": {
        const gone = new Set(action.cancels.map((c) => c.o));
        for (const dex of Object.keys(acct.orders)) acct.orders[dex] = acct.orders[dex].filter((o) => !gone.has(o.oid));
        return { status: "ok", response: { type: "cancel", data: { statuses: action.cancels.map(() => "success") } } };
      }
      case "cancelByCloid": {
        /* As Hyperliquid answers: each cancel by name, «success» or its own error when nothing rests under that cloid. */
        const listed = (cloid) => Object.values(acct.orders).some((list) => list.some((o) => o.cloid?.toLowerCase() === cloid.toLowerCase()));
        const statuses = action.cancels.map((c) => (listed(c.cloid) ? "success" : { error: "Order was never placed, already canceled, or filled." }));
        const gone = new Set(action.cancels.map((c) => c.cloid.toLowerCase()));
        for (const dex of Object.keys(acct.orders)) acct.orders[dex] = acct.orders[dex].filter((o) => !(o.cloid && gone.has(o.cloid.toLowerCase())));
        return { status: "ok", response: { type: "cancel", data: { statuses } } };
      }
      case "modify":
        return { status: "ok", response: { type: "default" } };
      default:
        return { status: "err", response: `unknown ${action.type}` };
    }
  }

  async function fetchImpl(url, init = {}) {
    const href = String(url);
    if (href.includes("/api/trading")) {
      if (site === null || typeof site === "number") return new Response("{}", { status: site ?? 404 });
      return new Response(JSON.stringify(site), { status: 200 });
    }
    const body = JSON.parse(init.body);
    const answer = href.endsWith("/exchange") ? await exchange(body) : info(body);
    return new Response(JSON.stringify(answer), { status: 200 });
  }

  /** Move a market's price, as the venue's lists, book and fills will say it. */
  const setPrice = (coin, px) => {
    CTX[coin] = { ...CTX[coin], midPx: String(px), markPx: String(px) };
    for (const [, [meta, ctxs]] of Object.entries(META)) meta.universe.forEach((u, i) => u.name === coin && (ctxs[i] = { ...ctxs[i], midPx: String(px), markPx: String(px) }));
  };
  return { fetch: fetchImpl, asked, sent, accounts, refuse, setPrice };
}
