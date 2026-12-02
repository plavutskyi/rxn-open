/**
 * The shape of a chapter of rxn.gg/docs, the same in every language: a translation keeps every block, its kind,
 * its anchor, its link and its condition, and changes only the words (`lib/docs/docs.test.mjs` holds each translation to
 * the English one). Pure types, relative imports only.
 *
 * Words are plain strings with four marks, read by `lib/docs/text.ts`:
 * - `{name}` — a figure from the code (`lib/docs/facts.ts`), written in the page's language;
 * - `**words**` — bold;
 * - `[words](/docs/fees#builder)` — a link; an address of the English site, put into the page's language when drawn;
 * - `` `words` `` — code: an address, an id, a command.
 */

import type { FeatureState } from './features.ts';
import type { DocSection } from './sections.ts';
import type { DocScheme } from './schemes.ts';
import type { DocShot } from './shots.ts';

/** What a block may wait on: a switch of the deployment, as `lib/docs/facts.ts` reads it. `!name` — when it is off. */
export type DocFlag = 'trading' | 'bridge' | 'bridgeElysium' | 'grid' | 'gridFollow' | 'pilot' | 'botsAway' | 'botsServer' | 'shadow' | 'sentence' | 'predictions' | 'predictionsBots' | 'predictBotsHl' | 'agg' | 'aggSelf' | 'aggHlKey' | 'aggMoney' | 'aggWithdraw' | 'polyWithdraw' | 'cashOut' | 'agentMarket' | 'agentPackage' | 'agents' | 'agentConnect' | 'arena' | 'arenaBots' | 'creators' | 'partners' | 'partnerDesk' | 'partners2' | 'hlReferral' | 'cashback' | 'competitions' | 'cup' | 'daily' | 'dailyBot' | 'missions' | 'giveaway' | 'creatorProgram' | 'forecastLeague' | 'forecastPrize' | 'leagues' | 'rewards' | 'withdraw' | 'ladder' | 'dom' | 'proDesk' | 'multi' | 'feeMeter' | 'accountMode' | 'risk' | 'journal' | 'journalInsight' | 'journalPage' | 'journalStore' | 'ai' | 'publicApi' | 'mcpHosted' | 'simple' | 'playbook' | 'smart' | 'speed' | 'radar' | 'predictEvent' | 'predictDay' | 'predictBrief' | 'predictScreener' | 'receipts' | 'bestVenue' | 'dayLimit' | 'plan' | 'safety' | 'embed' | 'dex' | 'monitor' | 'notify' | 'push' | 'season' | 'verdicts' | 'builderWatch' | 'seekerConnect' | 'privy' | 'spotTrade' | 'spotPage' | 'spotPro' | 'screener' | 'today' | 'ticket2' | 'simpleOpens' | 'simpleDemo' | 'spotLine' | 'venueLine' | 'botsPage' | 'agentCreate' | 'predictEmbed' | 'skills' | 'elysium' | 'elysiumHub' | 'follow' | 'community' | 'replay' | 'traderScore' | 'honestFeed' | 'versus' | 'versusPrize' | 'stream' | 'venueRules' | 'oneFeed' | 'ownAlgos' | 'priority' | 'wire' | 'levels' | 'path' | 'earn' | 'rewardsHub' | 'points12' | 'cap12' | 'cap12Wallet' | 'cap12Cluster' | 'cap12Soft' | 'cupPool';
export type DocWhen = DocFlag | `!${DocFlag}`;

/** A feature of the registry a heading or a flow's box names, by its id — or several a step needs at once. */
export type DocFeature = string | readonly string[];

type When = Readonly<{ when?: DocWhen }>;

export type DocBlock = When &
  (
    /**
     * A part's heading. `feature` — a feature of the registry another chapter describes in full, whose state stands beside
     * this heading too (the developer's path walks through the agents' and the arena's features); several, and
     * the least ready of them stands there (`features.ts` `leastReadyOf`): a step that needs them all is no further on.
     */
    | Readonly<{ h2: string; id: string; feature?: DocFeature }>
    | Readonly<{ h3: string; id?: string }>
    | Readonly<{ p: string }>
    | Readonly<{ ul: readonly string[] }>
    | Readonly<{ ol: readonly string[] }>
    /**
     * A table. `stack` — on a phone each row reads as a card, each cell under its heading's name, instead of a table that
     * scrolls sideways: for a table whose cells are long sentences (where a prediction is not available).
     */
    | Readonly<{ table: Readonly<{ head: readonly string[]; rows: readonly (readonly string[])[]; stack?: true }> }>
    /** A box beside the text: `info` — worth knowing, `warn` — a risk, `off` — not switched on yet. */
    | Readonly<{ note: string; tone: 'info' | 'warn' | 'off' }>
    /** The technical half, behind a disclosure: closed until the reader opens it. */
    | Readonly<{ more: string; body: readonly DocBlock[] }>
    | Readonly<{ figures: readonly Readonly<{ figure: string; label: string }>[] }>
    | Readonly<{ cards: readonly Readonly<{ title: string; text: string; href: string }>[] }>
    | Readonly<{ faq: readonly Readonly<{ q: string; a: readonly string[] }>[] }>
    | Readonly<{ terms: readonly Readonly<{ term: string; def: string }>[] }>
    | Readonly<{ code: string }>
    /** The chapter's three steps at a glance: a short title each and one line under it. */
    | Readonly<{ steps: readonly Readonly<{ title: string; text: string }>[] }>
    /** A real frame of the terminal under its caption (`lib/docs/shots.ts`): in the page's language where it is taken. */
    | Readonly<{ shot: DocShot; caption: string; alt: string }>
    /** A scheme the page draws (`components/docs/Scheme.tsx`): its words here, as many as `SCHEMES` says, its shape there. */
    | Readonly<{ scheme: DocScheme; labels: readonly string[]; caption: string }>
    /**
     * How a thing moves from one stage to the next: a box each, an arrow between, a caption under. A box with `feature`
     * carries that feature's state on this deployment, as the map reads it — of several, the least ready.
     */
    | Readonly<{ flow: readonly Readonly<{ title: string; text: string; feature?: DocFeature }>[]; caption: string }>
    /** The product map: every feature in this state on this deployment, drawn from `lib/docs/features.ts`. */
    | Readonly<{ map: FeatureState }>
  );

export type DocChapter = Readonly<{
  /** The heading of the page and its name in the menu. */
  title: string;
  /** The search result's and the preview's words: one sentence, at most 160 characters with its figures. */
  description: string;
  /** The paragraph under the heading. */
  lead: string;
  blocks: readonly DocBlock[];
}>;

/** A language's docs: every chapter in English; a translation may leave a chapter out, which then reads in English with a mark. */
export type DocsContent = Readonly<Record<DocSection, DocChapter>>;
export type DocsTranslation = Readonly<Partial<Record<DocSection, DocChapter>>>;
