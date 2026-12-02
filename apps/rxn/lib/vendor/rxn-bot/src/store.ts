/**
 * Where the bot keeps what it knows between requests: codes from «Connect Telegram», which chat follows which address
 * and its alerts, what each address held at its last read, the markets already announced, and messages waiting for
 * Telegram. Which store backs it in production (Supabase, Upstash Redis, …) is the deployment's choice: an adapter implements
 * this interface; `memory-store.ts` is the one for tests and a trial run.
 *
 * Nothing secret is kept: an address is public, a chat id is Telegram's number for a conversation with the bot.
 *
 * Types only. Relative imports only: `node --test` imports this module directly.
 */

import type { QuietHours, RuleState } from '../../../../engine/alerts.ts';
import type { BalanceWatch, LlamaWatch, ReadWatch } from '../../../../engine/alerts-builder.ts';
import type { Mark, MoveWatch } from '../../../../engine/alerts-monitor.ts';
import type { Address } from './address.ts';
import type { Listed } from './llama.ts';
import type { SignedAsk } from './signed.ts';
import type { MarketCtx } from './hyperliquid.ts';
import type { Side } from './links.ts';
import type { Lang } from './words.ts';

export type AlertKind = 'price' | 'funding' | 'basis';
export type AlertOp = 'above' | 'below';

/** One alert of a chat: fires once, then goes. */
export type Alert = Readonly<{
  id: string;
  /** As the venue spells it. */
  coin: string;
  kind: AlertKind;
  op: AlertOp;
  /** A price; funding — a fraction an hour; basis — a fraction of the spot price. */
  value: number;
  at: number;
  /** Set from rxn.gg's bell: its id is the device's, so the page can take it back. */
  site?: boolean;
}>;

export type Prefs = Readonly<{
  /** A position this close to its liquidation is said, percent of the mark; null — off. */
  riskPct: number | null;
  /** When the Guard closes a position, and when one is liquidated. */
  guard: boolean;
  /** New markets on Hyperliquid. */
  listings: boolean;
  /** The Monitor: funding against a position — on when not said. */
  funding?: boolean;
  /** The Monitor: what the calendar holds for a market the person holds — on when not said. */
  events?: boolean;
  /* ---- rxn.gg's notifications screen; a chat linked before it has none of these ---- */
  /** The account's own fills — off when not said. */
  fills?: boolean;
  /** What a bot or an agent of the account did: its fills, and a grid that stopped stepping. Not said — the stalled grid only. */
  bots?: boolean;
  /** The bell's price alerts, sent from rxn.gg — on when not said. */
  prices?: boolean;
  /** Daily Call's question every morning (`/daily on`) — off when not said. */
  daily?: boolean;
}>;

export type ChatRecord = Readonly<{
  chatId: number;
  address: Address;
  linkedAt: number;
  prefs: Prefs;
  alerts: readonly Alert[];
  /** Positions already said to be near liquidation — by coin, the side said — until they are clear again. */
  warned: Readonly<Record<string, Side>>;
  /**
   * A code for another address — or, from the screen, other settings — waiting for the person to say «Switch» or «Apply»:
   * a link someone else sent never rebinds by itself. `id` — the request's own, on its buttons (none on older requests).
   */
  switchTo?: Readonly<{ id?: string; address: Address; until: number; signed?: boolean; zone?: string | null; at?: number; key?: string; kinds?: readonly string[] }> | null;
  /* ---- the Monitor; a record from before it has none of these ---- */
  /** The person's language, as Telegram last reported it. */
  lang?: Lang;
  /** The zone of the device that connected the chat (`Europe/Kyiv`), when rxn.gg said it. */
  zone?: string | null;
  /** Quiet hours: not said — the night in `zone`; null — off. */
  quiet?: QuietHours | null;
  /** Positions already told that funding runs against them — by coin, the side told — until it eases. */
  funded?: Readonly<Record<string, Side>>;
  /** Move watches (`/watch BTC 2% 15m`) and the state of each of their rules, by rule id. */
  moves?: readonly MoveWatch[];
  moveState?: Readonly<Record<string, RuleState>>;
  /** Calendar events already told, newest last. */
  told?: readonly string[];
  /** When the address's wallet signed this binding (rxn.gg, «Connect Telegram» with a signature); null — bound by a code alone. */
  signedAt?: number | null;
  /**
   * The hash of the one settings key of rxn.gg's notifications screen that speaks for this chat; null — none.
   * Every new binding sets it anew, so an earlier key — and any key once the chat is gone — sets nothing.
   */
  key?: string | null;
}>;

