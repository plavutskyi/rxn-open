'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { DOM_MOUSES, domDepthPaces, type DomMouse } from '@/engine/dom';
import { useFormat, useT } from '@/i18n/client';
import { LAYOUT_RESET_EVENT } from '@/lib/bar/settings';
import { deskRow, domPresetOf, ladderId } from '@/lib/blocks';
import { paceBook, pulseBook } from '@/lib/chart/feed';
import { marketName } from '@/lib/market/hyperliquid';
import { useMarket } from '@/lib/market/store';
import { MULTI, PRIORITY, SPEED } from '@/lib/network';
import { usePractice } from '@/lib/practice/store';
import { useTicket } from '@/lib/ticket';
import { areaOf } from '@/lib/window/geometry';
import { placed } from '@/lib/window/layout';
import { closeWindow, openWindow, useWindows } from '@/lib/window/store';
import { MarketSearch } from '../desk/MarketSearch';
import { Info } from '../Info';
import { ScalpDomDoor } from '../trading/door';
import { useDeskFeed, type DeskFeed } from './desk';
import { useDeskNow } from './desk-now';
import { Dom } from './Dom';
import { ladderOf } from './dom-bus';
import { useDomHand, useDomPrefs, useDomVolumes } from './dom-hand';
import { DOM_SENDS, domKeyOf, heldKindOf, useDomHeld, useDomKeys, type DomKeyAction } from './dom-keys';
import { DomKeysList } from './DomKeys';
import { DomVolumes } from './DomVolumes';
import { Latency } from './Latency';
import { Priority } from './Priority';
import { usePaperHand } from './paper-hand-door';
import { armedNow, guardKey, TileFigures, useShown } from './MultiDesk';
import { MAX_PINNED, marketStateOf, pressOf, SETTLE_MS, tilesOf, usePinned, type MarketState, type Tile } from './pinned';
import type { BookAge } from './ScalpDesk';
import { silentSource } from './silent';
import ch from '../chart/chart.module.css';
import sc from './scalp.module.css';
import s from './desk.module.css';

/** What a press on a market's own controls leaves alone: its step, its units, its fields, its own buttons. */
const CONTROL = 'button, select, input, textarea, label, summary, a, [data-row]';
/** A field the keys never act in. */
const FIELD = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";
/** A ladder narrower than this drops its column of trades at each price and keeps the tape's strip narrow. */
const COMPACT_PX = 420;
/** The device moved its Scalp blocks to the desk of ladders once: a layout kept for the old desk is not the new one's. */
const LAID_STORE = 'rxn.desk.dom.laid.v1';
const OLD_SCALP_LAYOUT = 'rxn.desk.v1.scalp';

const elementOf = (target: EventTarget | null): Element | null => (target && typeof (target as Element).closest === 'function' ? (target as Element) : null);

/**
 * The scalper's desk of ladders (`RXN_DOM`): the work is done in the book, as in CScalp, Tiger, Vataga and MetaScalp — and
 * every ladder is a window of its own, as in Tiger's workspace: dragged by its head, stuck to its neighbours, stretched,
 * taken to the whole screen, out onto another monitor, closed. The ladder of the chart's market is the book block
 * (`DomDesk`); every market the person pinned is a window of the same kind (`DomLadder`, `ladderId` in `lib/blocks.ts`):
 * its head, its five working volumes, the ladder with the tape's circles beside it and the position at its foot. They
 * first stand in a row, each the whole height, the chart a column at the right; the bar in the desk's market row
 * (`DomBar`) adds a ladder of any market, stands them in a row again, and holds what the desk is set to: the school of the
 * mouse, whether a click trades on this device at all, the address's requests left, the keys, the chart and the ticket.
 *
 * What the ladders share stands once for the desk, outside any window (`DomHost`): the hand that trades (the live one
 * from behind the door, or Practice's paper one), the desk's keys — they act on the ladder under the pointer
 * (`dom-keys.ts`, `dom-bus.ts`), V and C wherever the pointer is, any other key of the desk's keeps the guard of the
 * pinned markets (`guardKey`) — the socket's pulse, and the first visit's question of how the mouse trades. Every
 * ladder's depth is read over the info API at its pace (`paceBook`) — the one under the pointer once a second, the rest
 * sharing the minute — for the socket brings a whole book only every twelve seconds or so.
 *
 * On the first visit the desk asks how the mouse trades (button = side or column = side) and leaves clicks that trade
 * off until the person turns them on.
 */

