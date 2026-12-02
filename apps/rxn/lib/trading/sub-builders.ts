/**
 * Sub-builders on the page's own orders, behind `RXN_SUB_BUILDERS` (`lib/network.ts`, off unless a deployment
 * names it): a part of RXN's builder fee that Hyperliquid itself sends, per order, to the author a copy follows, the
 * creator of the agent that placed it, the partner who brought the trader. The limits, the wire and the bytes are the
 * engine's (`engine/sub-builders.ts`); here is only who asks and where the answer goes.
 *
 * - **One answer for every order** (`orderShares`): each role has at most one source (`shareSource`) — the code that
 *   knows that role says, for an order about to be signed, whose claim it is, the share the deployment set for it and
 *   whether Hyperliquid knows the address as a user. Nothing registers a source yet, and no size of a share lives in
 *   this code: with no source, or no share set, an order names nobody.
 * - **The ceiling** is the build's (`RXN_SUB_BUILDER_CEILING`, `lib/network.ts`): the most the shares of one order take
 *   together. With none set no order names anybody, and the key itself refuses a list (`engine/signing.ts`).
 * - **A source answers from memory.** It is asked right before the signature and the signature never waits: what is not
 *   known by then — an address not yet read from Hyperliquid — does not ride (`UNREAD`), and the order goes as it always
 *   has. A source that throws is a source that said nothing.
 * - **The signer** (`splitIo`): wraps the page's one place that signs and sends (`io.ts`). An order whose
 *   builder takes a fee and has someone to share with is signed with its list; the action sent is the one that was
 *   signed, found again by its signature — a signature with no `r` and `s` cannot be, and the signer throws
 *   (`UNKEPT_WORDS`) rather than let the caller's copy go under it. Every other action — and every order with nobody to
 *   share with — reaches the signer and the venue as the very object it was given. An action that arrives already naming
 *   sub-builders is never signed: a list is written only here.
 * - **Shares past the ceiling stop what opens**: when the shares claimed for an order come together to more
 *   than the ceiling, the signer refuses an order that opens before the key is asked, with the engine's words
 *   (`shareSumHold`, thrown as `SHARES_HELD` so the page can say them in its language) — never sends it whole, which
 *   would leave whoever the shares were for without them and nobody told.
 * - **A way out never waits on shares** (the engine's `heldAction`): a close, TP and SL, a reduce-only limit,
 *   «Panic», a keeper's sweep, a sale of spot or of an outcome's shares — an action of ways out alone — is signed whole
 *   under the same hold, without sub-builders, and the journal is told why (`note`, `refused.code` «EXIT»).
 * - **Ways out beside entries are cut in two** (a grid's step): the ways out alone are signed and sent, whole; the entries
 *   are held. The answer Hyperliquid gives to the ways out is read back as the answer to the whole action
 *   (`answerOfSplit`): each way out at its own leg, each entry at its own leg refused in the engine's words — so whoever
 *   reads the answer leg by leg sees what went and what did not; an answer with a status count other than the orders
 *   sent puts nothing at another's place: every way out is still to be known, asked for by its id. The journal is told
 *   both (`note`: `refused` «EXIT», `held` — the refusal, the entries' legs and their ids), and the page says it in its
 *   language (`shares-words.ts`).
 *   An entry with its own TP and SL (`normalTpsl`) is never cut: it is held whole.
 *
 * Pure but for the sources' table. Relative imports only: `node --test` imports this module directly.
 */

import type { EngineIo } from '../../engine/intent.ts';
import type { L1Action } from '../../engine/signing.ts';
import { answerOfSplit, heldAction, SHARE_ROLES, SHARE_WHOLE, shareSumHold, sharesOf, splitProblem, subBuildersOf, withSubBuilders, type ShareClaim, type ShareRole, type SharesAnswer, type SplitRefusal, type SubBuilderWire } from '../../engine/sub-builders.ts';

/** An order about to be signed, as a source sees it: the action and the account it is for. */
export type ShareOrder = Readonly<{ action: L1Action; account: string }>;

/** What a role's source says of an order: who claims, the share set for them and whether they are a user — or null: no claim. */
export type ShareSource = (order: ShareOrder) => Omit<ShareClaim, 'role'> | null;

const sources = new Map<ShareRole, ShareSource>();

/**
 * Names the source of a role — one a role, the last named — and gives back the way to take it away again. A source is
 * called for every order the page signs, so it reads nothing and waits for nothing: it answers from what is already known.
 */
export function shareSource(role: ShareRole, source: ShareSource): () => void {
  if (!SHARE_ROLES.includes(role)) throw new Error('A share is the author’s, the agent’s or the partner’s.');
  sources.set(role, source);
  return () => {
    if (sources.get(role) === source) sources.delete(role);
  };
}

const NOBODY: SharesAnswer = { list: [], paid: [], skipped: [], refused: null, builderUnits: SHARE_WHOLE, held: null };

