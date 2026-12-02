/**
 * The AGG account's money on the page (`RXN_AGG_MONEY`), with nothing of a page in it: what the status and the
 * account routes say, read defensively — AGG's mode first: money goes in and out only while AGG runs on real money; the
 * chain a withdrawal goes to; a withdrawal's preview and its state as the card says them; what to do when a step fails;
 * and the withdrawal kept in this browser until its state is read, so neither a lost answer nor a reload loses sight of
 * money that may be on its way — and no second withdrawal starts while the first is not known. The figures are the
 * engine's (`engine/agg-money.ts`).
 *
 * A withdrawal always goes to the wallet signed in, on a chain the account takes USDC on — the server holds it to that
 * (`agg/routes.ts`); the page names where before the person confirms.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { balanceAsItWas, usdOfRawText, withdrawEtaSeconds, withdrawFigures, withdrawFloorRaw, withdrawMostUsd, type WithdrawFigures } from '../../engine/agg-money.ts';

/* ------------------------------------------------------------- the status */

/** What the status route adds for the money (`agg/routes.ts`). */
export type MoneyStatus = Readonly<{ money?: unknown; feeBips?: unknown; buyVenues?: unknown; appMode?: unknown }>;

/**
 * AGG's mode, as the status and the account routes say it (`appMode`): `live` — real money; `paper` — AGG's «Paper
 * trading», made-up money; `unknown` — not read, or not said. Anything but the two words is `unknown`.
 */
export type AppMode = 'live' | 'paper' | 'unknown';
export function appModeOf(raw: unknown): AppMode {
  const mode = (raw as { appMode?: unknown } | null)?.appMode;
  return mode === 'live' || mode === 'paper' ? mode : 'unknown';
}

/**
 * The money an account's figures were read in — the account route's `balanceMode`: `live` real, `paper` made up. An
 * answer that does not say is read by AGG's mode, and a mode not known is never called real (`unknown`).
 */
export function fundsModeOf(raw: unknown): AppMode {
  const said = (raw as { balanceMode?: unknown } | null)?.balanceMode;
  return said === 'live' || said === 'paper' ? said : appModeOf(raw);
}

/** Whether figures in this mode stay apart from real dollars: on paper, and wherever the mode is not known to be live. */
export const notRealMoney = (mode: AppMode): boolean => mode !== 'live';

/** Whether money may go in or out: only on real money. Paper, or a mode not read, offers neither «Add» nor «Withdraw». */
export const moneyMoves = (mode: AppMode): boolean => mode === 'live';

/** Whether the deployment shows the account's money: the status says so. */
export const moneyOn = (status: unknown): boolean => (status as MoneyStatus | null)?.money === true;

/**
 * Whether a buy of this size is paid from the person's own wallet: where the deployment allows it (`selfCustody` in the
 * status), unless the balance already at AGG covers the buy — that money is spent first, so it is never left behind.
 * A balance not read yet covers nothing.
 */
export const paysFromOwnWallet = (status: unknown, managedUsd: number | null, spendUsd: number): boolean =>
  (status as { selfCustody?: unknown } | null)?.selfCustody === true && !(typeof managedUsd === 'number' && managedUsd >= spendUsd);

/**
 * The wallet the ticket's figures are asked for, or none — then they come from the preview, which fills nothing. A
 * signed-in wallet's quote is priced against its balance at AGG: where the buy is paid from the person's own wallet that
 * balance is empty, the quote says so, and the ticket would stop before the wallet is ever asked. So there the figures
 * are the preview's, and the wallet's own quote is read at Review.
 */
export function quoteWalletOf(o: Readonly<{ signed: string | null; trading: boolean; unread: boolean; status: unknown; managedUsd: number | null; spendUsd: number }>): string | null {
  if (!o.trading || o.unread || o.signed === null) return null;
  return paysFromOwnWallet(o.status, o.managedUsd, o.spendUsd) ? null : o.signed;
}

