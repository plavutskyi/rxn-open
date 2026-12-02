/**
 * Every language's dictionary. A language's files mirror English's (`en/`) key for key: the type below makes a missing
 * or a stray key fail the build, and `i18n/i18n.test.mjs` fails an English word left in a live language.
 */
import type { Locale } from '../config.ts';
import en from './en/index.ts';
import id from './id/index.ts';
import fr from './fr/index.ts';
import ja from './ja/index.ts';
import vi from './vi/index.ts';
import pt from './pt/index.ts';
import ko from './ko/index.ts';
import zh from './zh/index.ts';
import ru from './ru/index.ts';
import tr from './tr/index.ts';
import es from './es/index.ts';
import uk from './uk/index.ts';

/** The shape every language fills: English's keys, each a string. */
export type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
export type Messages = Shape<typeof en>;
export type Namespace = keyof Messages;

/** A language's dictionary, or null while it is being written (then the language is not live: `config.ts`). */
export const DICTIONARIES: Readonly<Record<Locale, Messages | null>> = {
  en,
  uk,
  es,
  tr,
  ru,
  zh,
  ko,
  pt,
  vi,
  ja,
  id,
  fr,
};

export function messagesOf(locale: Locale): Messages {
  return DICTIONARIES[locale] ?? en;
}

/**
 * Only `namespaces` of a dictionary: what one part of a page — the root, a section — hands the browser
 * (`i18n/page-words.ts`). The words every page carried for every other page's parts stay behind.
 */
export function wordsOf(messages: Messages, namespaces: readonly Namespace[]): Partial<Messages> {
  return Object.fromEntries(namespaces.map((ns) => [ns, messages[ns]])) as Partial<Messages>;
}

/**
 * The namespaces only the trading code says (behind `components/trading/door.tsx`): the wallet's words among them,
 * «Connect an agent»'s, whose page head the server writes, the account's day limit's, an order held
 * for RXN's fee shares (`subBuilders`) and the wallets' browsers' on a phone (`walletBrowser`).
 */
export const TRADING_NAMESPACES = ['trade', 'wallet', 'bridge', 'playbook', 'connect', 'limit', 'subBuilders', 'walletBrowser'] as const satisfies readonly Namespace[];

/**
 * The pro desk's own namespaces (`RXN_PRO_DESK`): its order books', quotes', tape's and clusters', and the workspace's.
 * Nothing outside rxn.gg/desk says them.
 */
export const PRO_DESK_NAMESPACES = ['prodom', 'quotes', 'tape', 'workspace'] as const satisfies readonly Namespace[];

/** What the browser says of `points` before the season opens: the season's switch and the «soon» card's one way in. */
export const SOON_POINTS = ['season', 'points', 'leaderboard', 'openTerminal'] as const satisfies readonly (keyof Messages['points'])[];

/**
 * What a page hands the browser: its language's dictionary, without the trading code's words in a build that carries
 * no trading code — they would ride in every page's payload with nothing to say them (`tests/door.test.mjs`) — and
 * without the page's own words to a search (`meta`), the company pages' (`company`), a competition's (`competitions`),
 * the arena's (`arena`), the creators' (`creators`), the rewards register's and the Rewards page's (`rewards`), Earn's
 * (`earn`), the widgets' (`embed`) and a HIP-3 venue's (`dex`), which the server writes. Before the points season opens (`season` false:
 * `lib/network.ts` `RXN_SEASON_START`) the season's own words — the week, the standings, the tables, the card — have
 * nothing to say them, and stay behind: the browser gets the few the «soon» card and the switch say
 * (`SOON_POINTS`). Once it is open, the «soon» words stay behind instead.
 */
