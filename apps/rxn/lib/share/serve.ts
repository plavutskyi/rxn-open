/**
 * The answers of a card's link, as rxn.gg/markets and /news answer (`../markets/serve.ts`): whole HTML with one
 * style and one small script, both named by hash in the page's own policy, so X's crawler and a reader get the same
 * small page and nothing injected into it runs. The route files under `app/s/` and `app/api/share/` only call these.
 *
 * - `POST /api/share` — the wide card's picture and its facts from the terminal's «Post on X»: a page of this site only,
 *   a few a caller in ten minutes, the picture a PNG or a JPEG of the card's very size, the facts checked one by one. The
 *   answer is the link and its delete key, which only that browser keeps.
 * - `DELETE /api/share/<id>` — with the key, the link and its picture are gone; the page says so within a minute.
 * - `GET /s/<id>` — the card, its result in words, «Trade <market> on RXN»; the `og:` and `twitter:` tags name the card's
 *   own picture, so X shows the card large with the post. Never indexed.
 * - `GET /s/<id>/card.png` — the picture, from the store.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { BAR_SCRIPT } from '../bar/script.ts';
import { footerHtml, headerHtml } from '../chrome.ts';
import { DEFAULT_LOCALE, LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { en, messagesOf } from '../../i18n/messages/index.ts';
import { translator } from '../../i18n/t.ts';
import { esc } from '../news/markdown.ts';
import { FONT_FILES, NEWS_CSS } from '../news/style.ts';
import { dayWord, pctWord, symbolOf, usdWord, type CardLang } from './card.ts';
import { altOf, captionOf, descriptionOf, imagePathOf, isCardImage, isId, isKey, LINK_SIZE, linkOf, newId, newKey, parseFacts, titleOf, tradeHrefOf, UPLOAD_MOST_BYTES, type LinkFacts, type LinkImage } from './link.ts';
import { linkStoreOf, type LinkRecord, type LinkStore, type PostRecord, type ResultsRecord, type TradeRecord } from './links.ts';
import { resultsWords, type ResultFacts, type ResultsLang } from './results.ts';
import { isResultFacts, parseResultFacts, resultsAltOf, resultsDescriptionOf, resultsHrefOf, resultsTitleOf } from './results-link.ts';
import { PARTNER_KEY } from '../partners/keep.ts';
import { PARTNER, REVOKED_CODES } from '../partners/rules.ts';
import { partnerStoreOf } from '../partners/store.ts';

export type Deps = Readonly<{
  store: LinkStore | null;
  /** The site the links name: `https://rxn.gg` on production, the deployment's own address elsewhere. */
  site: string;
  now: number;
  /** On Vercel the edge's `x-real-ip` names the caller; elsewhere a header proves nothing. */
  onVercel: boolean;
  dev?: boolean;
  /** Whether a partner's code is live (`lib/partners`): a code that is not stays off the link. */
  partner?: (code: string) => Promise<boolean>;
  /** What the callers' addresses are hashed with: a secret of the deployment's own. */
  salt?: string;
}>;

const sha = (text: string, enc: 'base64' | 'hex' = 'base64') => createHash('sha256').update(text, 'utf8').digest(enc);

const PRIVATE = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' } as const;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });

/** A page and its picture live a minute on the CDN: a link taken back is gone from rxn.gg within it. */
const PAGE_CACHE = 'public, max-age=60, s-maxage=60';
const IMAGE_CACHE = 'public, max-age=300, s-maxage=60';
/** A link not there is never kept: X's crawler may ask a moment after the link is made, and must not keep «no card». */
const LOST_CACHE = 'no-store';

const WINDOW_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

/**
 * Tries per caller and for everyone together, in ten minutes and in a day — a ceiling on what the store holds and costs.
 * Past the shared one links stop for everyone until it frees: «Post on X» then goes as it did before the links.
 */
export const LIMITS = {
  make: { caller: 12, callerDay: 60, all: 3_000, allDay: 20_000 },
  // Taking a link back is the person's own say: no one else's tries may shut it, so it has no shared ceiling.
  drop: { caller: 30, callerDay: 300, all: Infinity, allDay: Infinity },
} as const;

