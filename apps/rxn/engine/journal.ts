/**
 * The trade journal of a Hyperliquid account: every fill with Hyperliquid's
 * fee and Ryntra's, the hourly funding, the trades they add up to with each
 * trade's PnL, and the money that moved in and out — a deposit from Arc or a
 * withdrawal to it with its receipt.
 *
 * **One format with Ryntra's Flight Log** (its entry format). A
 * record here is a Flight Log entry: the same fields (why · rule · before ·
 * after · proof), the same domain and hash (SHA-256 over canonical JSON), the
 * same id, a receipt's moves chained by `prev` — plus `perps`, the record
 * itself. `entryIntact` of the Flight Log checks an entry from here as one of
 * its own (a test holds it). So when the Flight Log takes a person's records
 * these go to it as they are; until then the browser keeps them (the
 * journal's own store) and exports them in the Flight Log's export schema.
 *
 * **A receipt is a chain.** A deposit from Arc starts when the burn is mined
 * (its transaction on Arc), moves when Circle attests and its forwarder
 * delivers (the delivery's transaction), and closes when Hyperliquid's ledger
 * shows the credit (the ledger's hash and what arrived). A withdrawal starts
 * when Hyperliquid accepts the person's signed action and moves when the
 * ledger shows the money leaving. Each move is a new entry naming the one
 * before; nothing is rewritten.
 *
 * Fills are matched to a trade by the position Hyperliquid says each fill
 * started from: a trade opens from flat and closes back to it; a fill that
 * flips the side closes one trade and opens the next with the rest, its fees
 * split by size. A trade whose first fill is not from flat began before the
 * period read, and says so.
 *
 * Pure: no clock, no network, no store. Browser-safe: the hash is viem's
 * SHA-256, not `node:crypto`. Relative imports only: `node --test` imports
 * this module directly.
 */

import { sha256, stringToBytes } from "viem";

import { canonicalJson } from "./canonical-json.ts";
import { FLIGHT_LOG_EXPORT_SCHEMA, csvField } from "./flight-log.ts";
import type { OwnFunding } from "./funding.ts";
import type { PerpFill } from "./info.ts";
import { fillRecordOf, type FillRecord, type FundingRecord, type JournalTrade, type LedgerMove } from "./journal-trades.ts";

/* The trades and the fill and funding records live apart from the hashing (`journal-trades.ts`): the same names here. */
export { fillRecordOf, tradesOf } from "./journal-trades.ts";
export type { FillRecord, FundingRecord, JournalTrade, LedgerMove, TradeSource } from "./journal-trades.ts";

/** The Flight Log's entry domain — the same string, so an entry here hashes as one there (a test holds them equal). */
export const JOURNAL_ENTRY_DOMAIN = "ryntra:flight-log-entry:1.0.0";

export const JOURNAL_KINDS = ["perps.fill", "perps.funding", "perps.deposit", "perps.withdraw"] as const;
export type JournalKind = (typeof JOURNAL_KINDS)[number];
export type JournalEnvironment = "mainnet" | "stand";
type Hex = `0x${string}`;

/**
 * How the money crossed: Circle's route to and from Arc; Hyperliquid's own bridge (Arbitrum); HyperEVM, through
 * Hyperliquid's system address (the way USDC leaves for, and comes from, another network); another Hyperliquid account.
 */
export type TransferVia = "arc" | "arbitrum" | "evm" | "hyperliquid";
export type TransferState = "SIGNED" | "SENT" | "ATTESTED" | "DELIVERED" | "CREDITED" | "FAILED";

export type TransferRecord = Readonly<{
  type: "deposit" | "withdraw";
  via: TransferVia;
  /** What left the source, USDC with six places. */
  amount: string;
  /** The most the route may take (Circle's fee ceiling on a deposit, the forwarding fee on a withdrawal); null when unknown. */
  fee: string | null;
  /** What Hyperliquid's ledger shows arriving (a deposit) or leaving (a withdrawal); null until read. */
  credited: string | null;
  /** The burn on Arc. */
  arcTx: Hex | null;
  /** Circle's forwarder's delivery to Hyperliquid. */
  forwardTx: Hex | null;
  /** Hyperliquid's ledger record. */
  ledgerHash: Hex | null;
  /** The other Hyperliquid account, for money between accounts. */
  counterparty: string | null;
}>;

export type JournalRecord = FillRecord | FundingRecord | TransferRecord;

const NO_RULE = { id: null, tag: null, constitution: null, version: null } as const;