type Built = Readonly<{ b?: unknown; f?: unknown }>;
const builderOf = (action: L1Action): Built | null => {
  const builder = action?.type === 'order' ? (action as unknown as { builder?: unknown }).builder : undefined;
  return builder !== null && typeof builder === 'object' ? (builder as Built) : null;
};

/**
 * Who takes a share of this order — the one answer for the rest of the page. Only a new order whose builder takes a fee
 * is asked about: anything else, and an order with no source to speak for it, names nobody. Each role's claim is weighed
 * by the engine (`sharesOf`): the answer says who rides, who was left out and why.
 */
export function orderShares(order: ShareOrder, table: ReadonlyMap<ShareRole, ShareSource> = sources, ceiling: number | null = null): SharesAnswer {
  const builder = builderOf(order.action);
  if (!builder || typeof builder.b !== 'string' || !Number.isInteger(builder.f) || (builder.f as number) <= 0 || table.size === 0) return NOBODY;
  const claims: ShareClaim[] = [];
  for (const role of SHARE_ROLES) {
    let said: Omit<ShareClaim, 'role'> | null = null;
    try {
      said = table.get(role)?.(order) ?? null;
    } catch {
      said = null;
    }
    if (said) claims.push({ role, address: said.address, units: said.units, user: said.user });
  }
  return claims.length === 0 ? NOBODY : sharesOf({ account: order.account, builder: builder.b, claims, ceiling });
}

/** The code of the error an order held for its shares is refused with: what opens, past the ceiling. */
export const SHARES_HELD = 'SHARES_HELD';

/** An order held for its shares, as thrown: the engine's English words, and the refusal for a page to say again. */
export type SharesHeldError = Error & Readonly<{ code: typeof SHARES_HELD; refusal: SplitRefusal }>;

const sharesHeld = (refusal: SplitRefusal): SharesHeldError => Object.assign(new Error(refusal.words), { code: SHARES_HELD, refusal }) as SharesHeldError;

/** The refusal an error carries when it is an order held for its shares (`splitIo`); null for any other. */
export function heldRefusalOf(error: unknown): SplitRefusal | null {
  if (!(error instanceof Error)) return null;
  const e = error as Error & Partial<Readonly<{ code: unknown; refusal: SplitRefusal }>>;
  return e.code === SHARES_HELD && e.refusal && typeof e.refusal.words === 'string' ? e.refusal : null;
}

/**
 * The entries of an action cut in two past the ceiling (`heldAction` «exits»): held, never sent — the refusal, their legs
 * in the whole action, the ids they had (`c`, lower case; a leg with none is not named) and how many orders the whole had.
 */
export type HeldLegs = Readonly<{ refusal: SplitRefusal; legs: readonly number[]; cloids: readonly string[]; total: number }>;

/**
 * What the signer did with an order it was asked to share: split it, or why it went whole — a way out past the ceiling
 * with `refused.code` «EXIT» and the release in words (`heldAction`), for a journal; and, when the action was cut in two,
 * the entries it held (`held`).
 */
export type SplitNote = Readonly<{ split: true; list: readonly SubBuilderWire[]; answer: SharesAnswer } | { split: false; refused: SplitRefusal | null; answer: SharesAnswer; held?: HeldLegs }>;

/**
 * What a journal says to a person or an agent of a note, in the engine's English: a way out released past the ceiling —
 * and the entries held beside it, when there were — or null for a note where everything went as asked (a split that rode,
 * a claim left out) or where the refusal is the error itself (an order that opens, held whole).
 */
export function noteWords(note: SplitNote): string | null {
  return !note.split && note.refused?.code === 'EXIT' ? note.refused.words : null;
}

const cloidsOf = (action: L1Action, legs: readonly number[]): readonly string[] => {
  const orders = (action as unknown as { orders?: readonly { c?: unknown }[] }).orders ?? [];
  return legs.flatMap((leg) => (typeof orders[leg]?.c === 'string' ? [(orders[leg]!.c as string).toLowerCase()] : []));
};

export type SplitOptions = Readonly<{
  /** The build's ceiling on the shares of one order, in the wire's units; none — no order names anybody. */
  ceiling?: number | null;
  /** Who takes a share of an order; the page's own answer unless a test gives another. */
  shares?: (order: ShareOrder) => SharesAnswer;
  /** Told of every order the signer was asked to share — for a journal; its own fault never stops an order. */
  note?: (note: SplitNote) => void;
}>;

/**
 * The last actions signed as other than they came, by their signature: the action that was signed — with its list, or
 * the ways out of a cut action alone — whatever copy the caller holds; for a cut action, how its answer is read back
 * (`spread`: the whole's orders, the legs sent, the words of the held).
 */
type Kept = Readonly<{ action: L1Action; spread?: Readonly<{ total: number; sent: readonly number[]; words: string }> }>;
const signedSplits = new Map<string, Kept>();
const SPLITS_KEPT = 64;

