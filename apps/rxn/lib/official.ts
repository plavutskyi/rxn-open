/**
 * RXN's official accounts: the one list the footer, the bar, the legal and support pages, the agents' files
 * and the Telegram bot all read, so none of them can name an account the others do not. Anyone else who writes as RXN —
 * a «support» account, an «admin» in private messages, a bot that «verifies» a wallet — is not RXN.
 *
 * The channel is for announcements, the chat for questions, X the same as the channel.
 *
 * Pure. Relative imports only: `node --test` and the bot (`apps/rxn-bot`) import this module directly.
 */

export type OfficialId = 'channel' | 'chat' | 'x';

export type Official = Readonly<{ id: OfficialId; url: string; handle: string }>;

export const OFFICIAL: Readonly<Record<OfficialId, Official>> = {
  /** Announcements only: what RXN ships (and, with `RXN_TG_DIGEST=on`, the weekly digest) — nobody but RXN writes there. */
  channel: { id: 'channel', url: 'https://t.me/rxn_gg', handle: '@rxn_gg' },
  /** Questions and talk: people answer, and RXN's bot from the docs once `RXN_TG_COMMUNITY=on` (`communityOn`). */
  chat: { id: 'chat', url: 'https://t.me/rxn_gg_chat', handle: '@rxn_gg_chat' },
  /** RXN's one X profile. */
  x: { id: 'x', url: 'https://x.com/rxn_gg', handle: '@rxn_gg' },
};

/** In the order a person reads them: where the news is, where to ask, then X. */
export const OFFICIAL_ORDER: readonly OfficialId[] = ['channel', 'chat', 'x'];

/** RXN's own site: the only address a link in the chat from a newcomer may lead to. */
export const OFFICIAL_SITE = 'rxn.gg';

/** Where a question the docs do not answer goes. */
export const SUPPORT_PATH = '/support';

/** The words rxn.gg/support says of an account: `line` — always true; the others only where what they name is on. */
export type OfficialLine = 'line' | 'lineDigest' | 'lineBot';

/**
 * Which of an account's words /support says on this deployment: the channel names
 * the weekly digest only once it is made (`RXN_TG_DIGEST=on` with the channel), the chat names the bot's answers only
 * once the bot answers there (`communityOn`, the docs' `community` switch) — as the docs say it, never ahead of it.
 */
export function officialLine(id: OfficialId, on: Readonly<{ community: boolean; digest: boolean }>): OfficialLine {
  if (id === 'channel' && on.digest) return 'lineDigest';
  if (id === 'chat' && on.community) return 'lineBot';
  return 'line';
}
