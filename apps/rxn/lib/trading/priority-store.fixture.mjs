/**
 * Hyperliquid and RXN's server for the store's priority tests (`priority-store*.test.mjs`), behind `fetch`: BTC at
 * $100,000, an account holding a BTC position at the leverage the test names, every read and every action written down.
 * Every immediate order fills whole at its own price. Not a test of its own.
 */
import { privateKeyToAccount } from "viem/accounts";

export const MID = 100_000;
const KEY = "0x0123456789012345678901234567890123456789012345678901234567890123";
const AGENT = privateKeyToAccount(KEY);
export const OWNER = "0x00000000000000000000000000000000000000a1";

/** Two reads of the whole account in a row, quiet and fresh, Hyperliquid's clock seen on each. */
export const quietReads = () => {
  const at = Date.now();
  const read = (askedAt) => ({ askedAt, answeredAt: askedAt, venueAt: askedAt, used: 100, ownAtAsk: { left: 0, answered: 0 }, ownAtAnswer: { left: 0, answered: 0 }, lastOffAt: null, twaps: 0 });
  return [read(at - 1_000), read(at - 11_000)];
};

const day = (px) => ({ markPx: String(px), midPx: String(px), oraclePx: String(px), funding: "0.0000125", openInterest: "100", prevDayPx: String(px), dayNtlVlm: "1000000", impactPxs: [String(px - 1), String(px + 1)] });
const level = (px) => ({ px: String(px), sz: "50", n: 3 });

/** The venue: `leverage` — the BTC position's on Hyperliquid now; `ahead` — how far Hyperliquid's clock runs ahead of this machine's, ms. */
export function venue({ leverage, ahead = 0 }) {
  const seen = [];
  const actions = [];
  /* How many reads had been made as each action reached Hyperliquid. */
  const sentAt = [];
  globalThis.fetch = async (url, init) => {
    const href = String(url);
    if (href.includes("/api/trading?op=config")) return json({ open: true, builder: null, builderState: "OK" });
    const body = JSON.parse(init?.body ?? "null");
    if (href.endsWith("/exchange")) {
      actions.push(body.action);
      sentAt.push(seen.length);
      if (body.action.type !== "order") return json({ status: "ok", response: { type: "default" } });
      return json({ status: "ok", response: { type: "order", data: { statuses: body.action.orders.map((o, i) => (o.t?.limit?.tif === "Ioc" ? { filled: { totalSz: o.s, avgPx: o.p, oid: 7_000 + actions.length * 10 + i } } : { resting: { oid: 7_000 + actions.length * 10 + i } })) } } });
    }
    seen.push(body?.type);
    return json(answer(body, leverage, ahead));
  };
  /* The orders a person placed — not the Guard's stop the page keeps on the position after each trade. */
  const placed = () => actions.map((a, i) => ({ a, i })).filter(({ a }) => a.type === "order" && a.orders.every((o) => o.t?.limit));
  return {
    count: (type) => seen.filter((t) => t === type).length,
    orders: () => placed().map(({ a }) => a),
    /** Reads of `type` made from read number `from` until the last order placed reached Hyperliquid. */
    readsBeforeLast: (type, from) => seen.slice(from, sentAt[placed().at(-1).i]).filter((t) => t === type).length,
    reads: () => seen.length,
  };
}

function answer(body, leverage, ahead) {
  switch (body?.type) {
    case "metaAndAssetCtxs":
      return [{ universe: [{ name: "BTC", szDecimals: 5, maxLeverage: 40 }] }, [day(MID)]];
    case "perpDexs":
      return [null];
    case "clearinghouseState":
      return {
        marginSummary: { accountValue: "100000", totalNtlPos: "1000", totalMarginUsed: "200" },
        crossMarginSummary: { accountValue: "100000", totalNtlPos: "1000", totalMarginUsed: "200" },
        crossMaintenanceMarginUsed: "10",
        withdrawable: "90000",
        assetPositions: [{ type: "oneWay", position: { coin: "BTC", szi: "0.01", entryPx: String(MID), positionValue: "1000", unrealizedPnl: "0", liquidationPx: "50000", marginUsed: String(1000 / leverage), leverage: { type: "cross", value: leverage }, returnOnEquity: "0", cumFunding: { allTime: "0", sinceOpen: "0", sinceChange: "0" }, maxLeverage: 40 } }],
        time: Date.now() + ahead,
      };
    case "spotClearinghouseState":
      return { balances: [] };
    case "l2Book":
      return { coin: body.coin, time: Date.now() + ahead, levels: [Array.from({ length: 20 }, (_, i) => level(MID - 1 - i)), Array.from({ length: 20 }, (_, i) => level(MID + 1 + i))] };
    case "userAbstraction":
      return "default";
    case "userRateLimit":
      return { cumVlm: "0.0", nRequestsUsed: 100, nRequestsCap: 10_000, nRequestsSurplus: 0 };
    case "delegatorSummary":
      return { delegated: "10.0", undelegated: "100.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 };
    case "orderStatus":
      return { status: "unknownOid" };
    default:
      return [];
  }
}

const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

/** The page with a wallet and its key, trading open, BTC held at `pageLeverage` as the page last read it. */
export function stand(useTrading, useMarket, { pageLeverage }) {
  const position = { coin: "BTC", size: 0.01, entry: MID, value: 1_000, pnl: 0, liquidation: 50_000, margin: 1_000 / pageLeverage, leverage: { type: "cross", value: pageLeverage }, roe: 0, fundingPaid: 0 };
  const account = { accountValue: 100_000, withdrawable: 90_000, positions: [position], crossValue: 100_000, crossMaintenance: 10 };
  useMarket.setState({ coin: "BTC", known: { ...useMarket.getState().known, BTC: { szDecimals: 5 } }, mids: { ...useMarket.getState().mids, BTC: MID } });
  useTrading.setState({
    owner: OWNER,
    agent: { owner: OWNER, key: KEY, address: AGENT.address, validUntil: Date.now() + 86_400_000 },
    profile: { exists: true, mode: "standard", agents: [{ name: "RXN test", address: AGENT.address, validUntil: Date.now() + 86_400_000 }], builderApproved: null, takerRate: 0.00045, makerRate: 0.00015 },
    config: { open: true, builder: null, builderState: "OK", at: Date.now() },
    accounts: { "": account },
    account,
    busy: null,
    signing: null,
    note: null,
    working: {},
    pending: {},
  });
}
