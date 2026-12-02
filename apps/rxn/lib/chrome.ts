/**
 * The one footer of rxn.gg's pages, and the bar above them (`bar/html.ts`) for the pages the server writes whole
 * (`../markets/pages.ts`, `../news/pages.ts`, `../share/serve.ts`): they put the strings in as they are, the Next pages
 * through `components/site/Chrome.tsx`. Pure: tested by `chrome.test.mjs`. Relative imports only.
 */

import { DEFAULT_LOCALE, type Locale } from '../i18n/config.ts';
import { getT } from '../i18n/server.ts';
import { barHtml, inLocale, type TabWords } from './bar/html.ts';
import { mark } from './bar/mark.ts';
import { groupsOf, rowOf, type Group, type Item, type ItemId } from './bar/groups.ts';
import { ROUTES, type Place, type Routes } from './bar/nav.ts';
import { BAR_SCRIPT } from './bar/script.ts';
import { COMPANY_PATHS, type CompanyPage } from './company/pages.ts';
import { LEGAL_DOCS, LEGAL_PATH, LEGAL_PATHS } from './legal/pages.ts';
import { TRADING } from './network.ts';
import { SEASON, SEASON_OPEN, type OpenSeason } from './points/view.ts';
import { API_DOCS, APPS_PATH, BLOG_PATH, EARN_PATH, LEARN_PATH, TELEGRAM_CHANNEL_URL, TELEGRAM_CHAT_URL, TERMINAL, X_URL } from './places.ts';

export { mark };

/** Where a page the server writes stands in the bar. */
export type Here = Place | null;

/** A footer's link: its address and its name — a key of the bar's own words (`chrome`), the name the menu gives it. */
type FootLink = readonly [href: string, name: FootName];
type FootName = `nav.${'trade' | 'today' | 'markets' | 'screener' | 'journal' | 'predictions' | 'bridge' | 'practice' | 'spot' | 'earn' | 'rewards' | 'referrals' | 'points' | 'leaderboard' | 'learn' | 'docs' | 'apps' | 'blog'}` | `menu.items.${'perps' | 'scalp' | 'myBots' | 'grid' | 'sentence' | 'myAgents' | 'topAgents' | 'createAgent' | 'versus' | 'cashback' | 'missions' | 'daily' | 'score' | 'league' | 'partners' | 'api'}.name` | `company.${CompanyPage}`;

/** The footer's columns, as the bar's sections run: Trade, Bots and agents, Earn and rewards, then the company and help. */
export type FootTitle = 'trade' | 'bots' | 'earn' | 'rewards' | 'company' | 'help';
export type FootColumn = readonly [title: FootTitle, links: readonly FootLink[]];

/** The menu's items each column takes, in its order (`bar/groups.ts`); the column's own pages stand beside them. */
const FOOT_ITEMS = {
  trade: ['perps', 'spot', 'scalp', 'demo'],
  bots: ['myBots', 'grid', 'sentence', 'myAgents', 'topAgents', 'createAgent', 'versus'],
  earn: ['rewardsHome', 'cashback', 'missions', 'daily', 'score', 'league', 'referrals', 'partners', 'points', 'leaderboard'],
} as const satisfies Readonly<Record<string, readonly ItemId[]>>;

type FootItem = (typeof FOOT_ITEMS)[keyof typeof FOOT_ITEMS][number];

/** An item's name in the footer: the place's own word where it has one (Demo, Spot, Referrals), else the menu's. */
const ITEM_NAME: Readonly<Record<FootItem, FootName>> = {
  perps: 'menu.items.perps.name',
  spot: 'nav.spot',
  scalp: 'menu.items.scalp.name',
  demo: 'nav.practice',
  myBots: 'menu.items.myBots.name',
  grid: 'menu.items.grid.name',
  sentence: 'menu.items.sentence.name',
  myAgents: 'menu.items.myAgents.name',
  topAgents: 'menu.items.topAgents.name',
  createAgent: 'menu.items.createAgent.name',
  versus: 'menu.items.versus.name',
  rewardsHome: 'nav.rewards',
  cashback: 'menu.items.cashback.name',
  missions: 'menu.items.missions.name',
  daily: 'menu.items.daily.name',
  score: 'menu.items.score.name',
  league: 'menu.items.league.name',
  referrals: 'nav.referrals',
  partners: 'menu.items.partners.name',
  points: 'nav.points',
  leaderboard: 'nav.leaderboard',
};

