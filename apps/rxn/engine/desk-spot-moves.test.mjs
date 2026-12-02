import assert from "node:assert/strict";
import test from "node:test";

import * as desk from "./desk-risk.ts";

/**
 * Spot's day and the coins that left or came with no trade. What was held at the start was told from what is
 * held now with today's trades undone — so any other change of a balance counted as the day's result: 66.6 HYPE bought
 * for $1 998 and sent to HyperEVM read as a loss of $1 998, the desk stopped for the day; a bag of 100 HYPE held since
 * midnight, down from $36 to $30, read as a day of −$600 — sent to HyperEVM or staked, as nothing, the desk open again.
 * A move with no trade now counts as a sale or a buy at what the coins were worth: sent away is no loss, and no escape.
 */

const { liveSpotDay, spotDayResult, SPOT_DUST_USD } = desk;
const ME = "0x00000000000000000000000000000000000000aa";
const EVM = "0x2222222222222222222222222222222222222222";
const SUB = "0x00000000000000000000000000000000000000bb";
const PAIRS = [{ coin: "@107", baseToken: 150, base: "HYPE", quote: "USDC", mid: 30, canonical: true }];

/** Spot's day of the live account, as the desk counts it: HYPE held now, today's trades and moves, the bid now and the price at midnight. */
function dayOf(held, trades, moves, { bid = 30, start = 36 } = {}) {
  const live = liveSpotDay(held === 0 ? [] : [{ token: 150, coin: "HYPE", total: held }], PAIRS, trades, { bidOf: () => bid, priceOf: () => bid, startOf: () => start }, moves);
  return spotDayResult(live.coins, live.trades, live.moves ?? []);
}

const near = (actual, expected, why) => assert.ok(Math.abs(actual - expected) < 1e-6, `${why}: ${actual} ≠ ${expected}`);

test("66.6 HYPE bought for $1 998 and sent to HyperEVM: no loss — the desk stays open", () => {
  const bought = [{ coin: "@107", side: "buy", size: 66.6, price: 30, fee: 0 }];
  const sent = [{ time: 1, token: "HYPE", size: -66.6, usd: 1998 }];
  const day = dayOf(0, bought, sent);
  assert.deepEqual(day.unread, []);
  near(day.result, 0, "the old rule: −1998, the desk stopped all day");
});

test("a bag of 100 HYPE from midnight, $36 down to $30, sent to HyperEVM: still −$600 — moving it out does not open the desk", () => {
  near(dayOf(100, [], []).result, -600, "held");
  near(dayOf(0, [], [{ time: 1, token: "HYPE", size: -100, usd: 3000 }]).result, -600, "the old rule: 0 once the bag left spot");
  /* Staked: the ledger gives no worth — the coins at the price now. */
  near(dayOf(0, [], [{ time: 1, token: "HYPE", size: -100, usd: null }]).result, -600, "staked");
  /* Sent to a sub-account in part: what is left still counts at its price, what left at what it was worth. */
  near(dayOf(40, [], [{ time: 1, token: "HYPE:0x0d01dc56dcaaca66ad901c959b4011ec", size: -60, usd: 1800 }]).result, -600, "in part, named with its id");
});

test("coins that came in today are no gain: a bag brought back from HyperEVM counts from what it was worth then", () => {
  near(dayOf(50, [], [{ time: 1, token: "HYPE", size: 50, usd: 1600 }], { bid: 30, start: 36 }).result, -100, "came at $32, now $30");
});

test("a thin book: what the ledger says the coins were worth, at the middle, is said at the bid — away a while is no gain, a round trip nothing", () => {
  /* 0.16 HYPE held from midnight at 132; the bid 132, the middle 150 — the ledger says 0.16 × 150 = 24 as they left. */
  const thin = (held, moves) => {
    const live = liveSpotDay(held === 0 ? [] : [{ token: 150, coin: "HYPE", total: held }], PAIRS, [], { bidOf: () => 132, priceOf: () => 150, startOf: () => 132 }, moves);
    return spotDayResult(live.coins, live.trades, live.moves).result;
  };
  near(thin(0.16, []), 0, "held");
  const out = { time: 1, token: "HYPE", size: -0.16, usd: 24 };
  near(thin(0, [out]), 0, "the old rule: +2.88, the spread taken for a gain while the coins were away");
  near(thin(0.16, [out, { time: 2, token: "HYPE", size: 0.16, usd: 24 }]), 0, "sent and back: nothing");
});

