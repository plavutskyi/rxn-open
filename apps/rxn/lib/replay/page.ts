/**
 * The page of a trade's replay, rxn.gg/replay/<id>, written whole by the server as a card's link is
 * (`lib/share/serve.ts`): one style and one small script, both named by hash in the page's own policy, so X's crawler,
 * Telegram's and a reader get the same page and nothing injected into it runs.
 *
 * - **The chart**: the market's candles of those days with the trade on them — its band, the entry, each stop and
 *   take-profit as long as it stood, the exit, every fill on its candle — twice, the wide drawing and the phone's.
 * - **The replay**: the page shows the whole trade; «Play» walks it candle by candle — the candles, the marks and the
 *   levels come in as they came, the net so far reads off each candle (the engine's frames, written here as words), and
 *   the slider moves through it by hand. A reader who asked for less motion sees it whole and plays it at will.
 * - **One line of result**: after fees and funding, how it ended, how long it was held — then the figures: entry, stop,
 *   exit, fees, funding. Dollars only when the person showed them; the wallet and its fills on Hyperliquid's explorer only
 *   when the person showed the wallet.
 * - «Trade <market> on RXN» with the replay's `ref` mark (`lib/ref.ts`), and «Delete this link» for the browser that made it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import { BAR_SCRIPT } from '../bar/script.ts';
import { footerHtml, headerHtml } from '../chrome.ts';
import { LOCALE_INFO, type Locale } from '../../i18n/config.ts';
import { en, messagesOf } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import { esc } from '../news/markdown.ts';
import { FONT_FILES, NEWS_CSS } from '../news/style.ts';
import { dayWord, pctWord, priceWord, symbolOf, usdWord } from '../share/card.ts';
import { proofLinkOf, type ReplayView } from '../../engine/replay.ts';
import { chartOf, NARROW, WIDE, type ChartBox } from './chart.ts';
import type { ReplayRecord } from './store.ts';
import { cardPathOf, replayLinkOf, tradeHrefOf } from './link.ts';

export { cardPathOf, isReplayId, REPLAY_PATH, REPLAY_REF, replayLinkOf, tradeHrefOf } from './link.ts';

/** The picture of a replay: X's large card, 1200 × 630 (`card.tsx`). */
export const CARD_SIZE = { width: 1200, height: 630 } as const;

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64');

export type ReplayLang = Readonly<{ t: T<'replay'>; locale: Locale }>;
export const langOf = (locale: Locale): ReplayLang => ({ t: translator(locale, messagesOf(locale), 'replay', en), locale });

/* -------------------------------------------------------------- words -- */

const MINUTE = 60_000;

/** How long it was held: to the minute with the wallet shown, roughly without — a time to the minute would pick it out. */
export function heldWords(ms: number, exact: boolean, { t }: Pick<ReplayLang, 't'>): string {
  const m = Math.max(0, Math.round(ms / MINUTE));
  const h = Math.floor(m / 60);
  if (!exact) return h < 1 ? t('page.under') : h < 48 ? t('page.about', { h }) : t('page.aboutDays', { d: Math.round(h / 24) });
  if (m < 60) return t('page.minutes', { m: Math.max(1, m) });
  if (h < 48) return t('page.hours', { h, m: String(m % 60).padStart(2, '0') });
  return t('page.days', { d: Math.floor(h / 24), h: h % 24 });
}

/** How it ended, in words: the dictionary's case for each end (`tp` — the take-profit). */
export const endWords = (view: Pick<ReplayView, 'end'>, t: T<'replay'>): string => t('page.end', { end: view.end === 'take-profit' ? 'tp' : view.end });

/** The stop as the figures say it: its price, «None» when no stop stood — or «Not known» when the orders do not reach the trade. */
export function stopWords(view: Pick<ReplayView, 'stop' | 'levelsKnown'>, t: T<'replay'>): string {
  if (view.stop !== null) return priceWord(view.stop, null);
  return view.levelsKnown ? t('page.none') : t('page.unknown');
}

/** The result as one figure: «+3.27%», or with dollars «+$3,891.45 (+3.27%)». */
export function resultWords(view: ReplayView, minus?: string): string {
  return view.usd ? `${usdWord(view.usd.net, minus)} (${pctWord(view.pct.net, minus)})` : pctWord(view.pct.net, minus);
}

