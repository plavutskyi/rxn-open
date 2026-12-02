import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { addressOf, parseView, POINTS_URL, SEASON_OPEN, standingOf, type Standing, type View } from './view.ts';

/**
 * The person's own standing beside their account in the terminal: the wallet trading code follows
 * (`components/trading/Root.tsx` writes it here, so nothing outside trading code reaches the wallet), and the season's
 * snapshot read once a page — only once a wallet is connected, and nothing at all until the first week is scored.
 */

export const useMe = create<{ address: string | null }>(() => ({ address: null }));

/**
 * The terminal's connected account, kept in this browser for the site's own pages: /portfolio, /leaderboard and
 * /referrals open on it, one paired over WalletConnect too, without asking the wallet again. A public address only — and
 * let go here the moment the terminal lets the wallet go.
 */
export const ME_KEY = 'rxn.me.v1';

export function keptMe(): string | null {
  try {
    return addressOf(localStorage.getItem(ME_KEY) ?? '');
  } catch {
    return null;
  }
}

/** The kept account into the page (the bar's address and figures): read once in the browser, after the first drawing, so the page drawn on the server and in the browser agree. */
export const loadMe = (): void => {
  if (useMe.getState().address === null) {
    const kept = keptMe();
    if (kept) useMe.setState({ address: kept });
  }
};

/** The connected account, or null once it is let go. Trading code only. */
export const setMe = (address: string | null): void => {
  const next = address ? addressOf(address) : null;
  const before = useMe.getState().address;
  if (before === next) return;
  useMe.setState({ address: next });
  try {
    if (next) localStorage.setItem(ME_KEY, next);
    else if (before) localStorage.removeItem(ME_KEY);
  } catch {
    /* private mode: nothing kept */
  }
};

let snapshot: Promise<View | null> | null = null;

/**
 * The snapshot, read once a page once there is one: no file yet (204), a refusal or a broken one is no snapshot, and is
 * asked again on the next connection or return to the tab — a terminal left open from before the first scored week.
 */
const readSnapshot = (): Promise<View | null> => {
  snapshot ??= fetch(POINTS_URL, { cache: 'no-cache' })
    .then((r) => (r.status === 200 ? r.json() : null))
    .catch(() => null)
    .then((raw) => {
      const view = parseView(raw);
      if (!view) snapshot = null;
      return view;
    });
  return snapshot;
};

/** The connected wallet's place in the season's newest week, with that week's number; null when it holds none. */
export function useMyStanding(): (Standing & Readonly<{ season: number; weekN: number }>) | null {
  const address = useMe((st) => st.address);
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    // Before the season opens there is no standing to read.
    if (!address || !SEASON_OPEN) return;
    let live = true;
    const read = () => void readSnapshot().then((v) => live && v && setView(v));
    read();
    const back = () => document.visibilityState === 'visible' && read();
    document.addEventListener('visibilitychange', back);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', back);
    };
  }, [address]);
  if (!address || !view) return null;
  const standing = standingOf(view, address);
  return standing ? { ...standing, season: view.season, weekN: view.week } : null;
}
