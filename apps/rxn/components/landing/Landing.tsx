import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { localePath, type Locale } from '@/i18n/config';
import { formatOf } from '@/i18n/format';
import { getFormat, getT } from '@/i18n/server';
import { HOUSE_BOARD } from '@/lib/agents/house';
import { AGENT } from '@/lib/agents/rules';
import { AGENTS, GUARD_FACTS, KEY_DAYS, PRACTICE_BALANCE } from '@/lib/docs';
import { ALGO_SHOT, algoShotSrc, BOOK_SHOT, bookShotSrc, clockAt, DEMO_MARKET, DESK_SHOT, deskShotSrc, emOf, faceOf, FAQ, FEE_PERCENT, FEES, fitCqi, HERO_MARKETS, longestEm, MARKED, MIDNIGHTS, CJK, CEDILLA, HERO_DAY_SCRIPT, HERO_DAYS, heroFitAllOf, MOMENTS, placeOf, START, tie, WEEKEND_MINUTES } from '@/lib/landing';
import { agentsOf, heroMarketsOf, NETWORK, predictionsOf, switchOf, TRADING } from '@/lib/network';
import { PARTNER, termMonthsOf } from '@/lib/partners/rules';
import { AGENTS_PATH } from '@/lib/places';
import { TERMINAL_PATH } from '@/lib/route';
import { screenWordsOf } from '@/lib/landing-screen-words';
import { fontsOf } from '@/styles/fonts';
import { AppStart } from '../phone/AppStart';
import { LANDING_HIDDEN_CSS } from '../phone/landing-hidden';
import { SiteFooter, SiteHeader } from '../site/Chrome';
import { FeeCalc } from './FeeCalc';
import { FoldButton } from './Fold';
import { landingFace } from './fonts';
import { HeroLink } from './HeroLink';
import { Rotor } from './Rotor';
import { FromBlog } from './FromBlog';
import { FinalHead, StatusChip } from './Session';
import { BoardSlot, CountsSlot, HeroDeskSlot, PredictionsSlot, RiskSlot, TickerSlot } from './slots';
import h from './home.module.css';
import sc from './screen.module.css';

/**
 * rxn.gg's front page — «the landing 3», from the «RXN — Homepage» mockup. The page is complete as
 * the server draws it: every word, every rule and fee; the live parts — the exchange's state, the hero desk on BTC, the
 * ticker, the screener and its counts, the risk card — come on top once the browser is idle (`slots.tsx`). Every figure
 * is either read live or taken from the code that decides it: fees from the engine's list, the Guard's share, the key's
 * days, the agents' limits, the partners' share, Demo's balance. Every word is in the page's language
 * (`i18n/messages/en/landing.ts`): the page hands down its `locale`.
 */

const dim = 'rgba(238,241,255,.55)';

/** «→»: an action. */
function Go() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** «↗»: a page to read. */
function Out() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17L17 7M8 7h9v9" />
    </svg>
  );
}

function Tick({ color = '#14f195', size = 16 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Cross() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff4b3a" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function Logo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="-4 -4 72 72" aria-hidden="true">
      <path d="M14 4H60V50L50 60H4V14Z" fill="#0B0A14" stroke="#C9A2FF" strokeWidth="2.5" />
      <path d="M17 17L27 27M37 37L47 47" stroke="#9945FF" strokeWidth="7" />
      <path d="M12 52L62 2" stroke="#FF681C" strokeWidth="8" />
    </svg>
  );
}

/**
 * English names inside Turkish capitals, marked as English: Turkish capitalises i as İ, and «Hyperliquid» would read
 * «HYPERLİQUİD», «Scalping» «SCALPİNG».
 */
const ENGLISH = /\b(Hyperliquid|Scalping|scalping|Polymarket|Kalshi|Bitcoin|MetaMask|Rabby|tick|Tick|IPO)\b/;

function English({ text }: { text: string }) {
  const parts = text.split(ENGLISH);
  return <>{parts.map((part, i) => (i % 2 === 1 ? <span key={i} lang="en">{part}</span> : part))}</>;
}

/** A heading the dictionary breaks in two: the break stays, and each line balances on its own (`text-wrap: balance`). */
function Lines({ text }: { text: string }) {
  const parts = text.split('\n');
  if (parts.length === 1) return <English text={text} />;
  return (
    <>
      {parts.map((part, i) => (
        <span key={i} style={{ display: 'block' }}>
          <English text={part} />
        </span>
      ))}
    </>
  );
}

/** A section's eyebrow, where it says a state the heading doesn't (early access, Demo): its word, no number. */
function Eyebrow({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div className={h.eyebrow} style={style}>
      {children}
    </div>
  );
}

const tag: CSSProperties = { fontSize: '11px', letterSpacing: '.14em', textTransform: 'uppercase' };

/**
 * A partner's link (`rxn.gg/r/<code>` → `/?ref=partner&via=<code>`): the page is the same for everyone and kept
 * on the CDN, so the link's code is read in the browser, as the page is parsed — before it is drawn, so nothing moves
 * after. It marks the page (`data-invite`): the line naming the partner shows, and Demo — no wallet, no money — leads the
 * hero's and the last screen's buttons. The code goes into an attribute only (`data-code`, drawn by CSS), never into the
 * page's markup; a word that is not a code shape does nothing. Run once, by hash (`scripts/static-csp.mjs`).
 */
const INVITE_SCRIPT =
  "(function(){try{var v=new URLSearchParams(location.search).get('via');if(!v||!/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){2,19}$/.test(v))return;var r=document.querySelector('[data-landing]');if(!r)return;r.setAttribute('data-invite','');var c=r.querySelectorAll('[data-invite-code]');for(var i=0;i<c.length;i++)c[i].setAttribute('data-code',v)}catch(e){}})();";

const col = (gap: number): CSSProperties => ({ display: 'flex', flexDirection: 'column', gap: `${gap}px` });

