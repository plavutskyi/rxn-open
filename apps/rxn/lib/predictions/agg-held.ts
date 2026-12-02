/**
 * What a step the guard held back was, in a few public words — so a refusal can be read by the people who keep the
 * guard, and the step either taught to it or left refused on purpose.
 *
 * A step is a request to sign. What is said of it here is only what anyone can read on its network or in the venue's
 * own contracts: its kind, venue and chain, the contract and the call it names, the spender and the amount it asks for,
 * the names of a typed message's fields, an order's figures. Never a signature, a token, a key, a balance, or the wallet's own address —
 * an address equal to the signer's is written `self`.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { SignRequest } from './agg-custody.ts';

export type Held = Readonly<Record<string, string | number>>;

const EVM = /^0x[0-9a-fA-F]{40}$/;
const WORD = /^[A-Za-z0-9_:. -]{1,64}$/;
const HEX = /^0x[0-9a-fA-F]*$/;

const word = (v: unknown): string | null => (typeof v === 'string' && WORD.test(v) ? v : null);
const whose = (address: unknown, signer: string): string | null =>
  typeof address === 'string' && EVM.test(address) ? (address.toLowerCase() === signer.toLowerCase() ? 'self' : address.toLowerCase()) : null;
/** A 32-byte word of calldata as an address, or null. */
const wordAddress = (data: string, index: number): string | null => {
  const w = data.slice(10 + index * 64, 10 + (index + 1) * 64);
  return w.length === 64 && /^0{24}/.test(w) ? `0x${w.slice(24)}` : null;
};
/** A 32-byte word of calldata as a number in words: `max` for the largest, else its decimal digits (at most 40). */
const wordAmount = (data: string, index: number): string | null => {
  const w = data.slice(10 + index * 64, 10 + (index + 1) * 64);
  if (w.length !== 64) return null;
  if (/^f{64}$/i.test(w)) return 'max';
  try {
    return BigInt(`0x${w}`).toString().slice(0, 40);
  } catch {
    return null;
  }
};

const SELECTORS: Readonly<Record<string, string>> = {
  '0x095ea7b3': 'approve',
  '0xa9059cbb': 'transfer',
  '0x23b872dd': 'transferFrom',
  '0xa22cb465': 'setApprovalForAll',
  '0xd505accf': 'permit',
  '0x6a761202': 'execTransaction',
  '0x62355638': 'wrap',
  '0x8cc7104f': 'unwrap',
};

/** How many calls of a batch are written down, each on a line of its own. */
const CALLS = 24;

