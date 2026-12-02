/**
 * A stand-in for Privy — its API at `auth.privy.io`, its hidden frame and its node — answering in exactly the shapes
 * Privy's own client (`@privy-io/js-sdk-core` 0.80.0) sends and reads, for the email wallet's tests and for a local
 * stand. One place, so the tests that drive Privy's real client through it and the stand a browser walks agree:
 *
 * - sign-in with an email: `POST /api/v1/passwordless/init` `{email}` → `{success}`; `POST /api/v1/passwordless/authenticate`
 *   `{email, code, mode}` → a session (any six digits are right, `000000` is wrong);
 * - the session: `POST /api/v1/sessions` `{refresh_token}`, `GET /api/v1/users/me`, `POST /api/v1/sessions/logout`;
 * - the wallet, in Privy's TEE mode: `POST /api/v1/wallets` `{chain_type}` makes it; `POST /api/v1/wallets/:id/rpc`
 *   `{chain_type, method, params}` signs — only with `privy-authorization-signature` over that very request, made by the
 *   frame's signer, which this checks the way Privy's server does; and with the app's MFA on for every wallet operation,
 *   only after the second step's code passed a moment ago (`{code: 'mfa_required'}` otherwise);
 * - the frame's messages (`{id, event, data}` → `{id, event, data}` or `{id, event, error: {type, message}}`):
 *   `privy:iframe:ready`, `privy:user-signer:sign` `{accessToken, message}` → `{signature}`, and the second step —
 *   `privy:mfa:init-enrollment` `{method, accessToken}` → `{method, secret, authUrl}`, `privy:mfa:submit-enrollment`
 *   `{method, code, accessToken}` → `{}`, `privy:mfa:verify` `{accessToken, mfaMethod, mfaCode, relyingParty}` → `{}`,
 *   a wrong code `missing_or_invalid_mfa`;
 * - the card provider's signed address: `POST /api/v1/plugins/moonpay_on_ramp/sign` `{address, config, useSandbox}` →
 *   `{signedUrl, externalTransactionId}`;
 * - a card purchase through Meld (`@privy-io/routes` 0.5.2, `@privy-io/api-types` 0.25.0): `PUT
 *   /api/v1/onramp/fiat/provider_quotes` `{source: {asset, amount}, destination: {asset, chain, address}, environment}` →
 *   `{quotes: [{provider, sub_provider, payment_method, …}], provider_errors?}` — a Meld quote only when the app's
 *   funding options name Meld for a card; `POST /api/v1/onramp/fiat/provider_session_url` `{source, destination, provider,
 *   sub_provider?, payment_method, redirect_url?}` → `{type: 'url', session_id, url}` — Meld's own page with a one-time
 *   session (`meldPage: 'meld'`), or a provider's page that names the wallet (`'provider'`);
 * - Privy's node: the JSON-RPC its client asks before it signs a transaction.
 *
 * What stands in for the enclave is `signer`, given by whoever uses this. Nothing here reaches a network.
 */

import { createHash } from 'node:crypto';

export const PRIVY_ORIGIN = 'https://auth.privy.io';
/** How long Privy keeps a passed code before it asks again, by its own default. */
export const MFA_CACHE_MS = 15 * 60_000;

const b64url = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