/** The markets whose ladders stand on the desk, in their order: the chart's first, then the pinned ones. */
function useDeskCoins(): readonly string[] {
  const coin = useMarket((st) => st.coin);
  const pinned = usePinned((st) => st.list);
  const key = MULTI ? [coin, ...pinned].join(',') : coin;
  return useMemo(() => key.split(','), [key]);
}

/**
 * A ladder's pace of depth reads, by its place among the desk's ladders (`at`): the one under the pointer once a second,
 * the rest sharing the minute (`domDepthPaces`); the pointer off the desk, the chart's market keeps the quick pace.
 */
function usePace(at: number): number | null {
  const coins = useDeskCoins();
  const over = useDeskNow((st) => st.over);
  const focus = over === null ? 0 : Math.max(0, coins.indexOf(over));
  return domDepthPaces(coins.length, focus)[at] ?? null;
}

/** The handlers of the desk's keys, for a ladder that went out into a window of its own document (Picture-in-Picture). */
let deskKeys: Readonly<{ press: (event: KeyboardEvent) => void; lift: (event: KeyboardEvent) => void; away: () => void }> | null = null;

/** The desk's keys heard in a ladder's own window too, while the ladder stands there; returns the leaving. */
function useKeysIn(el: HTMLElement | null): void {
  const own = el?.ownerDocument.defaultView ?? null;
  useEffect(() => {
    if (!own || own === window || !deskKeys) return;
    const keys = deskKeys;
    own.addEventListener('keydown', keys.press, true);
    own.addEventListener('keyup', keys.lift, true);
    own.addEventListener('blur', keys.away);
    return () => {
      own.removeEventListener('keydown', keys.press, true);
      own.removeEventListener('keyup', keys.lift, true);
      own.removeEventListener('blur', keys.away);
    };
  }, [own]);
}

/**
 * What the desk's ladders share, once for the desk and outside every window: the hand that trades, the keys, the socket's
 * pulse, the markets the hand reports on, the chart's market settling after a change, and the first visit's question.
 */
