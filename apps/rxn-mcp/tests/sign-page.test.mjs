/**
 * `mandate --sign`: the page on this machine where the person's wallet signs their agent's limits. Only its own link
 * answers, a signature that is not the account's is refused, and the file it writes is what the server takes.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { privateKeyToAccount } from "viem/accounts";

const { serveSignPage } = await import("../src/trading/sign-page.ts");
const { mandateSigner, mandateTypedData, parseMandate } = await import("../src/trading/mandate.ts");
const { AGENT_KEY, OWNER_KEY } = await import("./keys.mjs");

const owner = privateKeyToAccount(OWNER_KEY);
const agent = privateKeyToAccount(AGENT_KEY);
const NOW = Date.UTC(2026, 10, 3, 12);
const unsigned = { account: owner.address.toLowerCase(), agent: agent.address.toLowerCase(), network: "mainnet", maxLossUsd: 50, maxLeverage: 3, markets: ["BTC", "ETH"], validUntil: NOW + 7 * 86_400_000, issuedAt: NOW, chainId: 42161 };

/** A request with headers a browser would not let a page set (Host). */
function call(url, { method = "GET", headers = {}, body } = {}) {
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const req = request({ host: u.hostname, port: u.port, path: u.pathname, method, headers: { host: u.host, ...headers } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (text += c));
      res.on("end", () => resolve({ status: res.statusCode, text, json: () => JSON.parse(text) }));
    });
    req.on("error", reject);
    if (body) req.end(JSON.stringify(body));
    else req.end();
  });
}

test("the signing page: the limits in words, only its own link; a signature not the account's is refused; the account's is written as the server reads it", async () => {
  const out = join(mkdtempSync(join(tmpdir(), "rxn-sign-")), "mandate.json");
  const page = await serveSignPage(unsigned, out);
  try {
    assert.match(page.url, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{32}$/);
    const shown = await call(page.url);
    assert.equal(shown.status, 200);
    for (const words of ["Most it may lose", "$50", "$1,000 of notional (20 × the loss)", "3×", "BTC, ETH", "moves no money"]) assert.ok(shown.text.includes(words), words);
    assert.doesNotMatch(shown.text, /<script[^>]+src=|https?:\/\/(?!127\.0\.0\.1)/, "the page loads nothing from anywhere");

    const signatureAt = `${page.url}/signature`;
    assert.equal((await call(`${new URL(page.url).origin}/0000`)).status, 404, "another path");
    assert.equal((await call(page.url, { headers: { host: "rebind.example:80" } })).status, 403, "another host");
    assert.equal((await call(signatureAt, { method: "POST", headers: { origin: "https://evil.example" }, body: { signature: "0x" } })).status, 403, "another page's origin");

    const typed = mandateTypedData(unsigned);
    const wrong = await call(signatureAt, { method: "POST", body: { signature: await agent.signTypedData(typed) } });
    assert.equal(wrong.status, 400);
    assert.match(wrong.json().problem, /not by the account/);
    assert.equal((await call(signatureAt, { method: "POST", body: { signature: "nope" } })).status, 400);

    const right = await call(signatureAt, { method: "POST", headers: { origin: new URL(page.url).origin }, body: { signature: await owner.signTypedData(typed) } });
    assert.equal(right.status, 200, right.text);
    assert.equal(await page.signed, out);
    const parsed = parseMandate(JSON.parse(readFileSync(out, "utf8")));
    assert.ok("mandate" in parsed, JSON.stringify(parsed));
    assert.equal(await mandateSigner(parsed.mandate), unsigned.account);
    assert.deepEqual([parsed.mandate.maxLossUsd, parsed.mandate.maxLeverage, parsed.mandate.markets], [50, 3, ["BTC", "ETH"]]);
  } finally {
    page.close();
  }
});
