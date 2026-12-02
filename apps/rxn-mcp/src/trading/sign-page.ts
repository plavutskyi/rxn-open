/**
 * `rxn-mcp mandate … --sign` — the mandate signed in the person's own browser wallet, without a tool of their own: a page
 * on this machine (127.0.0.1, a port of its own) says the limits in words, asks the wallet that holds the account to sign
 * them (`eth_signTypedData_v4`, on the mandate's chain), and hands the signature back here. The server checks it recovers
 * to the account, writes the signed mandate where it was told, and stops.
 *
 * - **Nothing leaves the machine:** the page loads nothing from anywhere; the wallet signs in the browser; only the
 *   signature comes back, and only to this process.
 * - **Only the page it opened answers:** the path carries a secret made now (the link it prints); a request for another
 *   host (DNS rebinding) or from another page's origin is 403.
 * - **A signature that is not the account's** is refused and the page says so: the person picks the right account and
 *   signs again.
 *
 * The night watch's mandate (`--reduce-only`) is signed on the same page, with its own words
 * (`serveWatchSignPage`): what it may do, what it may never do, and that RXN's code — not the exchange — holds the line.
 * So is its end (`serveWatchRevokePage`, `--reduce-only --revoke`): the account's revocation of the watch's id, added to
 * the list the server reads before every signature (`RXN_MCP_WATCH_REVOKED`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { Revocation } from '../../../rxn/engine/mandate.ts';
import { reduceOnlyTypedDataJson, type ReduceOnlyMandate } from '../../../rxn/engine/reduce-only.ts';
import { mandateSigner, mandateTypedDataJson, NOTIONAL_PER_LOSS, notionalCap, parseMandate, type Mandate } from './mandate.ts';
import { parseWatchMandate, watchMandateSigner, watchRevocationJson, watchRevocationSigner, watchWords } from './watch.ts';

export type SignPage = Readonly<{
  /** The link to open in the browser that has the account's wallet. */
  url: string;
  /** Settles with the path written once a signature from the account came back. */
  signed: Promise<string>;
  close(): void;
}>;

const MAX_BODY = 10_000;

