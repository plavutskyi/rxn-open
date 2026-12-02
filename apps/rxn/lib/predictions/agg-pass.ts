/**
 * The fill of a prediction bought from the person's own wallet, sent by the person's browser.
 *
 * AGG checks the buyer's country where the fill arrives, by who sent it. Sent by this site's server it is the server's
 * country that is checked — every buyer the same, wherever they are. So the two calls AGG checks, the fill itself and
 * the signatures handed back, leave from the person's browser: AGG sees the person, and refuses a person in a country
 * the venue is closed to, as the venue asks.
 *
 * The server still decides whether a fill may start (`agg/routes.ts` `self/pass`): the quote is this wallet's, not
 * expired, within the deployment's limit. Only then it hands the page a pass — AGG's address, the app's public id, and
 * the person's own short-lived access token. The token that renews a session never leaves the server, and the pass is
 * kept nowhere: it lives in the call that uses it.
 *
 * Pure but for the `fetch` it is given. Relative imports only: `node --test` imports this module directly.
 */

/** AGG's API, the one address a pass may name: the page's policy lets it connect there and nowhere else of AGG's. */
export const AGG_API = 'https://api.agg.market';

export type PassStep = 'fill' | 'signatures';

export type FillPass = Readonly<{
  url: string;
  appId: string;
  token: string;
  /** The body of the fill, as the server set it for this quote and wallet; none on a pass for signatures. */
  fill: Readonly<{ quoteId: string; mode: 'live'; signingAddress: string; approveMode: string }> | null;
}>;

/**
 * Whether an access token is good for `leastMs` more, by its own expiry (a JWT's `exp`). A token whose expiry cannot be
 * read counts as good: AGG is the judge, and its 401 asks for a new pass.
 */
export function tokenLasts(token: string, now: number, leastMs = 60_000): boolean {
  const part = token.split('.')[1];
  if (!part) return true;
  try {
    const text = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    const exp = (JSON.parse(text) as { exp?: unknown } | null)?.exp;
    return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 - now >= leastMs : true;
  } catch {
    return true;
  }
}

const ID = /^[A-Za-z0-9_:-]{1,128}$/;
const TOKEN = /^[A-Za-z0-9._~+/=-]{16,4096}$/;

/** A pass as the server answered it, or nothing: one that names another address than AGG's API is no pass. */
export function readPass(raw: unknown): FillPass | null {
  const p = (raw as { pass?: unknown } | null)?.pass as Record<string, unknown> | null | undefined;
  if (!p || p.url !== AGG_API || typeof p.appId !== 'string' || !ID.test(p.appId) || typeof p.token !== 'string' || !TOKEN.test(p.token)) return null;
  const f = p.fill as Record<string, unknown> | null | undefined;
  if (f === null || f === undefined) return { url: AGG_API, appId: p.appId, token: p.token, fill: null };
  if (typeof f.quoteId !== 'string' || !ID.test(f.quoteId) || f.mode !== 'live' || typeof f.signingAddress !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(f.signingAddress) || typeof f.approveMode !== 'string' || !ID.test(f.approveMode)) return null;
  return { url: AGG_API, appId: p.appId, token: p.token, fill: { quoteId: f.quoteId, mode: 'live', signingAddress: f.signingAddress, approveMode: f.approveMode } };
}

/**
 * AGG's answer to a call made with a pass: taken, with its body; refused, with AGG's own code and words; or lost — no
 * answer at all, which says nothing about whether the call arrived.
 */
export type PassAnswer = Readonly<{ kind: 'ok'; body: unknown } | { kind: 'refused'; status: number; code: string | null; message: string | null } | { kind: 'lost' }>;

type Fetch = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; cache: 'no-store'; credentials: 'omit'; referrerPolicy: 'no-referrer' }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** One call to AGG from the page: no cookie of this site goes with it, and no address of the page. */
export async function passCall(pass: Pick<FillPass, 'url' | 'appId' | 'token'>, path: string, body: unknown, fetcher: Fetch): Promise<PassAnswer> {
  let res: Awaited<ReturnType<Fetch>>;
  try {
    res = await fetcher(`${pass.url}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-app-id': pass.appId, authorization: `Bearer ${pass.token}` },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    return { kind: 'lost' };
  }
  const said = (await res.json().catch(() => null)) as { code?: unknown; message?: unknown } | null;
  if (res.ok) return { kind: 'ok', body: said };
  return { kind: 'refused', status: res.status, code: typeof said?.code === 'string' ? said.code.slice(0, 64) : null, message: typeof said?.message === 'string' ? said.message.slice(0, 300) : null };
}

/** The fill's own path, and the path its signatures go back on. */
export const FILL_PATH = '/execution/fill';
export const signaturesPath = (quoteId: string): string => `/execution/fill/${encodeURIComponent(quoteId)}/signatures`;

/** AGG's refusal for the buyer's country: the venue is closed there, or AGG could not tell the country at all. */
export const isRegionRefusal = (answer: PassAnswer): boolean => answer.kind === 'refused' && answer.code === 'geo_blocked';
/** A token AGG no longer takes: a new pass, renewed, is asked for once. */
export const isExpired = (answer: PassAnswer): boolean => answer.kind === 'refused' && answer.status === 401;

/**
 * A withdrawal from the person's own Polymarket wallet, sent by the person's browser as the fill is (AGG checks the
 * country of who sends it): its pass carries the body the server set — the dollar token and chain it pays out in, and
 * the person's own address as both the recipient and the signer. The page adds only the amount and its request id.
 */
export type WithdrawBody = Readonly<{ tokenSymbol: 'USDC'; destinationChainId: number; destinationAddress: string; signingAddress: string; approveMode: string }>;
export type WithdrawPass = Readonly<{ url: string; appId: string; token: string; withdraw: WithdrawBody }>;

/** A withdrawal's pass as the server answered it, or nothing: another address than AGG's, or another recipient than the signer, is no pass. */
export function readWithdrawPass(raw: unknown): WithdrawPass | null {
  const p = (raw as { pass?: unknown } | null)?.pass as Record<string, unknown> | null | undefined;
  if (!p || p.url !== AGG_API || typeof p.appId !== 'string' || !ID.test(p.appId) || typeof p.token !== 'string' || !TOKEN.test(p.token)) return null;
  const w = p.withdraw as Record<string, unknown> | null | undefined;
  const address = /^0x[0-9a-fA-F]{40}$/;
  if (!w || w.tokenSymbol !== 'USDC' || !Number.isSafeInteger(w.destinationChainId) || typeof w.destinationAddress !== 'string' || !address.test(w.destinationAddress) || typeof w.signingAddress !== 'string' || w.signingAddress.toLowerCase() !== w.destinationAddress.toLowerCase() || typeof w.approveMode !== 'string' || !ID.test(w.approveMode)) return null;
  return { url: AGG_API, appId: p.appId, token: p.token, withdraw: { tokenSymbol: 'USDC', destinationChainId: w.destinationChainId as number, destinationAddress: w.destinationAddress, signingAddress: w.signingAddress, approveMode: w.approveMode } };
}

/** A withdrawal's paths at AGG: its preview, the withdrawal itself, and its signatures handed back. */
export const WITHDRAW_PREVIEW_PATH = '/execution/withdraw/preview';
export const WITHDRAW_PATH = '/execution/withdraw';
export const withdrawalSignaturesPath = (withdrawalId: string): string => `/execution/withdrawals/${encodeURIComponent(withdrawalId)}/signatures`;
