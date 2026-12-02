import { keptDraft, type SentenceDraft, type SentencePart } from '../../engine/sentence.ts';
import { leave, take } from './hand.ts';

/**
 * «Start in Demo» from rxn.gg/autopilot to the terminal: the draft the person just read goes with them in the
 * tab's own `sessionStorage` (`hand.ts`) — one use, two minutes — and the terminal's Demo makes the bot again from it
 * with its own facts (`components/sentence/Start.tsx`): the engine checks it a second time there, on the paper account's
 * value and its other bots. Only the draft travels — a template, a market, the person's numbers — never parameters, a
 * mandate or a result. Nothing is written to the address: a link cannot start a bot.
 *
 * What arrives is the draft that left, field for field, or it is not started: each field is read by itself against the
 * schema (`engine/sentence.ts` `keptDraft`) — never joined into words and read back, where two numbers side by side
 * would be one — and a draft that came through with a part missing is answered with what is missing, for the page to say.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const HANDOFF_MS = 120_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type Handoff =
  | Readonly<{ ok: true; draft: SentenceDraft }>
  /** Something waited and is not started: too old (`late`), or not the draft that left — `lost` names what of it did not come through. */
  | Readonly<{ ok: false; late: boolean; lost: readonly SentencePart[] }>;

export function leaveHandoff(store: Store, draft: SentenceDraft, now: number): void {
  leave(store, draft, now);
}

/** The draft left for the terminal, once: gone after it is read. Null — nothing waited. */
export function takeHandoff(store: Store, now: number): Handoff | null {
  const kept = take(store);
  if (!kept) return null;
  if (now - kept.at > HANDOFF_MS || now < kept.at - 5_000) return { ok: false, late: true, lost: [] };
  const read = keptDraft(kept.draft);
  return read.ok ? read : { ok: false, late: false, lost: read.lost };
}