/**
 * The caller, as the edge names them, hashed with a salt of this deployment's own (an address of four bytes is no
 * secret under a bare hash). An IPv6 address counts by its /64: one machine is given a whole /64, and every address of it.
 */
export function callerOf(ip: string | null, salt: string): string {
  const raw = ip?.trim() || 'unknown';
  return sha(`${salt}|${raw.includes(':') ? v6Net(raw) : raw}`, 'hex').slice(0, 32);
}

/** An IPv6 address's /64: its first four groups once `::` is written out — `2001:db8::1` → `2001:0db8:0000:0000`. */
function v6Net(ip: string): string {
  const bare = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  const [head = '', tail] = bare.split('::');
  const a = head ? head.split(':') : [];
  const b = tail === undefined ? [] : tail ? tail.split(':') : [];
  const groups = tail === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return groups.slice(0, 4).map((g) => g.padStart(4, '0')).join(':');
}

const callerKey = (request: Request, deps: Deps): string => callerOf(deps.onVercel ? request.headers.get('x-real-ip') : 'here', deps.salt ?? '');

async function allowed(store: LinkStore, kind: keyof typeof LIMITS, caller: string, now: number): Promise<boolean> {
  const L = LIMITS[kind];
  if (!(await store.hit(`${kind}:${caller}`, L.caller, WINDOW_MS, now))) return false;
  if (!(await store.hit(`${kind}:day:${caller}`, L.callerDay, DAY_MS, now))) return false;
  if (!Number.isFinite(L.all)) return true;
  if (!(await store.hit(`${kind}:all`, L.all, WINDOW_MS, now))) return false;
  return store.hit(`${kind}:day:all`, L.allDay, DAY_MS, now);
}

/** Sent by a page of this very site: the browser says so, and no other site can make it say so. */
function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

const WORDS = {
  off: 'Links are not open here.',
  bad: 'That request is not one RXN takes.',
  picture: 'That picture is not a card.',
  busy: 'Too many links. Try again in a few minutes.',
  down: 'The link could not be kept. Try again in a minute.',
  key: 'This link was made in another browser.',
} as const;

/** `POST /api/share`: a card's link made, its delete key handed to the browser that made it. */
export async function makeRoute(deps: Deps, request: Request): Promise<Response> {
  const { store } = deps;
  if (!store) return json(503, { error: WORDS.off });
  if (!fromPage(request)) return json(403, { error: WORDS.bad });
  // A browser says the length; a body past it is refused before it is read (and Vercel stops one at 4.5 MB anyway).
  const length = Number(request.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(length) && length > UPLOAD_MOST_BYTES + 64 * 1024) return json(413, { error: WORDS.picture });
  if (!(await allowed(store, 'make', callerKey(request, deps), deps.now))) return json(429, { error: WORDS.busy });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json(400, { error: WORDS.bad });
  }
  const card = form.get('card');
  const raw = form.get('facts');
  if (!(card instanceof Blob) || typeof raw !== 'string' || raw.length > 2_048 || card.size > UPLOAD_MOST_BYTES) return json(400, { error: WORDS.bad });
  // A trade's card or a results card: the facts say which, and each is checked as its own.
  let facts: LinkFacts | ResultFacts | null = null;
  try {
    const parsed: unknown = JSON.parse(raw);
    facts = isResultFacts(parsed) ? parseResultFacts(parsed, deps.now) : parseFacts(parsed, deps.now);
  } catch {
    facts = null;
  }
  if (!facts) return json(400, { error: WORDS.bad });
  const bytes = new Uint8Array(await card.arrayBuffer());
  const type = isCardImage(bytes);
  if (!type) return json(400, { error: WORDS.picture });
  // A partner's code only when the programme knows it: no link carries a word that is no partner's.
  const via = facts.via && deps.partner ? ((await deps.partner(facts.via).catch(() => false)) ? facts.via : null) : null;
  const id = newId();
  const key = newKey();
  const made = { v: 1 as const, type, keyHash: sha(key, 'hex'), day: new Date(deps.now).toISOString().slice(0, 10) };
  const record: LinkRecord = 'kind' in facts ? { ...made, results: { ...facts, via } } : { ...made, facts: { ...facts, via } };
  try {
    await store.put(id, record, bytes);
  } catch (error) {
    console.error('[share] put', error);
    return json(503, { error: WORDS.down });
  }
  return json(201, { id, link: linkOf(id, deps.site), key });
}