/** The venues a buy fills on here, when the status names them; null otherwise. */
export function buyVenuesOf(status: unknown): readonly string[] | null {
  const raw = (status as MoneyStatus | null)?.buyVenues;
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string').slice(0, 32) : null;
}

/* ------------------------------------------------------------- the account */

export type MoneyChain = Readonly<{ chainId: number; name: string }>;
export type MoneyAccount = Readonly<{
  /** Free to spend or withdraw; null when AGG did not say. */
  availableUsd: number | null;
  /** Held for orders and trades in progress. */
  reservedUsd: number;
  /** Where the dollars sit, by chain. */
  byChain: Readonly<Record<string, number>>;
  /** Where to add USDC: the address and its chains, still being made, or not open (trading closed). */
  deposit: Readonly<{ state: 'ready'; address: string; chains: readonly MoneyChain[] }> | Readonly<{ state: 'preparing' }> | null;
  /** The chains a withdrawal may go to. */
  withdrawTo: readonly MoneyChain[];
  /** AGG's mode when this was read. */
  mode: AppMode;
  /** The money the figures above are in (`fundsModeOf`): what the card marks. */
  funds: AppMode;
  /** How the wallet signed in: its own key, a smart wallet's contract, or not known (a session from before). */
  signer: 'key' | 'contract' | 'unknown';
  /** The chain the wallet signed in on, when known. */
  signedChain: number | null;
}>;

const EVM = /^0x[0-9a-fA-F]{40}$/;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const chainsOf = (raw: unknown): MoneyChain[] =>
  (Array.isArray(raw) ? raw : [])
    .slice(0, 12)
    .map((c) => ({ chainId: Number((c as { chainId?: unknown } | null)?.chainId), name: String((c as { name?: unknown } | null)?.name ?? '').slice(0, 40) }))
    .filter((c) => Number.isSafeInteger(c.chainId) && c.chainId > 0 && c.name.length > 0);

/** The account route's answer, read: what is free, what is held, where it sits, where to add and where it may go. */
export function readAccount(raw: unknown): MoneyAccount | null {
  const body = raw as { balance?: unknown; deposit?: unknown; withdrawTo?: unknown } | null;
  if (!body || typeof body !== 'object' || !body.balance || typeof body.balance !== 'object') return null;
  const balance = body.balance as { availableUsd?: unknown; reservedUsd?: unknown; tokens?: unknown };
  const byChain: Record<string, number> = {};
  for (const t of Array.isArray(balance.tokens) ? balance.tokens.slice(0, 12) : []) {
    for (const c of Array.isArray((t as { chains?: unknown })?.chains) ? ((t as { chains: unknown[] }).chains.slice(0, 24) as { chainId?: unknown; usd?: unknown }[]) : []) {
      const id = Number(c?.chainId);
      const usd = num(c?.usd);
      if (Number.isSafeInteger(id) && usd !== null && usd > 0) byChain[String(id)] = Math.round(((byChain[String(id)] ?? 0) + usd) * 1e6) / 1e6;
    }
  }
  const d = body.deposit as { state?: unknown; address?: unknown; chains?: unknown } | null | undefined;
  const deposit = d && d.state === 'ready' && typeof d.address === 'string' && EVM.test(d.address) ? { state: 'ready' as const, address: d.address, chains: chainsOf(d.chains) } : d && d.state === 'preparing' ? { state: 'preparing' as const } : null;
  const available = num(balance.availableUsd);
  const extra = body as { signer?: unknown; signedChain?: unknown };
  const signer = extra.signer === 'key' || extra.signer === 'contract' ? extra.signer : 'unknown';
  const signedChain = typeof extra.signedChain === 'number' && Number.isSafeInteger(extra.signedChain) && extra.signedChain > 0 ? extra.signedChain : null;
  return { availableUsd: available !== null && available >= 0 ? available : null, reservedUsd: Math.max(0, num(balance.reservedUsd) ?? 0), byChain, deposit, withdrawTo: chainsOf(body.withdrawTo), mode: appModeOf(raw), funds: fundsModeOf(raw), signer, signedChain };
}

