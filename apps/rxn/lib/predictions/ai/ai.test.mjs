import { test } from "node:test";
import assert from "node:assert/strict";
import { predictAiModelOf, PredictAiModelError } from "./model.ts";
import { memoryPredictAiCache, memoryRateWindow, servePredictAiAsk, servePredictAiBrief, servePredictAiEvent } from "./serve.ts";
import { predictAiOffered, predictAiOn } from "./switch.ts";

const ORIGIN = "https://rxn.gg";
const post = (path, body, headers = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  });

const briefBody = {
  locale: "uk",
  lens: "all",
  totalMarkets: 18,
  totalVolume24h: 120_000,
  candidates: [
    {
      id: "o101",
      coin: "#1010",
      title: "BTC above $100,000?",
      cls: "crypto",
      sideLabel: "Yes",
      chance: 0.44,
      move1h: 3.2,
      move24h: 6.0,
      volume24h: 32_000,
      surge: 1.8,
      spreadCents: 1.5,
      passesUsd: 650,
      hoursLeft: 4,
      perpGapPts: -2.1,
      ladderEligible: true,
    },
  ],
};

const eventBody = {
  locale: "en",
  id: "o101",
  title: "BTC above $100,000?",
  cls: "crypto",
  sideLabel: "Yes",
  chance: 0.44,
  move1h: 3.2,
  move24h: 6.0,
  move7d: 10.0,
  volume24h: 32_000,
  spreadCents: 1.5,
  passesUsd: 650,
  hoursLeft: 4,
  stakeUsd: 100,
  payoutUsd: 227,
  exitLossPct: 2.1,
  perpCoin: "BTC",
  perpSpot: 99_200,
  perpTarget: 100_000,
  reachSharePct: 48,
  externalSource: null,
  ladderEligible: true,
  resolution: null,
};

const makeDeps = (overrides = {}) => ({
  on: true,
  onVercel: false,
  ready: true,
  model: predictAiModelOf({ RXN_AI_MODEL: "fake", RXN_AI_LOCAL: "1" }),
  window: memoryRateWindow(),
  cache: memoryPredictAiCache(),
  callerOf: () => "c1",
  netOf: () => "n1",
  ...overrides,
});

test("switch stays off unless explicitly enabled and fake model refuses Vercel", () => {
  assert.equal(predictAiOn({}), false);
  assert.equal(predictAiOn({ RXN_PREDICT_AI: "yes" }), false);
  assert.equal(predictAiOn({ RXN_PREDICT_AI: "on" }), true);
  assert.equal(predictAiOffered("off", { RXN_PREDICT_AI: "on" }), false);
  assert.equal(predictAiOffered("on", { RXN_PREDICT_AI: "on" }), true);
  assert.equal(predictAiModelOf({ RXN_AI_MODEL: "fake", RXN_AI_LOCAL: "1", VERCEL: "1" }), null);
});

test("gates: off -> 404, GET -> 405, foreign origin -> 403, restricted geo -> 451", async () => {
  const off = await servePredictAiBrief(post("/api/predictions/ai-brief", briefBody), makeDeps({ on: false }));
  assert.equal(off.status, 404);

  const getRes = await servePredictAiEvent(new Request(`${ORIGIN}/api/predictions/ai-event`, { method: "GET" }), makeDeps());
  assert.equal(getRes.status, 405);
  assert.equal(getRes.headers.get("allow"), "POST");

  const cross = await servePredictAiBrief(post("/api/predictions/ai-brief", briefBody, { origin: "https://evil.example" }), makeDeps());
  assert.equal(cross.status, 403);

  const geo = await servePredictAiEvent(post("/api/predictions/ai-event", eventBody, { "x-vercel-ip-country": "US" }), makeDeps({ onVercel: true }));
  assert.equal(geo.status, 451);
});

