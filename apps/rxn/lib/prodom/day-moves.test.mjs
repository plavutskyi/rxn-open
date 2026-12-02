import assert from "node:assert/strict";
import test from "node:test";

import { dayMoves } from "./day-moves.ts";

/**
 * The live account's moves of spot with no trade, read from its ledger and told with its spot balances. The ledger was
 * read every 20 s and the balances every 30 s, each on its own: a transfer seen by one and not yet by the other read as
 * a loss or a gain for a while — a false day's loss. And an answer of 500 rows (the ledger's most for a span of time)
 * looked whole: moves past it were lost.
 */

const ME = "0x00000000000000000000000000000000000000aa";
const MIDNIGHT = Date.UTC(2026, 10, 24, 0, 0, 0);
const settle = () => new Promise((r) => setTimeout(r, 0));

function venue(answer) {
  const asked = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body);
    const json = answer(body);
    return { ok: json !== undefined, status: json === undefined ? 500 : 200, json: async () => json };
  };
  return asked;
}

const staked = (time, amount = "1") => ({ time, hash: `0x${time.toString(16)}`, delta: { type: "cStakingTransfer", token: "HYPE", amount, isDeposit: true } });
const deposit = (time) => ({ time, hash: `0x${time.toString(16)}`, delta: { type: "deposit", usdc: "1" } });

test("every page of the day is read: a full page of 500 asks the next from its last row's time", async () => {
  const first = Array.from({ length: 500 }, (_, i) => deposit(MIDNIGHT + i));
  const asked = venue((body) => (body.startTime === MIDNIGHT ? first : body.startTime === MIDNIGHT + 499 ? [first[499], staked(MIDNIGHT + 900)] : undefined));
  const balances = { key: "150:10", at: null };
  assert.equal(dayMoves(ME, MIDNIGHT, balances), null, "not read yet");
  await settle();
  await settle();
  await settle();
  assert.deepEqual(asked.map((b) => b.startTime), [MIDNIGHT, MIDNIGHT + 499]);
  assert.deepEqual(dayMoves(ME, MIDNIGHT, balances)?.moves, [{ time: MIDNIGHT + 900, token: "HYPE", size: -1, usd: null }], "the old rule: the second page never asked, the stake lost");
});

test("balances that changed since the ledger was asked wait for a read asked after them; a row later than the balances waits for theirs", async () => {
  const since = MIDNIGHT + 86_400_000;
  let rows = [staked(since + 100)];
  venue(() => rows);
  const before = { key: "150:10", at: since + 50 };
  dayMoves(ME, since, before);
  await settle();
  await settle();
  assert.deepEqual(dayMoves(ME, since, before)?.moves, [], "staked after the balances came (Hyperliquid's clock): they still show the bag");
  rows = [staked(since + 100), staked(since + 150)];
  assert.equal(dayMoves(ME, since, { key: "150:9", at: since + 200 }), "behind", "the old rule: the old ledger told with new balances — a false loss until it was read again; then not read at all");
  await settle();
  await settle();
  assert.equal(dayMoves(ME, since, { key: "150:9", at: since + 200 })?.moves.length, 2, "read again after the change: both, with the balances that hold them");
});

test("a ledger filled with dust of dollars never stops the desk: read on from its newest row, the dollars neither kept nor counted", async () => {
  const since = MIDNIGHT + 2 * 86_400_000;
  /* 4001 transfers of a hundred-millionth of a USDC from a stranger, then a stake of HYPE. */
  const dust = Array.from({ length: 4001 }, (_, i) => ({ time: since + i, hash: `0xd${i}`, delta: { type: "spotTransfer", token: "USDC", amount: "0.00000001", usdcValue: "0", user: "0x00000000000000000000000000000000000000bb", destination: ME, fee: "0", nativeTokenFee: "0", nonce: i, feeToken: "" } }));
  let rows = [...dust, staked(since + 5_000)];
  const asked = venue((body) => rows.filter((r) => r.time >= body.startTime).slice(0, 500));
  const balances = { key: "150:9", at: null };
  /* A clock of the test's own: a ledger longer than one read goes on every 30 s, never at once. */
  const realNow = Date.now;
  let clock = realNow();
  Date.now = () => clock;
  try {
    for (let i = 0; i < 40 && !Array.isArray(dayMoves(ME, since, balances)?.moves); i += 1) {
      await settle();
      await settle();
      if (i === 3) assert.equal(asked.length, 8, "the first read: 8 pages, then a wait — the venue's limit of requests kept");
      clock += 31_000;
    }
  } finally {
    Date.now = realNow;
  }
  assert.deepEqual(dayMoves(ME, since, balances)?.moves, [{ time: since + 5_000, token: "HYPE", size: -1, usd: null }], "the old rule: past 8 pages «ledger too long» — the day not read until midnight");
  assert.ok(asked.length >= 9, "every page read, over more than one read");
  /* Read as it grows: the next read asks from the newest row, never from midnight again. */
  rows = [...rows, staked(since + 6_000, "2")];
  const before = asked.length;
  dayMoves(ME, since, { key: "150:7", at: null });
  for (let i = 0; i < 10; i += 1) await settle();
  assert.equal(asked[before].startTime, since + 5_000, "from the newest row read");
  assert.equal(dayMoves(ME, since, { key: "150:7", at: null })?.moves.length, 2);
});

