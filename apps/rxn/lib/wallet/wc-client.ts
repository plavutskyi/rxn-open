import type SignClientType from '@walletconnect/sign-client';
import { WC_PROJECT_ID } from '../wc.ts';
import { HL } from '../network.ts';
import { sessionAccount, wcNamespaces, wcProvider, type WcAsk, type WcProvider, type WcSession } from './walletconnect.ts';

/**
 * WalletConnect's client in the browser: loaded only when the person opens the wallets' window or comes back
 * with a session — a build without the operator's project id never loads it. One client a page; its sessions are kept in
 * this browser (IndexedDB) by the client itself, so a wallet on the phone stays connected across visits until either
 * side lets go. Telemetry is off: the relay is all it talks to, with WalletConnect's RPC for the reads and Verify.
 */

type Client = InstanceType<typeof SignClientType>;

let client: Promise<Client> | null = null;
/** Each session's provider, by its topic: the client's events reach the one they are for, and only it. */
const providers = new Map<string, WcProvider>();
let onAsk: (ask: WcAsk) => void = () => {};
let onSent: (method: string) => void = () => {};

/**
 * Who hears each signature asked through a session (the store: «Confirm in MetaMask»), and that it has left for the
 * wallet — only then is the wallet's app brought forward on a phone, so it opens with the ask already in it.
 */
export function hearAsks(asked: (ask: WcAsk) => void, sent: (method: string) => void): void {
  onAsk = asked;
  onSent = sent;
}

/** The pairing's topic, as its link names it: `wc:<topic>@2?…`. */
const pairingOf = (uri: string): string | null => /^wc:([0-9a-f]{64})@2\?/.exec(uri)?.[1] ?? null;

function wcClient(): Promise<Client> {
  const projectId = WC_PROJECT_ID;
  if (!projectId) return Promise.reject(new Error('WalletConnect is not set up.'));
  client ??= import('@walletconnect/sign-client')
    .then(({ SignClient }) =>
      SignClient.init({
        projectId,
        telemetryEnabled: false,
        logger: 'error',
        metadata: { name: 'RXN', description: 'Perps on Hyperliquid', url: location.origin, icons: [`${location.origin}/apple-icon.png`] },
      }),
    )
    .then((c) => {
      c.on('session_update', ({ topic, params }) => {
        const provider = providers.get(topic);
        if (!provider) return;
        const session = c.session.get(topic) as unknown as WcSession;
        provider.update({ ...session, namespaces: params.namespaces as unknown as WcSession['namespaces'] });
      });
      c.on('session_event', ({ topic, params }) => providers.get(topic)?.event(params.event.name, params.event.data));
      c.on('session_request_sent', ({ topic, request }) => providers.has(topic) && onSent(request.method));
      const end = ({ topic }: { topic: string }) => {
        const provider = providers.get(topic);
        providers.delete(topic);
        provider?.ended();
      };
      c.on('session_delete', end);
      c.on('session_expire', end);
      return c;
    })
    .catch((error) => {
      client = null;
      throw error;
    });
  return client;
}

function provide(c: Client, session: WcSession): WcProvider {
  const provider = wcProvider({ client: c, session, network: HL.network, projectId: WC_PROJECT_ID!, onAsk: (ask) => onAsk(ask) });
  providers.set(session.topic, provider);
  return provider;
}

/** A pairing for the code or the app's link, and the session once the wallet approves it. */
export async function pair(): Promise<Readonly<{ uri: string; approved: Promise<Readonly<{ provider: WcProvider; session: WcSession }>> }>> {
  const c = await wcClient();
  const { uri, approval } = await c.connect({ optionalNamespaces: wcNamespaces(HL.network) });
  if (!uri) throw new Error('No pairing.');
  const approved = approval().then((s) => {
    const session = s as unknown as WcSession;
    if (!sessionAccount(session, HL.network)) {
      forget(session.topic);
      throw Object.assign(new Error('Your wallet gave no EVM account.'), { code: 'NO_EVM' });
    }
    return { provider: provide(c, session), session };
  });
  return { uri, approved };
}

/**
 * A pairing no longer offered: its topic let go, so the client does not keep listening for it — `later`, once its
 * proposal could no longer be answered (a phone that wakes may still bring the wallet's answer to an old one).
 */
export function dropPairing(uri: string, later = false): void {
  const topic = pairingOf(uri);
  if (!topic) return;
  // Never one a session was made through: that pairing goes with its session (`forget`).
  const drop = () =>
    void client
      ?.then(async (c) => {
        if (!(c.session.getAll() as unknown as { pairingTopic?: string }[]).some((s) => s.pairingTopic === topic)) await c.core.pairing.disconnect({ topic });
      })
      .catch(() => {});
  if (later) setTimeout(drop, 60_000);
  else drop();
}

/**
 * The session this browser kept, the newest with an EVM account — extended, so a person who comes back stays in. With
 * `since`, only one that settled after it (a session lasts seven days from its settling): one approved while the page
 * was away.
 */
export async function restore(since: number | null = null): Promise<Readonly<{ provider: WcProvider; session: WcSession }> | null> {
  const c = await wcClient();
  const now = Date.now() / 1000;
  const settledAfter = since === null ? 0 : since / 1000 + 7 * 86_400 - 120;
  const newest = () =>
    (c.session.getAll() as unknown as WcSession[])
      .filter((s) => s.expiry > now && s.expiry >= settledAfter && sessionAccount(s, HL.network))
      .sort((a, b) => b.expiry - a.expiry)[0];
  let session = newest();
  // A session approved while the page was away settles only once the relay brings the wallet's answer: a little after.
  if (!session && since !== null) {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        c.off('session_connect', done);
        resolve();
      };
      const timer = setTimeout(done, 30_000);
      c.on('session_connect', done);
    });
    session = newest();
  }
  if (!session) return null;
  // Extended when less than three days are left: a person who comes back stays in, without a word to the wallet each visit.
  if (session.expiry - now < 3 * 86_400) void c.extend({ topic: session.topic }).catch(() => {});
  return { provider: provide(c, session), session };
}

/** Let the wallet go: the session ends on both sides, and its pairing with it. */
export function forget(topic: string): void {
  providers.delete(topic);
  void client
    ?.then(async (c) => {
      const pairing = (c.session.getAll() as unknown as (WcSession & { pairingTopic?: string })[]).find((s) => s.topic === topic)?.pairingTopic;
      await c.disconnect({ topic, reason: { code: 6000, message: 'User disconnected.' } }).catch(() => {});
      if (pairing) await c.core.pairing.disconnect({ topic: pairing }).catch(() => {});
    })
    .catch(() => {
      /* Already gone on the wallet's side. */
    });
}
