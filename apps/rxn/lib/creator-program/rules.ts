/**
 * Who may apply to the creator programme, and with what: one main channel as a link to X, YouTube, TikTok,
 * Instagram or Telegram; the country the creator lives in; how RXN reaches them — a Telegram name or an email. Not in a
 * place RXN is not offered (`lib/legal/closed.ts`). On X a post with a partner link is a paid partnership, which X does
 * not open to creators in the European Union or Australia: there, X cannot be the channel.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { CLOSED_COUNTRIES } from '../legal/closed.ts';

export type ChannelKind = 'x' | 'youtube' | 'tiktok' | 'instagram' | 'telegram';

const HOSTS: Readonly<Record<string, ChannelKind>> = {
  'x.com': 'x',
  'twitter.com': 'x',
  'youtube.com': 'youtube',
  'm.youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'tiktok.com': 'tiktok',
  'instagram.com': 'instagram',
  't.me': 'telegram',
};

/** Every country by its ISO 3166-1 code (and Kosovo's), for the application's list. */
export const COUNTRIES: readonly string[] = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ ' +
  'DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ ' +
  'OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'
).split(' ');

/** The European Union's members and the parts of them that carry their own code; Australia and its territories. */
export const EU: ReadonlySet<string> = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'AX', 'GF', 'GP', 'MQ', 'RE', 'YT', 'MF']);
export const AU: ReadonlySet<string> = new Set(['AU', 'CX', 'CC', 'NF', 'HM']);

/** Countries the programme is open in: every one but those RXN is not offered in. */
export const OPEN_COUNTRIES: readonly string[] = COUNTRIES.filter((c) => !CLOSED_COUNTRIES.has(c));

/** A channel from a link, or null: https (or no scheme), one of the hosts, a path that names an account or a channel. */
export function channelOf(raw: unknown): Readonly<{ kind: ChannelKind; url: string }> | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (text.length < 6 || text.length > 120 || /\s/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const kind = HOSTS[host];
  const path = url.pathname.replace(/\/+$/, '');
  if (!kind || !/^\/[@A-Za-z0-9_.\-/]{1,80}$/.test(path)) return null;
  return { kind, url: `https://${host}${path}` };
}

/** A contact: a Telegram name (`@name`, 5–32) or an email; null — not one. */
export function contactOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (/^@[A-Za-z][A-Za-z0-9_]{4,31}$/.test(text)) return text;
  if (text.length <= 80 && /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(text)) return text;
  return null;
}

/** A country from the list, or null. */
export const countryOf = (raw: unknown): string | null => (typeof raw === 'string' && COUNTRIES.includes(raw.trim().toUpperCase()) ? raw.trim().toUpperCase() : null);

export type Refusal = 'channel' | 'country' | 'contact' | 'closed' | 'xHere';

/** An application as it may be signed, or why not. */
export function applicationOf(raw: Readonly<{ channel?: unknown; country?: unknown; contact?: unknown }>): Readonly<{ ok: true; channel: string; kind: ChannelKind; country: string; contact: string }> | Readonly<{ ok: false; why: Refusal }> {
  const channel = channelOf(raw.channel);
  if (!channel) return { ok: false, why: 'channel' };
  const country = countryOf(raw.country);
  if (!country) return { ok: false, why: 'country' };
  if (CLOSED_COUNTRIES.has(country)) return { ok: false, why: 'closed' };
  if (channel.kind === 'x' && (EU.has(country) || AU.has(country))) return { ok: false, why: 'xHere' };
  const contact = contactOf(raw.contact);
  if (!contact) return { ok: false, why: 'contact' };
  return { ok: true, channel: channel.url, kind: channel.kind, country, contact };
}
