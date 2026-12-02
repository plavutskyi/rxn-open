/**
 * What the email wallet may sign, and how. A wallet of the browser shows its own window for every signature;
 * the email wallet has none — Privy signs whatever its API is asked. So the page's own provider stands in front of it
 * with a closed list, decided here from the ask alone:
 *
 * - **pass** — nothing is signed: the account, the network, a read of a node;
 * - **silent** — only what the person pressed for a moment ago and saw on the page, and only when it is exactly that:
 *   RXN's own trading key — the very key this browser just made and keeps (`agent`) — on this network; RXN's own fee, to
 *   RXN's own address at RXN's own ceiling; and a USDC authorization the card way was granted for — Circle's USDC on
 *   Arbitrum, from this wallet to one of Relay's pinned proxies, for exactly the amount shown, with the very nonce of the
 *   order the page checked (the nonce is what ties the money to Relay's order, and so to whom it pays). Each needs a real press
 *   of the person's not long before (`pressedMsAgo`), which a script cannot make. On a wallet the second step protects,
 *   RXN's own key waits for its code all the same (`code`): whoever opens the wallet with the inbox alone, in a browser
 *   of their own, has that browser's own key too — and without the code it trades nothing;
 * - **confirm** — everything else that can be signed at all and read before it is: a withdrawal, a transfer (the second
 *   step too, unless it goes between the account's own balances), a withdrawal through Relay the page itself started
 *   (shown with the address the person typed, not Relay's depository), any other key or fee, an allowance with its
 *   amount and spender, a USDC authorization with its amount and real recipient, a Safe's transaction with what it moves
 *   and to whom, an action that keeps everything inside the person's own Hyperliquid account, a text that reads as words,
 *   a transaction. RXN's own window says what it is, how much and to whom, and nothing is signed until the person
 *   confirms there;
 * - **never** — whatever is signed by its hash, so that what it does cannot be shown: `eth_sign`, `secp256k1_sign`,
 *   `eth_signTransaction`; a Hyperliquid action signed by its hash (`Exchange` · `Agent`); a «text» that is no text —
 *   bytes, a hash (32 bytes is a hash's length: a contract takes its signature as a signed hash, a Safe transaction among
 *   them), a long code with no words, hidden characters, hex with anything after it; a Safe's transaction that runs
 *   another contract's code as its own or pays someone for its gas; whatever moves money but cannot say how much or to
 *   whom; any other Hyperliquid action (handing the account to a multi-sig, a multi-sig's send signed by its hash,
 *   staking — what they do cannot be said with an amount and a recipient); typed data this list does not read (Permit2's
 *   batches among them); Relay's mapping, or a send to Relay's depository, for a withdrawal the page did not start; a
 *   transaction that carries more than the window shows (an EIP-7702 authorization list, calls of its own, gas the page
 *   sets) or names no network. And whatever is too long for the window to show whole — the window never shows a part of
 *   what is signed — and any method this list does not know.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { usdcText } from '../../../engine/card-deposit.ts';

/** How long after a real press a silent signature may follow: the move's own seconds and the two approvals after it. */
export const PRESS_FRESH_MS = 120_000;

export type Ask = Readonly<{ method: string; params?: readonly unknown[] }>;

/**
 * A USDC authorization the card way may sign silently: this token on this chain, to one of these, exactly this much, and
 * with this nonce — the one of the order the page checked: Relay's proxy pays whichever order a nonce names.
 */
export type PermitGrant = Readonly<{ token: string; chainId: number; to: readonly string[]; units: bigint; nonce: string }>;

/** The withdrawal through Relay the page started now: the nonce its two signatures carry, whom it pays, what goes in. */
export type RelayOrder = Readonly<{ nonce: number; recipient: string; amount: string }>;

