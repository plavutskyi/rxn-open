/**
 * The pages a person or someone checking the connector opens in a browser beside `/mcp` (`http.ts`): `/` — what this server is, where to
 * connect, every tool as the server lists it and whether it only reads, the limits; `/privacy` and `/terms` — the
 * connector's own texts (`legal.ts`), the links the connector directory asks for (README, «Claude's connector directory»).
 *
 * The tools on `/` come from the server itself, never from a second list: what the page says is what `tools/list` says.
 * Plain HTML in RXN's colours, nothing loaded from anywhere (`PAGE_HEADERS` forbids it), readable at 390 px.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { LEGAL, PRIVACY, TERMS, type LegalText } from './legal.ts';
import type { McpServer } from './protocol.ts';

export type PageOptions = Readonly<{
  /** The address the world reaches `/mcp` at (`RXN_MCP_PUBLIC_URL`); the path alone when not said. */
  publicUrl?: string | null;
  path?: string;
  /** The paces this server holds, to say them. */
  perAddress?: number | null;
}>;

export const PAGE_HEADERS: Readonly<Record<string, string>> = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'public, max-age=300',
};

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const STYLE = `
:root{--ink:#0b0a14;--card:#161228;--edge:rgba(153,69,255,.24);--violet:#9945ff;--violet-soft:#c9a2ff;--action:#ff681c;--long:#14f195;--text:#eef1ff;--dim:rgba(238,241,255,.66);--line:rgba(238,241,255,.09);color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--ink);color:var(--text);font:15px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:780px;margin:0 auto;padding:32px 16px 56px}
header{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:8px}
.mark{font-weight:800;letter-spacing:.08em;font-size:22px}
.mark span{color:var(--action)}
.tag{color:var(--violet-soft);font-size:13px;border:1px solid var(--edge);border-radius:999px;padding:1px 10px}
h1{font-size:26px;line-height:1.25;margin:8px 0 12px}
h2{font-size:18px;margin:32px 0 8px}
p,li{color:var(--dim)}
strong{color:var(--text)}
a{color:var(--violet-soft)}
code{font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:rgba(6,5,12,.65);border:1px solid var(--line);border-radius:6px;padding:1px 6px;overflow-wrap:anywhere}
.url{display:block;padding:10px 12px;margin:8px 0;font-size:14px;color:var(--text)}
.tools{display:grid;gap:10px;margin:12px 0 0;padding:0;list-style:none}
.tool{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.tool .top{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.tool .name{color:var(--text)}
.tool p{margin:6px 0 0;font-size:14px}
.kind{font-size:12px;border-radius:999px;padding:0 8px;border:1px solid}
.kind.read{color:var(--long);border-color:rgba(20,241,149,.35)}
.kind.write{color:var(--action);border-color:rgba(255,104,28,.45)}
nav{display:flex;gap:16px;flex-wrap:wrap;margin:24px 0 0;padding-top:16px;border-top:1px solid var(--line)}
.note{font-size:13px}
`;

function shell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<header><span class="mark">RX<span>N</span></span><span class="tag">MCP server</span></header>
${body}
<nav><a href="/">Server</a><a href="/privacy">Privacy policy</a><a href="/terms">Terms of use</a><a href="${LEGAL.site}">rxn.gg</a><a href="mailto:${LEGAL.contact}">${LEGAL.contact}</a></nav>
</main>
</body>
</html>
`;
}

function home(server: McpServer, options: PageOptions): string {
  const path = options.path ?? '/mcp';
  const url = options.publicUrl ?? path;
  const reads = server.tools.every((t) => t.annotations.readOnlyHint === true);
  const tools = server.tools
    .map((t) => {
      const read = t.annotations.readOnlyHint === true;
      const kind = read ? '<span class="kind read">read only</span>' : `<span class="kind write">${t.annotations.destructiveHint ? 'acts — asks first' : 'may write'}</span>`;
      return `<li class="tool"><div class="top"><code class="name">${escape(t.name)}</code><strong>${escape(t.title)}</strong>${kind}</div><p>${escape(t.description)}</p></li>`;
    })
    .join('\n');
  const limits = [
    server.limits.maxResultChars ? `an answer is at most ${server.limits.maxResultChars.toLocaleString('en-US')} characters — past it the tool says what to ask for instead` : null,
    server.limits.callsPerMinute ? `${server.limits.callsPerMinute} tool calls a minute on one connection` : null,
    options.perAddress ? `${options.perAddress} requests a minute from one network address` : null,
    'Hyperliquid’s own weight a minute for RXN’s server: past it a call says when to ask again',
  ].filter((x): x is string => x !== null);
  return shell(
    `${server.info.title} — MCP server`,
    `<h1>${escape(server.info.description ?? 'RXN for agents: live Hyperliquid perps data over MCP.')}</h1>
<p>${reads ? 'Every tool here only reads: nothing signs, nothing sends an order, nothing moves money.' : 'This server also trades, through a key and within a mandate its owner signed; the tools that act are marked.'} Prices are Hyperliquid’s own. Information, not financial advice — RXN makes no promise of profit; leverage can lose all of the margin.</p>
<h2>Connect</h2>
<code class="url">${escape(url)}</code>
<p>Streamable HTTP, no sign-in. In Claude: <strong>Settings → Connectors → Add custom connector</strong>, and paste the address. Server ${escape(server.info.name)} ${escape(server.info.version)}.</p>
<h2>Tools (${server.tools.length})</h2>
<ul class="tools">
${tools}
</ul>
<h2>Limits</h2>
<ul>${limits.map((l) => `<li>${escape(l)}</li>`).join('')}</ul>
<p class="note">Try: “What are the biggest movers among stocks on Hyperliquid right now?” · “I’ll risk $30 on a BTC long with a stop at 104,500 — what size at 5×?” · “Which markets pay the most funding to shorts?” · “Any earnings or CPI before Friday that should change my TSLA leverage?”</p>`,
  );
}

function legal(text: LegalText): string {
  const sections = text.sections
    .map((s) => `<h2>${escape(s.heading)}</h2>${(s.points ?? []).length ? `<ul>${s.points!.map((p) => `<li>${escape(p)}</li>`).join('')}</ul>` : ''}${(s.paragraphs ?? []).map((p) => `<p>${escape(p)}</p>`).join('')}`)
    .join('\n');
  return shell(text.title, `<h1>${escape(text.title)}</h1>\n<p class="note">Effective ${escape(LEGAL.effective)}</p>\n<p>${escape(text.intro)}</p>\n${sections}`);
}

/** The page at a path, or null — not a page. */
export function pageAt(pathname: string, server: McpServer, options: PageOptions = {}): string | null {
  if (pathname === '/') return home(server, options);
  if (pathname === '/privacy') return legal(PRIVACY);
  if (pathname === '/terms') return legal(TERMS);
  return null;
}