/** `DELETE /api/share/<id>`: the link and its picture gone, by the key of the browser that made it. */
export async function dropRoute(deps: Deps, request: Request, id: string): Promise<Response> {
  const { store } = deps;
  if (!store) return json(503, { error: WORDS.off });
  if (!fromPage(request)) return json(403, { error: WORDS.bad });
  const key = request.headers.get('x-share-key');
  if (!isId(id) || !isKey(key)) return json(400, { error: WORDS.bad });
  if (!(await allowed(store, 'drop', callerKey(request, deps), deps.now))) return json(429, { error: WORDS.busy });
  const record = await store.get(id);
  if (!record) return json(200, { gone: true });
  const given = Buffer.from(sha(key, 'hex'), 'hex');
  if (!timingSafeEqual(given, Buffer.from(record.keyHash, 'hex'))) return json(403, { error: WORDS.key });
  await store.drop(id, record.type);
  return json(200, { gone: true });
}

/* --------------------------------------------------------------- page -- */

/** The page's words in `locale`: the share dictionary, English's words for a key a language lacks. */
const langOf = (locale: Locale): CardLang => ({ t: translator(locale, messagesOf(locale), 'share', en), locale });

/**
 * The page's one script. Its words are the page's, on the button it reads (`data-ask`, `data-gone`…): the script itself
 * stays one text in every language, so the policy names one hash. The browser that made this link (`lib/share/mine.ts` keeps its key) sees «Delete this link»; a
 * tap asks once, then the link is gone and the page says so. Any other browser, on a partner's card, is that partner's
 * visit as `rxn.gg/r/<code>` makes one, unless it keeps that very partner's own link (`lib/partners/mine.ts`): the
 * code kept as `lib/partners/keep.ts` keeps it — the first one holds
 * for its days — and the click counted by that very route (its own limits; the redirect it answers is not followed). A
 * crawler runs no script, so a preview fetched by X is no click. Its text is fixed: the policy names it by hash.
 */
export const SHARE_SCRIPT =
  "(function(){var b=document.querySelector('[data-drop]');if(!b)return;var id=b.getAttribute('data-drop'),k=null,all=[];try{all=JSON.parse(localStorage.getItem('rxn.share.mine.v1')||'[]');if(!Array.isArray(all))all=[];all.forEach(function(m){if(m&&m.id===id&&typeof m.key==='string')k=m.key})}catch(e){}" +
  `var via=b.getAttribute('data-via');var own=null;try{own=JSON.parse(localStorage.getItem('rxn.partner.link.v1')||'null')}catch(e){}var self=!!(via&&own&&typeof own.link==='string'&&own.link.slice(-via.length-3)==='/r/'+via);if(!k&&!self&&via&&/^[a-z0-9-]{3,20}$/.test(via)){try{var p=JSON.parse(localStorage.getItem('${PARTNER_KEY}')||'null'),now=Date.now();if(!(p&&typeof p.code==='string'&&typeof p.at==='number'&&now-p.at<=${PARTNER.windowDays * 86_400_000}&&p.at<=now+60000))localStorage.setItem('${PARTNER_KEY}',JSON.stringify({code:via,at:now,joined:[]}))}catch(e){}fetch('/r/'+via+'?c=card',{redirect:'manual',credentials:'omit'}).catch(function(){})}` +
  "if(!k)return;b.hidden=false;var gone=b.getAttribute('data-gone'),line=b.getAttribute('data-gone-line'),fail=b.getAttribute('data-fail');b.addEventListener('click',function(){if(!confirm(b.getAttribute('data-ask')))return;b.disabled=true;fetch('/api/share/'+id,{method:'DELETE',headers:{'x-share-key':k}}).then(function(r){if(!r.ok)throw r;try{localStorage.setItem('rxn.share.mine.v1',JSON.stringify(all.filter(function(m){return!m||m.id!==id})))}catch(e){}var m=document.querySelector('[data-card]');if(m){m.innerHTML='<div class=\"lost\"><div><h1 class=\"h1\"></h1><p></p></div></div>';m.querySelector('h1').textContent=gone;m.querySelector('p').textContent=line}}).catch(function(){b.disabled=false;b.textContent=fail})})})();";