const dollars = (usd: number) => `$${usd.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The limits in words, as the page says them before the wallet asks. */
export function mandateWords(m: Omit<Mandate, 'signature'>): readonly (readonly [string, string])[] {
  return [
    ['Account', m.account],
    ['Agent key', m.agent],
    ['Network', m.network === 'mainnet' ? 'Hyperliquid' : 'Hyperliquid testnet'],
    ['Most it may lose', dollars(m.maxLossUsd)],
    ['Most it may hold', `${dollars(notionalCap(m))} of notional (${NOTIONAL_PER_LOSS} × the loss)`],
    ['Highest leverage', `${m.maxLeverage}×`],
    ['Markets', m.markets === '*' ? 'Every USDC market' : m.markets.join(', ')],
    ['Until', new Date(m.validUntil).toUTCString()],
  ];
}

/** What a signing page shows and how it takes a signature back: the agent's mandate, or the night watch's. */
type Signing = Readonly<{
  title: string;
  heading: string;
  intro: string;
  words: readonly (readonly [string, string])[];
  account: string;
  chainId: number;
  typed: string;
  /** The file's text for a signature the account made — or why it is not taken. */
  accept(signature: unknown): Promise<Readonly<{ text: string } | { problem: string }>>;
}>;

function page(spec: Signing, secret: string): string {
  const rows = spec.words
    .map(([what, value]) => `<div><dt>${esc(what)}</dt><dd>${esc(value)}</dd></div>`)
    .join('');
  const data = JSON.stringify({ account: spec.account, chainId: spec.chainId, typed: spec.typed, path: `/${secret}/signature` }).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(spec.title)}</title>
<style>:root{color-scheme:dark}body{margin:0;background:#080d13;color:#eef1ff;font:16px/1.45 system-ui,sans-serif}main{max-width:560px;margin:0 auto;padding:40px 16px}h1{font-size:24px;margin:0 0 8px}p{color:#aab1c8;margin:0 0 20px}dl{margin:0 0 24px;border-top:1px solid #222a38}dl div{display:grid;grid-template-columns:150px minmax(0,1fr);gap:12px;padding:10px 0;border-bottom:1px solid #222a38}dt{color:#aab1c8}dd{margin:0;overflow-wrap:anywhere}button{height:48px;padding:0 22px;border:0;border-radius:4px;background:#ff681c;color:#080d13;font:600 16px system-ui,sans-serif;cursor:pointer}button:disabled{opacity:.5;cursor:default}#say{margin-top:16px;min-height:24px;color:#eef1ff}</style></head>
<body><main><h1>${esc(spec.heading)}</h1><p>${esc(spec.intro)}</p>
<dl>${rows}</dl><button id="go" type="button">Sign with your wallet</button><div id="say" role="status"></div></main>
<script>const M=${data};const say=(t)=>{document.getElementById('say').textContent=t};
document.getElementById('go').onclick=async(e)=>{const b=e.currentTarget;b.disabled=true;try{const w=window.ethereum;if(!w)throw new Error('No wallet in this browser. Open this link in the browser where your wallet is.');
const [from]=await w.request({method:'eth_requestAccounts'});if(!from||from.toLowerCase()!==M.account)throw new Error('The wallet is on '+(from||'no account')+'. Switch it to '+M.account+' and sign again.');
const chain=parseInt(await w.request({method:'eth_chainId'}),16);if(chain!==M.chainId)await w.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x'+M.chainId.toString(16)}]});
say('Waiting for your wallet…');const signature=await w.request({method:'eth_signTypedData_v4',params:[from,M.typed]});
const r=await fetch(M.path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({signature})});const a=await r.json();if(!r.ok)throw new Error(a.problem||'Not taken.');
say('Signed. Saved to '+a.file+'. You can close this page.');}catch(x){say(x&&x.message?x.message:String(x));b.disabled=false}};</script></body></html>`;
}

async function bodyOf(request: IncomingMessage): Promise<string> {
  let size = 0;
  const parts: Buffer[] = [];
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new Error('too large');
    parts.push(chunk as Buffer);
  }
  return Buffer.concat(parts).toString('utf8');
}

/** Serves the signing page for an unsigned mandate; the signed one is written to `out` (JSON, as `RXN_MANDATE` reads it). */
export function serveSignPage(unsigned: Omit<Mandate, 'signature'>, out: string, port = 0): Promise<SignPage> {
  return serve(
    {
      title: "RXN — sign your agent's limits",
      heading: "Your agent's limits",
      intro: "Your wallet signs these limits. It moves no money and costs nothing. The agent's key trades within them and can never withdraw.",
      words: mandateWords(unsigned),
      account: unsigned.account,
      chainId: unsigned.chainId,
      typed: mandateTypedDataJson(unsigned),
      async accept(signature) {
        const parsed = parseMandate({ ...unsigned, maxLossUsd: String(unsigned.maxLossUsd), signature });
        if ('problem' in parsed) return { problem: parsed.problem };
        const signer = await mandateSigner(parsed.mandate);
        if (signer !== parsed.mandate.account) return { problem: `Signed by ${signer}, not by the account ${parsed.mandate.account}: switch the wallet to the account and sign again.` };
        return { text: `${JSON.stringify({ ...parsed.mandate, maxLossUsd: String(parsed.mandate.maxLossUsd) }, null, 2)}\n` };
      },
    },
    out,
    port,
  );
}

