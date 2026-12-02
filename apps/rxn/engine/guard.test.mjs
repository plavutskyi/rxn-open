/**
 * The guard: RXN's engine imports nothing of Arc, Solana or the old
 * interface — nothing outside this folder but Node's own modules and its two
 * packages (`viem`, `pg`).
 *
 * Every file under `apps/rxn/engine` (but `node_modules`) is read, every
 * import, re-export, dynamic import, `require` and file URL in it taken, and
 * each must stay inside this folder or be one of the allowed packages. One
 * exception, by name: the parity test (`parity/load.mjs`) reaches the
 * original futures engine, `lib/arc/perps`, to compare bytes with it — that
 * path and nothing else, from those files and no other.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import ts from "typescript";

const ROOT = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(ROOT, "../../..");

/** The packages the engine may import; every other bare name is refused. */
const PACKAGES = new Set(["viem", "viem/accounts", "pg"]);
/** And a test may read with TypeScript's scanner (this guard does). */
const TEST_PACKAGES = new Set(["typescript"]);

/** The parity test's way to the original — the only path out of this folder, and only from these files. */
const ORIGINAL_ROOT = join(REPO, "lib", "arc", "perps");
const PARITY_EXCEPTIONS = new Map([
  ["parity/load.mjs", new Set(["../../../../lib/arc/perps/", "../../../../lib/"])],
]);
/**
 * The parity files name the original's own files relative to it (a URL of a file name on ORIGINAL); a name that
 * leaves the original's folder must be one of these — the OFAC list the original screens with, to compare rows.
 */
const ORIGINAL_RELATIVE = new Map([["parity/parity.test.mjs", new Set(["../../guard/arc-sanctions-list.ts"])]]);

/**
 * The one file of the engine with Solana in its name: the key of an RXN account made from a Solana wallet's
 * signature — WebCrypto and viem, no package of Solana's — and its vectors. Named, so «solana» stays refused everywhere
 * else; the test below holds it to that.
 */
const SOLANA_ACCOUNT_FILES = new Set(["solana-account.ts", "fixtures/solana-account-vectors.json"]);

/** Words that mark the places RXN takes nothing from, wherever they turn up in a specifier. */
const FORBIDDEN = [/(^|\/)arc(\/|$)/i, /arc-/i, /solana/i, /(^|\/)city(\/|$)/i, /(^|\/)components(\/|$)/, /(^|\/)app(\/|$)/, /^@\//, /(^|\/)guard(\/|$)/, /(^|\/)bridge(\/|$)/, /@ryntra\//, /@circle-fin\//, /@meteora-ag\//, /@solana\//, /^react/, /^next/, /mission-control/i, /phoenix/i];

function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (/\.(ts|tsx|mts|cts|mjs|cjs|js|jsx)$/.test(name)) out.push(path);
  }
  return out;
}

/**
 * Every module or file a source names — read by TypeScript's own scanner (imports, re-exports, dynamic imports,
 * `require`), so a string or a regular expression that only looks like an import is not taken for one — and every
 * `new URL(…, import.meta.url)`.
 */
