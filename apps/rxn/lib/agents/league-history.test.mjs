import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DEMO_LEAGUE } from "../../engine/demo-league.ts";
import { closedBefore } from "../../engine/league-history.ts";
import { demoLeagueReader, goneOf, HistoryGone, selfWithdrawal } from "./demo.ts";
import { signRoute } from "./http.ts";
import { leagueCronRoute } from "./league-cron.ts";
import { leagueHistoryReader, leagueSeries, recordLeague } from "./league-history.ts";
import { memoryLeagueStore, redisLeagueStore, runNoteOf } from "./league-store.ts";
import { memoryAgentStore } from "./store.ts";
import { HAS_REDIS, memoryRedis, realRedis } from "./test-redis.mjs";
import { memoryPartnerStore } from "../partners/store.ts";
import { checksum, recoverSigner } from "../partners/recover.ts";

/**
 * The Demo league's own history: the hourly job keeps every closed candle and funding row the league reads,
 * once; the board read from it, with Hyperliquid only for what was not kept, is the board Hyperliquid alone gives — and
 * stays so after Hyperliquid's last 5 000 candles no longer reach the league's start. Where a candle is truly gone, the
 * board and the market say so; a store that does not answer is never taken for that.
 */

const H = 3_600_000;
const T0 = Date.UTC(2026, 7, 1);
const HOURS = 9_700;
const COINS = { BTC: [11, 90_000], ETH: [23, 3_000], SOL: [37, 150] };

const round = (x) => Number(x.toPrecision(6));

/** An hourly path a coin takes: ten days up, ten flat, ten down, ten flat — so the agents trade, and lose too. */
function path(seed, base) {
  let x = seed >>> 0;
  const rnd = () => (x = (Math.imul(x, 1_664_525) + 1_013_904_223) >>> 0) / 2 ** 32;
  const out = [];
  let p = base;
  for (let i = 0; i < HOURS; i += 1) {
    const drift = [0.0012, 0, -0.0012, 0][Math.floor(i / 240) % 4];
    const o = p;
    const c = round(o * Math.exp(drift + 0.008 * (rnd() - 0.5)));
    const h = Math.max(o, c, round(Math.max(o, c) * (1 + 0.002 * rnd())));
    const l = Math.min(o, c, round(Math.min(o, c) * (1 - 0.002 * rnd())));
    out.push({ t: T0 + i * H, o, h, l, c });
    p = c;
  }
  return out;
}

const ONE = Object.fromEntries(Object.entries(COINS).map(([coin, [seed, base]]) => [coin, path(seed, base)]));
const FOUR = Object.fromEntries(
  Object.entries(ONE).map(([coin, bars]) => {
    const out = [];
    for (let i = 0; i + 4 <= bars.length; i += 4) {
      const g = bars.slice(i, i + 4);
      out.push({ t: g[0].t, o: g[0].o, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)), c: g[3].c });
    }
    return [coin, out];
  }),
);
// Hyperliquid settles funding a few milliseconds past each hour.
const FUNDING = Object.fromEntries(Object.keys(COINS).map((coin, k) => [coin, Array.from({ length: HOURS }, (_, i) => ({ t: T0 + i * H + 76, rate: 0.0000125 * (1 + Math.sin((i + 9 * k) / 50)) }))]));

/**
 * Hyperliquid's info API on those markets, at the clock's time: candles from `startTime` to `endTime`, 5 000 at most,
 * only its last 5 000 of a frame (`horizon`), the one still open among them — its close not yet its last; funding 500
 * rows at a time, since its first hour.
 */
