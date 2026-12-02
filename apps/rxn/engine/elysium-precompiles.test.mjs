import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { builderCode, ELYSIUM_PRECOMPILES, ELYSIUM_UPGRADE, precompileGap, precompileNamed, precompilesReady } from "./elysium-precompiles.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..", "..");
const SELF = join(HERE, "elysium-precompiles.ts");

test("the write precompile is EL1Write, once called ElysiumCoreWriter; the read one is EL1Read", () => {
  assert.equal(ELYSIUM_PRECOMPILES.write.name, "EL1Write");
  assert.deepEqual([...ELYSIUM_PRECOMPILES.write.formerly], ["ElysiumCoreWriter"]);
  assert.equal(ELYSIUM_PRECOMPILES.read.name, "EL1Read");
  assert.equal(precompileNamed("ElysiumCoreWriter"), ELYSIUM_PRECOMPILES.write, "the old name means the same thing");
  assert.equal(precompileNamed(" el1write "), ELYSIUM_PRECOMPILES.write);
  assert.equal(precompileNamed("EL1Read"), ELYSIUM_PRECOMPILES.read);
  assert.equal(precompileNamed("CoreWriter"), null, "HyperEVM's own CoreWriter is another thing");
  assert.equal(ELYSIUM_PRECOMPILES.write.adapter, "ICoreWriterAdapter");
  assert.equal(ELYSIUM_PRECOMPILES.read.adapter, "ICoreReaderAdapter");
  assert.ok(Object.isFrozen(ELYSIUM_PRECOMPILES.write) && Object.isFrozen(ELYSIUM_PRECOMPILES.write.formerly));
});

test("no address and no day until Kinetiq publishes them — nothing is wired, and that is said", () => {
  for (const p of Object.values(ELYSIUM_PRECOMPILES)) {
    assert.equal(p.address, null, p.name);
    assert.equal(p.testnetAddress, null, p.name);
    assert.equal(p.docs, null, p.name);
    assert.match(precompileGap(p), new RegExp(`^${p.name} has no published address yet`));
  }
  assert.equal(precompilesReady(), false);
  assert.equal(precompilesReady("testnet"), false);
  assert.equal(ELYSIUM_UPGRADE.date, null);
  assert.equal(ELYSIUM_UPGRADE.both, true, "read and write ship together");
  assert.deepEqual({ ...builderCode }, { said: true, documented: false });
  /* A precompile with an address and a page is ready; one of the two is not enough. */
  assert.equal(precompileGap({ ...ELYSIUM_PRECOMPILES.read, address: "0x0000000000000000000000000000000000000801", docs: "https://example.com" }), null);
  assert.notEqual(precompileGap({ ...ELYSIUM_PRECOMPILES.read, address: "0x0000000000000000000000000000000000000801" }), null);
});

/** Every code file under a folder — sources and scripts, never what a build or an install wrote. */
function codeFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    if (["node_modules", "artifacts", "cache", ".next", "dist", "fixtures"].includes(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...codeFiles(path));
    else if (/\.(ts|tsx|mjs|sol)$/.test(name)) out.push(path);
  }
  return out;
}

test("the precompiles' names are written in one file of code — the day Kinetiq renames or addresses them, one file changes", () => {
  const folders = ["apps/rxn/engine", "apps/rxn/lib", "apps/rxn-keeper/src", "apps/rxn-mcp/src", "contracts/elysium/contracts", "contracts/elysium/scripts", "contracts/elysium/test"].map((f) => join(ROOT, f));
  const names = /\b(?:EL1Write|EL1Read|ElysiumCoreWriter)\b/;
  const naming = [];
  let read = 0;
  for (const file of folders.flatMap(codeFiles)) {
    if (file === SELF || file.endsWith("elysium-precompiles.test.mjs")) continue;
    read += 1;
    if (names.test(readFileSync(file, "utf8"))) naming.push(relative(ROOT, file));
  }
  assert.ok(read > 50, "the folders were read");
  assert.deepEqual(naming, [], "only engine/elysium-precompiles.ts names them");
});
