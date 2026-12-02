/**
 * AGG with no balance of its own (`RXN_AGG_SELF_CUSTODY`): a person buys on Polymarket and the other venues AGG
 * routes to straight from what they hold — their Hyperliquid account (HyperCore) or their own EVM wallet. AGG prices the
 * route against that wallet's balances and asks it to sign each step; AGG holds no key and no money, and neither does RXN.
 * docs.agg.market/recipes/self-custody, …/self-custody-signing (read 17.11.2026).
 *
 * - **The quote** names the signing wallet (`signingAddress`): the wallet signed in, which AGG's wallet sign-in already
 *   linked to the account. `custodyWarnings` say what will not fill before anything is signed; `self_custody_app_fee`
 *   alone blocks nothing — it says RXN's fee cannot be collected on this trade, and the trade fills without it.
 * - **The fill** is RXN's to drive: the person's AGG session stays sealed on the server, so the page polls the status
 *   through RXN's routes, signs each request with the wallet it names, and hands the signatures back — until `terminal`.
 *   An empty list of requests means «keep polling», never «done».
 * - **Approvals** go as ordinary transactions the wallet sends (`approveMode: "user_broadcast"`): a browser wallet cannot
 *   sign an EIP-7702 authorization.
 * - **Hyperliquid orders** are signed with chainId 1337, which browser wallets refuse: the wallet approves, once, an
 *   agent key named `agg` (90 days), kept in this browser sealed, that signs those orders — it can trade the whole
 *   account, perps too, and cannot move its money; the person can turn it off. The rule for its name and lifetime is
 *   AGG's own.
 * - **Venues** — a fill from the person's own wallet trades Polymarket, Hyperliquid, Limitless, Predict, Myriad and TipRun;
 *   Kalshi, Novig and ProphetX need the person's own key at the venue, so they stay on the managed balance.
 *
 * Pure. Relative imports only: `node --test` imports this module directly, and the page reads it without a key or a wallet.
 */

import { guardAgent, guardMessage, guardSafe, guardTransaction, guardTyped, type GuardLimits, type GuardRefusal, type Moved, type VenueBook } from './agg-guard.ts';

export type { GuardLimits, VenueBook };

type Env = Readonly<Record<string, string | undefined>>;

export const SELF_CUSTODY_FLAG = 'RXN_AGG_SELF_CUSTODY';
const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment trades AGG from the person's own wallet: on only when its word says on. */
export const selfCustodyOn = (env: Env = process.env): boolean => ON.has((env[SELF_CUSTODY_FLAG] ?? '').trim().toLowerCase());

/** The venues a fill from the person's own wallet can trade, with no key of theirs at the venue. */
export const SELF_CUSTODY_VENUES = ['polymarket', 'hyperliquid', 'limitless', 'predict', 'myriad', 'tiprun'] as const;

/**
 * Venues that fill only with the person's own key at the venue (AGG's «Venue keys»): without one AGG answers
 * `quote_insufficient_balance` and says to leave them out. No one has given RXN such a key, so no quote names them.
 */
export const KEYED_VENUES = ['kalshi', 'novig', 'prophetx'] as const;

/** The venues open here that a quote may route to with no key of the person's at the venue. */
export const unkeyedVenues = (venues: readonly string[]): readonly string[] => venues.filter((v) => !(KEYED_VENUES as readonly string[]).includes(v));

/**
 * Whether an event can be bought here: some venue it trades on fills with no key of the person's at the venue
 * — `KEYED_VENUES` never do — and is open here, when the deployment names its venues (`buyVenues` on the status). An
 * event whose venues are not known is left to its quote. The showcase and the ticket read this one rule: «View only»
 * where it says no, and no button to buy.
 */
export function canBuyOn(eventVenues: readonly string[], open: readonly string[] | null = null): boolean {
  if (eventVenues.length === 0) return true;
  const here = open !== null && open.length > 0 ? new Set(open.map((v) => v.toLowerCase())) : null;
  return eventVenues.some((raw) => {
    const v = raw.toLowerCase();
    return !(KEYED_VENUES as readonly string[]).includes(v) && (here === null || here.has(v));
  });
}