const OWN = `
[hidden]{display:none!important}
.sh{position:relative;padding:48px 0 64px;background:radial-gradient(80% 120% at 85% -20%,rgba(153,69,255,.18),transparent 60%),radial-gradient(60% 90% at 0% -30%,rgba(255,104,28,.10),transparent 60%)}
.sh-in{width:var(--field);margin-inline:auto;display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:40px;align-items:center}
.sh-card{display:block;width:100%;height:auto;aspect-ratio:${LINK_SIZE.width}/${LINK_SIZE.height};border-radius:6px;background:#0b0a14;box-shadow:0 30px 80px -40px rgba(153,69,255,.55)}
.sh-act{min-width:0}
.sh-act .kicker{margin-bottom:14px}
.sh-name{margin:0;font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;letter-spacing:-.005em;line-height:1;font-size:clamp(30px,3.6vw,48px)}
.sh-fig{display:block;margin-top:10px;font-size:clamp(44px,5.4vw,72px)}
.sh-fig.up{color:var(--long)}
.sh-fig.down{color:#ff4b3a}
.sh-cap{margin:12px 0 0;color:var(--text-dim);font-size:15px;line-height:1.5}
.sh-go{margin-top:28px}
.sh-go .go{height:52px;padding:0 28px;font-family:var(--figures);font-size:14px}
.sh-note{margin:18px 0 0;color:var(--text-faint);font-size:13px;line-height:1.5}
.sh-drop{margin-top:14px;height:36px;font-size:12px;cursor:pointer;border:0;color:var(--text-dim)}
.sh .chip.practice{color:#4fd1ff;background:rgba(79,209,255,.1);box-shadow:inset 0 0 0 1px rgba(79,209,255,.35)}
.sh-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:22px 0 0;padding:0}
.sh-stats div{min-width:0;padding:10px 12px;border-radius:8px;background:rgba(238,241,255,.04);box-shadow:inset 0 0 0 1px rgba(238,241,255,.08)}
.sh-stats dt{color:var(--text-faint);font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.sh-stats dd{margin:4px 0 0;font-family:var(--figures);font-weight:800;font-size:18px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.sh-stats dd.up{color:var(--long)}.sh-stats dd.down{color:#ff4b3a}
@media (max-width:860px){.sh{padding:24px 0 40px}.sh-in{grid-template-columns:1fr;gap:24px}.sh-go .go{width:100%}.sh-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;

export const SHARE_CSS = `${NEWS_CSS}${OWN}`;

/** The policy of a link's page: its one style and one script by hash; its picture and its own API; nothing else. */
export function shareCsp(dev = false): string {
  return [
    "default-src 'none'",
    `script-src 'sha256-${sha(SHARE_SCRIPT)}' 'sha256-${sha(BAR_SCRIPT)}'`,
    `style-src 'sha256-${sha(SHARE_CSS)}'`,
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

function head(title: string, description: string, meta: string, locale: Locale): string {
  const { t } = langOf(locale);
  return [
    `<!doctype html><html lang="${LOCALE_INFO[locale].tag}"><head><meta charset="utf-8">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#06050c"><meta name="color-scheme" content="dark"><meta name="format-detection" content="telephone=no">',
    `<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="noindex, nofollow">`,
    meta,
    '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-icon.png">',
    FONT_FILES.map((f) => `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`).join(''),
    `<style>${SHARE_CSS}</style></head><body><a class="skip" href="#main">${esc(t('link.skip'))}</a>`,
  ].join('');
}