/**
 * What the card offers: «Add» — on real money, with trading open and an address to add to; «Withdraw» — on real money,
 * with something free to send and a chain to send it to. On paper, or a mode not read, neither.
 */
export function moneyOffers(account: MoneyAccount | null, trading: boolean): Readonly<{ add: boolean; withdraw: boolean }> {
  if (!account || !moneyMoves(account.mode)) return { add: false, withdraw: false };
  return { add: trading && account.deposit !== null, withdraw: account.availableUsd !== null && account.availableUsd >= 0.01 && account.withdrawTo.length > 0 };
}

/**
 * Whether a withdrawal to this chain needs the person's word that they hold the address there too: a smart wallet's
 * address on another chain than the one it signed in on may belong to no one (a Safe deployed on one chain only). A
 * wallet that signed with its own key holds the address everywhere.
 */
export const needsOtherChainWord = (account: Pick<MoneyAccount, 'signer' | 'signedChain'>, chainId: number): boolean => account.signer !== 'key' && account.signedChain !== chainId;

/** The chain a withdrawal goes to first: of those it may, the one that holds the most of the balance; else the first. */
export function firstChain(withdrawTo: readonly MoneyChain[], byChain: Readonly<Record<string, number>>): number | null {
  if (withdrawTo.length === 0) return null;
  return [...withdrawTo].sort((a, b) => (byChain[String(b.chainId)] ?? 0) - (byChain[String(a.chainId)] ?? 0))[0]!.chainId;
}

/* ------------------------------------------------------------- what to do when it fails */

/** A failure in words a person can act on: sign in again, wait, pick another network, ask less or more, try later. */
export type MoneyProblem = 'signIn' | 'busy' | 'chain' | 'more' | 'least' | 'route' | 'paper' | 'unread' | 'smart' | 'other';

/**
 * A route's failure, read: what to do, and AGG's own words where nothing of ours says it better. Money closed
 * (`FUNDING_OFF`) is called paper only where the page knows AGG runs on paper (`mode`); otherwise the mode was not read.
 */
export function problemOf(status: number, body: unknown, mode: AppMode = 'unknown'): Readonly<{ problem: MoneyProblem; words: string | null }> {
  const e = (body as { error?: { code?: unknown; message?: unknown } } | null)?.error;
  const code = typeof e?.code === 'string' ? e.code : null;
  const words = typeof e?.message === 'string' ? e.message.slice(0, 200) : null;
  if (status === 401 || code === 'SESSION_EXPIRED' || code === 'NOT_LINKED' || code === 'UNAUTHORIZED') return { problem: 'signIn', words: null };
  if (status === 429 || code === 'RATE_LIMITED') return { problem: 'busy', words: null };
  if (code === 'FUNDING_OFF') return { problem: mode === 'paper' ? 'paper' : 'unread', words: null };
  if (code === 'VALIDATION_ERROR' && words !== null && /smart wallet/i.test(words)) return { problem: 'smart', words: null };
  if (code === 'VALIDATION_ERROR' && words !== null && /chain/i.test(words)) return { problem: 'chain', words: null };
  return { problem: 'other', words };
}

/* ------------------------------------------------------------- the preview */

export type PreviewView =
  /*
   * `receiveRaw` — what arrives, as AGG wrote it: the figure the person confirms, sent with the withdrawal; `floorUsd` —
   * the least it may deliver and still go; `expiresAt` — when AGG's figure stops holding (ms), asked again before then.
   */
  | Readonly<{ kind: 'ready'; figures: WithdrawFigures; etaMinutes: number; receiveRaw: string; floorUsd: number | null; expiresAt: number | null }>
  | Readonly<{ kind: 'no'; problem: MoneyProblem; mostUsd: number | null; words: string | null }>;

/**
 * A withdrawal's preview as the card says it: what arrives, the fee, about how long — or why it cannot go and what to
 * do: ask less (with the most that can go), ask more, wait for a route.
 */
