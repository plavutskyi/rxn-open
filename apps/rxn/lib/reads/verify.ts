/**
 * The public check of a receipt: give the receipt an answer of RXN's reads carried (`receipt.ts`) — or the
 * whole answer with it — and the check says, in this order:
 *
 * 1. **The signature, always**: Ed25519 over the receipt's signed bytes (`signedBytesOf`) by the key it names, among the
 *    keys this server publishes (`receipt-key.ts`) — the active one and those it retired. A signature that does not
 *    hold, a key it does not know, or a key it revoked ends the check there: nothing is read.
 * 2. **The times** — read, served, checked, in that order, and the age the receipt says is the one between them — the
 *    reads' digest when the reads are given, and the answer's digest when the answer is. Any of the three that does not
 *    hold is the verdict itself — `mismatch`, with what did not hold in `mismatches` — and ends the check there: a true
 *    signature over a receipt that is not this answer's, or not these reads', proves nothing about them, and nothing is read.
 * 3. **The figure**: a record that never changes (`kind: 'fixed'` — a closed candle, a funding payment, a fill) is read
 *    again with its one question and compared: `same` or `differs`, or `gone` when Hyperliquid no longer answers it. A
 *    figure that moves (`'moving'` — a price, a book, a position) is read too and shown beside the receipt's, never
 *    compared: the answer says the price moves, the signature and the times were checked.
 *
 * The MCP servers' `verify_receipt` and the public REST's `POST /v1/verify` are this one function.
 *
 * - **One read, never more**: the question is rebuilt from the check's own fields (a market, an interval and a time, the
 *   address the answer was about), never sent as given — a receipt whose question is not its figure's is refused, and
 *   nothing else can be asked through it. Each door holds it to a limit per caller and a budget of Hyperliquid's weight
 *   of its own (`VERIFY_LIMITS`), counted inside the budget every read shares.
 * - **Now, not kept**: the door gives a reader that asks Hyperliquid, never the answers kept on the server.
 * - **A difference is the market**, not an error: a price, funding or a position moves; the same figure from the same
 *   question is what is compared, and its time is said beside it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { canonicalJson } from '../../engine/canonical-json.ts';
import { parseAccount, parseCandles, parseMarkets } from '../../engine/info.ts';
import { parseBook } from '../book/book.ts';
import { ReadError } from './error.ts';
import type { HlReader } from './hl.ts';
import { pct, round, usd } from './market.ts';
import { INTERVAL_MS, type ReadResult } from './read.ts';
import { at, digestOf, kindOf, readsDigestOf, RECEIPT_FORMAT, requestOf, signedBytesOf, type Form, type Pick } from './receipt.ts';
import type { ReceiptKeys } from './receipt-key.ts';
import { VERIFY_LIMITS } from './receipts.ts';
import type { JsonSchema } from './schema.ts';

export { VERIFY_LIMITS };

export const VERIFY_NAME = 'verify_receipt';

export function verifyInputs(): JsonSchema {
  return {
    type: 'object',
    properties: {
      receipt: { type: 'object', description: 'The `receipt` an answer of RXN carried, as it came.' },
      answer: { type: 'object', description: 'The whole answer, its receipt inside — to recount its digest too. Give it instead of the receipt, or with it.' },
    },
    additionalProperties: false,
  };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const COIN = /^[A-Za-z0-9@._-]{1,32}$|^[a-z0-9]{1,16}:[A-Za-z0-9@._-]{1,32}$/;
const USER = /^0x[0-9a-fA-F]{40}$/;
const PATH = /^[A-Za-z0-9_.[\]]{1,80}$/;
const FORMS: readonly Form[] = ['sig8', 'sig6', 'pct5', 'usd', 'raw'];
const FIELDS = ['price', 'mark', 'funding'] as const;
const PERIOD = INTERVAL_MS as Readonly<Record<string, number>>;

const refuse = (words: string): never => {
  throw new ReadError(`Not a receipt this check can read: ${words}`);
};

/** A check's pick, from what a caller sent — each field held to its form; anything else refused. */
function pickFrom(check: Record<string, unknown>, now: number): Pick {
  const coin = () => (typeof check.coin === 'string' && COIN.test(check.coin) ? check.coin : refuse('its market is not a market’s name.'));
  const user = () => (typeof check.user === 'string' && USER.test(check.user) ? check.user.toLowerCase() : refuse('its address is not an address.'));
  const past = () => (typeof check.time === 'number' && Number.isInteger(check.time) && check.time >= 0 && check.time <= now ? check.time : refuse('its record’s time is not one.'));
  switch (check.pick) {
    case 'market':
      return { pick: 'market', coin: coin(), field: (FIELDS as readonly unknown[]).includes(check.field) ? (check.field as (typeof FIELDS)[number]) : refuse('its field is not one of price, mark, funding.') };
    case 'book':
    case 'trades':
      return { pick: check.pick, coin: coin() };
    case 'candle': {
      const interval = typeof check.interval === 'string' && Object.hasOwn(PERIOD, check.interval) ? check.interval : refuse('its interval is not a candle’s.');
      const time = typeof check.time === 'number' && Number.isInteger(check.time) && check.time >= 0 && check.time <= now + PERIOD[interval]! ? check.time : refuse('its candle’s time is not one.');
      return { pick: 'candle', coin: coin(), interval, time };
    }
    case 'funding':
      return { pick: 'funding', coin: coin(), time: past() };
    case 'fill': {
      const tid = typeof check.tid === 'number' && Number.isSafeInteger(check.tid) && check.tid >= 0 ? check.tid : refuse('its fill’s id is not one.');
      return { pick: 'fill', user: user(), time: past(), tid };
    }
    case 'position':
      return { pick: 'position', user: user(), coin: coin() };
    case 'maintenance':
      return { pick: 'maintenance', user: user() };
    default:
      return refuse('its check reads nothing this check knows.');
  }
}