test("dust and a token with no market never stop the desk; a price not read still does", () => {
  const dust = [{ coin: "@9", coins: 0.00004, bid: null, price: 2, start: null }];
  assert.deepEqual(spotDayResult(dust, []), { result: 0, unread: [] }, "worth less than a dollar: no price at midnight asked");
  assert.ok(SPOT_DUST_USD >= 1);
  const noMarket = [{ coin: "@9", coins: 120, bid: null, price: null, start: null }];
  assert.deepEqual(spotDayResult(noMarket, []), { result: 0, unread: [] }, "the old rule: a token with no book left the day unread for good");
  assert.deepEqual(spotDayResult([{ ...noMarket[0], stale: true }], []).unread, ["@9"], "a price too old to tell is not read, not nothing");
  const smallStart = [{ coin: "@9", coins: 0.3, bid: 2, start: null }];
  assert.deepEqual(spotDayResult(smallStart, []), { result: 0, unread: [] }, "a start of dust needs no price at midnight");
});

/* ------------------------------------------------------------------ the ledger's kinds, as Hyperliquid writes them -- */

const since = 1_000;
const row = (time, delta) => ({ time, hash: `0x${time.toString(16)}`, delta });

test("HYPE staked is a move out of spot, unstaked a move in — never a day not read until midnight", () => {
  const rows = [row(1_100, { type: "cStakingTransfer", token: "HYPE", amount: "100", isDeposit: true }), row(1_200, { type: "cStakingTransfer", token: "HYPE", amount: "40", isDeposit: false })];
  assert.deepEqual(desk.spotLedgerMoves(rows, ME, since), {
    moves: [
      { time: 1_100, token: "HYPE", size: -100, usd: null },
      { time: 1_200, token: "HYPE", size: 40, usd: null },
    ],
    unknown: [],
  }, "the old rule: { moves: [], unknown: ['HYPE'] } — the desk not read until midnight");
  /* The bag of 100 from midnight, $36 → $30, staked: still −$600, and read. */
  const staked = desk.spotLedgerMoves([rows[0]], ME, since);
  const live = liveSpotDay([], PAIRS, [], { bidOf: () => 30, priceOf: () => 30, startOf: () => 36 }, staked.moves, staked.unknown);
  assert.deepEqual(live.unread, []);
  near(spotDayResult(live.coins, live.trades, live.moves).result, -600, "staked");
});

