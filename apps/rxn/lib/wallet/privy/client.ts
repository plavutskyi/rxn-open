/**
 * Privy's client in this page, started on the first ask and never before: its code (`@privy-io/js-sdk-core`,
 * Privy's own low-level client — no window of its own, no script from another site) is imported here and nowhere else,
 * so a visit that never signs in with an email loads none of it.
 *
 * The person's wallet is Privy's embedded one: a plain EOA whose key lives in Privy's enclave, never in this page. Every
 * signature is asked of Privy's API and authorised by the person's own signer, which Privy keeps in a hidden frame of its
 * own origin (`auth.privy.io`) — the one frame this adds to the page, and the page's policy names it only in a build with
 * `RXN_PRIVY` (`lib/csp.ts`). The page hands the frame nothing but Privy's own messages and reads nothing else from it.
 */

import type Privy from '@privy-io/js-sdk-core';

/** The app's public name at Privy, as the build wrote it out: null in a build that names none. */
export const PRIVY_APP_ID: string | null = /^c[a-z0-9]{24}$/.test(process.env.NEXT_PUBLIC_PRIVY_APP_ID?.trim() ?? '') ? process.env.NEXT_PUBLIC_PRIVY_APP_ID!.trim() : null;

export type PrivySdk = Privy;

let started: Promise<PrivySdk> | null = null;

/** Privy's client, started once a page; a start that failed is tried again on the next ask. */
export function privyClient(): Promise<PrivySdk> {
  started ??= start().catch((error) => {
    started = null;
    throw error;
  });
  return started;
}

async function start(): Promise<PrivySdk> {
  if (!PRIVY_APP_ID) throw new Error('No Privy app.');
  const { default: PrivyClient, LocalStorage } = await import('@privy-io/js-sdk-core');
  const sdk = new PrivyClient({ appId: PRIVY_APP_ID, storage: new LocalStorage() });
  const frame = document.createElement('iframe');
  const url = sdk.embeddedWallet.getURL();
  const origin = new URL(url).origin;
  frame.src = url;
  frame.title = 'Privy';
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden;pointer-events:none';
  document.body.appendChild(frame);
  sdk.setMessagePoster({
    postMessage: (message, target, transfer) => frame.contentWindow?.postMessage(message, target, transfer ? [transfer] : undefined),
    reload: () => {
      frame.src = url;
    },
  });
  // Only Privy's own frame is heard, and only from Privy's origin: any other window's message is not this client's.
  window.addEventListener('message', (event) => {
    if (event.origin !== origin || event.source !== frame.contentWindow) return;
    try {
      sdk.embeddedWallet.onMessage(typeof event.data === 'string' ? JSON.parse(event.data) : event.data);
    } catch {
      /* Not one of the client's answers. */
    }
  });
  await sdk.initialize();
  return sdk;
}
