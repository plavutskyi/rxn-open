import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DICTIONARIES } from "../../i18n/messages/index.ts";
import { LIVE_LOCALES } from "../../i18n/config.ts";
import { agentsReading } from "../company/model.ts";
import { ROADMAP_LINES, roadmapMark, roadmapStage } from "../company/roadmap.ts";
import { AGENTS_FEATURE, agentsStateOf, featureAt, FEATURES } from "../docs/features.ts";
import { chapterOf } from "../docs/content/index.ts";
import { coinsFor } from "../../engine/bots/dca.ts";
import { ceilingProblem, dcaBudgetProblem, PRO, riskProblem } from "../../engine/agent-pro.ts";
import { DEMO_LEAGUE, leagueStart } from "../../engine/demo-league.ts";
import { regimeProblem } from "../../engine/regime.ts";
import { DEMO_AGENTS, DEMO_LISTINGS } from "./demo-agents.ts";
import { housePlanned } from "./house.ts";

/**
 * «AI agents» says one thing on the whole site: /status, /docs/agents and /roadmap read one state from one
 * source, the registry's `run-agent` (`lib/docs/features.ts` `agentsStateOf`). On 11.11 they said «Open», «Not switched
 * on yet» and «Building» at once. And the Demo league's agents: their rules are the plan's, within their own listings.
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const flagsWith = (on) => Object.fromEntries(FEATURES.filter((f) => f.flag).map((f) => [f.flag.name, on.includes(f.flag.name)]));
const DEPLOYMENTS = [[], ["trading"], ["trading", "agents"], ["trading", "agents", "agentMarket"], ["trading", "agents", "agentMarket", "agentPackage", "agentConnect"]];

test("one state of «AI agents» everywhere: the docs' «Run an agent», the status line and the roadmap's line read the same feature", () => {
  assert.equal(AGENTS_FEATURE, "run-agent");
  assert.equal(featureAt("agents", "run").id, AGENTS_FEATURE, "/docs/agents: the state beside «Run an agent»");
  const line = ROADMAP_LINES.find((l) => l.id === "agents");
  assert.deepEqual(line.features, [AGENTS_FEATURE], "/roadmap: its «AI agents» line stands for the same feature");
  for (const on of DEPLOYMENTS) {
    const flags = flagsWith(on);
    const state = agentsStateOf(flags);
    // /status: what RXN's server answered, in the registry's word — whether it said open, or nothing (a build without trading).
    for (const api of ["open", "off"]) {
      const said = agentsReading(api, state);
      assert.equal(said.registry, state, `${on.join("+") || "nothing"}: /status says ${state}`);
      assert.equal(said.state === "open", ["live", "early", "practice"].includes(state), "working only while the registry says it works");
    }
    // Only a fault or a pause /status saw itself stands instead of the word.
    for (const api of ["down", "reduce"]) assert.deepEqual(agentsReading(api, state), { state: api, registry: null });
    // /roadmap: Live only when the registry says live; early access beside a Building line says so in the same word.
    const stage = roadmapStage(line, flags);
    if (state === "live") assert.equal(stage, "live");
    else if (state === "planned") assert.equal(stage, "next");
    else assert.equal(stage, "building");
    assert.equal(roadmapMark("agents", flags), state === "early" || state === "practice" ? state : null);
  }
});

test("each page draws the one state: /status from the registry on the server, the board in its words; /roadmap with its mark", () => {
  const status = read("../../components/company/Status.tsx");
  assert.match(status, /agentsStateOf\(flagsOf\(process\.env\)\)/);
  assert.match(status, /registry: messagesOf\(locale\)\.docs\.states/, "the registry's words, never the board's own «Open»");
  const board = read("../../components/company/StatusBoard.tsx");
  assert.match(board, /agentsReading\(states\.agents, agents\)/);
  assert.doesNotMatch(board, /put\('agents', \{ state: states\.agents \}\)/, "never the server's «open» as the agents' state");
  assert.match(read("../../components/company/Roadmap.tsx"), /roadmapMark\(id, flags\)/);
  for (const locale of LIVE_LOCALES) for (const state of ["live", "early", "practice", "building", "planned"]) assert.ok(DICTIONARIES[locale].docs.states[state], `${locale}: ${state}`);
});

test("/docs/agents says no «Not switched on yet» over the market while «Run an agent» says its state: in every language", () => {
  for (const locale of LIVE_LOCALES) {
    const { chapter } = chapterOf(locale, "agents");
    const market = chapter.blocks.find((b) => b.when === "!agentMarket" && "note" in b);
    assert.ok(market, `${locale}: the market's note`);
    assert.equal(market.tone, "info", `${locale}: a note to know, never a box saying «off» beside a feature in early access`);
  }
});

test("the Demo league's agents run the plan's bots inside their own listings: markets, leverage, budget", () => {
  const shelf = new Map(housePlanned(Date.UTC(2026, 10, 11)).map((l) => [l.id, l]));
  for (const agent of DEMO_AGENTS) {
    const listing = shelf.get(agent.id);
    assert.ok(listing, `${agent.id}: on the house shelf with the arena`);
    assert.equal(listing.withdrawnAt, undefined, `${agent.id}: not withdrawn`);
    assert.deepEqual([...listing.markets].sort(), agent.markets.map((m) => m.coin).sort(), `${agent.id}: its markets`);
    assert.equal(listing.lossUsd, agent.budgetUsd, `${agent.id}: its budget is its listing's`);
    const lev = agent.bot.kind === "trend" || agent.bot.kind === "proTrend" ? agent.bot.leverage : 1;
    assert.ok(lev <= listing.maxLeverage, `${agent.id}: ${lev}× within ${listing.maxLeverage}×`);
    assert.ok(lev <= 3, "the plan's bots: at most 3×");
  }
  for (const l of DEMO_LISTINGS) assert.equal(l.mode, "practice", `${l.id}: places no order on anyone's account`);
  assert.deepEqual(DEMO_AGENTS.map((a) => a.id), ["trend-rider", "breakout-scout", "steady-stack", "range-keeper"]);
  assert.ok(DEMO_LEAGUE.start > DEMO_LEAGUE.before && leagueStart(DEMO_LEAGUE.start + 400 * 86_400_000) === DEMO_LEAGUE.start, "a record forward from its restart: the start never moves");
});

test("each of RXN's agents trades the professional's way — its risk, its regime, its budget, its ceiling", () => {
  for (const agent of DEMO_AGENTS) {
    const b = agent.bot;
    assert.notEqual(b.kind, "trend", `${agent.id}: no agent of the old league's rules`);
    assert.notEqual(b.kind, "dca", `${agent.id}: no agent of the old league's rules`);
    assert.equal(regimeProblem(b.regime), null, `${agent.id}: reads the market's regime`);
    assert.deepEqual(b.regime, DEMO_AGENTS[0].bot.regime, `${agent.id}: one regime for all`);
    assert.equal(ceilingProblem(agent.ceilingShare), null, `${agent.id}: a drawdown ceiling it withdraws itself at`);
    if (b.kind === "proTrend") assert.equal(riskProblem(b.riskShare), null, `${agent.id}: ${b.riskShare * 100}% of the budget a trade`);
    if (b.kind === "grid") assert.ok(b.riskShare * PRO.gridRiskTrades <= 0.05, `${agent.id}: a side's worst case within 5% of the budget`);
    if (b.kind === "proDca") {
      assert.equal(dcaBudgetProblem({ ...b, dipSteps: 0 }, agent.budgetUsd), null, `${agent.id}: its buys add up to its budget at most`);
      // Each buy raised to the lot costs a little more than its amount: the buy past the budget is never made (engine/agent-pro.ts).
      const raised = coinsFor(b.amountUsd, 80_000, 5) * 80_000;
      assert.ok(raised > b.amountUsd, "a buy is raised to the lot");
    }
  }
  // The old Steady Stack: $10 × 30 on a $100 budget.
  assert.equal(dcaBudgetProblem({ amountUsd: 10, buys: 30, dipSteps: 0 }, 100), "OVER_BUDGET");
});

test("the agents' pages never show «Run» while a run cannot start, and never a line with nothing to press", () => {
  const page = read("../../components/agents/AgentPage.tsx");
  assert.match(page, /const runs0 = open && AGENTS\.package !== null;/);
  // «Run this agent» only with the package published: the page's action comes from the one rule its card follows.
  assert.match(page, /const action = actionOf\(\{ runnable, trades: mode === 'trade', canRun: runs0, replay: replay !== null \}\);/);
  assert.match(read("./action.ts"), /if \(runnable && trades && canRun\) return \{ kind: 'run', hash: '#run' \};/);
  const run = read("../../components/agents/RunAgent.tsx");
  assert.match(run, /watch \? t\('run\.demoLead'\) : t\('run\.demoLeadPlain'\)/);
  assert.match(run, /href="#demo"/);
  const arena = read("../../components/agents/Arena.tsx");
  assert.match(arena, /runnableOf\(agents, id\) && AGENTS\.package !== null/);
  const agents = read("../../components/agents/Agents.tsx");
  assert.match(agents, /<details className=\{d\.folded\}>/, "withdrawn agents folded");
  // A withdrawn card never says «New» (quiet); one that withdrew itself keeps its replay — or says its candles are gone.
  // Only the withdrawn ones with a trade to show stand in the fold.
  assert.match(agents, /\{gone\.map\(\(card\) => cardOf\(card, null, true\)\)\}/);
  assert.match(agents, /place=\{place\} quiet=\{quiet\} replay=\{replayOf\(demo, card\.listing\.id\)\} gone=\{goneOf\(demo, card\.listing\.id\)\} canRun=\{canRun\} now=\{now\} \/>/);
  assert.match(agents, /const canRun = open && AGENTS\.package !== null;/, "a card's «Run» only while a run can start");
  assert.match(agents, /<Copy text=\{SETUP_SENTENCE\} \/>/, "«Connect your agent»: the sentence rxn.gg/agents.md answers");
});

test("a sparkline covers exactly the span its label says: the whole replay since the league's start, thinned, never its last few days", () => {
  const demo = read("../../components/agents/Demo.tsx");
  assert.doesNotMatch(demo, /curve\.slice\(/, "no cut of the curve under a label for the whole span");
  assert.match(demo, /export const sparkOf = \(replay: DemoReplay\) => thin\(replay\.curve, DEMO_LEAGUE\.spark\);/);
  assert.match(demo, /export const curveOf = \(replay: DemoReplay\) => thin\(replay\.curve, DEMO_LEAGUE\.curve\);/);
  assert.equal(demo.match(/<Curve points=\{sparkOf\((r|replay)\)\} label=\{t\('demo\.curve', \{ day: dayOf\((r|replay)\.from, f\) \}\)\} small hold=\{holdOf\((r|replay), DEMO_LEAGUE\.spark\)\} \/>/g)?.length, 2, "the board's and the card's: one span, one label — holding over the same span");
  assert.match(demo, /<Curve points=\{curveOf\(replay\)\} label=\{t\('demo\.curve', \{ day \}\)\}/, "the agent's page: the same span");
  // «Last traded» against the time the page is drawn, not the hour the league was read.
  assert.doesNotMatch(demo, /lastOf\(r, league\.at/);
  for (const locale of LIVE_LOCALES) {
    const words = DICTIONARIES[locale].arena.demo;
    for (const key of ["curve", "result", "cardLabel"]) assert.match(words[key], /\{day\}/, `${locale}: ${key} says the date it counts from`);
    assert.doesNotMatch(words.curve, /\{days\}/, `${locale}: never «over 30 days» for a replay since a date`);
    assert.match(words.since, /\{day\}.*\{through\}/s, `${locale}: Details say from when to when`);
  }
});

/** «Backtest» in each language the site speaks. */
const BACKTEST = /backtest|бектест|бэктест|バックテスト|백테스트|回测|geriye dönük test/i;
const textOf = (blocks) => JSON.stringify(blocks);
/** Every string in a chapter's blocks, however deep. */
const stringsOf = (value) => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(stringsOf) : []);