/**
 * A fee's or funding's percent: small, so finer than a result — «−0.087%», «+0.0042%» — and never «0.00%» for a payment
 * that was made.
 */
export function finePctWord(pct: number): string {
  const abs = Math.abs(pct);
  if (abs >= 0.1) return pctWord(pct);
  const text = abs.toFixed(abs >= 0.01 ? 3 : 4);
  if (Number(text) === 0) return '0%';
  return `${pct < 0 ? '−' : '+'}${text}%`;
}

/** A cost or a payment: in dollars with its percent when shown, else the percent. */
const moneyWords = (usd: number | null, pct: number) => (usd !== null ? `${usdWord(usd)} · ${finePctWord(pct)}` : finePctWord(pct));

const toneOf = (pct: number) => (Number(pctWord(pct).replace(/[^\d.]/g, '')) === 0 ? 'flat' : pct > 0 ? 'up' : 'down');

const price = (px: number) => priceWord(px, null);

/** A candle's moment as the readout says it: the day and the minute, UTC. */
function momentWords(t: number, grain: number, locale: Locale): string {
  const opts: Intl.DateTimeFormatOptions = grain >= 86_400_000 ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' };
  return `${new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, opts).format(new Date(t))}${grain >= 86_400_000 ? '' : ' UTC'}`;
}

/** A time under the chart: the hour, or the day where the candles are a day or more. */
function axisWords(t: number, grain: number, span: number, locale: Locale): string {
  const day = grain >= 86_400_000 || span > 2 * 86_400_000;
  const opts: Intl.DateTimeFormatOptions = day ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' };
  return new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, opts).format(new Date(t));
}

/** The page's title: «BTC long +3.27% · Trade replay · RXN» — X writes it over the card, so at most 70 characters. */
export function titleOf(view: ReplayView, { t }: Pick<ReplayLang, 't'>): string {
  return t(view.demo ? 'page.demoTitle' : 'page.title', { symbol: symbolOf(view.coin), side: view.side, pct: pctWord(view.pct.net, '-') }).slice(0, 70);
}

/** A Demo trade of Versus says it is paper wherever a real trade says Hyperliquid's fills. */
export function descriptionOf(view: ReplayView, lang: ReplayLang): string {
  const { t } = lang;
  return t(view.demo ? 'page.demoDescription' : 'page.description', { symbol: symbolOf(view.coin), side: view.side, pct: resultWords(view, '-'), end: endWords(view, t), day: dayWord(view.closedAt, lang) });
}

export function altOf(view: ReplayView, { t }: Pick<ReplayLang, 't'>): string {
  return t(view.demo ? 'page.demoAlt' : 'page.alt', { symbol: symbolOf(view.coin), side: view.side, pct: resultWords(view, '-'), end: endWords(view, t) });
}

/** The replay's chip: «Trade replay», or «Demo replay» for a paper trade of Versus. */
export const kickerOf = (view: Pick<ReplayView, 'demo'>, t: T<'replay'>): string => t(view.demo ? 'page.demoKicker' : 'page.kicker');

/**
 * Whether the figures say a stop: a Demo agent's trade had the stop of its own rules, which its replay does not draw — so
 * it says none rather than «None».
 */
export const saysStop = (view: Pick<ReplayView, 'demo'>): boolean => view.demo !== 'agent';

/** The words of a post of the replay: the person's own, in their language — no leverage, no hashtag, no promise. */
export function postOf(view: ReplayView, { t }: Pick<ReplayLang, 't'>): string {
  const ticker = `$${symbolOf(view.coin).replace(/[^A-Za-z0-9]/g, '')}`;
  return t('share.post', { ticker, side: view.side, pct: resultWords(view, '-') });
}

/* -------------------------------------------------------------- chart -- */

const f1 = (n: number) => (Math.round(n * 10) / 10).toString();

/**
 * One drawing of the chart in `box`: every element that comes in as the trade plays carries the candle it comes with
 * (`data-i`); each candle carries the net at its close and its moment (`data-p`, `data-tone`, `data-t`) and the play
 * head's place on it (`data-x`).
 */
