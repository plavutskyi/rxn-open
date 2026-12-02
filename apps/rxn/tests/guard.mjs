import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

/**
 * The guard on what RXN's code may reach: only its own files and the packages in its own `package.json` — nothing
 * outside the app's folder, none of the packages named below even if one were listed, and no script from another site.
 * The checker is plain functions over text, so it is tested on made-up files too.
 */

/** Packages that never belong in RXN, named so a mistake reads plainly even if one were added to `package.json`. */
const FORBIDDEN_PACKAGES = [
  /^@ryntra\/core(?!\/chart(?:\.css|\/replay|\/scalp(?:\.css)?)?$)/, // of the core only its chart, the chart's replay and practice, the scalper's desk and their own styles: no shell, theme, tokens, feed, telemetry or analytics
  /^@solana(?:-mobile)?\//,
  /^@coral-xyz\//,
  /^@jup-ag\//,
  /^@metaplex-foundation\//,
  /^@phantom\//,
  /^@solflare-wallet\//,
  /^@sqds\//,
  /^@meteora-ag\//,
  /^@raydium-io\//,
  /^@orca-so\//,
  /^@circle-fin\//,
  /^@starknet-io\//,
  /^(?:get-)?starknet(?:\/|$)/,
  /^next\/script$/, // no third-party script tags
];

/**
 * The two exceptions to the Solana ban, both Solana Mobile's, each by its exact name, from the Seeker's own
 * folder and nowhere else: Mobile Wallet Adapter — the wallet apps of an Android phone as one Wallet Standard wallet,
 * reached on the phone itself — and Seeker Connect — the Seeker's wallet over Solana Mobile's relay. Their own packages
 * come with them; the app's code names none of them.
 */
export const SEEKER_PACKAGE = "@solana-mobile/seeker-connect-wallet-standard";
export const MWA_PACKAGE = "@solana-mobile/wallet-standard-mobile";
export const SEEKER_DIR = "lib/wallet/solana/";

const SOURCE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs|css)$/;
const SKIP_DIRS = new Set(["node_modules", ".next", "out", ".turbo"]);
/** The guard's own files hold made-up sources to test it on, not the app's code. */
const SKIP_FILES = new Set(["guard.mjs", "guard.test.mjs"]);

/** Every import, re-export, dynamic import, require and CSS import in a file's text. */
export function specifiersOf(text) {
  const found = new Set();
  const patterns = [
    /\bimport\s+(?:type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?["']([^"']+)["']/g,
    /\bexport\s+(?:type\s+)?(?:\*|\{[^}]*\}|\*\s+as\s+\w+)\s+from\s+["']([^"']+)["']/g,
    /\bimport\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\(\s*["']([^"']+)["']\s*\)/g,
    /@import\s+(?:url\()?["']([^"']+)["']/g,
  ];
  for (const re of patterns) for (const m of text.matchAll(re)) found.add(m[1]);
  return [...found];
}

/** The package a bare specifier names: `@scope/name` or `name`. */
export function packageOf(specifier) {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

/**
 * What is wrong with one specifier in one file, or null. `root` is the app's folder, `deps` the packages its
 * `package.json` names.
 */
export function problemWith(specifier, file, root, deps) {
  if (specifier.startsWith("node:") || builtinModules.includes(specifier)) return null;
  if (specifier.startsWith(".") || specifier.startsWith("@/") || specifier.startsWith("/")) {
    const target = specifier.startsWith("@/") ? resolve(root, specifier.slice(2)) : specifier.startsWith("/") ? specifier : resolve(dirname(file), specifier);
    const rel = relative(root, target);
    if (rel.startsWith("..") || isAbsolute(rel)) return `reaches outside the app: ${specifier}`;
    if (rel.split(sep).includes("node_modules")) return `reaches into packages by path: ${specifier}`;
    return null;
  }
  if (/^[a-z]+:\/\//i.test(specifier) || specifier.startsWith("//")) return `loads from another site: ${specifier}`;
  const seeker = (specifier === SEEKER_PACKAGE || specifier === MWA_PACKAGE) && relative(root, file).split(sep).join("/").startsWith(SEEKER_DIR);
  if (!seeker) for (const re of FORBIDDEN_PACKAGES) if (re.test(specifier)) return `a package RXN never takes: ${specifier}`;
  if (!deps.has(packageOf(specifier))) return `a package outside the app's own package.json: ${specifier}`;
  return null;
}

/** A page that pulls a script from another site. */
export function externalScriptsIn(text) {
  return [...text.matchAll(/<script\b[^>]*\bsrc\s*=\s*\{?\s*["'`](?:https?:)?\/\/[^"'`]+["'`]/gi)].map((m) => m[0]);
}

/** A folder under the app with its own `package.json` (the engine) is a package of its own, kept by its own guard. */
export function isOwnPackage(dir, root) {
  return dir !== root && existsSync(join(dir, "package.json"));
}

export function sourceFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (SKIP_DIRS.has(name)) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) {
        if (!isOwnPackage(path, root)) walk(path);
      } else if (SOURCE.test(name) && !SKIP_FILES.has(name)) out.push(path);
    }
  };
  walk(root);
  return out;
}

/**
 * The chart core, another product's closed package: where its archive is kept (`vendor/ryntra-core`, the tree rxn.gg is
 * built from) the app's `package.json` must list it; the open copy of the code carries neither the archive nor the listing,
 * so there its name — of the entries `FORBIDDEN_PACKAGES` lets through — is the one package the code may import unlisted.
 */
export const CHART_CORE = "@ryntra/core";

/** The packages the app may import: its `package.json`'s, and the chart core by name in a tree without its archive. */
export function packagesOf(root) {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const deps = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.optionalDependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]);
  if (!existsSync(join(root, "vendor", "ryntra-core"))) deps.add(CHART_CORE);
  return deps;
}

/** Every problem in the app, as `file: problem`. */
export function audit(root) {
  const deps = packagesOf(root);
  const problems = [];
  for (const file of sourceFiles(root)) {
    const text = readFileSync(file, "utf8");
    const rel = relative(root, file);
    for (const spec of specifiersOf(text)) {
      const problem = problemWith(spec, file, root, deps);
      if (problem) problems.push(`${rel}: ${problem}`);
    }
    for (const tag of externalScriptsIn(text)) problems.push(`${rel}: a script from another site: ${tag}`);
  }
  return problems;
}
