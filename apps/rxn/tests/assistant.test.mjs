import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { aiOffered, closedRoute, wrongMethod } from "../lib/ai/config.ts";
import { FEATURES } from "../lib/docs/features.ts";
import { buildEnv } from "../lib/network.ts";
import { sourceFiles, specifiersOf } from "./guard.mjs";

/**
 * RXN Assistant — the guard of its switch, on the code as written: without `RXN_AI` the site is as it was —
 * no button, no panel, no code of it in the terminal's chunks, every address of it a 404, its legal parts gone
 * (`lib/legal/legal.test.mjs`) — and with it nothing of it signs or places an order. The answers themselves, on a fake
 * model and made-up Hyperliquid, are `lib/ai/ai.test.mjs` and `lib/ai/eval/eval.test.mjs`; the ticket's numbers —
 * `engine/assistant.test.mjs`.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
/** A file's code without its comments: the words of a comment are no code. */
const code = (path) => read(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const rel = (file) => relative(ROOT, file).split(sep).join("/");
const target = (file, spec) => (spec.startsWith("@/") ? rel(resolve(ROOT, spec.slice(2))) : spec.startsWith(".") ? rel(resolve(dirname(join(ROOT, file)), spec)) : spec).replace(/\.tsx?$/, "");
const OWN = (file) => file.startsWith("components/ai/") || file.startsWith("lib/ai/");
/** The Assistant's addresses: every route that reaches its code — found, so a copy without some of them still reads. */
const ROUTES = sourceFiles(ROOT).map(rel).filter((f) => f.startsWith("app/") && f.endsWith("/route.ts") && /@\/lib\/ai\//.test(read(f))).sort();

test("without the switch: the build names no Assistant, and no other switch turns it on", () => {
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_AI, "off");
  assert.equal(buildEnv({ RXN_AI: "off" }).NEXT_PUBLIC_RXN_AI, "off");
  assert.equal(buildEnv({ RXN_AI: "yes" }).NEXT_PUBLIC_RXN_AI, "off", "a typo keeps it shut");
  assert.equal(buildEnv({ RXN_PAUSED: "false", RXN_BUILDER: "0x1111111111111111111111111111111111111111", RXN_SENTENCE: "on", RXN_PILOT: "on" }).NEXT_PUBLIC_RXN_AI, "off");
  assert.equal(buildEnv({ RXN_AI: "on" }).NEXT_PUBLIC_RXN_AI, "on");
  /* The docs say it is being built, and the panel's own chapter stays as written, until a build offers it. */
  for (const id of ["assistant", "credits"]) assert.equal(FEATURES.find((f) => f.id === id)?.flag?.name, "ai", id);
});

test("without the switch: no code of it in the terminal — one door, its condition in each import's line, three places that open it", () => {
  const door = read("components/ai/door.tsx");
  /* The condition stands in each import's own line: kept in a constant, the bundler would leave both chunks in the build. */
  assert.match(door, /export const AssistantDoor = process\.env\.NEXT_PUBLIC_RXN_AI === 'on' \? dynamic\(\(\) => import\('\.\/AssistantHost'\), \{ ssr: false \}\) : null;/);
  assert.match(door, /export const AssistantButtonDoor = process\.env\.NEXT_PUBLIC_RXN_AI === 'on' \? dynamic\(\(\) => import\('\.\/AssistantButton'\), \{ ssr: false \}\) : null;/);
  assert.equal(code("components/ai/door.tsx").match(/import\(/g).length, 2, "no other way to either chunk");
  assert.deepEqual(specifiersOf(door).sort(), ["./AssistantButton", "./AssistantHost", "next/dynamic"]);
  /* Off, each place draws nothing: the door is null and the place asks it first. */
  assert.match(read("components/Terminal.tsx"), /\{ready && !showcase && AssistantDoor && <AssistantDoor \/>\}/);
  assert.match(read("components/desk/Header.tsx"), /\{AssistantButtonDoor && <AssistantButtonDoor place="desk" \/>\}/);
  /* On the phone it keeps off the positions and off the room the first steps or the newcomer's path take: never over their button. */
  assert.match(read("components/phone/Phone.tsx"), /\{shown !== 'positions' && !first.step && !roomTaken && AssistantButtonDoor && <AssistantButtonDoor place="phone" \/>\}/);
  /* Server-only AI analyst helpers (`lib/movers/ai-*`, `lib/predictions/ai/*`) reuse `lib/ai/{rates,guards,config}`
     strictly on the server for API routes and are never imported by client components. */
  const SERVER_ANALYST = new Set([
    "lib/movers/ai-model.ts",
    "lib/movers/ai-serve.ts",
    "lib/movers/ai-server.ts",
    "lib/predictions/ai/model.ts",
    "lib/predictions/ai/serve.ts",
    "lib/predictions/ai/server.ts",
  ]);
  const SHARED_AI_SERVER = new Set(["lib/ai/rates", "lib/ai/guards", "lib/ai/config"]);
  const clientAnalystLeaks = [];
  /* Who reaches the Assistant's code from outside it: the three places through the door, and its own addresses. */
  const users = [];
  for (const path of sourceFiles(ROOT)) {
    const file = rel(path);
    if (OWN(file) || file.endsWith(".test.mjs") || file.startsWith("scripts/")) continue;
    for (const spec of specifiersOf(readFileSync(path, "utf8"))) {
      const to = target(file, spec);
      if (file.startsWith("components/") && SERVER_ANALYST.has(`${to}.ts`)) clientAnalystLeaks.push(`${file} → ${to}`);
      if (SERVER_ANALYST.has(file) && SHARED_AI_SERVER.has(to)) continue;
      if (to.startsWith("components/ai/") || to.startsWith("lib/ai/")) users.push(`${file} → ${to}`);
    }
  }
  assert.deepEqual(clientAnalystLeaks, [], "server-only AI analysts never enter client components");
  /* The terminal's three places come through the door; the rest are the Assistant's own addresses, server only. */
  assert.deepEqual(users.filter((u) => !ROUTES.some((r) => u.startsWith(`${r} → lib/ai/`))).sort(), [
    "components/Terminal.tsx → components/ai/door",
    "components/desk/Header.tsx → components/ai/door",
    "components/phone/Phone.tsx → components/ai/door",
  ]);
  for (const route of ["app/api/ai/route.ts", "app/api/ai/me/route.ts", "app/ai/panel/route.ts"]) assert.ok(ROUTES.includes(route), route);
});

test("without the switch: every address of it is a 404, for every method, before the request or any key is read", () => {
  const gate = "if (!aiOffered(process.env.NEXT_PUBLIC_RXN_AI, process.env.RXN_AI)) return closedRoute();";
  for (const route of ROUTES) {
    const text = code(route);
    /* Every method is the one handler's: none is left for the framework to answer by itself (an OPTIONS, a PUT). */
    for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) assert.match(text, new RegExp(`export const ${method} = serve;`), `${route} ${method}`);
    assert.doesNotMatch(text, /export (?:async )?function (?:GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\b/, route);
    /* The handler's first line asks the switch; whatever reads the request, the deps or the key comes after it. */
    assert.ok(text.includes(`const serve = (request: Request) => {\n  ${gate}\n`), `${route}: the switch first`);
    assert.equal(text.split(gate).length, 2, `${route}: one gate`);
    const outside = text.slice(0, text.indexOf("const serve")).replace(/^import .*$/gm, "");
    for (const later of ["aiDeps(", "PANEL_HTML", "sessionFor("]) if (outside.includes(later)) assert.match(outside, /^async function report\(/m, `${route}: ${later} only inside what the gate calls`);
  }
  /* The switch: the build drew it and the server's word is on — either off, and it is off. */
  assert.equal(aiOffered(undefined, undefined), false);
  assert.equal(aiOffered("off", "on"), false, "a build without it stays without it, whatever the server says");
  assert.equal(aiOffered("on", undefined), false, "the server's switch off shuts a build that has it");
  assert.equal(aiOffered("on", "off"), false);
  assert.equal(aiOffered("on", "yes"), false);
  assert.equal(aiOffered("on", "on"), true);
  assert.equal(aiOffered("on", " TRUE "), true);
  const closed = closedRoute();
  assert.equal(closed.status, 404);
  assert.equal(closed.headers.get("cache-control"), "no-store");
  assert.equal(wrongMethod("POST").status, 405);
  assert.equal(wrongMethod("POST").headers.get("allow"), "POST");
  /* The panel's own pass through the middleware, and its frame in the policy, only in a build that offers it. */
  assert.match(read("middleware.ts"), /if \(AI_FRAME && request\.nextUrl\.pathname === '\/ai\/panel'\) return NextResponse\.next\(\);/);
  assert.match(read("lib/csp.ts"), /export const AI_FRAME: boolean = process\.env\.NEXT_PUBLIC_RXN_AI === 'on';/);
});

test("with the switch: nothing of it signs an order or sends one — the person reviews and signs in the ticket", () => {
  const files = sourceFiles(ROOT).map(rel).filter((f) => OWN(f) && /\.tsx?$/.test(f));
  assert.ok(files.length > 15, `${files.length} files`);
  const never = ["lib/trading/io", "lib/trading/venue", "lib/trading/approvals", "lib/trading/key", "lib/trading/agent", "lib/trading/store", "lib/pilot/", "components/trading/", "engine/signing", "engine/mandate-sign", "engine/bot-sign", "engine/agent-key", "engine/key-vault"];
  const reach = [];
  for (const file of files) {
    for (const spec of specifiersOf(read(file))) {
      const to = target(file, spec);
      if (never.some((n) => to === n || (n.endsWith("/") && to.startsWith(n)))) reach.push(`${file} → ${spec}`);
      if (spec === "viem" || spec.startsWith("viem/")) reach.push(`${file} → ${spec}`);
    }
    const text = code(file);
    assert.doesNotMatch(text, /signTypedData|eth_signTypedData|signL1|gatedSign|approveAgent|\/exchange['"`]/, file);
  }
  assert.deepEqual(reach, []);
  /* The one signature the Assistant asks a wallet for: the words of its sign-in (EIP-4361), never money. */
  const host = code("components/ai/AssistantHost.tsx");
  assert.deepEqual([...host.matchAll(/provider\.request\(\{ method: '([a-z_A-Z]+)'/g)].map((m) => m[1]), ["personal_sign"]);
  assert.equal(host.match(/provider\.request\(/g).length, 1, "the wallet is asked once, for the sign-in's words");
  /* «Open in ticket» fills the person's ticket and opens it; the ticket's own button sends, after the person reads it. */
  assert.match(host, /useForm\.getState\(\)\.set\(/);
  assert.match(host, /useTicket\.getState\(\)\.ask\(c\.side\)/);
  assert.doesNotMatch(host, /submit\(|placeOrder|sendOrder|useTrading/);
});