function venue(clock, { horizon = true, down = false } = {}) {
  const asks = [];
  const read = async (body) => {
    asks.push(body);
    if (down) throw new Error("Hyperliquid answered 429");
    const now = clock.now;
    if (body.type === "fundingHistory") {
      return FUNDING[body.coin]
        .filter((r) => r.t >= body.startTime && r.t <= body.endTime && r.t <= now)
        .slice(0, 500)
        .map((r) => ({ coin: body.coin, fundingRate: String(r.rate), premium: "0", time: r.t }));
    }
    const { coin, interval, startTime, endTime } = body.req;
    const step = interval === "4h" ? 4 * H : H;
    const current = Math.floor(now / step) * step;
    const oldest = horizon ? current - 4_999 * step : Number.NEGATIVE_INFINITY;
    return (interval === "4h" ? FOUR : ONE)[coin]
      .filter((b) => b.t >= startTime && b.t <= endTime && b.t >= oldest && b.t <= current)
      .slice(0, 5_000)
      .map((b) => (b.t === current ? { ...b, c: round(b.o * 1.0007), h: Math.max(b.h, round(b.o * 1.0007)) } : b))
      .map((b) => ({ t: b.t, T: b.t + step - 1, s: coin, i: interval, o: String(b.o), c: String(b.c), h: String(b.h), l: String(b.l), v: "1", n: 1 }));
  };
  return { asks, read, candleAsks: () => asks.filter((a) => a.type === "candleSnapshot").length };
}

/** Each series as Hyperliquid has it, whole: what the job should keep. */
const truthOf = (s) => (s.kind === "funding" ? FUNDING[s.coin] : (s.frame === "4h" ? FOUR : ONE)[s.coin]);

/** A board from Hyperliquid alone, and one read from the history kept. */
const alone = async (clock, opts) => demoLeagueReader(venue(clock, opts).read)(clock.now, true);
const fromKept = async (clock, store, opts) => {
  const hl = venue(clock, opts);
  return { board: await demoLeagueReader(hl.read, async () => undefined, leagueHistoryReader(() => store))(clock.now, true), hl };
};

/** The job at each moment, in turn. */
async function runJob(store, moments, opts) {
  const clock = { now: 0 };
  const hl = venue(clock, opts);
  const runs = [];
  for (const at of moments) {
    clock.now = at;
    runs.push(await recordLeague(hl.read, store, at));
  }
  return { runs, hl };
}

const SERIES = leagueSeries();
const NOW = Date.UTC(2026, 11, 2, 14, 25);
// Six thousand hours into the league: Hyperliquid's last 5 000 hourly candles start long after it.
const LATER = DEMO_LEAGUE.start + 6_000 * H + 25 * 60_000;