/**
 * What a «Connect Telegram» code carries: the address, the device's zone, whether the wallet signed for it — and, for a
 * signed one, when: a code signed before the owner of the address revoked the address's signed chats binds without its signature.
 */
export type CodeGrant = Readonly<{ address: Address; zone: string | null; signed: boolean; at?: number; key?: string }>;

/**
 * A settings key of rxn.gg's notifications screen, kept under the key's hash — the key itself only in the page
 * that asked for the link. While its code waits for Start, `chatId` is null; bound, it names the chat and the address it
 * was bound to: once the chat follows another address, the key sets nothing.
 */
export type KeyRecord = Readonly<{
  address: Address;
  chatId: number | null;
  /** The kinds the page chose (`engine/alerts-routes.ts`), applied when the chat is bound. */
  kinds: readonly string[];
  /**
   * Given for a link the address's wallet signed: such a key changes what its chat gets, while the chat's binding stays
   * signed. Without — a plain link, which proves nothing of the wallet — the key only reads how its chat stands.
   */
  signed?: boolean;
}>;

/** A bot's fill waiting for its next order (the pulse): the market, and since when. */
export type Pulse = Readonly<{ coin: string; dueSince: number }>;

/** A position as the last read saw it. */
export type PositionSnap = Readonly<{
  coin: string;
  side: Side;
  size: number;
  mark: number | null;
  liquidation: number | null;
  distance: number | null;
}>;

/**
 * A dex's cash as last read (`totalRawUsd`) and when: it moves with every fill — fees and realised PnL — and with funding,
 * not with the mark. A change means fills to look at, even when the positions look the same as before (opened and closed
 * between two reads, or closed and opened again).
 */
export type DexMark = Readonly<{
  raw: number | null;
  /** Funding its positions paid in all, when read — a move of the cash it explains is not a fill. */
  funding?: number | null;
  at: number;
  /** Times the cash moved and the fills read showed nothing on this dex yet — looked at again, a few times, before it moves on. */
  pending?: number;
}>;

/** An order as far as it was told: how much filled in all, at what average price, up to its latest fill's time. */
export type FillTold = Readonly<{ key: string; size: number; price: number; at: number }>;

/** What the bot knows of an address between reads. */
export type WatchRecord = Readonly<{
  address: Address;
  /** HIP-3 dexes where it held a position — read every time, with Hyperliquid's own perps. */
  dexes: readonly string[];
  positions: readonly PositionSnap[];
  checkedAt: number;
  sweptAt: number;
  /** Each dex's cash when last read (`''` — Hyperliquid's own). */
  marks: Readonly<Record<string, DexMark>>;
  /** Reads in a row a dex the address holds did not answer: past a few, its last positions are carried and the rest read. */
  fails?: Readonly<Record<string, number>>;
  /** The Guard's and a liquidation's orders already told of (`coin:oid`), newest last — a fill read twice is told once. */
  told: readonly string[];
  /** rxn.gg's notifications screen: the fills told, by order — kept apart, so they never push the Guard's out. */
  fillsTold?: readonly FillTold[];
  /** The Monitor: grids (by their key) whose last fill waits for its next order. */
  pulses?: Readonly<Record<string, Pulse>>;
}>;

/** The markets the bot has seen, by dex (`''` — Hyperliquid's own): a market not among them is a new listing. */
export type MarketRecord = Readonly<{
  listed: Readonly<Record<string, readonly string[]>>;
  /** The HIP-3 dexes Hyperliquid listed at the last read of the list, and when; null before the first. */
  dexes: readonly string[] | null;
  dexesAt: number;
  /** Every dex name Hyperliquid ever listed to the bot: only a name never seen is a new dex. */
  known: readonly string[];
  /** Dexes that appeared after the first list and whose markets are not read yet: all their markets are new. */
  fresh: readonly string[];
  /** When each dex's markets were last read (or tried) for listings. */
  readAt: Readonly<Record<string, number>>;
  /** The Monitor: the marks of the markets a move watch names, one a tick, the last hour and a bit. */
  marks?: Readonly<Record<string, readonly Mark[]>>;
  /** The Monitor: how often an account with a position is read now (`monitorPace`) — `/status` says it when slower than a minute. */
  paceMs?: number;
}>;

/** A dex's markets as a tick last read them — what commands answer from, without reading again. Kept apart, per dex. */
export type MarketSnapshot = Readonly<{ at: number; markets: readonly MarketCtx[] }>;

/** A button under a message: a link (rxn.gg, or the bot) or a callback the bot answers itself. Never a Mini App. */
export type Button = Readonly<{ text: string; url: string }> | Readonly<{ text: string; data: string }>;