export function previewView(raw: unknown, ctx: Readonly<{ availableUsd: number | null; onChainUsd: number | null; amountUsd: number }>): PreviewView {
  const p = (raw as { preview?: unknown } | null)?.preview as { status?: unknown; amountRaw?: unknown; receiveRaw?: unknown; feeRaw?: unknown; maxDeliverableRaw?: unknown; reason?: unknown; providerReason?: unknown; expiresAt?: unknown } | undefined;
  if (!p || typeof p !== 'object') return { kind: 'no', problem: 'other', mostUsd: null, words: null };
  const most = withdrawMostUsd(ctx.availableUsd, usdOfRawText(typeof p.maxDeliverableRaw === 'string' ? p.maxDeliverableRaw : null));
  if (p.status === 'quoted' && typeof p.amountRaw === 'string') {
    const figures = withdrawFigures({ amountRaw: p.amountRaw, receiveRaw: typeof p.receiveRaw === 'string' ? p.receiveRaw : null, feeRaw: typeof p.feeRaw === 'string' ? p.feeRaw : null });
    if (figures && typeof p.receiveRaw === 'string') {
      const until = typeof p.expiresAt === 'string' ? Date.parse(p.expiresAt) : NaN;
      return { kind: 'ready', figures, etaMinutes: Math.ceil(withdrawEtaSeconds(ctx.onChainUsd, ctx.amountUsd) / 60), receiveRaw: p.receiveRaw, floorUsd: usdOfRawText(withdrawFloorRaw(p.receiveRaw)), expiresAt: Number.isFinite(until) ? until : null };
    }
  }
  const reason = p.reason;
  const words = typeof p.providerReason === 'string' ? p.providerReason.slice(0, 200) : null;
  if (reason === 'insufficient' || reason === 'above_max') return { kind: 'no', problem: 'more', mostUsd: most, words: null };
  if (reason === 'below_minimum' || reason === 'fee_exceeds') return { kind: 'no', problem: 'least', mostUsd: null, words: null };
  if (reason === 'route_unavailable') return { kind: 'no', problem: 'route', mostUsd: null, words: null };
  return { kind: 'no', problem: 'other', mostUsd: null, words };
}

/** How soon a figure on screen is asked again: a moment before AGG's own time runs out, and at least every 20 s. */
export function previewAgainIn(expiresAt: number | null, now: number): number {
  const most = 20_000;
  if (expiresAt === null) return most;
  return Math.max(1_000, Math.min(most, expiresAt - now - 2_000));
}

/**
 * The person's click on «Withdraw», read against a preview asked for that moment: `go` — what arrives now is not below
 * what they saw, sent with the figure they saw; `again` — it fell, or AGG no longer quotes it: the new figure is shown
 * and they confirm once more; nothing goes until they do.
 */
export function confirmOf(shown: Extract<PreviewView, { kind: 'ready' }>, fresh: PreviewView): Readonly<{ kind: 'go'; receiveRaw: string } | { kind: 'again'; preview: PreviewView }> {
  if (fresh.kind === 'ready' && BigInt(fresh.receiveRaw) >= BigInt(shown.receiveRaw)) return { kind: 'go', receiveRaw: shown.receiveRaw };
  return { kind: 'again', preview: fresh };
}

/* ------------------------------------------------------------- the withdrawal on its way */

export type WithdrawalPhase = 'moving' | 'done' | 'partly' | 'failed' | 'unknown';
export type WithdrawalView = Readonly<{ id: string; phase: WithdrawalPhase; receivedUsd: number | null; error: string | null }>;

/** AGG's withdrawal, as the card says it: on its way, arrived, arrived in part, not sent, or not said yet. */
export function withdrawalView(raw: unknown): WithdrawalView | null {
  const w = raw as { withdrawalId?: unknown; phase?: unknown; completedRaw?: unknown; errorMessage?: unknown } | null;
  if (!w || typeof w.withdrawalId !== 'string' || w.withdrawalId.length === 0 || w.withdrawalId.length > 120) return null;
  const phase: WithdrawalPhase = w.phase === 'in_flight' || w.phase === 'sending' ? 'moving' : w.phase === 'completed' ? 'done' : w.phase === 'partial' ? 'partly' : w.phase === 'failed' ? 'failed' : 'unknown';
  return { id: w.withdrawalId, phase, receivedUsd: usdOfRawText(typeof w.completedRaw === 'string' ? w.completedRaw : null), error: typeof w.errorMessage === 'string' ? w.errorMessage.slice(0, 200) : null };
}

