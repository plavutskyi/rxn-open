/**
 * The logos drawn dark on a clear ground (ETH, XRP, NEAR, Anthropic…), which RXN's ink would swallow — on the terminal's
 * header and lists (`CoinLogo`) they read as an empty circle: each stands on a light disc there and on the
 * pages rxn.gg writes whole (`.pad`, `lib/markets/style.ts`). Found by reading every file of public/coins — most of it
 * clear, what is drawn darker than a fifth of white — and looked at; pink, red and bright marks (DOT, UNI, SEI, INJ, CC)
 * read on ink and stay as they are. Their files' names, as in public/coins. Relative imports only.
 */
export const ON_LIGHT: ReadonlySet<string> = new Set(['ada', 'ar', 'bigtime', 'cfx', 'dym', 'eth', 'gala', 'io-anth', 'mega', 'near', 'ondo', 'wld', 'xlm', 'xrp']);