/** Why an order signed as other than it came is not sent: its signature cannot be told apart from another's. */
export const UNKEPT_WORDS = 'Not sent: the key signed without r and s, so the order it signed cannot be found again to send.';

const signatureKey = (signature: unknown): string | null => {
  const s = signature as { r?: unknown; s?: unknown; v?: unknown } | null | undefined;
  return s && typeof s.r === 'string' && typeof s.s === 'string' ? `${s.r}:${s.s}:${String(s.v)}` : null;
};

/**
 * The page's signer and sender with sub-builders: `sign` writes the list on an order that has someone to share with and
 * signs that; `post` sends the action that was signed under that signature. Everything else passes as the very object
 * it came — so with no source, no share set or nobody who may ride, this is the plain `io`, call for call. An action
 * that comes already naming sub-builders is refused before the key sees it.
 */
export function splitIo(io: EngineIo, options: SplitOptions = {}): EngineIo {
  /* A signature with no `r` and `s` cannot be found again: the action it is over — with its list, or the ways out alone —
     would not be the one sent, and Hyperliquid, recovering another signer from it, would refuse it or, worse, read the
     caller's copy. Every key here signs with both; one that does not is refused here, loudly, before anything goes. */
  const keep = (signature: unknown, kept: Kept) => {
    const key = signatureKey(signature);
    if (!key) throw new Error(UNKEPT_WORDS);
    signedSplits.set(key, kept);
    while (signedSplits.size > SPLITS_KEPT) signedSplits.delete(signedSplits.keys().next().value as string);
  };
  const ceiling = options.ceiling ?? null;
  const shares = options.shares ?? ((order: ShareOrder) => orderShares(order, sources, ceiling));
  const tell = (note: SplitNote) => {
    try {
      options.note?.(note);
    } catch {
      /* A journal's fault never stops an order. */
    }
  };
  return {
    ...io,
    sign: async (action, expiresAfter) => {
      const builder = builderOf(action);
      if (subBuildersOf(action).length > 0 || (builder !== null && 's' in builder)) throw new Error('An order names sub-builders only as the signer writes them.');
      let answer: SharesAnswer;
      try {
        answer = shares({ action, account: io.user });
      } catch {
        answer = NOBODY;
      }
      const list = answer.list;
      /* Shares past the ceiling: what opens is refused before the key, in words — never dropped so it goes whole; a way
         out goes whole, said so (`heldAction`): no setting of shares keeps a position open. */
      const hold = async (held: SplitRefusal) => {
        const verdict = heldAction(action, held);
        if (verdict.go === false) {
          tell({ split: false, refused: held, answer });
          throw sharesHeld(held);
        }
        if (verdict.go === true) {
          tell({ split: false, refused: verdict.released, answer });
          return io.sign(action, expiresAfter);
        }
        /* Ways out beside entries: the ways out alone are signed — and sent, under this signature, whatever the caller
           holds — and the entries are held, each refused at its own leg of the answer. */
        const exits = verdict.exits.action as unknown as L1Action;
        const signed = await io.sign(exits, expiresAfter);
        const total = verdict.exits.legs.length + verdict.entries.legs.length;
        keep(signed.signature, { action: exits, spread: { total, sent: verdict.exits.legs, words: verdict.held.words } });
        tell({ split: false, refused: verdict.released, answer, held: { refusal: verdict.held, legs: verdict.entries.legs, cloids: cloidsOf(action, verdict.entries.legs), total } });
        return signed;
      };
      if (answer.held) return hold(answer.held);
      if (list.length === 0) {
        if (answer.refused || answer.skipped.length > 0) tell({ split: false, refused: answer.refused, answer });
        return io.sign(action, expiresAfter);
      }
      const problem = splitProblem(action, list, ceiling);
      if (problem) {
        const held = problem.code === 'SUM' || problem.code === 'CEILING' ? shareSumHold(list.reduce((sum, entry) => sum + (Number.isFinite(entry?.s) ? entry.s : 0), 0), ceiling) : null;
        if (held) return hold(held);
        tell({ split: false, refused: problem, answer });
        return io.sign(action, expiresAfter);
      }
      const split = withSubBuilders(action, list, ceiling);
      const signed = await io.sign(split, expiresAfter);
      keep(signed.signature, { action: split });
      tell({ split: true, list, answer });
      return signed;
    },
    post: (body) => {
      const sent = body as { action?: unknown; signature?: unknown } | null | undefined;
      const key = sent && typeof sent === 'object' ? signatureKey(sent.signature) : null;
      const kept = key ? signedSplits.get(key) : undefined;
      if (!key || !kept) return io.post(body);
      /* The signature is over the order with its list, or over the ways out alone: that is the action Hyperliquid must
         read, whatever copy came back — and again, should the same signed action ever be sent twice. */
      const posted = io.post({ ...(sent as object), action: kept.action });
      const spread = kept.spread;
      return spread ? posted.then((answer) => answerOfSplit(answer, spread.total, spread.sent, spread.words)) : posted;
    },
  };
}
