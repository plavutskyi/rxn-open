/**
 * The phone's keyboard and the bar's tabs at the foot. While a field takes typing on a touch phone the tabs
 * step aside — over the keyboard they would cover the list being searched or the ticket's button — and come back once the
 * keyboard is gone. A field keeps its focus when Android's Back or the keyboard's own «Done» puts the keyboard away, so
 * the focus alone does not say the keyboard is up: the bar's script watches the visual viewport (`./script.ts`), and the
 * page whose keyboard went down while a field kept its focus is marked (`KEYS_ATTR`) — the tabs come back at once, and the
 * next tap on a button lands where the finger aimed, not on a page that moves as the field lets go.
 *
 * Read by the bar's style (`./html.ts`, `TYPING`) and its script. Pure. Relative imports only.
 */

/**
 * A field the keyboard is up for: text of any kind — never a box, a switch or a button that only looks like a field, and
 * never one that is only read (an invitation link to copy): a tap on it brings no keyboard.
 */
export const TYPING_FIELD =
  ':is(input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit],[type=reset],[type=color],[type=file],[type=image],[readonly]),textarea:not([readonly]),[contenteditable=""],[contenteditable=true])';

/** The page's mark, on `<html>`, while its keyboard is put away and a field still holds the focus: `away`. */
export const KEYS_ATTR = 'data-rb-keys';

/**
 * How much of the screen's height a keyboard takes at the least, px: the visual viewport this much under the tallest it
 * stood (in this width) is a keyboard. A browser's own bars come and go by 56 px or so, never this much.
 */
export const KEYBOARD_PX = 150;