export type JournalEntry = Readonly<{
  /** `fl_` and 32 hex of the entry's own hash — the Flight Log's id. */
  id: string;
  environment: JournalEnvironment;
  /** The Hyperliquid account, lower case. */
  subject: string;
  kind: JournalKind;
  action: null;
  at: number;
  why: string;
  note: string | null;
  rule: typeof NO_RULE;
  before: Readonly<{ state: TransferState | null; balances: null }>;
  after: Readonly<{ state: TransferState | null; balances: null }>;
  proof: Readonly<{ operationId: null; transactionHash: Hex | null; block: null; receipt: string | null; digest: null }>;
  prev: Hex | null;
  hash: Hex;
  perps: JournalRecord;
}>;

type Unsealed = Omit<JournalEntry, "id" | "hash">;

/** sha256(domain + "\n" + canonicalJson(entry without id and hash)) — the Flight Log's `entryHash`. */
export function journalHash(entry: Unsealed): Hex {
  return sha256(stringToBytes(`${JOURNAL_ENTRY_DOMAIN}\n${canonicalJson(entry)}`));
}

function seal(entry: Unsealed): JournalEntry {
  const hash = journalHash(entry);
  return { ...entry, id: `fl_${hash.slice(2, 34)}`, hash };
}

/** Whether an entry still hashes to what it says — one kept in a browser can have been edited there. */
export function journalIntact(entry: JournalEntry): boolean {
  const { id, hash, ...rest } = entry;
  if (!rest || typeof rest !== "object" || !rest.perps) return false;
  try {
    const recomputed = journalHash(rest);
    return recomputed === hash && id === `fl_${hash.slice(2, 34)}`;
  } catch {
    return false;
  }
}

const ZERO_HASH = /^0x0+$/;
const HASH = /^0x[0-9a-f]{64}$/;
const txOf = (hash: string): Hex | null => {
  const lower = hash.toLowerCase();
  return HASH.test(lower) && !ZERO_HASH.test(lower) ? (lower as Hex) : null;
};

/** A dollar amount as a ledger writes it: six places. */
export const usdc6 = (value: number): string => (Math.round(value * 1e6) / 1e6).toFixed(6);

/** USDC's base units (six decimals) written exactly, six places. */
export function usdcOfUnits(units: bigint): string {
  const sign = units < 0n ? "-" : "";
  const abs = units < 0n ? -units : units;
  return `${sign}${abs / 1_000_000n}.${(abs % 1_000_000n).toString().padStart(6, "0")}`;
}

function entry(args: Readonly<{ environment: JournalEnvironment; subject: string; kind: JournalKind; at: number; why: string; note: string | null; perps: JournalRecord; tx: Hex | null; receipt?: string | null; before?: TransferState | null; after?: TransferState | null; prev?: Hex | null }>): JournalEntry {
  return seal({
    environment: args.environment,
    subject: args.subject.toLowerCase(),
    kind: args.kind,
    action: null,
    at: args.at,
    why: args.why,
    note: args.note,
    rule: NO_RULE,
    before: { state: args.before ?? null, balances: null },
    after: { state: args.after ?? null, balances: null },
    proof: { operationId: null, transactionHash: args.tx, block: null, receipt: args.receipt ?? null, digest: null },
    prev: args.prev ?? null,
    perps: args.perps,
  });
}

/* ------------------------------------------------------- the records -- */

export function fillEntry(subject: string, fill: PerpFill, environment: JournalEnvironment = "mainnet"): JournalEntry {
  return entry({
    environment,
    subject,
    kind: "perps.fill",
    at: fill.time,
    why: "the person's order on Hyperliquid",
    note: `${fill.direction || (fill.side === "buy" ? "Buy" : "Sell")} ${fill.size} ${fill.coin} at ${fill.price}`,
    tx: txOf(fill.hash),
    perps: fillRecordOf(fill),
  });
}

export function fundingEntry(subject: string, row: OwnFunding, environment: JournalEnvironment = "mainnet"): JournalEntry {
  return entry({
    environment,
    subject,
    kind: "perps.funding",
    at: row.time,
    why: "Hyperliquid's hourly funding",
    note: `${row.usdc < 0 ? "paid" : "received"} ${usdc6(Math.abs(row.usdc))} USDC on ${row.coin}`,
    tx: null,
    perps: { type: "funding", coin: row.coin, usdc: row.usdc, size: row.size, rate: row.rate },
  });
}

/* ------------------------------------------------------- the ledger -- */


/* Hyperliquid's system addresses — 0x20…0 and the token's index, 0x2222…2222 for HYPE: money to or from HyperEVM. */
const SYSTEM = /^0x(?:20{20}[0-9a-f]{19}|2{40})$/;

const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const lowerText = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value.toLowerCase() : null);

/**
 * USDC in and out of the account: Hyperliquid's bridge (`deposit`,
 * `withdraw`) and money between accounts (`send`, `internalTransfer`,
 * `spotTransfer` of USDC — Circle's forwarder credits a deposit from Arc this
 * way). Moves inside the account (spot ↔ perps), other tokens, vaults and
 * staking are not money in or out, and are left out.
 */
