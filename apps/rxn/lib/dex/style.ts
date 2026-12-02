/**
 * rxn.gg/dex/<name> in the language of rxn.gg/markets, whose style it starts from (`../markets/style.ts`): the
 * venue's name (it has no logo of its own, and none is drawn for it) and its four numbers, one orange action, its
 * markets as the list's rows with a quiet «Trade» each, the newest listings as small cards, the hours, the venue's facts
 * behind «Details», and the code its own team can copy. On a phone a row is the name, its price over its day's move,
 * and «Trade»: the name keeps the room it has on rxn.gg/markets, so no name breaks inside a word; a listing's day in
 * Korean breaks only between words (`keep-all`), never between «29» and «일». One style block in the page, allowed by
 * its hash (`serve.ts`). Pure.
 */

import { MARKETS_CSS } from '../markets/style.ts';

const OWN = `
.dx .mk-in{grid-template-columns:minmax(0,1fr)}
.dx-line{margin:16px 0 0;max-width:640px;color:var(--text-dim);font-size:17px;line-height:1.5}
.dx .mk-stats{margin:0}
.dx-sec{width:var(--field);margin:0 auto;padding:44px 0 0;scroll-margin-top:calc(var(--nav) + 24px)}
.dx-sec > h2{display:flex;align-items:center;gap:12px;margin:0 0 10px;font-family:var(--display);font-weight:900;font-variation-settings:'wdth' 125;text-transform:uppercase;font-size:clamp(22px,2.4vw,28px);line-height:1}
.dx-sec > h2 > span{font-family:var(--figures);font-weight:500;font-variation-settings:normal;font-size:15px;color:var(--text-dim);text-transform:none}
.dx-lead{margin:0 0 16px;max-width:720px;color:var(--text-dim);font-size:15px;line-height:1.5}
.dxrow{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr) 84px minmax(0,1fr) minmax(0,.9fr) minmax(0,1fr) max-content}
.dxrow .n{color:var(--text)}
.dxrow .n:hover b{text-decoration:underline;text-underline-offset:3px}
.dxrow .nt span{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.dxrow .t{display:flex;justify-content:flex-end}
.tk{display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;min-width:76px;height:36px;padding:0 14px;border-radius:4px;background:rgba(238,241,255,.04);box-shadow:inset 0 0 0 1px var(--line);color:var(--text);font-family:var(--figures);font-weight:700;font-size:13px;transition:box-shadow 160ms,background-color 160ms}
.tk.ghost{visibility:hidden}
.tk:hover{background:rgba(255,104,28,.12);box-shadow:inset 0 0 0 1px var(--action)}
.tag{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:3px;font-family:var(--figures);font-weight:700;font-variation-settings:normal;font-size:10px;letter-spacing:.06em;text-transform:uppercase}
.tag.g{color:var(--long);background:rgba(20,241,149,.08);box-shadow:inset 0 0 0 1px rgba(20,241,149,.28)}
.tag.sf{color:var(--text-dim);background:rgba(238,241,255,.05);box-shadow:inset 0 0 0 1px rgba(238,241,255,.18)}
.tag.nw{color:var(--warm);background:rgba(255,178,63,.1);box-shadow:inset 0 0 0 1px rgba(255,178,63,.3)}
.newest{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.nw-card{display:flex;flex-direction:column;gap:10px;min-width:0;padding:16px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.nw-card .nw-top{display:flex;align-items:center;gap:10px;min-width:0}
.nw-card .lg{flex:none;width:28px;height:28px;border-radius:50%;background:rgba(238,241,255,.06);object-fit:cover}
.nw-card .lg.lt{display:inline-grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(238,241,255,.1);color:var(--text-dim);font-family:var(--figures);font-weight:700;font-size:11px;line-height:1}
.nw-card a.nm{min-width:0;color:var(--text);font-family:var(--figures);font-weight:800;font-variation-settings:'wdth' 112;font-size:16px;overflow-wrap:break-word}
.nw-card .nw-day{display:flex;flex-wrap:wrap;align-items:center;gap:8px;color:var(--text-dim);font-size:13px}
.nw-card .nw-day:lang(ko){word-break:keep-all}
.nw-card .nw-px{display:flex;align-items:baseline;gap:10px;font-family:var(--figures);font-weight:700;font-size:16px}
.nw-card .nw-px .chg{font-size:14px}
.nw-card .tk{align-self:flex-start;margin-top:auto}
.hours{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin:0;color:var(--text-dim);font-size:15px;line-height:1.5}
.hours p{margin:0}
.hours .chip.state{font-family:var(--figures);font-weight:700;letter-spacing:.08em;color:var(--warm);background:rgba(255,178,63,.1);box-shadow:inset 0 0 0 1px rgba(255,178,63,.3)}
.hours .chip.state.open{color:var(--long);background:rgba(20,241,149,.08);box-shadow:inset 0 0 0 1px rgba(20,241,149,.28)}
.dx-more{width:var(--field);margin:28px auto 0}
.dx-more .facts{grid-template-columns:repeat(2,minmax(0,1fr))}
.dx-more .facts dd{font-size:18px}
.addr{display:block;margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:500;font-size:14px;overflow-wrap:anywhere;color:var(--text)}
.kit{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:12px}
.kit-box{display:flex;flex-direction:column;gap:10px;min-width:0;padding:20px;border-radius:8px;background:var(--glass);box-shadow:inset 0 0 0 1px var(--edge)}
.kit-box h3{margin:0;font-family:var(--display);font-weight:800;font-variation-settings:'wdth' 112;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--violet-soft)}
.kit-box p{margin:0;color:var(--text-dim);font-size:14px;line-height:1.5}
.kit-box b.lbl{font-size:13px;color:var(--text)}
.snip{margin:0;padding:12px 14px;border-radius:6px;background:var(--ink-deep);box-shadow:inset 0 0 0 1px var(--line);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.55;color:var(--text);white-space:pre-wrap;overflow-wrap:anywhere;user-select:all;-webkit-user-select:all}
.kit-box .badge{display:block;align-self:flex-start;height:20px;width:auto}
.kit-links{display:flex;flex-wrap:wrap;gap:8px 16px;padding-top:4px;font-size:14px}
.kit-links a{display:inline-flex;align-items:center;min-height:44px}
.kit-links a{color:var(--text);text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--edge)}
.kit-links a:hover{text-decoration-color:var(--text)}
@media (max-width:980px){.dxrow{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr) 80px minmax(0,1fr) minmax(0,1fr) max-content}.newest{grid-template-columns:repeat(2,minmax(0,1fr))}.kit{grid-template-columns:minmax(0,1fr)}}
@media (max-width:640px){
.dx-line{font-size:15px}
.dxrow{grid-template-columns:minmax(0,1fr) max-content max-content;grid-template-areas:'n p t' 'n c t';column-gap:10px;row-gap:2px;min-height:64px}
.dxrow > :first-child{grid-area:n}
.dxrow .p{grid-area:p;align-self:end}
.dxrow .c{grid-area:c;align-self:start;font-size:13px}
.dxrow .t{grid-area:t}
.dxrow .v,.dxrow .f,.dxrow .o,.dxrow.headrow .c{display:none}
.dxrow.headrow .p{grid-row:1 / span 2;align-self:center}
.dxrow .tk{min-width:64px;padding:0 10px}
.nw-card .nw-top{flex-direction:column;align-items:flex-start;gap:8px}
.newest{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.nw-card .nw-top .lg{width:22px;height:22px}
.nw-card a.nm{font-size:15px}
.tk{min-height:44px}
.nw-card{padding:14px}
.kit-box{padding:16px}
.dx-more .facts{grid-template-columns:minmax(0,1fr)}
.dx-sec{padding-top:36px}
}
@media (max-width:480px){
.dx .kicker .rubric,.mk-stats .growth,.tag.g,.dxrow .nt .tag.g,#kit,.more{display:none}
.dx .mk-stats{grid-template-columns:repeat(3,minmax(0,1fr))}
}
`
  .trim()
  .replace(/\n/g, '');

/** The one style block of a HIP-3 venue's page. */
export const DEX_CSS = `${MARKETS_CSS}${OWN}`;
