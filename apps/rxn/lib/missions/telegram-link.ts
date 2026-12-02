/**
 * Telegram's login for the Telegram mission, the browser's part: where the button sends the person
 * (`oauth.telegram.org`, the login Telegram gives a bot's site) and the login Telegram sends back in the page's address.
 * The server checks what it says (`telegram.ts` `loginOf`): nothing here is trusted.
 *
 * Pure, for the browser and the server alike. Relative imports only: `node --test` imports this module directly.
 */

/** Telegram's login in the page's address, as `oauth.telegram.org` returns it: `#tgAuthResult=<base64 of JSON>`. */
export function loginFromHash(fragment: string): unknown {
  const m = /(?:^#?|&)tgAuthResult=([A-Za-z0-9_\-+/=]+)/.exec(fragment);
  if (!m) return null;
  try {
    const b64 = m[1]!.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))) as unknown;
  } catch {
    return null;
  }
}

/** Where the login button sends the person: Telegram's own page for RXN's bot, back to `returnTo`. */
export const loginUrlOf = (botId: string, origin: string, returnTo: string): string =>
  `https://oauth.telegram.org/auth?${new URLSearchParams({ bot_id: botId, origin, embed: '0', request_access: 'read', return_to: returnTo }).toString()}`;