/** What is the page's own at the moment of the ask. */
export type Own = Readonly<{
  /** The wallet's address. */
  address: string;
  /** `Mainnet` or `Testnet`, as Hyperliquid's signed actions name it in this build. */
  hyperliquidChain: string;
  /** The address of the trading key this browser keeps for this wallet, or null. */
  agent: string | null;
  /** RXN's fee address and its ceiling, or null in a build with no fee. */
  builder: Readonly<{ address: string; maxFeeRate: string }> | null;
  /** The authorization the card way was granted, or null. */
  permit: PermitGrant | null;
  /** How long ago the person really pressed something on the page, or null: never. */
  pressedMsAgo: number | null;
  /** Whether the wallet is protected by the second step now. */
  second: boolean;
  /** Addresses the page knows by name, in lower case: said beside the address in RXN's window (the bridge's own, which pays the address the person typed). */
  known?: Readonly<Record<string, string>>;
  /** The withdrawal through Relay the page started now, or null: only its own two signatures are signed, and shown with its recipient. */
  relay?: RelayOrder | null;
}>;

/** What RXN's window says of an ask before the person confirms it. */
export type Shown = Readonly<{
  kind: 'withdraw' | 'send' | 'key' | 'ownKey' | 'fee' | 'permit' | 'allowance' | 'safe' | 'text' | 'transaction' | 'other';
  /** How much, as the ask writes it (`25.5 USDC`, `0.05%`), when it names an amount. */
  amount: string | null;
  /** To whom: the address that gets the money, the allowance or the key, when the ask names one. */
  to: string | null;
  /** What else it is: the action's own name, the token, the Safe, the signed text. */
  detail: string | null;
  /** Whether it moves money out of the account, or hands the account to someone: these also need the second step. */
  moves: boolean;
}>;

/**
 * Whom a code of the second step covers, a moment after it was passed: the recipient's address in lower case, or one
 * withdrawal through Relay by its nonce (`Relay #5` — its two signatures, and no other withdrawal) — null: nothing after
 * it rides on that code.
 */
export type Party = string | null;

export type Verdict =
  | Readonly<{ kind: 'pass' }>
  /**
   * Signed without RXN's window; `code` — after the second step's code all the same; `permit` — the card way's grant is
   * spent; `shown` — what it is, said where a code is asked for it.
   */
  | Readonly<{ kind: 'silent'; permit: boolean; code: boolean; party: Party; shown: Shown }>
  | Readonly<{ kind: 'confirm'; shown: Shown; party: Party }>
  | Readonly<{ kind: 'never'; why: string }>;

/** What asks nothing of the key. */
const PASS: ReadonlySet<string> = new Set(['eth_accounts', 'eth_requestAccounts', 'eth_chainId', 'net_version', 'wallet_switchEthereumChain', 'wallet_addEthereumChain']);
/** What only reads a node. */
const READS: ReadonlySet<string> = new Set(['eth_call', 'eth_getBalance', 'eth_getCode', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getTransactionCount', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_estimateGas', 'eth_gasPrice', 'eth_maxPriorityFeePerGas', 'eth_feeHistory', 'eth_getLogs']);

const HL_DOMAIN = 'HyperliquidSignTransaction';
/** Hyperliquid's own actions (orders and the rest) as a wallet signs them: by the action's hash alone. */
const HL_ACTION_DOMAIN = 'Exchange';
const HL_ACTION = 'Agent';
const AGENT = 'HyperliquidTransaction:ApproveAgent';
const BUILDER = 'HyperliquidTransaction:ApproveBuilderFee';
/** USDC's own authorizations (EIP-3009): the one the card way signs, and the one anyone may submit. */
const RECEIVE = 'ReceiveWithAuthorization';
const TRANSFER = 'TransferWithAuthorization';
/** A Safe's transaction as its owners sign it. */
const SAFE_TX = 'SafeTx';
/** Relay's mapping of a withdrawal's nonce to its order: the first of a withdrawal's two signatures, the send to Relay's depository the second. */
const RELAY_MAPPING = 'RelayNonceMapping';
const RELAY = 'Relay';
/** Hyperliquid's signed actions that move money out of the account, by their own names. */
const MOVES: Readonly<Record<string, 'withdraw' | 'send'>> = {
  'HyperliquidTransaction:Withdraw': 'withdraw',
  'HyperliquidTransaction:UsdSend': 'send',
  'HyperliquidTransaction:SpotSend': 'send',
  'HyperliquidTransaction:SendAsset': 'send',
};