describe("the job: closed rows only, each once", () => {
  it("keeps every series the league reads from its window's start — and nothing of a candle still open", async () => {
    assert.deepEqual(SERIES.map((s) => s.name), ["BTC:4h", "ETH:4h", "BTC:1h", "ETH:1h", "SOL:1h", "BTC:funding", "ETH:funding", "SOL:funding"]);
    const at = Date.UTC(2026, 10, 13, 14, 7);
    const store = memoryLeagueStore();
    const [first] = (await runJob(store, [at])).runs;
    assert.ok(first.every((r) => !r.error && r.asked === 1 && r.added > 0), JSON.stringify(first));
    const kept = store.dump();
    for (const s of SERIES) {
      const end = closedBefore(at, s.step);
      const rows = kept.get(s.name);
      assert.deepEqual(rows, truthOf(s).filter((r) => r.t >= s.from && r.t < end), `${s.name}: Hyperliquid's own rows, the closed ones`);
      assert.ok(rows.every((r) => s.kind === "funding" || r.t + s.step <= at - 60_000), `${s.name}: none still open`);
      assert.deepEqual((await store.spans()).get(s.name), { from: s.from, to: end, lost: null });
    }
    assert.equal(kept.get("BTC:1h").at(-1).t, Date.UTC(2026, 10, 13, 13), "13:00 closed at 14:00 and is kept; 14:00 is still open");
    assert.equal(kept.get("BTC:4h").at(-1).t, Date.UTC(2026, 10, 13, 8));
  });

  it("run again, it asks nothing and adds nothing; a run a minute after the hour waits for the candle to settle", async () => {
    const at = Date.UTC(2026, 10, 13, 14, 7);
    const store = memoryLeagueStore();
    const { runs, hl } = await runJob(store, [at, at, at + 30_000]);
    assert.equal(hl.asks.length, SERIES.length, "one ask a series, the first time only");
    for (const again of runs.slice(1)) assert.ok(again.every((r) => r.asked === 0 && r.added === 0 && !r.error));
    const early = await runJob(memoryLeagueStore(), [Date.UTC(2026, 10, 13, 14, 1)]);
    assert.equal(early.runs[0].find((r) => r.series === "BTC:1h").span.to, Date.UTC(2026, 10, 13, 13), "at 14:01 the 13:00 candle is not kept yet");
  });

  it("hourly for a week with a day missed: the next run fills the day from Hyperliquid, and every candle is there once", async () => {
    const moments = [];
    for (let t = Date.UTC(2026, 10, 13, 0, 7); t < Date.UTC(2026, 10, 20); t += H) if (t < Date.UTC(2026, 10, 16) || t >= Date.UTC(2026, 10, 17)) moments.push(t);
    const store = memoryLeagueStore();
    const { runs } = await runJob(store, moments);
    const gapRun = runs[moments.findIndex((t) => t >= Date.UTC(2026, 10, 17))];
    assert.equal(gapRun.find((r) => r.series === "BTC:1h").added, 25, "the day missed and the hour that closed: one ask");
    const kept = store.dump();
    const last = moments.at(-1);
    for (const s of SERIES) assert.deepEqual(kept.get(s.name), truthOf(s).filter((r) => r.t >= s.from && r.t < closedBefore(last, s.step)), s.name);
    assert.ok(runs.every((run) => run.every((r) => r.asked <= 1)), "never more than one ask a series a run");
  });

  it("a Hyperliquid that fails stops one run's series and none of the rest; the next run asks again from where each stood", async () => {
    const at = Date.UTC(2026, 10, 13, 14, 7);
    const store = memoryLeagueStore();
    const clock = { now: at };
    const hl = venue(clock);
    const read = (body) => (body.type === "candleSnapshot" && body.req.coin === "SOL" ? Promise.reject(new Error("Hyperliquid answered 429")) : hl.read(body));
    const first = await recordLeague(read, store, at);
    assert.match(first.find((r) => r.series === "SOL:1h").error, /429/);
    assert.ok(first.filter((r) => r.series !== "SOL:1h").every((r) => !r.error && r.added > 0));
    const second = await recordLeague(hl.read, store, at);
    assert.deepEqual(second.filter((r) => r.asked).map((r) => r.series), ["SOL:1h"]);
    assert.deepEqual(store.dump().get("SOL:1h"), ONE.SOL.filter((b) => b.t >= SERIES[4].from && b.t < closedBefore(at, H)));
  });
});

describe("the board from the history kept: the board Hyperliquid alone gives", () => {
  const stores = [
    ["in memory", async () => ({ store: memoryLeagueStore(), stop: () => undefined })],
    ["on Redis (Upstash's commands, in memory)", async () => ({ store: redisLeagueStore(memoryRedis().call, "rxn:agents:test:"), stop: () => undefined })],
  ];
  if (HAS_REDIS) {
    stores.push([
      "on a real Redis",
      async () => {
        const redis = await realRedis();
        return { store: redisLeagueStore(redis.call, "rxn:agents:test:"), stop: redis.stop };
      },
    ]);
  }
  for (const [name, make] of stores) {
    it(`${name}: kept days ago, kept this hour — the same board, and Hyperliquid not asked once all is kept`, async () => {
      const { store, stop } = await make();
      try {
        const clock = { now: NOW };
        const a = await alone(clock);
        assert.equal(a.replays.length, 4);
        assert.ok(a.replays.some((r) => r.orders > 0), "the agents traded: a board worth comparing");
        assert.deepEqual(a.gone, []);
        await runJob(store, [Date.UTC(2026, 10, 25, 9, 7)]);
        const days = await fromKept(clock, store);
        assert.deepEqual(days.board, a, "kept a week ago, the rest from Hyperliquid");
        assert.equal(days.hl.candleAsks(), 5, "one ask a candle series, for the rows after what was kept");
        await runJob(store, [NOW]);
        const hour = await fromKept(clock, store);
        assert.deepEqual(hour.board, a, "kept this hour");
        assert.equal(hour.hl.asks.length, 0, "Hyperliquid not asked at all");
      } finally {
        stop();
      }
    });
  }

  it("an instance reads only the new rows the next hour", async () => {
    const redis = memoryRedis();
    const store = redisLeagueStore(redis.call, "rxn:agents:test:");
    await runJob(store, [NOW]);
    const clock = { now: NOW };
    const history = leagueHistoryReader(() => store);
    const reader = demoLeagueReader(venue(clock).read, async () => undefined, history);
    await reader(NOW, true);
    const reads = () => redis.sent.filter((c) => c[0] === "ZRANGEBYSCORE").length;
    const first = reads();
    assert.equal(first, SERIES.length, "a cold instance: one read a series");
    await runJob(store, [NOW + H]);
    clock.now = NOW + H;
    const sentBefore = redis.sent.length;
    const next = await reader(NOW + H, true);
    assert.deepEqual(next, await alone({ now: NOW + H }));
    const asked = redis.sent.slice(sentBefore).filter((c) => c[0] === "ZRANGEBYSCORE");
    // The four-hour candles kept are the same an hour later: nothing to read of them.
    assert.deepEqual(asked.map((c) => c[1].replace("rxn:agents:test:league:", "")), ["BTC:1h", "ETH:1h", "SOL:1h", "BTC:funding", "ETH:funding", "SOL:funding"]);
    for (const c of asked) assert.ok(Number(c[2]) >= NOW - 2 * H, `${c[1]}: only the rows after those it had (${new Date(Number(c[2])).toISOString()})`);
  });
});