export function parseLedger(body: unknown, owner: string): readonly LedgerMove[] | null {
  if (!Array.isArray(body)) return null;
  const me = owner.toLowerCase();
  const out: LedgerMove[] = [];
  for (const raw of body) {
    const row = record(raw);
    const delta = record(row?.delta);
    const time = num(row?.time);
    if (!row || !delta || time === null) continue;
    const hash = typeof row.hash === "string" ? txOf(row.hash) : null;
    const type = delta.type;
    if (type === "deposit" || type === "withdraw") {
      const usdc = num(delta.usdc);
      if (usdc === null || usdc <= 0) continue;
      out.push({ time, hash, type, via: "arbitrum", usdc, fee: num(delta.fee), counterparty: null });
      continue;
    }
    /* Between accounts — another person's, or a master account and its sub-accounts. */
    const plain = type === "internalTransfer" || type === "subAccountTransfer";
    if (type !== "send" && type !== "spotTransfer" && !plain) continue;
    if (!plain && delta.token !== "USDC") continue;
    const usdc = num(plain ? delta.usdc : delta.amount);
    const from = lowerText(delta.user);
    const to = lowerText(delta.destination);
    if (usdc === null || usdc <= 0 || from === to) continue;
    if (to === me) out.push({ time, hash, type: "deposit", via: from && SYSTEM.test(from) ? "evm" : "hyperliquid", usdc, fee: null, counterparty: from });
    else if (from === me) out.push({ time, hash, type: "withdraw", via: to && SYSTEM.test(to) ? "evm" : "hyperliquid", usdc, fee: num(delta.fee), counterparty: to });
  }
  return out.sort((a, b) => a.time - b.time);
}

/** The ledger's moves kept as entries of their own: a receipt that waits can be matched against them without reading again. */
export function ledgerMovesOf(entries: readonly JournalEntry[]): readonly LedgerMove[] {
  const out: LedgerMove[] = [];
  for (const e of entries) {
    const p = e.perps;
    if ((p.type !== "deposit" && p.type !== "withdraw") || e.proof.receipt !== null || !p.ledgerHash || p.via === "arc") continue;
    const usdc = Number(p.credited ?? p.amount);
    if (!Number.isFinite(usdc)) continue;
    out.push({ time: e.at, hash: p.ledgerHash, type: p.type, via: p.via, usdc, fee: p.fee === null ? null : Number(p.fee), counterparty: p.counterparty });
  }
  return out.sort((a, b) => a.time - b.time);
}

/** A move only the ledger knows: made from another page, or before this browser kept receipts. */
export function ledgerEntry(subject: string, move: LedgerMove, environment: JournalEnvironment = "mainnet"): JournalEntry {
  const state: TransferState = move.type === "deposit" ? "CREDITED" : "SENT";
  return entry({
    environment,
    subject,
    kind: move.type === "deposit" ? "perps.deposit" : "perps.withdraw",
    at: move.time,
    why: move.type === "deposit" ? "money into the account" : "money out of the account",
    note: `${move.type === "deposit" ? "in" : "out"}: ${usdc6(move.usdc)} USDC ${move.via === "arbitrum" ? "through Hyperliquid's bridge" : move.via === "evm" ? (move.type === "deposit" ? "from HyperEVM" : "to HyperEVM") : move.type === "deposit" ? "from another Hyperliquid account" : "to another Hyperliquid account"}`,
    tx: move.hash,
    after: state,
    perps: { type: move.type, via: move.via, amount: usdc6(move.usdc), fee: move.fee === null ? null : usdc6(move.fee), credited: usdc6(move.usdc), arcTx: null, forwardTx: null, ledgerHash: move.hash, counterparty: move.counterparty },
  });
}

/* --------------------------------------------------- the receipts -- */

/** A receipt's own reference, the same on every move: from the account, the kind, the moment and the amount it started with. */
export function receiptRef(subject: string, kind: "perps.deposit" | "perps.withdraw", at: number, amount: string, arcTx: string | null): string {
  const digest = sha256(stringToBytes(`${JOURNAL_ENTRY_DOMAIN}:receipt\n${canonicalJson({ subject: subject.toLowerCase(), kind, at, amount, arcTx: arcTx?.toLowerCase() ?? null })}`));
  return `ptr_${digest.slice(2, 34)}`;
}

/** A deposit from Arc, the moment its burn is mined: amount and the most Circle may take, the burn's transaction. */
export function depositSent(args: Readonly<{ subject: string; arcTx: string; amount: string; fee: string | null; at: number; environment?: JournalEnvironment }>): JournalEntry {
  const arcTx = txOf(args.arcTx);
  if (!arcTx) throw new Error("A deposit is recorded by its transaction on Arc.");
  return entry({
    environment: args.environment ?? "mainnet",
    subject: args.subject,
    kind: "perps.deposit",
    at: args.at,
    why: "the person's deposit from Arc",
    note: `sent ${args.amount} USDC from Arc`,
    tx: arcTx,
    receipt: receiptRef(args.subject, "perps.deposit", args.at, args.amount, arcTx),
    after: "SENT",
    perps: { type: "deposit", via: "arc", amount: args.amount, fee: args.fee, credited: null, arcTx, forwardTx: null, ledgerHash: null, counterparty: null },
  });
}

