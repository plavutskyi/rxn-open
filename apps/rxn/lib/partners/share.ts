/**
 * Where a partner shares their link, each address carrying the place it was posted (`code.ts` `sourceOfChannel`): the
 * link opened from X says `?c=x`, from Telegram `?c=tg`, from LinkedIn `?c=li`, so the partner's table of places counts
 * each. The link and the post text in, the intents out — the same on the board and on the desk.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type ShareLinks = Readonly<{ x: string; tg: string; li: string; /** The LinkedIn link as text, for a post written by hand. */ liLink: string }>;

export function shareLinksOf(link: string, post: string): ShareLinks {
  const x = `${link}?c=x`;
  const tg = `${link}?c=tg`;
  const li = `${link}?c=li`;
  return {
    x: `https://x.com/intent/post?text=${encodeURIComponent(post)}&url=${encodeURIComponent(x)}`,
    tg: `https://t.me/share/url?url=${encodeURIComponent(tg)}&text=${encodeURIComponent(post)}`,
    li: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(li)}`,
    liLink: li,
  };
}
