import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

import { audit, CHART_CORE, externalScriptsIn, isOwnPackage, MWA_PACKAGE, packagesOf, problemWith, SEEKER_DIR, SEEKER_PACKAGE, sourceFiles, specifiersOf } from "./guard.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DEPS = new Set(["next", "react", "react-dom", "zustand"]);
const FILE = join(ROOT, "components", "desk", "Desk.tsx");
const problem = (spec, file = FILE) => problemWith(spec, file, ROOT, DEPS);

test("RXN's code reaches only its own files and its own packages", () => {
  assert.ok(sourceFiles(ROOT).length > 20, "the guard sees the app's files");
  assert.deepEqual(audit(ROOT), []);
});

test("the engine is a package of its own: the app's guard leaves it to the engine's guard, which allows only node:*, viem and pg", () => {
  const engine = join(ROOT, "engine");
  assert.ok(isOwnPackage(engine, ROOT), "apps/rxn/engine has its own package.json");
  assert.ok(existsSync(join(engine, "guard.test.mjs")), "and its own guard, so nothing in it goes unguarded");
  assert.ok(!sourceFiles(ROOT).some((file) => file.startsWith(engine)), "the app's guard does not walk the engine");
  assert.ok(!isOwnPackage(ROOT, ROOT), "the app itself is audited");
});

test("the guard catches every way out of the app", () => {
  const caught = [
    "../../../../outside/lib/window/store",
    "../../../lib/other/perps/intent",
    "../../../app/app/layout",
    "../../../components/ui/button",
    "../../../app/other/workspace/page",
    "../../../lib/elsewhere/surface",
    "../../../mobile/src/App",
    "@/../../outside/styles/fonts",
    "@ryntra/core",
    "@ryntra/core/shell",
    "@ryntra/core/ui",
    "@ryntra/core/ui.css",
    "@ryntra/core/tokens.css",
    "@ryntra/core/terminal",
    "@ryntra/core/adapters",
    "@ryntra/core/chart.cssx",
    "@ryntra/core/chart/telemetry",
    "@ryntra/core/chart/feed",
    "@ryntra/core/chart/compact.css",
    "@ryntra/core/chart/scalpx",
    "@ryntra/core/chart/scalp/book",
    "@ryntra/core/chart/replayx",
    "@ryntra/core/chart/replay/paper",
    "@solana/web3.js",
    "@solana-mobile/wallet-adapter-mobile",
    "@coral-xyz/anchor",
    "@jup-ag/api",
    "@circle-fin/w3s-pw-web-sdk",
    "starknet",
    "get-starknet",
    "@starknet-io/types-js",
    "next/script",
    "viem",
    "https://cdn.example.com/x.js",
    "//cdn.example.com/x.js",
    "../node_modules/react/index.js",
  ];
  for (const spec of caught) assert.ok(problem(spec), `not caught: ${spec}`);
});

test("what belongs to the app passes: its own files, its packages, Node's own modules, the core's chart", () => {
  for (const spec of ["@/lib/window/store", "./WindowFrame", "../window/glyphs", "next/server", "next/font/google", "react", "react-dom", "zustand", "node:fs", "fs"]) {
    assert.equal(problem(spec), null, spec);
  }
  assert.equal(problemWith("@ryntra/core/chart", FILE, ROOT, new Set([...DEPS, "@ryntra/core"])), null, "the super-chart brings the core's chart, not its shell");
  assert.equal(problemWith("@ryntra/core/chart.css", FILE, ROOT, new Set([...DEPS, "@ryntra/core"])), null, "and the chart's own styles");
  assert.equal(problemWith("@ryntra/core/chart/scalp", FILE, ROOT, new Set([...DEPS, "@ryntra/core"])), null, "the scalper's desk on the chart");
  assert.equal(problemWith("@ryntra/core/chart/scalp.css", FILE, ROOT, new Set([...DEPS, "@ryntra/core"])), null, "and its own styles");
  assert.equal(problemWith("@ryntra/core/chart/replay", FILE, ROOT, new Set([...DEPS, "@ryntra/core"])), null, "and the chart's replay and practice");
});

test("every way of naming a module is read: import, export from, dynamic import, require, CSS import", () => {
  const text = [
    "import a from '@/lib/a';",
    "import type { B } from \"../b\";",
    "import './side-effect.css';",
    "export { c } from '../c';",
    "export * from '@/d';",
    "const e = await import('../e');",
    "const f = require('f');",
    "@import url('https://fonts.example.com/x.css');",
  ].join("\n");
  assert.deepEqual(specifiersOf(text).sort(), ["../b", "../c", "../e", "./side-effect.css", "@/d", "@/lib/a", "f", "https://fonts.example.com/x.css"].sort());
});

test("no page carries a script from another site", () => {
  assert.equal(externalScriptsIn('<script src="https://evil.example/x.js"></script>').length, 1);
  assert.equal(externalScriptsIn("<script src={'//cdn.example.com/x.js'} />").length, 1);
  assert.equal(externalScriptsIn('<script src="/own.js"></script>').length, 0);
});