/** Hyperliquid's signed actions that keep everything inside the person's own account: between its own balances, and how it counts them. */
const INSIDE: ReadonlySet<string> = new Set(['HyperliquidTransaction:UsdClassTransfer', 'HyperliquidTransaction:UserDexAbstraction', 'HyperliquidTransaction:UserSetAbstraction']);

/** A value too long for RXN's window to show whole: such an ask is never signed — a part of it would be all the person saw. */
class TooLong extends Error {}

const isAddress = (value: unknown): value is string => typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value);
const same = (a: unknown, b: unknown): boolean => isAddress(a) && isAddress(b) && a.toLowerCase() === b.toLowerCase();
/** A field as the window shows it: whole, or not at all — longer than `most`, the ask is refused (`TooLong`). */
const text = (value: unknown, most = 120): string | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string' || !value.trim()) return null;
  const said = value.trim();
  if (said.length > most) throw new TooLong();
  return said;
};
const never = (why: string): Verdict => ({ kind: 'never', why });
/** Money that would move with its amount or its recipient unread: the window would show it without them. */
const UNSAID = 'Money that would move without its amount or its recipient on screen.';
const confirm = (shown: Shown, party: Party): Verdict => ({ kind: 'confirm', shown: Object.freeze(shown), party });
const silent = (shown: Shown, permit: boolean, code = false, party: Party = null): Verdict => ({ kind: 'silent', permit, code, party, shown: Object.freeze(shown) });
/** One withdrawal through Relay, by the nonce its two signatures carry. */
const relayParty = (nonce: number): Party => `${RELAY} #${nonce}`;
/** A nonce as typed data writes one, when it is a plain whole number. */
const nonceOf = (value: unknown): number | null => {
  const n = units(value);
  return n !== null && n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : null;
};

type Typed = Readonly<{ domain: Record<string, unknown>; primaryType: string; message: Record<string, unknown> }>;

/** The typed data of an `eth_signTypedData_v4` ask — as text or as an object — or null when it is neither. */
export function typedOf(value: unknown): Typed | null {
  let data: unknown = value;
  if (typeof value === 'string') {
    try {
      data = JSON.parse(value);
    } catch {
      return null;
    }
  }
  const d = data as { domain?: unknown; primaryType?: unknown; message?: unknown } | null;
  if (!d || typeof d !== 'object' || !d.domain || typeof d.domain !== 'object' || typeof d.primaryType !== 'string' || !d.message || typeof d.message !== 'object') return null;
  return { domain: d.domain as Record<string, unknown>, primaryType: d.primaryType, message: d.message as Record<string, unknown> };
}

/** Circle's USDC where the page meets it, by chain: six places, so an amount of it can be said in dollars. */
const USDC_AT: Readonly<Record<number, string>> = {
  1: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
  137: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359',
  8453: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
  42161: '0xaf88d065e77c8cc2239327c5edb3a432268e5831',
};
/** From here up an allowance is the whole balance, whatever it holds: what «unlimited» is written as. */
const UNLIMITED = 1n << 255n;

/** A whole number as typed data writes one: a number, decimal digits or hex — what a signer reads in each of these forms. */
const units = (value: unknown): bigint | null =>
  typeof value === 'bigint'
    ? value
    : typeof value === 'string' && /^\d{1,78}$/.test(value)
      ? BigInt(value)
      : typeof value === 'string' && /^0x[0-9a-fA-F]{1,64}$/.test(value)
        ? BigInt(value)
        : typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
          ? BigInt(value)
          : null;

/**
 * An amount of a token as RXN's window says it: dollars for Circle's USDC on its own chain, «unlimited» for an allowance
 * of everything, and otherwise the token's smallest units with its name — never a guess at another token's places: a
 * figure too large is the safe way to be wrong.
 */
function amountText(value: bigint | null, token: unknown, chainId: unknown, name: unknown): string | null {
  if (value === null) return null;
  if (value >= UNLIMITED) return 'unlimited';
  const usdc = isAddress(token) && USDC_AT[Number(chainId)] === token.toLowerCase();
  return usdc ? `${usdcText(value)} USDC` : `${value.toString()}${text(name, 64) ? ` · ${text(name, 64)}` : ''}`;
}