/** A withdrawal to Arc, the moment Hyperliquid accepts the person's signed action. */
export function withdrawSigned(args: Readonly<{ subject: string; amount: string; fee: string | null; at: number; environment?: JournalEnvironment }>): JournalEntry {
  return entry({
    environment: args.environment ?? "mainnet",
    subject: args.subject,
    kind: "perps.withdraw",
    at: args.at,
    why: "the person's withdrawal to Arc",
    note: `asked Hyperliquid to send ${args.amount} USDC to Arc`,
    tx: null,
    receipt: receiptRef(args.subject, "perps.withdraw", args.at, args.amount, null),
    after: "SIGNED",
    perps: { type: "withdraw", via: "arc", amount: args.amount, fee: args.fee, credited: null, arcTx: null, forwardTx: null, ledgerHash: null, counterparty: null },
  });
}

const NOTES: Readonly<Record<TransferState, string>> = {
  SIGNED: "signed",
  SENT: "sent",
  ATTESTED: "Circle attested the transfer",
  DELIVERED: "Circle's forwarder delivered it to Hyperliquid",
  CREDITED: "Hyperliquid credited the account",
  FAILED: "Circle's forwarder could not deliver it",
};

/** The receipt's next move: a new entry naming the one before. */
export function nextMove(previous: JournalEntry, state: TransferState, at: number, patch: Partial<Pick<TransferRecord, "credited" | "forwardTx" | "ledgerHash">> = {}, said: string | null = null): JournalEntry {
  if (previous.perps.type !== "deposit" && previous.perps.type !== "withdraw") throw new Error("Only a transfer moves.");
  const perps: TransferRecord = { ...previous.perps, ...patch };
  const tx = patch.ledgerHash ?? patch.forwardTx ?? previous.proof.transactionHash;
  const note = said ?? (previous.perps.type === "withdraw" && state === "SENT" ? `Hyperliquid sent ${perps.credited ?? perps.amount} USDC toward Arc` : NOTES[state]);
  return entry({
    environment: previous.environment,
    subject: previous.subject,
    kind: previous.kind,
    at,
    why: previous.why,
    note,
    tx,
    receipt: previous.proof.receipt,
    before: previous.after.state,
    after: state,
    prev: previous.hash,
    perps,
  });
}

/* How far a receipt has got: an end over a step, a later step over an earlier one. */
const STATE_RANK: Readonly<Record<TransferState, number>> = { SIGNED: 0, SENT: 1, ATTESTED: 2, DELIVERED: 3, CREDITED: 4, FAILED: 4 };

/** Each receipt's latest move: the entry no other entry of the receipt names as `prev`. */
export function receiptHeads(entries: readonly JournalEntry[]): readonly JournalEntry[] {
  const chained = entries.filter((e) => e.proof.receipt !== null && (e.kind === "perps.deposit" || e.kind === "perps.withdraw"));
  const named = new Set(chained.map((e) => e.prev).filter((p): p is Hex => p !== null));
  const heads = new Map<string, JournalEntry>();
  const rank = (e: JournalEntry) => STATE_RANK[e.after.state ?? "SIGNED"];
  for (const e of chained) {
    if (named.has(e.hash)) continue;
    const kept = heads.get(e.proof.receipt as string);
    /* Two heads of one receipt (two tabs moved it at once): the one further along speaks, then the later. */
    if (!kept || rank(e) > rank(kept) || (rank(e) === rank(kept) && (e.at > kept.at || (e.at === kept.at && e.id > kept.id)))) heads.set(e.proof.receipt as string, e);
  }
  return [...heads.values()];
}

/** A receipt with nothing left to follow: a deposit credited or failed, a withdrawal that left Hyperliquid. */
export const receiptDone = (head: JournalEntry): boolean =>
  head.after.state === "CREDITED" || head.after.state === "FAILED" || (head.perps.type === "withdraw" && head.after.state === "SENT");

/** Every move of one receipt, oldest first. */
export function receiptMoves(entries: readonly JournalEntry[], receipt: string): readonly JournalEntry[] {
  const moves = entries.filter((e) => e.proof.receipt === receipt);
  const byHash = new Map(moves.map((e) => [e.hash, e]));
  const depth = (e: JournalEntry) => {
    let steps = 0;
    const seen = new Set<string>();
    for (let p = e.prev; p !== null && byHash.has(p) && !seen.has(p); p = (byHash.get(p) as JournalEntry).prev) {
      seen.add(p);
      steps += 1;
    }
    return steps;
  };
  return [...moves].sort((a, b) => depth(a) - depth(b) || a.at - b.at);
}

