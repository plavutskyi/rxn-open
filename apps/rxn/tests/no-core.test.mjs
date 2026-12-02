/**
 * A build without the chart core (`@ryntra/core`, an optional dependency of the site, another product's closed package).
 * rxn.gg is built with it; a tree whose `npm ci` did not install it builds with the site's own stand-ins in its place
 * (`lib/chart/no-core/`, `next.config.ts` `NO_CORE`). They hold every name the site imports from the core, draw no
 * chart, say so, and take nothing of the core's.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const SKIP = new Set(["node_modules", ".next", "engine", "vendor"]);

/** The site's own sources, as paths from its folder: no tests, no packages of their own. */
function sources(dir = ROOT, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(?:ts|tsx)$/.test(name)) out.push(relative(ROOT, path).split(sep).join("/"));
  }
  return out;
}

/** What the site takes from each entry point of the core, a type aside: `entry → names` (a style sheet takes none). */
function fromCore() {
  const used = new Map();
  for (const file of sources().filter((f) => !f.startsWith("lib/chart/no-core/"))) {
    const text = read(file);
    for (const m of text.matchAll(/^import\s+(?:(type)\s+)?(?:\{([^}]*)\}\s+from\s+)?'(@ryntra\/core[^']*)';/gm)) {
      const [, typeOnly, names, entry] = m;
      if (typeOnly) continue;
      if (!used.has(entry)) used.set(entry, new Set());
      for (const name of (names ?? "").split(",").map((n) => n.trim()).filter((n) => n && !n.startsWith("type "))) used.get(entry).add(name.split(/\s+as\s+/)[0]);
    }
  }
  return used;
}

const config = read("next.config.ts");
const NO_CORE = Object.fromEntries([...config.matchAll(/^\s+'(@ryntra\/core[^']*)': '\.\/(lib\/chart\/no-core\/[^']+)',$/gm)].map((m) => [m[1], m[2]]));

test("every entry point of the core the site loads has a stand-in, and the stand-in holds every name the site takes from it", async () => {
  const used = fromCore();
  assert.deepEqual(Object.keys(NO_CORE).sort(), [...used.keys()].sort(), "one stand-in an entry point, no more");
  for (const [entry, names] of used) {
    const file = NO_CORE[entry];
    if (file.endsWith(".css")) {
      assert.equal(names.size, 0, entry);
      continue;
    }
    const mod = await import(pathToFileURL(join(ROOT, file)).href);
    for (const name of names) assert.ok(name in mod, `${file} holds ${name} of ${entry}`);
  }
});

test("only a tree without the core builds with the stand-ins, and only there are the core's types not checked", () => {
  assert.match(config, /const CHART_CORE = existsSync\(join\(process\.cwd\(\), 'node_modules', '@ryntra', 'core', 'package\.json'\)\);/);
  assert.match(config, /const WITHOUT_CORE: Partial<NextConfig> = CHART_CORE\s*\?\s*\{\}\s*:\s*\{\s*typescript: \{ ignoreBuildErrors: true \},\s*webpack:/);
  assert.match(config, /\[`\$\{entry\}\$`, join\(process\.cwd\(\), file\)\]/, "each alias names its entry point exactly: `@ryntra/core/chart` is not `@ryntra/core/chart/scalp`");
  assert.match(config, /const config: NextConfig = \{\s*\.\.\.WITHOUT_CORE,/);
  // The package keeps the core where rxn.gg is built: the stand-ins never stand in for an installed core.
  assert.equal(config.match(/ignoreBuildErrors/g).length, 1);
});

test("the stand-ins draw no chart and say so, keep the site's own interval keys, and take nothing of the core", async () => {
  const chart = await import(pathToFileURL(join(ROOT, "lib/chart/no-core/chart.ts")).href);
  const note = chart.RyntraChart({ className: "core" });
  assert.equal(note.type, "div");
  assert.equal(note.props.className, "core");
  assert.match(note.props.children, /not in this build/);
  const prefs = read("lib/chart/prefs.ts");
  const keys = [...new Set([...prefs.matchAll(/'(\d+(?:[smhDWM]|T))'/g)].map((m) => m[1]))];
  assert.ok(keys.includes("1h") && keys.includes("1D"), keys.join());
  for (const key of keys) assert.equal(chart.resolutionKey(chart.parseResolution(key)), key, key);
  assert.equal(chart.parseResolution("soon"), null);
  assert.equal(chart.resolutionName(chart.parseResolution("5m")), "5 minutes");
  const replay = await import(pathToFileURL(join(ROOT, "lib/chart/no-core/replay.ts")).href);
  assert.throws(() => new replay.PaperExecutor({}), /Demo needs the chart core, which is not in this build/);
  const scalp = await import(pathToFileURL(join(ROOT, "lib/chart/no-core/scalp.ts")).href);
  assert.deepEqual(scalp.SCALP_KEYS, []);
  assert.equal(scalp.ScalpKeys({ children: "desk" }), "desk");
  for (const file of readdirSync(join(ROOT, "lib/chart/no-core"))) assert.doesNotMatch(read(`lib/chart/no-core/${file}`), /from\s+['"]@ryntra\/core/, file);
});
