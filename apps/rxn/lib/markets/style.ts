/**
 * rxn.gg/markets in the language of rxn.gg/news (`../news/style.ts`, whose rules it starts from, the site's header and
 * footer among them): ink, thin lines, dark glass with a violet edge, one orange action, Hubot Sans for headings and Mona
 * Sans for figures — figures proportional, since Mona's tabular zero reads as «Θ». A market's page is its name, its
 * price, its four numbers and the button; everything else waits behind «Details». The list is a table with search and a
 * tab a class. One style block in the page, allowed by its hash (`serve.ts`). Pure.
 */

import { NEWS_CSS } from '../news/style.ts';

const OWN = `
:root{--short:#ff4b3a}
[hidden]{display:none!important}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.mk{position:relative;padding:56px 0 40px;background:radial-gradient(80% 120% at 85% -20%,rgba(153,69,255,.18),transparent 60%),radial-gradient(60% 90% at 0% -30%,rgba(255,104,28,.10),transparent 60%)}
.mk-list{padding-bottom:28px;z-index:21}
.mk-in{width:var(--field);margin-inline:auto;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:48px;align-items:center}
.mk .kicker .chip.state{font-family:var(--figures);font-variation-settings:normal;font-weight:700;letter-spacing:.08em;color:var(--warm);background:rgba(255,178,63,.1);box-shadow:inset 0 0 0 1px rgba(255,178,63,.3)}
.mk .kicker .chip.rule{font-family:var(--figures);font-variation-settings:normal;font-weight:700;letter-spacing:.08em;color:var(--text);background:rgba(153,69,255,.14);box-shadow:inset 0 0 0 1px rgba(153,69,255,.4)}
.mk .kicker .chip.state.open{color:var(--long);background:rgba(20,241,149,.08);box-shadow:inset 0 0 0 1px rgba(20,241,149,.28)}
.mk-in > div{min-width:0}
.mk-name{margin:16px 0 0;font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;letter-spacing:-.005em;line-height:1;font-size:clamp(34px,5.2vw,68px);overflow-wrap:break-word;text-wrap:balance}
.mk-name.long{font-size:clamp(30px,3.6vw,50px)}
.mk-logo{display:inline-grid;place-items:center;width:.8em;height:.8em;margin:0 .22em .06em 0;border-radius:50%;vertical-align:-.04em;background:rgba(238,241,255,.06);object-fit:cover}
.mk-logo.lt{box-shadow:inset 0 0 0 1px rgba(238,241,255,.12);color:var(--text-dim);font-size:.34em;font-weight:700;font-variation-settings:normal;letter-spacing:-.02em;line-height:1}
.mk-logo.pad,.mrow .lg.pad{box-sizing:border-box;background:#eef1ff;padding:.07em}
.mrow .lg.pad{padding:3px}
.mk-full{display:block;margin-top:16px;font-family:var(--figures);font-weight:500;font-variation-settings:normal;letter-spacing:0;font-size:18px;color:var(--text-dim);white-space:normal}
.mk-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 16px;margin-top:28px}
.mk-price b{font-family:var(--figures);font-weight:900;font-variation-settings:'wdth' 125;font-size:clamp(44px,5.6vw,76px);line-height:1;letter-spacing:-.005em}
.chg{font-family:var(--figures);font-weight:700;font-size:20px}
.chg.up{color:var(--long)}
.chg.down{color:var(--short)}
.mk-day{color:var(--text-dim);font-size:14px}
.mk-unit{margin:12px 0 0;color:var(--text-dim);font-size:15px}
.mk-pre{position:relative;display:flex;align-items:center;gap:10px;margin:10px 0 0;color:var(--warm);font-size:15px;font-weight:600}
.mk-gone{margin:12px 0 0;max-width:460px;color:var(--text-dim);font-size:15px}
.mk-price b.gone{color:var(--text-dim)}
.mk-last{color:var(--text-dim);font-size:15px;font-weight:600}
.age{margin-left:6px;color:var(--text-dim)}
.age.live{color:var(--long)}
.mk-act{margin-top:28px;display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.mk-act .go{margin:0;height:52px;padding:0 28px;font-family:var(--figures);font-size:14px}
.mk-sec{display:flex;flex-wrap:wrap;gap:8px}
.mk-act .sec{display:inline-flex;align-items:center;justify-content:center;height:44px;padding:0 16px;border-radius:8px;background:rgba(238,241,255,.05);box-shadow:inset 0 0 0 1px var(--edge);color:var(--text);font-family:var(--figures);font-size:13.5px;font-weight:700;text-decoration:none;white-space:nowrap;transition:background-color 160ms,box-shadow 160ms,color 160ms}
.mk-act .sec:hover{background:rgba(153,69,255,.16);box-shadow:inset 0 0 0 1px rgba(201,162,255,.55);color:#fff}
.mk-chart{position:relative;margin:0;padding:24px 24px 16px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.mk-chart svg{display:block;width:100%;height:auto}
.mk-chart figcaption{display:flex;justify-content:space-between;margin-top:10px;color:var(--text-dim);font-size:13px}
.mk-stats,.facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;padding:0;border-radius:8px;overflow:hidden;background:rgba(238,241,255,.1);border:1px solid rgba(238,241,255,.1)}
.mk-stats{grid-column:1/-1;margin:-8px 0 0;overflow:visible}
.mk-stats > div{position:relative}
.mk-stats > div:first-child{border-radius:7px 0 0 7px}
.mk-stats > div:last-child{border-radius:0 7px 7px 0}
.mk-stats dt{display:flex;align-items:center;gap:8px}
.mk-stats .i{position:static}
.mk-stats .i summary{flex:none;width:18px;height:18px;font-size:11px}
.mk-stats .i-in{position:absolute;display:block;left:0;right:auto;top:calc(100% + 6px);width:min(340px,calc(100vw - 32px));padding:14px 16px;border-radius:6px;background:#100d1c;font-size:14px;color:var(--text-dim)}
.facts{margin:8px 0 18px}
.mk-stats div,.facts div{display:flex;flex-direction:column;gap:6px;padding:18px 20px;background:var(--ink-deep)}
.mk-stats dt,.facts dt{color:var(--text-dim);font-size:13px}
.mk-stats dd,.facts dd{margin:0;font-family:var(--figures);font-weight:700;font-size:22px;color:var(--text)}
.facts dd{font-size:20px}
.mk-stats dd small,.facts dd small{display:block;margin-top:2px;font-family:'Mona Sans',system-ui,sans-serif;font-weight:400;font-size:13px;color:var(--text-dim)}
.mk-more{width:var(--field);margin:16px auto 0}
.mk-note{margin:0 0 12px;font-size:14px;line-height:1.5}
.more{width:var(--field);margin:0 auto;padding:40px 0 72px}
.more h2{margin:0 0 16px;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 112;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--text-dim)}
.pills{display:flex;flex-wrap:wrap;gap:8px}
.pills a{display:inline-flex;align-items:center;gap:10px;height:40px;padding:0 14px;border-radius:4px;background:rgba(238,241,255,.04);box-shadow:inset 0 0 0 1px var(--line);font-size:14px;transition:box-shadow 160ms,background-color 160ms}
.pills a:hover{background:rgba(238,241,255,.08);box-shadow:inset 0 0 0 1px var(--edge)}
.pills b{white-space:nowrap}
.pills span{font-size:13px}
.pills small{font-size:12px;color:var(--warm)}
.pills .here{display:inline-flex;align-items:center;gap:10px;height:40px;padding:0 14px;border-radius:4px;background:rgba(238,241,255,.08);box-shadow:inset 0 0 0 1px rgba(238,241,255,.2);font-size:14px}
.more.venues{padding-bottom:0}
.more.venues .mk-note{max-width:720px;color:var(--text-dim)}
.sub-row{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:20px}
.sub-row .sub{margin:0}
.sub-row .i-in{left:-12px}
.sub-acts{margin-left:auto;display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px}
.to-spot{display:inline-flex;align-items:center;height:36px;padding:0 14px;border-radius:8px;background:rgba(238,241,255,.05);box-shadow:inset 0 0 0 1px var(--line);color:var(--text);font-size:13.5px;font-weight:700;text-decoration:none;white-space:nowrap;transition:background-color 160ms,box-shadow 160ms}
.to-spot:hover{background:rgba(238,241,255,.11);box-shadow:inset 0 0 0 1px var(--edge)}
.to-charts{display:inline-flex;align-items:center;height:36px;padding:0 14px;border-radius:8px;background:rgba(153,69,255,.15);box-shadow:inset 0 0 0 1px rgba(201,162,255,.4);color:#efe7ff;font-size:13.5px;font-weight:700;text-decoration:none;white-space:nowrap;transition:background-color 160ms}
.to-charts:hover{background:rgba(153,69,255,.28);color:#fff}
.pulse{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:22px}
.pulse-card{display:flex;flex-direction:column;gap:4px;min-width:0;padding:14px 16px;border-radius:12px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge);text-decoration:none;color:var(--text);transition:box-shadow 160ms,background-color 160ms}
.pulse-link:hover{background:rgba(153,69,255,.1);box-shadow:inset 0 0 0 1px rgba(201,162,255,.5)}
.pulse-k{font-size:11.5px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--text-dim)}
.pulse-v{font-family:var(--figures);font-size:24px;font-weight:800;line-height:1.15;color:var(--text)}
.pulse-s{font-size:12px;color:var(--text-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pulse-mover{display:flex;align-items:center;gap:8px;min-width:0;margin:2px 0}
.pulse-mover .lg{flex:none;width:24px;height:24px;border-radius:50%;background:rgba(238,241,255,.06);object-fit:cover}
.pulse-mover .lg.lt{display:inline-grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(238,241,255,.12);color:var(--text-dim);font-family:var(--figures);font-weight:700;font-size:10px;line-height:1}
.pulse-mover .lg.pad{box-sizing:border-box;background:#eef1ff;padding:2px}
.pulse-mover b{font-family:var(--figures);font-size:18px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pulse-mover .chg{font-size:15px;margin-left:auto;white-space:nowrap}
.opps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:10px}
.opp-card{display:flex;flex-direction:column;gap:4px;min-width:0;padding:11px 14px;border-radius:10px;background:rgba(238,241,255,.03);box-shadow:inset 0 0 0 1px var(--line);text-decoration:none;color:var(--text);transition:box-shadow 160ms,background-color 160ms}
.opp-link:hover{background:rgba(153,69,255,.09);box-shadow:inset 0 0 0 1px rgba(201,162,255,.45)}
.opp-k{font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--text-dim)}
.opp-row{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0}
.opp-v{font-family:var(--figures);font-size:17px;font-weight:800;line-height:1.15}
.opp-s{font-size:11.5px;color:var(--text-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.opp-mover{display:flex;align-items:center;gap:7px;min-width:0;margin:1px 0}
.opp-mover .lg{flex:none;width:20px;height:20px;border-radius:50%;background:rgba(238,241,255,.06);object-fit:cover}
.opp-mover .lg.lt{display:inline-grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(238,241,255,.12);color:var(--text-dim);font-family:var(--figures);font-weight:700;font-size:9px;line-height:1}
.opp-mover .lg.pad{box-sizing:border-box;background:#eef1ff;padding:2px}
.opp-mover b{font-family:var(--figures);font-size:15px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.opp-mover .chg{font-size:13.5px;margin-left:auto;white-space:nowrap}
.opp-chip .chip.state{display:block;max-width:100%;height:auto;padding:0;background:none;box-shadow:none;font-family:var(--figures);font-size:11.5px;font-weight:600;letter-spacing:0;text-transform:none;overflow:hidden;text-overflow:ellipsis;color:var(--warm)}
.opp-chip .chip.state.open{color:var(--long)}
.breadth-bar{display:block;width:100%;height:4px;margin-top:3px;border-radius:2px;overflow:hidden}
.qsort{display:flex;flex-basis:100%;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;padding-top:2px}
.qsort::-webkit-scrollbar{display:none}
.qsort button{flex:none;height:32px;padding:0 12px;border:0;border-radius:999px;background:rgba(238,241,255,.04);box-shadow:inset 0 0 0 1px var(--line);color:var(--text-dim);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background-color 140ms,color 140ms,box-shadow 140ms}
.qsort button:hover{color:var(--text);background:rgba(238,241,255,.08)}
.qsort button[aria-pressed=true]{background:rgba(153,69,255,.18);box-shadow:inset 0 0 0 1px rgba(201,162,255,.45);color:var(--text)}
.venues-list{padding-top:0}
.find{position:sticky;top:calc(var(--nav) + env(safe-area-inset-top,0px));z-index:20;width:var(--field);margin:0 auto;padding:12px 0;display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;background:var(--ink-deep);border-bottom:1px solid var(--line)}
.search{display:flex;align-items:center;gap:10px;flex:0 1 340px;height:44px;padding:0 14px;border-radius:4px;background:rgba(238,241,255,.05);box-shadow:inset 0 0 0 1px var(--line);color:var(--text-dim);transition:box-shadow 160ms}
.search:focus-within{box-shadow:inset 0 0 0 1px var(--action)}
.search svg{flex:none;width:18px;height:18px}
.search input{flex:1;min-width:0;height:100%;border:0;background:none;color:var(--text);font:inherit;font-size:15px;outline:none}
.search input::placeholder{color:var(--text-dim)}
.tabs{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 32px),transparent);padding-right:24px}
.tabs::-webkit-scrollbar{display:none}
.tabs a{display:inline-flex;align-items:center;gap:8px;flex:none;height:36px;padding:0 12px;border-radius:4px;color:var(--text-dim);font-size:14px;transition:color 160ms,background-color 160ms}
.tabs a span{font-size:12px;color:var(--text-dim)}
.tabs a:hover{color:var(--text);background:rgba(238,241,255,.05)}
.tabs a[aria-current]{color:var(--text);background:rgba(238,241,255,.08);box-shadow:inset 0 0 0 1px rgba(238,241,255,.14)}
.idx{width:var(--field);margin:48px auto 72px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px 40px;align-items:center;padding:28px 32px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.idx h2{margin:0;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 112;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--violet-soft)}
.idx p{margin:10px 0 0;max-width:520px;color:var(--text-dim);font-size:16px}
.idx .big{justify-self:end}
.idx .details{grid-column:1/-1;margin:0}
.cls{width:var(--field);margin:0 auto;padding:40px 0 0;scroll-margin-top:calc(var(--nav) + 80px)}
.cls > h2{display:flex;align-items:center;gap:12px;margin:0 0 10px;font-family:var(--display);font-weight:900;font-variation-settings:'wdth' 125;text-transform:uppercase;font-size:clamp(22px,2.4vw,28px);line-height:1}
.cls > h2 > span{font-family:var(--figures);font-weight:500;font-variation-settings:normal;font-size:15px;color:var(--text-dim);text-transform:none}
.none{width:var(--field);margin:40px auto 0;color:var(--text-dim);font-size:16px}
.i{position:relative;text-transform:none;letter-spacing:0}
.i summary{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--text-dim);color:var(--text-dim);font-family:var(--figures);font-weight:700;font-variation-settings:normal;font-size:12px;list-style:none;cursor:pointer}
.i summary::-webkit-details-marker{display:none}
.i[open] summary,.i summary:hover{color:var(--text);box-shadow:inset 0 0 0 1.5px var(--text)}
.i-in{position:absolute;left:-12px;top:32px;z-index:10;width:min(360px,calc(100vw - 32px));padding:14px 16px;border-radius:6px;background:#100d1c;box-shadow:inset 0 0 0 1px var(--edge),0 20px 40px -12px rgba(0,0,0,.8);font-family:'Mona Sans',system-ui,sans-serif;font-weight:400;font-variation-settings:normal;font-size:14px;line-height:1.5;color:var(--text-dim)}
.i-in p{margin:0}
.rows{display:flex;flex-direction:column}
.mrow{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,.95fr) 82px minmax(0,.9fr) minmax(0,.85fr) minmax(0,.9fr) 72px 86px;gap:14px;align-items:center;min-height:48px;padding:0 12px;border-bottom:1px solid var(--line);transition:background-color 160ms}
.mrow:hover{background:rgba(238,241,255,.04)}
.mrow .n{display:flex;align-items:center;gap:12px;min-width:0;padding-block:8px}
.mrow .lg{flex:none;width:28px;height:28px;border-radius:50%;background:rgba(238,241,255,.06);object-fit:cover}
.mrow .lg.lt{display:inline-grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(238,241,255,.1);color:var(--text-dim);font-family:var(--figures);font-weight:700;font-size:11px;letter-spacing:-.02em;line-height:1}
.mrow .nt{display:flex;flex-direction:column;gap:2px;min-width:0}
.mrow .n b{overflow-wrap:break-word;font-family:var(--figures);font-weight:800;font-variation-settings:'wdth' 112;font-size:16px;letter-spacing:.01em}
.mrow .nt span{color:var(--text-dim);font-size:13px}
.mrow .p,.mrow .c,.mrow .v,.mrow .f,.mrow .o,.mrow .sp,.mrow .act{text-align:right;white-space:nowrap}
.mrow .sp{display:inline-flex;align-items:center;justify-content:flex-end}
.mrow .spark{display:block;width:64px;height:20px}
.mrow .sp-dash{color:rgba(238,241,255,.22);font-size:12px}
.mrow .act{display:inline-flex;justify-content:flex-end}
.mrow .go-btn{display:inline-flex;align-items:center;justify-content:center;height:30px;padding:0 10px;border-radius:6px;background:rgba(238,241,255,.04);box-shadow:inset 0 0 0 1px rgba(238,241,255,.14);color:var(--text-dim);font-family:var(--figures);font-size:12px;font-weight:700;cursor:pointer;transition:background-color 140ms,box-shadow 140ms,color 140ms}
.mrow:hover .go-btn,.mrow .go-btn:hover,.mrow .go-btn:focus-visible{background:rgba(255,104,28,.14);box-shadow:inset 0 0 0 1px rgba(255,104,28,.6);color:var(--action);outline:none}
.mrow .chg{font-size:15px}
.mrow .v,.mrow .f,.mrow .o{color:var(--text-dim)}
.mrow.headrow{min-height:36px;color:var(--text-dim);font-size:12px;letter-spacing:.06em;text-transform:uppercase}
.mrow.headrow:hover{background:none}
.headrow .sh{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:flex-end;gap:4px;min-height:36px;cursor:pointer;color:inherit;font:inherit;letter-spacing:inherit;text-transform:inherit}
.headrow .sh:hover,.headrow .sh[data-dir]{color:var(--text)}
@media (pointer:coarse){.headrow .sh{min-height:44px;min-width:44px}.tabs a{height:44px}.i summary{position:relative}.i summary::after{content:'';position:absolute;inset:-11px}}
.headrow .sh:focus-visible{outline:2px solid var(--action);outline-offset:2px}
.headrow .sh::after{content:'';width:0;height:0;border-inline:4px solid transparent;opacity:.35;border-top:5px solid currentColor}
.headrow .sh[data-dir=asc]::after{border-top:0;border-bottom:5px solid currentColor;opacity:1}
.headrow .sh[data-dir=desc]::after{opacity:1}
.rest summary{min-height:48px;padding-left:12px}
@media (max-width:980px){.pulse,.opps{grid-template-columns:repeat(2,minmax(0,1fr))}.mk-in{grid-template-columns:minmax(0,1fr);gap:32px}.mk-stats,.facts{grid-template-columns:repeat(2,minmax(0,1fr))}.mk-stats > div:nth-child(1){border-radius:7px 0 0 0}.mk-stats > div:nth-child(2){border-radius:0 7px 0 0}.mk-stats > div:nth-child(3){border-radius:0 0 0 7px}.mk-stats > div:nth-child(4){border-radius:0 0 7px 0}.mk-stats > div:nth-child(2n) .i-in{left:auto;right:0}.mrow{grid-template-columns:minmax(0,1.55fr) minmax(0,.95fr) 78px minmax(0,.9fr) minmax(0,.9fr) 82px}.mrow .f,.mrow .sp{display:none}}
@media (max-width:640px){
.mk{padding:18px 0 14px}
.mk-name{font-size:clamp(28px,9vw,40px)}
.mk-name.long{font-size:clamp(22px,7vw,30px)}
.mk-price{margin-top:20px}
.mk-act .go{width:100%}
.mk-sec{width:100%}
.mk-act .sec{flex:1 1 auto;height:44px;padding:0 12px;font-size:13px}
.pulse,.opps{gap:8px;margin-top:10px}
.pulse{margin-top:14px}
.pulse-card{padding:11px 12px}
.opp-card{padding:9px 11px}
.pulse-v{font-size:20px}
.pulse-mover b{font-size:15px}
.pulse-mover .chg{font-size:13.5px}
.opp-v{font-size:15px}
.opp-mover b{font-size:14px}
.opp-mover .chg{font-size:12.5px}
.sub-acts{margin-left:0}
.qsort button{height:36px;padding:0 12px}
.mk-chart{padding:16px 14px 12px}
.mk-stats{order:1;margin:0}
.mk-chart{order:2}
.mk-stats div,.facts div{padding:14px}
.mk-stats dd,.facts dd{font-size:18px}
.sub-row{margin-top:10px;gap:8px}
.sub-row .sub{font-size:14px;line-height:1.45}
.age{margin-left:0}
.cls{padding-top:22px}
.find{position:static;padding:8px 0;gap:10px}
.search{flex:1 1 100%}
.idx{grid-template-columns:minmax(0,1fr);padding:22px}
.idx .big{justify-self:start;text-align:left}
.mrow{grid-template-columns:minmax(0,1.8fr) minmax(0,.9fr) 72px;gap:10px;padding:0 4px}
.mrow .v,.mrow .o,.mrow .sp,.mrow .act{display:none}
.mrow .n b{font-size:15px}
.mrow .nt span{font-size:12px}
.mrow .lg{width:22px;height:22px}
.mrow .n{gap:8px}
.rest summary{padding-left:4px}
.i-in{left:auto;right:-60px}
.sub-row .i{position:static}
.sub-row .i-in{left:0;right:auto;top:calc(100% + 8px)}
}
`
  .trim()
  .replace(/\n/g, '');

/** The one style block of every markets page. */
export const MARKETS_CSS = `${NEWS_CSS}${OWN}`;
