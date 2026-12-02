/**
 * RXN Assistant's panel: a document of its own at `/ai/panel`, shown in a frame
 * the terminal sandboxes without `allow-same-origin` — so it runs in an origin of its own, with no cookie, no storage and
 * no reach to the terminal's key. Its policy lets it run only its one script, load nothing and connect nowhere
 * (`connect-src 'none'`): the terminal asks the server and hands the panel what to draw over a `MessageChannel` port.
 * Trusted Types are required with no policy at all — no HTML is ever parsed from a string; everything is drawn with
 * `textContent` and `createElement`.
 *
 * The panel shows what the model said only as text, in paragraphs and «- » lists, with a number the data does not hold
 * marked «unverified»; a ticket only as the card the terminal wrote from the engine's numbers.
 *
 * Server only (node:crypto for the hashes).
 */

import { createHash } from 'node:crypto';
import { HELLO } from './protocol.ts';

const STYLE = `
:root{color-scheme:dark;--ink:#0b0a14;--card:#141022;--line:rgba(238,241,255,.09);--text:#eef1ff;--dim:rgba(238,241,255,.62);--faint:rgba(238,241,255,.4);--violet:#9945ff;--violet-soft:#c9a2ff;--action:#ff681c;--long:#14f195;--short:#ff4b3a;--amber:#ffb23f}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:var(--ink);color:var(--text);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit;cursor:pointer}
#app{display:flex;flex-direction:column;height:100%}
#app>*:not(main){flex:none}
header{display:flex;align-items:center;gap:8px;padding:12px 12px 10px;border-bottom:1px solid var(--line)}
.mark{width:22px;height:22px;border-radius:7px;background:linear-gradient(135deg,var(--violet),var(--action));display:grid;place-items:center;font-weight:700;font-size:11px;color:#fff;flex:none}
.title{font-weight:650;font-size:15px;white-space:nowrap}
.badge{font-size:10px;font-weight:700;letter-spacing:.04em;padding:1px 5px;border-radius:5px;border:1px solid rgba(153,69,255,.5);color:var(--violet-soft)}
.grow{flex:1}
.pill{font-size:12px;padding:3px 8px;border-radius:999px;background:rgba(153,69,255,.14);color:var(--violet-soft);white-space:nowrap;border:0}
.pill.low{background:rgba(255,178,63,.14);color:var(--amber)}
.pill.zero{background:rgba(255,75,58,.14);color:var(--short)}
.icon{width:30px;height:30px;border-radius:8px;border:1px solid var(--line);background:transparent;display:grid;place-items:center;color:var(--dim);flex:none}
.icon:hover{color:var(--text);border-color:rgba(238,241,255,.2)}
.sub{display:flex;align-items:center;gap:8px;padding:8px 12px 2px;background:var(--ink);color:var(--faint);font-size:12px}
main{flex:1;min-height:0;overflow-y:auto;padding:10px 12px 12px;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}
.msg{max-width:100%}
.msg.user{align-self:flex-end;background:rgba(153,69,255,.16);border:1px solid rgba(153,69,255,.28);padding:8px 10px;border-radius:12px 12px 4px 12px;max-width:88%;white-space:pre-wrap;overflow-wrap:anywhere}
.msg.assistant .text p{margin:0 0 8px}
.msg.assistant .text ul{margin:0 0 8px;padding-left:18px}
.msg.assistant .text li{margin:2px 0}
.unv{text-decoration:underline dotted var(--amber);text-underline-offset:3px;color:var(--amber)}
.note{font-size:13px;padding:8px 10px;border-radius:10px;background:rgba(238,241,255,.05);color:var(--dim)}
.note.warn{background:rgba(255,178,63,.1);color:var(--amber)}
.note.bad{background:rgba(255,75,58,.1);color:#ff8a7e}
.meta{font-size:11px;color:var(--faint);margin-top:4px}
.card{border:1px solid rgba(153,69,255,.32);border-radius:12px;background:var(--card);padding:10px;margin:6px 0}
.card h3{margin:0 0 6px;font-size:14px;display:flex;align-items:center;gap:6px}
.side{font-size:11px;font-weight:700;padding:1px 6px;border-radius:5px}
.side.long{background:rgba(20,241,149,.14);color:var(--long)}
.side.short{background:rgba(255,75,58,.14);color:var(--short)}
.venue{font-size:13px;font-weight:650;color:var(--text);margin:2px 0 8px}
.grid{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;font-size:13px}
.grid dt{color:var(--dim)}
.grid dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
.fine{font-size:12px;color:var(--dim);margin-top:8px}
.more{margin-top:6px;font-size:13px}
.more summary{cursor:pointer;color:var(--dim);list-style-position:inside}
.more summary:focus-visible{outline:2px solid rgba(153,69,255,.7);outline-offset:2px;border-radius:4px}
.more .grid{margin-top:4px}
.stale{font-size:12px;color:var(--amber);margin-top:6px}
.row{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}
.btn{border:0;border-radius:9px;padding:7px 11px;font-weight:600;font-size:13px}
.btn.primary{background:linear-gradient(180deg,#ff8a47,var(--action));color:#160a02}
.btn.ghost{background:rgba(238,241,255,.06);border:1px solid var(--line)}
.pick h4{margin:8px 0 4px;font-size:12px;color:var(--dim);font-weight:600}
.status{font-size:12px;color:var(--faint);padding:0 12px 6px}
.quick{display:flex;flex-wrap:wrap;gap:6px;padding:6px 12px}
.quick button{flex:none;border:1px solid var(--line);background:rgba(238,241,255,.04);border-radius:999px;padding:5px 10px;font-size:12px;color:var(--dim);white-space:nowrap}
.quick button:hover{color:var(--text)}
.composer{display:flex;flex-direction:column;gap:6px;padding:8px 12px 10px;border-top:1px solid var(--line)}
textarea{width:100%;resize:none;min-height:42px;max-height:120px;border-radius:10px;border:1px solid var(--line);background:rgba(6,5,12,.65);color:var(--text);font:inherit;padding:9px 10px;outline:none}
textarea:focus{border-color:rgba(153,69,255,.5)}
.bar{display:flex;align-items:center;gap:8px}
label.deep{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dim)}
.cost{font-size:11px;color:var(--faint)}
footer{padding:0 12px 10px;font-size:11px;color:var(--faint)}
table{width:100%;border-collapse:collapse;font-size:12px}
td{padding:5px 0;border-bottom:1px solid var(--line)}
td:last-child{text-align:right}
.sign{display:flex;flex-direction:column;gap:6px;margin:4px 0}
`;