export function chartSvg(view: ReplayView, box: ChartBox, lang: ReplayLang, which: 'wide' | 'narrow'): string {
  const { t, locale } = lang;
  const m = chartOf(view, box);
  const font = which === 'wide' ? 12 : 11;
  const tagW = box.width - box.right - 6;
  const usd = view.framesUsd;
  const parts: string[] = [];
  parts.push(`<svg class="rp-svg rp-${which}" data-chart data-half="${f1(m.step / 2)}" viewBox="0 0 ${box.width} ${box.height}" role="img" aria-label="${esc(t('page.chart', { symbol: symbolOf(view.coin), interval: view.interval }))}" preserveAspectRatio="xMidYMid meet">`);
  // The band and the levels grow with the play head: what stood later is not drawn before it stood (`data-clip`).
  parts.push(`<clipPath id="rp-clip-${which}"><rect data-clip x="0" y="0" width="${box.width}" height="${box.height}"/></clipPath>`);
  // The price grid, quiet.
  for (const tick of m.ticks) parts.push(`<line class="grid" x1="${box.left}" x2="${box.right}" y1="${f1(tick.y)}" y2="${f1(tick.y)}"/><text class="tick" x="${box.right + 8}" y="${f1(tick.y + 4)}" font-size="${font}">${esc(price(tick.px))}</text>`);
  parts.push(`<rect class="band" data-i="${m.band.i}" x="${f1(m.band.x)}" y="${box.top}" width="${f1(m.band.w)}" height="${box.bottom - box.top}" clip-path="url(#rp-clip-${which})"/>`);
  for (const c of m.candles) {
    const frame = view.frames[c.i]!;
    const words = usd ? `${usdWord(usd[c.i]!)} · ${pctWord(frame)}` : pctWord(frame);
    const k = `<g class="k ${c.up ? 'up' : 'down'}${c.dim ? ' dim' : ''}" data-i="${c.i}" data-k="${c.i}" data-x="${f1(c.x)}" data-p="${esc(words)}" data-tone="${c.i < view.open ? 'flat' : toneOf(frame)}" data-t="${esc(momentWords(view.candles[c.i]![0], view.grain, locale))}">`;
    parts.push(`${k}<line x1="${f1(c.x)}" x2="${f1(c.x)}" y1="${f1(c.wickTop)}" y2="${f1(c.wickBottom)}"/><rect x="${f1(c.x - c.w / 2)}" y="${f1(c.y)}" width="${f1(c.w)}" height="${f1(c.h)}"/></g>`);
  }
  parts.push(`<g clip-path="url(#rp-clip-${which})">`);
  for (const l of m.lines) parts.push(`<line class="lv ${l.kind}" data-i="${l.i}" x1="${f1(l.x1)}" x2="${f1(Math.max(l.x2, l.x1 + 2))}" y1="${f1(l.y)}" y2="${f1(l.y)}"/>`);
  parts.push('</g>');
  const markWord = (kind: string, liquidation: boolean) => (liquidation ? t('page.tagLiquidation') : kind === 'open' ? t('page.tagEntry') : kind === 'add' ? t('page.tagAdd') : kind === 'reduce' ? t('page.tagReduce') : t('page.tagExit'));
  for (const mk of m.marks) {
    const way = mk.liquidation ? 'liq' : mk.kind === 'open' || mk.kind === 'add' ? 'in' : 'out';
    const r = which === 'wide' ? 6.5 : 5;
    parts.push(`<circle class="m ${way}" data-i="${mk.i}" cx="${f1(mk.x)}" cy="${f1(mk.y)}" r="${r}"><title>${esc(`${markWord(mk.kind, mk.liquidation)} · ${price(mk.px)}`)}</title></circle>`);
  }
  const tagWord = (kind: string) => (kind === 'entry' ? t('page.tagEntry') : kind === 'exit' ? t('page.tagExit') : kind === 'stop' ? t('page.tagStop') : t('page.tagTarget'));
  for (const tag of m.tags) {
    const h = font + 9;
    parts.push(`<g class="tag ${tag.kind}" data-i="${tag.i}"><rect x="${box.right + 4}" y="${f1(tag.y - h / 2)}" width="${tagW}" height="${h}" rx="3"/><text x="${box.right + 10}" y="${f1(tag.y + font / 2 - 1.5)}" font-size="${font - 1}">${esc(which === 'wide' ? `${tagWord(tag.kind).toUpperCase()} ${price(tag.px)}` : price(tag.px))}</text></g>`);
  }
  const span = view.candles[view.candles.length - 1]![0] - view.candles[0]![0];
  for (const tm of m.times) parts.push(`<text class="time" x="${f1(tm.anchor === 'start' ? box.left : tm.anchor === 'end' ? box.right : tm.x)}" y="${box.bottom + font + 10}" font-size="${font}" text-anchor="${tm.anchor}">${esc(axisWords(view.candles[tm.i]![0], view.grain, span, locale))}</text>`);
  const last = m.xs[m.xs.length - 1]!;
  parts.push(`<line class="head" data-head x1="${f1(last)}" x2="${f1(last)}" y1="${box.top}" y2="${box.bottom}"/>`);
  parts.push('</svg>');
  return parts.join('');
}

