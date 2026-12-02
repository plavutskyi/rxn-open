/**
 * `server.json` — RXN's entry for the official MCP registry (registry.modelcontextprotocol.io), as the registry's
 * schema of 2025-12-11 has it. It names the catalog build only: a remote over Streamable HTTP, no sign-in, read only —
 * nothing a registry could take for a package on npm, a key or a trade. `npm run sync` writes it from `package.json`; it
 * goes to the registry only on RXN's word.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { SITE_URL, VERSION } = await import("../src/server.ts");

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const entry = JSON.parse(read("server.json"));
const pkg = JSON.parse(read("package.json"));

test("server.json: the registry's own form — name, description, version as its schema bounds them", () => {
  assert.equal(entry.$schema, "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json");
  // The schema's own pattern; the namespace is RXN's domain backwards — what the operator proves by DNS.
  assert.match(entry.name, /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
  assert.equal(entry.name.split("/")[0], new URL(SITE_URL).hostname.split(".").reverse().join("."));
  assert.ok(entry.description.length >= 1 && entry.description.length <= 100, `description of ${entry.description.length}`);
  assert.ok(entry.title.length >= 1 && entry.title.length <= 100);
  // The server's own version: what `initialize` says in `serverInfo` — never a range.
  assert.equal(entry.version, pkg.version);
  assert.equal(entry.version, VERSION);
  assert.match(entry.version, /^\d+\.\d+\.\d+$/);
  const known = new Set(["$schema", "name", "title", "description", "version", "websiteUrl", "icons", "remotes", "packages", "repository", "_meta"]);
  for (const key of Object.keys(entry)) assert.ok(known.has(key), `${key} is not a field of the registry's schema`);
});

test("server.json: the catalog build only — a remote with no sign-in, no package, no repository", () => {
  assert.equal(entry.remotes.length, 1);
  const [remote] = entry.remotes;
  assert.deepEqual(Object.keys(remote).sort(), ["type", "url"], "no header: the catalog asks for no key and never answers 401");
  assert.equal(remote.type, "streamable-http");
  const url = new URL(remote.url);
  assert.equal(url.protocol, "https:");
  assert.equal(url.pathname, "/mcp", "the path the HTTP server answers at (src/http.ts)");
  assert.ok(url.hostname.endsWith(`.${new URL(SITE_URL).hostname}`), "on RXN's own domain");
  // The registry checks a package on npm against its name; there is none while `private` stands.
  if (pkg.private) assert.equal(entry.packages, undefined);
  // RXN's repository is private: no address of it goes into a public listing.
  assert.equal(entry.repository, undefined);
  assert.doesNotMatch(JSON.stringify(entry), /github\.com|npx|RXN_AGENT_KEY|RXN_MCP_TRADING|mandate/i);
});

test("server.json: every address is RXN's, over https; the words promise nothing", () => {
  assert.ok(entry.websiteUrl.startsWith(`${SITE_URL}/`));
  for (const icon of entry.icons) {
    assert.ok(icon.src.startsWith(`${SITE_URL}/`) && icon.src.length <= 255, icon.src);
    assert.ok(["image/png", "image/svg+xml"].includes(icon.mimeType), icon.mimeType);
    for (const size of icon.sizes) assert.match(size, /^(\d+x\d+|any)$/);
  }
  assert.match(entry.description, /Read only/);
  assert.doesNotMatch(entry.description, /profit|guarantee|free money|risk-free/i);
});