/**
 * A menu item the footer links: one with a page of its own in this build — the menu holds no other (`bar/groups.ts`) —
 * never a way into a page (Earn's pools) nor a bot's start in the terminal (`start`): the footer names each page once.
 */
const footItem = (item: Item | undefined): item is Item => item !== undefined && item.start === undefined && !item.href.includes('#') && !item.external;

/**
 * The footer's columns: the bar's sections, so the footer and the menu never disagree — Trade with Markets,
 * Predictions and Bridge; Bots and agents; Earn and rewards; then the company and where help is. Each link is a page
 * this build has, as the menu decides it (`bar/groups.ts`): a section the build does not serve has no link, nor a page
 * that is not open yet — the season's points and its table before it opens — never a 404. Each page once: the first
 * column that links it keeps it.
 */
export function footOf(routes: Routes = ROUTES): readonly FootColumn[] {
  const g = groupsOf(routes);
  const items = (group: Group | undefined, ids: readonly FootItem[]): FootLink[] =>
    ids.flatMap((id) => {
      const item = group?.items.find((i) => i.id === id);
      return footItem(item) ? [[item.href, ITEM_NAME[id]] as const] : [];
    });
  const row = rowOf(routes).flatMap((entry) => (entry.kind === 'link' ? [[entry.link.href, `nav.${entry.link.id}`] as const] : []));
  const company = (pages: readonly CompanyPage[]): FootLink[] => pages.map((page) => [COMPANY_PATHS[page], `company.${page}`] as const);
  const columns: readonly FootColumn[] = [
    ['trade', [...items(g.trade, FOOT_ITEMS.trade), ...row]],
    ['bots', [...items(g.bots, FOOT_ITEMS.bots), ...items(g.agents, FOOT_ITEMS.bots)]],
    // Earn's page where the menu shows it; without it the column is the rewards' alone, and says so.
    [g.earn ? 'earn' : 'rewards', [...(g.earn ? ([[EARN_PATH, 'nav.earn']] as const) : []), ...items(g.rewards, FOOT_ITEMS.earn)]],
    ['company', [...company(COMPANY_FOOT[0][1]), [BLOG_PATH, 'nav.blog'], [APPS_PATH, 'nav.apps']]],
    ['help', [[LEARN_PATH, 'nav.learn'], ['/docs', 'nav.docs'], [API_DOCS, 'menu.items.api.name'], ...company(COMPANY_FOOT[1][1])]],
  ];
  const seen = new Set<string>();
  return columns.map(([title, links]) => [title, links.filter(([href]) => !seen.has(href) && Boolean(seen.add(href)))] as const);
}

/**
 * The company's pages, in the footer's last two columns: who RXN is, then where help is — under their names in
 * `chrome.company`; the blog and the apps stand with the company, the lessons, the docs and the API with help.
 */
export const COMPANY_FOOT: readonly (readonly [title: 'title' | 'help', pages: readonly CompanyPage[]])[] = [
  ['title', ['about', 'roadmap', 'changelog', 'brand']],
  ['help', ['support', 'status', 'security']],
];

/**
 * The season's name where the status page names it, while it is not open: «Season 1 — soon» in the page's language;
 * null once the season is open — then it says its own word («Season 1»).
 * The footer names no season: its points stand under Earn and rewards once it is open, as the menu leads to them.
 */
export const seasonNameOf = (locale: Locale, season: OpenSeason | null = SEASON_OPEN): string | null => (season ? null : getT(locale, 'season')('soon', { n: SEASON.n }));

/** This build's footer: the pages this build's menu links. */
export const FOOT = footOf(ROUTES);

const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const ref = (href: string) => (href.startsWith(TERMINAL) ? ' data-ref' : '');

