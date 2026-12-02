/**
 * Whether this site places the visitor where RXN is not offered (`app/api/region`) — asked only after Unit gave no
 * address: Unit refuses addresses in the US and other places with a page of its own the browser cannot read, which looks
 * exactly like no answer. False when the site cannot say.
 */
export async function closedHere(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch('/api/region', { signal, cache: 'no-store' });
    return ((await response.json().catch(() => null)) as { closed?: unknown } | null)?.closed === true;
  } catch {
    return false;
  }
}

/**
 * Whether this site says the visitor is where RXN is offered — for what may be shown only there (the card way).
 * True only on the site's own «not closed»: no answer, or a place the site could not read, is not a yes.
 */
export async function openHere(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch('/api/region', { signal, cache: 'no-store' });
    if (!response.ok) return false;
    return ((await response.json().catch(() => null)) as { closed?: unknown } | null)?.closed === false;
  } catch {
    return false;
  }
}
