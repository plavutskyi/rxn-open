// A copy bound to its bot's author and the books of RXN's fee on it: which fills are the copy's, the sum, the author's
// share rounded down, the bounds of every figure, the claim the author would ride as a sub-builder, RXN's part of a paper fee.
import assert from "node:assert/strict";
import test from "node:test";

import { COPY_SHARE, copyAuthorClaim, copyBindingProblem, copyBooks, copyOwns, copyShare, rxnPartMicro, shareOfBinding } from "./copy-share.ts";
import { SHARE_WHOLE, sharesOf, unitsOfBps } from "./sub-builders.ts";

const AUTHOR = "0x00000000000000000000000000000000000a0001";
const START = Date.UTC(2026, 10, 20, 12);
const KEY = "a1b2c3";
const GRID = "0x72786e67726964";

const COPIER = "0x00000000000000000000000000000000000b0002";
const binding = (over = {}) => ({ version: 2, bot: "btc-range", author: AUTHOR, coin: "BTC", where: "live", account: COPIER, startedAt: START, stoppedAt: null, shareBps: 3_000, key: KEY, ...over });
const demo = (over = {}) => binding({ where: "demo", account: null, key: null, ...over });
const cloid = (key, rest = "0102030405") => `${GRID}${key}${rest}00`;

test("a binding is kept only whole: every field says what it must", () => {
  assert.equal(copyBindingProblem(binding()), null);
  assert.equal(copyBindingProblem(demo({ author: null, shareBps: 0 })), null);
  assert.equal(copyBindingProblem(binding({ version: 1 })), "VERSION");
  assert.equal(copyBindingProblem(binding({ account: null })), "ACCOUNT", "a copy with real money names the account it runs on");
  assert.equal(copyBindingProblem(binding({ account: COPIER.toUpperCase().replace("0X", "0x") })), "ACCOUNT");
  assert.equal(copyBindingProblem(demo({ account: COPIER })), "ACCOUNT", "Demo runs on no account");
  assert.equal(copyBindingProblem(demo({ key: KEY })), "KEY", "Demo has no grid key on the venue");
  assert.equal(copyBindingProblem(binding({ bot: "" })), "BOT");
  assert.equal(copyBindingProblem(binding({ bot: "Upper" })), "BOT");
  assert.equal(copyBindingProblem(binding({ bot: "-dash" })), "BOT");
  assert.equal(copyBindingProblem(binding({ author: AUTHOR.toUpperCase().replace("0X", "0x") })), "AUTHOR", "lower case only");
  assert.equal(copyBindingProblem(binding({ author: "0x1234" })), "AUTHOR");
  assert.equal(copyBindingProblem(binding({ coin: "" })), "COIN");
  assert.equal(copyBindingProblem(binding({ where: "paper" })), "WHERE");
  assert.equal(copyBindingProblem(binding({ startedAt: 0 })), "TIME");
  assert.equal(copyBindingProblem(binding({ startedAt: 1.5 })), "TIME");
  assert.equal(copyBindingProblem(binding({ stoppedAt: START - 1 })), "TIME");
  assert.equal(copyBindingProblem(binding({ stoppedAt: START })), null, "a copy may stop at the moment it started");
  assert.equal(copyBindingProblem(binding({ shareBps: -1 })), "SHARE");
  assert.equal(copyBindingProblem(binding({ shareBps: 10_001 })), "SHARE");
  assert.equal(copyBindingProblem(binding({ shareBps: 10_000 })), "SHARE", "the builder always keeps a part: 9 999 at most");
  assert.equal(COPY_SHARE.maxBps, 9_999);
  assert.equal(copyBindingProblem(binding({ shareBps: 2.5 })), "SHARE");
  assert.equal(copyBindingProblem(binding({ shareBps: COPY_SHARE.maxBps })), null);
  assert.equal(copyBindingProblem(binding({ key: "A1B2C3" })), "KEY");
  assert.equal(copyBindingProblem(binding({ key: "a1b2" })), "KEY");
});

const at = (over) => ({ account: COPIER, ...over });

