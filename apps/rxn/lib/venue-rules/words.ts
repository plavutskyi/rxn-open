/**
 * The words of a market's verdict in the page's language: each mark with the sentence behind it, and the
 * sentence of a refusal — the keys of the `venueRules` messages, filled. The verdict is the engine's
 * (`engine/venue-rules.ts`); here only which words say it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { VenueMark, VenueNote, VenueRefusal } from '../../engine/venue-rules.ts';
import type { T } from '../../i18n/t.ts';
import type { MarketVerdict } from './verdict.ts';

/** The page's translator of the `venueRules` messages. */
type Say = T<'venueRules'>;

export type MarkWords = Readonly<{ mark: VenueMark; label: string; about: string }>;

const leverageOf = (v: MarketVerdict): string => (v.maxLeverage === null ? '' : `${v.maxLeverage}×`);

/** Each mark of a verdict, in the order it stands: its one or two words, and its sentence. */
export function markWords(verdict: MarketVerdict, say: Say): readonly MarkWords[] {
  const dex = verdict.permit.dex;
  return verdict.marks.map((mark) => {
    if (mark === 'hyperp') return { mark, label: say('mark.hyperp'), about: verdict.maxLeverage === null ? say('about.hyperp') : `${say('about.hyperp')} ${say('about.hyperpTerms', { lev: leverageOf(verdict) })}` };
    if (mark === 'isolated') return { mark, label: say('mark.isolated'), about: say(verdict.rule === 'strictIsolated' ? 'about.strict' : 'about.isolated') };
    if (mark === 'reduceOnly') return { mark, label: say('mark.reduceOnly'), about: say('about.reduceOnly', { dex }) };
    return { mark, label: say('mark.notPermitted'), about: say(verdict.permit.state === 'removed' ? 'about.removed' : 'about.notApproved', { dex }) };
  });
}

/** The sentence of a rule that refuses what opens, on a dex in a standing. */
function ruleWords(refusal: VenueRefusal, dex: string, permit: string, say: Say): string {
  if (refusal.code === 'CROSS_NOT_ALLOWED') return say('refusal.cross');
  if (refusal.code === 'MARGIN_STAYS') return say('refusal.marginStays');
  if (refusal.code === 'REDUCE_ONLY') return say('about.reduceOnly', { dex });
  return say(permit === 'removed' ? 'about.removed' : 'about.notApproved', { dex });
}

/**
 * The sentence of how an order goes carrying reduce-only (`send: "reduceOnly"`): a close on a venue that takes nothing
 * that opens from this account; a turnover whose part past the position does not open, and why; an order whose position
 * was not read. Null — it goes as it is, or is refused.
 */
export function sendWords(verdict: MarketVerdict, say: Say): string | null {
  if (verdict.send !== 'reduceOnly') return null;
  return noteWords({ coin: verdict.coin, dex: verdict.permit.dex, send: 'reduceOnly', reach: verdict.reach ?? 'reduces', refusal: verdict.rest, permit: verdict.permit.state }, say);
}

/** The sentence of a verdict's refusal in the page's language; null — nothing is refused. */
export function refusalWords(verdict: MarketVerdict, say: Say): string | null {
  return verdict.refusal ? ruleWords(verdict.refusal, verdict.permit.dex, verdict.permit.state, say) : null;
}

/** A market's ticker without its dex: «TSLA» of «xyz:TSLA». */
const tickerOf = (coin: string): string => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/**
 * The one sentence of an order the rules left out of an action that went without it (`VenueNote.leg`): which order did
 * not go, and why.
 */
function droppedWords(note: VenueNote, say: Say): string {
  const words = { coin: tickerOf(note.coin), dex: note.dex };
  const code = note.refusal?.code;
  if (code === 'REDUCE_ONLY') return say('dropped.reduceOnly', words);
  if (code === 'CROSS_NOT_ALLOWED') return say('dropped.cross', words);
  if (code === 'NOT_PERMITTED') return say(note.permit === 'removed' ? 'dropped.removed' : 'dropped.notApproved', words);
  return say('dropped.other', words);
}

/**
 * What the rules did to an order the engine sent (`engine/venue-order.ts`, an outcome's `rules`), in one or two
 * sentences: why it was refused — and, where the rest of its action went without it, that it alone did not go —, or
 * how it went carrying reduce-only and why the rest does not open.
 */
export function noteWords(note: VenueNote, say: Say): string {
  if (note.send === 'refuse' && note.leg !== undefined) return droppedWords(note, say);
  const why = note.refusal ? ruleWords(note.refusal, note.dex, note.permit, say) : null;
  if (note.send === 'refuse') return why ?? say('send.reduceOnly', { dex: note.dex });
  if (note.reach === 'flips') return why ? `${say('send.rest')} ${why}` : say('send.rest');
  if (note.reach === 'unread') return why ? `${say('send.unread')} ${why}` : say('send.unread');
  return say('send.reduceOnly', { dex: note.dex });
}