export type OutMessage = Readonly<{
  chatId: number;
  /** Telegram HTML. */
  text: string;
  buttons: readonly (readonly Button[])[];
  /** When a send of it first failed on the way (a network error, Telegram's own 5xx): tried again until an hour has passed. */
  failedSince?: number;
  /** Sent without a sound: the person's quiet hours (the Monitor). */
  silent?: boolean;
  /** An answer in RXN's chat: the question it stands under. */
  replyTo?: number;
}>;

/** The builder watch: what it told of the builder's account, and what it read of DefiLlama's days. */
export type BuilderRecord = Readonly<{
  /** The builder's address all this is of; a record of another one is not read. */
  address?: Address;
  balance: BalanceWatch;
  /** The account's value at its last read (null — none read yet), when, and when a read was last tried. */
  value: number | null;
  /** The account's mode at that read, as `userAbstraction` names it (absent — not read yet). */
  mode?: string;
  readAt: number;
  triedAt: number;
  llama: LlamaWatch;
  /** Whether the account can be read at all: last read whole, and when «unread» was told (absent — kept before it). */
  unread?: ReadWatch;
}>;

/** A protocol's revenue on DefiLlama for a day, 7 and 30 days, as the weekly read found it; null — no figure. */
export type LadderFigures = Readonly<{ d1: number | null; d7: number | null; d30: number | null }>;

/** The weekly ladder line as it is read, on a Monday: DefiLlama's builders, then each one's figures. */
export type LadderRecord = Readonly<{
  monday: string;
  /** The builders of the tag, RXN among them; null — DefiLlama's list not read yet. */
  list: readonly Listed[] | null;
  listTriedAt: number;
  listTries: number;
  /** Protocols that carry the tag; RXN listed by DefiLlama, and without the tag. */
  tagged: number;
  listed: boolean;
  untagged: boolean;
  figures: Readonly<Record<string, LadderFigures>>;
  /** Reads of a builder's figures that failed, by slug: after a few it is left out, and the line says so. */
  tries: Readonly<Record<string, number>>;
  told: boolean;
}>;

/**
 * RXN's chat: what the bot learned of its admins — by id, from the registry; their names as Telegram last showed
 * them, so an account that takes a name like theirs is found — the rules it pinned, and whom it banned and who was let back.
 */
export type CommunityRecord = Readonly<{
  /** An admin's id → the names it last wrote under: its name as shown, and its username as `@name`. */
  adminNames: Readonly<Record<string, readonly string[]>>;
  /** The pinned rules' message, once pinned. */
  rulesMessageId: number | null;
  /** RXN's own channel's names (its title, `@name`) as its posts in the chat last showed them. */
  channelNames?: readonly string[];
  /** Whom the bot banned (a person's id, or a channel's): the chat, the names it showed then, when — the newest few hundred. */
  bans?: Readonly<Record<string, CommunityBan>>;
  /** Whom the operator or an admin let back, and under which names: those names are never banned again. */
  cleared?: Readonly<Record<string, readonly string[]>>;
}>;

export type CommunityBan = Readonly<{ chatId: number; names: readonly string[]; at: string }>;

/** Lines of the chat's journal kept: of moderation (bans, take-downs, pins), and of talk (answers, limits) apart. */
export const COMMUNITY_JOURNAL = 1_000;
export const COMMUNITY_TALK = 1_000;

/** Lines of talk — what was asked and answered: they go to their own list and never push a ban out of the journal. */
export const TALK_ACTIONS: ReadonlySet<string> = new Set(['answered', 'unknown', 'refused', 'filtered', 'limited']);

/** Which of the chat's journals a line goes to. */
export const journalOf = (action: string): 'moderation' | 'talk' => (TALK_ACTIONS.has(action) ? 'talk' : 'moderation');

/** One line of the chat's journal: what the bot did in RXN's chat or channel, to whom, when and why. */
export type CommunityNote = Readonly<{
  at: string;
  /** moderation: banned · ban-failed · unbanned · removed · suspect · pinned; talk: answered · unknown · refused · filtered · limited */
  action: string;
  chatId: number;
  /** The person's Telegram id (a number, never a name the account can change); null — none. */
  userId: number | null;
  /** The account's name as it showed, kept short — what the ban was for. */
  name?: string;
  why?: string;
}>;

export interface BotStore {
  /** Keeps a code that binds a chat to an address until `expiresAt` — with the device's zone and the wallet's signature, when given. */
  putCode(code: string, address: Address, expiresAt: number, grant?: Readonly<{ zone?: string | null; signed?: boolean; at?: number; key?: string }>): Promise<void>;
  /** What the code grants, once: a code taken is gone; an unknown or expired one is null. */
  takeCode(code: string, now: number): Promise<CodeGrant | null>;

