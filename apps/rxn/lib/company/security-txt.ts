/**
 * rxn.gg/.well-known/security.txt (RFC 9116): where a researcher reports a vulnerability — the operator's own
 * address (`CONTACT`), the policy at rxn.gg/security, the languages it is read in. `Expires` is required: it moves with
 * each answer, `EXPIRES_DAYS` ahead, so the file never goes stale while the site answers. Pure.
 */
import { CONTACT } from '../legal/pages.ts';
import { COMPANY_PATHS, SECURITY_TXT_PATH } from './pages.ts';

/** How far ahead the file says it expires: under a year, as the RFC asks. */
export const EXPIRES_DAYS = 180;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The file as it is served at `now`, for `site` (`https://rxn.gg`). */
export function securityTxt(site: string, now: Date): string {
  const expires = new Date(now.getTime() + EXPIRES_DAYS * DAY_MS);
  // Whole seconds: the RFC's date (RFC 3339) and the same text for every request in a second.
  expires.setUTCMilliseconds(0);
  return [
    `Contact: mailto:${CONTACT.email}`,
    `Expires: ${expires.toISOString().replace('.000Z', 'Z')}`,
    'Preferred-Languages: en, uk',
    `Canonical: ${site}${SECURITY_TXT_PATH}`,
    `Policy: ${site}${COMPANY_PATHS.security}`,
    '',
  ].join('\n');
}