export function DomHost() {
  const t = useT('dom');
  const ts = useT('scalp');
  const coin = useMarket((st) => st.coin);
  const pinned = usePinned((st) => st.list);
  const prefs = useDomPrefs();
  const practice = usePractice((st) => st.on);
  // Practice trades on paper; a build that trades lends its live hand from behind the door.
  usePaperHand(practice);
  useEffect(() => {
    usePinned.getState().load();
    useDomPrefs.getState().load();
    useDomVolumes.getState().load();
    useDomKeys.getState().load();
  }, []);
  // The hand says what it holds of each market on the desk — the Guard's switch at least.
  const coins = useDeskCoins();
  const deskCoins = [...new Set(coins)].join();
  useEffect(() => {
    useDomHand.getState().setDesk(deskCoins.split(','));
    return () => useDomHand.getState().setDesk([]);
  }, [deskCoins]);
  // The socket's pulse while the desk stands: a quiet market's best prices are as current as the socket's last word.
  useEffect(() => pulseBook(), []);
  // A layout kept for the old Scalp desk stands as the new one first does, once on this device.
  useEffect(() => {
    try {
      if (localStorage.getItem(LAID_STORE)) return;
      localStorage.setItem(LAID_STORE, '1');
      if (localStorage.getItem(OLD_SCALP_LAYOUT)) window.dispatchEvent(new Event(LAYOUT_RESET_EVENT));
    } catch {
      /* A device that keeps nothing has no old layout. */
    }
  }, []);

  // The chart's market changed: keys that open wait a second, and the desk says it.
  const switchedAt = useRef(-Infinity);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      useDeskNow.getState().setSettled(coin);
      return;
    }
    switchedAt.current = Date.now();
    useDeskNow.getState().setSettled(null);
    if (usePinned.getState().list.length > 0) useDeskNow.getState().say(ts('onChartNow', { market: marketName(coin) }));
    const timer = setTimeout(() => useDeskNow.getState().setSettled(coin), SETTLE_MS);
    return () => clearTimeout(timer);
    // Only the market: the words do not make a change of market.
  }, [coin]);

  /** What a desk key does on the ladder of `at`. */
  const act = (action: DomKeyAction, at: string, stamp: number) => {
    const ladder = ladderOf(at);
    if (action.startsWith('volume')) return useDomVolumes.getState().pick(Number(action.slice(6)) - 1);
    if (action === 'holdStop') return useDomHeld.getState().down('stop');
    if (action === 'holdExit') return useDomHeld.getState().down('exit');
    if (!ladder) return;
    if (DOM_SENDS.includes(action) && !useDomPrefs.getState().click) return useDeskNow.getState().say(t('clickOff'));
    switch (action) {
      case 'buyMarket':
        return ladder.order('buy', 'market', stamp);
      case 'sellMarket':
        return ladder.order('sell', 'market', stamp);
      case 'buyBest':
        return ladder.order('buy', 'best', stamp);
      case 'sellBest':
        return ladder.order('sell', 'best', stamp);
      case 'close':
        return ladder.close();
      case 'reverse':
        return ladder.flip();
      case 'cancelAll':
        return ladder.cancelAll();
      case 'centre':
        return ladder.centre();
      case 'stepUp':
        return ladder.step(1);
      case 'stepDown':
        return ladder.step(-1);
    }
  };

  // The desk's keys first, ahead of every other key of the desk's; then the guard of the pinned markets.
  const live = useRef({ coin, many: pinned.length > 0, t: ts, act });
  live.current = { coin, many: pinned.length > 0, t: ts, act };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const now = live.current;
      const target = elementOf(event.target);
      const inField = Boolean(target?.closest(FIELD)) || Boolean(target?.closest('dialog, [role="dialog"]'));
      const at = !inField ? (useDeskNow.getState().over ?? target?.closest<HTMLElement>('[data-tile]')?.dataset.tile ?? null) : null;
      const action = inField ? null : domKeyOf(useDomKeys.getState().keys, { code: event.code, ctrl: event.ctrlKey, alt: event.altKey, meta: event.metaKey, shift: event.shiftKey });
      /* A key held with a click counts wherever the pointer is as it goes down — over the chart, the bar, anywhere: the
         click it is held for comes after. It is the desk's there too: nothing else hears it (the terminal's C would stop
         its chase). */
      const held = heldKindOf(action);
      if (held && !at) {
        event.preventDefault();
        event.stopImmediatePropagation();
        useDomHeld.getState().down(held);
        return;
      }
      if (at) {
        if (action) {
          event.preventDefault();
          event.stopImmediatePropagation();
          /* A held key repeats: one press is one action — and a held key's repeat keeps it held. */
          if (!event.repeat || held) now.act(action, at, event.timeStamp);
          return;
        }
      }
      guardKey(event, { root: target?.ownerDocument.body ?? null, coin: now.coin, many: now.many, say: (line) => useDeskNow.getState().say(line), t: now.t, sinceSwitch: Date.now() - switchedAt.current });
    };
    /* Letting one held key go leaves the other one held. */
    const lift = (event: KeyboardEvent) => {
      const keys = useDomKeys.getState().keys;
      if (event.code === keys.holdStop) useDomHeld.getState().up('stop');
      if (event.code === keys.holdExit) useDomHeld.getState().up('exit');
    };
    const away = () => useDomHeld.getState().clear();
    deskKeys = { press, lift, away };
    window.addEventListener('keydown', press, true);
    window.addEventListener('keyup', lift, true);
    window.addEventListener('blur', away);
    return () => {
      if (deskKeys?.press === press) deskKeys = null;
      window.removeEventListener('keydown', press, true);
      window.removeEventListener('keyup', lift, true);
      window.removeEventListener('blur', away);
    };
  }, []);

  return (
    <>
      {ScalpDomDoor && !practice ? <ScalpDomDoor /> : null}
      {prefs.loaded && prefs.mouse === null ? <Chooser /> : null}
    </>
  );
}