/** The ledger records a receipt has claimed: they are that receipt's, not money of their own. */
export function claimedLedger(entries: readonly JournalEntry[]): ReadonlySet<string> {
  const claimed = new Set<string>();
  /* By each receipt's latest move only: a move two tabs made apart never claims two records for one receipt. */
  for (const e of receiptHeads(entries)) {
    if ((e.perps.type === "deposit" || e.perps.type === "withdraw") && e.perps.ledgerHash) claimed.add(e.perps.ledgerHash);
  }
  return claimed;
}

/** What the journal shows as money in and out: each receipt by its latest move, and the ledger's records no receipt claims. */
export function transferRows(entries: readonly JournalEntry[], known: readonly JournalEntry[] = entries): readonly JournalEntry[] {
  const claimed = claimedLedger(known);
  const alone = entries.filter((e) => (e.perps.type === "deposit" || e.perps.type === "withdraw") && e.proof.receipt === null && !(e.perps.ledgerHash && claimed.has(e.perps.ledgerHash)));
  return [...receiptHeads(entries), ...alone].sort((a, b) => b.at - a.at);
}

/** Where Circle says a deposit is (`/api/arc-perps?op=deposit`). */
export type DepositLook = Readonly<{ state: "PENDING" | "ATTESTED" | "DELIVERED" | "FAILED" | "UNKNOWN"; forwardTx: string | null }>;

/** A credit lands within this after the burn — Arc attests in about a second, Circle forwards in minutes; a day is generous. */
export const DEPOSIT_MATCH_MS = 24 * 3_600_000;
/** A withdrawal shows on the ledger within seconds of the answer; an hour is generous. */
export const WITHDRAW_MATCH_MS = 3_600_000;
const EPSILON = 0.000_001;
/* A receipt started here is stamped in Hyperliquid's time as well as the page knows it: a few minutes' slack either way. */
export const CLOCK_SLACK_MS = 5 * 60_000;

/**
 * A receipt the ledger can no longer answer: a deposit a day after it began, a withdrawal an hour after — past the time
 * a credit is matched in. It stays as it was last seen, and is not read for again.
 */
export function receiptLapsed(head: JournalEntry, began: number, now: number): boolean {
  if (receiptDone(head)) return false;
  return now - began > (head.perps.type === "withdraw" ? WITHDRAW_MATCH_MS : DEPOSIT_MATCH_MS) + CLOCK_SLACK_MS;
}

/**
 * Moves the receipts on: Circle's word for a deposit, then Hyperliquid's
 * ledger for the credit (an amount between what was sent less the fee ceiling
 * and what was sent, after the burn); a withdrawal's money leaving (the amount
 * asked for, give or take its fee). Each ledger record answers one receipt;
 * the records no receipt claims stand on their own in the journal.
 */