const tail = (locale: Locale = DEFAULT_LOCALE) => `${footerHtml(locale)}<script>${SHARE_SCRIPT}</script></body></html>`;

/** A link's whole page: the card, the result in words, the way into the terminal — in `locale`. Pure. */
export function sharePage(id: string, record: TradeRecord, site: string, locale: Locale = 'en'): string {
  const f = record.facts;
  const lang = langOf(locale);
  const { t } = lang;
  const url = linkOf(id, site);
  const image = `${site.replace(/\/+$/, '')}${imagePathOf(id, record.type)}`;
  const title = titleOf(f, lang);
  const description = descriptionOf(f, lang);
  const alt = altOf(f, lang);
  const og = [
    ['og:type', 'website'],
    ['og:site_name', 'RXN'],
    ['og:locale', LOCALE_INFO[locale].og],
    ['og:url', url],
    ['og:title', title],
    ['og:description', description],
    ['og:image', image],
    ['og:image:type', record.type],
    ['og:image:width', String(LINK_SIZE.width)],
    ['og:image:height', String(LINK_SIZE.height)],
    ['og:image:alt', alt],
  ];
  const tw = [
    ['twitter:card', 'summary_large_image'],
    ['twitter:site', '@rxn_gg'],
    ['twitter:title', title],
    ['twitter:description', description],
    ['twitter:image', image],
    ['twitter:image:alt', alt],
  ];
  const meta = `${og.map(([p, c]) => `<meta property="${p}" content="${esc(c!)}">`).join('')}${tw.map(([n, c]) => `<meta name="${n}" content="${esc(c!)}">`).join('')}`;
  const symbol = symbolOf(f.coin);
  // The card's own tone: a result the card writes as zero is neither.
  const tone = Number(pctWord(f.pct).replace(/[^\d.]/g, '')) === 0 ? '' : f.pct > 0 ? ' up' : ' down';
  const kicker = `<div class="kicker">${f.practice ? `<span class="chip practice">${esc(t('card.practice'))}</span>` : ''}<span class="rubric">${esc(t('link.side', { side: f.side }))}</span><span>${esc(t('link.state', { state: f.state }))}</span></div>`;
  const money = f.pnl !== null ? ` · ${usdWord(f.pnl)}` : '';
  // The words of the delete button's script: it reads them from the button (`SHARE_SCRIPT`).
  const drop = [['data-ask', t('link.dropAsk')], ['data-gone', t('link.dropped')], ['data-gone-line', t('link.droppedLine')], ['data-fail', t('link.dropFailed')]].map(([k, v]) => ` ${k}="${esc(v!)}"`).join('');
  const main = [
    `<section class="sh" data-card><div class="sh-in">`,
    `<img class="sh-card" src="${esc(imagePathOf(id, record.type))}" width="${LINK_SIZE.width / 2}" height="${LINK_SIZE.height / 2}" alt="${esc(alt)}">`,
    `<div class="sh-act">${kicker}<h1 class="sh-name">${esc(t('link.name', { symbol, side: f.side }))}<span class="sh-fig${tone}">${esc(pctWord(f.pct))}</span></h1>`,
    `<p class="sh-cap">${esc(t('link.caption', { caption: captionOf(f, lang), money, day: dayWord(Date.parse(`${f.day}T00:00:00Z`), lang) }))}</p>`,
    `<div class="sh-go"><a class="go" href="${esc(tradeHrefOf(f))}">${esc(t('link.trade', { symbol }))}</a></div>`,
    `<p class="sh-note">${esc(f.practice ? t('link.notePractice') : t('link.noteLive'))} ${esc(t('link.noteRest'))}</p>`,
    `<button type="button" class="quiet sh-drop" data-drop="${esc(id)}"${f.via ? ` data-via="${esc(f.via)}"` : ''}${drop} hidden>${esc(t('link.drop'))}</button>`,
    `</div></div></section>`,
  ].join('');
  return `${head(title, description, meta, locale)}${headerHtml(null, locale)}<main id="main">${main}</main>${tail(locale)}`;
}