/* The panel's one script: plain DOM, no HTML from strings. */
const SCRIPT = `(function(){
"use strict";
var port=null,W=null,S=null,app=document.getElementById("app");
var expected=new URL(location.href).origin;
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=String(text);return e}
function send(m){if(port)port.postMessage(m)}
function fill(t,v){return String(t).replace(/\\{(\\w+)\\}/g,function(m,k){return v&&k in v?String(v[k]):m})}
function svg(path){var ns="http://www.w3.org/2000/svg",s=document.createElementNS(ns,"svg");s.setAttribute("viewBox","0 0 16 16");s.setAttribute("width","14");s.setAttribute("height","14");s.setAttribute("fill","none");s.setAttribute("stroke","currentColor");s.setAttribute("stroke-width","1.6");s.setAttribute("aria-hidden","true");var p=document.createElementNS(ns,"path");p.setAttribute("d",path);s.appendChild(p);return s}
function textWith(parent,text,unv){
  var marks=(unv||[]).filter(function(u){return u&&text.indexOf(u)>=0});
  if(!marks.length){parent.appendChild(document.createTextNode(text));return}
  var i=0;
  while(i<text.length){
    var best=-1,which=null;
    for(var k=0;k<marks.length;k++){var at=text.indexOf(marks[k],i);if(at>=0&&(best<0||at<best)){best=at;which=marks[k]}}
    if(best<0){parent.appendChild(document.createTextNode(text.slice(i)));break}
    if(best>i)parent.appendChild(document.createTextNode(text.slice(i,best)));
    var s=el("span","unv",which);s.title=W.unverified;parent.appendChild(s);i=best+which.length;
  }
}
function body(text,unv){
  var box=el("div","text"),list=null;
  String(text||"").split(/\\n/).forEach(function(line){
    var t=line.trim();
    if(/^[-•]\\s+/.test(t)){if(!list){list=el("ul");box.appendChild(list)}var li=el("li");textWith(li,t.replace(/^[-•]\\s+/,""),unv);list.appendChild(li);return}
    list=null;if(!t)return;var p=el("p");textWith(p,t,unv);box.appendChild(p);
  });
  return box;
}
function card(c){
  var d=el("div","card"),h=el("h3");h.appendChild(el("span","",W.ticket.title+" · "+c.title));h.appendChild(el("span","side "+c.side,c.sideWord));d.appendChild(h);
  d.appendChild(el("div","venue",c.venue));
  var g=el("dl","grid");c.rows.forEach(function(r){g.appendChild(el("dt","",r[0]));g.appendChild(el("dd","",r[1]))});d.appendChild(g);
  if(c.more&&c.more.length){var x=el("details","more");x.appendChild(el("summary","",W.ticket.details));var g2=el("dl","grid");c.more.forEach(function(r){g2.appendChild(el("dt","",r[0]));g2.appendChild(el("dd","",r[1]))});x.appendChild(g2);d.appendChild(x)}
  d.appendChild(el("div","fine",c.rxnLine));d.appendChild(el("div","fine",W.ticket.gap+" "+W.ticket.signYourself));
  if(c.warn)d.appendChild(el("div","stale",c.warn));
  if(c.stale)d.appendChild(el("div","stale",c.stale));
  var row=el("div","row");
  if(c.stale){var r=el("button","btn primary",W.ticket.recalc);r.type="button";r.onclick=function(){send({type:"recalc",id:c.id})};row.appendChild(r)}
  else{var o=el("button","btn primary",W.ticket.openTicket),p=el("button","btn ghost",W.ticket.practice);
  o.type="button";p.type="button";o.onclick=function(){send({type:"open-ticket",id:c.id})};p.onclick=function(){send({type:"practice-ticket",id:c.id})};
  row.appendChild(o);row.appendChild(p)}
  d.appendChild(row);return d;
}
function pick(v){
  var d=el("div","pick");
  v.groups.forEach(function(g){d.appendChild(el("h4","",g.title));var t=el("table");g.rows.forEach(function(r){var tr=el("tr");tr.appendChild(el("td","",r[0]));tr.appendChild(el("td","",r[1]));t.appendChild(tr)});d.appendChild(t)});
  d.appendChild(el("div","fine",W.pick.fundingNote));
  d.appendChild(el("h4","",W.pick.calendar));
  if(v.calendar.length){var ul=el("ul");v.calendar.forEach(function(c){ul.appendChild(el("li","",c))});d.appendChild(ul)}else d.appendChild(el("div","fine",W.pick.none));
  var row=el("div","row"),a=el("button","btn primary",W.pick.build),b=el("button","btn ghost",W.pick.check);a.type="button";b.type="button";
  a.onclick=function(){send({type:"pick",kind:"ticket"})};b.onclick=function(){send({type:"pick",kind:"check"})};row.appendChild(a);row.appendChild(b);d.appendChild(row);return d;
}
var mainEl=null,lastLen=-1,seenSeq=-1;
function draw(){
  if(!W||!S)return;
  var keepDraft=document.activeElement&&document.activeElement.tagName==="TEXTAREA";
  var oldTa=app.querySelector("textarea"),cur=oldTa?oldTa.value:null;
  if(S.draftSeq!==seenSeq){seenSeq=S.draftSeq;cur=S.draft||"";keepDraft=keepDraft||!!S.draft}
  var top=mainEl?mainEl.scrollTop:0,atEnd=mainEl?mainEl.scrollHeight-mainEl.scrollTop-mainEl.clientHeight<40:true;
  app.replaceChildren();
  var h=el("header");var m=el("div","mark","R");h.appendChild(m);h.appendChild(el("div","title",W.title));h.appendChild(el("span","badge",W.badge));h.appendChild(el("div","grow"));
  var nb=el("button","icon");nb.type="button";nb.title=W.newChat;nb.setAttribute("aria-label",W.newChat);nb.appendChild(svg("M8 3v10M3 8h10"));nb.onclick=function(){send({type:"new-chat"})};h.appendChild(nb);
  var cb=el("button","icon");cb.type="button";cb.title=W.close;cb.setAttribute("aria-label",W.close);cb.appendChild(svg("M4 4l8 8M12 4l-8 8"));cb.onclick=function(){send({type:"close"})};h.appendChild(cb);
  app.appendChild(h);
  var sub=el("div","sub");sub.appendChild(el("span","grow",W.sub));
  if(S.balance){var pill=el("button","pill"+(S.balanceTone==="ok"?"":" "+S.balanceTone),S.balance);pill.type="button";pill.title=W.credits;pill.onclick=function(){send({type:"view",view:S.view==="journal"?"chat":"journal"})};sub.appendChild(pill)}
  app.appendChild(sub);
  mainEl=el("main");mainEl.setAttribute("aria-live","polite");
  if(S.view==="journal"){
    var jt=el("div","msg assistant");jt.appendChild(el("div","note info",W.journal.lead));
    (S.journalHead||[]).forEach(function(line){jt.appendChild(el("div","meta",line))});
    if(!S.journal||!S.journal.length)jt.appendChild(el("div","fine",W.journal.empty));else{var t=el("table");S.journal.forEach(function(r){var tr=el("tr");tr.appendChild(el("td","",r.when));tr.appendChild(el("td","",r.what));tr.appendChild(el("td","",r.model));tr.appendChild(el("td","",r.credits));t.appendChild(tr)});jt.appendChild(t)}
    var back=el("button","btn ghost",W.close);back.type="button";back.onclick=function(){send({type:"view",view:"chat"})};var rr=el("div","row");rr.appendChild(back);
    if(S.signedIn){var so=el("button","btn ghost",W.signOut);so.type="button";so.onclick=function(){send({type:"sign-out"})};rr.appendChild(so)}
    jt.appendChild(rr);mainEl.appendChild(jt);
  } else {
    if(!S.signedIn){var sg=el("div","sign note info");sg.appendChild(el("div","",W.signInWhy));var sb=el("button","btn primary",S.signing?W.signingIn:W.signIn);sb.type="button";sb.disabled=S.signing;sb.onclick=function(){send({type:"sign-in"})};var sr=el("div","row");sr.appendChild(sb);sg.appendChild(sr);mainEl.appendChild(sg)}
    S.messages.forEach(function(msg){
      var d=el("div","msg "+msg.role);
      if(msg.role==="user"){d.textContent=msg.text}else{
        if(msg.text)d.appendChild(body(msg.text,msg.unverified));
        if(msg.unverified&&msg.unverified.length)d.appendChild(el("div","meta",W.unverifiedNote));
        if(msg.pick)d.appendChild(pick(msg.pick));
        (msg.cards||[]).forEach(function(c){d.appendChild(card(c))});
        if(msg.note)d.appendChild(el("div","note "+(msg.tone||"info"),msg.note));
        if(msg.credits)d.appendChild(el("div","meta",msg.credits));
      }
      mainEl.appendChild(d);
    });
  }
  app.appendChild(mainEl);
  if(S.status)app.appendChild(el("div","status",S.status));
  if(S.view==="chat"){
    var q=el("div","quick");[["moving",W.quick.moving],["calendar",W.quick.calendar],["check",fill(W.quick.check,{market:S.market||"BTC"})],["explain",W.quick.explain],["ticket",W.quick.ticket]].forEach(function(b){var x=el("button","",b[1]);x.type="button";x.disabled=S.busy;x.onclick=function(){send({type:"quick",kind:b[0]})};q.appendChild(x)});app.appendChild(q);
    var f=el("div","composer");var ta=el("textarea");ta.placeholder=W.placeholder;ta.maxLength=2000;ta.rows=2;ta.value=cur!=null?cur:(S.draft||"");ta.setAttribute("aria-label",W.placeholder);
    ta.oninput=function(){send({type:"draft",text:ta.value})};
    function submit(){var t=ta.value.trim();if(!t||S.busy)return;ta.value="";send({type:"ask",text:t})}
    ta.onkeydown=function(e){if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit()}if(e.key==="Escape")send({type:"close"})};
    var bar=el("div","bar");
    if(S.deepAllowed){var lab=el("label","deep"),cbx=el("input");cbx.type="checkbox";cbx.checked=S.deep;cbx.onchange=function(){send({type:"deep",on:cbx.checked})};lab.title=W.deepHint;lab.appendChild(cbx);lab.appendChild(document.createTextNode(W.deep));bar.appendChild(lab);
    if(S.deep)bar.appendChild(el("span","cost",S.deepCost))}
    bar.appendChild(el("div","grow"));
    var go=el("button","btn primary",S.busy?W.stop:W.send);go.type="button";go.onclick=S.busy?function(){send({type:"stop"})}:submit;bar.appendChild(go);
    f.appendChild(ta);f.appendChild(bar);app.appendChild(f);
    if(keepDraft){ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length)}
  }
  app.appendChild(el("footer","",W.foot));
  if(atEnd||S.messages.length!==lastLen)mainEl.scrollTop=mainEl.scrollHeight;else mainEl.scrollTop=top;
  lastLen=S.messages.length;
}
window.addEventListener("message",function(e){
  if(port||e.source!==window.parent||e.origin!==expected||!e.data||e.data.type!=="${HELLO}"||!e.ports||!e.ports[0])return;
  port=e.ports[0];
  port.onmessage=function(ev){var d=ev.data;if(!d||typeof d!=="object")return;if(d.type==="init"){W=d.words;document.documentElement.lang=d.lang}else if(d.type==="state"){S=d.state;draw()}};
  port.postMessage({type:"ready"});
});
document.addEventListener("keydown",function(e){if(e.key==="Escape")send({type:"close"})});
})();`;

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64');

/** The panel's document. */
export const PANEL_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>RXN Assistant</title><style>${STYLE}</style></head><body><div id="app"></div><script>${SCRIPT}</script></body></html>`;

/** Its policy: its own script and style by hash, nothing loaded, nowhere to connect, framed only by rxn.gg itself. */
export const PANEL_CSP = [
  "default-src 'none'",
  `script-src 'sha256-${sha(SCRIPT)}'`,
  `style-src 'sha256-${sha(STYLE)}'`,
  'img-src data:',
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
  "require-trusted-types-for 'script'",
  "trusted-types 'none'",
  /* Sandboxed by its own policy too: opened anywhere — at the top, or in a frame without the attribute — it has no origin. */
  'sandbox allow-scripts',
].join('; ');

export const PANEL_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': PANEL_CSP,
  'X-Frame-Options': 'SAMEORIGIN',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export const PANEL_SCRIPT_FOR_TESTS = SCRIPT;