export function reconcile(args: Readonly<{ entries: readonly JournalEntry[]; ledger: readonly LedgerMove[]; looks: ReadonlyMap<string, DepositLook>; now: number }>): Readonly<{ next: readonly JournalEntry[]; claimed: ReadonlySet<string> }> {
  const claimed = new Set<string>(claimedLedger(args.entries));
  const next: JournalEntry[] = [];
  const firstAt = (head: JournalEntry) => receiptMoves(args.entries, head.proof.receipt as string)[0]?.at ?? head.at;
  /* The oldest receipt first, by when it began — not by its latest move. */
  const heads = [...receiptHeads(args.entries)].sort((a, b) => firstAt(a) - firstAt(b));
  for (const start of heads) {
    let head = start;
    const perps = head.perps as TransferRecord;
    const state = head.after.state;
    if (state === "CREDITED" || state === "FAILED") continue;
    const began = firstAt(head);
    if (perps.type === "deposit" && perps.arcTx) {
      const look = args.looks.get(perps.arcTx);
      if (look?.state === "FAILED") {
        next.push(nextMove(head, "FAILED", args.now));
        continue;
      }
      const amount = Number(perps.amount);
      const ceiling = perps.fee === null ? amount : Number(perps.fee);
      /* Only once Circle says it delivered, only money from HyperEVM or another account (never Hyperliquid's own bridge),
         after the burn, the oldest receipt first: a credit of a like amount from elsewhere is not taken for it. */
      const delivered = look?.state === "DELIVERED" || state === "DELIVERED";
      const fits = (m: LedgerMove) => m.type === "deposit" && m.via !== "arbitrum" && m.hash !== null && !claimed.has(m.hash) && m.time >= began - CLOCK_SLACK_MS && m.time <= began + DEPOSIT_MATCH_MS && m.usdc <= amount + EPSILON && m.usdc >= amount - ceiling - EPSILON;
      /* Money from HyperEVM first — the way Circle's forwarder lands; another account's only when none is there. */
      const credit = delivered ? (args.ledger.find((m) => m.via === "evm" && fits(m)) ?? args.ledger.find(fits)) : undefined;
      /* A move is stamped when it happened where that is known — the ledger's credit, and Circle's steps no later than
         it — else when it was seen; never before the move it follows. */
      const seenAt = Math.max(credit ? credit.time : args.now, head.at);
      /* Past its day a receipt moves only with its credit: Circle's word alone would stamp an old deposit as today's. */
      if (!credit && args.now - began > DEPOSIT_MATCH_MS + CLOCK_SLACK_MS) continue;
      if (look?.state === "ATTESTED" && state === "SENT") {
        head = nextMove(head, "ATTESTED", seenAt);
        next.push(head);
      }
      if (look?.state === "DELIVERED" && (head.after.state === "SENT" || head.after.state === "ATTESTED")) {
        head = nextMove(head, "DELIVERED", seenAt, { forwardTx: look.forwardTx && txOf(look.forwardTx) ? (look.forwardTx.toLowerCase() as Hex) : null });
        next.push(head);
      }
      if (credit) {
        claimed.add(credit.hash as string);
        next.push(nextMove(head, "CREDITED", seenAt, { credited: usdc6(credit.usdc), ledgerHash: credit.hash }));
      }
      continue;
    }
    if (perps.type === "withdraw" && state === "SIGNED") {
      const amount = Number(perps.amount);
      const fee = perps.fee === null ? 0 : Number(perps.fee);
      const out = args.ledger.find((m) => m.type === "withdraw" && m.via !== "arbitrum" && m.hash !== null && !claimed.has(m.hash) && m.time >= began - CLOCK_SLACK_MS && m.time <= began + WITHDRAW_MATCH_MS && m.usdc <= amount + EPSILON && m.usdc >= amount - fee - EPSILON);
      if (out) {
        claimed.add(out.hash as string);
        next.push(nextMove(head, "SENT", Math.max(out.time, head.at), { credited: usdc6(out.usdc), ledgerHash: out.hash }));
      }
    }
  }
  return { next, claimed };
}

/* ------------------------------------------------------- the totals -- */

export type JournalTotals = Readonly<{
  realized: number;
  feeHyperliquid: number;
  feeRyntra: number;
  funding: number;
  /** Realized less both fees, with funding. */
  net: number;
  fills: number;
  /** Trades closed in the period, and how many of them made money. */
  closed: number;
  won: number;
}>;

export function journalTotals(entries: readonly JournalEntry[], trades: readonly JournalTrade[], since: number): JournalTotals {
  let realized = 0;
  let feeHyperliquid = 0;
  let feeRyntra = 0;
  let funding = 0;
  let fills = 0;
  for (const e of entries) {
    if (e.at < since) continue;
    if (e.perps.type === "fill") {
      fills += 1;
      realized += e.perps.closedPnl;
      feeHyperliquid += e.perps.feeHyperliquid;
      feeRyntra += e.perps.feeRyntra;
    } else if (e.perps.type === "funding") funding += e.perps.usdc;
  }
  const closed = trades.filter((t) => t.closedAt !== null && t.closedAt >= since);
  return { realized, feeHyperliquid, feeRyntra, funding, net: realized - feeHyperliquid - feeRyntra + funding, fills, closed: closed.length, won: closed.filter((t) => t.net > 0).length };
}

/* ------------------------------------------------------- the periods -- */

export const JOURNAL_PERIODS = ["7d", "30d", "90d", "365d"] as const;
export type JournalPeriod = (typeof JOURNAL_PERIODS)[number];
export const isJournalPeriod = (value: unknown): value is JournalPeriod => typeof value === "string" && (JOURNAL_PERIODS as readonly string[]).includes(value);
const DAY_MS = 86_400_000;
export const periodSince = (period: JournalPeriod, now: number): number => now - Number.parseInt(period, 10) * DAY_MS;

/**
 * What a record is, whatever words it carries: a fill by its market, trade, order and moment, a funding payment by its
 * market and hour, the ledger's own record by its hash; a receipt's move by its entry. So a fill kept under an older
 * wording is the same fill read again, never a second one.
 */
export function recordKey(e: JournalEntry): string {
  const p = e.perps;
  if (p.type === "fill") return `fill:${p.coin}:${p.tradeId}:${p.orderId}:${e.at}`;
  if (p.type === "funding") return `funding:${p.coin}:${e.at}`;
  if (e.proof.receipt === null && p.ledgerHash) return `ledger:${p.ledgerHash}:${p.type}`;
  return e.id;
}