test("Seeker Connect: exactly its one package, only from lib/wallet/solana/ — every other Solana package and every other folder still refused", () => {
  const deps = new Set([...DEPS, SEEKER_PACKAGE]);
  const inSeeker = join(ROOT, ...SEEKER_DIR.split("/").filter(Boolean), "seeker.ts");
  assert.equal(SEEKER_PACKAGE, "@solana-mobile/seeker-connect-wallet-standard");
  assert.equal(problemWith(SEEKER_PACKAGE, inSeeker, ROOT, deps), null, "the Seeker's folder may take it");
  assert.equal(problemWith(SEEKER_PACKAGE, join(ROOT, "lib", "wallet", "solana", "deep", "x.ts"), ROOT, deps), null, "and its own subfolders");
  for (const file of [FILE, join(ROOT, "lib", "wallet", "store.ts"), join(ROOT, "lib", "deposit", "solana-wallet.ts"), join(ROOT, "components", "trading", "seeker", "Steps.tsx"), join(ROOT, "lib", "wallet", "solanax", "a.ts")]) {
    assert.ok(problemWith(SEEKER_PACKAGE, file, ROOT, deps), `refused outside the folder: ${file}`);
  }
  for (const spec of ["@solana-mobile/seeker-connect-web", "@solana-mobile/seeker-connect-core", "@solana-mobile/seeker-connect-ui", "@solana-mobile/seeker-connect-wallet-standard/dist/wallet.js", "@solana-mobile/wallet-adapter-mobile", "@solana/web3.js", "@solana/kit"]) {
    assert.ok(problemWith(spec, inSeeker, ROOT, new Set([...deps, "@solana/kit"])), `still refused in the folder: ${spec}`);
  }
  assert.ok(problemWith(SEEKER_PACKAGE, inSeeker, ROOT, new Set([...DEPS].filter((d) => d !== SEEKER_PACKAGE))), "and only while package.json names it");
});

test("Mobile Wallet Adapter: exactly its one package, only from lib/wallet/solana/", () => {
  const deps = new Set([...DEPS, MWA_PACKAGE]);
  const inFolder = join(ROOT, ...SEEKER_DIR.split("/").filter(Boolean), "mwa.ts");
  assert.equal(MWA_PACKAGE, "@solana-mobile/wallet-standard-mobile");
  assert.equal(problemWith(MWA_PACKAGE, inFolder, ROOT, deps), null, "the Seeker's folder may take it");
  for (const file of [FILE, join(ROOT, "lib", "wallet", "store.ts"), join(ROOT, "components", "trading", "seeker", "SeekerRoot.tsx"), join(ROOT, "lib", "wallet", "solanax", "a.ts")]) {
    assert.ok(problemWith(MWA_PACKAGE, file, ROOT, deps), `refused outside the folder: ${file}`);
  }
  for (const spec of ["@solana-mobile/mobile-wallet-adapter-protocol", "@solana-mobile/wallet-standard-mobile/lib/esm/index.js", "@solana-mobile/wallet-adapter-mobile"]) {
    assert.ok(problemWith(spec, inFolder, ROOT, deps), `still refused in the folder: ${spec}`);
  }
  assert.ok(problemWith(MWA_PACKAGE, inFolder, ROOT, new Set([...DEPS].filter((d) => d !== MWA_PACKAGE))), "and only while package.json names it");
});

test("the chart core: listed where its archive is kept, imported by name only where the tree has neither (the open copy)", () => {
  const dir = mkdtempSync(join(tmpdir(), "rxn-guard-"));
  try {
    writeFileSync(join(dir, "package.json"), JSON.stringify({ dependencies: { react: "19.2.7" } }));
    /* The open copy: no archive, no listing — the core's chart by name, nothing else unlisted. */
    assert.ok(packagesOf(dir).has(CHART_CORE));
    assert.equal(problemWith("@ryntra/core/chart", join(dir, "a.ts"), dir, packagesOf(dir)), null);
    assert.match(problemWith("@ryntra/core/shell", join(dir, "a.ts"), dir, packagesOf(dir)), /never takes/);
    assert.match(problemWith("left-pad", join(dir, "a.ts"), dir, packagesOf(dir)), /outside the app's own package.json/);
    /* The tree rxn.gg is built from keeps the archive: there the core must be listed. */
    mkdirSync(join(dir, "vendor", "ryntra-core"), { recursive: true });
    assert.ok(!packagesOf(dir).has(CHART_CORE));
    assert.match(problemWith("@ryntra/core/chart", join(dir, "a.ts"), dir, packagesOf(dir)), /outside the app's own package.json/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  /* This tree is that one: the archive is here, and so is the listing. */
  assert.ok(existsSync(join(ROOT, "vendor", "ryntra-core")) ? packagesOf(ROOT).has(CHART_CORE) : true);
});