/** A column's head: the section's word (`foot`), the company's two as the company's pages name them. */
const FOOT_HEAD: Readonly<Record<FootTitle, 'foot.trade' | 'foot.bots' | 'foot.earn' | 'nav.rewards' | 'company.title' | 'company.help'>> = {
  trade: 'foot.trade',
  bots: 'foot.bots',
  earn: 'foot.earn',
  rewards: 'nav.rewards',
  company: 'company.title',
  help: 'company.help',
};

/** What stands inside `<footer class="rx-foot">`: the mark and line, X and Telegram, the five columns, the legal row, the note — in the page's language. */
export function footerInner(locale: Locale = DEFAULT_LOCALE, foot: readonly FootColumn[] = FOOT): string {
  const t = getT(locale, 'chrome');
  const cols = foot
    .filter(([, links]) => links.length > 0)
    .map(([title, links]) => `<div class="rx-col"><h2>${escAttr(t(FOOT_HEAD[title]))}</h2>${links.map(([href, name]) => `<a href="${escAttr(inLocale(href, locale))}"${ref(href)}>${escAttr(t(name))}</a>`).join('')}</div>`)
    .join('');
  const brand = `<a class="rx-brand" href="${inLocale('/', locale)}" aria-label="${escAttr(t('home'))}">${mark(24)}<span class="rx-word">RXN</span></a>`;
  // The legal pages, one row above the note, as the exchanges keep them: the hub's name, then each document.
  const legal = `<nav class="rx-legal" aria-label="${escAttr(t('legal.title'))}"><a href="${escAttr(inLocale(LEGAL_PATH, locale))}">${escAttr(t('legal.title'))}</a>${LEGAL_DOCS.map((doc) => `<a href="${escAttr(inLocale(LEGAL_PATHS[doc], locale))}">${escAttr(t(`legal.${doc}`))}</a>`).join('')}</nav>`;
  return `<div class="rx-foot-in"><div class="rx-about">${brand}<p>${escAttr(t('foot.line'))}</p><div class="rx-social"><a class="rx-x" href="${X_URL}" target="_blank" rel="noopener noreferrer">X · @rxn_gg</a><a class="rx-x" href="${TELEGRAM_CHANNEL_URL}" target="_blank" rel="noopener noreferrer">${escAttr(t('foot.channel'))}</a><a class="rx-x" href="${TELEGRAM_CHAT_URL}" target="_blank" rel="noopener noreferrer">${escAttr(t('foot.chat'))}</a></div></div>${cols}${legal}<small class="rx-note">${escAttr(t('foot.note'))}</small></div>`;
}

/** The phone's own words for its tabs (`phone.tabs`), in the page's language. */
export function tabWordsOf(locale: Locale = DEFAULT_LOCALE): TabWords {
  const t = getT(locale, 'phone');
  return { predict: t('tabs.predict'), bots: t('tabs.bots'), me: t('tabs.me'), account: t('tabs.account') };
}

/**
 * The bar for a page the server writes, with its script: the page names the script by hash in its policy
 * (`BAR_SCRIPT_HASH`) and takes `BAR_CSS` into its one style. A build that trades says the wallet's own words on Connect,
 * as the Next pages' bar does (`components/bar/Bar.tsx`). A nested page names the page it stands under (`back`): a phone
 * shows «Back» before the mark.
 */
export const headerHtml = (here: Here, locale: Locale = DEFAULT_LOCALE, back?: string): string =>
  `${barHtml({ here, locale, t: getT(locale, 'chrome'), tabs: tabWordsOf(locale), connectWord: TRADING ? getT(locale, 'wallet')('button.connect') : undefined, back })}<script>${BAR_SCRIPT}</script>`;
/** The whole footer, for a page the server writes. */
export const footerHtml = (locale: Locale = DEFAULT_LOCALE, foot: readonly FootColumn[] = FOOT): string => `<footer class="rx-foot">${footerInner(locale, foot)}</footer>`;

/**
 * The footer's style. Its own names (`rx-`) and its own measures, so it reads the same beside any page's style; the faces
 * are the page's (`--font-display` on a Next page, the files of `../news/style.ts` on a written one). Under a finger every
 * link is a row of 44 px: the columns lose their gaps to it, the social links their border for an underline. A phone
 * (480 px and under) shows none of it: its places and its note stand in the bar's Me (`bar/nav.ts`
 * `sheetOf`), and the footer is only the room of the tabs at the foot.
 */
