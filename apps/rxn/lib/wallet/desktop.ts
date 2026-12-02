/**
 * What RXN desktop asks the person's wallet, read on rxn.gg/desktop in their browser (`apps/rxn-desktop`).
 *
 * The desktop app's windows have no wallet extension, so the app opens this page in the person's browser with the ask
 * in the address's fragment — which no server sees — `rxn.gg/desktop#{"v":1,"id":…,"method":…,"params":…}`. The page
 * shows what is asked, the person's own wallet answers it, and the answer goes back to the app through the system as
 * `rxn://wallet?id=…&r=…` (`src-tauri/src/wallet.rs` takes it). The answer goes nowhere else: a link someone else made
 * can make a person sign, but the signature reaches only the RXN app on their own computer.
 *
 * Three asks only — connect, sign a message, and sign Hyperliquid's own typed data for the RXN key, the builder fee or a
 * move between perps and spot — never a transaction, never money out of the account: a withdrawal or a send goes from
 * rxn.gg in the browser, as a deposit does.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const DESKTOP_METHODS = ['eth_requestAccounts', 'eth_signTypedData_v4', 'personal_sign'] as const;
export type DesktopMethod = (typeof DESKTOP_METHODS)[number];

export type DesktopAsk = Readonly<{
  id: string;
  method: DesktopMethod;
  params: readonly string[];
  /** The account the app knows — whose signature it asks; null when it asks to connect. */
  account: string | null;
  /** The network the app's wallet says it is on (`0x…`). */
  chain: string | null;
}>;

/** The app's answer: an account and its network, a signature, or a refusal with its code (EIP-1193). */
export type DesktopAnswer =
  | Readonly<{ result: readonly [string]; chain: string }>
  | Readonly<{ result: string }>
  | Readonly<{ error: Readonly<{ code: number; message: string }> }>;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const CHAIN = /^0x[0-9a-fA-F]{1,13}$/;
const HEX = /^0x(?:[0-9a-fA-F]{2})*$/;
const ID = /^[0-9a-f]{32}$/;
/** As `ASK_LIMIT` of the app: an ask is a few hundred bytes. */
const ASK_LIMIT = 12_000;

/** The typed data the app may ask the browser's wallet to sign (`SIGNED` of the desktop's bridge). */
export const DESKTOP_SIGNED = ['HyperliquidTransaction:ApproveAgent', 'HyperliquidTransaction:ApproveBuilderFee', 'HyperliquidTransaction:UsdClassTransfer'] as const;
const HL_DOMAIN = 'HyperliquidSignTransaction';

const isMethod = (value: unknown): value is DesktopMethod => DESKTOP_METHODS.includes(value as DesktopMethod);

/** A network as wallets name it — `0x` and lower-case hex, never zero — or null. */
export function chainHex(value: unknown): string | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? `0x${value.toString(16)}` : null;
  if (typeof value !== 'string') return null;
  if (/^[0-9]{1,16}$/.test(value)) return chainHex(Number(value));
  if (!CHAIN.test(value)) return null;
  return chainHex(Number.parseInt(value, 16));
}

/** The ask in the page's fragment (with or without its `#`), or null for anything that is not one. */
export function askOf(fragment: string): DesktopAsk | null {
  const raw = fragment.startsWith('#') ? fragment.slice(1) : fragment;
  if (!raw || raw.length > ASK_LIMIT * 3) return null;
  let a: Record<string, unknown>;
  try {
    a = JSON.parse(decodeURIComponent(raw.replace(/\+/g, ' '))) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!a || typeof a !== 'object' || a.v !== 1 || typeof a.id !== 'string' || !ID.test(a.id) || !isMethod(a.method)) return null;
  const account = typeof a.account === 'string' && ADDRESS.test(a.account) ? a.account : null;
  if (a.account !== null && a.account !== undefined && !account) return null;
  const chain = a.chain === null || a.chain === undefined ? null : chainHex(a.chain);
  if (a.chain !== null && a.chain !== undefined && !chain) return null;
  const params = Array.isArray(a.params) && a.params.every((p) => typeof p === 'string') ? (a.params as string[]) : null;
  if (!params) return null;
  switch (a.method) {
    case 'eth_requestAccounts':
      if (params.length) return null;
      break;
    case 'eth_signTypedData_v4':
      if (!account || params.length !== 2 || params[0].toLowerCase() !== account.toLowerCase() || !signable(params[1])) return null;
      break;
    case 'personal_sign':
      if (!account || params.length !== 2 || !HEX.test(params[0]) || params[1].toLowerCase() !== account.toLowerCase()) return null;
      break;
  }
  return { id: a.id, method: a.method, params, account, chain };
}

