/**
 * rxn.gg/news in the language of the landing and /docs (components/docs/docs.module.css): ink, the Earth at night over
 * the list, thin lines, dark glass with a violet edge, one orange action, Hubot Sans for headings, Mona Sans for reading
 * and for figures (Hubot's slashed zero reads as θ in a big number, as the PnL card found). The pages are HTML the server writes whole (`pages.ts`), with no script of Next's, so the style is one
 * block in the page — allowed by its hash (`serve.ts`) — and the two faces are this site's own files (`public/fonts/`,
 * OFL-1.1, from @fontsource-variable 5.3.0: Latin, weight 200–900, width 75–125 %). The site's one header and footer
 * (`../chrome.ts`) bring their own rules at the end.
 */

import { BAR_CSS } from '../bar/html.ts';
import { CHROME_CSS } from '../chrome.ts';

export const FONT_FILES = ['/fonts/hubot-sans-5.3.0.woff2', '/fonts/mona-sans-5.3.0.woff2'] as const;

export const NEWS_CSS = `
@font-face{font-family:'Hubot Sans';font-style:normal;font-weight:200 900;font-stretch:75% 125%;font-display:swap;src:url(${FONT_FILES[0]}) format('woff2')}
@font-face{font-family:'Mona Sans';font-style:normal;font-weight:200 900;font-stretch:75% 125%;font-display:swap;src:url(${FONT_FILES[1]}) format('woff2')}
:root{--ink:#0b0a14;--ink-deep:#06050c;--glass:linear-gradient(165deg,#161228,#09080f);--edge:rgba(153,69,255,.24);--violet:#9945ff;--violet-soft:#c9a2ff;--action:#ff681c;--action-top:#ff8a47;--warm:#ffe7c2;--long:#14f195;--text:#eef1ff;--text-dim:rgba(238,241,255,.62);--text-faint:rgba(238,241,255,.38);--line:rgba(238,241,255,.07);--display:'Hubot Sans',system-ui,sans-serif;--figures:'Mona Sans',system-ui,sans-serif;--page-margin:max(clamp(16px,5vw,120px),env(safe-area-inset-left,0px));--page-ceiling:2400px;--page-field:min(var(--page-ceiling),calc(100% - 2*var(--page-margin)));--page-reading:760px;--field:var(--page-field);--nav:64px;color-scheme:dark}
*,*::before,*::after{box-sizing:border-box}
html{background:var(--ink-deep);-webkit-text-size-adjust:100%;text-size-adjust:100%}
@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}
body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--ink-deep);color:var(--text);font-family:'Mona Sans',system-ui,sans-serif;font-size:16px;line-height:1.55;overflow-x:clip}
a{color:inherit;text-decoration:none}
:focus-visible{outline:2px solid var(--action);outline-offset:3px;border-radius:4px}
main{flex:1 0 auto}
.skip{position:absolute;left:-9999px;top:8px;z-index:60;padding:10px 14px;border-radius:4px;background:var(--ink);box-shadow:inset 0 0 0 1px var(--edge)}
.skip:focus{left:16px}
.go,.quiet{display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 18px;border-radius:4px;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 112;font-size:13px;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;transition:box-shadow 220ms ease-out,background-color 220ms}
.go{color:#160a03;background:linear-gradient(180deg,var(--action-top),var(--action));box-shadow:inset 0 0 0 1px rgba(255,178,63,.35),0 10px 30px -12px rgba(255,104,28,.8)}
.go:hover{box-shadow:inset 0 0 0 1px rgba(255,231,194,.55),0 14px 40px -10px rgba(255,104,28,.95)}
.quiet{height:44px;background:rgba(238,241,255,.06);box-shadow:inset 0 0 0 1px var(--line)}
.quiet:hover{background:rgba(238,241,255,.1)}
.hero{position:relative;overflow:clip;isolation:isolate;margin-top:calc(-1*var(--nav) - env(safe-area-inset-top,0px));padding:calc(var(--nav) + env(safe-area-inset-top,0px) + 88px) 0 64px}
.sky{position:absolute;inset:0;z-index:-1}
.sky img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 62%}
.sky::after{content:'';position:absolute;inset:0;background:linear-gradient(rgba(6,5,12,.55),rgba(6,5,12,.35) 45%,var(--ink-deep))}
.hero-in,.wrap{width:var(--field);margin-inline:auto}
.h1{margin:0;font-family:var(--display);font-weight:900;font-variation-settings:'wdth' 125;letter-spacing:-.012em;line-height:.96;text-transform:uppercase;text-wrap:balance;font-size:clamp(28px,2.8vw,40px)}
.sub{max-width:600px;margin:20px 0 0;font-size:18px;line-height:1.45}
.also{display:flex;flex-wrap:wrap;gap:8px 20px;margin:18px 0 0;font-size:15px;color:var(--text-dim)}
.also a{border-bottom:1px solid var(--text-faint);transition:border-color 160ms,color 160ms}
.also a:hover{color:var(--text);border-bottom-color:var(--action)}
.chip{display:inline-flex;align-items:center;height:24px;padding:0 9px;border-radius:3px;background:rgba(153,69,255,.14);box-shadow:inset 0 0 0 1px var(--edge);color:var(--violet-soft);font-family:var(--display);font-weight:700;font-variation-settings:'wdth' 112;font-size:12px;letter-spacing:.12em;text-transform:uppercase;white-space:nowrap}
.chip.warm{background:rgba(255,104,28,.12);box-shadow:inset 0 0 0 1px rgba(255,104,28,.32);color:var(--warm)}
.cats{display:flex;flex-wrap:wrap;gap:8px;margin:24px 0 0;padding:0;list-style:none}
.cats a{display:inline-flex;align-items:center;min-height:36px;padding:0 13px;border-radius:4px;background:rgba(238,241,255,.06);box-shadow:inset 0 0 0 1px var(--line);font-size:14px;color:var(--text-dim);transition:background-color 160ms,color 160ms}
.cats a:hover{color:var(--text);background:rgba(238,241,255,.1)}
.cats a[aria-current]{color:var(--text);background:rgba(153,69,255,.18);box-shadow:inset 0 0 0 1px rgba(201,162,255,.45)}
.crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin:0 0 18px;padding:0;list-style:none;font-size:14px;color:var(--text-dim)}
.crumbs a{color:var(--text-dim);border-bottom:1px solid var(--text-faint);transition:color 160ms,border-color 160ms}
.crumbs a:hover{color:var(--text);border-bottom-color:var(--action)}
.crumbs li+li::before{content:'/';margin-right:8px;color:var(--text-faint)}
.note{margin:22px 0 0;padding:12px 16px;border-radius:6px;background:rgba(153,69,255,.08);box-shadow:inset 0 0 0 1px var(--edge);color:var(--text-dim);font-size:14px;line-height:1.5;max-width:760px}
.note a{color:var(--text);border-bottom:1px solid var(--text-faint);white-space:nowrap}
.note a:hover{border-bottom-color:var(--action)}
.kicker{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;color:var(--text-dim);font-size:14px}
.kicker .rubric{color:var(--violet-soft);font-family:var(--display);font-weight:700;font-variation-settings:'wdth' 112;font-size:12px;letter-spacing:.14em;text-transform:uppercase}
.kicker a.chip{position:relative;text-decoration:none}.kicker a.chip::after{content:'';position:absolute;inset:-11px -6px}.kicker a.chip:hover,.kicker a.chip:focus-visible{background:rgba(153,69,255,.26)}
.list{width:var(--field);margin:0 auto;padding:8px 0 72px}
.lead{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:40px;align-items:center;padding:36px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge);transition:box-shadow 220ms}
.lead:hover,.card:hover{box-shadow:inset 0 0 0 1px rgba(201,162,255,.5)}
.title{margin:14px 0 0;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 108;letter-spacing:-.01em;line-height:1.08;text-wrap:balance}
.lead .title{font-size:clamp(28px,3.2vw,40px)}
.desc{margin:14px 0 0;color:var(--text-dim);font-size:17px;line-height:1.5}
.big{display:flex;flex-direction:column;gap:6px;justify-self:end;text-align:right}
.big b{font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;font-size:clamp(56px,7vw,104px);line-height:.95;letter-spacing:-.01em;color:var(--warm)}
.big span{color:var(--text-dim);font-size:15px}
.big b,.card .fig b,.cover b{white-space:nowrap}
.big b.long{font-size:clamp(40px,4.4vw,64px)}
.card .fig{flex-wrap:wrap;row-gap:6px}
.cover{position:relative;display:flex;flex-direction:column;justify-content:center;gap:10px;width:100%;min-height:clamp(200px,36.6vw,410px);padding:24px 6.6%;border-radius:6px;overflow:hidden;background:radial-gradient(circle at 92% 0%,rgba(153,69,255,.42),rgba(153,69,255,0) 52%),radial-gradient(circle at 0% 100%,rgba(255,104,28,.24),rgba(255,104,28,0) 48%),linear-gradient(160deg,#19132f 0%,#09080f 70%);box-shadow:0 0 0 1px var(--edge)}
.cover::after{content:'';position:absolute;inset:clamp(10px,2vw,24px);border-radius:6px;border:1px solid rgba(201,162,255,.28);pointer-events:none}
.cover-k{color:var(--violet-soft);font-family:var(--display);font-weight:700;font-size:clamp(12px,1.8vw,22px);letter-spacing:.18em;text-transform:uppercase}
.cover b{font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;font-size:clamp(48px,11.5vw,140px);line-height:1;color:var(--action)}
.cover b.long{font-size:clamp(40px,8vw,104px)}
.cover-l{color:rgba(238,241,255,.68);font-size:clamp(16px,3.4vw,42px);line-height:1.25}
.shot{display:block;width:100%;height:auto;border-radius:6px;box-shadow:0 0 0 1px var(--edge)}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:16px}
.rail-head + .grid{margin-top:0}
.grid.two{grid-template-columns:repeat(2,minmax(0,1fr))}
.card{display:flex;flex-direction:column;min-height:260px;padding:24px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge);transition:box-shadow 220ms}
.card .title{font-size:22px}
.card .desc{font-size:15px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.card .fig{margin-top:auto;padding-top:20px;display:flex;align-items:baseline;gap:10px;border-top:0}
.card .fig b{font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;font-size:30px;color:var(--warm);line-height:1}
.card .fig span{color:var(--text-dim);font-size:14px}
.empty{display:grid;justify-items:start;gap:4px;padding:40px 36px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.empty h2{margin:0;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 112;font-size:24px}
.empty p{margin:6px 0 18px;color:var(--text-dim)}
.row{display:flex;flex-wrap:wrap;gap:10px}
.row.center{justify-content:center}
.end{padding-bottom:72px}
.head{position:relative;padding:56px 0 8px;background:radial-gradient(80% 120% at 85% -20%,rgba(153,69,255,.18),transparent 60%),radial-gradient(60% 90% at 0% -30%,rgba(255,104,28,.10),transparent 60%)}
.head .title{margin-top:18px;font-size:clamp(34px,4.6vw,58px);max-width:920px}
.stand{max-width:760px;margin:18px 0 0;font-size:20px;line-height:1.45;color:var(--text)}
.by{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;margin-top:26px;padding-bottom:28px;border-bottom:1px solid var(--line);color:var(--text-dim);font-size:14px}
.by a{color:var(--text);border-bottom:1px solid var(--text-faint)}
.by a:hover{border-bottom-color:var(--action)}
.by .who{display:inline-flex;align-items:center;gap:8px}
.by .who a{border:0}
.picture{width:var(--field);margin:32px auto 0}
.layout{width:var(--field);margin-inline:auto;display:grid;grid-template-columns:minmax(0,var(--page-reading)) 280px;justify-content:center;gap:clamp(40px,4vw,72px);padding:40px 0 72px}
.prose{min-width:0;font-size:18px;line-height:1.65}
.prose p{margin:0 0 20px}
.prose h2{margin:44px 0 14px;font-family:var(--display);font-weight:900;font-variation-settings:'wdth' 125;letter-spacing:-.005em;line-height:1;text-transform:uppercase;font-size:clamp(22px,2.4vw,28px);scroll-margin-top:calc(var(--nav) + 16px)}
.prose h3{margin:32px 0 10px;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 112;font-size:15px;letter-spacing:.08em;text-transform:uppercase}
.prose ul,.prose ol{margin:0 0 20px;padding-left:22px}
.prose li{margin:0 0 8px}
.prose li::marker{color:var(--text-faint)}
.prose a{border-bottom:1px solid var(--text-faint);transition:border-color 160ms}
.prose a:hover{border-bottom-color:var(--action)}
.prose strong{font-weight:650}
.prose code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.88em;color:var(--warm)}
.art{display:block;width:100%;height:auto;border-radius:8px;box-shadow:0 0 0 1px var(--edge),0 40px 90px -50px rgba(153,69,255,.75)}
.frame{margin:26px 0 30px}
.frame a,.prose .frame a{display:block;border:0;border-radius:8px;overflow:hidden;background:#07060e;box-shadow:0 0 0 1px var(--edge),0 26px 60px -36px rgba(153,69,255,.6);transition:box-shadow 200ms}
.frame a:hover,.prose .frame a:hover{box-shadow:0 0 0 1px rgba(201,162,255,.55),0 26px 60px -32px rgba(153,69,255,.8)}
.frame img{display:block;width:100%;height:auto}
.frame figcaption{margin-top:10px;color:var(--text-dim);font-size:15px;line-height:1.5}
.frame.narrow a,.prose .frame.narrow a{display:flex;justify-content:center;padding:clamp(14px,3.4vw,30px);background:radial-gradient(90% 120% at 50% 0,rgba(153,69,255,.22),transparent 70%),#07060e}
.frame.narrow img{width:min(100%,400px);border-radius:6px;box-shadow:0 0 0 1px var(--line)}
.frame.phone a,.prose .frame.phone a{display:flex;justify-content:center;padding:clamp(14px,3.4vw,30px);background:radial-gradient(90% 90% at 50% 0,rgba(153,69,255,.22),transparent 70%),#07060e}
.frame.phone img{width:min(100%,280px);border-radius:14px;box-shadow:0 0 0 1px var(--line)}
.route{counter-reset:route;display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin:28px 0 34px;padding:0;list-style:none}
.route li{counter-increment:route;display:flex;flex-direction:column;gap:4px;margin:0;padding:14px 16px 16px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.route li::before{content:counter(route);display:flex;align-items:center;justify-content:center;width:26px;height:26px;margin-bottom:6px;border-radius:50%;background:linear-gradient(180deg,var(--action-top),var(--action));color:#160a03;font-family:var(--figures);font-weight:900;font-size:13px}
.route b{font-size:16px;font-weight:650;line-height:1.3}
.route span{color:var(--text-dim);font-size:14.5px;line-height:1.4}
.callout{margin:24px 0 28px;padding:16px 20px;border-radius:8px;background:rgba(153,69,255,.09);box-shadow:inset 3px 0 0 var(--violet),inset 0 0 0 1px var(--edge)}
.callout.warn{background:rgba(255,104,28,.08);box-shadow:inset 3px 0 0 var(--action),inset 0 0 0 1px rgba(255,104,28,.3)}
.callout>b{display:block;margin-bottom:6px;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 108;font-size:15px;letter-spacing:.01em}
.callout p{margin:0 0 10px;font-size:16.5px;line-height:1.55}
.callout p:last-child{margin-bottom:0}
.toc ol{max-height:46vh;margin:0;padding:0;overflow:auto;list-style:none;counter-reset:toc}
.toc li{padding:7px 0;border-top:1px solid var(--line);font-size:14px;line-height:1.35}
.toc li:first-child{border-top:0;padding-top:0}
.toc a{border-bottom:0;color:var(--text-dim);transition:color 160ms}
.toc a:hover{color:var(--text)}
.toc-phone{display:none;margin:0 0 24px;padding:0 16px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.toc-phone summary{min-height:48px;display:flex;align-items:center;font-size:15px;font-weight:650;cursor:pointer}
.toc-phone ol{margin:0 0 14px;padding-left:20px;font-size:15px}
.toc-phone a{border-bottom:0;color:var(--text-dim)}
.rail{margin-bottom:44px}
.rail-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin:0 0 16px}
.rail-head h2{margin:0;font-family:var(--display);font-weight:900;font-variation-settings:'wdth' 125;letter-spacing:-.005em;line-height:1;text-transform:uppercase;font-size:clamp(22px,2.4vw,30px)}
.rail-head p{margin:0;color:var(--text-dim);font-size:16px}
.lead.with-art{grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);padding:28px}
.lead.with-art .art{border-radius:6px}
.time{margin:14px 0 0;color:var(--violet-soft);font-size:14px}
.card.with-art{padding:0;overflow:hidden}
.card.with-art .art{border-radius:0;box-shadow:none}
.card-in{display:flex;flex-direction:column;flex:1}
.card.with-art .card-in{padding:20px 22px 22px}
.next{width:var(--field);margin:0 auto;padding:0 0 72px}
.next h2{margin:0 0 16px;font-family:var(--display);font-weight:900;font-variation-settings:'wdth' 125;line-height:1;text-transform:uppercase;font-size:clamp(22px,2.4vw,28px)}
.next .grid{margin-top:0}
.figures{display:flex;flex-wrap:wrap;gap:20px 48px;margin:32px 0 36px;padding:28px 0;border-block:1px solid var(--line)}
.figure{display:flex;flex-direction:column;gap:6px;max-width:220px}
.figure b{font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;font-size:42px;line-height:1;letter-spacing:.005em;color:var(--warm)}
.figure span{color:var(--text-dim);font-size:15px;line-height:1.35}
.table{overflow-x:auto;margin:0 0 24px}
.table table{width:100%;border-collapse:collapse;font-size:15px;font-variant-numeric:tabular-nums}
.table th{text-align:left;font-weight:600;color:var(--text-dim);font-size:13px;letter-spacing:.04em;text-transform:uppercase}
.table th,.table td{padding:10px 12px 10px 0;border-bottom:1px solid var(--line)}
.details{margin:4px 0 8px}
.details:last-child{margin-bottom:24px}
.details summary{display:inline-flex;align-items:center;gap:8px;min-height:44px;list-style:none;color:var(--text-dim);font-size:16px;cursor:pointer;transition:color 160ms}
.details summary::-webkit-details-marker{display:none}
.details summary:hover,.details[open] summary{color:var(--text)}
.details summary svg{width:14px;height:14px;transition:transform 180ms ease-out}
.details[open] summary svg{transform:rotate(180deg)}
.details-in{padding:4px 0 4px 16px;border-left:2px solid var(--edge);color:var(--text-dim);font-size:16px}
.details-in p:last-child,.details-in ul:last-child,.details-in ol:last-child{margin-bottom:0}
.aside{position:sticky;top:calc(var(--nav) + 32px);align-self:start;display:flex;flex-direction:column;gap:22px}
.aside .go,.aside .quiet{margin:0;height:48px;width:100%;font-family:var(--figures)}
.panel{padding:20px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.panel h2{margin:0 0 10px;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 112;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--text-dim)}
.panel ul{margin:0;padding:0;list-style:none}
.panel li{padding:8px 0;border-top:1px solid var(--line);font-size:14px;line-height:1.4}
.panel li:first-child{border-top:0;padding-top:0}
.panel a{border-bottom:1px solid var(--text-faint)}
.panel a:hover{border-bottom-color:var(--action)}
.made{margin:0;color:var(--text-dim);font-size:14px;line-height:1.5}
.made a{color:var(--text)}
.fixes{margin:40px 0 0;padding:20px 20px 20px 18px;border-left:2px solid var(--action);background:rgba(255,104,28,.05);border-radius:0 6px 6px 0}
.fixes h2{margin:0 0 10px!important;font-size:13px!important;letter-spacing:.14em!important}
.fixes p{margin:0 0 8px;font-size:15px;color:var(--text-dim)}
.fixes time{color:var(--text)}
.steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin:8px 0 0;padding:0;list-style:none;counter-reset:step}
.steps li{position:relative;padding:22px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge);counter-increment:step}
.steps li::before{content:counter(step,decimal-leading-zero);display:block;margin-bottom:14px;font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;font-size:15px;color:var(--action)}
.steps b{display:block;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 112;font-size:18px;letter-spacing:.02em}
.steps span{display:block;margin-top:6px;color:var(--text-dim);font-size:15px;line-height:1.45}
.section{width:var(--field);margin-inline:auto;padding:40px 0 8px}
.section > h2{margin:0 0 18px;font-family:var(--display);font-weight:900;font-variation-settings:'wdth' 125;text-transform:uppercase;font-size:clamp(24px,2.6vw,30px);line-height:1}
.narrow{max-width:760px}
.rail-all{margin-left:auto;display:inline-flex;align-items:center;min-height:44px;color:var(--text);font-size:15px;font-weight:600;border-bottom:0;text-decoration:underline;text-decoration-color:var(--action);text-decoration-thickness:2px;text-underline-offset:6px}
.rail-all:hover{color:var(--action-top)}
.callout.off{max-width:760px;margin:22px 0 0}
.callout.off p{color:var(--text)}
.ladder{display:flex;flex-wrap:wrap;gap:8px;margin:26px 0 0;padding:0;list-style:none}
.ladder a{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 16px 0 7px;border-radius:22px;background:rgba(6,5,12,.55);box-shadow:inset 0 0 0 1px var(--edge);font-size:15px;font-weight:600;transition:box-shadow 160ms,background-color 160ms}
.ladder a:hover{background:rgba(153,69,255,.16);box-shadow:inset 0 0 0 1px rgba(201,162,255,.5)}
.ladder b,.level-head>b{display:grid;place-items:center;flex:none;border-radius:50%;background:linear-gradient(180deg,var(--action-top),var(--action));color:#160a03;font-family:var(--figures);font-weight:900}
.ladder b{width:30px;height:30px;font-size:14px}
.learn{padding-top:4px}
.level{padding:8px 0 0;scroll-margin-top:calc(var(--nav) + 16px)}
.level+.level{margin-top:40px;padding-top:36px;border-top:1px solid var(--line)}
.level-head{display:flex;align-items:flex-start;gap:16px;margin:0 0 18px}
.level-head>b{width:40px;height:40px;font-size:18px}
.level-n{margin:0;color:var(--violet-soft);font-family:var(--display);font-weight:700;font-variation-settings:'wdth' 112;font-size:12px;letter-spacing:.14em;text-transform:uppercase}
.level-head h2{margin:4px 0 0;font-family:var(--display);font-weight:900;font-variation-settings:'wdth' 125;letter-spacing:-.005em;line-height:1.02;text-transform:uppercase;font-size:clamp(22px,2.4vw,30px)}
.level-line{margin:8px 0 0;color:var(--text-dim);font-size:16px;line-height:1.45}
.lessons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
@media (min-width:1600px){.grid,.lessons{grid-template-columns:repeat(4,minmax(0,1fr));gap:20px}}
.lessons.two{grid-template-columns:repeat(2,minmax(0,1fr))}
.lessons.one{grid-template-columns:minmax(0,1fr)}
.lessons+.lessons{margin-top:16px}
.lesson .title{font-size:21px}
.lesson .meta{margin:auto 0 0;padding-top:16px;display:flex;flex-wrap:wrap;gap:6px 16px;color:var(--violet-soft);font-size:14px}
.lesson .meta span{display:inline-flex;align-items:center;gap:6px}
.lesson .meta svg{width:16px;height:16px;flex:none}
.lesson.wide{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);align-items:stretch;min-height:0}
.lesson.wide .card-in{padding:28px}
.lesson.wide .title{font-size:clamp(24px,2.4vw,30px)}
.lesson.wide .desc{-webkit-line-clamp:4}
.lesson.wide .art{height:100%;object-fit:cover}
.lesson:not(.with-art).wide{display:flex;min-height:0;padding:0}
.drawn{container-type:inline-size;display:flex;flex-direction:column;justify-content:center;gap:10px;aspect-ratio:16/9;padding:0 9%;overflow:hidden;background:radial-gradient(circle at 92% 0%,rgba(153,69,255,.42),rgba(153,69,255,0) 52%),radial-gradient(circle at 0% 100%,rgba(255,104,28,.24),rgba(255,104,28,0) 48%),linear-gradient(160deg,#19132f 0%,#09080f 70%)}
.drawn b{font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;font-size:clamp(44px,5vw,68px);font-size:min(68px,19cqi);line-height:1;color:var(--action);white-space:nowrap;max-width:100%}
.drawn b.mid{font-size:min(56px,13cqi)}
.drawn b.long{font-size:min(48px,9.5cqi)}
.drawn b.word{font-family:var(--display);font-size:clamp(26px,3vw,38px);font-size:min(38px,10cqi);letter-spacing:-.005em;text-transform:uppercase;color:var(--text);white-space:normal;overflow-wrap:anywhere}
.drawn span{color:rgba(238,241,255,.68);font-size:16px;line-height:1.3}
.try{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px 24px;margin-top:48px;padding:28px 32px;border-radius:8px;background:radial-gradient(70% 140% at 100% 0,rgba(255,104,28,.16),transparent 60%),var(--glass);box-shadow:inset 0 0 0 1px rgba(255,104,28,.32)}
.try h2{margin:0;font-family:var(--display);font-weight:900;font-variation-settings:'wdth' 125;line-height:1;text-transform:uppercase;font-size:clamp(22px,2.4vw,28px)}
.try p{margin:8px 0 0;color:var(--text-dim)}
.try .go{height:48px;padding:0 26px;font-size:14px}
.learn-also{margin-top:20px}
.step{margin:34px 0 8px;scroll-margin-top:calc(var(--nav) + 16px)}
.prose .step-do{display:flex;align-items:flex-start;gap:14px;margin:0 0 14px;font-family:'Mona Sans',system-ui,sans-serif;font-weight:650;font-size:20px;line-height:1.35;letter-spacing:0;text-transform:none}
.step-n{display:grid;place-items:center;flex:none;width:34px;height:34px;margin-top:-2px;border-radius:50%;background:linear-gradient(180deg,var(--action-top),var(--action));color:#160a03;font-family:var(--figures);font-weight:900;font-size:16px}
.step-frame{margin:0}
.frame.mid a,.prose .frame.mid a{display:flex;justify-content:center;padding:clamp(14px,3.4vw,30px);background:radial-gradient(90% 120% at 50% 0,rgba(153,69,255,.22),transparent 70%),#07060e}
.frame.mid img{width:min(100%,520px);border-radius:6px;box-shadow:0 0 0 1px var(--line)}
.step-frame figcaption{display:flex;gap:16px;margin-top:10px}
.prose .frame.step-frame figcaption a{padding:0;display:inline-flex;align-items:center;min-height:44px;overflow:visible;border-radius:0;background:none;box-shadow:none;color:var(--violet-soft);font-size:15px;border-bottom:0;text-decoration:underline;text-decoration-color:rgba(201,162,255,.4);text-underline-offset:5px}
.prose .frame.step-frame figcaption a:hover{box-shadow:none;color:var(--text)}
.wrong{margin:36px 0 28px;padding:20px 22px 8px;border-radius:8px;background:rgba(255,104,28,.06);box-shadow:inset 3px 0 0 var(--action),inset 0 0 0 1px rgba(255,104,28,.26)}
.prose .wrong h2{margin:0 0 12px;font-size:clamp(18px,1.9vw,22px)}
.wrong ul{margin:0;padding:0;list-style:none}
.wrong li{display:flex;flex-direction:column;gap:3px;margin:0;padding:12px 0;border-top:1px solid var(--line)}
.wrong li:first-child{border-top:0;padding-top:0}
.wrong b{font-weight:650;font-size:16.5px;line-height:1.4}
.wrong span{color:var(--text-dim);font-size:16px;line-height:1.5}
.lesson-end{margin:44px 0 8px}
.lesson-end .try{margin-top:0}
.prose .lesson-end h2{margin:0}
.next-lesson{display:flex;flex-direction:column;gap:6px;margin-top:14px;padding:20px 22px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge);border-bottom:0!important;transition:box-shadow 220ms}
.next-lesson:hover{box-shadow:inset 0 0 0 1px rgba(201,162,255,.5)}
.next-k{color:var(--violet-soft);font-family:var(--display);font-weight:700;font-variation-settings:'wdth' 112;font-size:12px;letter-spacing:.14em;text-transform:uppercase}
.next-lesson b{font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 108;font-size:21px;line-height:1.2}
.next-m{color:var(--text-dim);font-size:14px}
.lost{min-height:60vh;display:grid;place-items:center;text-align:center;padding:48px 16px}
.lost p{color:var(--text-dim);margin:14px 0 24px}
@media (max-width:980px){.lessons{grid-template-columns:repeat(2,minmax(0,1fr))}.lesson.wide{grid-template-columns:minmax(0,1fr)}.lesson.wide .art{order:-1;height:auto}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.steps{grid-template-columns:repeat(2,minmax(0,1fr))}.layout{grid-template-columns:minmax(0,1fr);gap:8px}.aside{position:static}.toc{display:none}.toc-phone{display:block}.lead.with-art{grid-template-columns:minmax(0,1fr)}.lead.with-art>div{order:2}}
@media (max-width:640px){
.route{grid-template-columns:1fr;gap:8px}
.route li{display:grid;grid-template-columns:26px minmax(0,1fr);column-gap:12px;padding:11px 14px}
.route li::before{grid-row:span 2;margin:0}
:root{--nav:60px}
.hero{padding-block:calc(var(--nav) + env(safe-area-inset-top,0px) + 48px) 40px}
.sub{font-size:17px}
.h1{font-size:28px;overflow-wrap:anywhere}
.lead{grid-template-columns:1fr;gap:20px;padding:22px}
.big{justify-self:start;text-align:left}
.big b{font-size:56px}
.grid,.grid.two{grid-template-columns:1fr}
.lessons,.lessons.two{grid-template-columns:1fr}
.prose .step-do{font-size:18px}
.lesson.wide .card-in{padding:20px 22px 22px}
.try{padding:22px}
.try .go{width:100%}
.level-head>b{width:34px;height:34px;font-size:16px}
.rail-all{margin-left:0}
.card{min-height:0;padding:22px}
.head{padding-top:36px}
.layout{padding-top:28px}
.stand{font-size:18px}
.prose{font-size:17px}
.figures{gap:18px 28px}
.figure{flex:1 1 40%}
.figure b{font-size:34px}
.steps{grid-template-columns:1fr}
.empty{padding:28px 22px}
}
@media (max-width:480px){
.cats{flex-wrap:nowrap;overflow-x:auto;margin-right:-16px;padding-right:16px;scrollbar-width:none;overscroll-behavior-x:contain}
.cats::-webkit-scrollbar{display:none}
.cats li{flex:none}
.ladder{flex-wrap:nowrap;overflow-x:auto;margin-right:-16px;padding-right:16px;scrollbar-width:none;overscroll-behavior-x:contain}
.ladder::-webkit-scrollbar{display:none}
.ladder li{flex:none}
.ladder a{white-space:nowrap}
.cats a{min-height:44px;white-space:nowrap}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`
  .trim()
  .replace(/\n/g, '')
  .concat(CHROME_CSS, BAR_CSS);