test("every kind of the ledger has its way: transfers and sends by their dexes, lending, gas, genesis, rewards; dollars left out", () => {
  const rows = [
    row(900, { type: "spotTransfer", token: "HYPE", amount: "5", usdcValue: "150", user: ME, destination: EVM, fee: "0", nativeTokenFee: "0", nonce: 1, feeToken: "" }),
    row(1_100, { type: "spotTransfer", token: "HYPE", amount: "66.6", usdcValue: "1998", user: ME, destination: EVM, fee: "0", nativeTokenFee: "0", nonce: 2, feeToken: "" }),
    row(1_200, { type: "spotTransfer", token: "PURR", amount: "10", usdcValue: "2", user: SUB, destination: ME, fee: "0", nativeTokenFee: "0", nonce: 3, feeToken: "" }),
    row(1_300, { type: "send", token: "HYPE", amount: "2", usdcValue: "60", user: ME, destination: ME, sourceDex: "spot", destinationDex: "xyz", fee: "0", nativeTokenFee: "0", nonce: 4, feeToken: "" }),
    row(1_310, { type: "send", token: "HYPE", amount: "1", usdcValue: "30", user: ME, destination: SUB, sourceDex: "spot", destinationDex: "spot", fee: "1", nativeTokenFee: "0", nonce: 5, feeToken: "USDC" }),
    /* From a HIP-3 dex to another account: never in spot, no spot move. */
    row(1_320, { type: "send", token: "HYPE", amount: "3", usdcValue: "90", user: ME, destination: SUB, sourceDex: "xyz", destinationDex: "xyz", fee: "0", nativeTokenFee: "0", nonce: 6, feeToken: "" }),
    row(1_330, { type: "send", token: "USDC", amount: "100", usdcValue: "100", user: ME, destination: SUB, sourceDex: "spot", destinationDex: "spot", fee: "0", nativeTokenFee: "0", nonce: 7, feeToken: "" }),
    row(1_400, { type: "borrowLend", token: "HYPE", operation: "supply", amount: "4", interestAmount: "0" }),
    row(1_410, { type: "borrowLend", token: "HYPE", operation: "withdraw", amount: "1", interestAmount: "0.01" }),
    row(1_420, { type: "borrowLend", token: "USDC", operation: "borrow", amount: "50", interestAmount: "0" }),
    row(1_500, { type: "deployGasAuction", token: "HYPE", amount: "0.5" }),
    row(1_510, { type: "activateDexAbstraction", dex: "xyz", token: "USDC", amount: "1" }),
    row(1_520, { type: "spotGenesis", token: "PURR", amount: "7" }),
    row(1_530, { type: "rewardsClaim", amount: "0.2", token: "HYPE" }),
    row(1_600, { type: "accountClassTransfer", usdc: "50", toPerp: true }),
    row(1_610, { type: "deposit", usdc: "500" }),
    row(1_620, { type: "withdraw", usdc: "10", nonce: 8, fee: "1" }),
    row(1_630, { type: "internalTransfer", usdc: "5", user: ME, destination: SUB, fee: "0" }),
    row(1_640, { type: "subAccountTransfer", usdc: "5", user: ME, destination: SUB }),
    row(1_650, { type: "vaultDeposit", vault: SUB, usdc: "5" }),
    row(1_660, { type: "liquidation", liquidatedNtlPos: "10", accountValue: "1", leverageType: "Cross", liquidatedPositions: [] }),
  ];
  assert.deepEqual(desk.spotLedgerMoves(rows, ME.toUpperCase(), since), {
    moves: [
      { time: 1_100, token: "HYPE", size: -66.6, usd: 1998 },
      { time: 1_200, token: "PURR", size: 10, usd: 2 },
      { time: 1_300, token: "HYPE", size: -2, usd: 60 },
      { time: 1_310, token: "HYPE", size: -1, usd: 30 },
      { time: 1_400, token: "HYPE", size: -4, usd: null },
      { time: 1_410, token: "HYPE", size: 1, usd: null },
      { time: 1_500, token: "HYPE", size: -0.5, usd: null },
      { time: 1_520, token: "PURR", size: 7, usd: null },
      { time: 1_530, token: "HYPE", size: 0.2, usd: null },
    ],
    unknown: [],
  });
  assert.deepEqual(desk.spotLedgerMoves([...rows, row(1_900, { type: "somethingNew", token: "HYPE", amount: "4" })], ME, since).unknown, ["HYPE"], "a kind not known here that names a token: its way cannot be told");
  assert.equal(desk.spotLedgerMoves({ error: "x" }, ME, since), null);
});

test("a row later than the balances read is left for the next read: the balances do not hold it yet", () => {
  const rows = [row(1_100, { type: "cStakingTransfer", token: "HYPE", amount: "100", isDeposit: true })];
  assert.deepEqual(desk.spotLedgerMoves(rows, ME, since, 1_050).moves, [], "staked after the balances were read: they still show the bag");
  assert.equal(desk.spotLedgerMoves(rows, ME, since, 1_100).moves.length, 1);
});