/** Whom a code covers for an address: the name the page knows it by, or the address itself. */
const partyOf = (address: unknown, own: Own): Party => (isAddress(address) ? (own.known?.[address.toLowerCase()] ?? address.toLowerCase()) : null);

/**
 * An allowance as signed typed data — a token's own permit (EIP-2612, and the older one that only says «allowed»), or
 * Permit2's single permit and single transfer — read for what it lets go and to whom; null when it is none of these.
 */
function allowanceOf(typed: Typed, own: Own): Verdict | null {
  const { domain, primaryType, message } = typed;
  const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});
  const of = (token: unknown, value: bigint | null, spender: unknown): Verdict => {
    const amount = amountText(value, token, domain.chainId, token === domain.verifyingContract ? domain.name : null);
    if (amount === null || !isAddress(spender)) return never(UNSAID);
    return confirm({ kind: 'allowance', amount, to: spender, detail: isAddress(token) ? token : null, moves: true }, partyOf(spender, own));
  };
  if (primaryType === 'Permit') {
    if ('value' in message) return of(domain.verifyingContract, units(message.value), message.spender);
    // Only a plain «no» lets nothing go: whatever else a signer may read as yes is said as everything.
    if ('allowed' in message) return of(domain.verifyingContract, message.allowed === false || message.allowed === 0 ? 0n : UNLIMITED, message.spender);
  }
  if (primaryType === 'PermitSingle') {
    const details = record(message.details);
    return of(details.token, units(details.amount), message.spender);
  }
  if (primaryType === 'PermitTransferFrom') {
    const permitted = record(message.permitted);
    return of(permitted.token, units(permitted.amount), message.spender);
  }
  return null;
}

/** ERC-20's own calls a Safe's transaction or a wallet's transaction may carry, by their selectors and their length in bytes. */
const TOKEN_CALLS: Readonly<Record<string, Readonly<{ name: 'transfer' | 'transferFrom' | 'approve'; words: number }>>> = {
  '0xa9059cbb': { name: 'transfer', words: 2 },
  '0x23b872dd': { name: 'transferFrom', words: 3 },
  '0x095ea7b3': { name: 'approve', words: 2 },
};

type TokenCall = Readonly<{ name: 'transfer' | 'transferFrom' | 'approve'; whom: string; units: bigint }>;

/**
 * A token's own transfer or allowance read out of a call's bytes — whom it pays or lets spend, and how much — or null
 * when the call is none of them. `unreadable` when it is one but cannot be read whole: a token reads its own selector
 * whatever bytes follow, so a transfer with bytes too many, or an address word with anything above its twenty bytes,
 * is never shown as some other call.
 */
function tokenCallOf(data: string): TokenCall | null | 'unreadable' {
  const call = TOKEN_CALLS[data.slice(0, 10)];
  if (!call) return null;
  if (data.length !== 10 + call.words * 64) return 'unreadable';
  const word = (at: number) => data.slice(10 + at * 64, 10 + (at + 1) * 64);
  const addressAt = (at: number): string | null => (/^0{24}/.test(word(at)) ? `0x${word(at).slice(24)}` : null);
  const whom = addressAt(call.name === 'transferFrom' ? 1 : 0);
  if (!whom || (call.name === 'transferFrom' && !addressAt(0))) return 'unreadable';
  return { name: call.name, whom, units: BigInt(`0x${word(call.words - 1)}`) };
}

/** Call bytes as a signer reads them: `0x` and whole bytes, in small letters — or null. */
const callData = (value: unknown): string | null => (typeof value === 'string' && /^0x(?:[0-9a-fA-F]{2})*$/.test(value) ? value.toLowerCase() : null);

/**
 * A Safe's transaction read for what it moves and to whom: a token's own transfer or allowance read out of its call —
 * the token's recipient or spender, its amount — a coin sent as it is, or any other call with the contract it calls.
 * Never one that runs another contract's code as the Safe's own (`operation` 1), or that pays someone for its gas:
 * what either does cannot be shown.
 */