describe("past Hyperliquid's last 5 000 candles", () => {
  it("Hyperliquid alone no longer gives the hourly agents' start: they are gone from the board, and the market says why", async () => {
    const clock = { now: LATER };
    const g = await alone(clock);
    assert.deepEqual(g.replays.map((r) => r.agent), ["trend-rider"], "four-hour candles still reach back");
    assert.deepEqual(g.gone, ["breakout-scout", "steady-stack", "range-keeper"]);
    assert.ok(goneOf(g, "steady-stack") && !goneOf(g, "trend-rider"));
    await assert.rejects(selfWithdrawal("steady-stack", async () => g, true), HistoryGone);
    assert.equal((await selfWithdrawal("trend-rider", async () => g, true)).at, g.at);
  });

  it("kept by the job, run weekly: every agent on the board, as Hyperliquid would give it were it to give it all", async () => {
    const moments = [];
    for (let t = DEMO_LEAGUE.start + 7 * 60_000; t <= LATER; t += 7 * 24 * H) moments.push(t);
    moments.push(LATER);
    const store = memoryLeagueStore();
    const { runs } = await runJob(store, moments);
    assert.ok(runs.every((run) => run.every((r) => !r.error && r.span.lost === null)), "nothing lost");
    const clock = { now: LATER };
    const whole = await alone(clock, { horizon: false });
    assert.equal(whole.replays.length, 4);
    const { board, hl } = await fromKept(clock, store);
    assert.deepEqual(board, whole);
    assert.equal(hl.asks.length, 0);
    assert.equal((await selfWithdrawal("steady-stack", async () => board, true)).at, board.at);
  });

  it("a job that stopped for longer than Hyperliquid keeps: the stretch it missed is lost — the board says so, and never replays across it", async () => {
    const store = memoryLeagueStore();
    const { runs } = await runJob(store, [DEMO_LEAGUE.start + 7 * 60_000, LATER]);
    const last = runs.at(-1);
    assert.ok(last.find((r) => r.series === "BTC:1h").span.lost > DEMO_LEAGUE.start, "the hourly series: lost");
    assert.equal(last.find((r) => r.series === "BTC:4h").span.lost, null, "the four-hour one: still within");
    const { board } = await fromKept({ now: LATER }, store);
    assert.deepEqual(board.replays.map((r) => r.agent), ["trend-rider"]);
    assert.deepEqual(board.gone, ["breakout-scout", "steady-stack", "range-keeper"]);
  });
});