/** JSON as RFC 8785 writes it — keys in order, nothing undefined — what the frame's signer signs and Privy's server checks. */
export function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonical(item === undefined ? null : item)).join(',')}]`;
  const keys = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
}

/** The frame's signer, stood in for: a digest of exactly what it was handed. */
export const userSignature = (message) => createHash('sha256').update(message).digest('base64');

/**
 * Privy as one app sees it. `config` — the app's public configuration; `signer` — `{typedData(data), message(message,
 * encoding), transaction(tx)}` giving hex signatures; `mfaEverywhere` — the app asks the second step for every wallet
 * operation (its `mfa_enforcement_mode`); `frameAsksCode` — the frame, not the API, holds a signature until a code comes.
 */
export function privyStandIn({ config, address, walletId = 'stand-wallet-0001', email = 'newcomer@example.com', signer, mfaEverywhere = (config.mfa_enforcement_mode ?? null) === 'ALL_WALLET_OPERATIONS', frameAsksCode = false, now = () => Date.now() }) {
  const state = {
    signedIn: false,
    wallet: false,
    mfa: false,
    mfaVerifiedAt: null,
    codesTaken: 0,
    codesRefused: 0,
    moonpayTo: null,
    /** What Meld's window is: Meld's own page with a session, or a provider's page naming a wallet (`meldTo`, else the one asked). */
    meldPage: 'meld',
    meldTo: null,
    /** Every body Privy's card routes got. */
    meld: [],
    /** Every API call as it came: `METHOD /path`. */
    asked: [],
    /** Every signature request, its body as Privy's server got it. */
    rpc: [],
    /** Every message the frame got: `event` and its data's keys. */
    frame: [],
    /** What came that is not answered here. */
    said: [],
  };
  const seconds = () => Math.floor(now() / 1000);
  const userId = 'did:privy:stand0000000000000000001';
  const token = (hours = 1) => `${b64url({ alg: 'ES256', typ: 'JWT', kid: 'stand' })}.${b64url({ sid: 'stand-session', iss: 'privy.io', iat: seconds(), aud: config.id, sub: userId, exp: seconds() + hours * 3600 })}.${b64url('stand-signature-stand-signature-stand-signature-stand-signature--')}`;
  const linkedWallet = () => ({ type: 'wallet', id: walletId, address, chain_type: 'ethereum', chain_id: 'eip155:1', wallet_client: 'privy', wallet_client_type: 'privy', connector_type: 'embedded', wallet_index: 0, recovery_method: 'privy-v2', imported: false, delegated: false, verified_at: seconds(), first_verified_at: seconds(), latest_verified_at: seconds() });
  const user = () => ({
    id: userId,
    created_at: seconds(),
    has_accepted_terms: false,
    is_guest: false,
    mfa_methods: state.mfa ? [{ type: 'totp', verified_at: seconds() }] : [],
    linked_accounts: [{ type: 'email', address: email, verified_at: seconds(), first_verified_at: seconds(), latest_verified_at: seconds() }, ...(state.wallet ? [linkedWallet()] : [])],
  });
  const session = (isNew = false) => ({ user: user(), token: token(), privy_access_token: null, refresh_token: 'stand-refresh-token', identity_token: token(), session_update_action: 'set', is_new_user: isNew });
  const reply = (body, status = 200) => ({ status, body });
  const verified = () => state.mfaVerifiedAt !== null && now() - state.mfaVerifiedAt <= MFA_CACHE_MS;
  const codeRight = (code) => /^[0-9]{6}$/.test(String(code)) && code !== '000000';

  /** The API: one request in — method, full URL, headers (lower-case names), body text — one answer out. */
  async function http({ method, url, headers = {}, body = null }) {
    const path = new URL(url).pathname;
    let json = null;
    try {
      json = body ? JSON.parse(body) : null;
    } catch {
      return reply({ error: 'Invalid JSON.', code: 'invalid_data' }, 400);
    }
    state.asked.push(`${method} ${path}`);
    if (headers['privy-app-id'] !== undefined && headers['privy-app-id'] !== config.id) return reply({ error: 'Invalid app id.', code: 'missing_or_invalid_privy_app_id' }, 400);
    if (method === 'GET' && path === `/api/v1/apps/${config.id}`) return reply(config);
    if (method === 'POST' && path === '/api/v1/analytics_events') return reply({});
    if (method === 'POST' && path === '/api/v1/passwordless/init') return typeof json?.email === 'string' ? reply({ success: true }) : reply({ error: 'Invalid email.', code: 'invalid_data' }, 400);
    if (method === 'POST' && path === '/api/v1/passwordless/authenticate') {
      if (json?.email !== email || !codeRight(json?.code)) return reply({ error: 'Invalid email and code combination', code: 'invalid_credentials' }, 422);
      const isNew = !state.signedIn && !state.wallet;
      state.signedIn = true;
      return reply(session(isNew));
    }
    if (method === 'POST' && path === '/api/v1/sessions/logout') {
      state.signedIn = false;
      return reply({});
    }
    if (!state.signedIn || !/^Bearer .+/.test(headers.authorization ?? '')) return reply({ error: 'Missing auth token.', code: 'missing_or_invalid_token' }, 401);
    if (method === 'POST' && path === '/api/v1/sessions') return reply(session());
    if (method === 'GET' && path === '/api/v1/users/me') return reply({ user: user() });
    if (method === 'POST' && path === '/api/v1/wallets') {
      if (json?.chain_type !== 'ethereum') return reply({ error: 'Invalid chain type.', code: 'invalid_data' }, 400);
      state.wallet = true;
      return reply({ id: walletId, address, chain_type: 'ethereum', policy_ids: [], additional_signers: [], owner_id: 'stand-owner', created_at: now(), exported_at: null, imported_at: null });
    }
    if (method === 'POST' && path === `/api/v1/wallets/${walletId}/rpc`) return signRequest({ url, headers, body: json });
    if (method === 'POST' && path === '/api/v1/plugins/moonpay_on_ramp/sign') {
      const config_ = json?.config ?? {};
      if (typeof json?.address !== 'string') return reply({ error: 'Invalid address.', code: 'invalid_data' }, 400);
      const externalTransactionId = `stand-${state.asked.length}`;
      // The widget's own parameters, as MoonPay's signed address names them; the signature is the stand's.
      const params = new URLSearchParams({ apiKey: 'pk_test_stand', currencyCode: String(config_.currencyCode ?? '').toLowerCase(), walletAddress: state.moonpayTo ?? json.address, ...(config_.quoteCurrencyAmount !== undefined ? { quoteCurrencyAmount: String(config_.quoteCurrencyAmount) } : {}), ...(config_.paymentMethod ? { paymentMethod: config_.paymentMethod } : {}), ...(config_.uiConfig?.theme ? { theme: config_.uiConfig.theme } : {}), ...(config_.uiConfig?.accentColor ? { colorCode: config_.uiConfig.accentColor } : {}), externalTransactionId });
      params.set('signature', createHash('sha256').update(params.toString()).digest('base64'));
      return reply({ signedUrl: `https://${json.useSandbox ? 'buy-sandbox' : 'buy'}.moonpay.com/?${params}`, externalTransactionId });
    }
    if (method === 'PUT' && path === '/api/v1/onramp/fiat/provider_quotes') {
      state.meld.push(json);
      const meld = (config.funding_config?.options ?? []).some((option) => option?.method === 'card' && option?.provider === 'meld');
      const shape = { destination_currency_symbol: 'USDC', destination_currency_icon_url: null, destination_network_icon_url: null };
      if (!meld) return reply({ ...shape, quotes: [], provider_errors: [{ provider: 'meld', error: 'Meld is not set up for this app.' }] });
      return reply({ ...shape, quotes: [{ provider: 'meld', sub_provider: 'TRANSAK', payment_method: 'CREDIT_DEBIT_CARD', payment_method_category: 'card', source_amount: Number(json?.source?.amount), source_currency_code: json?.source?.asset, destination_currency_code: 'USDC' }] });
    }
    if (method === 'POST' && path === '/api/v1/onramp/fiat/provider_session_url') {
      state.meld.push(json);
      if (json?.provider !== 'meld' || typeof json?.destination?.address !== 'string') return reply({ error: 'Invalid provider.', code: 'invalid_data' }, 400);
      const session_id = `stand-meld-${state.asked.length}`;
      const page =
        state.meldPage === 'provider'
          ? `https://global.transak.com/?${new URLSearchParams({ walletAddress: state.meldTo ?? json.destination.address, fiatAmount: String(json.source?.amount), fiatCurrency: String(json.source?.asset), cryptoCurrencyCode: 'USDC', network: 'arbitrum' })}`
          : `https://meldcrypto.com/?token=${session_id}`;
      return reply({ type: 'url', session_id, url: page });
    }
    state.said.push(`not answered: ${method} ${path}`);
    return reply({ error: 'The stand-in does not answer this.' }, 404);
  }

  /** A signature request, checked as Privy's server checks it: the frame's signer over this very request, the app's MFA. */
  async function signRequest({ url, headers, body }) {
    const expiry = headers['privy-request-expiry'];
    const payload = { version: 1, url, method: 'POST', headers: { 'privy-app-id': config.id, 'privy-request-expiry': expiry }, body };
    if (!expiry || Number(expiry) < now()) return reply({ error: 'Request expired.', code: 'invalid_data' }, 400);
    if (headers['privy-authorization-signature'] !== userSignature(Buffer.from(canonical(payload)).toString('base64'))) return reply({ error: 'Invalid authorization signature.', code: 'invalid_data' }, 401);
    if (mfaEverywhere && state.mfa && !verified()) return reply({ error: 'MFA verification required.', code: 'mfa_required' }, 403);
    state.rpc.push(body);
    const params = body?.params ?? {};
    if (body?.method === 'eth_signTypedData_v4') return reply({ method: body.method, data: { signature: await signer.typedData(params.typed_data), encoding: 'hex' } });
    if (body?.method === 'personal_sign') return reply({ method: body.method, data: { signature: await signer.message(params.message, params.encoding), encoding: 'hex' } });
    if (body?.method === 'eth_signTransaction') return reply({ method: body.method, data: { signed_transaction: await signer.transaction(params.transaction), encoding: 'rlp' } });
    state.said.push(`not signed: ${body?.method}`);
    return reply({ error: 'The stand-in does not sign this.', code: 'invalid_data' }, 400);
  }

  /** The hidden frame: one message in, its answer out. */
  function frame(message) {
    const data = message?.data ?? {};
    state.frame.push({ event: message?.event, keys: Object.keys(data).sort() });
    const answer = (out) => ({ id: message.id, event: message.event, data: out });
    const refuse = (type, text) => ({ id: message.id, event: message.event, error: { type, message: text } });
    /** No code, or a wrong one: Privy's client asks the person for one (again). Only a code given and refused is counted. */
    const wrong = (given) => {
      if (given !== undefined) state.codesRefused += 1;
      return refuse('missing_or_invalid_mfa', 'Invalid MFA code');
    };
    const signedIn = typeof data.accessToken === 'string' && state.signedIn;
    switch (message?.event) {
      case 'privy:iframe:ready':
        return answer({});
      case 'privy:user-signer:sign':
        if (!signedIn || typeof data.message !== 'string') return refuse('error', 'Not signed in.');
        if (frameAsksCode && state.mfa && !verified()) {
          if (!codeRight(data.mfaCode)) return wrong(data.mfaCode);
          state.mfaVerifiedAt = now();
          state.codesTaken += 1;
        }
        return answer({ signature: userSignature(data.message) });
      case 'privy:mfa:init-enrollment':
        if (!signedIn || data.method !== 'totp') return refuse('error', 'Not signed in.');
        return answer({ method: 'totp', secret: 'JBSWY3DPEHPK3PXP', authUrl: `otpauth://totp/RXN:${encodeURIComponent(email)}?secret=JBSWY3DPEHPK3PXP&issuer=RXN` });
      case 'privy:mfa:submit-enrollment':
        if (!signedIn || data.method !== 'totp') return refuse('error', 'Not signed in.');
        if (!codeRight(data.code)) return wrong(data.code);
        // Whether Privy counts the first code as a passed check is not known from its client: here it does not.
        state.mfa = true;
        return answer({});
      case 'privy:mfa:verify':
        if (!signedIn) return refuse('error', 'Not signed in.');
        if (data.mfaMethod !== 'totp' || !codeRight(data.mfaCode)) return wrong(data.mfaCode);
        state.mfaVerifiedAt = now();
        state.codesTaken += 1;
        return answer({});
      case 'privy:mfa:clear':
        return answer({});
      default:
        state.said.push(`frame not answered: ${message?.event}`);
        return refuse('error', 'The stand-in does not answer this.');
    }
  }

  /** Privy's node, for what its client asks before it signs a transaction: Arbitrum, an empty account, a quiet block. */
  function node({ id = 1, method, params = [] }) {
    const ok = (result) => ({ jsonrpc: '2.0', id, result });
    switch (method) {
      case 'eth_chainId':
        return ok('0xa4b1');
      case 'eth_getTransactionCount':
        return ok('0x0');
      case 'eth_estimateGas':
        return ok('0x186a0');
      case 'eth_gasPrice':
        return ok('0x989680');
      case 'eth_maxPriorityFeePerGas':
        return ok('0x0');
      case 'eth_getBlockByNumber':
        return ok({ number: '0x1', baseFeePerGas: '0x989680', gasLimit: '0x1c9c380', gasUsed: '0x0', timestamp: '0x1', hash: `0x${'11'.repeat(32)}`, transactions: [] });
      case 'eth_fillTransaction':
        // The client's viem asks this first and does the work itself when a node does not have it.
        return { jsonrpc: '2.0', id, error: { code: -32601, message: 'the method eth_fillTransaction does not exist' } };
      case 'eth_sendRawTransaction':
        return ok(`0x${createHash('sha256').update(String(params[0])).digest('hex')}`);
      default:
        state.said.push(`node not answered: ${method}`);
        return { jsonrpc: '2.0', id, error: { code: -32601, message: 'the stand has no such method' } };
    }
  }

  return { state, http, frame, node };
}