/** Two readings of the same records counted once, the later reading kept; newest first. */
export function mergeEntries(kept: readonly JournalEntry[], incoming: readonly JournalEntry[]): readonly JournalEntry[] {
  const byKey = new Map<string, JournalEntry>();
  for (const e of [...kept, ...incoming]) byKey.set(recordKey(e), e);
  return [...byKey.values()].sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
}

/* ---------------------------------------------------- what was read -- */

export type Stream = "fills" | "funding" | "ledger";
export const STREAMS: readonly Stream[] = ["fills", "funding", "ledger"];
/** A stretch of time read whole. */
export type Stretch = Readonly<{ from: number; to: number }>;
export type Covers = Readonly<Record<Stream, readonly Stretch[]>>;
export const NO_COVERS: Covers = { fills: [], funding: [], ledger: [] };
/* Beyond this many separate stretches the oldest go: a gap is read again, never claimed. */
const STRETCHES = 24;

/** Stretches that meet are one; the rest stay apart, oldest first. */
export function joinStretches(...lists: readonly (readonly Stretch[])[]): readonly Stretch[] {
  const all = lists.flat().filter((s) => Number.isFinite(s.from) && Number.isFinite(s.to) && s.from <= s.to).sort((a, b) => a.from - b.from);
  const out: Stretch[] = [];
  for (const s of all) {
    const last = out.at(-1);
    if (last && s.from <= last.to) out[out.length - 1] = { from: last.from, to: Math.max(last.to, s.to) };
    else out.push({ from: s.from, to: s.to });
  }
  return out.slice(-STRETCHES);
}

export function cleanCovers(value: unknown): Covers {
  const kept = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const out = { ...NO_COVERS } as Record<Stream, readonly Stretch[]>;
  for (const stream of STREAMS) {
    const list = Array.isArray(kept[stream]) ? (kept[stream] as unknown[]) : [];
    out[stream] = joinStretches(list.filter((s): s is Stretch => Boolean(s) && typeof (s as Stretch).from === "number" && typeof (s as Stretch).to === "number"));
  }
  return out;
}

export const joinCovers = (a: Covers, b: Covers): Covers => ({ fills: joinStretches(a.fills, b.fills), funding: joinStretches(a.funding, b.funding), ledger: joinStretches(a.ledger, b.ledger) });

/* A new reading starts a little before what was read ended: a record stamped a moment late is not lost. */
const OVERLAP_MS = 5 * 60_000;

/**
 * What of the period [since, end] is still to read: the gaps between the stretches read, oldest first; the newest
 * edge a little before where it ended. `edge` — the gap at the newest end, the only one a whole period never lacks.
 */
export function gapsOf(stretches: readonly Stretch[], since: number, end: number): readonly Readonly<{ from: number; to: number; edge: boolean }>[] {
  const out: { from: number; to: number; edge: boolean }[] = [];
  let at = since;
  for (const s of stretches) {
    if (s.to < at) continue;
    if (s.from > at) out.push({ from: at, to: Math.min(s.from, end), edge: false });
    at = Math.max(at, s.to);
    if (at >= end) break;
  }
  const covered = at > since;
  if (at < end || covered) out.push({ from: covered ? Math.max(since, at - OVERLAP_MS) : since, to: end, edge: covered });
  return out.filter((g) => g.to > g.from || g.edge);
}

/** Whether the whole period up to its newest edge was read: the journal then shows it as complete. */
export const wholePeriod = (covers: Covers, since: number, end: number): boolean => STREAMS.every((stream) => gapsOf(covers[stream], since, end).every((g) => g.edge));

/* ------------------------------------------------------- the exports -- */

export const JOURNAL_CSV_COLUMNS = [
  "time",
  "type",
  "market",
  "direction",
  "size",
  "price",
  "entry_price",
  "exit_price",
  "value_usdc",
  "fee_hyperliquid_usdc",
  "fee_ryntra_usdc",
  "funding_usdc",
  "closed_pnl_usdc",
  "net_pnl_usdc",
  "trade",
  "state",
  "amount_usdc",
  "credited_usdc",
  "fee_transfer_usdc",
  "order_id",
  "trade_id",
  "transaction",
  "arc_transaction",
  "receipt",
  "entry_id",
] as const;

/** A number as a spreadsheet takes it: a point, no exponent, no trailing zeros. */
export function decimal(value: number | null, places = 6): string {
  if (value === null || !Number.isFinite(value)) return "";
  const text = value.toFixed(places).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return text === "-0" ? "0" : text;
}

const iso = (ms: number) => new Date(ms).toISOString();

/* A plain number stays a number in a spreadsheet — a loss is not text; anything else goes through the Flight Log's
   field, which defuses what a spreadsheet would run. */
const NUMBER = /^-?\d+(?:\.\d+)?$/;
const cell = (value: unknown): string => (typeof value === "string" && NUMBER.test(value) ? `"${value}"` : csvField(value));

