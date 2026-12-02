/**
 * Which of the page's order books and charts a key is for: the window under the pointer — and the one
 * holding the focus only while the pointer is over none. Never two at once: in «4 books», a click in BTC's book and the
 * pointer over ETH's make X cancel ETH's orders alone and F ask to close ETH's position alone; a chart's question and a
 * book's both waiting, one Enter answers the one under the pointer alone.
 *
 * One for the page: each book says when the pointer comes onto it and leaves it, and asks before it acts on a key; a
 * chart says so while its question waits. A window out on another monitor is a page of its own, with its own.
 *
 * A key typed into a field — the ticket's amount, a limit in the gear, a ticker — is the field's: never a window's.
 */

/** Whether a key went to a field the person types in: an input, a text area, a list, or an editable element. */
export function typing(target: EventTarget | null): boolean {
  const el = target as { tagName?: unknown; isContentEditable?: unknown } | null;
  if (!el || typeof el !== 'object') return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true;
}
/**
 * Whether Enter on a target is the target's own: a button or a link the focus is on presses itself — «Back» goes back,
 * another chart's «Place» places that chart's order — never a question of a window under the pointer.
 */
export function pressable(target: EventTarget | null): boolean {
  const el = target as { tagName?: unknown; getAttribute?: (name: string) => string | null } | null;
  if (!el || typeof el !== 'object') return false;
  if (el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'SUMMARY') return true;
  const role = typeof el.getAttribute === 'function' ? el.getAttribute('role') : null;
  return role === 'button' || role === 'link' || role === 'menuitem' || role === 'tab' || role === 'checkbox' || role === 'radio' || role === 'switch';
}

export type KeyOwner = Readonly<{
  /** The pointer came onto a book (or moves over it). */
  enter: (book: object) => void;
  /** The pointer left a book, or the book closed: forgotten only if it was the one under the pointer. */
  leave: (book: object) => void;
  /** Whether a book acts on a key: the one under the pointer; with the pointer over none, the one holding the focus. */
  owns: (book: object, focused: boolean) => boolean;
  /** The book under the pointer now, if any. */
  hovered: () => object | null;
}>;

export function createKeyOwner(): KeyOwner {
  let hovered: object | null = null;
  return {
    enter: (book) => {
      hovered = book;
    },
    leave: (book) => {
      if (hovered === book) hovered = null;
    },
    owns: (book, focused) => (hovered !== null ? hovered === book : focused),
    hovered: () => hovered,
  };
}

let shared: KeyOwner | null = null;

/** The page's one owner of the books' keys. */
export function bookKeys(): KeyOwner {
  shared ??= createKeyOwner();
  return shared;
}
