'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { companionArea, followOf, isCompanion, KIND_CHANNEL, kindWordOf, otherKind, WINDOW_NAME, windowFeatures, type Area, type Kind, type KindWord } from './kind';

/**
 * The two tabs' windows in a browser (`kind.ts`): opening the other page in a window of its own — on the person's second
 * screen where the browser lets the page put it there — and a companion following the market of the window it came from.
 */

/** Whether this window follows the other's market, kept for the window's own life (`sessionStorage`) under the windows' own prefix. */
const LINKED_KEY = 'rxn.windows.follow.v1';

/** The companions this page opened, by kind: a second press brings the one still open. */
const opened: Partial<Record<Kind, Window>> = {};

type ScreenLike = Readonly<{ availLeft?: number; availTop?: number; availWidth: number; availHeight: number; isExtended?: boolean }>;
type Details = Readonly<{ screens: readonly ScreenLike[]; currentScreen: ScreenLike }>;

const areaOf = (screen: ScreenLike): Area => ({ left: screen.availLeft ?? 0, top: screen.availTop ?? 0, width: screen.availWidth, height: screen.availHeight });

/**
 * Opens `href` — the other tab's page — in a window of its own, or brings the one already open. The window opens at
 * once, under the press; where the person has a second screen and lets the page see it, the window then moves there and
 * fills it. False when the browser opened nothing (a blocked window): the tab's own link is still there.
 */
export function openCompanion(kind: Kind, href: string): boolean {
  const had = opened[kind];
  if (had && !had.closed) {
    had.focus();
    return true;
  }
  const here = areaOf(window.screen as ScreenLike);
  const win = window.open(href, WINDOW_NAME[kind], windowFeatures(companionArea(here)));
  if (!win) return false;
  opened[kind] = win;
  win.focus();
  const ask = (window as unknown as { getScreenDetails?: () => Promise<Details> }).getScreenDetails;
  if ((window.screen as ScreenLike).isExtended && typeof ask === 'function') {
    void ask
      .call(window)
      .then((details) => {
        const others = details.screens.filter((screen) => screen !== details.currentScreen).map(areaOf);
        if (others.length === 0 || win.closed) return;
        const area = companionArea(areaOf(details.currentScreen), others);
        win.moveTo(area.left, area.top);
        win.resizeTo(area.width, area.height);
      })
      .catch(() => {
        /* Not allowed to see the screens: the window stays where it opened, and the person drags it over. */
      });
  }
  return true;
}

/**
 * Whether the person has just pressed something in this window: the browser's own word where it gives one; where it
 * gives none, a page past its first moments (`SETTLE_MS`) — the market its address names is picked by the page, not by
 * the person.
 */
const SETTLE_MS = 4_000;
function pressedHere(openedAt: number): boolean {
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  return activation ? activation.isActive : Date.now() - openedAt > SETTLE_MS;
}

const keptLinked = (): boolean => {
  try {
    return window.sessionStorage.getItem(LINKED_KEY) !== '0';
  } catch {
    return true;
  }
};

const keepLinked = (on: boolean) => {
  try {
    window.sessionStorage.setItem(LINKED_KEY, on ? '1' : '0');
  } catch {
    /* Kept for this page only. */
  }
};

/**
 * A page's part in the pair of windows: it says its market (`perp` — the perp its market stands beside, null for none)
 * whenever it changes and when the other asks; and where this window is a companion (`kind.ts` `isCompanion`), it goes
 * where the other went (`onFollow`) while it follows. A market the person picks here themselves ends the following —
 * their own choice is never overruled — until they turn it on again, which also takes the other window's market at once.
 */
export function useKindLink({ kind, perp, onFollow }: { kind: Kind; perp: string | null; onFollow: (perp: string) => void }): Readonly<{ companion: boolean; linked: boolean; setLinked: (on: boolean) => void }> {
  const [companion, setCompanion] = useState(false);
  const [linked, setLinkedState] = useState(true);
  const id = useRef('');
  const channel = useRef<BroadcastChannel | null>(null);
  const now = useRef({ perp, linked, companion, onFollow });
  now.current = { perp, linked, companion, onFollow };
  /** The market this window last went to because the other did: a change to anything else is the person's own. */
  const followed = useRef<string | null>(null);
  /** The market last said, so the first one known is never taken for a pick. */
  const said = useRef<string | null>(null);
  const openedAt = useRef(0);

  useEffect(() => {
    id.current = `${kind}-${Math.random().toString(36).slice(2, 10)}`;
    openedAt.current = Date.now();
    /* A window that was the other page's companion and now shows this page is nobody's companion any more. */
    if (window.name === WINDOW_NAME[otherKind(kind)]) window.name = '';
    const mine = isCompanion(window.name, kind);
    const follows = mine ? keptLinked() : true;
    setCompanion(mine);
    setLinkedState(follows);
    /* Known to the channel at once, not a draw later: the other window's first word may come before it. */
    now.current = { ...now.current, companion: mine, linked: follows };
    if (typeof BroadcastChannel !== 'function') return;
    const line = new BroadcastChannel(KIND_CHANNEL);
    channel.current = line;
    line.onmessage = (event: MessageEvent) => {
      const word = kindWordOf(event.data);
      if (!word || word.from === id.current) return;
      if (word.k === 'hello') {
        if (word.kind !== kind) line.postMessage({ k: 'market', kind, perp: now.current.perp, from: id.current } satisfies KindWord);
        return;
      }
      const next = followOf({ kind, id: id.current, companion: now.current.companion, linked: now.current.linked, perp: now.current.perp }, word);
      if (next === null) return;
      followed.current = next;
      now.current.onFollow(next);
    };
    line.postMessage({ k: 'hello', kind, from: id.current } satisfies KindWord);
    return () => {
      channel.current = null;
      line.close();
    };
  }, [kind]);

  useEffect(() => {
    const before = said.current;
    said.current = perp;
    channel.current?.postMessage({ k: 'market', kind, perp, from: id.current } satisfies KindWord);
    /* The person's own pick in a companion: it stops following. The first market known, the one the address names and
       one it followed to are not picks — a pick comes with the person's own press in this window. */
    if (now.current.companion && now.current.linked && before !== null && perp !== before && perp !== followed.current && pressedHere(openedAt.current)) {
      setLinkedState(false);
      keepLinked(false);
    }
  }, [kind, perp]);

  const setLinked = useCallback(
    (on: boolean) => {
      setLinkedState(on);
      keepLinked(on);
      now.current = { ...now.current, linked: on };
      /* Following again: ask where the other stands, and go there. */
      if (on) channel.current?.postMessage({ k: 'hello', kind, from: id.current } satisfies KindWord);
    },
    [kind],
  );

  return { companion, linked: companion && linked, setLinked };
}
