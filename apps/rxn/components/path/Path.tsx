'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { stopCost } from '../../engine/stop-cost.ts';
import { TREND_FRAMES } from '../../engine/trend.ts';
import { useFormat, useHref, useT } from '@/i18n/client';
import type { Messages } from '@/i18n/messages';
import type { Key } from '@/i18n/t';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { SENTENCE, TRADING } from '@/lib/network';
import { botWay, botWords, fold, keepPlan, keptWords, later, marksOf, offerShown, pick, placeOf, planProblem, PATH_WHYS, skip, withFacts, close as closePath, type PathState, type PathStep, type PathWhy, type Side } from '@/lib/path/path';
import { goLive, practiceGuardOf, bookOf } from '@/lib/practice/engine';
import { typed, typing } from '@/lib/practice/form';
import { PRACTICE_START, practiceFees, practiceOpens } from '@/lib/practice/rules';
import { usePaperState, usePractice } from '@/lib/practice/store';
import { useSection } from '@/lib/section';
import { leaveSaid } from '@/lib/sentence/said';
import { useWindows } from '@/lib/window/store';
import { useGridForm } from '../grid/form';
import { Info } from '../Info';
import { enterPractice } from '../practice/PracticeFrame';
import { paperExitsOf, setTyped } from '../practice/PracticeExits';
import { usePriceNow } from '../practice/hooks';
import { useTicketView } from '../simple/view';
import { Glow } from './Glow';
import { usePathRoom } from './room';
import { useAccountHere, usePathNow, usePathStore, usePathTrend } from './usePath';
import s from './path.module.css';

/**
 * The newcomer's path in Demo: five short steps from two buttons to a plan a bot can keep. Each step is a
 * title, one action and one line of why, and lights the terminal's own part it is about (`Glow`); the row of five says
 * where the person is and brings any step back; «Skip» leaves one for later, the fold gives the room back, the cross
 * closes the path for good. On a desk: a compact card above the ticket (`PathCard`) — in Live, for a device that never
 * had a wallet, one quiet line into Demo, which «Not now» puts away for a day. On a phone: a sheet in the book's room,
 * under the chart and over Long and Short (`PathSheet`). Everything is paper: no wallet, no order on Hyperliquid.
 *
 * A step changed by the person here (Skip, the row, Keep, the fold) takes the keyboard's focus to its title, which a
 * screen reader reads; a step done by itself in the terminal (a trade, a stop) is said in the path's live line, and the
 * focus stays where the person works.
 */

/** A ring's tag is one of the path's own words, named whole: a word the dictionary lacks does not compile. */
type GlowKey = Extract<Key<Messages['path']>, `${PathStep}.glow${string}`>;

/**
 * What each step lights, group by group: the first group with something in sight — and its tag, which says what the ring
 * is for only where it is so: the step's own word (`glow`), another of its words, or none. Long and Short on a phone hold
 * nothing to read yet — the ticket they open does — so their ring of the first step has no «Read before you tap»; the
 * phone's position line is where its stop is set (its positions' TP / SL), so the stop's step lights it there.
 */
type Lit = Readonly<{ at: readonly string[]; tag: GlowKey | null }>;
const GLOW: Readonly<Record<PathStep, readonly Lit[]>> = {
  trade: [
    { at: ['[data-testid="simple-lose"]', '[data-testid="simple-pay"]'], tag: 'trade.glow' },
    { at: ['[data-testid="practice-line"]', '[data-testid="practice-all-in"]'], tag: 'trade.glow' },
    { at: ['[data-path="sides"] button:first-child', '[data-path="sides"] button:last-child'], tag: null },
  ],
  stop: [
    { at: ['[data-testid="practice-position-exits"]'], tag: 'stop.glow' },
    { at: ['[data-path="tpsl"]'], tag: 'stop.glow' },
    { at: ['[data-testid="simple-terms"]'], tag: 'stop.glow' },
    { at: ['[data-position-strip]'], tag: 'stop.glowPosition' },
  ],
  exit: [
    { at: ['[data-path="close-half"]', '[data-path="close"]'], tag: 'exit.glow' },
    { at: ['[data-position-strip]'], tag: 'exit.glow' },
  ],
  plan: [],
  bot: [
    { at: ['[data-testid="practice-grid-tab"]'], tag: 'bot.glow' },
    { at: ['[data-bot="grid"]'], tag: 'bot.glow' },
  ],
};
/** The selectors alone, step by step, made once: the ring measures again only when its groups change. */
const atOf = (lit: readonly Lit[]): readonly (readonly string[])[] => lit.map((g) => g.at);
const GLOW_AT: Readonly<Record<PathStep, readonly (readonly string[])[]>> = { trade: atOf(GLOW.trade), stop: atOf(GLOW.stop), exit: atOf(GLOW.exit), plan: atOf(GLOW.plan), bot: atOf(GLOW.bot) };
const NONE: readonly (readonly string[])[] = [];