describe("a store that does not answer is never «gone»", () => {
  const failing = (store, what) => ({ ...store, [what]: async () => Promise.reject(new Error("redis: the connection was reset")) });

  it("before the horizon: Hyperliquid alone, the same board", async () => {
    const store = memoryLeagueStore();
    await runJob(store, [NOW]);
    const a = await alone({ now: NOW });
    for (const what of ["spans", "rows"]) assert.deepEqual((await fromKept({ now: NOW }, failing(store, what))).board, a, what);
  });

  it("past it: the league is not read this time — the board says «could not be read», the market «try again», never «gone»", async () => {
    const store = memoryLeagueStore();
    await runJob(store, [DEMO_LEAGUE.start + 7 * 60_000, ...Array.from({ length: 36 }, (_, i) => DEMO_LEAGUE.start + (i + 1) * 7 * 24 * H), LATER]);
    for (const what of ["spans", "rows"]) {
      const { board } = await fromKept({ now: LATER }, failing(store, what));
      assert.equal(board, null, `${what}: not read`);
      await assert.rejects(selfWithdrawal("steady-stack", async () => board, true), (e) => !(e instanceof HistoryGone));
    }
  });
});

describe("the job's route", () => {
  const at = Date.UTC(2026, 10, 13, 14, 7);
  const get = (auth) => new Request("https://rxn.gg/api/cron/league", { headers: auth ? { authorization: auth } : {} });
  const env = { CRON_SECRET: "s3cret" };

  it("closed without the secret, refused with a wrong one, nothing kept without a store", async () => {
    const hl = venue({ now: at });
    const deps = { store: memoryLeagueStore(), read: hl.read, now: at };
    assert.equal((await leagueCronRoute(get("Bearer s3cret"), deps, {})).status, 503);
    assert.equal((await leagueCronRoute(get("Bearer nope"), deps, env)).status, 401);
    assert.equal((await leagueCronRoute(get(null), deps, env)).status, 401);
    const lines = [];
    const none = await leagueCronRoute(get("Bearer s3cret"), { ...deps, store: null, log: (l) => lines.push(l) }, env);
    assert.deepEqual([none.status, (await none.json()).ran], [200, false]);
    assert.equal(hl.asks.length, 0, "nothing asked of Hyperliquid");
    // A 200 with no store is said in the log as such: never read as a run that kept the hour.
    assert.deepEqual(lines.map((l) => JSON.parse(l)), [{ job: "league", ran: false, why: "no store" }]);
    const refused = [];
    await leagueCronRoute(get("Bearer nope"), { ...deps, log: (l) => refused.push(l) }, env);
    assert.deepEqual(refused, [], "a refused call writes nothing: anyone can make one");
  });

  it("writes one line a run — ran, failed, rows added by series — and leaves the same word for the admin", async () => {
    const store = memoryLeagueStore();
    const lines = [];
    const ok = await leagueCronRoute(get("Bearer s3cret"), { store, read: venue({ now: at }).read, now: at, log: (l) => lines.push(l) }, env);
    const body = await ok.json();
    assert.equal(lines.length, 1);
    const line = JSON.parse(lines[0]);
    assert.deepEqual([line.job, line.ran, line.failed], ["league", true, 0]);
    assert.deepEqual(line.added, Object.fromEntries(body.series.map((s) => [s.series, s.added])));
    assert.ok(Object.values(line.added).every((n) => n > 0));
    const note = await store.lastRun();
    assert.deepEqual([note.at, note.ok], [at, true]);
    assert.match(note.said, /^BTC:4h \+\d+ · /);
    // The next hour adds what closed in it; a failed series is named in the line and in the note.
    const later = at + H;
    const failingLines = [];
    await leagueCronRoute(get("Bearer s3cret"), { store, read: async (b) => (b.type === "fundingHistory" ? Promise.reject(new Error("down")) : venue({ now: later }).read(b)), now: later, log: (l) => failingLines.push(l) }, env);
    const failed = JSON.parse(failingLines[0]);
    assert.deepEqual([failed.ran, failed.failed, Object.keys(failed.errors)], [true, 3, ["BTC:funding", "ETH:funding", "SOL:funding"]]);
    const bad = await store.lastRun();
    assert.deepEqual([bad.at, bad.ok], [later, false]);
    assert.match(bad.said, /failed BTC:funding, ETH:funding, SOL:funding$/);
  });

  it("keeps the admin's word on Redis for a while, and reads back only a whole one", async () => {
    const redis = memoryRedis();
    const store = redisLeagueStore(redis.call, "rxn:agents:test:");
    assert.equal(await store.lastRun(), null);
    await store.noteRun({ at: at, ok: true, said: "BTC:1h +1" });
    assert.deepEqual(await store.lastRun(), { at, ok: true, said: "BTC:1h +1" });
    assert.equal(runNoteOf("{"), null);
    assert.equal(runNoteOf(JSON.stringify({ at: "x", ok: true, said: "" })), null);
  });

  it("runs the job and says what it kept; a series that failed makes it 500, and the next run catches up", async () => {
    const store = memoryLeagueStore();
    const hl = venue({ now: at });
    const ok = await leagueCronRoute(get("Bearer s3cret"), { store, read: hl.read, now: at }, env);
    const body = await ok.json();
    assert.equal(ok.status, 200);
    assert.equal(body.failed, 0);
    assert.deepEqual(body.series.map((s) => s.series), SERIES.map((s) => s.name));
    assert.ok(body.series.every((s) => s.added > 0));
    assert.equal(ok.headers.get("cache-control"), "no-store");
    const later = at + H;
    const failing = await leagueCronRoute(get("Bearer s3cret"), { store, read: async (b) => (b.type === "fundingHistory" ? Promise.reject(new Error("down")) : venue({ now: later }).read(b)), now: later }, env);
    const said = await failing.json();
    assert.deepEqual([failing.status, said.failed], [500, 3]);
    const again = await (await leagueCronRoute(get("Bearer s3cret"), { store, read: venue({ now: later }).read, now: later }, env)).json();
    assert.deepEqual(again.series.filter((s) => s.asked).map((s) => s.series), ["BTC:funding", "ETH:funding", "SOL:funding"]);
  });
});

