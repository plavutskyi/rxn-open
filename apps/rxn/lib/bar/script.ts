/**
 * The bar's one small script, the same on every page: written whole into the pages the server writes and named
 * by hash in their policies, put once on every Next page by `components/bar/BarScript.tsx` and named by hash in theirs
 * (`../csp.ts`). It listens on the document, so a bar drawn after it (the terminal's, in the browser) works the same:
 *
 * - one menu open at a time; a click away or Escape closes it, and Escape gives the keyboard back to its button;
 * - the gear's switches and the globe's number format read and write `rxn.settings.v1` and tell the page
 *   (`rxn:settings`); «Reset layout» tells the desk (`rxn:layout-reset`);
 * - a language opens this same page in it and keeps the choice (`rxn_locale`, the language cookie); a page that is not
 *   in the languages yet (`LOCALIZED_PAGES`, `LOCALIZED_PATTERN`: a market's page, the blog's) stays where it is, the
 *   choice kept for the next;
 * - the phone's More opens its sheet over the tabs; its Language and Settings open the globe's and the gear's
 *   own panels, whose buttons a phone's row does not show; Android's Back closes the sheet (`CloseWatcher`, where the
 *   browser has it) rather than leaving the page;
 * - the row by sections: a section opens on a mouse's hover as on a click, and closes when the mouse leaves it
 *   — a click on its name keeps it open; the arrows walk the row (← →) and a section's items (↓ ↑, Home, End), Escape
 *   gives the keyboard back to the section's name, and a menu closes when the keyboard leaves it. A menu that would run
 *   past the screen's right edge is moved back inside it — only in the row by sections: the bar before it lays its
 *   menus out as it always did;
 * - the phone's keyboard (`./keys.ts`): the visual viewport that grows back by a keyboard's height while a field
 *   still holds the focus — Android's Back or «Done» put the keyboard away — marks the page (`KEYS_ATTR`), and the tabs
 *   the bar's style hid for the typing come back; the keyboard up again, or another field taking the focus, takes the
 *   mark off. The tallest the viewport stood in this width is its height without a keyboard: a browser's bars move it by
 *   less than a keyboard does, and a shell that shrinks the whole page for the keyboard (Android's WebView) reads the same.
 *   A turn of the phone says nothing by itself: the new width's height without a keyboard is not known yet, so a keyboard
 *   up through the turn is taken as still up — its tabs stay aside — and the lowest the viewport stands from then on is
 *   measured from: grown back by a keyboard's height, the keyboard went away.
 *
 * - the language a page will suggest (`hintOn`, the same rules) is marked on `<html>` (`HINT_ATTR`) as the script runs,
 *   before the page is first drawn: the strip's place is kept, and the page does not jump down when the strip comes.
 *
 * Plain script, no module: the defaults and the names come from `./settings.ts` and `./keys.ts`, so the two never differ.
 * Pure.
 */

import { DEFAULT_LOCALE, HINT_ATTR, LIVE_LOCALES, LOCALE_COOKIE, LOCALES, LOCALIZED_PAGES, LOCALIZED_PATTERN, NO_HINT_PAGES } from '../../i18n/config.ts';
import { KEYBOARD_PX, KEYS_ATTR, TYPING_FIELD } from './keys.ts';
import { DEFAULTS, LAYOUT_RESET_EVENT, SETTINGS_EVENT, SETTINGS_KEY } from './settings.ts';

const PREFIXES = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);