/** The figure a pick reads in Hyperliquid's answer, as Hyperliquid gives it; null — not in the answer. */
export function figureIn(pick: Pick, answer: unknown): number | null {
  switch (pick.pick) {
    case 'market': {
      const m = parseMarkets(answer)?.find((x) => x.coin === pick.coin);
      if (!m) return null;
      return pick.field === 'price' ? m.mid : pick.field === 'mark' ? m.mark : m.fundingHourly;
    }
    case 'book': {
      const book = parseBook(answer);
      const bid = book?.bids[0]?.price;
      const ask = book?.asks[0]?.price;
      return bid !== undefined && ask !== undefined ? (bid + ask) / 2 : null;
    }
    case 'trades': {
      if (!Array.isArray(answer)) return null;
      const trades = answer.map((t: { px?: unknown; time?: unknown }) => ({ price: Number(t?.px), time: Number(t?.time) })).filter((t) => Number.isFinite(t.price) && Number.isFinite(t.time));
      trades.sort((a, b) => b.time - a.time);
      return trades[0]?.price ?? null;
    }
    case 'candle':
      return parseCandles(answer)?.find((c) => c.time * 1000 === pick.time)?.close ?? null;
    case 'funding': {
      const row = Array.isArray(answer) ? answer.find((r: { coin?: unknown; time?: unknown }) => r?.coin === pick.coin && Number(r?.time) === pick.time) : undefined;
      const rate = Number((row as { fundingRate?: unknown } | undefined)?.fundingRate);
      return row && Number.isFinite(rate) ? rate : null;
    }
    case 'fill': {
      const fill = Array.isArray(answer) ? answer.find((f: { tid?: unknown; time?: unknown }) => Number(f?.tid) === pick.tid && Number(f?.time) === pick.time) : undefined;
      const px = Number((fill as { px?: unknown } | undefined)?.px);
      return fill && Number.isFinite(px) ? px : null;
    }
    case 'position': {
      const p = parseAccount(answer)?.positions.find((x) => x.coin === pick.coin);
      return p ? Math.abs(p.size) : 0;
    }
    case 'maintenance':
      return parseAccount(answer)?.crossMaintenance ?? null;
  }
}

/** A figure written as the answer writes it. */
export function formed(form: Form, value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  switch (form) {
    case 'sig8':
      return round(value, 8);
    case 'sig6':
      return round(value, 6);
    case 'pct5':
      return pct(value * 100, 5);
    case 'usd':
      return usd(value);
    case 'raw':
      return value;
  }
}

/** Two figures' difference without a float's tail. */
const minus = (a: number, b: number) => Number((a - b).toPrecision(12));