/** The venues of an event no one here can buy on — what «View only» names. */
export const viewOnlyVenues = (eventVenues: readonly string[], open: readonly string[] | null = null): readonly string[] => eventVenues.filter((v) => !canBuyOn([v], open));

/** Of the venues open here, those a self-custody fill may route to. */
export const selfCustodyVenues = (venues: readonly string[]): readonly string[] => venues.filter((v) => (SELF_CUSTODY_VENUES as readonly string[]).includes(v));

/**
 * The venues a buy from the person's own wallet is routed to here: those whose whole path — every request AGG parks for
 * it, in the shapes the venue's own clients build — has passed end to end on the stand. Polymarket, paid from the
 * person's Polymarket wallet. The others AGG trades this way ask for steps not yet seen here (Limitless, Predict and
 * Myriad approvals the wallet sends and pays its chain's gas for; a Hyperliquid order signed by the `agg` key): a quote
 * comparing venues would otherwise send a first buy down a path no one has walked. Each joins once its own has passed.
 */
export const SELF_CUSTODY_PROVEN = ['polymarket'] as const;

/** Of the venues open here, those a buy from the person's own wallet is quoted on now. */
export const provenSelfVenues = (venues: readonly string[]): readonly string[] => selfCustodyVenues(venues).filter((v) => (SELF_CUSTODY_PROVEN as readonly string[]).includes(v));

/** Approvals as transactions the wallet sends: a browser wallet signs no EIP-7702 authorization. */
export const APPROVE_MODE = 'user_broadcast' as const;

/* ------------------------------------------------------------- the quote's warnings */

export type CustodyWarning = Readonly<{ reason: string; message: string }>;
export type Custody = Readonly<{
  /** What will not fill from this wallet, in AGG's words. */
  blocking: readonly CustodyWarning[];
  /** RXN's fee cannot be collected on this trade: it fills without it. */
  feeWaived: boolean;
}>;

/** The quote's `custodyWarnings`, read: `self_custody_app_fee` waives the fee and blocks nothing; any other blocks. */
export function readCustody(raw: unknown): Custody {
  const list = Array.isArray(raw) ? raw : [];
  const warnings: CustodyWarning[] = [];
  for (const w of list) {
    const reason = (w as { reason?: unknown } | null)?.reason;
    const message = (w as { message?: unknown } | null)?.message;
    if (typeof reason === 'string' && reason.length > 0) warnings.push({ reason, message: typeof message === 'string' ? message.slice(0, 400) : reason });
  }
  return { blocking: warnings.filter((w) => w.reason !== 'self_custody_app_fee'), feeWaived: warnings.some((w) => w.reason === 'self_custody_app_fee') };
}

/* ------------------------------------------------------------- what the wallet is asked to sign */

export type SignRequestType = 'eip712' | 'hl_l1_action' | 'personal_sign' | 'transaction' | 'eip7702_authorization' | 'safe_tx' | 'solana_transaction';
const TYPES: readonly string[] = ['eip712', 'hl_l1_action', 'personal_sign', 'transaction', 'eip7702_authorization', 'safe_tx', 'solana_transaction'];

export type SignRequest = Readonly<{
  stepId: string;
  type: SignRequestType;
  venue: string;
  signerAddress: string;
  chainId: number | null;
  payload: unknown;
  expiresAt: string;
  purpose: string | null;
  optional: boolean;
}>;