test("a full page of one moment of dollar dust is passed; one with a token among it marks the day not read", async () => {
  const since = MIDNIGHT + 3 * 86_400_000;
  const same = Array.from({ length: 500 }, (_, i) => ({ time: since + 10, hash: `0xs${i}`, delta: { type: "spotTransfer", token: "USDC", amount: "0.00000001", usdcValue: "0", user: "0x00000000000000000000000000000000000000bb", destination: ME, fee: "0", nativeTokenFee: "0", nonce: i, feeToken: "" } }));
  venue((body) => (body.startTime <= since + 10 ? same : [staked(since + 20)]));
  const balances = { key: "150:1", at: null };
  dayMoves(ME, since, balances);
  for (let i = 0; i < 6; i += 1) await settle();
  assert.deepEqual(dayMoves(ME, since, balances)?.moves, [{ time: since + 20, token: "HYPE", size: -1, usd: null }], "the old rule: «ledger stuck» — the day not read until midnight");
});

test("a token sent in by the thousand is kept summed once old: memory and the device's store stay small", async () => {
  const since = MIDNIGHT + 4 * 86_400_000;
  /* 1 200 transfers of a dead token, an hour before the newest row: summed into one move. */
  const junk = Array.from({ length: 1_200 }, (_, i) => ({ time: since + i, hash: `0xj${i}`, delta: { type: "spotTransfer", token: "JUNK", amount: "1", usdcValue: "0", user: "0x00000000000000000000000000000000000000bb", destination: ME, fee: "0", nativeTokenFee: "0", nonce: i, feeToken: "" } }));
  const rows = [...junk, staked(since + 3_600_000)];
  venue((body) => rows.filter((r) => r.time >= body.startTime).slice(0, 500));
  const balances = { key: "150:2", at: null };
  for (let i = 0; i < 10 && !Array.isArray(dayMoves(ME, since, balances)?.moves); i += 1) await settle();
  const moves = dayMoves(ME, since, balances)?.moves ?? [];
  assert.ok(moves.length <= 2, `the old rule: 1 201 rows kept and read at every look — ${moves.length}`);
  assert.deepEqual(moves.find((m) => m.token === "JUNK"), { time: since + 1_199, token: "JUNK", size: 1_200, usd: 0 }, "one sum: its coins and worth, its newest time");
  assert.ok(moves.some((m) => m.token === "HYPE" && m.size === -1), "the recent move as it is");
});

test("a row that cannot be read keeps the day unread at every read — never skipped on the next one as if read", async () => {
  const since = MIDNIGHT + 5 * 86_400_000;
  const bad = { time: since + 10, hash: "0xbad", delta: { type: "spotTransfer", token: "HYPE", amount: "not a number", usdcValue: "1", user: ME, destination: "0x00000000000000000000000000000000000000bb" } };
  venue(() => [bad]);
  const balances = { key: "150:3", at: null };
  const realNow = Date.now;
  let clock = realNow();
  Date.now = () => clock;
  try {
    for (let i = 0; i < 4; i += 1) {
      dayMoves(ME, since, balances);
      await settle();
      await settle();
      clock += 16_000;
    }
    assert.equal(dayMoves(ME, since, balances), null, "the old rule: the second read began past the row, and the day was told without it");
  } finally {
    Date.now = realNow;
  }
});