/**
 * The ladder of the chart's market, the desk's book block: it follows the chart. The desk's speed meter and the order
 * priority stand in the desk's bar, so every ladder's rows start at the same height whatever window it is in.
 */
export function DomDesk({ ageOut }: { ageOut: BookAge | null }) {
  const ts = useT('scalp');
  const coin = useMarket((st) => st.coin);
  const pinned = usePinned((st) => st.list);
  const settled = useDeskNow((st) => st.settled);
  const pace = usePace(0);
  return (
    <div className={`${sc.desk} ${s.domDesk}`} role="group" aria-label={ts('block')} data-testid="dom-desk">
      <DomTile key={coin} tile={{ coin, active: true, pinned: pinned.includes(coin) }} pace={pace} state="known" full={pinned.length >= MAX_PINNED} first={pinned.length === 0} shown ageOut={settled === coin ? ageOut : null} />
    </div>
  );
}

/** A pinned market's ladder, a window of its own (`book:<coin>`): its head brings it onto the chart, its cross unpins it. */
export function DomLadder({ coin }: { coin: string }) {
  const chart = useMarket((st) => st.coin);
  const known = useMarket((st) => st.known);
  const listed = useMarket((st) => st.assets !== null);
  const dexes = useMarket((st) => st.dexes);
  const dexList = useMarket((st) => st.dexList);
  const pinned = usePinned((st) => st.list);
  const pace = usePace(1 + Math.max(0, pinned.indexOf(coin)));
  const shown = useShown();
  const state = marketStateOf(coin, { known, listed, dexes, dexList });
  return (
    <div className={`${sc.desk} ${s.domDesk}`} role="group" data-testid="dom-window" data-coin={coin}>
      <DomTile key={coin} tile={{ coin, active: coin === chart, pinned: true }} pace={pace} state={state} full={pinned.length >= MAX_PINNED} first={false} shown={shown} ageOut={null} framed />
    </div>
  );
}

/* ------------------------------------------------------------------- the desk's bar -- */

/** The ladders open on the desk now, in its order: the chart's market's, then each pinned market's window. */
function openLadders(): string[] {
  const store = useWindows.getState();
  const ids = ['book', ...usePinned.getState().list.map(ladderId)];
  return ids.filter((id) => placed(store.layout, id) !== null);
}

/**
 * The ladders stood in a row again, each the whole height, the chart's column at their right where it is open: one press
 * after the person has dragged them about. Not while the desk is locked.
 */
export function standLadders(): void {
  const store = useWindows.getState();
  const chart = placed(store.layout, 'chart') !== null;
  store.arrange(deskRow(areaOf(store.viewport), openLadders(), chart));
}

/**
 * The desk's bar, in the desk's market row: the mouse, clicks that trade, the requests left; a ladder of any market added
 * (it opens as a window of its own), the ladders stood in a row again, the keys, the chart and the ticket — and the desk's
 * one line, what a key did or why it waited.
 */
