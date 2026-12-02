import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const file = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(file(path), 'utf8');
const json = (path) => JSON.parse(read(path));

test('the app opens rxn.gg and its own first screen only; that screen loads nothing from anywhere else', () => {
  const conf = json('src-tauri/tauri.conf.json');
  assert.equal(conf.identifier, 'gg.rxn.desktop');
  assert.equal(conf.productName, 'RXN');
  assert.equal(conf.build.frontendDist, '../shell');
  assert.deepEqual(conf.app.windows, [], 'the shell makes every window itself, each with the bridge and the guard');
  assert.equal(conf.app.withGlobalTauri, false);
  const csp = Object.fromEntries(conf.app.security.csp.split(';').map((part) => part.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(csp['connect-src'], ['https://rxn.gg']);
  assert.deepEqual(csp['script-src'], ["'self'"]);
  assert.ok(!conf.app.security.csp.includes('unsafe'), 'no unsafe-inline, no unsafe-eval');
  assert.deepEqual(conf.app.security.capabilities, ['desk', 'block']);
  const html = read('shell/index.html');
  assert.doesNotMatch(html, /(src|href)="(https?:)?\/\//, 'every file of the first screen is the app’s own');
  assert.doesNotMatch(html, /<script>(?!<)/, 'no inline script');
  assert.match(read('shell/shell.js'), /fetch\(start, \{ mode: 'no-cors'/, 'it only asks whether rxn.gg answers');
});

test('capabilities: rxn.gg only, the app’s own commands only, nothing for the app’s own page', () => {
  const dir = file('src-tauri/capabilities/');
  const names = readdirSync(dir).sort();
  assert.deepEqual(names, ['block.json', 'desk.json']);
  for (const name of names) {
    const cap = json(`src-tauri/capabilities/${name}`);
    assert.deepEqual(cap.remote.urls, ['https://rxn.gg/*'], name);
    assert.equal(cap.local, false, name);
    for (const permission of cap.permissions) assert.match(permission, /^allow-rxn-[a-z-]+$/, `${name}: ${permission}`);
  }
});

test('the updater waits for signing: no updater artifacts in the base build, a placeholder key in the release overlay', () => {
  const conf = json('src-tauri/tauri.conf.json');
  assert.equal(conf.bundle.createUpdaterArtifacts, false);
  assert.equal(conf.plugins?.updater, undefined);
  const overlay = json('src-tauri/tauri.updater.conf.json');
  assert.match(overlay.plugins.updater.pubkey, /^OWNER:/, 'no key is made or kept here');
  assert.ok(overlay.plugins.updater.endpoints.every((url) => url.startsWith('https://rxn.gg/')));
  assert.match(read('src-tauri/Cargo.toml'), /^updater = \["dep:tauri-plugin-updater", "dep:tauri-plugin-dialog"\]$/m);
  assert.match(read('src-tauri/Cargo.toml'), /^default = \["os-vault"\]$/m, 'the key store on by default, the updater not');
});

test('a hidden window keeps its clock only in a build with the bots with the terminal closed: off by default', () => {
  const cargo = read('src-tauri/Cargo.toml');
  assert.match(cargo, /^bots-away = \[\]$/m, 'a feature of its own, with nothing more in it');
  assert.doesNotMatch(cargo.match(/^default = (.*)$/m)[1], /bots-away/);
  const build = read('src-tauri/build.rs');
  assert.ok(build.includes('CARGO_FEATURE_BOTS_AWAY') && build.includes('"RXN_BOTS_AWAY"') && build.includes('v == "on"'), 'the feature, or the site’s own variable set to on');
  assert.ok(build.includes('cargo::rerun-if-env-changed=RXN_BOTS_AWAY'), 'built again when the variable changes');
  const windows = read('src-tauri/src/windows.rs');
  assert.ok(windows.includes('pub const BROWSER_ARGS: Option<&str> = if cfg!(rxn_bots_away) { Some(AWAY_BROWSER_ARGS) } else { None };'));
});

test('no signing material: no certificate, identity or key in the configuration', () => {
  const conf = json('src-tauri/tauri.conf.json');
  assert.equal(conf.bundle.windows.certificateThumbprint, null);
  assert.equal(conf.bundle.macOS.signingIdentity, null);
  const everything = [read('src-tauri/tauri.conf.json'), read('src-tauri/tauri.updater.conf.json'), read('package.json')].join('\n');
  assert.doesNotMatch(everything, /BEGIN (RSA |EC )?PRIVATE KEY|untrusted comment|-----BEGIN CERTIFICATE/);
});

test('every package at an exact version, from crates.io and npm only — nothing from GitHub', () => {
  const cargo = read('src-tauri/Cargo.toml');
  // Only the dependency tables: `[dependencies]`, `[build-dependencies]`, `[target.'cfg(…)'.dependencies]`.
  const tables = cargo.split(/^(?=\[)/m).filter((table) => /^\[[^\]]*dependencies\]/.test(table));
  const deps = tables.flatMap((table) => [...table.matchAll(/^([a-z0-9_-]+)\s*=\s*(.+)$/gm)]);
  assert.ok(deps.length >= 12, 'the dependencies are read');
  for (const [, name, spec] of deps) {
    assert.match(spec, /"=\d+\.\d+\.\d+"/, `${name} is pinned`);
    assert.doesNotMatch(spec, /git\s*=|path\s*=/, `${name} comes from crates.io`);
  }
  assert.ok(existsSync(file('src-tauri/Cargo.lock')), 'and locked');
  const pkg = json('package.json');
  for (const [name, version] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) assert.match(version, /^\d+\.\d+\.\d+$/, name);
  assert.ok(existsSync(file('package-lock.json')));
});

test('CI checks the shell and never builds, signs or publishes an installer: those stay the operator\'s example', (t) => {
  const workflows = new URL('../../../.github/workflows/', import.meta.url);
  // A tree without workflows has nothing to read; a tree with them holds the shell's own `rxn-desktop.yml`, held to these
  // rules.
  if (!existsSync(workflows)) return t.skip('no .github here');
  const own = readdirSync(workflows).filter((name) => /rxn-desktop/.test(readFileSync(new URL(name, workflows), 'utf8')));
  assert.deepEqual(own, ['rxn-desktop.yml'], 'one workflow of its own');
  const flow = readFileSync(new URL('rxn-desktop.yml', workflows), 'utf8');
  for (const step of ['npm test', 'npm run release:check', 'npm run test:rust', 'cargo fmt', 'cargo clippy']) assert.ok(flow.includes(step), step);
  // A workflow of the shell reads no secret at all: it builds, signs and uploads nothing.
  assert.doesNotMatch(flow, /tauri build|secrets\.|APPLE_|WINDOWS_CERTIFICATE|TAURI_SIGNING|upload-artifact|contents: write/, 'no installer, no secret, no upload');
  assert.match(flow, /^permissions:\n  contents: read$/m);
  assert.ok(existsSync(file('ci/desktop.yml.example')), 'the installers: the operator\'s example, outside .github');
});