function safeOf(typed: Typed, own: Own): Verdict {
  const { domain, message } = typed;
  if (!(message.operation === 0 || message.operation === '0')) return never('A Safe transaction that runs another contract’s code as its own: what it does cannot be shown.');
  const gasPrice = units(message.gasPrice);
  if (gasPrice === null || gasPrice !== 0n) return never('A Safe transaction that pays someone for its gas: how much cannot be shown.');
  const target = isAddress(message.to) ? message.to : null;
  const value = units(message.value);
  const data = callData(message.data);
  if (!target || value === null || data === null) return never('A Safe transaction that cannot be read.');
  const safe = isAddress(domain.verifyingContract) ? domain.verifyingContract : '—';
  const call = tokenCallOf(data);
  if (call === 'unreadable') return never('A Safe transaction that cannot be read.');
  if (call) {
    // A coin sent alongside a token's call: two amounts on one line would hide one of them.
    if (value !== 0n) return never('A Safe transaction that sends a coin and a token at once: what it moves cannot be shown on one line.');
    const amount = amountText(call.units, target, domain.chainId, null);
    const usdc = USDC_AT[Number(domain.chainId)] === target.toLowerCase();
    return confirm({ kind: 'safe', amount, to: call.whom, detail: `Safe ${safe} · ${call.name}${usdc ? '' : ` · token ${target}`}`, moves: true }, partyOf(call.whom, own));
  }
  const bytes = (data.length - 2) / 2;
  return confirm({ kind: 'safe', amount: value > 0n ? `${value.toString()} wei` : null, to: target, detail: `Safe ${safe}${bytes > 0 ? ` · call ${data.slice(0, 10)} · ${bytes} bytes` : ''}`, moves: true }, partyOf(target, own));
}