export type VerifyDeps = Readonly<{
  /** A reader that asks Hyperliquid now — never the server's kept answers — within the checks' own budget. */
  hl: HlReader;
  now: () => number;
  /** The public keys a receipt may be signed with: this server's own and those it retired. */
  keys: ReceiptKeys;
}>;

/** What a check concludes, in one word. */
export type Verdict = 'same' | 'differs' | 'gone' | 'moving' | 'nothing-to-check' | 'mismatch' | 'bad-signature' | 'unknown-key' | 'revoked-key' | 'unsigned';

/** What a `mismatch` names: the answer's digest, the reads' digest, the times. */
export type Mismatch = 'digest' | 'reads' | 'time';

const NOTE: Readonly<Record<Verdict, string>> = {
  same: 'A record that never changes — read again from Hyperliquid with the same question — is the same as the receipt says. The signature and the times were checked.',
  differs: 'A record that never changes reads differently from Hyperliquid now than the receipt says. The receipt is signed by this server, so this is the server’s error, not the market’s: tell RXN.',
  gone: 'Hyperliquid no longer answers this record (an account’s fills past its last 10,000, a candle past the history it keeps): nothing to compare. The signature and the times were checked.',
  moving: 'This figure moves by itself — a price, a book, a position, funding now — so it cannot be checked against Hyperliquid later: the signature and the times were checked, and the figure now is shown beside the receipt’s, not compared.',
  'nothing-to-check': 'This answer names no figure read from one question to Hyperliquid — RXN’s calendar, a skill, another source or the caller’s own figures — so there is nothing to read again: the signature and the times were checked.',
  mismatch: 'The signature holds, but the receipt is not of what came with it: the answer’s digest, the reads’ digest or the times do not agree with it (`mismatches` says which). Do not trust this answer. Nothing was read.',
  'bad-signature': 'The signature does not hold: this receipt was changed after it was signed, or was not signed by this key. Nothing was read.',
  'unknown-key': 'This receipt names a key this server does not publish: check it against the keys of the server that gave it. Nothing was read.',
  'revoked-key': 'This receipt is signed by a key this server has revoked: it is not the server’s word, whatever the signature. Nothing was read.',
  unsigned: 'This receipt carries no signature: nothing it says is the server’s word. Nothing was read.',
};

const iso = (value: unknown): number | null => (typeof value === 'string' && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null);

/**
 * A receipt checked: its signature always; its times, its reads' and its answer's digests; then its figure — a record
 * that never changes read again and compared, a figure that moves read and shown beside it, not compared.
 */
