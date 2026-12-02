/**
 * The trader journal's part in /docs/portfolio, held against the code it describes, in every language: «The
 * week» names the engine's own figures and the page's own words, and says of the plans' verdict what
 * `planVerdictSettled` does — a plan broken by its size never makes the week wait, yet while any planned trade of the
 * week still waits for its funding, the week's verdict waits whole, those broken by size included. «What is not
 * counted» names the journal's own reach.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { LOCALES } from "../i18n/config.ts";
import { DICTIONARIES } from "../i18n/messages/index.ts";
import { PLAN } from "../engine/plan.ts";
import { chapterOf } from "../lib/docs/content/index.ts";
import { planVerdictSettled, verdictWaits } from "../lib/portfolio/journal-result.ts";
import { FILLS_SERVED, JOURNAL_DAYS } from "../lib/portfolio/trader-journal.ts";
import { plain } from "../lib/docs/text.ts";

/** The journal's list in a language: the part after its heading, the list in its «How it works». */
function journalList(locale) {
  const blocks = chapterOf(locale, "portfolio").chapter.blocks;
  const at = blocks.findIndex((b) => b.id === "trader-journal");
  assert.ok(at >= 0, `${locale}: the trader journal's part`);
  const more = blocks.slice(at + 1).find((b) => "more" in b);
  const list = more.body.find((b) => "ul" in b).ul;
  /* The same five lines in every language, in the English order: at the entry, the plan, the line, replay, the week, … */
  assert.equal(list.length, chapterOf("en", "portfolio").chapter.blocks.slice(at + 1).find((b) => "more" in b).body.find((b) => "ul" in b).ul.length, locale);
  return list.map(plain);
}

/** The words of the sentence each language used to say, true of one trade only: «does not wait». */
const ONE_TRADE = { en: /does not wait/, uk: /не чекає:/, ru: /не ждёт:/, es: /no espera:/, fr: /n’attend pas/, pt: /não espera:/, id: /tidak menunggu:/, tr: /beklemez:/, vi: /không phải chờ/, ja: /待ちません/, ko: /기다리지 않고/, zh: /无需等待/ };
/** The engine's figures as each language writes them: 1.5, or 1,5. */
const number = (n) => new RegExp(String(n).replace(".", "[.,]"));
const thousands = (n) => new RegExp(String(n).replace(/\B(?=(\d{3})+$)/, "[,. \\u00a0\\u202f]?"));

test("«The week» in /docs: the engine's figures and the page's own words, in every language", () => {
  assert.deepEqual(Object.keys(ONE_TRADE).sort(), [...LOCALES].sort());
  for (const locale of LOCALES) {
    const list = journalList(locale);
    const week = list[4];
    const mirror = DICTIONARIES[locale].journal.mirror;
    assert.match(week, number(PLAN.brokenLoss), `${locale}: a plan broken past ${PLAN.brokenLoss}× its risk`);
    assert.match(week, number(PLAN.reentryHours), `${locale}: Guard twice within ${PLAN.reentryHours} hours`);
    assert.ok(week.includes(mirror.broken), `${locale}: names «${mirror.broken}» as the page does`);
    assert.ok(week.includes(mirror.planPending), `${locale}: quotes «${mirror.planPending}» as the page says it`);
    assert.doesNotMatch(week, ONE_TRADE[locale], `${locale}: «does not wait» is true of one trade, not of the week`);
    const counted = list[5];
    assert.match(counted, thousands(FILLS_SERVED), `${locale}: the last ${FILLS_SERVED} fills Hyperliquid serves`);
    assert.match(counted, number(JOURNAL_DAYS), `${locale}: ${JOURNAL_DAYS} days`);
  }
  const en = journalList("en")[4];
  assert.match(en, /A plan broken by its size never makes the week wait/);
  assert.match(en, /for any planned trade of the week whose verdict it could turn/);
  assert.match(en, /those broken by size included/);
});

/* ------------------------------------------------- what the sentence says -- */

const HOUR = 3_600_000;
/** Thursday 12 Nov 2026, 14:20 UTC: a week of the device's clock at UTC. */
const NOW = Date.UTC(2026, 10, 12, 14, 20);
const plan = (size) => ({ size, lot: 0.001, riskUsd: 100 });
/** A closed perp trade of this week, a little down: broken by its size when it grew past its plan, else kept. */
const row = (id, planSize) => ({ entry: { plan: plan(planSize) }, trade: { id, coin: "BTC", openedAt: NOW - 3 * HOUR, closedAt: NOW - 2 * HOUR, size: 0.1, net: -10 } });
const none = new Set();

test("what «The week» says is what the code does: a size never makes the week wait, any other wait holds it whole", () => {
  const bySize = row("BTC:1", 0.05);
  const kept = row("BTC:2", 0.1);
  /* Broken by its size: no funding turns it, so it never waits — alone in the week, the verdict stands at once. */
  assert.equal(verdictWaits(bySize, none), false);
  assert.equal(planVerdictSettled([bySize], none, "reading", NOW, 0), true, "never makes the week wait");
  /* A kept plan whose funding is still loading could turn: it waits, and the week's verdict with it — the size's too. */
  assert.equal(verdictWaits(kept, none), true);
  assert.equal(planVerdictSettled([bySize, kept], none, "reading", NOW, 0), false, "one flag for the week: those broken by size wait with it");
  /* Its funding read: the week's verdict stands. */
  assert.equal(planVerdictSettled([bySize, kept], new Set(["BTC:2"]), "reading", NOW, 0), true);
  /* Funding no longer loading — read or not this visit — is no reason to wait. */
  assert.equal(planVerdictSettled([bySize, kept], none, "partial", NOW, 0), true);
});