function typedVerdict(typed: Typed, own: Own): Verdict {
  const pressed = own.pressedMsAgo !== null && own.pressedMsAgo >= 0 && own.pressedMsAgo <= PRESS_FRESH_MS;
  const { domain, primaryType, message } = typed;
  if (domain.name === HL_DOMAIN) {
    const ours = message.hyperliquidChain === own.hyperliquidChain;
    if (primaryType === AGENT) {
      const mine = ours && own.agent !== null && same(message.agentAddress, own.agent);
      const party = partyOf(message.agentAddress, own);
      // On a protected wallet this browser's own key takes the second step's code too: the inbox alone opens the wallet in
      // any browser, and that browser's key would trade the account.
      if (mine && pressed) return silent({ kind: 'ownKey', amount: null, to: message.agentAddress as string, detail: text(message.agentName), moves: own.second }, false, own.second, party);
      // This browser's own key a while after the press — a slow bridge, a step taken later: shown and confirmed. Nothing
      // leaves the account and no one else gets to trade it — the second step only where the wallet has one. Any other
      // key hands the account over.
      if (mine) return confirm({ kind: 'ownKey', amount: null, to: message.agentAddress as string, detail: text(message.agentName), moves: own.second }, party);
      if (!isAddress(message.agentAddress)) return never('A key with no address: whom it would let trade cannot be shown.');
      return confirm({ kind: 'key', amount: null, to: message.agentAddress, detail: text(message.agentName), moves: true }, party);
    }
    if (primaryType === BUILDER) {
      if (ours && pressed && own.builder !== null && same(message.builder, own.builder.address) && message.maxFeeRate === own.builder.maxFeeRate) return silent({ kind: 'fee', amount: own.builder.maxFeeRate, to: own.builder.address, detail: null, moves: false }, false);
      return confirm({ kind: 'fee', amount: text(message.maxFeeRate, 16), to: isAddress(message.builder) ? message.builder : null, detail: null, moves: false }, null);
    }
    const move = MOVES[primaryType];
    if (move) {
      const token = text(message.token, 96);
      const amount = text(message.amount, 32);
      const to = isAddress(message.destination) ? message.destination : text(message.destination, 64);
      if (!amount || !to) return never(UNSAID);
      const said = `${amount} ${token ? token.split(':')[0] : 'USDC'}`;
      // An address the page knows by name only passes the money on (Relay's depository): whom it pays is the order's
      // recipient — shown only for the withdrawal the page started, by the nonce its send carries.
      const via = isAddress(message.destination) ? (own.known?.[message.destination.toLowerCase()] ?? null) : null;
      if (via !== null) {
        const nonce = nonceOf(message.nonce ?? message.time);
        const order = own.relay ?? null;
        if (!ours || order === null || nonce === null || nonce !== order.nonce || !isAddress(order.recipient)) return never(`A send to ${via} for a withdrawal this page did not start: whom it pays cannot be shown.`);
        return confirm({ kind: move, amount: said, to: order.recipient, detail: `through ${via} · ${to}`, moves: true }, relayParty(nonce));
      }
      return confirm({ kind: move, amount: said, to, detail: ours ? null : text(message.hyperliquidChain, 16), moves: move === 'withdraw' || !same(message.destination, own.address) }, partyOf(message.destination, own));
    }
    // Between the account's own balances, and how it counts them: shown and confirmed, nothing leaves it. A `user` that
    // is not this account is not inside it.
    if (INSIDE.has(primaryType)) {
      if (message.user !== undefined && !same(message.user, own.address)) return never('Another account.');
      return confirm({ kind: 'other', amount: text(message.amount, 32), to: null, detail: text(primaryType.replace(/^HyperliquidTransaction:/, ''), 64), moves: false }, null);
    }
    // Any other action of the account — handing it to a multi-sig, a multi-sig's send signed by its hash, staking — says
    // no amount and no recipient this window could show as what it does.
    return never('A Hyperliquid action this wallet does not sign here: what it does cannot be shown with its amount and its recipient.');
  }
  if (primaryType === RECEIVE || primaryType === TRANSFER) {
    const value = units(message.value);
    const grant = own.permit;
    const nonce = typeof message.nonce === 'string' && /^0x[0-9a-fA-F]{64}$/.test(message.nonce) ? message.nonce.toLowerCase() : null;
    const granted = primaryType === RECEIVE && grant !== null && pressed && Number(domain.chainId) === grant.chainId && same(domain.verifyingContract, grant.token) && same(message.from, own.address) && grant.to.some((to) => same(message.to, to)) && value !== null && value === grant.units && nonce !== null && nonce === grant.nonce.toLowerCase();
    // The token's own contract is not whom it pays: «To» is the authorization's recipient, the token said under it.
    const amount = amountText(value, domain.verifyingContract, domain.chainId, domain.name);
    if (granted) return silent({ kind: 'permit', amount, to: message.to as string, detail: isAddress(domain.verifyingContract) ? domain.verifyingContract : null, moves: true }, true);
    if (amount === null || !isAddress(message.to)) return never(UNSAID);
    return confirm({ kind: 'permit', amount, to: message.to, detail: isAddress(domain.verifyingContract) ? domain.verifyingContract : null, moves: true }, partyOf(message.to, own));
  }
  if (primaryType === SAFE_TX) return safeOf(typed, own);
  if (domain.name === HL_ACTION_DOMAIN && primaryType === HL_ACTION) return never('A Hyperliquid action signed by its hash: what it does cannot be shown.');
  if (domain.name === RELAY_MAPPING) {
    // The mapping ties the person's next send to Relay's order — and so to whomever that order pays. Only the withdrawal
    // the page started is mapped: shown with the address the person typed, its code covering this withdrawal's send that
    // follows (the same nonce) and no other.
    const order = own.relay ?? null;
    const nonce = nonceOf(message.nonce);
    if (primaryType !== 'NonceMapping' || !same(message.wallet, own.address) || !same(message.depositor, own.address) || order === null || nonce === null || nonce !== order.nonce || !isAddress(order.recipient)) return never('Relay’s mapping for a withdrawal this page did not start: whom it would pay cannot be shown.');
    return confirm({ kind: 'withdraw', amount: text(order.amount, 64), to: order.recipient, detail: `through ${RELAY}`, moves: true }, relayParty(nonce));
  }
  const allowance = allowanceOf(typed, own);
  if (allowance) return allowance;
  // Typed data this list does not read — Permit2's batches, an exchange's order, anything else: what it lets go and to
  // whom could not be shown.
  return never('Typed data this wallet does not read: what it would do cannot be shown.');
}

