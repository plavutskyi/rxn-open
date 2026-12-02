import { LINK_COLORS, type LinkColor } from './contract.ts';

/**
 * The desk's keys, all in one place: the settings menu lists them from here, the desk listens for them from
 * here. Each holds Alt, so none of them meets a trading key of a book (B, S, Shift…) or the browser's own. Typing a
 * letter anywhere on the desk — not in a field — opens the market search of the window in front with that letter: the
 * whole colour of the window moves with the coin chosen. Pure: tested by `keys.test.mjs`.
 */

export type DeskCommand =
  | Readonly<{ do: 'search'; text: string }>
  | Readonly<{ do: 'link'; link: LinkColor | null }>
  | Readonly<{ do: 'maximize' }>
  | Readonly<{ do: 'close' }>
  | Readonly<{ do: 'popout' }>
  | Readonly<{ do: 'add' }>
  | Readonly<{ do: 'float' }>
  | Readonly<{ do: 'lock' }>
  | Readonly<{ do: 'page'; step: 1 | -1 }>
  | Readonly<{ do: 'escape' }>;

/** A key as the browser says it. */
export type KeyPress = Readonly<{ key: string; code: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }>;

/** What the settings menu lists: the keys and the words' key of what each does. */
export const DESK_KEYS: readonly Readonly<{ keys: string; does: string }>[] = [
  { keys: 'A–Z', does: 'search' },
  { keys: 'Alt 1–6', does: 'link' },
  { keys: 'Alt 0', does: 'unlink' },
  { keys: 'Alt M', does: 'maximize' },
  { keys: 'Alt F', does: 'float' },
  { keys: 'Alt O', does: 'popout' },
  { keys: 'Alt N', does: 'add' },
  { keys: 'Alt W', does: 'close' },
  { keys: 'Alt L', does: 'lock' },
  { keys: 'Alt PgUp / PgDn', does: 'page' },
  { keys: 'Esc', does: 'escape' },
];

/**
 * The desk's command for a key pressed, or null for a key the desk leaves alone. `typing` — the key landed in a field
 * (a search, a size): only Esc is the desk's there.
 */
export function commandOf(press: KeyPress, typing: boolean): DeskCommand | null {
  if (press.key === 'Escape') return { do: 'escape' };
  if (typing || press.ctrlKey || press.metaKey) return null;
  if (press.altKey) {
    // The key's place, not its letter: Alt with a letter writes another letter on a Mac.
    const digit = /^Digit([0-9])$/.exec(press.code)?.[1];
    if (digit !== undefined) {
      const n = Number(digit);
      if (n === 0) return { do: 'link', link: null };
      const link = LINK_COLORS[n - 1];
      return link ? { do: 'link', link } : null;
    }
    switch (press.code) {
      case 'KeyM':
        return { do: 'maximize' };
      case 'KeyF':
        return { do: 'float' };
      case 'KeyO':
        return { do: 'popout' };
      case 'KeyN':
        return { do: 'add' };
      case 'KeyW':
        return { do: 'close' };
      case 'KeyL':
        return { do: 'lock' };
      case 'PageUp':
        return { do: 'page', step: -1 };
      case 'PageDown':
        return { do: 'page', step: 1 };
    }
    return null;
  }
  if (press.shiftKey) return null;
  // A letter or a digit alone starts the search: «e» «t» «h» and Enter, and the colour is on ETH.
  if (press.key.length === 1 && /^[a-z0-9]$/i.test(press.key)) return { do: 'search', text: press.key.toUpperCase() };
  return null;
}

/** Whether a key landed in a field that takes letters. */
export function isTyping(target: unknown): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean; type?: string } | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName.toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return tag === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range', 'color'].includes(String(el.type ?? 'text'));
}
