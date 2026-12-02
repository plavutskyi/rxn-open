/**
 * What each built function carries (`.next/server/app/<route>.js.nft.json`), read from the build itself, where there is
 * one: the files `outputFileTracingIncludes` adds by route, and the articles of `content/news` in every function that
 * reads them.
 *
 * A key of those maps is a glob (picomatch, `contains`) matched against the route's name, so a route's own brackets
 * (`[slug]`, `[[...path]]`) read as classes of characters. A key that names its route letter for letter still matches it
 * (picomatch takes an input equal to the glob as a match), and an escaped one matches it too; anything else — a key
 * that names no route of the build — adds nothing, and nothing says so. These tests say so.
 *
 * Since a news folder that is not among a function's files is an error, never an empty list (`lib/news/store.ts`), a
 * function that reads the store and does not carry the folder fails: each one that holds the store's code must carry
 * every article.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, globSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SERVER = join(ROOT, ".next", "server", "app");
const BUILT = existsSync(SERVER) && existsSync(join(ROOT, ".next", "required-server-files.json"));
const skip = !BUILT && "no build in .next: run npm run build first";

/** The words only the news store's code says: a function whose files hold them reads the store. */
const STORE_MARK = "the articles' folder is not among this deployment's files";

/** Every function of the build: its route as Next names it to the tracing maps, and its trace file. */
function functions() {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith(".js.nft.json")) {
        const entry = relative(SERVER, path).split(sep).join("/").replace(/\.js\.nft\.json$/, "");
        /* `normalizeAppPath`: groups `(site)` and parallel slots `@x` are not in the route; nor is its last `page` or `route`. */
        const route = `/${entry
          .split("/")
          .filter((s) => !(s.startsWith("(") && s.endsWith(")")) && !s.startsWith("@"))
          .slice(0, -1)
          .join("/")}`;
        out.push({ route, entry, nft: path });
      }
    }
  };
  walk(SERVER);
  return out;
}

/** What a function carries: its files by path from the app's folder. */
function carried(fn) {
  const { files } = JSON.parse(readFileSync(fn.nft, "utf8"));
  return files.map((f) => relative(ROOT, resolve(dirname(fn.nft), f)).split(sep).join("/"));
}

/** The build's own tracing maps, as Next read them. */
function maps() {
  const config = JSON.parse(readFileSync(join(ROOT, ".next", "required-server-files.json"), "utf8")).config ?? {};
  return { include: config.outputFileTracingIncludes ?? {}, exclude: config.outputFileTracingExcludes ?? {} };
}

/** How Next matches a key to a route (`collect-build-traces`). */
function matcher(key) {
  const picomatch = createRequire(join(ROOT, "package.json"))("next/dist/compiled/picomatch");
  return picomatch(key, { dot: true, contains: true });
}

/** A key's own route: the key with its escapes read, so `/v1/\[\[...path\]\]` is `/v1/[[...path]]`. */
const routeOf = (key) => key.replace(/\\(.)/g, "$1");

test("every key of the tracing maps that names a route — brackets and all — matches that route of the build", { skip }, () => {
  const routes = new Set(functions().map((f) => f.route));
  const { include, exclude } = maps();
  const keys = [...new Set([...Object.keys(include), ...Object.keys(exclude)])];
  const named = keys.filter((key) => !/[*?]/.test(routeOf(key)));
  assert.ok(named.some((key) => /\[/.test(routeOf(key))), "there are keys with a route's brackets to check");
  for (const key of named) {
    const route = routeOf(key);
    /* A page drawn once at build has no function: nothing to carry, and nothing to check. */
    if (!routes.has(route)) continue;
    assert.ok(matcher(key)(route), `${JSON.stringify(key)} matches ${route}`);
  }
  /* And each key matches some function of the build: a key that matches none adds nothing. */
  for (const key of keys) assert.ok([...routes].some((route) => matcher(key)(route)), `${JSON.stringify(key)} matches no function of the build`);
});

test("each include is in the function of every route its key matches", { skip }, () => {
  const all = functions();
  const { include } = maps();
  let checked = 0;
  for (const [key, globs] of Object.entries(include)) {
    const match = matcher(key);
    for (const fn of all.filter((f) => match(f.route))) {
      const files = new Set(carried(fn));
      for (const pattern of globs) {
        const wanted = globSync(pattern.replace(/^\.\//, ""), { cwd: ROOT }).map((f) => f.split(sep).join("/")).filter((f) => statSync(join(ROOT, f)).isFile());
        assert.ok(wanted.length > 0, `${pattern} names files`);
        const missing = wanted.filter((f) => !files.has(f));
        assert.deepEqual(missing.slice(0, 5), [], `${fn.route} (key ${JSON.stringify(key)}) carries ${pattern}: ${missing.length} of ${wanted.length} missing`);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 0);
});

test("every function that reads the news store carries every article of content/news — and no test fixture", { skip }, () => {
  const articles = readdirSync(join(ROOT, "content", "news")).filter((n) => n.endsWith(".md") && n !== "README.md");
  assert.ok(articles.length > 0, "the repository has articles");
  const marked = new Map();
  const holds = (file) => {
    if (!marked.has(file)) marked.set(file, existsSync(join(ROOT, file)) && readFileSync(join(ROOT, file), "utf8").includes(STORE_MARK));
    return marked.get(file);
  };
  const readers = [];
  for (const fn of functions()) {
    const files = carried(fn);
    const own = relative(ROOT, fn.nft.replace(/\.nft\.json$/, "")).split(sep).join("/");
    if (![own, ...files.filter((f) => f.endsWith(".js"))].some(holds)) continue;
    readers.push(fn.route);
    const missing = articles.filter((name) => !files.includes(`content/news/${name}`));
    assert.deepEqual(missing, [], `${fn.route} reads the news store and carries every article`);
    /* The exclusions are not applied to a build on Windows: the fixtures are checked where the deploy is built. */
    if (process.platform !== "win32") assert.deepEqual(files.filter((f) => f.startsWith("lib/news/fixtures/")), [], `${fn.route} carries no fixture`);
  }
  for (const route of ["/news", "/news/[slug]", "/api/wire", "/v1/[[...path]]"]) assert.ok(readers.includes(route), `${route} reads the news store: ${readers.join(" ")}`);
});