/** Serves the signing page for a night watch's mandate; the signed one is written to `out`. */
export function serveWatchSignPage(unsigned: ReduceOnlyMandate, out: string, port = 0): Promise<SignPage> {
  return serve(
    {
      title: 'RXN — sign your night watch',
      heading: 'Your night watch',
      intro: 'Your wallet signs what this agent may do: only make your risk smaller. It moves no money and costs nothing. RXN’s code holds this line, not the exchange; a stop can fill worse than its price in a fast market.',
      words: watchWords(unsigned),
      account: unsigned.account,
      chainId: unsigned.chainId,
      typed: reduceOnlyTypedDataJson(unsigned),
      async accept(signature) {
        const parsed = parseWatchMandate({ ...unsigned, signature }, { enabled: true });
        if ('problem' in parsed) return { problem: parsed.problem };
        const signer = await watchMandateSigner(parsed.mandate);
        if (signer !== parsed.mandate.account) return { problem: `Signed by ${signer}, not by the account ${parsed.mandate.account}: switch the wallet to the account and sign again.` };
        return { text: `${JSON.stringify(parsed.mandate, null, 2)}\n` };
      },
    },
    out,
    port,
  );
}

/**
 * Serves the page where the account's wallet ends a night watch: its revocation, signed, is added to the list in
 * `out` — the file the server reads before every signature (`RXN_MCP_WATCH_REVOKED`).
 */
export function serveWatchRevokePage(watch: ReduceOnlyMandate, revocation: Revocation, out: string, port = 0): Promise<SignPage> {
  return serve(
    {
      title: 'RXN — revoke your night watch',
      heading: 'Revoke your night watch',
      intro: 'Your wallet signs the end of this watch: from its next check, RXN’s signer refuses everything it asks. It moves no money and costs nothing; the key stays approved on Hyperliquid until you remove it there.',
      words: [['Watch', revocation.runId], ...watchWords(watch).filter(([what]) => what !== 'It may' && what !== 'It may never'), ['Revoked at', new Date(revocation.revokedAt).toUTCString()]],
      account: revocation.account,
      chainId: revocation.chainId,
      typed: watchRevocationJson(revocation),
      async accept(signature) {
        const signed = { ...revocation, signature };
        const signer = await watchRevocationSigner(signed);
        if (signer === null) return { problem: 'signature must be the wallet’s 65-byte signature.' };
        if (signer !== revocation.account) return { problem: `Signed by ${signer}, not by the account ${revocation.account}: switch the wallet to the account and sign again.` };
        const before: unknown = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : [];
        if (!Array.isArray(before)) return { problem: `${out} is not a list of revocations: name another file with --out.` };
        return { text: `${JSON.stringify([...before, signed], null, 2)}\n` };
      },
    },
    out,
    port,
  );
}

async function serve(spec: Signing, out: string, port: number): Promise<SignPage> {
  const secret = randomBytes(16).toString('hex');
  let settle!: (file: string) => void;
  const signed = new Promise<string>((resolve) => (settle = resolve));
  let host = '';
  const server: Server = createServer((request, response) => {
    const send = (status: number, body: string, type = 'application/json') => {
      response.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' });
      response.end(body);
    };
    const origin = request.headers.origin;
    if (request.headers.host !== host || (origin !== undefined && origin !== `http://${host}`)) return send(403, JSON.stringify({ problem: 'Not this page.' }));
    if (request.method === 'GET' && request.url === `/${secret}`) return send(200, page(spec, secret), 'text/html');
    if (request.method !== 'POST' || request.url !== `/${secret}/signature`) return send(404, JSON.stringify({ problem: 'Not found.' }));
    void (async () => {
      try {
        const { signature } = JSON.parse(await bodyOf(request)) as { signature?: unknown };
        const taken = await spec.accept(signature);
        if ('problem' in taken) return send(400, JSON.stringify({ problem: taken.problem }));
        writeFileSync(out, taken.text);
        send(200, JSON.stringify({ ok: true, file: out }));
        settle(out);
      } catch {
        send(400, JSON.stringify({ problem: 'That is not a signature.' }));
      }
    })();
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  host = `127.0.0.1:${typeof address === 'object' && address ? address.port : port}`;
  return { url: `http://${host}/${secret}`, signed, close: () => server.close() };
}