/* -------------------------------------------------------------- style -- */

const OWN = `
[hidden]{display:none!important}
.rp{position:relative;padding:40px 0 64px;background:radial-gradient(80% 120% at 85% -20%,rgba(153,69,255,.18),transparent 60%),radial-gradient(60% 90% at 0% -30%,rgba(255,104,28,.10),transparent 60%)}
.rp-in{width:var(--field);margin-inline:auto;display:grid;gap:22px}
.rp-head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 32px;align-items:end}
.rp-head .kicker{grid-column:1/-1}
.rp .chip.on{color:#160a03;background:linear-gradient(180deg,var(--action-top),var(--action));box-shadow:none}
.rp-name{margin:0;font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;letter-spacing:-.005em;line-height:1;font-size:clamp(30px,3.4vw,46px)}
.rp-fig{display:block;margin-top:10px;font-size:clamp(46px,5.6vw,76px);font-variant-numeric:tabular-nums}
.up{color:var(--long)}.down{color:#ff4b3a}
.rp-sum{margin:12px 0 0;color:var(--text-dim);font-size:16px;line-height:1.5}
.rp-sum b{color:var(--text);font-weight:700}
.rp-stage{position:relative;border-radius:10px;background:linear-gradient(165deg,rgba(22,18,40,.9),rgba(9,8,15,.95));box-shadow:inset 0 0 0 1px var(--edge),0 40px 90px -50px rgba(153,69,255,.6);padding:16px 16px 12px}
.rp-top{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:52px;padding:0 4px 8px}
.rp-now{display:grid;gap:2px;min-width:0}
.rp-now span{color:var(--text-faint);font-size:12px;letter-spacing:.08em;text-transform:uppercase}
.rp-now output{font-family:var(--figures);font-weight:800;font-size:24px;font-variant-numeric:tabular-nums;color:var(--text);white-space:nowrap}
.rp-now output[data-tone=up]{color:var(--long)}.rp-now output[data-tone=down]{color:#ff4b3a}
.rp-now small{color:var(--text-dim);font-size:13px;font-variant-numeric:tabular-nums}
.rp-play{display:inline-flex;align-items:center;gap:10px;height:44px;padding:0 20px 0 16px;border:0;border-radius:999px;cursor:pointer;color:#160a03;background:linear-gradient(180deg,var(--action-top),var(--action));box-shadow:inset 0 0 0 1px rgba(255,178,63,.35),0 10px 30px -12px rgba(255,104,28,.8);font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 112;font-size:13px;letter-spacing:.06em;text-transform:uppercase}
.rp-play::before{content:'';width:0;height:0;border-style:solid;border-width:7px 0 7px 11px;border-color:transparent transparent transparent #160a03}
.rp-play[aria-pressed=true]::before{width:11px;height:13px;border:0;background:linear-gradient(90deg,#160a03 0 4px,transparent 4px 7px,#160a03 7px 11px)}
.rp-play:focus-visible,.rp-scrub:focus-visible{outline:2px solid var(--violet-soft);outline-offset:3px}
.rp-ctl{visibility:hidden}.live .rp-ctl{visibility:visible}
.rp-svg{display:block;width:100%;height:auto}
.rp-narrow{display:none}
.rp-svg .grid{stroke:rgba(238,241,255,.06);stroke-width:1}
.rp-svg .tick,.rp-svg .time{fill:rgba(238,241,255,.42);font-family:var(--figures);font-variant-numeric:tabular-nums}
.rp-svg .band{fill:rgba(153,69,255,.09)}
.rp-svg .k line{stroke-width:1}
.rp-svg .k.up line{stroke:#14f195}.rp-svg .k.up rect{fill:#14f195}
.rp-svg .k.down line{stroke:#ff4b3a}.rp-svg .k.down rect{fill:#ff4b3a}
.rp-svg .k.dim{opacity:.42}
.rp-svg .lv{stroke-width:1.5;stroke-dasharray:6 5}
.rp-svg .lv.entry{stroke:#c9a2ff}.rp-svg .lv.exit{stroke:#ff8a47}.rp-svg .lv.stop{stroke:#ff4b3a}.rp-svg .lv.take-profit{stroke:#14f195}
.rp-svg .m{stroke:#06050c;stroke-width:2.5}
.rp-svg .m.in{fill:#c9a2ff}.rp-svg .m.out{fill:#ff8a47}.rp-svg .m.liq{fill:#ff4b3a}
.rp-svg .tag rect{fill:#0b0a14;stroke-width:1}
.rp-svg .tag text{font-family:var(--display);font-weight:700;letter-spacing:.04em;font-variant-numeric:tabular-nums}
.rp-svg .tag.entry rect{stroke:#c9a2ff}.rp-svg .tag.entry text{fill:#c9a2ff}
.rp-svg .tag.exit rect{stroke:#ff8a47}.rp-svg .tag.exit text{fill:#ff8a47}
.rp-svg .tag.stop rect{stroke:#ff4b3a}.rp-svg .tag.stop text{fill:#ff4b3a}
.rp-svg .tag.take-profit rect{stroke:#14f195}.rp-svg .tag.take-profit text{fill:#14f195}
.rp-svg .head{stroke:rgba(238,241,255,.5);stroke-width:1;opacity:0}
.playing .rp-svg .head,.scrubbed .rp-svg .head{opacity:1}
.rp-svg .off{opacity:0!important}
.rp-scrub{display:block;width:100%;margin:10px 0 2px;accent-color:#ff681c;height:24px;cursor:pointer;background:transparent}
.rp-stats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin:0;padding:0}
.rp-stats div{min-width:0;padding:12px 14px;border-radius:8px;background:rgba(238,241,255,.04);box-shadow:inset 0 0 0 1px rgba(238,241,255,.08)}
.rp-stats dt{display:flex;align-items:center;gap:7px;color:var(--text-faint);font-size:11px;letter-spacing:.08em;text-transform:uppercase}
.rp-stats dt i{width:8px;height:8px;border-radius:50%;flex:none}
.rp-stats dt i.entry{background:#c9a2ff}.rp-stats dt i.stop{background:#ff4b3a}.rp-stats dt i.exit{background:#ff8a47}
.rp-stats dd{margin:5px 0 0;font-family:var(--figures);font-weight:800;font-size:18px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.rp-stats dd small{display:block;margin-top:2px;color:var(--text-faint);font-size:12px;font-weight:600}
.rp-foot{display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px 28px;align-items:center}
.rp-foot .go{height:52px;padding:0 28px;font-family:var(--figures);font-size:14px}
.rp-note{margin:0;color:var(--text-faint);font-size:13px;line-height:1.55}
.rp-note a{color:var(--violet-soft)}
.rp-who{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin:6px 0 0;color:var(--text-dim);font-size:13px}
.rp-who code{font-family:var(--figures);font-size:13px;color:var(--text);overflow-wrap:anywhere}
.rp-drop{justify-self:start;height:36px;font-size:12px;cursor:pointer;border:0;color:var(--text-dim)}
@media (max-width:860px){.rp{padding:20px 0 40px}.rp-in{gap:16px}.rp-head{grid-template-columns:1fr}.rp-stage{padding:12px 10px 8px;border-radius:8px}.rp-wide{display:none}.rp-narrow{display:block}.rp-now output{font-size:20px}.rp-play{height:42px;padding:0 16px 0 14px}.rp-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.rp-foot{grid-template-columns:1fr}.rp-foot .go{width:100%}}
@media (prefers-reduced-motion:reduce){.rp-svg *{transition:none!important}}
`;

