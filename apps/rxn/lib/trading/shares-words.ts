/**
 * An order held for RXN's fee shares, said in the page's language: the signer refuses an order that opens when
 * the shares set for it pass the ceiling (`sub-builders.ts` `splitIo`, `SHARES_HELD`), and the engine's English words
 * (`engine/sub-builders.ts` `shareSumHold`) are for an agent and the keeper's journal. Here the same refusal — whose
 * shares, their sum and the limit — is said again from `i18n/messages/<lang>/subBuilders.ts`: the page's language once
 * the terminal has drawn (`speakShares`, `components/trading/hooks.ts`), English before that and in the tests.
 *
 * The page's journal of the signer (`noteShares`, the `note` of `splitIo` in `io.ts`): an action cut in two past the
 * ceiling — its ways out sent whole, its entries held — leaves here each held entry's id with its refusal, so whoever
 * reads the answer leg by leg (a grid's step) says, in the page's language, that what closes went and what opens was
 * held (`heldLegWords`), not the engine's English the answer carries at that leg.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import subBuilders from '../../i18n/messages/en/subBuilders.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import { SHARE_ROLES, SHARE_WHOLE, type SplitRefusal } from '../../engine/sub-builders.ts';
import { heldRefusalOf, type SplitNote } from './sub-builders.ts';

export type SharesT = T<'subBuilders'>;
const ENGLISH: SharesT = translator('en', { subBuilders } as unknown as Messages, 'subBuilders');
let spoken: SharesT = ENGLISH;

/** The page's language for every refusal said from now on (the browser only: one page, one language). */
export function speakShares(t: SharesT): void {
  spoken = t;
}

/** The wire's units of the fee (0.001 %) as a percent, for the language to write its own digits: 25 001 is 25.001. */
const percentOf = (units: number): number => units / (SHARE_WHOLE / 100);

/** A held order's refusal in a person's words, or null — a refusal that carries no shares to say. */
export function heldWords(refusal: SplitRefusal, t: SharesT = spoken): string | null {
  const shares = refusal.shares;
  if (!shares || (refusal.code !== 'CEILING' && refusal.code !== 'SUM')) return null;
  const names = SHARE_ROLES.filter((role) => shares.roles.includes(role)).map((role) => t(`who.${role}`));
  const [a = '', b = '', c = ''] = names;
  const who = names.length === 0 ? t('who.order') : names.length === 1 ? a : names.length === 2 ? t('who.two', { a, b }) : t('who.three', { a, b, c });
  return shares.limit >= SHARE_WHOLE ? t('held.whole', { who, total: percentOf(shares.sum) }) : t('held.ceiling', { who, total: percentOf(shares.sum), limit: percentOf(shares.limit) });
}

/** What the page says of a thrown error when it is an order held for its shares; null for any other error. */
export function sharesHeldWords(error: unknown, t: SharesT = spoken): string | null {
  const refusal = heldRefusalOf(error);
  return refusal ? heldWords(refusal, t) : null;
}

/** The held entries of the last actions cut in two, by their ids: the refusal each was held with. */
const heldLegs = new Map<string, SplitRefusal>();
const HELD_KEPT = 256;

/**
 * The page's journal of the signer (`splitIo`'s `note`): the entries held beside ways out that went, by their ids. It
 * never throws — a journal's fault never stops an order — and keeps only the last few hundred.
 */
export function noteShares(note: SplitNote): void {
  if (note.split || !note.held) return;
  for (const said of note.held.cloids) {
    const cloid = String(said).toLowerCase();
    heldLegs.delete(cloid);
    heldLegs.set(cloid, note.held.refusal);
  }
  while (heldLegs.size > HELD_KEPT) heldLegs.delete(heldLegs.keys().next().value as string);
}

/** The refusal an order was held with, beside ways out that went (`noteShares`), by its id — or null: not held. */
export function heldLegRefusal(cloid: string | null | undefined): SplitRefusal | null {
  return typeof cloid === 'string' ? (heldLegs.get(cloid.toLowerCase()) ?? null) : null;
}

/**
 * What the page says when, of one action, its orders that close went and its orders that open were held for the shares
 * (any of `cloids` held, `noteShares`) — or null: none of them was.
 */
export function heldLegWords(cloids: readonly string[], t: SharesT = spoken): string | null {
  for (const cloid of cloids) {
    const refusal = heldLegRefusal(cloid);
    const held = refusal ? heldWords(refusal, t) : null;
    if (held) return t('held.split', { held });
  }
  return null;
}
