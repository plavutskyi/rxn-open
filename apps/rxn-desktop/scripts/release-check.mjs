// RXN Desktop — the check before a release: everything a release needs, read from the repository, each line
// passed, failed or waiting for the operator. Nothing is built, signed, sent or published here.
//
//   npm run release:check            # the code is ready: exit 0 when only the operator's steps are left
//   npm run release:check -- --signed  # the release itself: the operator's steps are required too
//
// The operator's steps are the signing ones: the Windows certificate, Apple's Developer ID and
// notarisation, and — only for a build with updates — the update key. Their values never live in the repository: a
// certificate is named by its thumbprint (or a signing command), Apple's by the environment of the build.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HERE = new URL("../", import.meta.url);

/** A file of the app, read from this checkout. */
export const readApp = (path) => readFileSync(new URL(path, HERE), "utf8");
export const existsApp = (path) => existsSync(new URL(path, HERE));

const RELEASE_START = "https://rxn.gg/desk?desktop=1";

/**
 * Every line of the check: `ok` true, false, or "owner" — a step that is the operator's and not the code's. `env` is the
 * build's environment (Apple's identity and notarisation are read from it, as `tauri build` reads them).
 */
export function releaseCheck({ read = readApp, exists = existsApp, env = {} } = {}) {
  const lines = [];
  const add = (name, ok, said) => lines.push({ name, ok, said });
  const json = (path) => JSON.parse(read(path));

  const conf = json("src-tauri/tauri.conf.json");
  const pkg = json("package.json");
  const cargo = read("src-tauri/Cargo.toml");
  const lock = read("src-tauri/Cargo.lock");
  const crate = cargo.match(/^\[package\][^[]*?^version\s*=\s*"([^"]+)"/ms)?.[1] ?? null;
  const locked = lock.match(/^name = "rxn-desktop"\nversion = "([^"]+)"/m)?.[1] ?? null;
  const versions = { tauri: conf.version, npm: pkg.version, cargo: crate, lock: locked };
  add("one version everywhere", Object.values(versions).every((v) => v && v === conf.version) && /^\d+\.\d+\.\d+$/.test(conf.version), Object.entries(versions).map(([k, v]) => `${k} ${v}`).join(" · "));

  const config = read("src-tauri/src/config.rs");
  add("a release opens rxn.gg alone", config.includes(`pub const RELEASE_START: &str = "${RELEASE_START}";`), RELEASE_START);

  const csp = Object.fromEntries(conf.app.security.csp.split(";").map((part) => part.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  add("the first screen talks to rxn.gg only", JSON.stringify(csp["connect-src"]) === JSON.stringify(["https://rxn.gg"]) && !conf.app.security.csp.includes("unsafe"), `connect-src ${csp["connect-src"]?.join(" ")}`);

  const caps = ["desk", "block"].map((name) => json(`src-tauri/capabilities/${name}.json`));
  add("rxn.gg reaches the app's own commands only", caps.every((cap) => JSON.stringify(cap.remote?.urls) === JSON.stringify(["https://rxn.gg/*"]) && cap.local === false && cap.permissions.every((p) => /^allow-rxn-[a-z-]+$/.test(p))), "desk, block");

  const icons = conf.bundle.icon ?? [];
  const missing = icons.filter((icon) => !exists(`src-tauri/${icon}`));
  add("icons for every installer", icons.length >= 5 && missing.length === 0, missing.length ? `missing ${missing.join(", ")}` : `${icons.length} files`);

  add("installers: Windows (MSI, NSIS for the user) and macOS (.app, .dmg)", conf.bundle.active === true && conf.bundle.targets === "all" && conf.bundle.windows?.nsis?.installMode === "currentUser" && conf.identifier === "gg.rxn.desktop", `${conf.productName} · ${conf.identifier}`);

  add("the key store on, the updater off until its key", /^default = \["os-vault"\]$/m.test(cargo) && conf.bundle.createUpdaterArtifacts === false && conf.plugins?.updater === undefined, "os-vault · no updater in the base build");

  const win = conf.bundle.windows ?? {};
  add("Windows: a timestamp server for the signature", typeof win.timestampUrl === "string" && /^https?:\/\/[^\s]+$/.test(win.timestampUrl) && win.digestAlgorithm === "sha256", `${win.timestampUrl || "none"}${win.tsp ? " (RFC 3161)" : ""}`);

  const signedWin = (typeof win.certificateThumbprint === "string" && /^[0-9A-Fa-f]{40}$/.test(win.certificateThumbprint)) || (win.signCommand !== undefined && win.signCommand !== null);
  add("Windows: the code-signing certificate", signedWin ? true : "owner", signedWin ? "named" : "the operator's certificate: bundle.windows.certificateThumbprint or signCommand");

  const mac = conf.bundle.macOS ?? {};
  const identity = mac.signingIdentity ?? env.APPLE_SIGNING_IDENTITY ?? null;
  add("macOS: Developer ID and the hardened runtime", identity ? mac.hardenedRuntime === true : "owner", identity ? `${identity}` : "the operator's Developer ID Application: bundle.macOS.signingIdentity or APPLE_SIGNING_IDENTITY");
  const notarised = Boolean(env.APPLE_ID && env.APPLE_PASSWORD && env.APPLE_TEAM_ID) || Boolean(env.APPLE_API_KEY && env.APPLE_API_ISSUER);
  add("macOS: notarisation", notarised ? true : "owner", notarised ? "set" : "APPLE_ID, APPLE_PASSWORD, APPLE_TEAM_ID in the build's environment");

  const overlay = json("src-tauri/tauri.updater.conf.json");
  const pubkey = overlay.plugins?.updater?.pubkey ?? "";
  const keyed = pubkey !== "" && !pubkey.startsWith("OWNER:");
  add("updates (only for a build with them): the update key", keyed ? true : "owner", keyed ? "set" : "a release without updates needs none");

  return lines;
}

/** Ready: nothing failed; `signed` — and no owner's step is left either. */
export function verdict(lines, signed = false) {
  if (lines.some((line) => line.ok === false)) return "fail";
  const left = lines.filter((line) => line.ok === "owner" && !line.name.startsWith("updates"));
  if (left.length === 0) return "ready";
  return signed ? "fail" : "owner";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const signed = process.argv.includes("--signed");
  const lines = releaseCheck({ env: process.env });
  for (const line of lines) console.log(`${line.ok === true ? "✓" : line.ok === "owner" ? "·" : "✗"} ${line.name} — ${line.said}`);
  const said = verdict(lines, signed);
  console.log(said === "ready" ? "\nReady to release: signed." : said === "owner" ? "\nThe code is ready. Left: the operator's signing steps (·)." : "\nNot ready: see ✗ above.");
  process.exitCode = said === "fail" ? 1 : 0;
}