export const REPLAY_CSS = `${NEWS_CSS}${OWN}`;

/**
 * The page's one script. The words it says are the page's, on its elements (`data-word-*`, `data-ask`…): the script is
 * one text in every language, so the policy names one hash. It counts nothing — each candle carries its frame's words.
 * Play walks the candles from the first in about seven seconds; the slider moves by hand. With less motion asked for, the
 * page stays whole until «Play». The browser that made this link (its key kept as `lib/replay/mine.ts` keeps it) sees
 * «Delete this link»; a tap asks once, then the link is gone and the page says so.
 */
export const REPLAY_SCRIPT =
  "(function(){var r=document.querySelector('[data-replay]');if(r){var svgs=[].slice.call(r.querySelectorAll('[data-chart]')),all=[].slice.call(r.querySelectorAll('[data-i]')),heads=[].slice.call(r.querySelectorAll('[data-head]')),clips=[].slice.call(r.querySelectorAll('[data-clip]')),ks=svgs.map(function(s){return[].slice.call(s.querySelectorAll('[data-k]'))}),n=ks.length?ks[0].length:0,play=r.querySelector('[data-play]'),scrub=r.querySelector('[data-scrub]'),out=r.querySelector('[data-now]'),when=r.querySelector('[data-when]');" +
  "if(n&&play&&scrub&&out&&when){var at=n-1,timer=null,w={play:play.getAttribute('data-word-play'),pause:play.getAttribute('data-word-pause'),again:play.getAttribute('data-word-again')};" +
  "var show=function(k){at=k;for(var i=0;i<all.length;i++)all[i].classList.toggle('off',+all[i].getAttribute('data-i')>k);var c=ks[0][k];out.textContent=c.getAttribute('data-p');out.setAttribute('data-tone',c.getAttribute('data-tone'));when.textContent=c.getAttribute('data-t');for(var j=0;j<heads.length;j++){var x=ks[j][k].getAttribute('data-x');heads[j].setAttribute('x1',x);heads[j].setAttribute('x2',x);if(clips[j])clips[j].setAttribute('width',String(+x+ +svgs[j].getAttribute('data-half')))}scrub.value=String(k)};" +
  "var halt=function(){if(timer){clearInterval(timer);timer=null}r.classList.remove('playing');play.setAttribute('aria-pressed','false');play.textContent=at>=n-1?w.again:w.play};" +
  "var go=function(){if(timer)return halt();if(at>=n-1)show(0);r.classList.add('playing');play.setAttribute('aria-pressed','true');play.textContent=w.pause;timer=setInterval(function(){if(at>=n-1)return halt();show(at+1)},Math.max(28,Math.min(120,7000/n)))};" +
  "play.addEventListener('click',go);scrub.addEventListener('input',function(){if(timer){clearInterval(timer);timer=null}r.classList.add('scrubbed');show(+scrub.value);halt()});r.classList.add('live');" +
  "var still=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;if(!still){show(0);setTimeout(go,600)}}}" +
  "var b=document.querySelector('[data-drop]');if(!b)return;var id=b.getAttribute('data-drop'),k=null,mine=[];try{mine=JSON.parse(localStorage.getItem('rxn.replay.mine.v1')||'[]');if(!Array.isArray(mine))mine=[];mine.forEach(function(m){if(m&&m.id===id&&typeof m.key==='string')k=m.key})}catch(e){}if(!k)return;b.hidden=false;" +
  "b.addEventListener('click',function(){if(!confirm(b.getAttribute('data-ask')))return;b.disabled=true;fetch('/api/replay/'+id,{method:'DELETE',headers:{'x-replay-key':k}}).then(function(res){if(!res.ok)throw res;try{localStorage.setItem('rxn.replay.mine.v1',JSON.stringify(mine.filter(function(m){return!m||m.id!==id})))}catch(e){}var main=document.querySelector('[data-page]');if(main){main.innerHTML='<div class=\"lost\"><div><h1 class=\"h1\"></h1><p></p></div></div>';main.querySelector('h1').textContent=b.getAttribute('data-gone');main.querySelector('p').textContent=b.getAttribute('data-gone-line')}}).catch(function(){b.disabled=false;b.textContent=b.getAttribute('data-fail')})})})();";