/** The results card's words in `locale`: its dictionary, English's words for a key a language lacks. */
const resultsLangOf = (locale: Locale): ResultsLang => ({ t: translator(locale, messagesOf(locale), 'results', en), locale });

/**
 * A results card's whole page: the card, whose results and the period, the large figure and what it is of, the
 * figures as the card writes them, the way on — the terminal, or the agent's page — in `locale`. The same tags and the
 * same delete and partner script a trade's card has (`SHARE_SCRIPT`). Pure.
 */
export function resultsPage(id: string, record: ResultsRecord, site: string, locale: Locale = 'en'): string {
  const f = record.results;
  const share = langOf(locale);
  const lang = resultsLangOf(locale);
  const { t } = lang;
  const words = resultsWords(f, lang);
  const url = linkOf(id, site);
  const image = `${site.replace(/\/+$/, '')}${imagePathOf(id, record.type)}`;
  const title = resultsTitleOf(f, lang);
  const description = resultsDescriptionOf(f, lang);
  const alt = resultsAltOf(f, lang);
  const og = [
    ['og:type', 'website'],
    ['og:site_name', 'RXN'],
    ['og:locale', LOCALE_INFO[locale].og],
    ['og:url', url],
    ['og:title', title],
    ['og:description', description],
    ['og:image', image],
    ['og:image:type', record.type],
    ['og:image:width', String(LINK_SIZE.width)],
    ['og:image:height', String(LINK_SIZE.height)],
    ['og:image:alt', alt],
  ];
  const tw = [
    ['twitter:card', 'summary_large_image'],
    ['twitter:site', '@rxn_gg'],
    ['twitter:title', title],
    ['twitter:description', description],
    ['twitter:image', image],
    ['twitter:image:alt', alt],
  ];
  const meta = `${og.map(([p, c]) => `<meta property="${p}" content="${esc(c!)}">`).join('')}${tw.map(([n, c]) => `<meta name="${n}" content="${esc(c!)}">`).join('')}`;
  const tone = words.tone === 'up' ? ' up' : words.tone === 'down' ? ' down' : '';
  // The heading names whose results; the kicker says the period alone.
  const kicker = `<div class="kicker">${f.practice ? `<span class="chip practice">${esc(share.t('card.practice'))}</span>` : ''}<span class="rubric">${esc(words.period)}</span></div>`;
  const drop = [['data-ask', share.t('link.dropAsk')], ['data-gone', share.t('link.dropped')], ['data-gone-line', share.t('link.droppedLine')], ['data-fail', share.t('link.dropFailed')]].map(([k, v]) => ` ${k}="${esc(v!)}"`).join('');
  const stats = words.stats.map((s) => `<div><dt>${esc(s.label)}</dt><dd${s.tone === 'up' || s.tone === 'down' ? ` class="${s.tone}"` : ''}>${esc(s.value)}</dd></div>`).join('');
  const go = f.scope === 'agent' && f.agent ? t('link.agent', { name: f.name ?? '' }) : t('link.trade');
  const note = f.practice ? t('link.notePractice') : f.scope === 'agent' ? t('link.noteAgent') : t('link.noteLive');
  const main = [
    `<section class="sh" data-card><div class="sh-in">`,
    `<img class="sh-card" src="${esc(imagePathOf(id, record.type))}" width="${LINK_SIZE.width / 2}" height="${LINK_SIZE.height / 2}" alt="${esc(alt)}">`,
    `<div class="sh-act">${kicker}<h1 class="sh-name">${esc(t('link.who', { scope: f.scope, name: f.name ?? '' }))}<span class="sh-fig${tone}">${esc(words.figure)}</span></h1>`,
    `<p class="sh-cap">${esc(words.caption)}${words.second ? ` · ${esc(words.second)}` : ''} · ${esc(words.source)}</p>`,
    `<dl class="sh-stats">${stats}</dl>`,
    `<div class="sh-go"><a class="go" href="${esc(resultsHrefOf(f))}">${esc(go)}</a></div>`,
    `<p class="sh-note">${esc(note)} ${esc(f.practice ? t('link.noteRestPractice') : t('link.noteRest'))}${f.via || f.scope === 'agent' ? ` ${esc(t('link.noteEarn'))}` : ''}</p>`,
    `<button type="button" class="quiet sh-drop" data-drop="${esc(id)}"${f.via ? ` data-via="${esc(f.via)}"` : ''}${drop} hidden>${esc(share.t('link.drop'))}</button>`,
    `</div></div></section>`,
  ].join('');
  return `${head(title, description, meta, locale)}${headerHtml(null, locale)}<main id="main">${main}</main>${tail(locale)}`;
}