/** A list of AGG's pending requests, read defensively: an entry that does not read whole is left out. */
export function readRequests(raw: unknown): readonly SignRequest[] {
  const out: SignRequest[] = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    const x = r as Record<string, unknown> | null;
    if (!x || typeof x.stepId !== 'string' || x.stepId.length === 0 || x.stepId.length > 200) continue;
    if (typeof x.type !== 'string' || !TYPES.includes(x.type)) continue;
    if (typeof x.signerAddress !== 'string' || x.signerAddress.length === 0 || x.signerAddress.length > 64) continue;
    if (typeof x.expiresAt !== 'string') continue;
    const chainId = typeof x.chainId === 'number' && Number.isSafeInteger(x.chainId) && x.chainId > 0 ? x.chainId : null;
    out.push({
      stepId: x.stepId,
      type: x.type as SignRequestType,
      venue: typeof x.venue === 'string' ? x.venue : '',
      signerAddress: x.signerAddress,
      chainId,
      payload: x.payload,
      expiresAt: x.expiresAt,
      purpose: typeof x.purpose === 'string' ? x.purpose : null,
      optional: x.optional === true,
    });
  }
  return out;
}

const same = (a: string, b: string | null) => b !== null && a.toLowerCase() === b.toLowerCase();
const EVM = /^0x[0-9a-fA-F]{40}$/;

type TypedData = Readonly<{ domain?: { chainId?: number | string | bigint } & Record<string, unknown>; types: Record<string, unknown>; primaryType: string; message: Record<string, unknown> }>;
const isTypedData = (p: unknown): p is TypedData => {
  const t = p as TypedData | null;
  return !!t && typeof t === 'object' && typeof t.primaryType === 'string' && !!t.types && typeof t.types === 'object' && !!t.message && typeof t.message === 'object';
};

/** How one request is answered — data only; the page does the asking. */
/** `detail` — what the step moves and to whom, as the page says it on the step (`agg-guard.ts`). */
export type SignPlan =
  | Readonly<{ kind: 'typed'; by: 'wallet' | 'agent'; typedData: TypedData; chainId: number | null; detail?: string | null; share?: Readonly<{ to: string; raw: string }>; moved?: Moved }>
  | Readonly<{ kind: 'message'; message: string | Readonly<{ raw: string }> }>
  | Readonly<{ kind: 'safe'; typedData: TypedData; detail?: string | null }>
  | Readonly<{ kind: 'send'; chainId: number; to: string; value: string; data: string | null; detail?: string | null }>
  | Readonly<{ kind: 'skip'; why: 'not-ours' | 'expired' }>
  | Readonly<{ kind: 'refuse'; why: 'eip7702' | 'solana' | 'shape' | GuardRefusal }>;

/** A typed-data domain's chain: the wallet switches to it first — except Hyperliquid's own 1337, which no wallet has. */
function domainChain(typedData: TypedData): number | null {
  const raw = typedData.domain?.chainId;
  const n = typeof raw === 'bigint' ? Number(raw) : Number(raw);
  return Number.isSafeInteger(n) && n > 0 && n !== 1337 ? n : null;
}

/**
 * What to do with one request, for this wallet and its `agg` agent: sign it with the wallet, sign it with the agent
 * (a Hyperliquid order parked for the agent), send a transaction, or leave it — a request for another wallet (an app's
 * own payer), or one past its time. What a browser wallet cannot do is refused, never guessed: an EIP-7702
 * authorization (the fill goes with `user_broadcast`, so none should come), and a Solana transaction (no Solana wallet
 * funds a fill here).
 */
/**
 * RXN's rate a sale's fee step may pay: the rate AGG's quote names, only where it charges one, and never above
 * the deployment's own (`feeBips` of the status) — a quote naming more is held to the deployment's; without the
 * deployment's rate, or a fee the quote does not charge, nothing.
 */
export function saleFeeBips(rxn: Readonly<{ bips: number; charged: boolean }> | null | undefined, deployment: number | null | undefined): number {
  if (!rxn?.charged || !Number.isFinite(rxn.bips) || rxn.bips <= 0) return 0;
  const most = typeof deployment === 'number' && Number.isInteger(deployment) && deployment >= 0 && deployment <= 500 ? deployment : 0;
  return Math.min(Math.floor(rxn.bips), most);
}

