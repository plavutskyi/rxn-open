/**
 * The device's time zone, for the Monitor's quiet hours (23:00–07:00 in the device's zone, on by default): what
 * the browser says, checked as the bot checks it (`zoneOf` of `engine/alerts-monitor.ts`). Pure but for `Intl`. Relative
 * imports only: `node --test` imports this module directly.
 */

import { zoneOf } from '../../engine/alerts-monitor.ts';

/** The zone this device keeps time in, or null when the browser does not say one. */
export function deviceZone(): string | null {
  try {
    return zoneOf(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return null;
  }
}

/** `&tz=Europe/Kyiv` for a link's query, or nothing. */
export function zoneQuery(zone: string | null | undefined): string {
  const name = zoneOf(zone);
  return name ? `&tz=${encodeURIComponent(name).replace(/%2F/g, '/')}` : '';
}