/** Where the keyboard goes once the path is closed: the terminal's own first action, the ticket's amount or Long. */
const AFTER_CLOSE = ['[data-testid="simple-amount"]', '[data-ticket-amount]', '[data-path="sides"] button'];

const ARROW = { up: '↑', down: '↓', flat: '→' } as const;

type Place = 'desk' | 'phone';
type Opens = Readonly<{ ticket?: () => void; positions?: () => void }>;
type Heading = RefObject<HTMLHeadingElement | null>;

/** Smooth only for a person who did not ask the system for less motion. */
const smooth = (): ScrollBehavior => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/** The element, pressed or brought into sight — the desk's own ticket and positions are already on the screen. */
function reach(selector: string, press = false): boolean {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return false;
  el.scrollIntoView({ block: 'nearest', behavior: smooth() });
  if (press) el.click();
  else el.focus({ preventScroll: true });
  return true;
}

/** The element once the page draws it — a section that comes with its own code — reached; nothing after a few seconds. */
function reachWhenThere(selector: string): void {
  if (reach(selector)) return;
  const watch = new MutationObserver(() => {
    if (reach(selector)) stop();
  });
  const timer = window.setTimeout(() => stop(), 4_000);
  function stop() {
    watch.disconnect();
    window.clearTimeout(timer);
  }
  watch.observe(document.body, { childList: true, subtree: true });
}

/** The row of five: each step's number, its word, and where it stands; a tap shows that step. */
function Row({ state, now, onPick }: { state: PathState; now: PathStep | null; onPick: (step: PathStep) => void }) {
  const t = useT('path');
  return (
    <ol className={s.row}>
      {marksOf(state, now).map(([id, mark], i) => (
        <li key={id}>
          <button type="button" className={s.mark} data-mark={mark} aria-current={mark === 'now' ? 'step' : undefined} onClick={() => onPick(id)}>
            <span className={s.dot} aria-hidden="true">
              {mark === 'done' ? (
                <svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3.5 8.5l3 3 6-7" />
                </svg>
              ) : (
                i + 1
              )}
            </span>
            <span className={s.word}>{t(`steps.${id}`)}</span>
            {mark === 'done' && <span className="sr-only"> · {t('done')}</span>}
            {mark === 'skipped' && <span className="sr-only"> · {t('skipped')}</span>}
          </button>
        </li>
      ))}
    </ol>
  );
}

function Cross({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <button type="button" className={s.icon} aria-label={label} title={label} onClick={onPress}>
      <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <path d="M4 4l8 8M12 4l-8 8" />
      </svg>
    </button>
  );
}

function Fold({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <button type="button" className={s.icon} aria-label={label} title={label} onClick={onPress}>
      <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <path d="M4 8h8" />
      </svg>
    </button>
  );
}

/**
 * A row of choices that are one choice: a radio group, as a keyboard expects it — one stop of Tab, the arrows (and Home,
 * End) move the choice and the focus together.
 */
