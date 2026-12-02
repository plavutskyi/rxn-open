/**
 * The key of an RXN account from a Solana wallet's signature: fixed vectors — the same signature always gives
 * the same account; another domain, version or text gives another — checked against Node's own HKDF and Ed25519, and
 * nothing made from a signature that is not the wallet's own over this site's text.
 */

import assert from "node:assert/strict";
import { createPrivateKey, createPublicKey, hkdfSync, createHash, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

import { privateKeyToAccount } from "viem/accounts";

import { accountKeyBytes, accountMessage, deriveSolanaAccount, sameAccount, SolanaAccountError, solanaAddressBytes, SOLANA_ACCOUNT_DOMAIN, SOLANA_ACCOUNT_VERSION } from "./solana-account.ts";

const VECTORS = JSON.parse(readFileSync(new URL("./fixtures/solana-account-vectors.json", import.meta.url), "utf8"));
const hex = (s) => new Uint8Array(Buffer.from(s, "hex"));

/** A Solana wallet for the test: a fixed Ed25519 seed, as `fixtures/solana-account-vectors.json` names them. */
function wallet(seed) {
  const priv = createPrivateKey({ key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), seed]), format: "der", type: "pkcs8" });
  const pub = createPublicKey(priv).export({ format: "der", type: "spki" }).subarray(-32);
  return { priv, pub };
}
const SEEDS = { a: Buffer.from(Array.from({ length: 32 }, (_, i) => i + 1)), b: Buffer.alloc(32, 7) };

test("the text names the domain, says the signature creates the key, and has a version", () => {
  const text = accountMessage();
  assert.equal(SOLANA_ACCOUNT_DOMAIN, "rxn.gg");
  assert.equal(SOLANA_ACCOUNT_VERSION, 1);
  assert.match(text, /^rxn\.gg asks you to sign this text\./);
  assert.ok(text.includes("This signature creates the key of your RXN trading account. Sign it only on rxn.gg."), text);
  assert.match(text, /Key version: 1$/);
  // Plain ASCII: a wallet's window and a hardware screen show every character as written.
  for (const input of [{}, { domain: "rxn-gg.com" }, { version: 2 }]) assert.match(accountMessage(input), /^[\x20-\x7e\n]+$/);
  assert.notEqual(accountMessage({ domain: "rxn-gg.com" }), text);
  assert.notEqual(accountMessage({ version: 2 }), text);
});

test("the vectors: each signature is the wallet's own over its text, and gives the account written down", async () => {
  assert.equal(VECTORS.length, 6);
  for (const v of VECTORS) {
    const { priv, pub } = wallet(SEEDS[v.seed]);
    assert.deepEqual([...solanaAddressBytes(v.solanaAddress)], [...pub], "the address is the seed's public key");
    const message = accountMessage({ domain: v.domain, version: v.version });
    // Ed25519 is deterministic: the wallet signs the same text the same way every time.
    assert.equal(sign(null, Buffer.from(message), priv).toString("hex"), v.signature);
    const account = await deriveSolanaAccount({ solanaAddress: v.solanaAddress, signature: hex(v.signature), domain: v.domain, version: v.version });
    assert.equal(account.address, v.address, `${v.seed} ${v.domain} v${v.version}`);
    assert.equal(privateKeyToAccount(account.key).address.toLowerCase(), v.address);
  }
});

test("the same signature always gives the same account; another domain, version or wallet gives another", async () => {
  const addresses = new Set(VECTORS.map((v) => v.address));
  assert.equal(addresses.size, VECTORS.length, "six inputs, six accounts");
  const v = VECTORS[0];
  const again = await Promise.all([1, 2, 3].map(() => deriveSolanaAccount({ solanaAddress: v.solanaAddress, signature: hex(v.signature) })));
  for (const a of again) assert.equal(a.address, v.address);
});

test("the derivation is HKDF-SHA256 as written: Node's own HKDF gives the same key", async () => {
  for (const v of VECTORS) {
    const message = accountMessage({ domain: v.domain, version: v.version });
    const info = Buffer.concat([Buffer.from(`${v.domain}|`), createHash("sha256").update(message).digest(), Buffer.from(solanaAddressBytes(v.solanaAddress)), Buffer.from([0])]);
    const node = Buffer.from(hkdfSync("sha256", Buffer.from(v.signature, "hex"), Buffer.from(`${v.domain}/solana-account/v${v.version}`), info, 32));
    const ours = await accountKeyBytes({ signature: hex(v.signature), message, solanaAddress: v.solanaAddress, domain: v.domain, version: v.version });
    assert.equal(Buffer.from(ours).toString("hex"), node.toString("hex"));
    assert.equal(privateKeyToAccount(`0x${node.toString("hex")}`).address.toLowerCase(), v.address);
  }
});

test("with the same signature bytes, another text, domain or version is another key", async () => {
  const v = VECTORS[0];
  const base = { signature: hex(v.signature), solanaAddress: v.solanaAddress };
  const key = (input) => accountKeyBytes({ ...base, ...input }).then((b) => Buffer.from(b).toString("hex"));
  const original = await key({ message: accountMessage() });
  assert.notEqual(await key({ message: `${accountMessage()} ` }), original, "a text changed by one space");
  assert.notEqual(await key({ message: accountMessage(), domain: "rxn-gg.com" }), original, "another domain");
  assert.notEqual(await key({ message: accountMessage(), version: 2 }), original, "another version");
  assert.notEqual(await key({ message: accountMessage(), solanaAddress: VECTORS[3].solanaAddress }), original, "another wallet's address");
});

test("nothing is made from a signature that is not the wallet's own over this site's text", async () => {
  const v = VECTORS[0];
  const other = VECTORS[3];
  const refused = async (input, code) => {
    await assert.rejects(deriveSolanaAccount(input), (e) => e instanceof SolanaAccountError && e.code === code);
  };
  // Another wallet's signature, presented as this one's.
  await refused({ solanaAddress: v.solanaAddress, signature: hex(other.signature) }, "BAD_SIGNATURE");
  // The signature of another site's text: refused here, it is not this text.
  await refused({ solanaAddress: v.solanaAddress, signature: hex(VECTORS[1].signature) }, "BAD_SIGNATURE");
  // One bit changed.
  const flipped = hex(v.signature);
  flipped[10] ^= 1;
  await refused({ solanaAddress: v.solanaAddress, signature: flipped }, "BAD_SIGNATURE");
  await refused({ solanaAddress: v.solanaAddress, signature: new Uint8Array(63) }, "BAD_SIGNATURE");
  // An EVM address — the vector's own account — is not a Solana wallet's.
  await refused({ solanaAddress: v.address, signature: hex(v.signature) }, "NOT_SOLANA_ADDRESS");
  await refused({ solanaAddress: "1111", signature: hex(v.signature) }, "NOT_SOLANA_ADDRESS");
});

test("a master action goes only for the account remembered at connection", () => {
  const made = { address: VECTORS[0].address };
  assert.equal(sameAccount(made, VECTORS[0].address), true);
  assert.equal(sameAccount(made, VECTORS[0].address.toUpperCase().replace("0X", "0x")), true);
  assert.equal(sameAccount(made, VECTORS[3].address), false);
  assert.equal(sameAccount(made, null), false);
  assert.equal(sameAccount(made, "not an address"), false);
});