type Typed = Readonly<{ domain: Record<string, unknown>; primaryType: string; message: Record<string, unknown> }>;

/** EIP-712 typed data as a wallet signs it, or null. */
export function typedOf(json: string): Typed | null {
  try {
    const t = JSON.parse(json) as Record<string, unknown>;
    const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!plain(t.domain) || !plain(t.message) || !plain(t.types) || typeof t.primaryType !== 'string') return null;
    return { domain: t.domain, primaryType: t.primaryType, message: t.message };
  } catch {
    return null;
  }
}

/** Hyperliquid's own typed data, of a kind the app may ask for. */
function signable(json: string): boolean {
  const typed = typedOf(json);
  return !!typed && typed.domain.name === HL_DOMAIN && (DESKTOP_SIGNED as readonly string[]).includes(typed.primaryType);
}

/** The network the wallet must be on to sign this ask: the typed data's own; none for a message or a connection. */
export function chainToSign(ask: DesktopAsk): string | null {
  if (ask.method !== 'eth_signTypedData_v4') return null;
  return chainHex(typedOf(ask.params[1])?.domain.chainId);
}

/**
 * What the page shows of an ask: its title — a key of the `wallet` words (`desktop.titles.*`; `other` names Hyperliquid's
 * action, `kind`) — the message to sign as text, and the typed data's fields a person checks before their wallet opens.
 */
export type ShownTitle = 'connect' | 'message' | 'typed' | 'approveAgent' | 'approveBuilderFee' | 'usdClassTransfer' | 'other';
export type Shown = Readonly<{ title: ShownTitle; kind: string | null; message: string | null; lines: readonly (readonly [string, string])[] }>;

const SHORT = 64;
const cut = (text: string) => (text.length > SHORT ? `${text.slice(0, SHORT - 1)}…` : text);

/** Hyperliquid's own names for what its wallet signs, as the page's titles name them. */
const HL_TITLES: Readonly<Record<string, ShownTitle>> = {
  ApproveAgent: 'approveAgent',
  ApproveBuilderFee: 'approveBuilderFee',
  UsdClassTransfer: 'usdClassTransfer',
};

/** A message to sign as text, when it is text; its bytes otherwise. */
export function messageText(hex: string): string {
  const bytes = new Uint8Array((hex.length - 2) / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Number.parseInt(hex.slice(2 + i * 2, 4 + i * 2), 16);
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // eslint-disable-next-line no-control-regex
    return /[\u0000-\u0008\u000e-\u001f\u007f]/.test(text) ? hex : text;
  } catch {
    return hex;
  }
}

export function shownOf(ask: DesktopAsk): Shown {
  if (ask.method === 'eth_requestAccounts') return { title: 'connect', kind: null, message: null, lines: [] };
  if (ask.method === 'personal_sign') return { title: 'message', kind: null, message: cut(messageText(ask.params[0])), lines: [] };
  const typed = typedOf(ask.params[1]);
  if (!typed) return { title: 'typed', kind: null, message: null, lines: [] };
  const kind = typed.primaryType.replace(/^HyperliquidTransaction:/, '');
  const lines: (readonly [string, string])[] = [];
  for (const [name, value] of Object.entries(typed.message)) {
    if (name === 'signatureChainId' || name === 'nonce') continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') lines.push([name, cut(String(value))]);
    if (lines.length === 6) break;
  }
  const title = HL_TITLES[kind];
  return title ? { title, kind: null, message: null, lines } : { title: 'other', kind: cut(kind), message: null, lines };
}

/** Where the answer goes: back to the app, through the system. */
export function answerUrl(id: string, answer: DesktopAnswer): string {
  return `rxn://wallet?id=${encodeURIComponent(id)}&r=${encodeURIComponent(JSON.stringify(answer))}`;
}

/** A wallet's refusal as the app passes it on: its code and a few words. */
export function refusalOf(error: unknown): DesktopAnswer {
  const code = (error as { code?: unknown } | null)?.code;
  const declined = code === 4001 || code === 'ACTION_REJECTED';
  return { error: { code: declined ? 4001 : typeof code === 'number' && Number.isSafeInteger(code) ? code : -32603, message: declined ? 'You declined in your wallet.' : 'Your wallet did not answer.' } };
}