export function browserMessages(locale: Locale, trading: boolean, bridge = false, season = true, predictionsBots = false, sentence = false, seeker = false, spotTrade = false, plan = false, journal = false, path = false, privy = false, proDesk = false, journalPage = false, journalInsight = false, safety = process.env.NEXT_PUBLIC_RXN_SAFETY === 'on', today = process.env.NEXT_PUBLIC_RXN_TODAY === 'on'): Messages {
  const all = messagesOf(locale);
  // The company pages' words are the server's alone, like `meta`: whole pages of them would ride in every page.
  // So are a community competition's: its page hands its «Join» the few words it says.
  // The arena's words and the rewards register's too: each page is written whole on the server.
  // So are a partner's widgets: the server writes them, and hands the cabinet's builder the few words it says.
  // And a HIP-3 venue's page: written whole on the server, it has no script that says a word.
  // So are a creator's page and the open-code mark: the server hands the creator's card the few words its form says.
  // And the API reference's: the server writes the page and hands its form the few words «Run» says.
  // And Versus's: the server writes its page and hands its entry card the words it says.
  // And Daily Call's: the server writes its page and hands its card the words it says.
  // And missions': the server writes its page and hands its board the words it says.
  // And leagues': the server writes the page and hands its board the words it says.
  // And Earn's: the server writes its page and hands the person's tiles the few words they say.
  // And a bot's page's, its copy's and the shelf's: the server hands them to the parts that say them (`components/arena/words.tsx`).
  // And the Community Cup's: the server writes its pages and hands its cards their words; the bar's button keeps its one.
  // And the RXN Cup's: its pages are written whole on the server, with no script.
  // And the giveaway's and the creator programme's: both pages are written whole on the server, with no script.
  const out: Record<string, unknown> = { ...all, apiDocs: {}, arena: {}, arenaBots: {}, company: {}, competitions: {}, creatorProgram: {}, creators: {}, cup: { chip: all.cup.chip }, cupPool: {}, daily: {}, dex: {}, earn: {}, embed: {}, giveaway: {}, league: {}, meta: {}, missions: {}, rewards: {}, versus: {} };
  // The stream overlay's own words are the server's: its page hands them to its one script. The terminal's
  // «Stream» window keeps its own.
  out.stream = { window: all.stream.window };
  // rxn.gg/elysium's words are the server's: its page hands them to the section's one root, so they ride on that page alone.
  out.elysium = {};
  if (!trading) for (const ns of TRADING_NAMESPACES) out[ns] = {};
  /* Hyperliquid's referral step lives in the trading code; the prize fund's words are the server's (the Rewards page). */
  out.hlReferral = trading ? { step: all.hlReferral.step } : {};
  /* rxn.gg/bridge's words ride only in a build that offers the page (`RXN_BRIDGE`). */
  if (!bridge) out.bridge = {};
  /* The ladder bot's words ride only in a build that has its board (`RXN_PREDICTIONS_BOTS`). */
  if (!predictionsBots) out.ladderBot = {};
  /* …and its live run's, which stands on the same board. */
  if (!predictionsBots) out.predictBots = {};
  if (season) out.season = {};
  else {
    out.points = Object.fromEntries(SOON_POINTS.map((key) => [key, all.points[key]]));
    out.leaderboard = {};
  }
  /* «One sentence → a bot»'s words ride only in a build that has it (`RXN_SENTENCE`). */
  if (!sentence) out.sentence = {};
  /* The Seeker's sign-in's words ride only in a build that has it (`RXN_SEEKER_CONNECT`) — and only with the trading code it lives in. */
  if (!seeker || !trading) out.seeker = {};
  /* Spot in the ticket's words ride only in a build that has it (`RXN_SPOT_TRADE`) — and only with the trading code it lives in. */
  if (!spotTrade || !trading) out.spotTicket = {};
  /* «My rules»'s words ride only in a build that has it (`RXN_PLAN`) — and only with the trading code it lives in. */
  if (!plan || !trading) out.plan = {};
  /* The safety catch's words ride only in a build that has it (`RXN_SAFETY`), which stands inside «My rules». */
  if (!safety || !plan || !trading) out.safety = {};
  /* The trader journal's words ride only in a build that has it (`RXN_JOURNAL`). */
  if (!journal) out.journal = {};
  /* The newcomer's path in Demo's words ride only in a build that has it (`RXN_PATH`): Demo needs no trading code. */
  if (!path) out.path = {};
  /* Sign in with an email and pay by card's words ride only in a build that has it (`RXN_PRIVY`) — and only with the trading code it lives in. */
  if (!privy || !trading) out.privy = {};
  /* The pro desk's words ride only in a build that serves rxn.gg/desk (`RXN_PRO_DESK`): its order
     books', quotes', tape's and workspace's — some twenty kilobytes no other page says. */
  if (!proDesk) for (const ns of PRO_DESK_NAMESPACES) out[ns] = {};
  /* The trader journal's own page's words ride only in a build that serves rxn.gg/journal (`RXN_JOURNAL_PAGE`). */
  if (!journalPage) out.traderJournal = {};
  /* Where its money goes: those words ride only with their own flag too (`RXN_JOURNAL_INSIGHT`), and only with the page. */
  if (!journalInsight || !journalPage) out.journalInsight = {};
  /* Today's words ride only in a build that serves rxn.gg/today (`RXN_TODAY`). */
  if (!today) out.today = {};
  return out as Messages;
}

export { en };
