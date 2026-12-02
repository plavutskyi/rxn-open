/**
 * A bot's start named in the bar's Bots menu (Grid, DCA) while the terminal is open: the terminal switches to
 * its Bots section in place, and the section opens that start. The section may not be drawn yet — it loads on its first
 * opening — so the start is kept here until the section takes it, and told at once to a section already drawn. A start
 * not taken soon after is let go: a later visit to Bots never opens a form nobody asked for.
 */

/** Told when a start is asked for: a section already drawn takes it (`takeStart`). */
export const BOTS_START_EVENT = 'rxn:bots-start';

/** How long an asked-for start waits for the section to be drawn. */
const WAITS_MS = 10_000;

let asked: Readonly<{ start: string; at: number }> | null = null;

/** Asks the terminal's Bots for a start, kept until the section takes it. */
export function askStart(start: string, now: number = Date.now()): void {
  asked = { start, at: now };
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(BOTS_START_EVENT));
}

/** The start asked for, once: null — none, or one asked too long ago. */
export function takeStart(now: number = Date.now()): string | null {
  const was = asked;
  asked = null;
  return was && now - was.at <= WAITS_MS ? was.start : null;
}