export function planOf(req: SignRequest, ctx: Readonly<{ wallet: string; agent: string | null; now: number; limits: GuardLimits }>): SignPlan {
  const plan = rawPlanOf(req, ctx);
  /* Every step is held to the trade before the wallet is asked (`agg-guard.ts`): never a plan without its limits. */
  const limits = ctx.limits;
  if (plan.kind === 'skip' || plan.kind === 'refuse') return plan;
  /*
   * A withdrawal, and a sale, are signed as typed data by the wallet itself: no words, no transaction, no Safe's, nothing
   * for the `agg` key — the kinds of typed data each may sign are the guard's (`agg-guard.ts`).
   */
  if ((typeof limits.withdrawRaw === 'string' || typeof limits.sellShares === 'number') && !(plan.kind === 'typed' && plan.by === 'wallet')) return { kind: 'refuse', why: 'kind' };
  const guarded =
    plan.kind === 'message'
      ? guardMessage(plan.message, req.venue, limits)
      : plan.kind === 'typed'
        ? plan.by === 'agent'
          ? guardAgent(req, limits)
          : guardTyped(plan.typedData as never, ctx.wallet, req.venue, limits, req.purpose)
        : plan.kind === 'safe'
          ? guardSafe(plan.typedData.message, domainChainOf(plan.typedData), req.venue, limits)
          : guardTransaction(plan, req.venue, limits);
  if (!guarded.ok) return { kind: 'refuse', why: guarded.why };
  if (plan.kind === 'message') return plan;
  if (plan.kind === 'typed') return { ...plan, detail: guarded.detail, ...(guarded.share ? { share: guarded.share } : {}), ...(guarded.moved ? { moved: guarded.moved } : {}) };
  return { ...plan, detail: guarded.detail };
}

