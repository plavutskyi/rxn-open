/**
 * The notifications screen in the build: its code only where the build has the flag (`RXN_NOTIFY`), loaded
 * only when the bell or the gear opens it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (name.endsWith(".js")) out.push(path);
  }
  return out;
}

/** The screen's own marks: its testids, written nowhere else. */
const MARKS = ["notify-screen", "notify-connect", "notify-more", "notify-telegram"];

test("the door names the build's flag itself, so a build without it drops the screen's code", () => {
  const door = readFileSync(join(ROOT, "components", "pwa", "notify-door.tsx"), "utf8");
  assert.match(door, /process\.env\.NEXT_PUBLIC_RXN_NOTIFY === 'on'/);
  assert.match(door, /dynamic\(\(\) => import\('\.\/NotifyScreen'\)/);
});

test("a build without the flag carries none of the notifications screen's marks; with it, all of them", { skip: !existsSync(join(ROOT, ".next", "static")) && "no build in .next: run npm run build first" }, () => {
  const next = join(ROOT, ".next");
  const texts = files(join(next, "static")).map((file) => readFileSync(file, "utf8"));
  const env = JSON.parse(readFileSync(join(next, "required-server-files.json"), "utf8")).config?.env ?? {};
  const carried = MARKS.filter((mark) => texts.some((text) => text.includes(mark)));
  if (env.NEXT_PUBLIC_RXN_NOTIFY === "on") assert.deepEqual(carried, MARKS, "the flag on: the whole screen is there");
  else assert.deepEqual(carried, [], `RXN_NOTIFY → ${env.NEXT_PUBLIC_RXN_NOTIFY}: not one mark of the screen`);
});