test("no line over the replay's numbers says «real trades, never a backtest», «every order as it filled» or «Run this agent from any row» — in every language", () => {
  for (const locale of LIVE_LOCALES) {
    const { agents, arena } = DICTIONARIES[locale];
    const demoWord = arena.demo.badge.split(" · ")[0];
    assert.doesNotMatch(agents.market.termLiveLine, BACKTEST, `${locale}: the line over the cards`);
    assert.ok(agents.market.termLiveLine.includes(demoWord), `${locale}: it names Demo for what it is — «${agents.market.termLiveLine}»`);
    for (const key of ["line", "plain"]) {
      assert.ok(arena.band[key].includes(demoWord), `${locale}: the arena's line says what Demo is — «${arena.band[key]}»`);
      assert.doesNotMatch(arena.band[key], /as it filled/i);
    }
    for (const key of ["detailsThrough", "detailsResults"]) assert.doesNotMatch(agents.agent[key], BACKTEST, `${locale}: ${key}, under the replay on an agent's page`);
    const market = chapterOf(locale, "agents").chapter.blocks;
    const first = market[market.findIndex((b) => b.id === "market") + 1];
    assert.doesNotMatch(first.p, BACKTEST, `${locale}: /docs/agents, the market's first paragraph`);
    const ranking = market.find((b) => "more" in b && b.body?.some((x) => typeof x.p === "string" && x.p.includes("{agentRankTrades}")));
    assert.ok(ranking, `${locale}: /docs/agents has its «Modes, and how the ranking works»`);
    assert.doesNotMatch(textOf(ranking.body), BACKTEST, `${locale}: /docs/agents, «${ranking.more}» — a Demo replay is said for what it is`);
    const arenaDocs = chapterOf(locale, "arena").chapter.blocks;
    assert.doesNotMatch(arenaDocs.find((b) => "caption" in b).caption, BACKTEST, `${locale}: /docs/arena's caption over a Demo league that is a replay`);
    const row = stringsOf(arenaDocs).find((line) => line.includes("(/docs/agents#run)"));
    assert.ok(row && !row.startsWith(`**${agents.agent.run}**`), `${locale}: no «Run this agent — from any row» while a row says Open — «${row?.slice(0, 60)}»`);
    assert.doesNotMatch(textOf(arenaDocs), /\{demoDays\} (days|днів|дней) (back|тому|назад)/, `${locale}: no «starts 30 days back»`);
  }
  for (const text of [JSON.stringify(DICTIONARIES.en.agents), JSON.stringify(DICTIONARIES.en.arena)]) {
    assert.doesNotMatch(text, /never a backtest|as it filled|ranked by real trades/i);
  }
});