/** A typed-data domain's chain as a number, or null. */
const domainChainOf = (typed: TypedData): number | null => {
  const n = Number(typed.domain?.chainId ?? NaN);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** The plan by the request's shape alone, before the trade's limits — `planOf` holds it to them. */
export function rawPlanOf(req: SignRequest, ctx: Readonly<{ wallet: string; agent: string | null; now: number }>): SignPlan {
  if (!(Date.parse(req.expiresAt) > ctx.now)) return { kind: 'skip', why: 'expired' };
  const byWallet = same(req.signerAddress, ctx.wallet);
  const byAgent = same(req.signerAddress, ctx.agent);
  if (!byWallet && !byAgent) return { kind: 'skip', why: 'not-ours' };
  switch (req.type) {
    case 'eip712':
    case 'hl_l1_action': {
      if (!isTypedData(req.payload)) return { kind: 'refuse', why: 'shape' };
      return { kind: 'typed', by: byAgent && req.type === 'hl_l1_action' ? 'agent' : 'wallet', typedData: req.payload, chainId: domainChain(req.payload) };
    }
    case 'personal_sign': {
      const p = req.payload as string | { raw?: unknown };
      if (typeof p === 'string') return { kind: 'message', message: p };
      if (p && typeof p === 'object' && typeof p.raw === 'string' && /^0x[0-9a-fA-F]*$/.test(p.raw)) return { kind: 'message', message: { raw: p.raw } };
      return { kind: 'refuse', why: 'shape' };
    }
    case 'safe_tx':
      return isTypedData(req.payload) ? { kind: 'safe', typedData: req.payload } : { kind: 'refuse', why: 'shape' };
    case 'transaction': {
      const p = req.payload as { chainId?: unknown; to?: unknown; value?: unknown; data?: unknown } | null;
      const chainId = Number(p?.chainId ?? req.chainId);
      const value = p?.value === undefined ? '0' : String(p.value);
      if (!p || typeof p.to !== 'string' || !EVM.test(p.to) || !Number.isSafeInteger(chainId) || chainId <= 0 || !/^\d+$/.test(value)) return { kind: 'refuse', why: 'shape' };
      const data = typeof p.data === 'string' && /^0x[0-9a-fA-F]*$/.test(p.data) ? p.data : null;
      return { kind: 'send', chainId, to: p.to, value, data };
    }
    case 'eip7702_authorization':
      return { kind: 'refuse', why: 'eip7702' };
    case 'solana_transaction':
      return { kind: 'refuse', why: 'solana' };
  }
}

/** A venue order's own signature: Polymarket's pair or a Hyperliquid order — the step after which the trade may fill. */
export const isOrderStep = (stepId: string): boolean => stepId.startsWith('poly-sign-') || stepId.startsWith('hl-sign-');

/** An optional fee pre-sign (`purpose: "app_fee"`): signed only after the order's own signature went. */
export const isOptionalFee = (req: Pick<SignRequest, 'optional' | 'purpose'>): boolean => req.optional && req.purpose === 'app_fee';

/** A required fee asked once every order filled: declined, the fee goes uncollected and the trade itself is done. */
export const isPostFillFee = (req: Pick<SignRequest, 'optional' | 'purpose'>, ordersFilled: boolean): boolean => ordersFilled && !req.optional && req.purpose === 'app_fee';

/**
 * The requests to answer now, of those pending: this wallet's and its agent's, not answered yet, not past their time.
 * AGG's own order (its SDK's `orderSignatureRound`): an optional fee pre-sign waits until the order's signature went,
 * then goes in a round of its own; every other request — an optional referral or a sponsor among them — goes in one
 * batch with the order, required first, since AGG reads those right after the order and a later round comes too late.
 */
export function roundOf(pending: readonly SignRequest[], ctx: Readonly<{ wallet: string; agent: string | null; now: number; limits: GuardLimits; answered: ReadonlySet<string>; orderSubmitted: boolean }>): readonly SignRequest[] {
  const ours = pending.filter((r) => !ctx.answered.has(r.stepId) && planOf(r, ctx).kind !== 'skip');
  const eligible = ours.filter((r) => ctx.orderSubmitted || !isOptionalFee(r));
  const batch = eligible.some((r) => !isOptionalFee(r)) ? eligible.filter((r) => !isOptionalFee(r)) : eligible;
  return [...batch].sort((a, b) => Number(a.optional) - Number(b.optional));
}

/** How long the wallet's prompt is waited for: an optional fee pre-sign 55 s, as AGG's own client; anything else, the person's time. */
export const answerTimeoutMs = (req: Pick<SignRequest, 'optional' | 'purpose'>): number | undefined => (isOptionalFee(req) ? 55_000 : undefined);

/** What a step asks, in a word the page says it with — never a bare «sign». */
export type StepKind = 'order' | 'fee' | 'referral' | 'funding' | 'approval' | 'builder' | 'safe' | 'setup';
export function stepKind(req: Pick<SignRequest, 'stepId' | 'type' | 'purpose'>): StepKind {
  if (isOrderStep(req.stepId)) return 'order';
  if (req.purpose === 'app_fee' || req.purpose === 'fee') return 'fee';
  if (req.purpose === 'hl_referral' || req.purpose === 'referral_payout') return 'referral';
  if (req.purpose === 'funding' || req.purpose === 'funding_and_fee') return 'funding';
  if (/builder/i.test(req.stepId)) return 'builder';
  if (req.type === 'safe_tx') return 'safe';
  if (req.type === 'transaction') return 'approval';
  return 'setup';
}

/* ------------------------------------------------------------- how a fill stands */

/**
 * An order of a run: its venue, its fill so far, whether it reached the venue at all — and, where AGG states them, the
 * shares it filled (`shares`) and the dollars they took or brought (`usd`), from its six-decimal amounts.
 */
export type FillOrder = Readonly<{ venue: string; event: 'filled' | 'partial_fill' | 'failed' | null; placed: boolean; shares?: number; usd?: number }>;

/** An amount AGG states in six decimals, as a figure; null where it states none. */
const sixOf = (raw: unknown): number | null => (typeof raw === 'string' && /^\d{1,20}$/.test(raw) ? Number(raw) / 1e6 : typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw / 1e6 : null);

/** The status's `orders`, read: each order's venue, its fill so far, and whether it reached the venue at all. */
export function readOrders(raw: unknown): readonly FillOrder[] {
  const out: FillOrder[] = [];
  for (const o of Array.isArray(raw) ? raw.slice(0, 16) : []) {
    const x = o as { venue?: unknown; event?: unknown; venueOrderId?: unknown; matchedAt?: unknown; txHash?: unknown; status?: unknown; actualSharesRaw?: unknown; filledAmountRaw?: unknown; shares?: unknown; usd?: unknown } | null;
    if (!x || typeof x.venue !== 'string') continue;
    const event = x.event === 'filled' || x.event === 'partial_fill' || x.event === 'failed' ? x.event : null;
    const placed = event === 'filled' || event === 'partial_fill' || typeof x.venueOrderId === 'string' || typeof x.matchedAt === 'string' || typeof x.txHash === 'string';
    /* AGG's own six-decimal amounts; read again from a status this route already read, its figures. */
    const shares = sixOf(x.actualSharesRaw) ?? (typeof x.shares === 'number' && Number.isFinite(x.shares) && x.shares > 0 ? x.shares : null);
    const usd = sixOf(x.filledAmountRaw) ?? (typeof x.usd === 'number' && Number.isFinite(x.usd) && x.usd > 0 ? x.usd : null);
    out.push({ venue: x.venue.slice(0, 40), event, placed, ...(shares !== null && shares > 0 ? { shares } : {}), ...(usd !== null && usd > 0 ? { usd } : {}) });
  }
  return out;
}

/**
 * What a run filled, by AGG's own word on its orders: the shares and the dollars, each summed over the orders that name
 * them, null where none does — never the quote's figures in their place.
 */
export function filledOf(orders: readonly FillOrder[]): Readonly<{ shares: number | null; usd: number | null }> {
  const shares = orders.reduce<number | null>((sum, o) => (typeof o.shares === 'number' ? (sum ?? 0) + o.shares : sum), null);
  const usd = orders.reduce<number | null>((sum, o) => (typeof o.usd === 'number' ? (sum ?? 0) + o.usd : sum), null);
  return { shares: shares === null ? null : Math.round(shares * 1e6) / 1e6, usd: usd === null ? null : Math.round(usd * 1e6) / 1e6 };
}

/** Every order of the run reached a fill, whole or in part (AGG's `areOrdersFilled`); false with none yet. */
export const ordersFilled = (orders: readonly FillOrder[]): boolean => orders.length > 0 && orders.every((o) => o.event === 'filled' || o.event === 'partial_fill');

/**
 * What the page may say when the person stops signing or a step runs out: «nothing went» only while nothing was handed
 * to AGG and no order of the run reached a venue; otherwise the trade may stand, so the page keeps reading AGG's state
 * until it ends and says that — a person told «not sent» who holds shares buys again.
 */
export function stopOf(input: Readonly<{ submitted: boolean; orders: readonly FillOrder[] }>): 'nothing-went' | 'read-on' {
  return !input.submitted && !input.orders.some((o) => o.placed) ? 'nothing-went' : 'read-on';
}

/* ------------------------------------------------------------- signatures back */

export type SignatureEntry = Readonly<{ stepId: string; signature: string } | { stepId: string; txHash: string }>;

/** Signatures a page hands back, read whole or not at all: up to 32, each a step id and one of a hex signature or a hash. */
export function readSignatures(raw: unknown): readonly SignatureEntry[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 32) return null;
  const out: SignatureEntry[] = [];
  const seen = new Set<string>();
  for (const e of raw) {
    const x = e as { stepId?: unknown; signature?: unknown; txHash?: unknown } | null;
    if (!x || typeof x.stepId !== 'string' || x.stepId.length === 0 || x.stepId.length > 200 || seen.has(x.stepId)) return null;
    seen.add(x.stepId);
    const sig = typeof x.signature === 'string' && /^0x[0-9a-fA-F]{2,}$/.test(x.signature) && x.signature.length <= 2_000 ? x.signature : null;
    const tx = typeof x.txHash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(x.txHash) ? x.txHash : null;
    if ((sig === null) === (tx === null)) return null;
    out.push(sig !== null ? { stepId: x.stepId, signature: sig } : { stepId: x.stepId, txHash: tx! });
  }
  return out;
}