/** Whether the card stops reading: AGG said how it ended. */
export const ended = (phase: WithdrawalPhase): boolean => phase === 'done' || phase === 'partly' || phase === 'failed';

export type SendView = Readonly<{ kind: 'taken'; view: WithdrawalView } | { kind: 'refused'; problem: MoneyProblem; words: string | null } | { kind: 'repriced'; preview: unknown } | { kind: 'unknown' }>;

/**
 * What a send came to: taken (and how it stands), refused (nothing created — what to do), repriced (nothing sent: what
 * arrives fell below the floor of the figure confirmed — the new preview, to confirm again), or not known — and nothing
 * is said of money that did or did not go.
 *
 * `again` — this is not the first send of this request: the first may have reached AGG and its answer been lost, so
 * only AGG's own «taken» is read; a refusal now (a session that ended, too many requests, a figure that moved because
 * the first already took the money, a mode not read) says nothing of the first, and the withdrawal stays «checking».
 */
export function sendView(status: number, raw: unknown, again = false): SendView {
  const send = (raw as { send?: { outcome?: unknown; withdrawal?: unknown; failure?: unknown; preview?: unknown } } | null)?.send;
  if (status >= 200 && status < 300 && send?.outcome === 'accepted') {
    const view = withdrawalView(send.withdrawal);
    return view ? { kind: 'taken', view } : { kind: 'unknown' };
  }
  if (again) return { kind: 'unknown' };
  if (status >= 200 && status < 300 && send?.outcome === 'repriced') return { kind: 'repriced', preview: send.preview ?? null };
  if (status >= 200 && status < 300 && send?.outcome === 'refused') {
    const f = send.failure as { code?: unknown; message?: unknown } | undefined;
    return { kind: 'refused', ...problemOf(400, { error: f }) };
  }
  if (status >= 200 && status < 300) return { kind: 'unknown' };
  /* A route's own refusal before anything reached AGG (a session, a chain, the site): nothing was created. */
  if (status >= 400 && status < 500) return { kind: 'refused', ...problemOf(status, raw) };
  return { kind: 'unknown' };
}

/* ------------------------------------------------------------- kept in this browser */

/**
 * A withdrawal asked for and not yet ended, kept before it goes: `requestId` — the one id it is ever sent under;
 * `receiveRaw` — the figure the person confirmed; `before` — what was free when they asked, to tell later whether the
 * balance shows it gone; `otherChain` — their word that they hold the address on that chain (a smart wallet's).
 */
export type KeptWithdrawal = Readonly<{ requestId: string; amount: string; chainId: number; withdrawalId: string | null; receiveUsd: number | null; receiveRaw: string | null; etaMinutes: number | null; at: number; before: number | null; otherChain: boolean }>;