export function DomBar() {
  const t = useT('dom');
  const td = useT('desk');
  const f = useFormat();
  const coin = useMarket((st) => st.coin);
  const mouse = useDomPrefs((st) => st.mouse);
  const click = useDomPrefs((st) => st.click);
  const hand = useDomHand((st) => st.hand);
  const budget = useDomHand((st) => st.budget);
  const said = useDeskNow((st) => st.said);
  const pinned = usePinned((st) => st.list);
  const locked = useWindows((st) => st.locked);
  const chartOpen = useWindows((st) => placed(st.layout, 'chart') !== null || Boolean(st.out.chart));
  const ticketOpen = useWindows((st) => placed(st.layout, 'trade') !== null || Boolean(st.out.trade));
  const [sheet, setSheet] = useState<'keys' | 'settings' | null>(null);
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!sheet) return;
    const esc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheet(null);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [sheet]);
  const say = (line: string) => useDeskNow.getState().say(line);

  const turnClicks = () => {
    const on = !click;
    useDomPrefs.getState().set({ click: on });
    if (on && hand?.kind === 'live' && !hand.armed) say(t('clickOnReview'));
  };
  /* The chart folds away to the right and the ladders take its room; unfolded, it stands where it stood. */
  const toggleChart = () => {
    const store = useWindows.getState();
    const area = areaOf(store.viewport);
    const wide = domPresetOf(area, false, pinned);
    const narrow = domPresetOf(area, true, pinned);
    if (placed(store.layout, 'chart')) {
      closeWindow('chart');
      useWindows.getState().stand(narrow, wide);
      return;
    }
    useWindows.getState().stand(wide, narrow);
    void import('../blocks/specs').then(({ blockSpec }) => openWindow(blockSpec('chart', marketName(coin), coin, td), narrow));
  };
  /* The ticket's drawer: the ticket block, asked for as any link asks for it — it stands over the chart's column. */
  const toggleTicket = () => (ticketOpen ? closeWindow('trade') : useTicket.getState().ask(useTicket.getState().side));
  /* A ladder of the market picked, a window of its own; one already on the desk comes to the front. */
  const add = (picked: string) => {
    const store = useWindows.getState();
    if (usePinned.getState().list.includes(picked)) {
      store.raise(ladderId(picked));
      return say(t('windows.already', { market: marketName(picked) }));
    }
    if (usePinned.getState().list.length >= MAX_PINNED) return say(t('windows.full', { n: MAX_PINNED + 1 }));
    usePinned.getState().pin(picked);
  };
  const paper = hand?.kind === 'paper';
  return (
    <div className={`${ch.tokens} ${s.bar} ${s.headBar}`} data-testid="dom-bar" data-dom-bar="">
      <button type="button" className={s.barBtn} onClick={() => setSheet(sheet === 'settings' ? null : 'settings')} aria-expanded={sheet === 'settings'} title={t('mouse.about')} data-testid="dom-mouse">
        <span className={s.barWord}>{t('mouse.label')}</span>
        <span>{t(`mouse.${mouse ?? 'button'}.short`)}</span>
      </button>
      <button type="button" role="switch" aria-checked={click} className={s.switchBtn} onClick={turnClicks} title={t('click.about')} data-testid="dom-click">
        <span className={s.knob} aria-hidden="true" />
        <span>{click ? t('click.on') : t('click.off')}</span>
      </button>
      {hand?.kind === 'live' && hand.off ? (
        <button type="button" className={s.turnOn} onClick={() => useTicket.getState().ask(useTicket.getState().side)} title={t('turnOnAbout')} data-testid="dom-turn-on">
          {t('turnOn')}
        </button>
      ) : null}
      {!paper && hand && !hand.off ? (
        <span className={s.budget} data-tone={budget?.tone ?? undefined} title={t('budget.about')} data-testid="dom-budget">
          <span className={s.barWord}>{t('budget.label')}</span>
          <span translate="no">{budget ? f.number(budget.left) : '—'}</span>
        </span>
      ) : null}
      {SPEED ? <Latency /> : null}
      {PRIORITY ? <Priority /> : null}
      <p className={s.barSaid} role="status" aria-live="polite" data-testid="dom-said">
        {said ?? ''}
      </p>
      <span className={s.barEnd}>
        {MULTI ? (
          <button ref={addButton} type="button" className={s.barBtn} onClick={() => setAdding(true)} title={t('windows.addAbout')} aria-haspopup="dialog" data-testid="dom-add">
            {t('windows.add')}
          </button>
        ) : null}
        <button type="button" className={s.barBtn} onClick={standLadders} disabled={locked} title={t('windows.rowAbout')} data-testid="dom-row">
          {t('windows.row')}
        </button>
        <button type="button" className={s.barBtn} onClick={() => setSheet(sheet === 'keys' ? null : 'keys')} aria-expanded={sheet === 'keys'} data-testid="dom-keys-open">
          {t('keys.title')}
        </button>
        <button type="button" className={s.barBtn} aria-pressed={chartOpen} onClick={toggleChart} title={t('chartAbout')} data-testid="dom-chart">
          {t('chart')}
        </button>
        <button type="button" className={s.barBtn} aria-pressed={ticketOpen} onClick={toggleTicket} title={t('ticketAbout')} data-testid="dom-ticket">
          {t('ticket')}
        </button>
      </span>
      {sheet ? (
        <div className={s.sheet} role="dialog" aria-label={sheet === 'keys' ? t('keys.title') : t('settings.title')} data-testid={`dom-sheet-${sheet}`}>
          <div className={s.sheetHead}>
            <strong>{sheet === 'keys' ? t('keys.title') : t('settings.title')}</strong>
            <button type="button" className={s.sheetClose} onClick={() => setSheet(null)} aria-label={t('settings.close')}>
              ×
            </button>
          </div>
          {sheet === 'keys' ? <DomKeysList /> : <Settings coin={coin} />}
        </div>
      ) : null}
      {adding ? <MarketSearch onClose={() => setAdding(false)} left={addButton.current?.getBoundingClientRect().left} onPick={add} /> : null}
    </div>
  );
}