/**
 * One CSV (RFC 4180, every field quoted, a would-be formula defused by the
 * Flight Log's `csvField`, a plain number left a number) of the period: each fill and funding payment, each transfer
 * once (a receipt by its latest move) in time order, then a row per trade with its sums — the trade's number ties its
 * fills to it.
 */
export function journalCsv(entries: readonly JournalEntry[], trades: readonly JournalTrade[], known: readonly JournalEntry[] = entries): string {
  /* Money in and out once each: a receipt by its latest move, the ledger's own records only where no receipt claims them. */
  const transfers = new Set(transferRows(entries, known).map((e) => e.id));
  const ordered = [...entries].filter((e) => e.perps.type === "fill" || e.perps.type === "funding" || transfers.has(e.id)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const numbered = [...trades].sort((a, b) => a.openedAt - b.openedAt || (a.id < b.id ? -1 : 1));
  /* A fill that flips the side belongs to the trade it closes and the one it opens. */
  const tradeOf = new Map<string, number[]>();
  numbered.forEach((t, i) => t.entries.forEach((id) => tradeOf.set(id, [...(tradeOf.get(id) ?? []), i + 1])));
  const lines = [JOURNAL_CSV_COLUMNS.map(csvField).join(",")];
  const row = (cells: Readonly<Partial<Record<(typeof JOURNAL_CSV_COLUMNS)[number], string | number | null>>>) => lines.push(JOURNAL_CSV_COLUMNS.map((c) => cell(cells[c] ?? "")).join(","));
  for (const e of ordered) {
    const p = e.perps;
    if (p.type === "fill") {
      row({
        time: iso(e.at),
        type: "fill",
        market: p.coin,
        direction: p.direction,
        size: decimal(p.size, 8),
        price: decimal(p.price, 8),
        value_usdc: decimal(p.size * p.price),
        fee_hyperliquid_usdc: decimal(p.feeHyperliquid),
        fee_ryntra_usdc: decimal(p.feeRyntra),
        closed_pnl_usdc: decimal(p.closedPnl),
        trade: tradeOf.get(e.id)?.join(";") ?? "",
        order_id: p.orderId,
        trade_id: p.tradeId,
        transaction: e.proof.transactionHash,
        entry_id: e.id,
      });
    } else if (p.type === "funding") {
      row({ time: iso(e.at), type: "funding", market: p.coin, size: decimal(p.size, 8), funding_usdc: decimal(p.usdc), entry_id: e.id });
    } else {
      row({
        time: iso(e.at),
        type: p.type,
        direction: `${p.type === "deposit" ? "from" : "to"} ${p.via}`,
        state: e.after.state,
        amount_usdc: p.amount,
        credited_usdc: p.credited,
        fee_transfer_usdc: p.fee,
        transaction: p.ledgerHash ?? p.forwardTx,
        arc_transaction: p.arcTx,
        receipt: e.proof.receipt,
        entry_id: e.id,
      });
    }
  }
  numbered.forEach((t, i) =>
    row({
      time: iso(t.closedAt ?? t.openedAt),
      type: "trade",
      market: t.coin,
      direction: `${t.side}${t.closedAt === null ? " (open)" : ""}${t.partial ? " (opened before the period)" : ""}`,
      size: decimal(t.size, 8),
      entry_price: decimal(t.entryPrice, 8),
      exit_price: decimal(t.exitPrice, 8),
      fee_hyperliquid_usdc: decimal(t.feeHyperliquid),
      fee_ryntra_usdc: decimal(t.feeRyntra),
      funding_usdc: decimal(t.funding),
      closed_pnl_usdc: decimal(t.closedPnl),
      net_pnl_usdc: decimal(t.net),
      trade: i + 1,
    }),
  );
  return `${lines.join("\r\n")}\r\n`;
}

/** The journal in the Flight Log's export schema: the entries in the order they happened, numbered, each with its hash. */
export function flightLogExport(environment: JournalEnvironment, subject: string, entries: readonly JournalEntry[]) {
  /* Moves of one receipt stamped with one moment stay in the order of their chain. */
  const byHash = new Map(entries.map((e) => [e.hash, e]));
  const depth = (e: JournalEntry) => {
    let steps = 0;
    for (let p = e.prev; p !== null && byHash.has(p) && steps <= entries.length; p = (byHash.get(p) as JournalEntry).prev) steps += 1;
    return steps;
  };
  const ordered = [...entries].sort((a, b) => a.at - b.at || depth(a) - depth(b) || (a.id < b.id ? -1 : 1));
  return { schema: FLIGHT_LOG_EXPORT_SCHEMA, environment, subject: subject.toLowerCase(), entries: ordered.map((e, i) => ({ ...e, seq: i + 1 })) };
}