/** Under the withdrawal routes the Cookie Policy names (`rxn.withdraw.*`): this browser only, never sent. */
export const keptKey = (wallet: string): string => `rxn.withdraw.agg.${wallet.toLowerCase()}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** A kept withdrawal, read whole or not at all; one older than a day is let go — AGG's own list holds it. */
export function readKept(text: string | null, now: number): KeptWithdrawal | null {
  if (!text) return null;
  try {
    const k = JSON.parse(text) as Partial<KeptWithdrawal> | null;
    if (!k || typeof k.requestId !== 'string' || !UUID.test(k.requestId) || typeof k.amount !== 'string' || !/^\d{1,9}(\.\d{1,6})?$/.test(k.amount)) return null;
    if (!Number.isSafeInteger(k.chainId) || (k.chainId as number) <= 0 || typeof k.at !== 'number' || !(now - k.at < 86_400_000)) return null;
    const eta = typeof k.etaMinutes === 'number' && Number.isInteger(k.etaMinutes) && k.etaMinutes > 0 && k.etaMinutes <= 60 ? k.etaMinutes : null;
    const receiveRaw = typeof k.receiveRaw === 'string' && /^\d{1,15}$/.test(k.receiveRaw) ? k.receiveRaw : null;
    const before = typeof k.before === 'number' && Number.isFinite(k.before) && k.before >= 0 ? k.before : null;
    return { requestId: k.requestId, amount: k.amount, chainId: k.chainId as number, withdrawalId: typeof k.withdrawalId === 'string' && k.withdrawalId.length <= 120 ? k.withdrawalId : null, receiveUsd: typeof k.receiveUsd === 'number' && Number.isFinite(k.receiveUsd) ? k.receiveUsd : null, receiveRaw, etaMinutes: eta, at: k.at, before, otherChain: k.otherChain === true };
  } catch {
    return null;
  }
}

/*
 * A send whose answer was lost. Within the page that sent it, the same request is sent again for a short while
 * (`REPEAT_MS` after the person's click) — AGG takes one request id once. After that, and after any reload, nothing is
 * sent: the withdrawal is looked for in AGG's own activity by its amount, chain and time (`withdrawals?…`), and the
 * balance is read beside it.
 */

/** How long after the person's click the page that sent a withdrawal may send the same request again. */
export const REPEAT_MS = 90_000;
/** Past this, no send of the request can still be on its way to AGG: the last repeat and its answer's wait are over. */
export const SETTLE_MS = 4 * 60_000;
/** Past this, a withdrawal AGG does not list was never made. */
export const NO_RECORD_MS = 15 * 60_000;

/** Whether this page may send the request again: it sent it itself, and the person's click is recent. */
export const mayRepeat = (kept: Pick<KeptWithdrawal, 'at'>, sentHere: boolean, now: number): boolean => sentHere && now - kept.at < REPEAT_MS;

/**
 * A withdrawal AGG has not listed, read with the balance: `checking` — a send may still be on its way, keep looking;
 * `notSent` — none can be any more, and the balance shows nothing gone (`balanceSame`); `noRecord` — long past, and
 * AGG lists none: it was never made, whatever the balance did since (a buy may have spent from it); `unclear` — none
 * can be on its way, AGG lists none yet, and the balance is lower: the card pauses and the person checks again.
 */
export type Unlisted = 'checking' | 'notSent' | 'noRecord' | 'unclear';
export function unlistedOf(kept: Pick<KeptWithdrawal, 'at' | 'before'>, balanceUsd: number | null, now: number): Unlisted {
  const age = now - kept.at;
  if (age < SETTLE_MS) return 'checking';
  if (balanceAsItWas(kept.before, balanceUsd) === true) return 'notSent';
  if (age >= NO_RECORD_MS) return 'noRecord';
  return 'unclear';
}

/** How long before the card looks again, the `n`-th time: soon at first, then less often — never a wall of requests. */
export function lookAgainIn(n: number): number {
  const steps = [4_000, 4_000, 8_000, 15_000, 30_000];
  return steps[Math.max(0, Math.min(n, steps.length - 1))]!;
}
/** After this many looks with nothing new, the card stops looking by itself and offers «Check again». */
export const LOOKS_BEFORE_PAUSE = 12;

/** Whether «Your balance is as it was» may be said after a withdrawal that ended with nothing delivered: only when read. */
export const balanceSame = (kept: Pick<KeptWithdrawal, 'before'>, balanceUsd: number | null): boolean => balanceAsItWas(kept.before, balanceUsd) === true;

/* ------------------------------------------------------------- words */

/** What a typed sum keeps: digits and one point, a comma read as one, six decimals at most. */
export const amountText = (value: string): string =>
  value
    .replace(/,/g, '.')
    .replace(/[^0-9.]/g, '')
    .replace(/(\..*)\./g, '$1')
    .replace(/^(\d*\.\d{0,6}).*$/, '$1')
    .slice(0, 16);

/** A wallet as the card names it: «0x12ab…cd34». */
export const shortAddress = (a: string): string => (a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
