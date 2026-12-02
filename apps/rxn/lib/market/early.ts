import type { FirstAnswer, FirstPage } from './first.ts';
import { openDesktopSocket } from '../workspace/desktop-ws.ts';
import { desktopNet } from '../workspace/network.ts';

/**
 * What a trading page starts before its code arrives (`components/EarlyScript.tsx`): one small inline script, run as the
 * HTML is read, asks RXN's server for the first screen (`first.ts`) and opens the sockets to Hyperliquid — a socket takes
 * half a second to open, and the page's code would only start opening it a second later. The page's code takes both up
 * where they stand (`earlyFirst`, `openWebSocket`); a socket nobody took is closed after a while.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** Where a page asks for its first screen (`app/api/market/first`). */
export const FIRST_PATH = '/api/market/first';

/** The oldest read a page takes from a first screen, by the read's own `at`, ms: as long as it keeps its own candles. */
export const FIRST_FRESH_MS = 15_000;

/** Where the script leaves what it started, on `window`. */
export const EARLY_KEY = '__rxnEarly';

/** How long a socket the script opened waits to be taken, ms; then it is closed. */
export const EARLY_SOCKET_MS = 15_000;

/** The person's chart choices (`lib/chart/prefs.ts` `CHART_KEY`) and the spot chart's interval (`SpotChart.tsx`). */
const CHART_KEY = 'rxn.chart.v1';
const SPOT_FRAME_KEY = 'rxn.spot.frame.v1';
/** The desk's layout (`lib/workspace/store.ts` `DESK_KEY`): the charts of its page in sight, read by their perp and interval. */
const DESK_KEY = 'rxn.desk.v1';
/** The most charts one first screen reads (`first.ts` `FIRST_CHARTS`). */
const FIRST_CHARTS = 4;

type Early = { first: Promise<FirstAnswer | null>[]; sockets: (WebSocket & { __rxnOpen?: 1; __rxnTaken?: 1 })[] };

/**
 * The inline script of a page: `page` — which first screen; `socket` — the venue's socket address; `sockets` — how many
 * to open (the market's and the chart's); `wide` — from what width the terminal is the desk's, whose chart keeps its
 * interval under `trade` rather than `phone`. Plain script, no module, nothing but what it is given.
 */
export function earlyScript(o: Readonly<{ page: Exclude<FirstPage, 'lists' | 'candles'>; socket: string; sockets: number; wide: number }>): string {
  const s = JSON.stringify;
  return `(function(w){try{if(w[${s(EARLY_KEY)}])return;var page=${s(o.page)},q=new URLSearchParams(location.search),coin=q.get("market"),frame=null,ok=/^\\d{1,2}[mhD]$/;
function kept(k){try{return w.localStorage.getItem(k)}catch(e){return null}}
if(page==="spot"){var seg=/\\/spot\\/([^/]+)\\/?$/.exec(location.pathname);if(seg)try{coin=decodeURIComponent(seg[1])}catch(e){}frame=kept(${s(SPOT_FRAME_KEY)})||"1h"}
var charts=[];if(page==="desk"){try{var d=JSON.parse(kept(${s(DESK_KEY)})||"null"),pg=null,i;if(d&&d.pages)for(i=0;i<d.pages.length;i++)if(d.pages[i].id===d.active)pg=d.pages[i];
var walk=function(n){if(!n||charts.length>=${FIRST_CHARTS})return;if(n.kind==="tabs"){var x=d.windows[n.active];if(x&&x.type==="chart"&&x.instrument&&x.instrument.kind==="perp"){var f=String((x.settings&&x.settings.frame)||"1m").replace(/^(\\d+)d$/,"$1D");if(ok.test(f))charts.push((x.instrument.dex?x.instrument.dex+":":"")+x.instrument.coin+"@"+f)}}else if(n.children)for(var j=0;j<n.children.length;j++)walk(n.children[j])};
if(pg){walk(pg.root);for(i=0;pg.floats&&i<pg.floats.length;i++)walk(pg.floats[i].tabs)}else if(!d)charts.push("BTC@1m")}catch(e){}}
if(page==="trade"){frame="1h";try{var c=JSON.parse(kept(${s(CHART_KEY)})||"null"),t=c&&c[w.innerWidth>=${o.wide}?"trade":"phone"];if(t&&t.mode&&t.mode!=="candles")frame=null;else if(t&&typeof t.frame==="string")frame=t.frame}catch(e){}}
if(coin&&!/^[A-Za-z0-9@._-]{1,24}(?:[:/][A-Za-z0-9._-]{1,24})?$/.test(coin))coin=null;if(frame&&!ok.test(frame))frame=null;
function ask(p,c,i,k){return fetch(${s(FIRST_PATH)}+"?p="+p+(c?"&c="+encodeURIComponent(c):"")+(i?"&i="+i:"")+(k?"&k="+encodeURIComponent(k):""),{credentials:"same-origin",priority:"high"}).then(function(r){return r.ok?r.json():null}).catch(function(){return null})}
var first=[ask(page,coin,frame,charts.join(","))];if(page==="trade")first.push(ask("lists",null,null));
var sockets=[];if(typeof WebSocket==="function")for(var n=0;n<${o.sockets};n++)(function(){var x=new WebSocket(${s(o.socket)});x.addEventListener("open",function(){x.__rxnOpen=1});sockets.push(x)})();
if(sockets.length)setTimeout(function(){for(var i=0;i<sockets.length;i++)if(!sockets[i].__rxnTaken)sockets[i].close()},${EARLY_SOCKET_MS});
w[${s(EARLY_KEY)}]={first:first,sockets:sockets}}catch(e){}})(window);`;
}

const early = (): Early | null => (typeof window === 'undefined' ? null : ((window as unknown as Record<string, Early | undefined>)[EARLY_KEY] ?? null));

/** The first screen the page's script asked for: its answers as they come; empty where no script ran. */
export function earlyFirst(): readonly Promise<FirstAnswer | null>[] {
  return early()?.first ?? [];
}

/**
 * A socket to `url` for a feed: one the page's script opened, while one is still opening or open and nobody took it;
 * else a new one. A socket taken after it opened says so to its new owner as it would have: its `onopen` is called once
 * the operator has set it, so the operator's asks go out as on any socket.
 */
export function openWebSocket(url: string): WebSocket {
  if (desktopNet()?.wsOpen) {
    /* Inside RXN Desktop, route via the proxy-aware Rust tunnel adapter instead of any pre-opened direct browser socket. */
    for (const sock of early()?.sockets ?? []) {
      if (!sock.__rxnTaken) {
        sock.__rxnTaken = 1;
        try {
          sock.close();
        } catch {
          /* Ignore. */
        }
      }
    }
    return openDesktopSocket(url) as unknown as WebSocket;
  }
  const sockets = early()?.sockets ?? [];
  const found = sockets.find((x) => !x.__rxnTaken && x.url === url && (x.readyState === WebSocket.CONNECTING || x.readyState === WebSocket.OPEN));
  if (!found) return new WebSocket(url);
  found.__rxnTaken = 1;
  if (found.__rxnOpen) setTimeout(() => found.readyState === WebSocket.OPEN && found.onopen?.(new Event('open')), 0);
  return found;
}