/** A hash's length in bytes: a contract reads 32 signed bytes as a signed hash — a Safe transaction's among them. */
const HASH_BYTES = 32;
/** The most of a text RXN's window shows — and so the most the wallet signs: a text is shown whole or not signed. */
export const TEXT_MOST = 2_000;
/** Control and invisible characters — what makes a text read other than it is — save a tab and a line's end. */
const HIDDEN = /(?![\t\n\r])[\p{Cc}\p{Cf}\u2028\u2029\ufffd]/u;
/** A long run with no space in it: a code, a hash or a key written out, not words a person can check. */
const NO_WORDS = /^\S{32,}$/;

/**
 * What `personal_sign` would sign, as the person can read it — or why it is not signed at all: bytes that are not text;
 * a hash (32 bytes — whatever they read as, a contract takes them as a hash); hidden characters; a long code with no
 * words, a hash written out in hex among them; a text too long to read whole. Only words that read as what they are
 * reach RXN's window, and all of them.
 *
 * Whatever begins with `0x` is hex to Privy's client — the whole rest of it, whatever follows — so here it is either
 * whole bytes, read for what they say, or refused: never shown as a text while it is signed as something else.
 */
export function messageText(value: unknown): Readonly<{ said: string }> | Readonly<{ never: string }> {
  if (typeof value !== 'string') return { never: 'Not a text.' };
  let bytes: Uint8Array;
  if (/^0x/i.test(value)) {
    if (!/^0x(?:[0-9a-fA-F]{2})*$/.test(value)) return { never: 'Hex with something else in it: what would be signed cannot be told.' };
    bytes = Uint8Array.from(value.slice(2).match(/.{2}/g) ?? [], (pair) => Number.parseInt(pair, 16));
  } else bytes = new TextEncoder().encode(value);
  if (bytes.length === 0) return { never: 'Nothing to sign.' };
  if (bytes.length === HASH_BYTES) return { never: 'A hash: what it stands for cannot be shown.' };
  let said: string;
  try {
    said = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { never: 'Bytes, not a text: what would be signed cannot be read.' };
  }
  if (HIDDEN.test(said)) return { never: 'Hidden characters: the text would read other than it is.' };
  if (NO_WORDS.test(said.trim())) return { never: 'A code, not words: what it stands for cannot be shown.' };
  if (said.length > TEXT_MOST) return { never: 'A text too long to read whole before it is signed.' };
  return { said };
}

/**
 * What a transaction may name: whatever else it carries — an EIP-7702 authorization list (the wallet's own code handed
 * to a contract), calls of its own, a type, gas the page sets — Privy's client would sign without RXN's window showing it.
 */
const TX_KEYS: ReadonlySet<string> = new Set(['from', 'to', 'value', 'data', 'chainId']);

/**
 * A transaction read for what it does: the network it is signed for, a token's own transfer or allowance read out of
 * its call (the recipient or spender and the amount, the token under them), a coin sent as it is, or any other call
 * with the contract it calls and how long it is. Never one that carries what is not shown, names no network, makes a
 * contract (no «To»), or sends a coin and a token at once.
 */
function transactionVerdict(value: unknown, own: Own): Verdict {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return never('Not a transaction.');
  const tx = value as Record<string, unknown>;
  if (Object.keys(tx).some((key) => !TX_KEYS.has(key))) return never('A transaction that carries more than the window shows.');
  if (tx.from !== undefined && !same(tx.from, own.address)) return never('Another account.');
  if (!isAddress(tx.to)) return never('A transaction to no address: what it makes cannot be shown.');
  // A value the window could not read is not read as nothing: whatever is not a plain amount is refused.
  const wei = tx.value === undefined ? 0n : units(tx.value);
  if (wei === null) return never('A transaction whose value cannot be read.');
  const chain = typeof tx.chainId === 'string' && /^0x[0-9a-fA-F]{1,8}$/.test(tx.chainId) ? Number.parseInt(tx.chainId, 16) : typeof tx.chainId === 'number' && Number.isSafeInteger(tx.chainId) && tx.chainId > 0 ? tx.chainId : null;
  if (chain === null) return never('A transaction that names no network.');
  const data = tx.data === undefined ? '0x' : callData(tx.data);
  if (data === null) return never('A transaction whose call cannot be read.');
  const call = tokenCallOf(data);
  if (call === 'unreadable') return never('A transaction whose call cannot be read.');
  if (call) {
    if (wei !== 0n) return never('A transaction that sends a coin and a token at once: what it moves cannot be shown on one line.');
    const usdc = USDC_AT[chain] === tx.to.toLowerCase();
    const amount = amountText(call.units, tx.to, chain, null);
    const detail = `chain ${chain} · ${call.name}${usdc ? ' · USDC' : ` · token ${tx.to}`}`;
    return confirm({ kind: call.name === 'approve' ? 'allowance' : 'transaction', amount, to: call.whom, detail, moves: true }, partyOf(call.whom, own));
  }
  const bytes = (data.length - 2) / 2;
  return confirm({ kind: 'transaction', amount: wei > 0n ? `${wei.toString()} wei` : null, to: tx.to, detail: `chain ${chain}${bytes > 0 ? ` · call ${data.slice(0, 10)} · ${bytes} bytes` : ''}`, moves: true }, partyOf(tx.to, own));
}

