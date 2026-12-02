import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { sourceFiles, specifiersOf } from "./guard.mjs";

/**
 * Shadow — the guard of its acceptance, on the code as written: in shadow not one request reaches
 * Hyperliquid's `/exchange`. The shadow's modules reach no signer, no key, no venue's way to send, and read Hyperliquid
 * only through `/info`; the run itself is proved on the paper book with every request recorded (`lib/pilot/shadow.test.mjs`).
 * Its results reach neither an agent's passport nor the arena's Live league: those read Hyperliquid's fills, and none of
 * their code reads a shadow. «Go live» signs nothing itself: the person's wallet does, as for any live run.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
/** A file's code without its comments: the words of a comment are no request. */
const code = (path) => read(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const rel = (file) => relative(ROOT, file).split(sep).join("/");
const SHADOW = ["lib/pilot/shadow.ts", "lib/pilot/shadow-venue.ts", "lib/pilot/shadow-store.ts", "engine/shadow.ts"];

function target(file, spec) {
  if (spec.startsWith("@/")) return rel(resolve(ROOT, spec.slice(2))).replace(/\.tsx?$/, "");
  if (spec.startsWith(".")) return rel(resolve(dirname(join(ROOT, file)), spec)).replace(/\.tsx?$/, "");
  return spec;
}

test("in shadow, no way to /exchange: its modules import no signer, no key, no venue's sender, no intent engine", () => {
  const never = ["lib/trading/io", "lib/trading/venue", "lib/trading/approvals", "lib/trading/key", "lib/trading/agent", "lib/pilot/sign", "lib/pilot/store", "engine/signing", "engine/mandate-sign", "engine/agent-key", "lib/wallet/providers"];
  const reach = [];
  for (const file of SHADOW) for (const spec of specifiersOf(read(file))) if (never.some((n) => target(file, spec) === n)) reach.push(`${file} → ${spec}`);
  assert.deepEqual(reach, []);
  for (const file of SHADOW) {
    const text = code(file);
    assert.doesNotMatch(text, /new IntentEngine|gatedSign|venueIo|signL1|signAgentAction|eth_signTypedData|approveKey/, file);
    assert.doesNotMatch(text, /\.exchange\b|\/exchange['"`]/, `${file} names no exchange endpoint`);
    assert.doesNotMatch(text, /\.tools\(\)/, `${file} sends nothing through the ticket's tools`);
  }
});

test("of the trading code a shadow only reads: the account, the profile, the markets and their list — never a method that writes", () => {
  /* `list()` reads the venue's list of markets from `/info` with no wallet in; everything else of `useTrading` that does
     something — place, cancel, close, panic, approve a key, move money — is the live account's, never a shadow's. */
  const READS = new Set(["account", "accounts", "config", "list", "markets", "profile"]);
  const reach = [];
  for (const file of SHADOW) {
    const source = read(file);
    for (const m of source.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
      if (target(file, m[2]) !== "lib/trading/store") continue;
      for (const name of m[1].split(",").map((x) => x.trim()).filter(Boolean)) if (!["builderStanding", "useTrading"].includes(name)) reach.push(`${file} imports ${name}`);
    }
    const text = code(file).replace(/^import[\s\S]*?from\s*['"][^'"]+['"];?$/gm, "");
    for (const m of text.matchAll(/\buseTrading\b/g)) {
      const use = /^useTrading\.getState\(\)\.(\w+)\b/.exec(text.slice(m.index));
      if (!use || !READS.has(use[1])) reach.push(`${file}: ${text.slice(m.index, m.index + 48).split("\n")[0]}`);
    }
  }
  assert.deepEqual(reach, []);
});

test("a shadow reads Hyperliquid through /info alone: one fetch, to INFO_URL — the candles and the account's value", () => {
  const store = code("lib/pilot/shadow-store.ts");
  /* Through the page's one reader of /info (`lib/market/info.ts` `hlFetch`), as every read of a page. */
  const fetches = [...store.matchAll(/\b(?:hlFetch|fetch)\(([^,]+),/g)].map((m) => m[1].trim());
  assert.deepEqual(fetches, ["INFO_URL"]);
  assert.match(store, /hlFetch\(INFO_URL,/);
  const kinds = [...store.matchAll(/infoRead\(\{ type: '(\w+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(kinds, ["candleSnapshot", "clearinghouseState"]);
  for (const file of ["lib/pilot/shadow.ts", "lib/pilot/shadow-venue.ts", "engine/shadow.ts"]) assert.doesNotMatch(code(file), /\bfetch\(/, file);
});

test("every send of a shadow is the engine signer's to refuse first, on the live run's own gate", () => {
  const driver = read("lib/pilot/shadow.ts");
  const check = driver.indexOf("const refusal = gate ? pilotSignProblem(action, gate) : NO_GATE;");
  const paper = driver.indexOf("const applied = venue.apply(send);");
  assert.ok(check > 0 && paper > check, "checked before it reaches the paper book");
  assert.match(driver, /const gate = runGate\(run, shadowGateRead\(run, venue, m\), actionCloids\(action\)\);/);
  assert.match(driver, /if \(refusal\) return refusedRun\(run, refusal, m\.now, send\);/);
  /* The bot's steps are the live run's own: the runner, not a copy of it. */
  assert.match(driver, /const step = pilotTick\(next, /);
});

test("a shadow never takes the live autopilot's executor: a lock of its own, never the desktop app's lease; kept apart from the live runs", () => {
  const store = code("lib/pilot/shadow-store.ts");
  assert.match(store, /`rxn\.shadow\.\$\{owner\}`/);
  assert.doesNotMatch(store, /claimExecutor|desktopPilotOf|rxn\.pilot\./);
  assert.match(store, /export const SHADOW_STORE = 'rxn\.shadow\.v1';/);
  assert.doesNotMatch(read("lib/pilot/store.ts"), /rxn\.shadow/, "the live store reads no shadow");
  assert.match(store, /parseShadowRun\(k\.run\)/);
  assert.match(read("lib/pilot/store.ts"), /\.map\(parseRun\)/, "the live store parses live runs only");
});

test("shadow results reach no passport and no Live arena: none of their code reads a shadow or the autopilot", () => {
  const reach = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    const scoreboard = file.startsWith("lib/agents/") || file.startsWith("lib/share/") || file.startsWith("lib/rewards/") || /^engine\/(arena|agent-position|competition|rewards)/.test(file) || file.startsWith("app/api/arena") || file.startsWith("app/v1/");
    if (!scoreboard) continue;
    const text = readFileSync(path, "utf8");
    if (/rxn\.shadow|rxn\.pilot\.v1/.test(text)) reach.push(`${file} reads a run kept on a device`);
    for (const spec of specifiersOf(text)) {
      const to = target(file, spec);
      if (to.startsWith("lib/pilot/") || to === "engine/shadow" || to === "engine/pilot") reach.push(`${file} → ${spec}`);
    }
  }
  assert.deepEqual(reach, []);
});

test("RXN_SHADOW neither turns on nor goes around RXN_PILOT: the live start still asks its own switch, «Go live» starts through it", () => {
  const live = read("lib/pilot/store.ts");
  assert.match(live, /if \(!PILOT \|\| !HL\.trading\) return no\('SWITCH', /);
  assert.match(live, /if \(!next \|\| !PILOT\) return;/, "the live executor drives nothing without its own switch");
  assert.doesNotMatch(live, /SHADOW/);
  const store = code("lib/pilot/shadow-store.ts");
  assert.doesNotMatch(store, /\bPILOT\b|\bGRID\b/, "shadow reads neither the autopilot's switch nor the grid's");
  assert.match(store, /if \(!SHADOW \|\| !HL\.trading\) return no\('SWITCH', /);
  const goLive = read("components/pilot/GoLive.tsx");
  assert.match(goLive, /signPilotMandate\(wallet\.provider, owner, draft\)/, "the person's wallet signs");
  assert.match(goLive, /usePilot\.getState\(\)\.start\(/, "the live start, with every check of its own");
  assert.match(goLive, /sameTerms\(shadow\.run\.mandate, signed\.signed\)/, "the mandate signed is the shadow's");
  assert.doesNotMatch(goLive, /useShadow\.getState\(\)\.start/);
});

test("the page keeps no step its paper book did not follow, opens no book on a broken stream, and shows no «Go live» on time not followed", () => {
  const store = code("lib/pilot/shadow-store.ts");
  assert.match(store, /followMarket\(entry, \{ book, source: chartFeed\(\)\.source/, "the paper book follows the stream through its watch (`followMarket`)");
  assert.match(store, /holdTop\(k\.run\.coin\);\s*if \(!chartFeed\(\)\.socketUp\(\)\) return LATER;/, "no book opened while the stream is down");
  assert.match(store, /const missed = \[\.\.\.live\]\.filter\(\(\[, entry\]\) => asleep \|\| entry\.broken !== null\)/, "a broken or held-back book is let go");
  /* A step it broke in, or was held back in, is not kept: its book let go first, nothing of `next` written — only what the
     signer refused before its first wait, as lines of the run as it is kept (`askedBeforeWait`), counted by `put` alone. */
  assert.match(store, /if \(entry\.broken !== null \|\| Date\.now\(\) - began > ASLEEP_MS\) \{\s*letGoBook\(runId\);\s*const as = kept\.get\(runId\) \?\? k;\s*const asked = askedBeforeWait\(as\.run, run\.head, waited \?\? next\);\s*if \(asked !== as\.run\) put\(as, asked\);\s*else show\(\);\s*continue;\s*\}\s*put\(/, "a step it broke in, or was held back in, is not kept — but for the refusals before its first wait");
  assert.match(code("lib/pilot/shadow.ts"), /if \('wait' in applied\) deps\.waits\?\.\(sent\);\s*const legs = 'wait' in applied \? await deps\.settle\(applied\.wait\) : applied\.legs;/, "the step's first wait is told before it begins");
  assert.match(code("lib/pilot/shadow.ts"), /for \(const l of newLines\(early, head\)\) if \(l\.what === 'refused' && shadowBreach\(l\) !== null\) run = lined\(run, l\.t, 'refused', \{ \.\.\.l\.detail, step: 'dropped' \}\);/, "kept as lines of the journal: the count is read off them, never beside them");
  assert.match(store, /seen: entry \? \(entry\.broken \?\? Date\.now\(\)\) : \(settled \?\? before\.seen\),/, "followed to where it broke, no further — and with no book open, no further than before");
  assert.match(store, /const settled = opts\.letGo && merged\.endedAt !== null \? Math\.max\(before\.seen \?\? merged\.endedAt, merged\.endedAt\) : null;/, "a book let go: its time settled to its end, never past it");
  /* «Stop shadow» while catching up: the stop is no reason to skip the time its book still owes, nor is a lost book. */
  assert.match(store, /!was\.book\?\.snapshot && !owesTime\(was, Date\.now\(\)\)\) continue;/, "a stopped shadow that owes time has its book opened");
  assert.match(store, /: endRun\(was\.run, 'CLOSED', from, \{ paper: 'lost' \}\);\s*put\(was, ended, \{ letGo: true, gapMs: owed \}\);/, "a lost book ends where it was last followed — and what it owed, stopped already, is a gap");
  assert.match(store, /put\(was, opened\.run, \{ letGo: true, gapMs: opened\.gapMs, closed: opened\.closed \}\)/, "the gap of an end over it is counted");
  assert.match(store, /from: awayFrom\(k, now\)/, "time away from when the page last stepped it");
  assert.match(store, /gate: shadowViewGate\(k, now, follows\(k\.run\.runId\)\)/, "the card's gate knows whether its book follows");
  assert.match(store, /settle: \(cloid: string\): Promise<readonly LegAnswer\[\]> =>\s*settleOrder\(entry, cloid, /, "an order's wait catches a sleep (`settleOrder`)");
  /* Nothing after its stop is a stopped shadow's own: its book is never fed the market — the time up to its
     stop is brought to it, what it held closed at the book's last price, the book let go. */
  const stopped = store.indexOf("if (away.run.status === 'stopped') {");
  const fed = store.indexOf("entry.off = feed(entry, k.run.coin);");
  assert.ok(stopped > 0 && fed > stopped, "a stopped shadow's book is closed and let go before any book is fed the market");
  assert.match(store.slice(stopped, fed), /const run = await shadowEndOut\(away\.run, venue, m, awayEnd\(k\.run, now\)\);[\s\S]*?book\.dispose\(\);\s*return stale\(\) \? LATER : \{ kind: 'ended', run, gapMs: away\.gapMs, closed \};/, "closed where its time ends, never opened to the market");
  const away = code("lib/pilot/shadow.ts");
  assert.match(away, /const end = awayEnd\(run, input\.now\);[\s\S]{0,700}?const awayMs = end - from;/, "a stopped shadow's time away ends at its stop");
  /* Nor is anything after its mandate's end a shadow's own: its time away ends there too, and a shadow still running then
     ends there (`EXPIRED`) — closed by the page as a stopped one is, never stepped on the market of now. */
  assert.match(away, /return Math\.min\(now, run\.mandate\.validUntil, run\.status === 'stopped' \? \(run\.endedAt \?\? now\) : now\);/, "its time away ends no later than its mandate");
  assert.match(away, /const expires = run\.status !== 'stopped' && input\.now >= run\.mandate\.validUntil;/);
  assert.match(away, /const over = \(r: PilotRun\) => \(expires \? endRun\(r, 'EXPIRED', lineAt\(r\)\) : r\);/, "a running shadow past its mandate ends at its mandate's end");
  assert.match(away, /\(await input\.candles\(from, end\)\)\.filter\(\(b\) => b\.t \+ MINUTE_MS > from && b\.t \+ MINUTE_MS <= end\)/, "no minute that closed after its end is played");
  assert.match(away, /reach >= end - COVER_SLACK_MS/, "its candles cover the time to its end");
  assert.match(away, /const frozen: ShadowMarket = \{ \.\.\.m, now: at, mark: Number\(last\.price\), bid: null, ask: null, bars: null \};/, "its way out reads the book's last price, not the market's");
  /* A step that awaited writes nothing for a shadow no longer here, nor under another account. */
  assert.match(store, /const now = kept\.get\(run\.runId\);\s*if \(!now\) return;/, "a shadow removed, or of another account, is not written back");
  assert.match(store, /const stale = \(\) => kept\.get\(runId\) !== k;/);
  assert.match(store, /if \(stale\(\)\) \{\s*book\.dispose\(\);\s*return LATER;\s*\}\s*if \(away\.ended\)/, "a book made for what the shadow was is thrown away, never kept open");
  assert.match(store, /const owner = followed;/);
  assert.match(store, /const opened = await openBook\(was, startValue\(\)\);\s*if \(followed !== owner\) \{\s*if \(opened\.kind === 'open' && live\.get\(runId\) === opened\.entry\) letGoBook\(runId\);\s*return;\s*\}\s*if \(kept\.get\(runId\) !== was\) \{\s*if \(opened\.kind === 'open' && live\.get\(runId\) === opened\.entry\) letGoBook\(runId\);\s*continue;\s*\}/, "the account, and the shadow, asked again after its book was opened");
  assert.match(store, /const next = await shadowStep\(run, entry\.venue, m, \{ \.\.\.depsFor\(entry, run\.coin\), waits: \(at\) => void \(waited \?\?= at\) \}\);\s*if \(followed !== owner\) return;\s*if \(!kept\.has\(runId\)\) continue;/, "and after its step");
  assert.match(store, /if \(!chartFeed\(\)\.socketUp\(\)\) entry\.broken = now;/, "the time its candles took to read is not time followed");
  /* «Go live» asks the shadow's gate again — right before the wallet signs, and right after, before anything starts. */
  const goLive = code("components/pilot/GoLive.tsx");
  assert.match(goLive, /const readyNow = \(\) => useShadow\.getState\(\)\.gate\(run\.runId\)\?\.ready === true;/);
  const first = goLive.indexOf("if (!readyNow()) return setAnswer(t('notReady'));");
  const sign = goLive.indexOf("signPilotMandate(wallet.provider, owner, draft)");
  const again = goLive.indexOf("if (!readyNow()) {", sign);
  const start = goLive.indexOf("usePilot.getState().start(");
  assert.ok(first > 0 && sign > first && again > sign && start > again, "the gate asked before the signature and again before the start");
});