/** The desk's settings: the school of the mouse, clicks that trade, the ceiling of one click, the densities of the chart's market. */
function Settings({ coin }: { coin: string }) {
  const t = useT('dom');
  const prefs = useDomPrefs();
  const hand = useDomHand((st) => st.hand);
  const [cap, setCap] = useState(String(prefs.cap));
  const kept = prefs.densities[coin] ?? null;
  const [low, setLow] = useState(kept ? String(kept[0]) : '');
  const [high, setHigh] = useState(kept ? String(kept[1]) : '');
  const keepDensity = () => {
    const pair = [Number(low), Number(high)] as const;
    const densities = { ...prefs.densities };
    if (low === '' && high === '') delete densities[coin];
    else if (pair[0] > 0 && pair[1] > pair[0]) densities[coin] = pair;
    else return;
    useDomPrefs.getState().set({ densities });
  };
  return (
    <div className={s.settings}>
      <fieldset className={s.field}>
        <legend>{t('mouse.label')}</legend>
        <MouseChoice value={prefs.mouse ?? 'button'} onChange={(mouse) => useDomPrefs.getState().set({ mouse })} />
      </fieldset>
      <label className={s.check}>
        <input type="checkbox" checked={prefs.click} onChange={(e) => useDomPrefs.getState().set({ click: e.target.checked })} />
        <span>{t('click.label')}</span>
      </label>
      <p className={s.dim}>{hand?.kind === 'paper' ? t('settings.confirmPaper') : hand?.armed ? t('settings.confirmOff') : t('settings.confirmOn')}</p>
      <label className={s.row}>
        <span>{t('settings.cap')}</span>
        <input inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value)} onBlur={() => useDomPrefs.getState().set({ cap: Number(cap) })} aria-label={t('settings.cap')} />
        <Info label={t('settings.capLabel')} side="under" align="end">
          {t('settings.capAbout')}
        </Info>
      </label>
      <div className={s.row}>
        <span>{t('settings.density', { market: marketName(coin) })}</span>
        <input inputMode="numeric" placeholder={t('settings.auto')} value={low} onChange={(e) => setLow(e.target.value)} onBlur={keepDensity} aria-label={t('settings.densityLow')} />
        <input inputMode="numeric" placeholder={t('settings.auto')} value={high} onChange={(e) => setHigh(e.target.value)} onBlur={keepDensity} aria-label={t('settings.densityHigh')} />
        <Info label={t('settings.densityLabel')} side="under" align="end">
          {t('settings.densityAbout')}
        </Info>
      </div>
    </div>
  );
}