function decide(ask: Ask, own: Own): Verdict {
  if (PASS.has(ask.method) || READS.has(ask.method)) return { kind: 'pass' };
  const params = ask.params ?? [];
  if (ask.method === 'eth_signTypedData_v4') {
    if (!same(params[0], own.address)) return never('Another account.');
    const typed = typedOf(params[1]);
    return typed ? typedVerdict(typed, own) : never('Not typed data.');
  }
  if (ask.method === 'personal_sign') {
    if (!same(params[1], own.address)) return never('Another account.');
    const read = messageText(params[0]);
    return 'never' in read ? never(read.never) : confirm({ kind: 'text', amount: null, to: null, detail: read.said, moves: false }, null);
  }
  if (ask.method === 'eth_sendTransaction') return transactionVerdict(params[0], own);
  return never('This wallet does not sign that here.');
}

/** What becomes of an ask of the email wallet. */
export function verdictOf(ask: Ask, own: Own): Verdict {
  try {
    return decide(ask, own);
  } catch (error) {
    if (error instanceof TooLong) return never('Too long to show whole: what would be signed cannot be shown.');
    throw error;
  }
}

/** How deep and how wide an ask is read: every ask a wallet gets from the page is far inside these. */
const MOST_DEPTH = 16;
const MOST_VALUES = 20_000;

function copyOf(value: unknown, depth: number, count: { n: number }): unknown {
  count.n += 1;
  if (count.n > MOST_VALUES || depth > MOST_DEPTH) throw new TypeError('Too large an ask.');
  if (value === null || value === undefined || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' || typeof value === 'bigint') return value;
  if (typeof value !== 'object') throw new TypeError('Not data.');
  if (Array.isArray(value)) {
    const length = value.length;
    const out: unknown[] = [];
    for (let at = 0; at < length; at++) out.push(copyOf(value[at], depth + 1, count));
    return Object.freeze(out);
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    // A key that names the copy's prototype would not be a field of it: what is judged is not what is sent.
    if (key === '__proto__') throw new TypeError('Not data.');
    out[key] = copyOf((value as Record<string, unknown>)[key], depth + 1, count);
  }
  return Object.freeze(out);
}

/**
 * One ask read once, now: its method and a frozen copy of its params, each field read a single time — a getter, a
 * proxy, a field changed while RXN's window stands change nothing, since the window and Privy both get this copy and
 * only this copy. Null when it is not an ask at all (no method, params that are not a list, a function or a symbol in
 * them, a key that names a prototype, a copy too large or too deep).
 */
export function snapshotOf(args: unknown): Ask | null {
  try {
    if (!args || typeof args !== 'object') return null;
    const method: unknown = (args as { method?: unknown }).method;
    const params: unknown = (args as { params?: unknown }).params;
    if (typeof method !== 'string') return null;
    if (params === undefined) return Object.freeze({ method });
    if (!Array.isArray(params)) return null;
    return Object.freeze({ method, params: copyOf(params, 0, { n: 0 }) as readonly unknown[] });
  } catch {
    return null;
  }
}