describe("the market when an agent's candles are gone", () => {
  const NOW_RUN = Date.parse("2026-11-20T12:00:00Z");
  const HOUR = Math.floor(NOW_RUN / H) * H;
  const post = (body) => new Request("https://rxn.gg/api/agents", { method: "POST", headers: { "content-type": "application/json", "content-length": String(JSON.stringify(body).length), "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) });
  // Trend Rider takes runs on a person's account; the league's word on it is what the test gives.
  const prepare = (d) => signRoute(d, post({ step: "prepare", kind: "run", agent: "trend-rider", lossUsd: 50, days: 7, address: "0x" + "a".repeat(40) }));
  const deps = (over = {}) => ({ store: memoryAgentStore(), partners: memoryPartnerStore(), open: true, recover: recoverSigner, checksum, now: NOW_RUN, onVercel: false, ...over });

  it("takes no new run and says why — no «try again»: no read later will tell", async () => {
    const d = deps({ selfWithdrawal: async (id) => Promise.reject(new HistoryGone(id)) });
    const res = await prepare(d);
    const body = await res.json();
    assert.deepEqual([res.status, body.code, body.message], [409, "history", undefined]);
    assert.match(body.error, /no longer has every candle/);
    assert.doesNotMatch(body.error, /try again/i);
    // A league that could not be read just now still says «try again».
    const unread = await (await prepare(deps({ selfWithdrawal: async () => Promise.reject(new Error("league not read")) }))).json();
    assert.deepEqual([unread.code, /Try again in a few minutes/.test(unread.error)], ["league", true]);
  });

  it("a word kept within three hours still stands for it, as for a league not read", async () => {
    const store = memoryAgentStore();
    await store.keepSelfChecked("trend-rider", HOUR - H);
    const res = await prepare(deps({ store, selfWithdrawal: async (id) => Promise.reject(new HistoryGone(id)) }));
    assert.equal(res.status, 200, await res.clone().text());
    const old = memoryAgentStore();
    await old.keepSelfChecked("trend-rider", HOUR - 4 * H);
    assert.equal((await (await prepare(deps({ store: old, selfWithdrawal: async (id) => Promise.reject(new HistoryGone(id)) }))).json()).code, "history");
  });
});