/* ------------------------------------------------------------- the Hyperliquid agent `agg` */

/** 90 days: the agent's life, as AGG approves it. */
export const AGG_AGENT_VALIDITY_MS = 7_776_000_000;
/** Approved again once it has less than a day left, so it never lapses in the middle of a fill. */
export const AGG_AGENT_MIN_LEFT_MS = 86_400_000;

/** `agg`, or `agg valid_until <ms>`: the names AGG reads as its agent. */
export const isAggAgentName = (name: unknown): boolean => typeof name === 'string' && (name === 'agg' || /^agg valid_until \d+$/.test(name));

/** Whether the agent this browser holds must be approved again: none held, not among the account's `agg` agents, or ending within a day. */
export function needsAggAgent(held: string | null, agents: readonly Readonly<{ address: string; name: string; validUntil: number | null }>[], now: number): boolean {
  if (!held) return true;
  return !agents.some((a) => same(a.address, held) && isAggAgentName(a.name) && typeof a.validUntil === 'number' && a.validUntil > now + AGG_AGENT_MIN_LEFT_MS);
}

/**
 * The wallet's `approveAgent` for the `agg` agent and its EIP-712 typed data, on the wallet's own chain
 * (`signatureChainId`), so a browser wallet signs it without switching. Field order and domain are Hyperliquid's.
 */
