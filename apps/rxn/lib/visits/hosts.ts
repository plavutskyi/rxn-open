/**
 * The site a visit came from, by the host of the page that linked here (`document.referrer`, the host only: no path, no
 * query) — a site, never a person. Two counters read it: the transitions of the day (`entry.ts`) and the place a
 * browser came from when its link carried no tag (`lib/ref.ts`).
 *
 * Pure. No imports: `lib/ref.ts` and `entry.ts` both take it, and neither takes the other through it.
 */

const HOST = /^(?=.{3,64}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

/** The kinds of site a host is, as the counters name them; `direct` — no site, or this one. */
export const HOST_CHANNELS = ['direct', 'x', 'telegram', 'search', 'ai', 'listings', 'linkedin', 'reddit', 'youtube', 'discord', 'hyperliquid', 'other'] as const;
export type HostChannel = (typeof HOST_CHANNELS)[number];

/** A referrer's host as kept: lower case, without `www.`; null when it is no host. */
export function hostOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const h = raw.trim().toLowerCase().replace(/^www\./, '');
  return HOST.test(h) ? h : null;
}

export const ends = (host: string, ...names: string[]): boolean => names.some((n) => host === n || host.endsWith(`.${n}`));

/** The kind of site a host is: none or this site's own — `direct`; then X, Telegram, search, an assistant… or `other`. */
export function hostChannelOf(host: string | null, own = 'rxn.gg'): HostChannel {
  if (!host || ends(host, own, 'localhost')) return 'direct';
  if (ends(host, 'x.com', 't.co', 'twitter.com')) return 'x';
  if (ends(host, 't.me', 'telegram.org', 'telegram.me')) return 'telegram';
  if (/(^|\.)google\.[a-z.]+$/.test(host) || ends(host, 'bing.com', 'duckduckgo.com', 'yandex.ru', 'yandex.com', 'baidu.com', 'search.brave.com', 'ecosia.org', 'yahoo.com', 'naver.com')) return 'search';
  if (ends(host, 'chatgpt.com', 'chat.openai.com', 'perplexity.ai', 'claude.ai', 'gemini.google.com', 'copilot.microsoft.com')) return 'ai';
  if (ends(host, 'linkedin.com', 'lnkd.in')) return 'linkedin';
  if (ends(host, 'reddit.com')) return 'reddit';
  if (ends(host, 'youtube.com', 'youtu.be')) return 'youtube';
  if (ends(host, 'discord.com', 'discord.gg')) return 'discord';
  if (ends(host, 'hyperliquid.xyz')) return 'hyperliquid';
  if (ends(host, 'defillama.com', 'llama.fi')) return 'listings';
  return 'other';
}
