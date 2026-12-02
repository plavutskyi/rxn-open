/**
 * The look of a partner's widgets: RXN's ink and violet edge, one orange action, the long and short colours —
 * and a light theme for a light page. One style block for every widget and theme, named by its hash in the widget's
 * policy (`lib/csp.ts` `embedCsp`); the theme is a class on `<html>` (`auto` follows the visitor's device). The device's own
 * faces, never a font file: a widget weighs a few kilobytes. No `color-scheme`: a frame whose scheme differs from its
 * page's gets an opaque backdrop, and the widget's rounded card would sit on a square. Pure.
 */

const DARK = '--bg:linear-gradient(165deg,#161228,#09080f);--edge:rgba(153,69,255,.3);--text:#eef1ff;--dim:rgba(238,241,255,.64);--faint:rgba(238,241,255,.42);--line:rgba(238,241,255,.08);--quiet:rgba(238,241,255,.07);--quiet-hover:rgba(238,241,255,.12);--long:#14f195;--short:#ff5a48;--mono:rgba(238,241,255,.08)';
const LIGHT = '--bg:#ffffff;--edge:rgba(23,18,46,.14);--text:#16122b;--dim:rgba(22,18,43,.66);--faint:rgba(22,18,43,.48);--line:rgba(22,18,43,.09);--quiet:rgba(22,18,43,.05);--quiet-hover:rgba(22,18,43,.09);--long:#047a4a;--short:#c42a1b;--mono:rgba(22,18,43,.06)';

export const EMBED_CSS = `
html{${DARK};--act:#ff681c;--act-top:#ff8a47;--act-ink:#160a03}
html.t-light{${LIGHT}}
@media (prefers-color-scheme:light){html.t-auto{${LIGHT}}}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;background:transparent}
body{color:var(--text);font:14px/1.35 system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;text-size-adjust:100%}
a{color:inherit;text-decoration:none}
a:focus-visible{outline:2px solid var(--act);outline-offset:2px;border-radius:6px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.n{font-variant-numeric:tabular-nums}
.w{display:flex;flex-direction:column;gap:10px;min-height:100vh;padding:14px 16px 10px;border-radius:12px;background:var(--bg);box-shadow:inset 0 0 0 1px var(--edge);overflow:hidden}
.top{display:flex;align-items:center;gap:10px;min-width:0}
.top > div{min-width:0;flex:1}
.h{margin:0;font-size:15px;font-weight:700;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s{margin:2px 0 0;color:var(--dim);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chip{flex:none;padding:3px 8px;border-radius:999px;background:var(--quiet);color:var(--dim);font-size:11px;white-space:nowrap}
.logo{flex:none;width:28px;height:28px;border-radius:50%;object-fit:cover;background:var(--mono)}
.logo.sm{width:20px;height:20px}
.mono{display:inline-grid;place-items:center;color:var(--dim);font-size:10px;font-weight:700;letter-spacing:-.02em}
.logo.sm.mono{font-size:8px}
.px{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px}
.px b{font-size:26px;font-weight:800;letter-spacing:-.01em;line-height:1.05}
.up{color:var(--long)}
.down{color:var(--short)}
.chg{font-weight:700;font-size:14px}
.facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0}
.facts div{min-width:0}
.facts dt{color:var(--faint);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.facts dd{margin:2px 0 0;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.facts dd small{display:block;color:var(--faint);font-size:11px;font-weight:400}
.acts{display:flex;gap:8px}
.go,.q{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:0 14px;border-radius:8px;font-size:13px;font-weight:800;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background-color .2s,box-shadow .2s}
.go{flex:1 1 auto;color:var(--act-ink);background:linear-gradient(180deg,var(--act-top),var(--act));box-shadow:inset 0 0 0 1px rgba(255,178,63,.4)}
.go:hover{box-shadow:inset 0 0 0 1px rgba(255,231,194,.7),0 6px 22px -10px rgba(255,104,28,.9)}
.q{flex:0 1 auto;min-width:72px;background:var(--quiet);box-shadow:inset 0 0 0 1px var(--line)}
.q:hover{background:var(--quiet-hover)}
.q.l{color:var(--long)}
.q.sh{color:var(--short)}
.foot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:6px;border-top:1px solid var(--line);color:var(--faint);font-size:11px}
.foot span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mark{flex:none;font-weight:900;letter-spacing:.08em;color:var(--dim)}
.rows{display:flex;flex-direction:column;margin:0 -6px;padding:0;list-style:none}
.rows li{min-width:0}
.row{display:grid;grid-template-columns:20px minmax(0,1fr) auto auto;align-items:center;gap:10px;min-height:38px;padding:4px 6px;border-radius:8px}
a.row:hover{background:var(--quiet)}
.row .nm{min-width:0}
.row .nm b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .nm small{display:block;color:var(--faint);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.row .v{text-align:right;font-size:13px;font-weight:600;white-space:nowrap}
.row .v small{display:block;color:var(--faint);font-size:11px;font-weight:400}
.row .c{min-width:58px;text-align:right;font-size:12px;font-weight:700}
.head{display:grid;grid-template-columns:20px minmax(0,1fr) auto auto;gap:10px;padding:0 6px;color:var(--faint);font-size:11px}
.head span:nth-child(3),.head span:nth-child(4){text-align:right}
.head span:nth-child(4){min-width:58px}
.ev{display:grid;grid-template-columns:52px minmax(0,1fr) auto;align-items:center;gap:10px;min-height:44px;padding:5px 6px;border-radius:8px}
a.ev:hover{background:var(--quiet)}
.ev time{display:flex;flex-direction:column;color:var(--dim);font-size:11px;line-height:1.25}
.ev time b{color:var(--text);font-size:13px}
.ev .nm b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ev .nm small{display:block;color:var(--faint);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ev .to{color:var(--act);font-size:12px;font-weight:700;white-space:nowrap}
.big{display:flex;align-items:baseline;gap:10px}
.big b{font-size:40px;font-weight:900;letter-spacing:-.02em;line-height:1}
.line{margin:0;color:var(--dim);font-size:13px}
.place{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--quiet);font-size:11px;font-weight:800}
.none{margin:0;color:var(--dim);font-size:13px}
.btn{min-height:100vh;display:flex;align-items:stretch}
.btn .go{flex:1;min-height:100vh;border-radius:10px;font-size:14px}
.btn .go .mark{color:var(--act-ink);opacity:.8}
@media (max-width:300px){.facts{grid-template-columns:repeat(2,minmax(0,1fr))}.facts div:nth-child(3){display:none}.row .c{display:none}.head span:nth-child(4){display:none}.row,.head{grid-template-columns:20px minmax(0,1fr) auto}}
`
  .trim()
  .replace(/\n/g, '');