  /** A settings key's record, under the key's hash, until `expiresAt`; written again, it lives on. */
  putKey(hash: string, record: KeyRecord, expiresAt: number): Promise<void>;
  /** The record of a key's hash; unknown or expired — null. */
  getKey(hash: string, now: number): Promise<KeyRecord | null>;
  /** A key taken back: its hash is forgotten. */
  deleteKey(hash: string): Promise<void>;

  /** Keeps the words the bot wrote for a wallet to sign (`signed.ts`), under their nonce, until `expiresAt`. */
  putAsk(ask: SignedAsk, expiresAt: number): Promise<void>;
  /** The words of a nonce, once: taken, they are gone, whatever the signature turns out to be; unknown or expired — null. */
  takeAsk(nonce: string, now: number): Promise<SignedAsk | null>;
  /** Marks that the address's owner revoked its signed chats now — kept a day, longer than any code or switch lives. */
  putRevoked(address: Address, at: number): Promise<void>;
  /** When the address's owner last revoked its signed chats, within the last day; null — not. */
  revokedAt(address: Address): Promise<number | null>;

  getChat(chatId: number): Promise<ChatRecord | null>;
  /**
   * Changes a chat as one step: `change` gets the chat as it is now (null — none) and returns it as it should be (null —
   * none), or the very object it got for «no change». An adapter makes this atomic — compare-and-set, tried again when
   * another writer came first — so `change` may run more than once and must decide from its input alone.
   */
  updateChat(chatId: number, change: (chat: ChatRecord | null) => ChatRecord | null): Promise<ChatRecord | null>;
  /** Every chat that follows an address. */
  chats(): Promise<readonly ChatRecord[]>;

  getWatch(address: Address): Promise<WatchRecord | null>;
  /** Many at once — a tick's addresses in a few round trips; in the order asked. */
  getWatches(addresses: readonly Address[]): Promise<readonly (WatchRecord | null)[]>;
  putWatch(watch: WatchRecord): Promise<void>;
  deleteWatch(address: Address): Promise<void>;

  getMarket(): Promise<MarketRecord | null>;
  putMarket(market: MarketRecord): Promise<void>;
  getSnapshot(dex: string): Promise<MarketSnapshot | null>;
  putSnapshot(dex: string, snapshot: MarketSnapshot): Promise<void>;

  /** The builder watch: its state, and the weekly ladder being read. */
  getBuilder(): Promise<BuilderRecord | null>;
  putBuilder(record: BuilderRecord): Promise<void>;
  getLadder(): Promise<LadderRecord | null>;
  putLadder(record: LadderRecord): Promise<void>;

  /** RXN's chat: its admins' names as last seen, and the rules pinned. */
  getCommunity(): Promise<CommunityRecord | null>;
  putCommunity(record: CommunityRecord): Promise<void>;
  /** When the person was first seen in the chat (joined or wrote): kept from the first time — `now` if never before. */
  firstSeen(chatId: number, userId: number, now: number): Promise<number>;
  /**
   * A line of the chat's journal — moderation and talk kept apart, the last thousand of each — and the last `limit`, newest
   * first: of one of them, or of both together.
   */
  note(line: CommunityNote): Promise<void>;
  notes(limit: number, journal?: 'moderation' | 'talk'): Promise<readonly CommunityNote[]>;

  /** Messages for Telegram, sent in order by the next ticks. */
  enqueue(messages: readonly OutMessage[]): Promise<void>;
  /** Up to `limit` waiting messages, oldest first — still in the queue: a send that broke off sends them again, never loses them. */
  peek(limit: number): Promise<readonly OutMessage[]>;
  /** Takes the first `count` messages off the queue — those a drain has dealt with. */
  drop(count: number): Promise<void>;

  /** Counts a hit of `cost` (1 when not said) for `key` in a window of `windowMs`: false — and not counted — when it would pass `limit`. */
  hit(key: string, limit: number, windowMs: number, now: number, cost?: number): Promise<boolean>;
  /** Takes a lock for `ttlMs` (a tick: one at a time): its token, or null when someone holds it. */
  lock(name: string, ttlMs: number, now: number): Promise<string | null>;
  /** Lets a lock go — only with the token it was taken with: a lock that expired and was taken by another stays theirs. */
  unlock(name: string, token: string): Promise<void>;
  /** Whether someone holds the lock now — a look, nothing taken. */
  locked(name: string, now: number): Promise<boolean>;
}