export function specifiers(source) {
  const found = ts.preProcessFile(source, true, true).importedFiles.map((entry) => ({ spec: entry.fileName, kind: "import" }));
  for (const match of source.matchAll(/\bnew URL\(\s*["'`]([^"'`]+)["'`]\s*,\s*import\.meta\.url\s*\)/g)) found.push({ spec: match[1], kind: "url" });
  return found;
}

/** Why one specifier of one file is refused, or null. */
export function refusal(file, spec) {
  const local = relative(ROOT, file).split(sep).join("/");
  if (spec.startsWith("node:")) return null;
  if (spec.startsWith(".") || spec.startsWith("/")) {
    const target = resolve(dirname(file), spec.replace(/\$\{[^}]*\}/g, "x"));
    if (target === ROOT || target.startsWith(ROOT + sep)) {
      const inside = relative(ROOT, target).split(sep).join("/");
      if (SOLANA_ACCOUNT_FILES.has(inside)) return null;
      return FORBIDDEN.some((word) => word.test(inside)) ? "a forbidden name inside the engine" : null;
    }
    const allowed = PARITY_EXCEPTIONS.get(local);
    if (allowed?.has(spec) && (target === ORIGINAL_ROOT || target + sep === ORIGINAL_ROOT + sep || ORIGINAL_ROOT.startsWith(target + sep))) return null;
    return `leaves the engine: ${relative(REPO, target) || "."}`;
  }
  if (PACKAGES.has(spec) || (local.endsWith(".test.mjs") && TEST_PACKAGES.has(spec))) return null;
  if (FORBIDDEN.some((word) => word.test(spec))) return `a forbidden package: ${spec}`;
  return `a package the engine does not take: ${spec}`;
}

test("the guard itself: it refuses Arc, Solana, the old interface and every way out", () => {
  const file = join(ROOT, "market.ts");
  for (const spec of [
    "../../../lib/arc/bridge/codec.ts",
    "../../../lib/guard/canonical-json.ts",
    "../../../lib/arc/perps/market.ts",
    "../../../outside/lib/window/index.ts",
    "../../../components/ui/button.tsx",
    "../../../app/arc/workspace/futures/futures-client.ts",
    "@/lib/solana/rpc",
    "@ryntra/core",
    "@ryntra/core/chart",
    "@solana/web3.js",
    "@circle-fin/app-kit",
    "react",
    "next/server",
    "zod",
    "../app.ts",
  ]) {
    assert.ok(refusal(file, spec), spec);
  }
  for (const spec of ["./info.ts", "./fixtures/spot.json", "node:crypto", "viem", "viem/accounts", "pg", "./parity/cases.mjs"]) assert.equal(refusal(file, spec), null, spec);
  /* The Solana account's own file and its vectors, by name — nothing else with «solana» in it. */
  assert.equal(refusal(file, "./solana-account.ts"), null);
  assert.equal(refusal(file, "./fixtures/solana-account-vectors.json"), null);
  for (const spec of ["./solana.ts", "./solana-account-x.ts", "./bots/solana-account.ts", "./fixtures/solana.json", "@solana/web3.js", "@solana-mobile/seeker-connect-wallet-standard"]) assert.ok(refusal(file, spec), spec);
  /* The parity path is allowed from parity/load.mjs alone. */
  assert.ok(refusal(join(ROOT, "info.ts"), "../../../lib/arc/perps/"));
  assert.equal(refusal(join(ROOT, "parity", "load.mjs"), "../../../../lib/arc/perps/"), null);
  assert.ok(refusal(join(ROOT, "parity", "load.mjs"), "../../../../lib/arc/bridge/"));
  /* Every form of naming a module is seen. */
  const seen = specifiers(`import a from "x1";\nimport { b } from 'x2';\nimport type { C } from "x3";\nexport * from "x4";\nexport { d } from "x5";\nimport "x6";\nawait import("x7");\nrequire("x8");\nnew URL("x9", import.meta.url);\nimport {\n  e,\n  f,\n} from "x10";`).map((entry) => entry.spec);
  assert.deepEqual(seen.sort(), ["x1", "x10", "x2", "x3", "x4", "x5", "x6", "x7", "x8", "x9"].sort());
});

test("no file of the engine imports Arc, Solana or the old interface", () => {
  const all = files(ROOT);
  assert.ok(all.length > 70, `${all.length} files`);
  const problems = [];
  for (const file of all) {
    for (const { spec, kind } of specifiers(readFileSync(file, "utf8"))) {
      /* The guard's own sample above names x1 … x10 to prove every form is seen; they are not imports. */
      if (file === fileURLToPath(import.meta.url) && /^x\d+$/.test(spec)) continue;
      const why = refusal(file, spec);
      if (why) problems.push(`${relative(ROOT, file)} — ${kind} «${spec}»: ${why}`);
    }
  }
  assert.deepEqual(problems, []);
});

test("the original is named only in the parity test: its own files, and beside them only its OFAC list", () => {
  for (const file of files(ROOT)) {
    const local = relative(ROOT, file).split(sep).join("/");
    const source = readFileSync(file, "utf8");
    const named = [...source.matchAll(/\bnew URL\(\s*["'`]([^"'`]+)["'`]\s*,\s*ORIGINAL\s*\)/g)].map((match) => match[1]);
    const allowed = ORIGINAL_RELATIVE.get(local) ?? new Set();
    for (const spec of named) assert.ok(local.startsWith("parity/") && (/^[\w.-]+$/.test(spec) || allowed.has(spec)), `${local}: ${spec}`);
    if (!local.startsWith("parity/") && local !== "guard.test.mjs") assert.doesNotMatch(source, /\bORIGINAL\b/, `${local} names the original`);
  }
});

test("the engine's own packages: viem and pg, nothing of Arc or Solana", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ["pg", "viem"]);
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) assert.ok(!FORBIDDEN.some((word) => word.test(name)), name);
});

test("the same viem and pg as the repository's root lock: the copy signs with the library the original signs with", { skip: !existsSync(join(REPO, "package-lock.json")) && "no root lock: RXN stands on its own" }, () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const lock = JSON.parse(readFileSync(join(REPO, "package-lock.json"), "utf8"));
  assert.equal(pkg.dependencies.viem, lock.packages["node_modules/viem"].version);
  assert.equal(pkg.dependencies.pg, lock.packages["node_modules/pg"].version);
});