test("a fill is the copy's on its account and market, from its start to its stop, by its own orders — and never in Demo", () => {
  const b = binding({ stoppedAt: START + 1_000 });
  assert.equal(copyOwns(b, at({ coin: "BTC", time: START, cloid: cloid(KEY) })), true, "the start counts");
  assert.equal(copyOwns(b, at({ coin: "BTC", time: START + 1_000, cloid: cloid(KEY) })), true, "the stop counts");
  assert.equal(copyOwns(b, at({ coin: "BTC", time: START - 1, cloid: cloid(KEY) })), false);
  assert.equal(copyOwns(b, at({ coin: "BTC", time: START + 1_001, cloid: cloid(KEY) })), false);
  assert.equal(copyOwns(b, at({ coin: "ETH", time: START + 1, cloid: cloid(KEY) })), false);
  assert.equal(copyOwns(b, at({ coin: "BTC", time: START + 1, cloid: cloid("ffffff") })), false, "another grid's order");
  assert.equal(copyOwns(b, at({ coin: "BTC", time: START + 1, cloid: null })), false, "the person's own order");
  assert.equal(copyOwns(b, at({ coin: "BTC", time: START + 1, cloid: cloid(KEY).toUpperCase().replace("0X", "0x") })), true);
  /* Live with its key not known yet: nothing is counted on a guess. */
  assert.equal(copyOwns(binding({ key: null }), at({ coin: "BTC", time: START + 1, cloid: cloid(KEY) })), false);
  /* Another account's fill with the same key — never the copy's. */
  assert.equal(copyOwns(b, { account: "0x00000000000000000000000000000000000d0004", coin: "BTC", time: START + 1, cloid: cloid(KEY) }), false);
  /* Demo: paper is never one of the books' fills, whatever its market and time. */
  assert.equal(copyOwns(demo(), { account: "", coin: "BTC", time: START + 1 }), false);
});

test("the books: RXN's fee added up, the author's share of the sum rounded down, the rest RXN's", () => {
  assert.deepEqual(copyShare([{ rxnFeeMicro: 1_000_000 }, { rxnFeeMicro: 500_000 }], 3_000), { fills: 2, rxnFeeMicro: 1_500_000, authorMicro: 450_000, rxnKeepsMicro: 1_050_000 });
  /* Rounding is on the sum, down: three fees of a micro each at 30 % are 0.9 of a micro — nothing yet, and nothing lost. */
  assert.deepEqual(copyShare([{ rxnFeeMicro: 1 }, { rxnFeeMicro: 1 }, { rxnFeeMicro: 1 }], 3_000), { fills: 3, rxnFeeMicro: 3, authorMicro: 0, rxnKeepsMicro: 3 });
  assert.equal(copyShare([{ rxnFeeMicro: 7 }], 3_333).authorMicro, 2);
  assert.equal(copyShare([{ rxnFeeMicro: 9_999 }], 1).authorMicro, 0);
  assert.equal(copyShare([{ rxnFeeMicro: 10_000 }], 1).authorMicro, 1);
  /* The ends of the share: nothing, and all of RXN's fee. */
  assert.deepEqual(copyShare([{ rxnFeeMicro: 123_456 }], 0), { fills: 1, rxnFeeMicro: 123_456, authorMicro: 0, rxnKeepsMicro: 123_456 });
  assert.deepEqual(copyShare([{ rxnFeeMicro: 123_456 }], 9_999), { fills: 1, rxnFeeMicro: 123_456, authorMicro: 123_443, rxnKeepsMicro: 13 });
  assert.deepEqual(copyShare([], 3_000), { fills: 0, rxnFeeMicro: 0, authorMicro: 0, rxnKeepsMicro: 0 });
  /* A fee of nothing is a fill all the same. */
  assert.equal(copyShare([{ rxnFeeMicro: 0 }], 3_000).fills, 1);
});

test("the bounds: a share outside 0…9 999 whole bps, a fee that is not whole micro-USDC or below zero, a sum past a safe integer — refused, never rounded", () => {
  for (const bad of [-1, 10_000, 10_001, 2.5, Number.NaN, "3000", null]) assert.throws(() => copyShare([{ rxnFeeMicro: 1 }], bad), /whole bps/);
  for (const bad of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, "1", null, 2 ** 53]) assert.throws(() => copyShare([{ rxnFeeMicro: bad }], 3_000), /whole micro-USDC/);
  assert.throws(() => copyShare([{ rxnFeeMicro: Number.MAX_SAFE_INTEGER }, { rxnFeeMicro: 1 }], 3_000), /pass what a book can hold/);
  /* The largest sum a book holds still counts to the micro: no float in the product. */
  const big = copyShare([{ rxnFeeMicro: Number.MAX_SAFE_INTEGER }], 9_999);
  assert.equal(big.authorMicro, Number((BigInt(Number.MAX_SAFE_INTEGER) * 9_999n) / 10_000n));
  assert.equal(big.authorMicro + big.rxnKeepsMicro, Number.MAX_SAFE_INTEGER);
});