export const CHROME_CSS = `
.rx-foot{--rx-field:var(--page-field,min(2400px,calc(100% - 2*max(clamp(16px,5vw,120px),env(safe-area-inset-left,0px)))));--rx-display:var(--font-display,'Hubot Sans'),system-ui,sans-serif;--rx-ui:var(--font-ui,'Mona Sans'),system-ui,sans-serif;--rx-text:#eef1ff;--rx-dim:rgba(238,241,255,.66);--rx-line:rgba(238,241,255,.07);font-family:var(--rx-ui);font-variant-numeric:normal;color:var(--rx-text)}
.rx-foot a{color:inherit;text-decoration:none}
.rx-brand{display:flex;align-items:center;gap:10px;flex:none}
.rx-word{font-family:var(--rx-display);font-weight:900;font-variation-settings:'wdth' 125;font-stretch:125%;font-size:18px;letter-spacing:.06em}
.rx-foot{border-top:1px solid var(--rx-line);padding-block:48px max(48px,env(safe-area-inset-bottom,0px));background:#06050c}
.rx-foot-in{width:var(--rx-field);margin-inline:auto;display:grid;grid-template-columns:minmax(0,1.6fr) repeat(5,minmax(0,1fr));gap:32px 24px}
.rx-about p{margin:14px 0 0;color:var(--rx-dim);font-size:15px}
.rx-social{display:flex;flex-direction:column;align-items:flex-start;gap:10px;margin-top:18px}
.rx-x{display:inline-block;color:var(--rx-dim);font-size:14px;border-bottom:1px solid rgba(238,241,255,.3);transition:color 160ms,border-color 160ms}
.rx-x:hover{color:var(--rx-text);border-bottom-color:#ff681c}
.rx-col{display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.rx-col h2{margin:0 0 4px;font-family:var(--rx-ui);font-weight:600;font-size:13px;color:var(--rx-dim)}
.rx-col a{font-size:15px;transition:color 160ms}
.rx-col a:hover{color:#ff8a47}
.rx-legal{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:4px 20px;padding-top:24px;border-top:1px solid var(--rx-line)}
.rx-legal a{display:inline-flex;align-items:center;min-height:32px;color:var(--rx-dim);font-size:14px;transition:color 160ms}
.rx-legal a:first-child{color:var(--rx-text);font-weight:600}
.rx-legal a:hover{color:#ff8a47}
.rx-note{grid-column:1/-1;padding-top:16px;color:var(--rx-dim);font-size:13px;line-height:1.5}
@media (max-width:1023px){
.rx-foot{padding-bottom:calc(48px + 60px + env(safe-area-inset-bottom,0px))}
}
@media (max-width:1100px){
.rx-foot-in{grid-template-columns:repeat(5,minmax(0,1fr))}
.rx-about{grid-column:1/-1}
}
@media (max-width:760px){
.rx-foot-in{grid-template-columns:repeat(3,minmax(0,1fr));gap:28px 16px}
.rx-about{grid-column:1/-1}
}
@media (pointer:coarse){
.rx-col{gap:0}
.rx-col h2{margin-bottom:0}
.rx-col a,.rx-legal a{display:inline-flex;align-items:center;min-width:44px;min-height:44px}
.rx-brand{position:relative}
.rx-brand::after{content:'';position:absolute;inset:-10px -4px}
.rx-legal{gap:0 20px}
.rx-social{gap:0 18px}
.rx-social .rx-x{display:inline-flex;align-items:center;min-height:44px;border-bottom:0;text-decoration:underline;text-decoration-color:rgba(238,241,255,.3);text-decoration-thickness:1px;text-underline-offset:5px}
}
@media (prefers-reduced-motion:reduce){.rx-foot *{transition:none!important}}
@media (max-width:480px){.rx-foot{height:calc(60px + env(safe-area-inset-bottom,0px));padding:0;border:0;background:none}.rx-foot-in{display:none}}
`
  .trim()
  .replace(/\n/g, '');