test("the ledger's pages: a full page of 500 asks the next from its last row's time, and the rows of that moment count once", () => {
  assert.equal(desk.LEDGER_PAGE, 500, "the old rule: 2000 — an answer cut at 500 looked whole, and moves were lost");
  const page = Array.from({ length: 500 }, (_, i) => row(since + i, { type: "deposit", usdc: "1" }));
  assert.equal(desk.ledgerNextPage(page), since + 499);
  assert.equal(desk.ledgerNextPage(page.slice(0, 499)), null);
  const next = [page[499], row(since + 600, { type: "cStakingTransfer", token: "HYPE", amount: "1", isDeposit: true })];
  const rows = desk.ledgerRows([page, next]);
  assert.equal(rows.length, 501);
  assert.equal(desk.spotLedgerMoves(rows, ME, since).moves.length, 1);
  assert.equal(desk.ledgerRows([page, { error: "x" }]), null);
});

test("dust or spam sent in on a token with no market never stops the desk — anyone could send it", () => {
  /* 1000 of a dead token sent in, worth $0.5 by the ledger: no bid, no middle. */
  const spam = [{ coin: "@999", coins: 1000, bid: null, price: null, start: null }];
  assert.deepEqual(spotDayResult(spam, [], [{ coin: "@999", size: 1000, usd: 0.5 }]), { result: 0, unread: [] }, "the old rule: unread ['@999'] — a stranger's dust stopped the desk");
  assert.deepEqual(spotDayResult([{ ...spam[0], coins: 0 }], [], [{ coin: "@999", size: -1000, usd: null }]), { result: 0, unread: [] }, "sent away, no market: nothing to tell");
  assert.deepEqual(spotDayResult([{ ...spam[0], stale: true }], [], [{ coin: "@999", size: 1000, usd: 0.5 }]).unread, ["@999"], "a price not read is still not read");
  assert.deepEqual(spotDayResult([{ ...spam[0], coins: 0 }], [{ coin: "@999", side: "sell", size: 10, price: 1, fee: 0 }]).unread, ["@999"], "traded today, no market now and no price at midnight: not read");
});

test("a kind not known that names no token is not «nothing moved»: spot's day is not read", () => {
  const read = desk.spotLedgerMoves([row(1_100, { type: "somethingNew", amount: "1" })], ME, since);
  assert.deepEqual(read.unknown, ["?somethingNew"], "the old rule: skipped without a word");
  const live = liveSpotDay([], PAIRS, [], { bidOf: () => 30, priceOf: () => 30, startOf: () => 36 }, read.moves, read.unknown);
  assert.deepEqual(live.unread, ["?somethingNew"]);
});

test("a reader of the day keeps only rows that may move a spot token: dollars by the thousand fill nothing", () => {
  assert.equal(desk.ledgerKeeps(row(1, { type: "spotTransfer", token: "USDC", amount: "0.00000001", usdcValue: "0", user: SUB, destination: ME })), false);
  assert.equal(desk.ledgerKeeps(row(1, { type: "deposit", usdc: "5" })), false);
  assert.equal(desk.ledgerKeeps(row(1, { type: "cStakingTransfer", token: "HYPE", amount: "1", isDeposit: true })), true);
  assert.equal(desk.ledgerKeeps(row(1, { type: "somethingNew" })), true, "not known: kept, told when counted");
});

test("the room a closing step has toward nothing: the position less every resting order of its side", () => {
  assert.equal(desk.deskExitRoom({ side: "sell", position: 10, resting: 6 }), 4);
  assert.equal(desk.deskExitRoom({ side: "sell", position: 10, resting: 12 }), 0);
  assert.equal(desk.deskExitRoom({ side: "buy", position: -3, resting: 0 }), 3);
  assert.equal(desk.deskExitRoom({ side: "buy", position: 10, resting: 0 }), 0, "the side that adds");
  assert.equal(desk.deskExitRoom({ side: "sell", position: 0, resting: 0 }), 0, "nothing held");
});
