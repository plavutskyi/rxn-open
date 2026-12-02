import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { browserMessages } from "../i18n/messages/index.ts";
import { seekerMarks, SEEKER_MARKS } from "../scripts/seeker-marks.mjs";
import { sourceFiles, specifiersOf } from "./guard.mjs";

/**
 * Sign in with a Seeker or any Solana wallet behind `RXN_SEEKER_CONNECT`, off by default: without it the build
 * carries not one line of the path. Its code lives in its own folders and is reached only through conditions written out
 * in place — the bundler drops each, with its chunks, from a build without the flag; its words ride only with the flag;
 * the page's policy names the relay only with it (`tests/csp.test.mjs`); and a build on disk is read for the path's own
 * marks (`scripts/seeker-marks.mjs`).
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const rel = (file) => relative(ROOT, file).split(sep).join("/");
const read = (path) => readFileSync(join(ROOT, path), "utf8");

/** The path's own folders, the engine's file and the one server route. */
const OWN = ["lib/wallet/solana/", "components/trading/seeker/"];
const ENGINE = "engine/solana-account";
const ROUTE = "app/api/seeker/transfer/route.ts";
/** The only doors: a constant condition on the flag, written out, then a dynamic import. */
const DOOR = /process\.env\.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' \? dynamic\(\(\) => import\('\.\/seeker\/(\w+)'\), \{ ssr: false \}\) : null;/g;

test("the path is reached only through doors written out on the flag: four, in trading code", () => {
  const doors = [];
  const offenders = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    if (OWN.some((dir) => file.startsWith(dir)) || file === ROUTE || file.startsWith("tests/")) continue;
    const text = readFileSync(path, "utf8");
    for (const m of text.matchAll(DOOR)) doors.push(`${file} → ${m[1]}`);
    const reached = specifiersOf(text).filter((spec) => /(?:^|\/)(?:wallet\/solana|seeker)(?:\/|$)/.test(spec) || spec.includes(ENGINE));
    // A door's import is the dynamic one above; any other reach is an offence.
    const doorImports = [...text.matchAll(DOOR)].map((m) => `./seeker/${m[1]}`);
    for (const spec of reached) if (!doorImports.includes(spec)) offenders.push(`${file} → ${spec}`);
  }
  assert.deepEqual(offenders, []);
  assert.deepEqual(doors.sort(), ["components/trading/Deposit.tsx → SolSend", "components/trading/Root.tsx → SeekerRoot", "components/trading/Withdraw.tsx → SolOut", "components/trading/parts.tsx → ExportRow"]);
});

test("the shared code says the flag in place where it touches the path: the deposit window's Solana wallet, the words, the policy", () => {
  assert.match(read("components/trading/DepositRoute.tsx"), /const own = process\.env\.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' \? \(wallet\?\.solana\?\.\(\) \?\? null\) : null;/);
  // Relay's card («Any network»): the account's own Solana wallet is Solana's side — no second connection for it.
  const bridge = read("components/trading/Bridge.tsx");
  assert.match(bridge, /const accountSolana = process\.env\.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on' \? \(wallet\?\.solana\?\.\(\) \?\? null\) : null;/);
  assert.match(bridge, /const solana = picked \?\? \(ownLeft \? null : accountSolana\);/, "a wallet picked in the card wins; «Change» lets the account's go");
  assert.match(bridge, /withdraw \? `from=\$\{HYPERCORE\}&to=\$\{keyOnly \? SOLANA : 42161\}`/, "the way out opens on Solana for such an account");
  // Its own address on an EVM network is its key: there the recipient is typed, never the key's address as «your wallet».
  assert.match(bridge, /const typedOnly = \(chain: BridgeChain\): boolean => chain\.vm === 'bitcoin' \|\| \(\(keyOnly \|\| gasless\) && chain\.vm === 'evm'\);/);
  assert.match(bridge, /const selfOf = \(chain: BridgeChain \| undefined\): string \| null => \(!chain \|\| typedOnly\(chain\) \? null :/);
  assert.match(read("lib/csp.ts"), /export const SEEKER_CONNECT_CSP: boolean = process\.env\.NEXT_PUBLIC_RXN_SEEKER_CONNECT === 'on';/);
  assert.match(read(ROUTE), /if \(process\.env\.NEXT_PUBLIC_RXN_SEEKER_CONNECT !== 'on' \|\| !HL\.trading\) return closed\(\);/, "the server's route: a 404 without the flag");
  assert.match(read("components/Root.tsx"), /browserMessages\(locale, HL\.trading, BRIDGE, SEASON_START !== null, PREDICTIONS_BOTS, SENTENCE, SEEKER_CONNECT, SPOT_TRADE, PLAN, JOURNAL, NEWCOMER_PATH, PRIVY, PRO_DESK, JOURNAL_PAGE, JOURNAL_INSIGHT\)/);
});

test("its words ride only with the flag — and only with the trading code", () => {
  for (const locale of ["en", "uk", "ja"]) {
    assert.deepEqual(browserMessages(locale, true).seeker, {}, `${locale}: the default build`);
    assert.deepEqual(browserMessages(locale, true, false, true, false, false, false).seeker, {}, `${locale}: flag off`);
    assert.deepEqual(browserMessages(locale, false, false, true, false, false, true).seeker, {}, `${locale}: no trading code`);
    assert.ok(browserMessages(locale, true, false, true, false, false, true).seeker.row.solana, `${locale}: on`);
  }
});

/**
 * A build on disk (`npm run build` leaves `.next`): its browser files carry none of the path's marks unless the build
 * named the flag, and every mark when it did. Without a build here the test says so and passes nothing off as checked.
 */
test("a build without the flag carries none of the path's marks; with it, all of them", { skip: !existsSync(join(ROOT, ".next", "static")) && "no build in .next: run npm run build first" }, () => {
  const { flag, found, chunks } = seekerMarks(join(ROOT, ".next"));
  assert.ok(chunks > 20, `${chunks} browser chunks read`);
  const carried = Object.entries(found).filter(([, files]) => files.length > 0).map(([mark]) => mark);
  if (flag === "on") assert.deepEqual(carried.sort(), [...SEEKER_MARKS].sort(), "the flag on: the whole path is there");
  else assert.deepEqual(carried, [], `RXN_SEEKER_CONNECT → ${flag}: not one mark of the path`);
});
