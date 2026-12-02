import { test } from "node:test";
import assert from "node:assert/strict";
import {
  humanizePredictAiText,
  predictAskCacheKey,
  predictBriefCacheKey,
  predictEventCacheKey,
  sanitizePredictAskRequest,
  sanitizePredictBriefRequest,
  sanitizePredictEventRequest,
  validatePredictAiAsk,
  validatePredictAiBrief,
  validatePredictAiEvent,
} from "./outcome-ai.ts";

const sampleCandidate = {
  id: "o1234",
  coin: "#12340",
  title: "BTC above $100,000 at 18:00 UTC?",
  cls: "crypto",
  sideLabel: "Yes",
  chance: 0.42,
  move1h: 4.5,
  move24h: 8.1,
  volume24h: 45_000,
  surge: 2.3,
  spreadCents: 1.2,
  passesUsd: 800,
  hoursLeft: 3.5,
  perpGapPts: -3.2,
  ladderEligible: true,
};

test("sanitizePredictBriefRequest drops invalid items, deduplicates IDs, and normalizes locale/lens", () => {
  assert.equal(sanitizePredictBriefRequest(null), null);
  assert.equal(sanitizePredictBriefRequest({ candidates: [] }), null);
  const req = sanitizePredictBriefRequest({
    locale: "UK",
    lens: "moving",
    totalMarkets: 24,
    totalVolume24h: 250_000,
    candidates: [sampleCandidate, { ...sampleCandidate }, { id: "", title: "missing id" }],
  });
  assert.ok(req);
  assert.equal(req.locale, "uk");
  assert.equal(req.lens, "moving");
  assert.equal(req.candidates.length, 1);
  assert.equal(req.candidates[0].id, "o1234");
});

test("validatePredictAiBrief rejects hallucinated event IDs and accepts valid picks", () => {
  const req = sanitizePredictBriefRequest({
    locale: "en",
    lens: "all",
    totalMarkets: 10,
    totalVolume24h: 50_000,
    candidates: [sampleCandidate],
  });
  assert.ok(req);
  const bad = validatePredictAiBrief(
    {
      headline: "Test headline",
      regime: "active_flow",
      picks: [{ id: "o9999", title: "Fake", fit: "direct_bet", plain: "p", edge: "e", trap: "t" }],
      caution: "Watch spreads.",
    },
    req,
  );
  assert.equal(bad, null, "unlisted event IDs are rejected");

  const good = validatePredictAiBrief(
    {
      headline: "Clean flow in short crypto markets.",
      regime: "active_flow",
      picks: [{ id: "o1234", title: "BTC > $100k", fit: "ladder_bot", plain: "Yes priced at 42%.", edge: "Tight 1.2c spread.", trap: "Short time left." }],
      caution: "Avoid wide spreads.",
    },
    req,
  );
  assert.ok(good);
  assert.equal(good.picks.length, 1);
  assert.equal(good.picks[0].fit, "ladder_bot");
});

test("sanitizePredictEventRequest & validatePredictAiEvent validate complete 5-block output", () => {
  const req = sanitizePredictEventRequest({
    locale: "uk",
    id: "o1234",
    title: "BTC above $100,000?",
    cls: "crypto",
    sideLabel: "Yes",
    chance: 0.42,
    stakeUsd: 100,
    payoutUsd: 238,
    ladderEligible: true,
  });
  assert.ok(req);
  assert.equal(req.locale, "uk");
  assert.equal(validatePredictAiEvent({ toolFit: "direct_bet", simple: "only one field" }), null);
  const ok = validatePredictAiEvent({
    toolFit: "ladder_bot",
    simple: "Pays $1 per share if right, $0 if wrong.",
    signal: "42% chance now, +4.5 pts in 1h.",
    liquidity: "1.2c spread, exits cleanly.",
    strategy: "Short crypto market fits resting limit orders or Ladder Bot.",
    risk: "Full stake goes to $0 if wrong.",
  });
  assert.ok(ok);
  assert.equal(ok.toolFit, "ladder_bot");
});

test("cache keys bucket tiny odds jitter while distinguishing locales and stakes", () => {
  const reqA = sanitizePredictEventRequest({ locale: "en", id: "o1", title: "T", sideLabel: "Yes", chance: 0.421, stakeUsd: 50 });
  const reqB = sanitizePredictEventRequest({ locale: "en", id: "o1", title: "T", sideLabel: "Yes", chance: 0.422, stakeUsd: 80 });
  const reqC = sanitizePredictEventRequest({ locale: "uk", id: "o1", title: "T", sideLabel: "Yes", chance: 0.421, stakeUsd: 50 });
  assert.equal(predictEventCacheKey(reqA), predictEventCacheKey(reqB));
  assert.notEqual(predictEventCacheKey(reqA), predictEventCacheKey(reqC));

  const bA = sanitizePredictBriefRequest({ locale: "en", lens: "all", candidates: [sampleCandidate] });
  const bB = sanitizePredictBriefRequest({ locale: "en", lens: "moving", candidates: [sampleCandidate] });
  assert.notEqual(predictBriefCacheKey(bA), predictBriefCacheKey(bB));
});

test("humanizePredictAiText scrubs leaked internal enum tokens across locales", () => {
  assert.equal(
    humanizePredictAiText("Best mode here is watch_thin because the spread is wide.", "en"),
    "Best mode here is watch-only thin book because the spread is wide.",
  );
  assert.equal(
    humanizePredictAiText("Для цього ринку підходить `ladder_bot` або `watch_thin`.", "uk"),
    "Для цього ринку підходить Бот-драбина або тонкий стакан (спостереження).",
  );
  const scrubbed = validatePredictAiEvent(
    {
      toolFit: "watch_thin",
      simple: "Pays $1 if right.",
      signal: "Active flow.",
      liquidity: "Thin book.",
      strategy: "Treat this as watch_thin right now.",
      risk: "Full loss if wrong.",
    },
    "uk",
  );
  assert.ok(scrubbed);
  assert.equal(scrubbed.strategy.includes("watch_thin"), false);
  assert.equal(scrubbed.strategy.includes("тонкий стакан"), true);
});

test("sanitizePredictAskRequest & validatePredictAiAsk validate interactive copilot contract", () => {
  assert.equal(sanitizePredictAskRequest({ question: "a" }), null);
  const req = sanitizePredictAskRequest({
    locale: "uk",
    question: "Де зараз найвужчий спред?",
    totalMarkets: 42,
    candidates: [sampleCandidate],
  });
  assert.ok(req);
  assert.equal(req.locale, "uk");
  assert.equal(req.candidates.length, 1);

  const validated = validatePredictAiAsk(
    {
      answer: "Найвужчий спред у BTC, підходить ladder_bot.",
      highlights: ["Спред 1.2¢", "Глибина $800"],
      picks: [
        { id: "o1234", title: "BTC > $100k", fit: "ladder_bot", why: "Вузький спред і високий обсяг." },
        { id: "hallucinated", title: "Fake", fit: "direct_bet", why: "Should be dropped." },
      ],
      followUps: ["Скільки коштує ранній вихід?"],
      caution: "Лише аналітика, не порада.",
    },
    req,
  );
  assert.ok(validated);
  assert.equal(validated.answer.includes("ladder_bot"), false);
  assert.equal(validated.answer.includes("Бот-драбина"), true);
  assert.equal(validated.picks.length, 1);
  assert.equal(validated.picks[0].id, "o1234");
  assert.ok(predictAskCacheKey(req).startsWith("pa:uk:"));
});