/** The two schools of the mouse, a card each. */
function MouseChoice({ value, onChange }: { value: DomMouse; onChange: (mouse: DomMouse) => void }) {
  const t = useT('dom');
  return (
    <div className={s.mice} role="radiogroup" aria-label={t('mouse.label')}>
      {DOM_MOUSES.map((mouse) => (
        <button key={mouse} type="button" role="radio" aria-checked={value === mouse} className={s.mouseCard} onClick={() => onChange(mouse)} data-testid={`dom-mouse-${mouse}`}>
          <strong>{t(`mouse.${mouse}.title`)}</strong>
          <span>{t(`mouse.${mouse}.how`, { apps: mouse === 'button' ? 'CScalp, MetaScalp, Tiger' : 'Insilico' })}</span>
        </button>
      ))}
    </div>
  );
}

/** The first visit: how the mouse trades, and whether a click trades on this device — off until the person says so. */
function Chooser() {
  const t = useT('dom');
  const [mouse, setMouse] = useState<DomMouse>('button');
  const [click, setClick] = useState(false);
  return (
    <div className={s.chooserBack}>
      <div className={s.chooser} role="dialog" aria-modal="false" aria-label={t('chooser.title')} data-testid="dom-chooser">
        <h3 className={s.chooserTitle}>{t('chooser.title')}</h3>
        <MouseChoice value={mouse} onChange={setMouse} />
        <label className={s.check}>
          <input type="checkbox" checked={click} onChange={(e) => setClick(e.target.checked)} data-testid="dom-chooser-click" />
          <span>{t('click.label')}</span>
        </label>
        <p className={s.dim}>{t('chooser.later')}</p>
        <button type="button" className={s.primary} onClick={() => useDomPrefs.getState().set({ mouse, click })} data-testid="dom-chooser-go">
          {t('chooser.go')}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- one market -- */

/** A ladder's width, read as it changes: a narrow one is compact. */
function useWidth(): [(el: HTMLElement | null) => void, number] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const box = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(() => setWidth(el.clientWidth));
    o.observe(el);
    observer.current = o;
  }, []);
  useEffect(() => () => observer.current?.disconnect(), []);
  return [box, width];
}

/**
 * One market on the desk, the whole height: its head — the name, the price, the day, «On chart» or the way to it, pin or
 * unpin — its working volumes, its ladder and the position at its foot; for a market the venue does not list, its name
 * and why, and «Unpin».
 */