test("a copy's books count only its own fills on its account, at the share it started with; a bot of RXN's own pays nobody; Demo books nothing", () => {
  const fills = [
    at({ coin: "BTC", time: START + 10, cloid: cloid(KEY), rxnFeeMicro: 400_000 }),
    at({ coin: "BTC", time: START + 20, cloid: cloid(KEY, "0a0b0c0d0e"), rxnFeeMicro: 600_000 }),
    at({ coin: "BTC", time: START + 30, cloid: null, rxnFeeMicro: 900_000 }),
    at({ coin: "ETH", time: START + 40, cloid: cloid(KEY), rxnFeeMicro: 900_000 }),
    at({ coin: "BTC", time: START - 1, cloid: cloid(KEY), rxnFeeMicro: 900_000 }),
    /* The person's own grid on the same market under another key: theirs, not the copy's. */
    at({ coin: "BTC", time: START + 50, cloid: cloid("0f0e0d"), rxnFeeMicro: 900_000 }),
  ];
  assert.deepEqual(copyBooks(binding(), fills), { fills: 2, rxnFeeMicro: 1_000_000, authorMicro: 300_000, rxnKeepsMicro: 700_000 });
  assert.deepEqual(copyBooks(binding({ shareBps: 0 }), fills).authorMicro, 0, "nothing set, nothing paid");
  assert.equal(copyBooks(binding({ author: null }), fills).authorMicro, 0);
  assert.equal(shareOfBinding({ author: null, shareBps: 5_000 }), 0);
  assert.equal(shareOfBinding({ author: AUTHOR, shareBps: 5_000 }), 5_000);
  /* Demo is paper: the same fees book nothing — no share, no fill. */
  assert.deepEqual(copyBooks(demo(), fills), { fills: 0, rxnFeeMicro: 0, authorMicro: 0, rxnKeepsMicro: 0 });
  /* A binding that is not whole books nothing. */
  assert.equal(copyBooks(binding({ account: null }), fills).fills, 0);
});

test("the author's claim as a sub-builder: exact units of the share, nothing to claim at 0 or for RXN's own bot", () => {
  const claim = copyAuthorClaim(binding());
  assert.deepEqual(claim, { role: "author", address: AUTHOR, units: unitsOfBps(3_000), user: null });
  assert.equal(claim.units, 30_000);
  assert.equal(copyAuthorClaim(binding({ shareBps: COPY_SHARE.maxBps })).units, SHARE_WHOLE - 10);
  assert.equal(copyAuthorClaim(demo()), null, "Demo claims nothing");
  assert.equal(copyAuthorClaim(binding({ key: null })), null, "not bound to its grid yet: nothing claimed");
  assert.equal(copyAuthorClaim(binding({ shareBps: 0 })), null);
  assert.equal(copyAuthorClaim(binding({ author: null })), null);
  assert.equal(copyAuthorClaim(binding({ shareBps: 20_000 })), null, "a binding that is not whole claims nothing");
  assert.equal(copyAuthorClaim(binding(), true).user, true);
  /* The sub-builders' own module takes the claim as it is — and, with no ceiling set by the deployment, lets nothing ride:
     the rail stays off until a deployment names one. Under a ceiling, the author's share rides on the order. */
  const order = { account: "0x00000000000000000000000000000000000b0002", builder: "0x00000000000000000000000000000000000c0003", claims: [copyAuthorClaim(binding(), true)] };
  const off = sharesOf(order);
  assert.deepEqual(off.list, []);
  assert.equal(off.refused?.code, "CEILING");
  assert.deepEqual(sharesOf({ ...order, ceiling: 50_000 }).list, [{ b: AUTHOR, s: 30_000 }]);
  /* A copy on the author's own account claims nothing of its own fee. */
  assert.deepEqual(sharesOf({ ...order, account: AUTHOR, ceiling: 50_000 }).list, []);
});

test("RXN's part of a paper fee: the nearest pair of rates says it, rounded down, never more than the fee", () => {
  const pairs = [
    { total: 0.00025, rxn: 0.0001 },
    { total: 0.00065, rxn: 0.0002 },
  ];
  /* A grid line's fill: $1 000 at 2.5 bps — $0.25, of which RXN's 1 bp is $0.10. */
  assert.equal(rxnPartMicro(250_000, 1_000_000_000, pairs), 100_000);
  /* A close at the market: $1 000 at 6.5 bps — $0.65, of which RXN's 2 bps are $0.20. */
  assert.equal(rxnPartMicro(650_000, 1_000_000_000, pairs), 200_000);
  /* Slippage of a rate still finds its pair. */
  assert.equal(rxnPartMicro(260_000, 1_000_000_000, pairs), 104_000);
  assert.equal(rxnPartMicro(3, 10_000, pairs), 1, "rounded down");
  assert.equal(rxnPartMicro(0, 1_000_000, pairs), 0);
  assert.equal(rxnPartMicro(100, 0, pairs), 0);
  assert.equal(rxnPartMicro(-5, 1_000, pairs), 0);
  assert.equal(rxnPartMicro(1.5, 1_000, pairs), 0);
  assert.equal(rxnPartMicro(250, 1_000_000, []), 0);
  assert.equal(rxnPartMicro(250, 1_000_000, [{ total: 0.0001, rxn: 0.0002 }]), 0, "a pair whose part passes its total is no pair");
  assert.ok(rxnPartMicro(1_000, 1, [{ total: 0.0001, rxn: 0.0001 }]) <= 1_000);
});