test("fake model returns clean structured brief + event research and caches repeat calls", async () => {
  let calls = 0;
  const base = predictAiModelOf({ RXN_AI_MODEL: "fake", RXN_AI_LOCAL: "1" });
  const deps = makeDeps({
    model: {
      analyzeBrief: async (req) => {
        calls += 1;
        return base.analyzeBrief(req);
      },
      analyzeEvent: async (req) => {
        calls += 1;
        return base.analyzeEvent(req);
      },
    },
  });

  const r1 = await servePredictAiBrief(post("/api/predictions/ai-brief", briefBody), deps);
  assert.equal(r1.status, 200);
  const j1 = await r1.json();
  assert.equal(j1.ok, true);
  assert.equal(j1.cached, false);
  assert.equal(j1.brief.picks.length, 1);

  const r2 = await servePredictAiBrief(post("/api/predictions/ai-brief", briefBody), deps);
  const j2 = await r2.json();
  assert.equal(j2.cached, true);
  assert.equal(calls, 1, "second call served from shared cache");

  const e1 = await servePredictAiEvent(post("/api/predictions/ai-event", eventBody), deps);
  assert.equal(e1.status, 200);
  const ej1 = await e1.json();
  assert.equal(ej1.ok, true);
  assert.equal(ej1.research.toolFit, "ladder_bot");
  assert.equal(calls, 2);
});

test("adviceIn compliance guard blocks investment advice or guaranteed profit phrasing", async () => {
  const deps = makeDeps({
    model: {
      analyzeBrief: async () => ({}),
      analyzeEvent: async () => ({
        toolFit: "direct_bet",
        simple: "You should buy now for guaranteed profit.",
        signal: "Strong signal.",
        liquidity: "Good liquidity.",
        strategy: "Direct bet.",
        risk: "Risk exists.",
      }),
    },
  });
  const res = await servePredictAiEvent(post("/api/predictions/ai-event", eventBody), deps);
  assert.equal(res.status, 502);
});

test("upstream model outage degrades cleanly to validated live quantitative engine summary", async () => {
  const deps = makeDeps({
    model: {
      analyzeBrief: async () => {
        throw new PredictAiModelError("anthropic_400_credit_balance", false, undefined, 400);
      },
      analyzeEvent: async () => {
        throw new PredictAiModelError("anthropic_529_overloaded", false, undefined, 529);
      },
    },
  });
  const bRes = await servePredictAiBrief(post("/api/predictions/ai-brief", briefBody), deps);
  assert.equal(bRes.status, 200);
  const bJson = await bRes.json();
  assert.equal(bJson.source, "engine");
  assert.equal(bJson.brief.picks.length, 1);

  const eRes = await servePredictAiEvent(post("/api/predictions/ai-event", eventBody), deps);
  assert.equal(eRes.status, 200);
  const eJson = await eRes.json();
  assert.equal(eJson.source, "engine");
  assert.equal(eJson.research.toolFit, "ladder_bot");
});

test("servePredictAiAsk answers workspace + event questions, caches cleanly, and degrades safely on advice/errors", async () => {
  const deps = makeDeps();
  const askBody = {
    locale: "uk",
    question: "Чи є зараз ринки про політику?",
    totalMarkets: 32,
    candidates: briefBody.candidates,
  };
  const r1 = await servePredictAiAsk(post("/api/predictions/ai-ask", askBody), deps);
  assert.equal(r1.status, 200);
  const j1 = await r1.json();
  assert.equal(j1.ok, true);
  assert.equal(j1.cached, false);
  assert.match(j1.reply.answer, /політич/i);
  assert.equal(j1.reply.picks.length, 1);

  const r2 = await servePredictAiAsk(post("/api/predictions/ai-ask", askBody), deps);
  const j2 = await r2.json();
  assert.equal(j2.cached, true);

  const evAsk = await servePredictAiAsk(
    post("/api/predictions/ai-ask", {
      locale: "en",
      question: "What does early exit cost?",
      totalMarkets: 32,
      focusEvent: eventBody,
      candidates: briefBody.candidates,
    }),
    deps,
  );
  assert.equal(evAsk.status, 200);
  const evJson = await evAsk.json();
  assert.match(evJson.reply.answer, /spread|exit/i);

  const adviceDeps = makeDeps({
    model: {
      analyzeBrief: async () => ({}),
      analyzeEvent: async () => ({}),
      analyzeAsk: async () => ({
        answer: "Buy now for guaranteed profit!",
        highlights: [],
        picks: [],
        followUps: [],
        caution: "None",
      }),
    },
  });
  const safeRes = await servePredictAiAsk(post("/api/predictions/ai-ask", askBody), adviceDeps);
  assert.equal(safeRes.status, 200);
  const safeJson = await safeRes.json();
  assert.equal(safeJson.source, "engine", "advice violation falls back cleanly to engine");
});