function DomTile({ tile, state, full, first, shown, ageOut, pace, framed = false }: { tile: Tile; state: MarketState; full: boolean; first: boolean; shown: boolean; ageOut: BookAge | null; pace: number | null; framed?: boolean }) {
  const ts = useT('scalp');
  const { coin, active } = tile;
  const say = (line: string) => useDeskNow.getState().say(line);
  // The ladder under the pointer: the desk's keys act on it, and its depth is read the oftenest.
  const [el, setEl] = useState<HTMLElement | null>(null);
  useKeysIn(el);
  const known = state === 'known';
  const feed = useDeskFeed(coin, known && shown);
  // While the page is hidden the ladder stays drawn on a silent source and the venue is asked for nothing.
  const last = useRef<DeskFeed | null>(null);
  if (feed) last.current = feed;
  const drawn = known ? (feed ?? last.current) : null;
  const source = drawn ? (feed ? feed.source : silentSource(drawn.source)) : null;
  // Every ladder's depth is read over the info API at its pace — the socket's whole book comes every twelve seconds or so.
  const paced = useRef<ReturnType<typeof paceBook> | null>(null);
  const paceNow = useRef(pace);
  paceNow.current = pace;
  useEffect(() => {
    if (!known || paceNow.current === null) return;
    const held = paceBook(coin, paceNow.current);
    paced.current = held;
    return () => {
      held.release();
      if (paced.current === held) paced.current = null;
    };
  }, [coin, known]);
  useEffect(() => {
    if (pace !== null) paced.current?.set(pace);
  }, [pace]);
  const [box, width] = useWidth();
  const root = useCallback(
    (node: HTMLElement | null) => {
      box(node);
      setEl(node);
    },
    [box],
  );
  const market = marketName(coin);
  const trade = () => {
    if (known && !active) useMarket.getState().select(coin);
  };
  const onControl = (target: EventTarget) => elementOf(target)?.closest(CONTROL) != null;
  // A press on another market's head makes it the chart's — with one-click on, only a double click does.
  const act = (what: 'trade' | 'armed' | null) => {
    if (what === 'trade') trade();
    else if (what === 'armed') say(ts('armedSwitch', { market }));
  };
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button === 0) act(pressOf({ active, known }, { control: onControl(event.target), armed: armedNow(), double: false }));
  };
  const onDoubleClick = (event: MouseEvent<HTMLElement>) => act(pressOf({ active, known }, { control: onControl(event.target), armed: armedNow(), double: true }));
  return (
    <section
      ref={root}
      className={s.tile}
      data-tile={coin}
      data-active={active || undefined}
      data-state={known ? undefined : state}
      aria-label={ts('tile', { market })}
      aria-current={active ? 'true' : undefined}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      onPointerEnter={() => useDeskNow.getState().setOver(coin)}
      onPointerLeave={() => useDeskNow.getState().over === coin && useDeskNow.getState().setOver(null)}
    >
      <header className={sc.tileHead}>
        {active ? (
          <div className={sc.tileName} title={ts('onChartHint')}>
            <TileFigures coin={coin} />
            {MULTI ? (
              <span className={sc.onChart}>
                <span className={sc.onChartWord}>{ts('onChart')}</span>
              </span>
            ) : null}
          </div>
        ) : known ? (
          <button type="button" className={sc.tileName} onClick={trade} title={ts('tradeHint')} aria-label={ts('trade', { market })}>
            <TileFigures coin={coin} />
          </button>
        ) : (
          <div className={sc.tileName}>
            <span className={sc.tileMarket} translate="no">
              {market}
            </span>
            <span className={sc.tileGone}>{state === 'gone' ? ts('notListed') : ts('reading')}</span>
          </div>
        )}
        {/* A pinned market's own window: its frame's cross unpins it — no second cross in its head. */}
        {!MULTI || (framed && tile.pinned) ? null : tile.pinned ? (
          <button type="button" className={sc.tileAct} onClick={() => usePinned.getState().unpin(coin)} aria-label={ts('unpin', { market })} title={ts('unpin', { market })}>
            ×
          </button>
        ) : (
          <>
            <button type="button" className={sc.tileAct} onClick={() => usePinned.getState().pin(coin)} disabled={full} aria-label={ts('pinLabel', { market })} title={full ? ts('full', { n: MAX_PINNED }) : first ? ts('hint', { n: MAX_PINNED }) : ts('pinLabel', { market })}>
              {ts('pin')}
            </button>
            {first ? (
              <Info label={ts('pinAbout')} side="under" align="end">
                {ts('hint', { n: MAX_PINNED })}
              </Info>
            ) : null}
          </>
        )}
      </header>
      {drawn && source ? (
        <>
          <DomVolumes coin={coin} />
          <Dom key={coin} className={s.ladder} coin={coin} source={source} flow={drawn.flow} ageOut={ageOut} compact={width > 0 && width < COMPACT_PX} quiet={!active} shown={shown} width={width} />
        </>
      ) : null}
    </section>
  );
}
