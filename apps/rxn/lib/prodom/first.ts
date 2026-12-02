/**
 * The first order from the pro desk on a device: a scalper presses and the order is
 * out — nothing asks. So that no one meets that by surprise, the very first order asks once, says that from now on
 * orders go on one press, and offers to keep asking; answered, it is never shown on this device again. The switch itself
 * («Ask before each order») stays in the gear, off unless the person turns it on.
 *
 * Pure but for the browser's storage, which a test hands in.
 */

export const FIRST_STORE = 'rxn.desk.prodom-first.v1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function own(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Whether the first order's notice was already answered on this device. Where nothing can be kept, it counts as answered: never a notice on every press. */
export function firstSeen(store: Store | null = own()): boolean {
  if (!store) return true;
  try {
    return store.getItem(FIRST_STORE) === '1';
  } catch {
    return true;
  }
}

export function markFirstSeen(store: Store | null = own()): void {
  try {
    store?.setItem(FIRST_STORE, '1');
  } catch {
    /* Storage full or closed: the notice may come once more. */
  }
}

/**
 * Whether a press asks before it goes, and why: the person's own switch (`always`), the device's first order (`first`),
 * or nothing — the order is out on the press.
 */
export function asksNow(askFirst: boolean, seen: boolean): 'always' | 'first' | null {
  return askFirst ? 'always' : seen ? null : 'first';
}
