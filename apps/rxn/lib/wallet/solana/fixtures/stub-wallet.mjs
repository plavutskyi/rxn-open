/**
 * A made-up Solana wallet for tests: a Wallet Standard wallet that connects and signs texts with a fixed
 * Ed25519 seed — WebCrypto only, so the very same function runs in Node's tests and, as text, inside Chrome in a
 * browser's run, which passes `stubWallet.toString()` to the page. Never part of
 * the site: nothing outside tests imports it.
 *
 * `options`: `seed` (32 numbers), `name`, `decline` (the person says no to every ask), `log` (every ask, for the test
 * to read).
 */
export function stubWallet(options = {}) {
  const seed = Uint8Array.from(options.seed ?? Array.from({ length: 32 }, (_, i) => i + 1));
  const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const b58 = (bytes) => {
    let n = 0n;
    for (const b of bytes) n = (n << 8n) | BigInt(b);
    let out = "";
    while (n > 0n) {
      out = ALPHABET[Number(n % 58n)] + out;
      n /= 58n;
    }
    for (const b of bytes) {
      if (b !== 0) break;
      out = `1${out}`;
    }
    return out;
  };
  const pkcs8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20, ...seed]);
  const log = options.log ?? [];
  let ready = null;
  const keys = () =>
    (ready ??= (async () => {
      const key = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, true, ["sign"]);
      const jwk = await crypto.subtle.exportKey("jwk", key);
      const pub = Uint8Array.from(atob(jwk.x.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (jwk.x.length % 4)) % 4)), (c) => c.charCodeAt(0));
      return { key, pub, address: b58(pub) };
    })());
  let accounts = [];
  const no = () => Object.assign(new Error("User rejected the request."), { code: 4001 });
  const wallet = {
    version: "1.0.0",
    name: options.name ?? "Test Solana Wallet",
    icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMiAzMiI+PGNpcmNsZSBjeD0iMTYiIGN5PSIxNiIgcj0iMTYiIGZpbGw9IiM5OTQ1RkYiLz48L3N2Zz4=",
    chains: ["solana:mainnet", "solana:devnet"],
    get accounts() {
      return accounts;
    },
    features: {
      "standard:connect": {
        version: "1.0.0",
        async connect(input) {
          log.push({ ask: "connect", silent: !!input?.silent });
          if (input?.silent && accounts.length === 0) return { accounts: [] };
          if (options.decline) throw no();
          const { pub, address } = await keys();
          accounts = [{ address, publicKey: pub, chains: ["solana:mainnet"], features: ["solana:signMessage"] }];
          return { accounts };
        },
      },
      "standard:disconnect": {
        version: "1.0.0",
        async disconnect() {
          log.push({ ask: "disconnect" });
          accounts = [];
        },
      },
      "standard:events": { version: "1.0.0", on: () => () => undefined },
      "solana:signMessage": {
        version: "1.0.0",
        async signMessage(...inputs) {
          const { account, message } = inputs[0];
          log.push({ ask: "signMessage", text: new TextDecoder().decode(message) });
          if (options.decline) throw no();
          const { key, address } = await keys();
          if (account.address !== address) throw new Error("Unknown account.");
          const signature = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key, message));
          return [{ signedMessage: message, signature }];
        },
      },
    },
  };
  return { wallet, log, address: () => keys().then((k) => k.address) };
}