/**
 * A post of RXN's own on X (`post.ts`): the card of the post large, its title, the way into the terminal on its market.
 * The same tags a trader's card has, so X shows the post's card under the link. Pure.
 */
export function postPage(id: string, record: PostRecord, site: string): string {
  const p = record.post;
  const url = linkOf(id, site);
  const image = `${site.replace(/\/+$/, '')}${imagePathOf(id, record.type)}`;
  const title = `${p.title} · RXN`;
  const description = p.coin ? `${p.title} — the card RXN posted on X. Trade ${symbolOf(p.coin)} perps on Hyperliquid in RXN.` : `${p.title} — the card RXN posted on X.`;
  const alt = `RXN card: ${p.title}.`;
  const og = [
    ['og:type', 'website'],
    ['og:site_name', 'RXN'],
    ['og:locale', 'en_US'],
    ['og:url', url],
    ['og:title', title],
    ['og:description', description],
    ['og:image', image],
    ['og:image:type', record.type],
    ['og:image:width', String(p.width)],
    ['og:image:height', String(p.height)],
    ['og:image:alt', alt],
  ];
  const tw = [
    ['twitter:card', 'summary_large_image'],
    ['twitter:site', '@rxn_gg'],
    ['twitter:title', title],
    ['twitter:description', description],
    ['twitter:image', image],
    ['twitter:image:alt', alt],
  ];
  const meta = `${og.map(([k, c]) => `<meta property="${k}" content="${esc(c!)}">`).join('')}${tw.map(([n, c]) => `<meta name="${n}" content="${esc(c!)}">`).join('')}`;
  const go = p.coin ? `Trade ${symbolOf(p.coin)} on RXN` : 'Open the terminal';
  const main = [
    `<section class="sh" data-card><div class="sh-in">`,
    `<img class="sh-card" src="${esc(imagePathOf(id, record.type))}" width="${Math.round(p.width / 2)}" height="${Math.round(p.height / 2)}" alt="${esc(alt)}">`,
    `<div class="sh-act"><div class="kicker"><span class="rubric">RXN on X</span><span>${esc(dayWord(Date.parse(`${p.day}T00:00:00Z`)))}</span></div><h1 class="sh-name">${esc(p.title)}</h1>`,
    `<p class="sh-cap">Numbers read from Hyperliquid when the card was drawn; markets move.</p>`,
    `<div class="sh-go"><a class="go" href="${esc(p.target)}">${esc(go)}</a></div>`,
    `</div></div></section>`,
  ].join('');
  return `${head(title, description, meta, 'en')}${headerHtml(null)}<main id="main">${main}</main>${tail()}`;
}

/** The page of a link that is not, or no longer, there — in `locale`. */
export function lostSharePage(locale: Locale = 'en'): string {
  const { t } = langOf(locale);
  const main = `<div class="lost"><div><h1 class="h1">${esc(t('link.lostTitle'))}</h1><p>${esc(t('link.lostLine'))}</p><div class="row center"><a class="go" href="/trade">${esc(t('link.lostGo'))}</a></div></div></div>`;
  return `${head(t('link.lostPageTitle'), t('link.lostDescription'), '', locale)}${headerHtml(null, locale)}<main id="main">${main}</main>${tail(locale)}`;
}

const page = (body: string, status: number, cache: string, dev?: boolean) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': shareCsp(dev), 'Cache-Control': cache, 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'strict-origin-when-cross-origin' } });