/** The step, said for the record. `why` is the guard's own reason. */
export function heldOf(req: SignRequest, why: string): Held {
  const out: Record<string, string | number> = { why: word(why) ?? 'unknown', type: req.type, venue: word(req.venue) ?? 'unknown' };
  if (typeof req.chainId === 'number' && Number.isSafeInteger(req.chainId)) out.chainId = req.chainId;
  const purpose = word(req.purpose);
  if (purpose) out.purpose = purpose;
  if (req.optional) out.optional = 'yes';
  const p = req.payload as Record<string, unknown> | string | null;
  if (req.type === 'transaction' && p && typeof p === 'object') {
    const chain = Number(p.chainId);
    if (Number.isSafeInteger(chain) && chain > 0) out.chainId = chain;
    const to = whose(p.to, req.signerAddress);
    if (to) out.to = to;
    if (typeof p.value === 'string' || typeof p.value === 'number') out.value = /^0*$/.test(String(p.value)) || String(p.value) === '0' ? '0' : 'some';
    const data = typeof p.data === 'string' && HEX.test(p.data) ? p.data : null;
    if (data && data.length >= 10) {
      const selector = data.slice(0, 10).toLowerCase();
      out.call = SELECTORS[selector] ?? selector;
      out.dataBytes = (data.length - 2) / 2;
      if (selector === '0x095ea7b3' || selector === '0xa9059cbb' || selector === '0xa22cb465') {
        const who = whose(wordAddress(data, 0), req.signerAddress);
        if (who) out.spender = who;
        const amount = selector === '0xa22cb465' ? null : wordAmount(data, 1);
        if (amount) out.amount = amount;
      }
    } else if (data !== null) out.call = 'none';
    return out;
  }
  if ((req.type === 'eip712' || req.type === 'hl_l1_action' || req.type === 'safe_tx') && p && typeof p === 'object') {
    const domain = (p.domain ?? null) as Record<string, unknown> | null;
    const message = (p.message ?? null) as Record<string, unknown> | null;
    const primary = word(p.primaryType);
    if (primary) out.primaryType = primary;
    const name = word(domain?.name);
    if (name) out.domain = name;
    /*
     * The person's own Polymarket wallet is theirs as much as the signer is: written `wallet`, never its address — the
     * batch's own contract, and the wallet a nested order is signed for.
     */
    const pocket = name === 'DepositWallet' ? domain?.verifyingContract : primary === 'TypedDataSign' ? message?.verifyingContract : null;
    const who = (address: unknown): string | null => (typeof pocket === 'string' && typeof address === 'string' && address.toLowerCase() === pocket.toLowerCase() ? 'wallet' : whose(address, req.signerAddress));
    const contract = who(domain?.verifyingContract);
    if (contract) out.contract = contract;
    const chain = Number(domain?.chainId);
    if (Number.isSafeInteger(chain) && chain > 0) out.chainId = chain;
    if (message && typeof message === 'object') {
      out.fields = Object.keys(message)
        .filter((k) => WORD.test(k))
        .slice(0, 24)
        .join(',')
        .slice(0, 300);
      for (const key of ['spender', 'taker', 'to', 'destination', 'builder', 'operator'] as const) {
        const w = who(message[key]);
        if (w) out[key] = w;
      }
      /* A Hyperliquid transfer's token and amount are the trade's own figures, and what its limit is held against. */
      if (primary?.startsWith('HyperliquidTransaction:')) {
        const token = word(typeof message.token === 'string' ? message.token.split(':')[0] : null);
        if (token) out.token = token;
        const amount = typeof message.amount === 'string' && /^\d{1,12}(\.\d{1,8})?$/.test(message.amount) ? message.amount : null;
        if (amount) out.amount = amount;
      }
      /*
       * A batch of calls: each call's contract, what it calls, whom it names and — for a wrap — into whom, and the amount
       * of a transfer or an approval: the whole of what the guard judges.
       */
      if (Array.isArray(message.calls)) {
        out.calls = message.calls.length;
        message.calls.slice(0, CALLS).forEach((raw, i) => {
          const c = raw as Record<string, unknown> | null;
          const target = who(c?.target ?? c?.to) ?? 'unknown';
          const data = typeof c?.data === 'string' && HEX.test(c.data) ? c.data : typeof c?.callData === 'string' && HEX.test(c.callData) ? c.callData : '';
          const selector = data.length >= 10 ? data.slice(0, 10).toLowerCase() : 'none';
          const named = data.length >= 74 ? (who(wordAddress(data, 0)) ?? 'none') : 'none';
          /* A wrap or an unwrap says whom it pays and how much: a fee's unwraps name each share's recipient. */
          const second = selector === '0x62355638' || selector === '0x8cc7104f' ? ` into ${who(wordAddress(data, 1)) ?? 'none'} amount ${wordAmount(data, 2) ?? 'none'}` : selector === '0x095ea7b3' || selector === '0xa9059cbb' ? ` amount ${wordAmount(data, 1) ?? 'none'}` : '';
          const keys = c && typeof c === 'object' ? Object.keys(c).filter((k) => WORD.test(k)).slice(0, 6).join(' ') : '';
          out[`call${i + 1}`] = `${target} ${SELECTORS[selector] ?? selector} ${named}${second} bytes ${Math.max(0, (data.length - 2) / 2)} keys ${keys}`.slice(0, 300);
        });
      }
      /* A nested order: the order's own fields and figures, its maker and signer as whose they are. */
      const contents = primary === 'TypedDataSign' && message.contents && typeof message.contents === 'object' ? (message.contents as Record<string, unknown>) : null;
      const order = primary === 'Order' ? message : contents;
      if (contents) {
        out.inner = Object.keys(contents).filter((k) => WORD.test(k)).slice(0, 24).join(',').slice(0, 300);
        const inner = word(message.name);
        if (inner) out.innerDomain = inner;
      }
      if (order) {
        for (const key of ['maker', 'signer'] as const) {
          const w = who(order[key]);
          if (w) out[key] = w;
        }
        for (const key of ['makerAmount', 'takerAmount', 'signatureType'] as const) {
          const v = order[key];
          if ((typeof v === 'string' && /^\d{1,40}$/.test(v)) || (typeof v === 'number' && Number.isSafeInteger(v))) out[key] = String(v);
        }
      }
      const side = order?.side ?? message.side;
      if (typeof side === 'number' || typeof side === 'string') out.side = String(side).slice(0, 8);
    }
    return out;
  }
  if (req.type === 'personal_sign') {
    const raw = typeof p === 'string' ? p : p && typeof p === 'object' && typeof p.raw === 'string' ? p.raw : '';
    out.message = /^0x[0-9a-fA-F]{64}$/.test(raw) ? 'a bare 32-byte hash' : raw.startsWith('0x') ? 'hex' : 'text';
    out.length = raw.length;
  }
  return out;
}

const KEYS = new Set([
  ...['why', 'type', 'venue', 'chainId', 'purpose', 'optional', 'to', 'value', 'call', 'dataBytes', 'spender', 'amount', 'primaryType', 'domain', 'contract', 'fields', 'taker', 'destination', 'builder', 'operator', 'side', 'message', 'length', 'token', 'limitUsd', 'askedUsd', 'calls'],
  ...['inner', 'innerDomain', 'maker', 'signer', 'makerAmount', 'takerAmount', 'signatureType'],
  ...Array.from({ length: CALLS }, (_, i) => `call${i + 1}`),
]);
const VALUE = /^[A-Za-z0-9_:., -]{1,300}$/;

/** A record as the page sent it, read again on the server before it is written down: known keys, plain values, or nothing. */
export function readHeld(raw: unknown): Held | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!KEYS.has(key)) return null;
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) out[key] = value;
    else if (typeof value === 'string' && VALUE.test(value)) out[key] = value;
    else return null;
  }
  return typeof out.why === 'string' && typeof out.type === 'string' ? out : null;
}

/** The record in one short line for the ticket: the venue, the step and the guard's reason. */
export const heldLine = (held: Held): string => [held.venue, held.call ?? held.primaryType ?? held.type, held.why].filter((x) => x !== undefined && x !== '').join(' · ');
