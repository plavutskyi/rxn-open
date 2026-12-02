/**
 * The partner's link in the overlay's frame: when the account holds a partner code, its link
 * `rxn.gg/r/<code>` — as a QR code a viewer scans off the stream and as the short line beside it. A code the operator took
 * back (`REVOKED_CODES`) opens the site with no code, so it is not shown at all. The link carries no channel: a stream is
 * the partner's plain link, counted as any other click on it.
 *
 * Pure, for the server: the QR's squares are drawn here, the page only paints them. Relative imports only.
 */

import { encode } from 'uqr';
import { isCode, partnerLink } from '../partners/code.ts';
import { REVOKED_CODES } from '../partners/rules.ts';

export type StreamRef = Readonly<{
  code: string;
  /** The link the QR opens: `https://rxn.gg/r/<code>`. */
  link: string;
  /** The line under it, without the scheme: `rxn.gg/r/<code>`. */
  short: string;
  /** The QR's dark squares as one SVG path on a `size` × `size` grid, no border. */
  qr: Readonly<{ size: number; d: string }>;
}>;

/** The squares of a QR code of `text`, as one path: dark on light, as every phone's camera reads it. */
export function qrPathOf(text: string): StreamRef['qr'] {
  const { size, data } = encode(text, { ecc: 'M', border: 0 });
  let d = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y]![x]) d += `M${x} ${y}h1v1h-1z`;
  return { size, d };
}

/** The partner's link of a partner, for the frame; none for an account that is no partner or a code taken back. */
export function streamRefOf(partner: Readonly<{ code: string }> | null, site: string): StreamRef | null {
  if (!partner || !isCode(partner.code) || REVOKED_CODES.includes(partner.code)) return null;
  const link = partnerLink(site, partner.code);
  return { code: partner.code, link, short: link.replace(/^https?:\/\//, ''), qr: qrPathOf(link) };
}