/** `GET /s/<id>`: the card's page; a store that does not answer gets the short page, uncached. */
export async function pageRoute(deps: Deps, id: string): Promise<Response> {
  if (!isId(id) || !deps.store) return page(lostSharePage(), 404, LOST_CACHE, deps.dev);
  try {
    const kept = await deps.store.get(id);
    if (!kept) return page(lostSharePage(), 404, LOST_CACHE, deps.dev);
    /* A post of RXN's own (`post.ts`): its own page, no partner's code. */
    if ('post' in kept) return page(postPage(id, kept, deps.site), 200, PAGE_CACHE, deps.dev);
    if ('results' in kept) {
      const code = kept.results.via;
      const live = code && deps.partner ? ((await deps.partner(code).catch(() => false)) ? code : null) : null;
      return page(resultsPage(id, live === code ? kept : { ...kept, results: { ...kept.results, via: live } }, deps.site), 200, PAGE_CACHE, deps.dev);
    }
    // A partner's code as the programme knows it now: one taken back since the card was made binds no one.
    const via = kept.facts.via && deps.partner ? ((await deps.partner(kept.facts.via).catch(() => false)) ? kept.facts.via : null) : null;
    const record = via === kept.facts.via ? kept : { ...kept, facts: { ...kept.facts, via } };
    return page(sharePage(id, record, deps.site), 200, PAGE_CACHE, deps.dev);
  } catch (error) {
    console.error('[share] page', error);
    return page(lostSharePage(), 503, 'no-store', deps.dev);
  }
}

/** `GET /s/<id>/card.png` (or `.jpg`): the card's picture, from the store. */
export async function imageRoute(deps: Deps, id: string, file: string): Promise<Response> {
  const lost = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': LOST_CACHE, 'Content-Security-Policy': "default-src 'none'" } });
  const type: LinkImage | null = file === 'card.png' ? 'image/png' : file === 'card.jpg' ? 'image/jpeg' : null;
  if (!isId(id) || !type || !deps.store) return lost();
  try {
    const record = await deps.store.get(id);
    if (!record || record.type !== type) return lost();
    const bytes = await deps.store.image(id, type);
    if (!bytes) return lost();
    return new Response(bytes as BodyInit, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(bytes.byteLength), 'Cache-Control': IMAGE_CACHE, 'Content-Security-Policy': "default-src 'none'", 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) {
    console.error('[share] image', error);
    return new Response('Unavailable', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
}

/** The deps of a request: the store, the site the links name, the partner programme's codes. Server only. */
export function depsOf(request: Request | null): Deps {
  const production = process.env.VERCEL_ENV === 'production';
  const partners = partnerStoreOf();
  return {
    store: linkStoreOf(),
    site: production || !request ? 'https://rxn.gg' : new URL(request.url).origin,
    now: Date.now(),
    onVercel: Boolean(process.env.VERCEL),
    dev: process.env.NODE_ENV === 'development',
    salt: sha(`rxn-share|${process.env.BLOB_READ_WRITE_TOKEN ?? process.env.KV_REST_API_TOKEN ?? 'here'}`, 'hex'),
    partner: partners ? async (code) => !REVOKED_CODES.includes(code) && (await partners.byCode(code)) !== null : undefined,
  };
}

/** `GET /api/cron/share`: Vercel Cron's daily call (`CRON_SECRET`): the pictures of links that are gone leave the Blob. */
export async function sweepRoute(deps: Deps, request: Request, allowed: boolean | null): Promise<Response> {
  if (allowed !== true) return json(allowed === null ? 503 : 401, { error: WORDS.bad });
  if (!deps.store) return json(200, { swept: 0, store: false });
  return json(200, { swept: await deps.store.sweep(deps.now) });
}

/** Vercel Cron's call: the project's `CRON_SECRET` as a bearer token; null without the secret — then nothing runs. */
export function cronAllowed(request: Request, env: Readonly<Record<string, string | undefined>> = process.env): boolean | null {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return null;
  const auth = request.headers.get('authorization') ?? '';
  const given = Buffer.from(sha(auth.startsWith('Bearer ') ? auth.slice(7) : '', 'hex'), 'hex');
  return timingSafeEqual(given, Buffer.from(sha(secret, 'hex'), 'hex'));
}