export function aggAgentApproval(input: Readonly<{ agentAddress: string; chainId: number; nonce: number; network: 'mainnet' | 'testnet'; name?: string }>) {
  if (!EVM.test(input.agentAddress)) throw new Error('Not an EVM address.');
  if (input.name !== undefined && !isAggAgentName(input.name)) throw new Error('Not an agg agent name.');
  const validUntil = input.nonce + AGG_AGENT_VALIDITY_MS;
  const action = {
    type: 'approveAgent' as const,
    signatureChainId: `0x${input.chainId.toString(16)}`,
    hyperliquidChain: input.network === 'testnet' ? 'Testnet' : 'Mainnet',
    agentAddress: input.agentAddress,
    /* A name given («Turn off») replaces that agent; none: a new one, named for its end, as AGG reads it. */
    agentName: input.name ?? `agg valid_until ${validUntil}`,
    nonce: input.nonce,
  };
  const typedData = {
    domain: { name: 'HyperliquidSignTransaction', version: '1', chainId: input.chainId, verifyingContract: '0x0000000000000000000000000000000000000000' },
    types: {
      'HyperliquidTransaction:ApproveAgent': [
        { name: 'hyperliquidChain', type: 'string' },
        { name: 'agentAddress', type: 'address' },
        { name: 'agentName', type: 'string' },
        { name: 'nonce', type: 'uint64' },
      ],
    },
    primaryType: 'HyperliquidTransaction:ApproveAgent' as const,
    message: { hyperliquidChain: action.hyperliquidChain, agentAddress: action.agentAddress, agentName: action.agentName, nonce: input.nonce },
  };
  return { action, typedData, validUntil };
}

/** Where this browser keeps the `agg` agent of one wallet — AGG's own key, so a key it approved is found again. */
export const aggAgentStoreKey = (wallet: string, network: 'mainnet' | 'testnet') => `agg:hl-agent:${network}:${wallet.toLowerCase()}`;