function Choice<T extends string>({ label, value, options, onPick, side = false }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (value: T) => void; side?: boolean }) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const key = (event: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = options.length;
    const to = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (i + 1) % n : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (i - 1 + n) % n : event.key === 'Home' ? 0 : event.key === 'End' ? n - 1 : null;
    if (to === null) return;
    event.preventDefault();
    onPick(options[to]![0]);
    buttons.current[to]?.focus();
  };
  return (
    <span className={s.chips} role="radiogroup" aria-label={label}>
      {options.map(([id, words], i) => (
        <button
          key={id}
          ref={(el) => {
            buttons.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={value === id}
          tabIndex={value === id ? 0 : -1}
          className={s.chip}
          data-side={side ? id : undefined}
          onClick={() => onPick(id)}
          onKeyDown={(event) => key(event, i)}
        >
          {words}
        </button>
      ))}
    </span>
  );
}

/** The trend's three lights of a market: what the price did over an hour, four hours and a day — not a forecast. */
function Lights({ coin }: { coin: string }) {
  const t = useT('path');
  const read = usePathTrend(coin);
  return (
    <div className={s.lights} data-testid="path-lights">
      <span className={s.lightsWord}>{t('plan.lights')}</span>
      {TREND_FRAMES.map((frame) => {
        const r = read?.[frame] ?? null;
        const way = r?.way ?? 'unread';
        return (
          <span key={frame} className={s.light} data-way={way} aria-label={`${t('plan.frame', { frame })} ${t('plan.way', { way })}`}>
            <span aria-hidden="true">{r ? ARROW[r.way] : '·'}</span>
            {t('plan.frame', { frame })}
          </span>
        );
      })}
      <Info label={t('plan.lights')} align="end">
        {t('plan.lightsAbout')}
      </Info>
    </div>
  );
}

/**
 * The plan's three lines in two short parts, so neither is a whole form on a phone: first why I enter (the side, when
 * no position says it, and the reason, beside the trend's lights); then where I'm wrong and where I take, with what the
 * stop costs if it is hit — the engine's figure — and Keep, which sets them on the open position here. A price the
 * person did not type — the Guard's, offered where the position has no stop — says so under the fields, and follows the
 * Guard until the person types their own: a new price when the Guard moves, an empty field when it is turned off — so the
 * line under it is never said of a price that is no longer the Guard's. A stop beyond the Guard is not taken.
 */
function PlanForm({ coin, state, onKept, after }: { coin: string; state: PathState; onKept: (next: PathState) => boolean; after: ReactNode }) {
  const t = useT('path');
  const f = useFormat();
  const id = useId();
  const paper = usePaperState(coin);
  const now = usePriceNow(coin);
  const sz = useMarket((st) => st.known[coin]?.szDecimals ?? 4);
  const position = paper?.position ?? null;
  const held: Side | null = position ? (position.size.startsWith('-') ? 'short' : 'long') : null;
  const exits = paper ? paperExitsOf(paper) : { tp: '', sl: '' };
  const kept = state.plan && state.plan.coin === coin ? state.plan : null;
  const guard = usePractice(() => (paper ? practiceGuardOf(coin, paper, bookOf(coin)?.instrument.lot) : null));
  const [part, setPart] = useState<'why' | 'prices'>('why');
  const [side, setSide] = useState<Side>(held ?? kept?.side ?? 'long');
  const [why, setWhy] = useState<PathWhy>(kept?.why ?? 'trend');
  /* The Guard's price as the field writes it: one string for the field, the line under it and the stop's check. */
  const guardText = guard !== null ? formatPrice(guard, sz).replace(/,/g, '') : null;
  /* With no stop on the position and no plan kept, the field opens with the Guard's price — the engine's, not the person's —
     and stays the Guard's until the person types: it follows the Guard when it moves, and empties when it is turned off. */
  const [offered, setOffered] = useState(() => !exits.sl && !kept && guardText !== null);
  const [wrong, setWrong] = useState(exits.sl || (kept ? String(kept.wrong) : (guardText ?? '')));
  useEffect(() => {
    if (offered) setWrong(guardText ?? '');
  }, [offered, guardText]);
  const [take, setTake] = useState(exits.tp || (kept?.take ? String(kept.take) : ''));
  const [note, setNote] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const turned = useRef(false);
  useEffect(() => {
    if (held) setSide(held);
  }, [held]);
  /* The part turned by the person: the keyboard goes with it — to the first price, or back to the summary's button. */
  useEffect(() => {
    if (!turned.current) return;
    turned.current = false;
    (part === 'prices' ? first.current : next.current)?.focus();
  }, [part]);
  const turn = (to: 'why' | 'prices') => {
    turned.current = true;
    setPart(to);
  };
  const onHeld = position !== null && held === side;
  const entry = onHeld ? Number(position.entry) : now;
  const stop = typed(wrong);
  const target = typed(take);
  /* The Guard of the position the plan is set on: a stop beyond it is not taken, the price meets the Guard first. */
  const problem = planProblem(side, entry, stop, target, onHeld && guardText !== null ? Number(guardText) : null);
  const fromGuard = offered && guardText !== null && wrong === guardText;
  const cost = problem === null || problem === 'take' ? stopCost(entry, stop, practiceFees().taker, onHeld ? Number(position.size) : null) : null;
  const keep = () => {
    if (problem !== null || stop === null) return;
    setNote(null);
    /* Kept, the price is the person's plan: the field no longer follows the Guard. */
    setOffered(false);
    if (onHeld && !setTyped(coin, sz, take, wrong, (tp, sl) => (setTake(tp), setWrong(sl)))) {
      /* A price off the market's step was moved in its field: nothing kept until the person reads it and presses again. */
      setNote(t('plan.moved'));
      return;
    }
    const kept = keepPlan(usePathStore.getState().state, { coin, side, why, wrong: stop, take: target, at: Date.now() });
    /* Set on the position, the plan's stop is the stop step done too: marked now, so what Keep says stands on the step
       the path turns to, and is not taken away a moment later when the page sees the stop by itself. */
    const stored = onKept(onHeld ? withFacts(kept, { traded: true, stop: true, closed: false, bot: false }) : kept);
    usePathStore.getState().say(t(`plan.${keptWords(stored, onHeld, target !== null)}`));
  };
  if (part === 'why')
    return (
      <div className={s.plan} data-part="why">
        <Lights coin={coin} />
        {!held && (
          <div className={s.line}>
            <span className={s.lineName}>{t('plan.side')}</span>
            <Choice label={t('plan.side')} value={side} options={[['long', t('plan.long')], ['short', t('plan.short')]]} onPick={setSide} side />
          </div>
        )}
        <div className={s.line}>
          <span className={s.lineName}>{t('plan.whyLabel')}</span>
          <Choice label={t('plan.whyLabel')} value={why} options={PATH_WHYS.map((w) => [w, t(`plan.whys.${w}`)] as const)} onPick={setWhy} />
        </div>
        <div className={s.acts}>
          <button ref={next} type="button" className={s.go} onClick={() => turn('prices')} data-testid="path-next">
            {t('plan.next')}
          </button>
          {after}
        </div>
      </div>
    );
  return (
    <div className={s.plan} data-part="prices">
      <button type="button" className={s.summary} onClick={() => turn('why')} data-testid="path-back">
        <span data-side={side}>{t(`plan.${side}`)}</span>
        <i aria-hidden="true">·</i>
        <span>{t(`plan.whys.${why}`)}</span>
        <span className={s.change}>{t('plan.change')}</span>
      </button>
      <div className={s.prices}>
        <label className={s.price} htmlFor={`${id}-wrong`}>
          <span className={s.lineName}>{t('plan.wrong')}</span>
          <input ref={first} id={`${id}-wrong`} className={s.input} inputMode="decimal" autoComplete="off" placeholder={now ? formatPrice(now, sz) : ''} value={wrong} onChange={(e) => (setOffered(false), setWrong(typing(e.target.value)))} aria-describedby={fromGuard ? `${id}-guard` : undefined} data-testid="path-wrong" />
        </label>
        <label className={s.price} htmlFor={`${id}-take`}>
          <span className={s.lineName}>{t('plan.take')}</span>
          <input id={`${id}-take`} className={s.input} inputMode="decimal" autoComplete="off" placeholder={now ? formatPrice(now, sz) : ''} value={take} onChange={(e) => setTake(typing(e.target.value))} data-testid="path-take" />
        </label>
      </div>
      {/* The price in the field is the Guard's as it is now: said beside it until the person types their own. */}
      {fromGuard && (
        <p id={`${id}-guard`} className={s.hint} data-testid="path-wrong-guard">
          {t('plan.wrongGuard')}
        </p>
      )}
      {cost && (
        <p className={s.figure} data-testid="path-loss">
          {cost.usd !== null ? t('plan.loss', { usd: f.usd(cost.usd, { maximumFractionDigits: 2 }) }) : t('plan.lossShare', { pct: f.percent(cost.share, { maximumFractionDigits: 1 }) })}
        </p>
      )}
      {problem !== null && (stop !== null || problem === 'price' || target !== null) && <p className={s.note}>{t(`plan.problems.${problem}`)}</p>}
      {note && (
        <p className={s.note} role="status">
          {note}
        </p>
      )}
      <div className={s.acts}>
        <button type="button" className={s.go} disabled={problem !== null} onClick={keep} data-testid="path-keep">
          {t('plan.keep')}
        </button>
        {after}
      </div>
    </div>
  );
}

/**
 * The fifth step's buttons: the plan to a bot in Demo — from one sentence, handed to rxn.gg/autopilot in this tab's own
 * storage (`lib/sentence/said.ts`), never in the address; or the grid in the desk's ticket; or, on a phone and wherever
 * the ticket does not open the market, the Bots section, whose Demo starts a grid on any market.
 */
function BotStep({ coin, state, place }: { coin: string; state: PathState; place: Place }) {
  const t = useT('path');
  const href = useHref();
  const plan = state.plan;
  /* The plan's prices on its own market's step, wherever the terminal stands now. */
  const sz = useMarket((st) => st.known[plan?.coin ?? coin]?.szDecimals ?? 4);
  const symbol = (plan?.coin ?? coin).replace(/^.*:/, '');
  const side = t(`plan.${plan?.side ?? 'long'}`);
  /* Plain digits in the sentence: a thousands' comma is read as two numbers. */
  const px = (v: number) => String(Number(formatPrice(v, sz).replace(/,/g, '')));
  const words = botWords(plan, SENTENCE);
  const say = plan && words.say ? t(words.say, { side, coin: symbol, wrong: px(plan.wrong), take: plan.take !== null ? px(plan.take) : '' }) : null;
  const way = botWay(place, practiceOpens(coin));
  const hand = () => {
    if (!say) return;
    try {
      leaveSaid(sessionStorage, say, Date.now());
    } catch {
      /* A browser that keeps nothing: the sentence's field opens empty. */
    }
  };
  const grid = () => {
    useTicketView.getState().set('pro');
    useGridForm.getState().show('practice', true);
    reachWhenThere('[data-testid="practice-grid-tab"]');
  };
  const bots = () => {
    useSection.getState().go('bots');
    reachWhenThere('[data-bot="grid"] button');
  };
  return (
    <>
      {SENTENCE && (
        <a className={s.go} href={href('/autopilot')} onClick={hand} data-testid="path-sentence">
          {t('bot.sentence')}
        </a>
      )}
      <button type="button" className={SENTENCE ? s.quiet : s.go} onClick={way === 'grid' ? grid : bots} data-testid={way === 'grid' ? 'path-grid' : 'path-bots'}>
        {way === 'grid' ? t('bot.grid') : t('bot.bots')}
      </button>
    </>
  );
}

/** Every step done: the wallet, when the person is ready — Demo stays — and «Finish», which closes the path for good. */
function End({ coin, heading }: { coin: string; heading: Heading }) {
  const t = useT('path');
  const href = useHref();
  const finish = () => usePathStore.getState().put(closePath(usePathStore.getState().state, true));
  return (
    <>
      <div className={s.text}>
        <h2 ref={heading} tabIndex={-1} className={s.title}>
          {t('end.title')}
        </h2>
        <p className={s.why}>{t('end.line')}</p>
      </div>
      <div className={s.acts}>
        {TRADING ? (
          <button
            type="button"
            className={s.go}
            onClick={() => {
              finish();
              goLive(coin);
            }}
            data-testid="path-wallet"
          >
            {t('end.wallet')}
          </button>
        ) : (
          <a className={s.go} href={`${href('/docs/start')}#wallet`} data-testid="path-wallet">
            {t('end.learn')}
          </a>
        )}
        <button type="button" className={s.quiet} onClick={finish} data-testid="path-finish">
          {t('end.finish')}
        </button>
      </div>
    </>
  );
}

/** One step: its title, one action and one line of why; what the step needs below; its one button and «Skip». */
function Step({ step, state, place, opens, heading, move }: { step: PathStep; state: PathState; place: Place; opens: Opens; heading: Heading; move: (next: PathState) => boolean }) {
  const t = useT('path');
  const coin = useMarket((st) => st.coin);
  const sz = useMarket((st) => st.known[coin]?.szDecimals ?? 4);
  const paper = usePaperState(coin);
  const position = paper?.position ?? null;
  const sl = paper ? paperExitsOf(paper).sl : '';
  const where = placeOf(step)!;
  const go = (): ReactNode => {
    const button = (words: string, press: () => void, test: string) => (
      <button type="button" className={s.go} onClick={press} data-testid={test}>
        {words}
      </button>
    );
    if (step === 'trade') return button(t('trade.go'), () => (opens.ticket ? opens.ticket() : reach('[data-testid="simple-amount"], [data-ticket-amount]')), 'path-go-trade');
    if (step === 'stop') return position ? button(t(sl ? 'stop.change' : 'stop.go'), () => (opens.ticket ? opens.ticket() : reach('[data-testid="practice-position-exits"] button', true)), 'path-go-stop') : null;
    if (step === 'exit') return position ? button(t('exit.go'), () => (opens.positions ? opens.positions() : reach('[data-path="close-half"]')), 'path-go-exit') : null;
    return null;
  };
  const skipButton = (
    <button type="button" className={s.quiet} onClick={() => move(skip(usePathStore.getState().state, step))} data-testid="path-skip">
      {t('skip')}
    </button>
  );
  return (
    <>
      <div className={s.text}>
        <h2 ref={heading} tabIndex={-1} className={s.title}>
          <span className={s.of}>{t('of', { n: where.n, total: where.total })}</span>
          {t(`${step}.title`)}
        </h2>
        <p className={s.do}>{step === 'bot' ? t(botWords(state.plan, SENTENCE).do) : t(`${step}.do`)}</p>
        <p className={s.why}>{t(`${step}.why`)}</p>
        {step === 'stop' && <p className={s.figure}>{position ? (sl ? t('stop.at', { price: formatPrice(Number(sl), sz) }) : null) : t('stop.none')}</p>}
        {step === 'exit' && !position && <p className={s.note}>{t('stop.none')}</p>}
      </div>
      {step === 'plan' ? (
        <PlanForm key={coin} coin={coin} state={state} onKept={move} after={skipButton} />
      ) : (
        <div className={s.acts}>
          {step === 'bot' ? <BotStep coin={coin} state={state} place={place} /> : go()}
          {skipButton}
        </div>
      )}
    </>
  );
}

/**
 * The path itself, the same on a desk and a phone: its head, the step, its light — and a live line that says a step the
 * terminal took by itself. A step turned by the person here takes the focus to its title (or to the folded line).
 */
function Body({ place, opens }: { place: Place; opens: Opens }) {
  const t = useT('path');
  const { state, step, put, close } = usePathNow();
  const said = usePathStore((st) => st.said);
  const coin = useMarket((st) => st.coin);
  const where = placeOf(step);
  const heading = useRef<HTMLHeadingElement>(null);
  const unfold = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLElement>(null);
  /* When the person last changed the path here: a view that turns within a moment of it is theirs. */
  const moved = useRef(0);
  const [told, setTold] = useState('');
  /** A change the person makes here: the next view takes the focus. True — the browser kept it. */
  const move = (next: PathState): boolean => {
    moved.current = Date.now();
    return put(next);
  };
  const view = state.folded ? 'folded' : (step ?? 'end');
  const was = useRef(view);
  useEffect(() => {
    const before = was.current;
    was.current = view;
    if (before === view) return;
    if (place === 'phone' && box.current) box.current.scrollTop = 0;
    if (Date.now() - moved.current < 1_000) {
      moved.current = 0;
      setTold('');
      (view === 'folded' ? unfold.current : heading.current)?.focus();
      return;
    }
    /* Taken in the terminal: said, and the focus stays where the person works. */
    if (view !== 'folded') setTold(step ? t('now', { n: where!.n, total: where!.total, title: t(`${step}.title`) }) : t('end.title'));
  }, [view]);
  /* What Keep said stands only on the step it was said for. */
  useEffect(() => {
    if (said && said.step !== step) usePathStore.getState().say(null);
  }, [step]);
  const live = (
    <p className="sr-only" role="status" aria-live="polite">
      {told}
    </p>
  );
  if (state.folded)
    return (
      <>
        <section className={s.folded} data-place={place} aria-label={t('label')} data-testid="path-folded">
          <button ref={unfold} type="button" className={s.unfold} onClick={() => move(fold(state, false))}>
            <b>{t('folded')}</b>
            {where && (
              <>
                <i aria-hidden="true">·</i> {t('of', { n: where.n, total: where.total })} <i aria-hidden="true">·</i> {t(`steps.${step!}`)}
              </>
            )}
            <span aria-hidden="true">›</span>
          </button>
          <Cross label={t('close')} onPress={() => (close(), focusAfterClose())} />
        </section>
        {live}
      </>
    );
  return (
    <>
      <section ref={box} className={s.path} data-place={place} data-step={step ?? 'end'} aria-label={t('label')} data-testid="path">
        <div className={s.head}>
          <Row state={state} now={step} onPick={(id) => move(pick(state, id))} />
          <span className={s.tools}>
            <Fold label={t('fold')} onPress={() => move(fold(state, true))} />
            <Cross label={t('close')} onPress={() => (close(), focusAfterClose())} />
          </span>
        </div>
        {said && said.step === step && (
          <p className={s.good} role="status" data-testid="path-said">
            {said.words}
          </p>
        )}
        {step ? <Step key={step} step={step} state={state} place={place} opens={opens} heading={heading} move={move} /> : <End coin={coin} heading={heading} />}
        <Glow groups={step ? GLOW_AT[step] : NONE} tags={step ? GLOW[step].map((g) => (g.tag ? t(g.tag) : '')) : []} />
      </section>
      {live}
    </>
  );
}

/** The path closed: the keyboard goes to the terminal's own first action, never to the page's top. */
function focusAfterClose() {
  window.requestAnimationFrame(() => {
    for (const selector of AFTER_CLOSE) {
      const el = document.querySelector<HTMLElement>(selector);
      if (el && !el.closest('[inert]')) return el.focus({ preventScroll: true });
    }
  });
}

/** In Live on a desk, for a device that never had a wallet: one quiet line into Demo; «Not now» puts it away for a day. */
function Offer() {
  const t = useT('path');
  const ready = usePractice((st) => st.ready);
  const put = usePathStore((st) => st.put);
  if (!ready) return null;
  return (
    <section className={s.offer} aria-label={t('label')} data-testid="path-offer">
      <div className={s.text}>
        <h2 className={s.title}>{t('offer.title')}</h2>
        <p className={s.why}>{t('offer.line', { amount: `$${PRACTICE_START.toLocaleString('en-US')}` })}</p>
      </div>
      <div className={s.acts}>
        <button type="button" className={s.go} onClick={enterPractice} data-testid="path-offer-go">
          {t('offer.go')}
        </button>
        <button type="button" className={s.quiet} onClick={() => (put(later(usePathStore.getState().state, Date.now())), focusAfterClose())} data-testid="path-offer-later">
          {t('offer.close')}
        </button>
      </div>
    </section>
  );
}

/** The desk's card above the ticket: the path in Demo, the way into it in Live. */
export function PathCard() {
  const desk = useWindows((st) => st.desk);
  const practice = usePractice((st) => st.on);
  const replay = usePractice((st) => st.replay !== null);
  const state = usePathStore((st) => st.state);
  const account = useAccountHere();
  const { shown } = usePathNow();
  if (!desk || state.closed || account || replay) return null;
  /* A build that does not trade has Demo's way in under its ticket already (`PracticeEnter`). */
  if (!practice) return TRADING && offerShown(state, Date.now()) ? <Offer /> : null;
  return shown ? <Body place="desk" opens={{}} /> : null;
}

/**
 * The phone's sheet in the book's room: the path in Demo, the ticket and the positions a tap away. It says the room
 * whether it stands, open or folded (`room.ts`): open, the book under it is out of reach; folded, it is a line at the
 * room's foot and the book is the person's again.
 */
export function PathSheet({ onTicket, onPositions }: { onTicket: () => void; onPositions: () => void }) {
  const { shown, state } = usePathNow();
  const room = shown ? (state.folded ? 'folded' : 'open') : null;
  useEffect(() => {
    usePathRoom.setState({ room });
    return () => usePathRoom.setState({ room: null });
  }, [room]);
  return shown ? <Body place="phone" opens={{ ticket: onTicket, positions: onPositions }} /> : null;
}