export const BAR_SCRIPT = `(()=>{if(window.__rxnBar)return;window.__rxnBar=1;
var K=${JSON.stringify(SETTINGS_KEY)},D=${JSON.stringify(DEFAULTS)},L=${JSON.stringify(PREFIXES)},P=${JSON.stringify(LOCALIZED_PAGES)},C=${JSON.stringify(LOCALE_COOKIE)},R=new RegExp(${JSON.stringify(LOCALIZED_PATTERN)});
(function(){try{var r=document.documentElement,HL=${JSON.stringify(LIVE_LOCALES)},c=('; '+document.cookie).split('; '+C+'=')[1],p=location.pathname,N=${JSON.stringify(NO_HINT_PAGES)},ls,i,t,b;c=c?c.split(';')[0]:'';
if(r.lang!==${JSON.stringify(DEFAULT_LOCALE)}||HL.indexOf(c)>=0||N.indexOf(p)>=0||(P.indexOf(p)<0&&!R.test(p)))return;ls=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''];
for(i=0;i<ls.length;i++){t=String(ls[i]).toLowerCase();b=t.split('-')[0];if(b==='zh'&&/-(tw|hk|mo|hant)\\b/.test(t))continue;if(HL.indexOf(b)>=0){if(b!==${JSON.stringify(DEFAULT_LOCALE)})r.setAttribute(${JSON.stringify(HINT_ATTR)},b);return}}}catch(e){}})();
function read(){var o={},k,s;for(k in D)o[k]=D[k];try{s=JSON.parse(localStorage.getItem(K)||'{}');if(s&&typeof s=='object')for(k in D)if(typeof s[k]==typeof D[k])o[k]=s[k]}catch(e){}return o}
function write(o){var out={},k;for(k in D)if(o[k]!==D[k])out[k]=o[k];try{localStorage.setItem(K,JSON.stringify(out))}catch(e){}window.dispatchEvent(new CustomEvent(${JSON.stringify(SETTINGS_EVENT)},{detail:o}))}
function sync(root){var o=read();root.querySelectorAll('[data-set]').forEach(function(b){b.setAttribute('aria-checked',o[b.getAttribute('data-set')]?'true':'false')});root.querySelectorAll('[data-numbers]').forEach(function(b){b.setAttribute('aria-checked',b.getAttribute('data-numbers')===o.numbers?'true':'false')});
var re=new RegExp('^/('+L.join('|')+')(?=/|$)'),p=location.pathname.replace(re,'')||'/',t=p+location.search+location.hash;root.querySelectorAll('a[data-locale]').forEach(function(a){var c=a.getAttribute('data-locale');a.href=c==='en'||(P.indexOf(p)<0&&!R.test(p))?t:'/'+c+(p==='/'?'':p)+location.search+location.hash})}
function shut(except){document.querySelectorAll('details[data-pop][open]').forEach(function(d){if(d!==except)d.open=false})}
var W=0;function sheet(open){document.querySelectorAll('[data-sheet-panel]').forEach(function(s){s.hidden=!open});document.querySelectorAll('[data-sheet]').forEach(function(b){b.setAttribute('aria-expanded',open?'true':'false')});if(W){try{W.destroy()}catch(e){}W=0}if(open&&window.CloseWatcher)try{W=new CloseWatcher();W.onclose=function(){W=0;sheet(false)}}catch(e){W=0}}
document.addEventListener('toggle',function(e){var d=e.target;if(!d.matches||!d.matches('details[data-pop]'))return;if(!d.open){d.removeAttribute('data-hover');return}shut(d);sheet(false);sync(d);fit(d)},true);
var M='.rb-groups>details[data-menu]',HV=window.matchMedia?matchMedia('(hover:hover) and (pointer:fine)'):null,TM=0;
function seen(el){return el.getClientRects().length>0}
function fit(d){var p=d.querySelector(':scope>.rb-panel');if(!p||!document.querySelector('.rb-groups')||!d.closest('.rb-groups,.rb-end')||innerWidth<900)return;p.style.marginLeft='';var r=p.getBoundingClientRect(),over=r.right-(document.documentElement.clientWidth-8);if(over>0)p.style.marginLeft=-over+'px'}
function row(){return[].slice.call(document.querySelectorAll(M+',.rb-groups>a.rb-link')).filter(seen)}
function links(d){return[].slice.call(d.querySelectorAll('.rb-panel a[href]')).filter(seen)}
document.addEventListener('pointerover',function(e){if(e.pointerType!=='mouse'||!HV||!HV.matches||!e.target.closest)return;var d=e.target.closest(M);clearTimeout(TM);if(d){if(!d.open)TM=setTimeout(function(){d.setAttribute('data-hover','');d.open=true},70);return}var o=document.querySelector(M+'[data-hover][open]');if(o)TM=setTimeout(function(){if(o.hasAttribute('data-hover'))o.open=false},160)});
document.addEventListener('focusin',function(e){var o=document.querySelector(M+'[open]');if(o&&!o.contains(e.target))o.open=false});
document.addEventListener('keydown',function(e){var t=e.target,k=e.key;if(!t.closest||e.altKey||e.ctrlKey||e.metaKey)return;var top=t.closest(M+'>summary,.rb-groups>a.rb-link'),pan=t.closest(M+'>.rb-panel'),d,l,i,n;
if(top&&(k==='ArrowRight'||k==='ArrowLeft')){e.preventDefault();l=row();i=l.indexOf(top.tagName==='SUMMARY'?top.parentNode:top);n=l[(i+(k==='ArrowRight'?1:l.length-1))%l.length];shut();(n.tagName==='DETAILS'?n.querySelector('summary'):n).focus();return}
if(top&&top.tagName==='SUMMARY'&&(k==='ArrowDown'||k==='ArrowUp')){e.preventDefault();d=top.parentNode;d.removeAttribute('data-hover');d.open=true;l=links(d);n=l[k==='ArrowDown'?0:l.length-1];n&&n.focus();return}
if(pan&&(k==='ArrowDown'||k==='ArrowUp'||k==='Home'||k==='End')){e.preventDefault();l=links(pan.parentNode);i=l.indexOf(t);n=l[k==='Home'?0:k==='End'?l.length-1:(i+(k==='ArrowDown'?1:-1)+l.length)%l.length];n&&n.focus();return}
if(pan&&(k==='ArrowRight'||k==='ArrowLeft')){e.preventDefault();d=pan.parentNode;l=row();i=l.indexOf(d);d.open=false;n=l[(i+(k==='ArrowRight'?1:l.length-1))%l.length];(n.tagName==='DETAILS'?n.querySelector('summary'):n).focus()}});
document.addEventListener('pointerdown',function(e){var t=e.target;if(!t.closest)return;if(!t.closest('details[data-pop]'))shut();if(!t.closest('[data-sheet-panel],[data-sheet]'))sheet(false)},true);
document.addEventListener('keydown',function(e){if(e.key!=='Escape')return;var d=document.querySelector('details[data-pop][open]');if(d){d.open=false;var s=d.querySelector('summary');s&&s.focus()}var b=document.querySelector('[data-sheet][aria-expanded=true]');if(b){sheet(false);b.focus()}});
document.addEventListener('click',function(e){var t=e.target;if(!t.closest)return;var b=t.closest(M+'[data-hover]>summary'),o;if(b){e.preventDefault();b.parentNode.removeAttribute('data-hover');return}b=t.closest('[data-set]');
if(b){o=read();o[b.getAttribute('data-set')]=!o[b.getAttribute('data-set')];write(o);sync(b.closest('details')||document);return}
b=t.closest('[data-numbers]');if(b){o=read();o.numbers=b.getAttribute('data-numbers');write(o);sync(b.closest('details')||document);return}
b=t.closest('[data-layout-reset]');if(b){window.dispatchEvent(new CustomEvent(${JSON.stringify(LAYOUT_RESET_EVENT)}));shut();return}
b=t.closest('a[data-locale]');if(b){document.cookie=C+'='+b.getAttribute('data-locale')+'; Path=/; Max-Age=31536000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');return}
b=t.closest('[data-pop-open]');if(b){o=document.querySelector('details.'+b.getAttribute('data-pop-open'));if(o){sheet(false);o.open=true}return}
b=t.closest('[data-sheet]');if(b){sync(document);sheet(b.getAttribute('aria-expanded')!=='true');return}
if(t.closest('details[data-pop] a[href]'))shut();if(t.closest('[data-sheet-panel] a[href]'))sheet(false)});
var V=window.visualViewport,KA=${JSON.stringify(KEYS_ATTR)},KF=${JSON.stringify(TYPING_FIELD)},KT=0,KW=innerWidth,KU=0;
if(V){KT=V.height*V.scale;V.addEventListener('resize',function(){var h=V.height*V.scale,r=document.documentElement,a=document.activeElement,f=a&&a.matches&&a.matches(KF);
if(innerWidth!==KW){KW=innerWidth;KT=h;KU=KU?2:0;return}
if(KU===2){if(h<KT)KT=h;else if(h-KT>${KEYBOARD_PX}){KU=0;KT=h;if(f)r.setAttribute(KA,'away')}return}
if(h>KT)KT=h;if(KT-h>${KEYBOARD_PX}){KU=1;r.removeAttribute(KA)}else if(KU){KU=0;if(f)r.setAttribute(KA,'away')}});
document.addEventListener('focusin',function(){document.documentElement.removeAttribute(KA)})}
})();`;

/**
 * The script's hash, as a policy names it: written out, because the middleware that puts it in a page's policy runs where
 * there is no hashing at hand. `bar.test.mjs` fails the moment it no longer matches the script.
 */
export const BAR_SCRIPT_HASH = 'gsPHnUHCe7yY44f8WULJKbVwgUYQtjV7SXGgwDVSZzY=';