test("a Demo card says no «0 runs · 0 days old» beside a replay weeks long; «Connect» never breaks the address inside a word", () => {
  const card = read("../../components/agents/AgentCard.tsx");
  assert.doesNotMatch(card, /card\.age/);
  assert.match(card, /runs > 0 \? t\('card\.runs', \{ n: runs \}\) : null/);
  for (const locale of LIVE_LOCALES) assert.equal(DICTIONARIES[locale].agents.card.age, undefined, `${locale}: no age line left`);
  // Measured on a 390 phone: at most three lines in every language — about 120 letters, 75 in
  // Korean, 60 in Japanese and Chinese.
  const most = { ja: 60, zh: 60, ko: 75 };
  for (const locale of LIVE_LOCALES) {
    const line = DICTIONARIES[locale].agents.market.connectLine;
    assert.ok(line.length <= (most[locale] ?? 120), `${locale}: «Connect» runs ${line.length} letters`);
  }
  const css = read("../../components/agents/demo.module.css");
  assert.doesNotMatch(css, /overflow-wrap: anywhere/, "the sentence breaks at its spaces only");
  assert.match(read("../../components/agents/Agents.tsx"), /<div className=\{d\.sentence\}>\s*<Copy text=\{SETUP_SENTENCE\} \/>/);
});