/** The page's policy: its one style and one script by hash, the bar's script; its own pictures and API; nothing else. */
export function replayCsp(dev = false): string {
  return [
    "default-src 'none'",
    `script-src 'sha256-${sha(REPLAY_SCRIPT)}' 'sha256-${sha(BAR_SCRIPT)}'`,
    `style-src 'sha256-${sha(REPLAY_CSS)}'`,
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

function head(title: string, description: string, meta: string, locale: Locale, skip: string): string {
  return [
    `<!doctype html><html lang="${LOCALE_INFO[locale].tag}"><head><meta charset="utf-8">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#06050c"><meta name="color-scheme" content="dark"><meta name="format-detection" content="telephone=no">',
    `<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="noindex, nofollow">`,
    meta,
    '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-icon.png">',
    FONT_FILES.map((f) => `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`).join(''),
    `<style>${REPLAY_CSS}</style></head><body><a class="skip" href="#main">${esc(skip)}</a>`,
  ].join('');
}

const tail = (locale: Locale) => `${footerHtml(locale)}<script>${REPLAY_SCRIPT}</script></body></html>`;

/** A replay's whole page in `locale`: the result, the chart that plays, the figures, the way into the terminal. Pure. */
export function replayPage(id: string, record: ReplayRecord, site: string, locale: Locale = 'en'): string {
  const view = record.replay;
  const lang = langOf(locale);
  const { t } = lang;
  const base = site.replace(/\/+$/, '');
  const url = replayLinkOf(id, site, locale);
  const image = `${base}${cardPathOf(id)}`;
  const title = titleOf(view, lang);
  const description = descriptionOf(view, lang);
  const alt = altOf(view, lang);
  const og = [
    ['og:type', 'website'],
    ['og:site_name', 'RXN'],
    ['og:locale', LOCALE_INFO[locale].og],
    ['og:url', url],
    ['og:title', title],
    ['og:description', description],
    ['og:image', image],
    ['og:image:type', 'image/png'],
    ['og:image:width', String(CARD_SIZE.width)],
    ['og:image:height', String(CARD_SIZE.height)],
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
  const meta = `${og.map(([p, c]) => `<meta property="${p}" content="${esc(c!)}">`).join('')}${tw.map(([n, c]) => `<meta name="${n}" content="${esc(c!)}">`).join('')}<link rel="canonical" href="${esc(url)}">`;
  const symbol = symbolOf(view.coin);
  const tone = toneOf(view.pct.net);
  const exact = view.address !== null;
  const held = heldWords(view.closedAt - view.openedAt, exact, lang);
  const day = dayWord(view.closedAt, lang);
  const summary = t('page.summary', { result: resultWords(view), end: endWords(view, t), held });
  const usd = view.usd;
  const stat = (label: string, value: string, dot?: string, under?: string) => `<div><dt>${dot ? `<i class="${dot}"></i>` : ''}${esc(label)}</dt><dd>${esc(value)}${under ? `<small>${esc(under)}</small>` : ''}</dd></div>`;
  const stats = [
    stat(t('page.entry'), price(view.entry), 'entry'),
    // A trade older than the orders Hyperliquid keeps: its stop is not known — never «None». A Demo agent's: not said.
    ...(saysStop(view) ? [stat(t('page.stop'), stopWords(view, t), 'stop', view.target === null ? undefined : `${t('page.target')} ${price(view.target)}`)] : []),
    stat(t('page.exit'), price(view.exit), 'exit'),
    stat(t('page.fees'), moneyWords(usd ? usd.fees : null, view.pct.fees)),
    stat(t('page.funding'), moneyWords(usd ? usd.funding : null, view.pct.funding)),
    stat(t('page.held'), held),
  ].join('');
  const n = view.candles.length;
  const lastWords = usd && view.framesUsd ? `${usdWord(view.framesUsd[n - 1]!)} · ${pctWord(view.frames[n - 1]!)}` : pctWord(view.frames[n - 1]!);
  const kicker = `<div class="kicker"><span class="chip on">${esc(kickerOf(view, t))}</span><span class="rubric">${esc(symbol)}</span><span>${esc(day)}</span></div>`;
  const play = `<button type="button" class="rp-play rp-ctl" data-play aria-pressed="false" data-word-play="${esc(t('page.play'))}" data-word-pause="${esc(t('page.pause'))}" data-word-again="${esc(t('page.again'))}">${esc(t('page.play'))}</button>`;
  // A Demo trade has no account to show or hide: no line about a wallet.
  const who = view.demo
    ? ''
    : exact
    ? `<p class="rp-who"><span>${esc(t('page.wallet'))}</span><code>${esc(view.address!)}</code>${view.proof && view.proof.length ? `<a href="${esc(proofLinkOf(view.network, view.proof[view.proof.length - 1]!.hash))}" target="_blank" rel="noopener noreferrer">${esc(t('page.proof'))}</a>` : ''}</p>`
    : `<p class="rp-who"><span>${esc(t('page.hidden'))}</span></p>`;
  const drop = [['data-ask', t('page.dropAsk')], ['data-gone', t('page.dropped')], ['data-gone-line', t('page.droppedLine')], ['data-fail', t('page.dropFailed')]].map(([k, v]) => ` ${k}="${esc(v!)}"`).join('');
  const main = [
    `<section class="rp" data-page><div class="rp-in">`,
    `<div class="rp-head">${kicker}<h1 class="rp-name">${esc(t('page.name', { symbol, side: view.side }))}<span class="rp-fig ${tone}">${esc(pctWord(view.pct.net))}</span></h1></div>`,
    `<p class="rp-sum">${esc(summary)}</p>`,
    `<div class="rp-stage" data-replay>`,
    `<div class="rp-top"><div class="rp-now"><span>${esc(t('page.now'))}</span><output data-now data-tone="${toneOf(view.frames[n - 1]!)}" aria-live="off">${esc(lastWords)}</output><small data-when>${esc(momentWords(view.candles[n - 1]![0], view.grain, locale))}</small></div>${play}</div>`,
    chartSvg(view, WIDE, lang, 'wide'),
    chartSvg(view, NARROW, lang, 'narrow'),
    `<input class="rp-scrub rp-ctl" type="range" min="0" max="${n - 1}" step="1" value="${n - 1}" data-scrub aria-label="${esc(t('page.scrub'))}">`,
    `</div>`,
    `<dl class="rp-stats">${stats}</dl>`,
    `<div class="rp-foot"><a class="go" href="${esc(tradeHrefOf(view.coin, locale))}">${esc(t('page.trade', { symbol }))}</a><div><p class="rp-note">${esc(t('page.basis'))} ${esc(view.demo ? t(view.demo === 'person' ? 'page.demoPerson' : 'page.demoAgent', { interval: view.interval }) : t('page.source', { interval: view.interval }))}${view.levelsKnown ? '' : ` ${esc(t('page.levelsUnknown'))}`} ${esc(t(view.demo ? 'page.demoNote' : 'page.note'))}</p>${who}</div></div>`,
    `<button type="button" class="quiet rp-drop" data-drop="${esc(id)}"${drop} hidden>${esc(t('page.drop'))}</button>`,
    `</div></section>`,
  ].join('');
  return `${head(title, description, meta, locale, t('page.skip'))}${headerHtml(null, locale)}<main id="main">${main}</main>${tail(locale)}`;
}

/** The page of a replay that is not, or no longer, there — in `locale`. */
export function lostReplayPage(locale: Locale = 'en'): string {
  const { t } = langOf(locale);
  const main = `<div class="lost"><div><h1 class="h1">${esc(t('page.lostTitle'))}</h1><p>${esc(t('page.lostLine'))}</p><div class="row center"><a class="go" href="${locale === 'en' ? '' : `/${locale}`}/trade">${esc(t('page.lostGo'))}</a></div></div></div>`;
  return `${head(t('page.lostPageTitle'), t('page.lostDescription'), '', locale, t('page.skip'))}${headerHtml(null, locale)}<main id="main">${main}</main>${tail(locale)}`;
}