export function Landing({ locale }: { locale: Locale }) {
  // The page's words with the language's no-break rules (`tie`): no line opens on a dash, no one-letter word ends one.
  const raw = getT(locale, 'landing');
  const t = ((key: string, values?: Record<string, unknown>) => tie(raw(key as never, values as never), locale)) as typeof raw;
  const f = getFormat(locale);
  // Trading figures — fees and dollars — as RXN's terminal writes them in every language (`$1,234.56`, `0.02%`), so no
  // ticket or fee list shows two ways of writing a number; shares said in words, counts and dates in the page's
  // own (`%25` in Turkish).
  const fig = formatOf('en');
  // An address of the English site in the page's language: `/referrals` → `/uk/referrals`.
  const to = (path: string) => localePath(locale, path);
  const dollars = (n: number) => fig.usd(n, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  // RXN's fees as a person reads them, a percent of the order: «0.02%» for each kind.
  const feeOf = (share: number) => fig.percent(share, FEE_PERCENT);
  const fee = Object.fromEntries(FEES.map(([share, key]) => [key, feeOf(share)]));
  // Whether trading is open on this deployment (`RXN_PAUSED`, read when it is built, as a change of it needs a new
  // deployment anyway): the words that promise a trade follow it — a paused or closing-only site says the paused line.
  const trading = TRADING && switchOf(NETWORK, process.env.RXN_PAUSED) === 'open';
  // The agents' state as the docs say it: early access until the server is out, then the deployment's switch.
  const agentsState = AGENTS.package === null ? t('agents.early') : trading && agentsOf(process.env.RXN_AGENTS) ? null : t('agents.readOnly');
  // Predictions only where the build opens the tab.
  const predictions = predictionsOf(process.env.NEXT_PUBLIC_RXN_PREDICTIONS, trading) !== 'off';
  // The tools' last row: Chase, Predictions and the desk a third each, or Chase and the desk half each without Predictions.
  const half = predictions ? h.b2 : h.b3;
  // The terminal in the page's language, as every other link of the page. Demo opens on a market it trades
  //: never on a market of the hero's word, where its ticket cannot trade yet.
  const practice = to(`${TERMINAL_PATH}?practice=1&market=${DEMO_MARKET}`);
  // The page's main buttons open the market the H1's word shows: one address a word, in the words' order —
  // once `RXN_HERO_MARKETS` is on; until then each word's button opens the terminal's first market, BTC.
  const heroHrefs = heroMarketsOf(process.env.RXN_HERO_MARKETS) ? HERO_MARKETS.map((coin) => to(`${TERMINAL_PATH}?market=${coin}`)) : HERO_MARKETS.map(() => to(TERMINAL_PATH));
  const keyMin = Math.min(...KEY_DAYS.choices);
  const keyMax = Math.max(...KEY_DAYS.choices);
  const guardShare = f.percent(Math.round(GUARD_FACTS.way * 100) / 100);
  // The H1: the market word turns in its own box (`Rotor`); screen readers and search read the plain line.
  const words = t('hero.rotate').split(' · ');
  const MARK = '⁣';
  // Every heading as large as its column lets its longest word be, in the language's own face.
  const face = faceOf(locale);
  // A heading the dictionary breaks in lines keeps each line whole where a readable size holds it (`--fit-line`).
  const fit = (text: string): CSSProperties => ({
    ['--fit' as string]: fitCqi(longestEm(text, face, locale)),
    ...(text.includes('\n') ? { ['--fit-line' as string]: fitCqi(Math.max(...text.split('\n').map((line) => emOf(line, face, locale)))) } : null),
  });
  const finalFit = (text: string) => ({ word: fitCqi(longestEm(text, face, locale)), line: fitCqi(Math.max(...text.split('\n').map((l) => emOf(l, face, locale)))) });
  // A figure stays one line: as large as its column lets the whole of it be.
  const figFit = (text: string): CSSProperties => ({ ['--fit' as string]: fitCqi(emOf(text, face, locale) + 0.2) });
  // The H1 for each day it may name (`HERO_DAYS`): the page is built once, so it carries every wording and the reader's
  // clock picks one before the first paint (`HERO_DAY_SCRIPT`); the size fits the widest, so nothing moves when it does.
  const titles = HERO_DAYS.map((when) => t('hero.title', { market: MARK, when }));
  const heroFit = heroFitAllOf(titles, MARK, words, face, locale);
  const heroLines = titles.map((title) => title.split(/<\/?line>/).map((line) => line.trim()).filter((line) => line.length > 0));
  /** A piece of the H1 as each day says it: once where every day says the same, else one wording a day, the reader's shown. */
  const byDay = (texts: readonly string[]) =>
    texts.every((text) => text === texts[0]) ? texts[0] : HERO_DAYS.map((when, k) => (
      <span key={when} className={h.day} data-on={when}>
        {texts[k]}
      </span>
    ));
  // The market word turns in its own box (`Rotor`), once, between what each day says before it and after it.
  const heroTitle = heroLines[0].map((line, i) => {
    const said = heroLines.map((lines) => lines[i] ?? line);
    return (
      <span key={i} style={{ display: 'block' }}>
        {line.includes(MARK) ? (
          <>
            {byDay(said.map((text) => text.split(MARK)[0]))}
            <Rotor words={words} />
            {byDay(said.map((text) => text.split(MARK).slice(1).join('')))}
          </>
        ) : (
          byDay(said)
        )}
      </span>
    );
  });
  // A partner's link: the line with the partner's word in its place, filled in by `INVITE_SCRIPT`.
  const inviteLine = t('invite.line', { code: MARK })
    .split(MARK)
    .map((part, i) => (
      <Fragment key={i}>
        {i > 0 && <b className={h.inviteCode} data-invite-code="" />}
        {part}
      </Fragment>
    ));
  // 65½: the weekend's hours, the half as a sign every language reads.
  const wholeHours = Math.floor(WEEKEND_MINUTES / 60);
  const hours = `${f.number(wholeHours)}${WEEKEND_MINUTES / 60 - wholeHours === 0.5 ? '½' : ''}`;
  // A list's words begin with a capital where the language has them («crypto and standard markets» → «Crypto …»).
  const cap = (s: string) => s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);

  return (
    <div className={h.rx} data-landing="">
      {/* The terminal holds the window still (globals.css); the landing is a page that scrolls — for as long as it is drawn. */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible;background:#06050c}'}</style>
      {/* An installed app starts on Trade: the landing is never its first screen. */}
      <style>{LANDING_HIDDEN_CSS}</style>
      <AppStart />

      {/* RXN's one bar, the same on every page. */}
      <SiteHeader here={null} />

      <main id="top" {...landingFace(locale, locale === 'vi' ? h.vi : MARKED.includes(locale) ? `${h.marks} ${CEDILLA.includes(locale) ? h.low : ''}` : CJK.includes(locale) ? h.cjk : undefined)}>
        {/* ---------------------------------------------------------------- hero -- */}
        <section aria-labelledby="hero-title" style={{ position: 'relative', overflow: 'hidden', paddingTop: 'clamp(40px, 5.6vw, 80px)', background: '#06050c' }}>
          <div className={h.stars} aria-hidden="true" style={{ position: 'absolute', inset: 0, opacity: 0.7 }} />
          <div aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '-30%', width: '1100px', height: '700px', transform: 'translateX(-50%)', background: 'radial-gradient(closest-side, rgba(153,69,255,.22), transparent)' }} />
          <div className={`${h.wrap} ${h.fit}`} style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 'clamp(20px, 2.2vw, 26px)' }}>
            <StatusChip hero />
            {/* The H1's words once: search reads the line as drawn, its first market word from the server; a screen
                reader hears the plain line, never the turning words. */}
            <h1 className={`${h.dsp} ${h.h1} ${heroFit.stack ? h.stack : ''} ${h.in} ${h.d1}`} id="hero-title" aria-label={t('hero.titlePlain')} style={{ ['--fit-line' as string]: heroFit.line, ['--fit-word' as string]: heroFit.word, ['--fit-rest' as string]: heroFit.rest }}>
              {heroTitle}
            </h1>
            <script dangerouslySetInnerHTML={{ __html: HERO_DAY_SCRIPT }} />
            <p className={`${h.lead} ${h.in} ${h.d2}`} style={{ textAlign: 'center', maxWidth: '700px', textWrap: 'pretty' }}>
              {t('hero.sub')}
            </p>
            {/* A partner's link: who sent this person, and that Demo needs no wallet — hidden until the link's code is read. */}
            <p className={`${h.invite} ${h.in} ${h.d3}`}>{inviteLine}</p>
            {/* One action, and the way to try it without money: the terminal is right under them. The action opens the market
                the H1's word shows, whichever word it is when clicked (`HeroLink`). From a partner's link Demo leads
                and the market follows (`INVITE_SCRIPT`). */}
            <div className={`${h.in} ${h.d3} ${h.ctas}`} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <HeroLink className={`${h.btn} ${h['btn-p']} ${h.ctaOpen}`} hrefs={heroHrefs}>
                {trading ? t('cta.start') : t('cta.open')} <Go />
              </HeroLink>
              <a className={`${h.btn} ${h['btn-g']} ${h.ctaDemo}`} href={practice}>
                {t('cta.demo')}
              </a>
            </div>
            <script dangerouslySetInnerHTML={{ __html: INVITE_SCRIPT }} />
          </div>
          <div className={h.wrap} style={{ position: 'relative', marginTop: 'clamp(36px, 4.4vw, 60px)', paddingBottom: 'clamp(56px, 7vw, 96px)' }}>
            <div
              className={h.glow}
              aria-hidden="true"
              style={{ position: 'absolute', left: '50%', top: '38%', width: '2600px', height: '2600px', transform: 'translateX(-50%)', borderRadius: '50%', background: 'radial-gradient(closest-side, #0b0a14 97%, rgba(11,10,20,0) 100%)', boxShadow: '0 -1px 0 rgba(255,214,150,.95), 0 -12px 36px rgba(255,138,71,.6), 0 -60px 150px rgba(255,104,28,.38), 0 -160px 320px rgba(153,69,255,.28)' }}
            />
            {/* The terminal's screen as rxn.gg/trade draws it, in the terminal's own faces — the page's Cyrillic and
                CJK faces are the landing's headings', not the terminal's. */}
            <div className={sc.screen} style={{ position: 'relative', ...fontsOf(locale).style }}>
              <a className={`${sc.card} ${h.lift}`} href={to(TERMINAL_PATH)} aria-label={t('cta.openFull')}>
                <HeroDeskSlot words={screenWordsOf(locale, (namespace) => getT(locale, namespace))} />
              </a>
            </div>
          </div>
        </section>

        <TickerSlot />

        {/* ---------------------------------------------------------------- 01 safety -- */}
        <section id="safety" className={h.sec} aria-labelledby="safety-title" data-fold="">
          <div className={h.wrap} style={col(48)}>
            <div className={`${h.g2} ${h.rv}`} style={{ gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, .85fr)', alignItems: 'end' }}>
              <div className={h.fit} style={col(22)}>
                <h2 className={`${h.dsp} ${h.h2}`} id="safety-title" style={fit(t('safety.title'))}>
                  <Lines text={t('safety.title')} />
                </h2>
              </div>
              <div style={col(18)}>
                <a className={h.lnk} href={`${to('/docs/security')}#key`}>
                  {t('safety.link')} <Out />
                </a>
              </div>
            </div>
            <div className={`${h.card} ${h.rv2} ${h.shell}`} style={{ borderRadius: '28px', padding: 'clamp(20px, 3.4vw, 44px)', ...col(36) }}>
              <div className={h.part} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: '14px' }}>
                {(
                  [
                    ['wallet', 'rgba(238,241,255,.06)', '#eef1ff', <svg key="i" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18M16 14.5h2" /></svg>, 'signs'],
                    ['terminal', '#0b0a14', '#eef1ff', <Logo key="i" size={26} />, 'sends'],
                    ['account', 'rgba(20,241,149,.1)', '#14f195', <svg key="i" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" /></svg>, null],
                  ] as const
                ).map(([key, iconBg, iconColor, icon, arrow], i) => {
                  const mid = key === 'terminal';
                  return (
                    <Fragment key={key}>
                      <div style={{ flex: '1 1 240px', padding: '24px', borderRadius: '18px', ...(mid ? { background: 'linear-gradient(165deg, rgba(153,69,255,.16), rgba(153,69,255,.04))', border: '1px solid rgba(201,162,255,.35)' } : { background: 'rgba(238,241,255,.03)', border: '1px solid rgba(238,241,255,.08)' }), ...col(12) }}>
                        <div style={{ width: '44px', height: '44px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: iconBg, color: iconColor }}>{icon}</div>
                        <div className={h.mono} style={{ ...tag, color: mid ? '#d9bfff' : dim }}>
                          {String(i + 1).padStart(2, '0')} · <English text={t(`safety.${key}.tag`)} />
                        </div>
                        <h3 style={{ fontSize: '19px', fontWeight: 700, lineHeight: 1.25, textWrap: 'balance' }}>{t(`safety.${key}.title`)}</h3>
                      </div>
                      {arrow && (
                        <div className={h['hide-s']} aria-hidden="true" style={{ flex: '0 0 auto', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: '6px', color: '#ff8a47', minWidth: '70px' }}>
                          <span className={h.mono} style={{ fontSize: '10px', letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(238,241,255,.5)', textAlign: 'center' }}>
                            {t(`safety.${arrow}`)}
                          </span>
                          <svg width="56" height="16" viewBox="0 0 56 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <path d="M2 8h50M46 3l6 5-6 5" />
                          </svg>
                        </div>
                      )}
                    </Fragment>
                  );
                })}
              </div>
              <div className={h.g2} style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '14px' }}>
                <div style={{ padding: '24px', borderRadius: '18px', background: 'rgba(20,241,149,.05)', border: '1px solid rgba(20,241,149,.2)' }}>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px' }}>{t('safety.can.title')}</h3>
                  <ul className={h.ticks} style={{ display: 'grid', gap: '12px', fontSize: '15px' }}>
                    {(['orders', 'guard', 'close'] as const).map((key) => (
                      <li key={key}>
                        <Tick size={18} />
                        {t(`safety.can.${key}`)}
                      </li>
                    ))}
                  </ul>
                </div>
                <div style={{ padding: '24px', borderRadius: '18px', background: 'rgba(255,75,58,.05)', border: '1px solid rgba(255,75,58,.22)' }}>
                  <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px' }}>{t('safety.never.title')}</h3>
                  <ul className={h.ticks} style={{ display: 'grid', gap: '12px', fontSize: '15px' }}>
                    {(['withdraw', 'transfer', 'outlive'] as const).map((key) => (
                      <li key={key}>
                        <Cross />
                        {t(`safety.never.${key}`, { max: keyMax })}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              {/* A risk line, always on view: trading carries risk, and Guard can fill worse in a fast market. */}
              <p className={h.small} style={{ color: dim }}>
                {t('safety.fine')}
              </p>
            </div>
            <FoldButton label={t('cta.more')} />
          </div>
        </section>

        {/* ---------------------------------------------------------------- 02 markets -- */}
        <section id="markets" className={h.sec} style={{ paddingTop: 0 }} aria-labelledby="markets-title">
          <div className={`${h.wrap} ${h.g2}`} style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.25fr)', alignItems: 'start' }}>
            <div className={`${h.rv} ${h.fit}`} style={col(22)}>
              <h2 className={`${h.dsp} ${h.h2}`} id="markets-title" style={fit(t('markets.title'))}>
                <Lines text={t('markets.title')} />
              </h2>
              <CountsSlot />
              {/* A risk line, always on view: these are perps, not shares. */}
              <p className={h.small} style={{ color: dim }}>
                {t('markets.shares')}
              </p>
            </div>
            <BoardSlot />
          </div>
        </section>

        {/* ---------------------------------------------------------------- 03 weekend -- */}
        <section id="weekend" className={h.sec} aria-labelledby="weekend-title" data-fold="" style={{ background: 'linear-gradient(180deg, #06050c 0%, #0f0a1f 30%, #120b24 70%, #06050c 100%)', overflow: 'hidden' }}>
          <div className={h.stars} aria-hidden="true" style={{ position: 'absolute', inset: 0, opacity: 0.9 }} />
          <div aria-hidden="true" style={{ position: 'absolute', right: '-10%', top: '10%', width: '900px', height: '700px', background: 'radial-gradient(closest-side, rgba(153,69,255,.2), transparent)' }} />
          <div className={h.wrap} style={{ position: 'relative', ...col(48) }}>
            <div className={`${h.g2} ${h.rv}`} style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'end' }}>
              <div className={h.fit} style={col(22)}>
                <h2 className={`${h.dsp} ${h.h2}`} id="weekend-title" style={fit(t('weekend.title'))}>
                  <Lines text={t('weekend.title')} />
                </h2>
              </div>
              <div style={{ display: 'flex', alignItems: 'end', gap: '20px', flexWrap: 'wrap' }}>
                <div className={`${h.dsp} ${h.num}`} style={{ fontSize: 'clamp(64px, 8vw, 112px)', color: '#ff8a47', lineHeight: 0.85 }}>
                  {hours}
                </div>
                <p className={h.lead} style={{ maxWidth: '360px' }}>
                  {t('weekend.hours')}
                </p>
              </div>
            </div>
            {/* On a phone, the hours and the moments wait behind «Show more» (`Fold.tsx`). */}
            <div className={h.part} style={col(48)}>
              <div className={h.rv2} aria-hidden="true" style={{ position: 'relative', paddingTop: '34px' }}>
                <div className={`${h.mono} ${h.small}`} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '20px', textTransform: 'uppercase' }}>
                  <span style={{ position: 'absolute', left: 0 }}>{t('clock.when', { day: t('clock.dayShort', { day: 'fri' }), time: '16:00' })}</span>
                  {MIDNIGHTS.filter(([d]) => d !== 'mon').map(([d, at]) => (
                    <span key={d} className={h['hide-s']} style={{ position: 'absolute', left: `${at * 100}%` }}>
                      {t('clock.dayShort', { day: d })}
                    </span>
                  ))}
                  <span style={{ position: 'absolute', right: 0 }}>{t('clock.when', { day: t('clock.dayShort', { day: 'mon' }), time: '09:30' })}</span>
                </div>
                <div style={{ position: 'relative', height: '6px', borderRadius: '6px', background: 'rgba(238,241,255,.08)' }}>
                  <div className={h.fill} style={{ position: 'absolute', inset: 0, borderRadius: '6px', background: 'linear-gradient(90deg, #ff681c, #ffb23f 60%, #14f195)' }} />
                  {MOMENTS.map((m, i) => {
                    const end = i === 0 || i === MOMENTS.length - 1;
                    return (
                      <span
                        key={m.key}
                        style={{ position: 'absolute', left: `${placeOf(m.minute) * 100}%`, top: '50%', width: end ? '14px' : '12px', height: end ? '14px' : '12px', margin: end ? '-7px 0 0 -7px' : '-6px 0 0 -6px', borderRadius: '50%', ...(end ? { background: m.tone, boxShadow: `0 0 0 4px ${m.tone}40` } : { background: '#0b0a14', border: `2px solid ${m.tone}` }) }}
                      />
                    );
                  })}
                </div>
              </div>
              <ol style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                {MOMENTS.map((m) => {
                  const { day: d, time } = clockAt(m.minute);
                  return (
                    <li key={m.key} className={`${h.card} ${h.hov} ${h.rv}`} style={{ padding: '22px', ...col(10), background: 'rgba(11,10,20,.72)' }}>
                      <span className={h.mono} style={{ fontSize: '12px', color: m.tone, textTransform: 'uppercase' }}>
                        {t('clock.when', { day: t('clock.dayShort', { day: d }), time })} · <English text={t(`moments.${m.key}.tag`)} />
                      </span>
                      <h3 style={{ fontSize: '19px', fontWeight: 700, lineHeight: 1.25 }}>{t(`moments.${m.key}.title`)}</h3>
                    </li>
                  );
                })}
              </ol>
            </div>
            <FoldButton label={t('cta.more')} />
          </div>
        </section>

        {/* ---------------------------------------------------------------- 04 tools -- */}
        <section id="tools" className={h.sec} aria-labelledby="tools-title" data-fold="">
          <div className={h.wrap} style={col(48)}>
            <div className={`${h.g2} ${h.rv}`} style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'end' }}>
              <div className={h.fit} style={col(22)}>
                <h2 className={`${h.dsp} ${h.h2}`} id="tools-title" style={fit(t('tools.title'))}>
                  <Lines text={t('tools.title')} />
                </h2>
              </div>
            </div>
            <div className={h.bento}>
              <article className={`${h.card} ${h.hov} ${h.b4} ${h.rv} ${h.shotCard}`}>
                <div style={{ ...col(8), maxWidth: '460px' }}>
                  <span className={h.mono} style={{ ...tag, color: '#ff8a47' }}>
                    <English text={t('tools.scalp.tag')} />
                  </span>
                  <h3 style={{ fontSize: '26px', fontWeight: 700, lineHeight: 1.2 }}>{t('tools.scalp.title')}</h3>
                </div>
                {/* The Scalp view's own book in the page's language (`bookShotSrc`): the exchange's step, trades at each price — and no market: every figure muted, its age with them. */}
                <img className={h.shot} src={bookShotSrc(locale)} width={BOOK_SHOT.width} height={BOOK_SHOT.height} alt={t('tools.scalp.alt')} loading="lazy" decoding="async" />
              </article>
              <article className={`${h.card} ${h.hov} ${h.b2} ${h.rv} ${h.part}`} style={{ padding: '26px', ...col(16) }}>
                <span className={h.mono} style={{ ...tag, color: '#ff8a47' }}>
                  {t('tools.risk.tag')}
                </span>
                <h3 style={{ fontSize: '21px', fontWeight: 700, lineHeight: 1.25 }}>{t('tools.risk.title')}</h3>
                <RiskSlot />
              </article>
              <article className={`${h.card} ${h.hov} ${h.b2} ${h.rv}`} style={{ padding: '26px', ...col(16) }}>
                <span className={h.mono} style={{ ...tag, color: '#d9bfff' }}>
                  {t('tools.guard.tag')}
                </span>
                <h3 style={{ fontSize: '21px', fontWeight: 700, lineHeight: 1.25 }}>{t('tools.guard.title', { share: guardShare })}</h3>
                {/* Guard over its mark, entry and liquidation under the line's ends: no word stands on another, in any language. */}
                <div style={{ marginTop: 'auto' }} aria-hidden="true">
                  <div className={h.mono} style={{ position: 'relative', height: '16px', marginBottom: '8px', fontSize: '11px', textTransform: 'uppercase', color: '#d9bfff' }}>
                    <span style={{ position: 'absolute', right: `${(1 - GUARD_FACTS.way) * 100}%`, transform: 'translateX(50%)' }}>Guard</span>
                  </div>
                  <div style={{ position: 'relative', height: '8px', borderRadius: '8px', background: 'linear-gradient(90deg, rgba(20,241,149,.5), rgba(153,69,255,.6) 80%, rgba(255,75,58,.8))' }}>
                    <span style={{ position: 'absolute', left: `${GUARD_FACTS.way * 100}%`, top: '-6px', width: '3px', height: '20px', marginLeft: '-1.5px', borderRadius: '2px', background: '#eef1ff' }} />
                  </div>
                  <div className={h.mono} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '11px', marginTop: '10px', color: 'rgba(238,241,255,.6)', textTransform: 'uppercase' }}>
                    <span>{t('tools.guard.entry')}</span>
                    <span>{t('tools.guard.liq')}</span>
                  </div>
                </div>
              </article>
              <article className={`${h.card} ${h.hov} ${half} ${h.rv} ${h.part}`} style={{ padding: '26px', ...col(16) }}>
                <span className={h.mono} style={{ ...tag, color: '#ff8a47' }}>
                  {t('tools.chase.tag')}
                </span>
                <h3 style={{ fontSize: '21px', fontWeight: 700, lineHeight: 1.25 }}>{t('tools.chase.title')}</h3>
                {/* The ticket's «More options» on Chase, as rxn.gg draws it in this language (`algoShotSrc`) — and no market: its price limit muted. */}
                <div className={h.crop}>
                  <img src={algoShotSrc(locale)} width={ALGO_SHOT.width} height={ALGO_SHOT.height} alt={t('tools.chase.alt')} loading="lazy" decoding="async" />
                </div>
              </article>
              {predictions && (
                <article className={`${h.card} ${h.hov} ${h.b2} ${h.rv} ${h.part}`} id="predictions" style={{ padding: '26px', ...col(16) }}>
                  <span className={h.mono} style={{ ...tag, color: '#86e1ff' }}>
                    {t('predictions.eyebrow')}
                  </span>
                  <h3 style={{ fontSize: '21px', fontWeight: 700, lineHeight: 1.25 }}>{t('predictions.title')}</h3>
                  {/* A live event from the tab's own read, or an honest line while there is none. */}
                  <PredictionsSlot />
                  <a className={h.lnk} href={to(`${TERMINAL_PATH}?tab=predictions`)}>
                    {t('predictions.open')} <Out />
                  </a>
                </article>
              )}
              {/* Without the Predictions card, Chase and the desk share their row half and half: no hole in the grid. */}
              <article className={`${h.card} ${h.hov} ${half} ${h.rv} ${h.part}`} style={{ padding: '26px', ...col(16) }}>
                <span className={h.mono} style={{ ...tag, color: '#ff8a47' }}>
                  {t('tools.desk.tag')}
                </span>
                <h3 style={{ fontSize: '21px', fontWeight: 700, lineHeight: 1.25 }}>{t('tools.desk.title')}</h3>
                {/* A real frame of the desk, in the page's language (`deskShotSrc`), not a drawing of boxes — and no market: its figures muted, no «Live». */}
                <img className={h.deskShot} src={deskShotSrc(locale)} width={DESK_SHOT.width} height={DESK_SHOT.height} alt={t('tools.desk.alt')} loading="lazy" decoding="async" />
              </article>
            </div>
            <FoldButton label={t('cta.more')} />
          </div>
        </section>

        {/* ---------------------------------------------------------------- 05 fees -- */}
        <section id="fees" className={h.sec} style={{ paddingTop: 0 }} aria-labelledby="fees-title" data-fold="">
          <div className={`${h.wrap} ${h.g2}`} style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'start' }}>
            <div className={`${h.rv} ${h.fit}`} style={col(22)}>
              <h2 className={`${h.dsp} ${h.h2}`} id="fees-title" style={fit(t('cost.title'))}>
                <Lines text={t('cost.title')} />
              </h2>
              <ul style={{ display: 'grid', marginTop: '8px' }}>
                {FEES.map(([share, key], i) => (
                  <li key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '16px', padding: '14px 0', borderTop: '1px solid rgba(238,241,255,.08)', ...(i === FEES.length - 1 ? { borderBottom: '1px solid rgba(238,241,255,.08)' } : null) }}>
                    <span className={h.small}>{cap(t(`fees.what.${key}`))}</span>
                    <span className={`${h.dsp} ${h.num}`} style={{ fontSize: '30px', whiteSpace: 'nowrap', ...(share === 0 ? { color: '#14f195' } : null) }}>
                      {feeOf(share)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className={h.small} style={{ color: dim }}>
                {t('cost.cap')}
              </p>
            </div>
            <div className={`${h.card} ${h.rv2} ${h.part}`} style={{ padding: 'clamp(22px, 3vw, 36px)', borderRadius: '28px', ...col(22) }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{t('calc.title')}</h3>
              </div>
              <FeeCalc />
              <a className={h.lnk} href={to('/docs/fees')}>
                {t('cost.more')} <Out />
              </a>
            </div>
            <FoldButton label={t('cta.more')} />
          </div>
        </section>

        {/* ---------------------------------------------------------------- 06 agents -- */}
        <section id="agents" aria-labelledby="agents-title" data-fold="" style={{ paddingInline: 'clamp(10px, 1.6vw, 24px)' }}>
          <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 'clamp(24px, 3vw, 40px)', background: 'radial-gradient(120% 90% at 85% 0%, #3a1d5e 0%, #1a1030 38%, #0b0a14 75%)', border: '1px solid rgba(201,162,255,.2)', paddingBlock: 'clamp(64px, 8vw, 120px)' }}>
            <div className={h.stars} aria-hidden="true" style={{ position: 'absolute', inset: 0, opacity: 0.45 }} />
            <div className={h.wrap} style={{ position: 'relative', ...col(48) }}>
              <div className={h.g2} style={{ gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, .95fr)', alignItems: 'center' }}>
                <div className={`${h.rv} ${h.fit}`} style={col(22)}>
                  <Eyebrow>
                    {t('agents.eyebrow')}
                    {agentsState && (
                      <span className={`${h.chip} ${h['chip-v']}`} style={{ letterSpacing: 0, textTransform: 'none', fontFamily: 'var(--font-ui), sans-serif' }}>
                        {agentsState}
                      </span>
                    )}
                  </Eyebrow>
                  <h2 className={`${h.dsp} ${h.h2}`} id="agents-title" style={fit(t('agents.title'))}>
                    <Lines text={t('agents.title')} />
                  </h2>
                  <div className={`${h.stats} ${h.s3}`}>
                    <div className={h.stat}>
                      <div className={`${h.dsp} ${h.num} ${h.fig}`}>{f.number(AGENTS.readTools)}</div>
                      <div className={h.small}>{t('agents.figures.tools')}</div>
                    </div>
                    <div className={h.stat}>
                      <div className={`${h.dsp} ${h.num} ${h.fig}`} style={figFit(t('figure.days', { n: AGENTS.maxDays }))}>
                        {t('figure.days', { n: AGENTS.maxDays })}
                      </div>
                      <div className={h.small}>{t('agents.figures.days')}</div>
                    </div>
                    <div className={h.stat}>
                      <div className={`${h.dsp} ${h.num} ${h.fig}`} style={{ color: '#ff8a47' }}>
                        {f.number(0)}
                      </div>
                      <div className={h.small}>{t('agents.figures.withdraw')}</div>
                    </div>
                  </div>
                </div>
                <div className={`${h.rv2} ${h.part}`} style={{ position: 'relative' }}>
                  <div aria-label={t('agents.mandate.label')} role="group" style={{ position: 'relative', borderRadius: '24px', background: '#0b0a14', border: '1px solid rgba(201,162,255,.38)', boxShadow: '0 40px 100px -40px rgba(153,69,255,.6)', overflow: 'hidden' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 22px', borderBottom: '1px solid rgba(238,241,255,.08)' }}>
                      <span style={{ fontWeight: 700 }}>{t('agents.mandate.head')}</span>
                      <span className={h.mono} style={{ ...tag, color: dim }}>
                        {t('agents.mandate.tag')}
                      </span>
                    </div>
                    <dl className={h.mono} style={{ margin: 0, display: 'grid', fontSize: '14px' }}>
                      {(
                        [
                          ['loss', dollars(50), null],
                          ['size', dollars(50 * AGENTS.notionalPerLoss), null],
                          ['guard', t('agents.mandate.guardValue'), '#d9bfff'],
                        ] as const
                      ).map(([key, value, color], i, all) => (
                        <div key={key} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '15px 22px', ...(i < all.length - 1 ? { borderBottom: '1px solid rgba(238,241,255,.06)' } : null) }}>
                          <dt style={{ color: 'rgba(238,241,255,.6)', fontFamily: 'var(--font-ui), sans-serif' }}>{t(`agents.mandate.${key}`)}</dt>
                          <dd style={{ margin: 0, fontWeight: 600, textAlign: 'right', ...(color ? { color } : null) }}>{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className={h.small} style={{ padding: '16px 22px', background: 'rgba(153,69,255,.08)', display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#c9a2ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
                        <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />
                      </svg>
                      {t('agents.mandate.note')}
                    </div>
                  </div>
                </div>
              </div>
              <div className={`${h.rv} ${h.part}`} style={col(16)}>
                {/* The board's one way in beside its heading: what an agent's creator earns is the Earn block's to say. */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: '16px', flexWrap: 'wrap' }}>
                  <div style={col(4)}>
                    <h3 style={{ fontSize: '20px', fontWeight: 700 }}>{t('agents.board.title')}</h3>
                    <span className={h.small}>{t('agents.board.ranked', { n: AGENT.rankMinTrades })}</span>
                  </div>
                  <a className={`${h.btn} ${h['btn-g']}`} href={to(AGENTS_PATH)} style={{ minHeight: '44px' }}>
                    {t('agents.link')}
                  </a>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                  {HOUSE_BOARD.map((a) => (
                    <a key={a.id} className={`${h.card} ${h.hov}`} href={`${to(AGENTS_PATH)}/${a.id}`} style={{ padding: '20px', ...col(8), background: 'rgba(11,10,20,.75)', color: '#eef1ff' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <b>{a.name}</b>
                        <span className={h.chip} style={{ minHeight: '24px', padding: '0 9px', fontSize: '11px' }}>
                          {t('agents.board.fresh')}
                        </span>
                      </div>
                      <span className={h.small}>
                        {t(`agents.board.${a.id as 'funding-harvest' | 'trend-rider' | 'earnings-guard' | 'weekend-index'}`)} · {t('figure.upTo', { n: a.times })}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
              <FoldButton label={t('cta.more')} />
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- 07 demo -- */}
        {/* Demo as it is: practice money on Hyperliquid's own perps, no wallet. The block promises nothing the site has not
            opened. */}
        <section id="demo" className={h.sec} aria-labelledby="demo-title">
          <div className={`${h.wrap} ${h.g2}`} style={{ gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, .9fr)', alignItems: 'center' }}>
            <div className={`${h.rv} ${h.fit}`} style={col(22)}>
              <Eyebrow style={{ color: '#86e1ff' }}>{t('practice.eyebrow')}</Eyebrow>
              <h2 className={`${h.dsp} ${h.h2}`} id="demo-title" style={fit(t('practice.title'))}>
                <Lines text={t('practice.title')} />
              </h2>
              <p className={h.lead}>{t('practice.line', { balance: dollars(PRACTICE_BALANCE) })}</p>
              <div style={{ paddingTop: '6px' }}>
                <a className={`${h.btn} ${h['btn-pr']}`} href={practice}>
                  {t('cta.practice')}
                </a>
              </div>
            </div>
            {/* The block's figures: Demo's balance large, as the weekend's hours are, and the replay's top speed under it. */}
            <div className={`${h.card} ${h.rv2}`} style={{ borderRadius: '28px', padding: 'clamp(24px, 3.4vw, 44px)', ...col(28), borderColor: 'rgba(79,209,255,.3)', background: 'radial-gradient(90% 120% at 100% 0%, rgba(79,209,255,.16), transparent 60%), linear-gradient(165deg, #0f1a2a, #09080f)' }}>
              <div style={col(10)}>
                <span className={`${h.dsp} ${h.num}`} style={{ fontSize: 'clamp(56px, 7vw, 104px)', lineHeight: 0.85, color: '#86e1ff', whiteSpace: 'nowrap' }}>
                  {dollars(PRACTICE_BALANCE)}
                </span>
                <span className={h.small}>{t('practice.figures.balance')}</span>
              </div>
              <div style={{ ...col(8), paddingTop: '22px', borderTop: '1px solid rgba(238,241,255,.08)' }}>
                <span className={`${h.dsp} ${h.num}`} style={{ fontSize: 'clamp(34px, 3.2vw, 44px)', lineHeight: 0.9 }}>
                  {t('figure.times', { n: 60 })}
                </span>
                <span className={h.small}>{t('practice.figures.replay')}</span>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- 08 earn -- */}
        <section id="earn" className={h.sec} style={{ paddingTop: 0 }} aria-labelledby="earn-title" data-fold="">
          <div className={h.wrap} style={col(40)}>
            <div className={`${h.rv} ${h.fit}`} style={{ ...col(22), maxWidth: '900px' }}>
              <h2 className={`${h.dsp} ${h.h2}`} id="earn-title" style={fit(t('partners.title', { share: f.percent(PARTNER.shareBps / 10_000) }))}>
                <Lines text={t('partners.title', { share: f.percent(PARTNER.shareBps / 10_000) })} />
              </h2>
            </div>
            <div className={h.g2} style={{ gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, .75fr)', gap: '16px' }}>
              <article className={`${h.card} ${h.rv}`} style={{ borderRadius: '28px', padding: 'clamp(24px, 3.4vw, 44px)', ...col(28), background: 'radial-gradient(90% 120% at 0% 0%, rgba(255,104,28,.2), transparent 60%), linear-gradient(165deg, #161228, #09080f)', borderColor: 'rgba(255,138,71,.3)' }}>
                <div style={{ display: 'flex', alignItems: 'end', gap: '22px', flexWrap: 'wrap' }}>
                  <span className={`${h.dsp} ${h.num}`} style={{ fontSize: 'clamp(88px, 11vw, 150px)', lineHeight: 0.8, color: '#ff8a47' }}>
                    {f.percent(PARTNER.shareBps / 10_000)}
                  </span>
                  <p className={h.lead} style={{ maxWidth: '360px', color: '#eef1ff' }}>
                    {t('partners.line', { months: termMonthsOf(process.env) })}
                  </p>
                </div>
                <ol className={h.part} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
                  {(['share', 'trade', 'paid'] as const).map((key, i) => (
                    <li key={key} style={{ padding: '18px', borderRadius: '16px', background: 'rgba(11,10,20,.6)', border: '1px solid rgba(238,241,255,.08)' }}>
                      <span className={h.mono} style={{ fontSize: '12px', color: '#ff8a47' }}>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <div style={{ fontWeight: 700, marginTop: '6px' }}>{t(`partners.steps.${key}.title`)}</div>
                    </li>
                  ))}
                </ol>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  {/* The programme's condition, beside its action: only new traders count. */}
                  <span className={h.small}>{t('partners.fine')}</span>
                  <a className={`${h.btn} ${h['btn-p']}`} href={to('/referrals')}>
                    {t('partners.go')}
                  </a>
                </div>
              </article>
              <article className={`${h.card} ${h.hov} ${h.rv2} ${h.part}`} style={{ borderRadius: '28px', padding: 'clamp(24px, 3vw, 36px)', ...col(18), background: 'radial-gradient(100% 100% at 100% 0%, rgba(153,69,255,.28), transparent 60%), linear-gradient(165deg, #161228, #09080f)' }}>
                <span className={h.mono} style={{ ...tag, color: '#d9bfff' }}>
                  {t('partners.creators.tag')}
                </span>
                <span className={`${h.dsp} ${h.num}`} style={{ fontSize: 'clamp(72px, 8vw, 110px)', lineHeight: 0.8, color: '#d9bfff' }}>
                  {f.percent(AGENT.creatorShareBps / 10_000)}
                </span>
                <p className={h.lead} style={{ color: '#eef1ff' }}>
                  {t('partners.creators.line')}
                </p>
                <a className={h.lnk} href={to(AGENTS_PATH)} style={{ marginTop: 'auto', color: '#d9bfff' }}>
                  {t('partners.creators.go')} <Out />
                </a>
              </article>
            </div>
            <FoldButton label={t('cta.more')} />
          </div>
        </section>

        <FromBlog />

        {/* ---------------------------------------------------------------- 09 start · questions -- */}
        <section id="start" className={h.sec} style={{ paddingTop: 0 }} aria-labelledby="start-title">
          <div className={h.wrap} style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(64px, 8vw, 120px)' }}>
            <div style={col(40)}>
              <div className={`${h.rv} ${h.fit}`} style={col(22)}>
                <h2 className={`${h.dsp} ${h.h2}`} id="start-title" style={fit(t('start.title'))}>
                  <Lines text={t('start.title')} />
                </h2>
              </div>
              {/* Money before the key, as Hyperliquid asks: a wallet, money in the account, trading on, the trade. */}
              {trading ? (
                <ol className={h.steps}>
                  {START.map((key, i) => {
                    const last = i === START.length - 1;
                    return (
                      <li key={key} className={`${h.card} ${h.hov} ${h.rv}`} style={{ padding: '28px', ...col(14), ...(last ? { borderColor: 'rgba(255,138,71,.4)' } : null) }}>
                        <span className={`${h.dsp} ${h.num}`} style={{ fontSize: '56px', color: last ? '#ff8a47' : 'rgba(238,241,255,.16)' }}>
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <h3 style={{ fontSize: '22px', fontWeight: 700 }}>{t(`start.${key}.title`)}</h3>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className={`${h.card} ${h.rv}`} data-paused="" style={{ padding: '28px', ...col(10) }}>
                  <p className={h.eyebrow}>{t('start.paused')}</p>
                  <p className={h.lead}>{t('start.pausedLine')}</p>
                </div>
              )}
            </div>
            <div id="faq" className={`${h.g2} ${h.faq}`} style={{ gridTemplateColumns: 'minmax(0, .7fr) minmax(0, 1.3fr)', alignItems: 'start' }}>
              <div className={`${h.rv} ${h.fit}`} style={col(18)}>
                <h2 className={h.dsp} style={{ fontSize: `min(clamp(34px, 4.4vw, 60px), ${fitCqi(longestEm(t('faq.title'), face, locale))})` }}>
                  {t('faq.title')}
                </h2>
                <a className={h.lnk} href={to('/docs')}>
                  {t('faq.docs')} <Out />
                </a>
              </div>
              <div className={h.rv2}>
                {FAQ.map((key) => (
                  <details key={key}>
                    <summary>
                      {t(`faq.${key}.q`)}
                      <span className={h.pl} aria-hidden="true">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                          <path d="M12 5v14M5 12h14" />
                        </svg>
                      </span>
                    </summary>
                    <p>{t(`faq.${key}.a`, { ...fee, min: keyMin, max: keyMax, balance: dollars(PRACTICE_BALANCE), share: guardShare })}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- final -- */}
        <section aria-labelledby="final-title" style={{ position: 'relative', overflow: 'hidden', minHeight: '640px', display: 'flex', alignItems: 'center', background: '#06050c' }}>
          <div className={h.stars} aria-hidden="true" style={{ position: 'absolute', inset: 0, opacity: 0.8 }} />
          <div
            className={h.glow}
            aria-hidden="true"
            style={{ position: 'absolute', left: '50%', top: 'calc(100% - 130px)', width: '2800px', height: '2800px', transform: 'translateX(-50%)', borderRadius: '50%', background: 'radial-gradient(closest-side, #0b0a14 97%, rgba(11,10,20,0) 100%)', boxShadow: '0 -1px 0 rgba(255,214,150,.95), 0 -14px 40px rgba(255,138,71,.65), 0 -70px 170px rgba(255,104,28,.42), 0 -180px 340px rgba(153,69,255,.3)' }}
          />
          <div className={`${h.wrap} ${h.rv} ${h.fit}`} style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '28px', paddingBlock: '96px 180px' }}>
            <StatusChip />
            <FinalHead id="final-title" fits={{ open: finalFit(t('final.open')), closed: finalFit(t('final.closed')) }} />
            {/* The market last seen in the H1's word: the word holds while the hero is out of the window (`Rotor`). */}
            <div className={h.ctas} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <HeroLink className={`${h.btn} ${h['btn-p']} ${h.ctaOpen}`} hrefs={heroHrefs}>
                {trading ? t('cta.start') : t('cta.open')} <Go />
              </HeroLink>
              <a className={`${h.btn} ${h['btn-g']} ${h.ctaDemo}`} href={practice}>
                {t('cta.demo')}
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
