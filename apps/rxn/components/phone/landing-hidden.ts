/**
 * The landing out of sight in an installed app while it moves on to Trade (`AppStart.tsx`): a home-screen app is
 * seen by its display mode before any script, so nothing of the landing flashes.
 *
 * A plain module, never the client one beside it: what a server component takes from a `'use client'` module
 * reaches the browser as a reference to that module, not as its value — this rule would come as a `<style>` the browser
 * cannot write until the module's script has loaded, and the landing's root, hydrating meanwhile, would wait on it and
 * be drawn again in the browser (hydration error 418). From here it goes as the text it is.
 */
export const LANDING_HIDDEN_CSS = '@media (display-mode:standalone){[data-landing]{visibility:hidden}}';
