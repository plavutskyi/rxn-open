/**
 * The package as it would be published: its own code only — no import outside `src/` but Node's own — no dependency to
 * install, no money of its own (RXN's engine and RXN's site are never imported: every number comes from RXN's server),
 * and no way to publish it without an explicit go-ahead.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('package.json', ROOT), 'utf8'));
const SRC = readdirSync(new URL('src/', ROOT)).filter((f) => f.endsWith('.ts'));
const source = (file) => readFileSync(new URL(`src/${file}`, ROOT), 'utf8');

test('src imports only itself and Node: nothing of RXN’s engine, site or MCP package, no package to install', () => {
  for (const file of SRC) {
    for (const [, spec] of source(file).matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
      assert.ok(spec.startsWith('node:') || /^\.\/[a-z0-9-]+\.ts$/.test(spec), `${file} imports ${spec}`);
    }
    assert.doesNotMatch(source(file), /\bimport\(/, `${file}: no dynamic import`);
  }
  assert.equal(pkg.dependencies, undefined, 'no runtime dependency');
  assert.equal(pkg.peerDependencies, undefined);
});

test('no financial arithmetic: the only Math the SDK does is time and counting', () => {
  for (const file of SRC) {
    for (const [call] of source(file).matchAll(/Math\.[a-z]+\([^)]*\)?/g)) {
      assert.match(call, /^Math\.(floor|abs|max|round)\((Date\.now\(\)|nowS|0, Math\.floor\(options\.retries|this\.#timeoutMs)/, `${file}: ${call}`);
    }
  }
  // The fence compares RXN's numbers with the limits; it never adds, multiplies or divides one.
  const fence = source('mandate.ts').replace(/\/\*\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/`[^`]*`/g, '``').replace(/'[^']*'/g, "''");
  assert.doesNotMatch(fence, /[\w)\]]\s*[*/]\s*[\w(]|[\w)\]]\s+[-+]\s+[\w(]/, 'no arithmetic in the fence');
});

test('published, it is its built code, its document and its README — and only on an explicit go-ahead', () => {
  assert.equal(pkg.private, true, 'npm refuses a private package: the operator takes it out to publish');
  assert.deepEqual(pkg.files, ['dist/', 'openapi.json', 'README.md']);
  assert.equal(pkg.scripts.prepublishOnly, 'node scripts/publish-guard.mjs');
  assert.match(readFileSync(new URL('scripts/publish-guard.mjs', ROOT), 'utf8'), /RXN_SDK_PUBLISH/);
  assert.equal(pkg.exports['.'].default, './dist/index.js');
  assert.equal(pkg.exports['.'].types, './dist/index.d.ts');
});

test('the README is in English and names what the SDK does not do', () => {
  const readme = readFileSync(new URL('README.md', ROOT), 'utf8');
  assert.match(readme, /^# RXN SDK/m);
  assert.doesNotMatch(readme, /[А-Яа-яІіЇїЄєҐґ]/, 'no Ukrainian in the public README');
  assert.match(readme, /not published/i);
  assert.match(readme, /no promise of profit/i);
});

test('the READMEs promise no more than the code does: the scope on npm, ids once only as far as the store reaches, a repeat under a new id — and every step for PowerShell too', () => {
  const readme = readFileSync(new URL('README.md', ROOT), 'utf8');
  const examples = readFileSync(new URL('examples/README.md', ROOT), 'utf8');
  for (const [name, text] of [['README.md', readme], ['examples/README.md', examples]]) {
    assert.match(text, /the `@rxn` scope on npm is not RXN's/i, `${name}: the scope said plainly`);
    assert.match(text, /someone else's/, `${name}: whose code npm serves under the name`);
    assert.match(text, /```powershell\n[\s\S]*?RXN_MCP_COMMAND = ConvertTo-Json -Compress @\('node', /, `${name}: the steps for PowerShell, the command as JSON`);
    assert.doesNotMatch(text, /```powershell\n[^`]*&&/, `${name}: no && for Windows PowerShell 5.1`);
  }
  assert.doesNotMatch(readme, /\*\*Each event once\*\*/, 'not more than an id in one store');
  assert.match(readme, /\*\*Each delivery once — as far as the store of ids reaches\.\*\*/);
  assert.match(readme, /serverless/i);
  assert.match(readme, /cold start remembers nothing/);
  assert.match(readme, /new id/);
  assert.match(readme, /redisIds\(/);
});