export async function verifyReceipt(deps: VerifyDeps, args: Readonly<Record<string, unknown>>): Promise<ReadResult> {
  const answer = isObject(args.answer) ? args.answer : null;
  const receipt = isObject(args.receipt) ? args.receipt : answer && isObject(answer.receipt) ? answer.receipt : null;
  if (!receipt) throw new ReadError('Give the receipt an answer of RXN carried (`receipt`), or the whole answer with it (`answer`).');
  if (receipt.format !== RECEIPT_FORMAT) refuse(`its format is not ${RECEIPT_FORMAT}.`);
  if (receipt.network !== deps.hl.network) throw new ReadError(`This receipt is of Hyperliquid ${String(receipt.network)}; this check reads ${deps.hl.network}.`);
  const tool = typeof receipt.tool === 'string' ? receipt.tool.slice(0, 40) : null;
  const now = deps.now();

  /* 1. The signature — whatever else the receipt says. */
  const key = typeof receipt.key === 'string' ? receipt.key.slice(0, 64) : null;
  const signature = typeof receipt.signature === 'string' ? receipt.signature : null;
  const said = key && signature ? deps.keys.verify(key, signedBytesOf(receipt), signature) : null;
  const signed = { valid: said === 'valid', key, known: said !== null && said !== 'unknown', revoked: said === 'revoked' };

  /* 2. The times, the reads, the answer. */
  const [readAt, servedAt] = [iso(receipt.readAt), iso(receipt.servedAt)];
  const fresh = isObject(receipt.fresh) ? receipt.fresh : {};
  const ageSays = typeof fresh.ageSeconds === 'number' ? fresh.ageSeconds : null;
  const time = {
    readAt: readAt === null ? null : new Date(readAt).toISOString(),
    servedAt: servedAt === null ? null : new Date(servedAt).toISOString(),
    checkedAt: new Date(now).toISOString(),
    /* Read, then served, then checked — a minute's leeway for clocks — and the age said is the one between the first two. */
    inOrder: readAt !== null && servedAt !== null && readAt <= servedAt && servedAt <= now + 60_000 && ageSays !== null && Math.abs(ageSays - (servedAt - readAt) / 1000) <= 0.1,
  };
  const digest = answer ? (() => {
    const ofAnswer = digestOf(answer);
    return { inReceipt: typeof receipt.digest === 'string' ? receipt.digest : null, ofAnswer, matches: ofAnswer === receipt.digest };
  })() : null;
  const reads = Array.isArray(receipt.reads) ? { listed: receipt.reads.length, matches: readsDigestOf(receipt.reads) === receipt.readsDigest } : null;
  const base = { tool, signature: signed, time, digest, reads };

  if (said !== 'valid') {
    const verdict: Verdict = said === null ? 'unsigned' : said === 'unknown' ? 'unknown-key' : said === 'revoked' ? 'revoked-key' : 'bad-signature';
    return { data: { ...base, verdict, checked: false, note: NOTE[verdict] } };
  }
  /* A true signature over a receipt that is not of this answer, these reads or these times: its own verdict, nothing read. */
  const mismatches: Mismatch[] = [...(digest && !digest.matches ? ['digest' as const] : []), ...(reads && !reads.matches ? ['reads' as const] : []), ...(!time.inOrder ? ['time' as const] : [])];
  if (mismatches.length > 0) return { data: { ...base, verdict: 'mismatch' satisfies Verdict, mismatches, checked: false, note: NOTE.mismatch } };
  if (receipt.check === null || receipt.check === undefined) return { data: { ...base, verdict: 'nothing-to-check', checked: false, note: NOTE['nothing-to-check'] } };

  /* 3. The figure: its question rebuilt from its own fields, never sent as given. */
  const raw = isObject(receipt.check) ? receipt.check : refuse('its check is not an object.');
  const pick = pickFrom(raw, now);
  const request = requestOf(pick);
  if (raw.request !== undefined && canonicalJson(raw.request ?? null) !== canonicalJson(request)) refuse('its question is not the one its figure stands on.');
  const path = raw.path === null ? null : typeof raw.path === 'string' && PATH.test(raw.path) ? raw.path : refuse('its path is not one.');
  const form = (FORMS as readonly unknown[]).includes(raw.form) ? (raw.form as Form) : refuse('its form is not one.');
  const value = typeof raw.value === 'number' && Number.isFinite(raw.value) ? raw.value : refuse('its figure is not a number.');
  /*
   * Fixed only where it can be — a funding payment, a fill, a candle closed by the time the answer was served — and the
   * signed receipt says so: a candle the server called closed that was not would read differently, and that is its error.
   */
  const kind = raw.kind === 'fixed' && kindOf(pick, servedAt ?? now) === 'fixed' ? 'fixed' : 'moving';
  const inAnswer = answer && path !== null ? at(answer, path) : undefined;

  /* The one read: the figure's own question, asked of Hyperliquid now. */
  const now2 = formed(form, figureIn(pick, await deps.hl.info(request)));
  const checkedAt = deps.now();
  const difference = now2 === null ? null : minus(now2, value);
  const verdict: Verdict = kind === 'moving' ? 'moving' : now2 === null ? 'gone' : difference === 0 ? 'same' : 'differs';
  return {
    data: {
      ...base,
      time: { ...time, checkedAt: new Date(checkedAt).toISOString() },
      verdict,
      checked: true,
      kind,
      ...(kind === 'fixed' && now2 !== null ? { same: difference === 0 } : {}),
      figure: {
        path,
        inReceipt: value,
        now: now2,
        difference,
        differencePct: difference === null || value === 0 ? null : pct((difference / Math.abs(value)) * 100, 4),
        ...(answer && path !== null ? { inAnswer: typeof inAnswer === 'number' ? inAnswer : null, receiptMatchesAnswer: inAnswer === value } : {}),
      },
      secondsBetween: readAt !== null ? Math.max(0, Math.round((checkedAt - readAt) / 100) / 10) : null,
      request,
      api: `${deps.hl.api}/info`,
      note: NOTE[verdict],
    },
  };
}
