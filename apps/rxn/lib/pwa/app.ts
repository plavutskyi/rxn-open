/**
 * RXN installed on a home screen: what the phone shows of it — the name under the icon, the
 * colours of its splash and its bar, where it opens. One place for the manifest (`app/manifest.ts`), the page's own
 * colours (`app/layout.tsx`) and the service worker's offline page (`public/sw.js`).
 */

/** The name under the icon and in the app switcher: the brand alone, as the X profile writes it. */
export const APP_NAME = 'RXN';

/**
 * Where the installed app opens: the terminal — `/trade`, since `/` is the landing (`lib/route.ts`
 * `TERMINAL_PATH`); the installed apps follow on their next manifest read, and the service worker's own copy
 * (`public/sw.js` `TERMINAL_PATH`) is held to it by a test.
 */
export const START_URL = '/trade';

/** The app's identity on the device: fixed for good, so a later start URL does not install a second RXN beside the first. */
export const APP_ID = '/';

/** The bar over the app — the ink, as the page's own `theme-color`. */
export const THEME_COLOR = '#0B0A14';

/** The splash behind the icon while the app opens — the page's own ground (`--ink-deep`), so nothing flashes. */
export const BACKGROUND_COLOR = '#06050C';

/** The page a phone shows with no line to the internet, kept by the service worker. */
export const OFFLINE_PATH = '/offline';

/** The installed app's icons (`scripts/icons.mjs`): the mark alone, and the mark in the safe zone for any shape. */
export const ICONS = [
  { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
  { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
] as const;

/** Android's status-bar badge for a notification: the mark in white, only its alpha read. */
export const BADGE = '/icons/badge-96.png';
