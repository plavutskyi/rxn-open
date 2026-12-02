/**
 * The card links this browser made, each with its delete key: the key is the only way to take a link back, and
 * it never leaves this browser but to delete. The page rxn.gg/s/<id> reads the same list (`serve.ts` `SHARE_SCRIPT`) and
 * offers «Delete this link» to the browser that holds its key. The newest hundred are kept.
 *
 * `mineOf` is pure; the rest touch the browser's storage. Relative imports only: `node --test` imports this module directly.
 */

import { isId, isKey } from './link.ts';

export const MINE_KEY = 'rxn.share.mine.v1';
const MOST = 100;

export type MyLink = Readonly<{ id: string; key: string; link: string; at: number }>;

/** The list as kept, checked: anything that is not one of ours is dropped. */
export function mineOf(raw: string | null): MyLink[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter((m): m is MyLink => !!m && isId(m.id) && isKey(m.key) && typeof m.link === 'string' && /^https?:\/\/[^/]+\/s\/[A-Za-z0-9_-]{16}$/.test(m.link) && typeof m.at === 'number');
  } catch {
    return [];
  }
}

const load = (): MyLink[] => {
  try {
    return mineOf(localStorage.getItem(MINE_KEY));
  } catch {
    return [];
  }
};

const save = (list: readonly MyLink[]) => {
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify(list.slice(-MOST)));
  } catch {
    /* private mode: the link works, and the page cannot offer to delete it later */
  }
};

/** Keeps a link this browser made. */
export function keepMine(link: MyLink): void {
  save([...load().filter((m) => m.id !== link.id), link]);
}

/** Forgets a link once it is gone. */
export function forgetMine(id: string): void {
  save(load().filter((m) => m.id !== id));
}
